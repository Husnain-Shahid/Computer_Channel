const { spawn, execFileSync } = require('child_process');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const BACKEND_HEALTH_URL = process.env.BACKEND_ORIGIN || 'http://127.0.0.1:5000';

const children = new Set();
let shuttingDown = false;

function spawnWorkspaceScript(workspaceDir, scriptName) {
  const npmExecPath = process.env.npm_execpath;
  const args = ['--prefix', workspaceDir, 'run', scriptName];

  const child =
    npmExecPath && npmExecPath.endsWith('.js')
      ? spawn(process.execPath, [npmExecPath, ...args], {
          cwd: ROOT_DIR,
          stdio: 'inherit',
          env: process.env
        })
      : process.platform === 'win32'
        ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm', ...args], {
            cwd: ROOT_DIR,
            stdio: 'inherit',
            env: process.env
          })
        : spawn('npm', args, {
            cwd: ROOT_DIR,
            stdio: 'inherit',
            env: process.env
          });

  children.add(child);
  child.on('exit', () => {
    children.delete(child);
  });
  return child;
}

function killChildTree(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore'
      });
      return;
    } catch {
      // Fallback to standard kill below
    }
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // Process already exited
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    killChildTree(child);
  }
  process.exit(exitCode);
}

async function isBackendHealthy() {
  try {
    const res = await fetch(`${BACKEND_HEALTH_URL}/`, {
      signal: AbortSignal.timeout(1000)
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForBackend(backendChild, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (shuttingDown || backendChild.exitCode !== null) {
      return false;
    }
    if (await isBackendHealthy()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
}

async function main() {
  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));

  let backendChild = null;
  const alreadyRunning = await isBackendHealthy();

  if (alreadyRunning) {
    console.log(`[dev] Backend API is already listening at ${BACKEND_HEALTH_URL}.`);
  } else {
    console.log('[dev] Starting backend API server...');
    backendChild = spawnWorkspaceScript('backend', 'dev');
    backendChild.on('exit', (code) => {
      if (!shuttingDown) {
        console.error(`[dev] Backend server exited with code ${code ?? 1}. Stopping dev session.`);
        shutdown(code || 1);
      }
    });

    const ready = await waitForBackend(backendChild);
    if (!ready) {
      if (!shuttingDown) {
        console.error(`[dev] Timed out waiting for backend API at ${BACKEND_HEALTH_URL}.`);
        shutdown(1);
      }
      return;
    }
    console.log('[dev] Backend API ready. Starting frontend dev server...');
  }

  const frontendChild = spawnWorkspaceScript('frontend', 'dev');
  frontendChild.on('exit', (code) => {
    if (!shuttingDown) {
      shutdown(code || 0);
    }
  });
}

main().catch((err) => {
  console.error('[dev] Failed to launch workspace dev servers:', err.message);
  shutdown(1);
});
