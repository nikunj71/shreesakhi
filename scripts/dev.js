const { spawn, execSync } = require('child_process');

const PORT = 3000;
const LOCAL_IP = '192.168.1.8';

// Clear port 3000 if lingering
try {
  execSync(`lsof -ti :${PORT} | xargs kill -9 2>/dev/null`, { stdio: 'ignore' });
} catch (_) {
  // Free, continue
}

// 1. Immediately Print the Instant Mobile Link (Same Wi-Fi)
console.log('\n\x1b[1m\x1b[32m%s\x1b[0m', '═══════════════════════════════════════════════════════════════════════');
console.log('\x1b[1m\x1b[33m%s\x1b[0m', '  📱 INSTANT MOBILE ACCESS URL (Open on Mobile connected to same Wi-Fi):');
console.log('\x1b[1m\x1b[36m%s\x1b[0m', `  👉 http://${LOCAL_IP}:${PORT}`);
console.log('\x1b[1m\x1b[32m%s\x1b[0m', '═══════════════════════════════════════════════════════════════════════\n');

// 2. Start Next.js Development Server
const dbTarget = process.env.DB_TARGET === 'live' ? 'live' : 'local';
console.log(`🗄️  Database Target: ${dbTarget.toUpperCase()} (DB_TARGET=${dbTarget})`);

const nextProcess = spawn(`npx next dev -H 0.0.0.0 -p ${PORT}`, {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    DB_TARGET: dbTarget,
  },
});

// 3. Helper to poll for ngrok tunnel URL
async function pollNgrokUrl() {
  for (let i = 1; i <= 20; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const res = await fetch('http://127.0.0.1:4040/api/tunnels');
      if (res.ok) {
        const data = await res.json();
        const httpsTunnel = data.tunnels?.find((t) => t.public_url?.startsWith('https://')) || data.tunnels?.[0];
        if (httpsTunnel && httpsTunnel.public_url) {
          console.log('\n\x1b[1m\x1b[35m%s\x1b[0m', '───────────────────────────────────────────────────────────────────');
          console.log('\x1b[1m\x1b[33m%s\x1b[0m', '  🌐 NGROK PUBLIC INTERNET URL:');
          console.log('\x1b[1m\x1b[36m%s\x1b[0m', `  👉 ${httpsTunnel.public_url}`);
          console.log('\x1b[1m\x1b[35m%s\x1b[0m', '───────────────────────────────────────────────────────────────────\n');
          return;
        }
      }
    } catch (_) {}
  }
}

// 4. Start ngrok in background
let ngrokProcess = null;
const ngrokTimer = setTimeout(() => {
  console.log('\x1b[90m%s\x1b[0m', 'Connecting ngrok public tunnel...');
  ngrokProcess = spawn(`npx -y ngrok http ${PORT}`, {
    stdio: 'ignore', // run quietly so it doesn't clutter terminal
    shell: true,
  });

  pollNgrokUrl();
}, 1500);

// 5. Clean exit
function cleanup() {
  clearTimeout(ngrokTimer);
  if (ngrokProcess) {
    try { ngrokProcess.kill('SIGINT'); } catch (_) {}
  }
  if (nextProcess) {
    try { nextProcess.kill('SIGINT'); } catch (_) {}
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', cleanup);
