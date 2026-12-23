import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const site = 'https://computer-channel.vercel.app';
const backend = 'https://computer-channel-api.onrender.com';
const expected = process.env.EXPECT_REVISION;

async function get(url, timeout = 20000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
  if (!res.ok) throw new Error(url + ' returned ' + res.status);
  return res;
}

if (expected) {
  let matched = false;
  for (let n = 0; n < 24; n++) {
    try {
      const { revision } = await (await get(site + '/release', 8000)).json();
      if (revision === expected) { matched = true; break; }
    } catch { /* Older releases may lack the endpoint. */ }
    await delay(15000);
  }
  assert(matched, 'Expected frontend revision was not promoted in time');
}

async function check() {
  const health = await (await get(backend + '/', 90000)).json();
  assert.equal(health.status, 'ok');
  const products = await (await get(site + '/api/products?limit=1')).json();
  assert(Array.isArray(products.products));
  assert(Number.isInteger(products.pagination?.total));
  if (!products.pagination.total) console.warn('::warning::No active products in the catalogue');
  const page = await (await get(site + '/catalog-data?page=1')).json();
  assert(Array.isArray(page.paginatedProducts) && page.paginatedProducts.length <= 12);
  for (const path of ['/', '/products']) {
    const html = await (await get(site + path)).text();
    assert(html.includes('rel="canonical"') && html.includes('Computer Channel'), path);
  }
  assert((await (await get(site + '/robots.txt')).text()).includes(site + '/sitemap.xml'));
  assert((await (await get(site + '/sitemap.xml')).text()).includes('<loc>' + site + '/products</loc>'));
  console.log('Live checks passed. Active products:', products.pagination.total);
}

try { await check(); }
catch (failure) {
  console.warn('Retrying after a possible cold start:', failure.message);
  await delay(15000);
  await check();
}
