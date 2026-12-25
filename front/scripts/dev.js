const { execSync, spawn } = require('child_process');
const http = require('http');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const webDir = path.resolve(rootDir, 'apps/web');
const isWin = process.platform === 'win32';

const probeLocalHttp = (url) =>
  new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode || 200);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(15000, () => {
      req.destroy();
      resolve(null);
    });
  });

const warmupWebRoutes = async () => {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const status = await probeLocalHttp('http://127.0.0.1:5173/robots.txt');
    if (status) break;
    await new Promise((r) => setTimeout(r, 350));
  }
  const homeStatus = await probeLocalHttp('http://127.0.0.1:5173/');
  if (homeStatus) {
    console.log('\x1b[32m✓ Web Portal (/) öncədən hazırlandı (HTTP %s) — brauzerdə dərhal açılacaq.\x1b[0m', homeStatus);
  }
};

// 5173, 5174, 5175 portlarında ilişib qalmış köhnə prosesləri tək əmrlə təmizləyirik
if (isWin) {
  try {
    const output = execSync('netstat -ano | findstr "LISTENING" | findstr ":5173 :5174 :5175"', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const pids = new Set();
    output.trim().split('\n').forEach((line) => {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && pid !== '0' && Number(pid) !== process.pid) {
        pids.add(pid);
      }
    });
    pids.forEach((pid) => {
      try { execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' }); } catch (e) {}
    });
  } catch (e) {
    // Portlar artıq azaddır
  }
}

(async () => {
  const startTime = Date.now();
  const { createServer } = await import('vite');

  let webNextProc = null;
  let vendorServer = null;
  let adminServer = null;

  try {
    // 1. Vendor (5174) və Admin (5175) Vite serverlərini paralel başladırıq
    [vendorServer, adminServer] = await Promise.all([
      createServer({
        root: path.resolve(rootDir, 'apps/vendor'),
        configFile: path.resolve(rootDir, 'apps/vendor/vite.config.ts'),
        logLevel: 'warn',
        server: { clearScreen: false },
      }),
      createServer({
        root: path.resolve(rootDir, 'apps/admin'),
        configFile: path.resolve(rootDir, 'apps/admin/vite.config.ts'),
        logLevel: 'warn',
        server: { clearScreen: false },
      }),
    ]);

    await Promise.all([vendorServer.listen(), adminServer.listen()]);

    // 2. Web Portalı (5173) — Next.js dev server (/api, /vendor, /admin rewrites ilə)
    const nextBin = require.resolve('next/dist/bin/next', { paths: [webDir, rootDir] });
    webNextProc = spawn(process.execPath, [nextBin, 'dev', '-p', '5173'], {
      cwd: webDir,
      stdio: 'inherit',
      env: { ...process.env },
    });

    webNextProc.on('exit', (code) => {
      if (code && code !== 0) {
        console.error(`\x1b[31m[XƏTA] Next.js (Web) prosesi dayandı (kod: ${code})\x1b[0m`);
      }
    });

    const durationMs = Date.now() - startTime;

    console.log('\n\x1b[36m%s\x1b[0m \x1b[90m(%sms)\x1b[0m', '➜ TOURSALES — Portallar Başladılır', durationMs);
    console.log('  ➜ \x1b[1m\x1b[34mWeb Portal (Next.js):\x1b[0m  http://localhost:5173/');
    console.log('  ➜ \x1b[1m\x1b[33mVendor Portalı (Vite):\x1b[0m http://localhost:5173/vendor/');
    console.log('  ➜ \x1b[1m\x1b[35mAdmin Portalı (Vite):\x1b[0m  http://localhost:5173/admin/\n');

    warmupWebRoutes().catch(() => {});

    const shutdown = async () => {
      console.log('\n\x1b[33m➜ Serverlər dayandırılır...\x1b[0m');
      if (webNextProc && !webNextProc.killed) {
        webNextProc.kill('SIGTERM');
      }
      await Promise.all([
        vendorServer?.close(),
        adminServer?.close(),
      ]);
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('\x1b[31m[XƏTA] Serverləri başlatmaq mümkün olmadı:\x1b[0m', err);
    if (webNextProc && !webNextProc.killed) webNextProc.kill('SIGTERM');
    process.exit(1);
  }
})();
