const dns = require('dns');
const mongoose = require('mongoose');
const { config } = require('./env');

const DOH_PROVIDERS = [
  (name, type) => `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
  (name, type) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`
];

let cachedReplicaSetSupport = null;

async function queryDohJson(name, type) {
  let lastError = null;
  for (const buildUrl of DOH_PROVIDERS) {
    try {
      const res = await fetch(buildUrl(name, type), {
        headers: { Accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000)
      });
      if (!res.ok) {
        lastError = new Error(`DoH HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      if (data && data.Status === 0) {
        return Array.isArray(data.Answer) ? data.Answer : [];
      }
      lastError = new Error(`DoH DNS status ${data ? data.Status : 'unknown'}`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error(`DoH lookup failed for ${name} (${type})`);
}

async function resolveSrvUriViaDoh(srvUri) {
  const parsed = new URL(srvUri);
  if (parsed.protocol !== 'mongodb+srv:' || !parsed.hostname) {
    return srvUri;
  }

  const [srvAnswers, txtAnswers] = await Promise.all([
    queryDohJson(`_mongodb._tcp.${parsed.hostname}`, 'SRV'),
    queryDohJson(parsed.hostname, 'TXT').catch(() => [])
  ]);

  const srvRecords = srvAnswers
    .map((entry) => {
      const parts = String(entry.data || '').trim().split(/\s+/);
      if (parts.length < 4) return null;
      const priority = Number(parts[0]) || 0;
      const weight = Number(parts[1]) || 0;
      const port = Number(parts[2]) || 27017;
      const target = parts[3].replace(/\.$/, '');
      return target ? { priority, weight, host: `${target}:${port}` } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.priority - b.priority || b.weight - a.weight);

  if (srvRecords.length === 0) {
    throw new Error(`No SRV records resolved for ${parsed.hostname}`);
  }

  const params = new URLSearchParams();
  for (const entry of txtAnswers) {
    const rawTxt = String(entry.data || '').trim().replace(/^"|"$/g, '').replace(/" "/g, '');
    const txtParams = new URLSearchParams(rawTxt);
    for (const [key, value] of txtParams.entries()) {
      params.set(key, value);
    }
  }
  for (const [key, value] of parsed.searchParams.entries()) {
    params.set(key, value);
  }
  if (!params.has('tls') && !params.has('ssl')) {
    params.set('tls', 'true');
  }

  const auth = parsed.username
    ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`
    : '';
  const pathname = parsed.pathname && parsed.pathname !== '' ? parsed.pathname : '/';
  const queryString = params.toString();

  return `mongodb://${auth}${srvRecords.map((r) => r.host).join(',')}${pathname}${queryString ? `?${queryString}` : ''}`;
}

async function connectDB(uri = config.mongodbUri) {
  let targetUri = uri;

  if (uri.startsWith('mongodb+srv://')) {
    try {
      targetUri = await resolveSrvUriViaDoh(uri);
    } catch {
      // Fallback to native SRV DNS resolution if DoH endpoints are unreachable
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      targetUri = uri;
    }
  }

  await mongoose.connect(targetUri);
  try {
    const info = await mongoose.connection.db.admin().command({ hello: 1 });
    cachedReplicaSetSupport = Boolean(info && info.setName);
  } catch {
    cachedReplicaSetSupport = false;
  }
  return mongoose.connection;
}

async function disconnectDB() {
  cachedReplicaSetSupport = null;
  await mongoose.disconnect();
}

function supportsTransactions() {
  return Boolean(cachedReplicaSetSupport);
}

module.exports = {
  connectDB,
  disconnectDB,
  supportsTransactions,
  resolveSrvUriViaDoh
};

