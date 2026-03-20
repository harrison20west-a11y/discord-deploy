#!/bin/sh
# BotForge Bot Runner Entrypoint
# Injected into every bot container at build time.

set -e

BOT_ID="${BOT_ID:-unknown}"
MAIN_FILE="${MAIN_FILE:-index.js}"
START_CMD="${START_CMD:-}"

echo "[BotForge] Starting bot: $BOT_ID"
echo "[BotForge] Runtime: Node.js $(node --version)"
echo "[BotForge] Main file: $MAIN_FILE"

# ── Health check HTTP server (lightweight, pure Node) ─────────────────────
node -e "
const http = require('http');
let healthy = true;
const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(healthy ? 200 : 503);
    res.end(JSON.stringify({ status: healthy ? 'ok' : 'starting', botId: process.env.BOT_ID }));
  } else {
    res.writeHead(404); res.end();
  }
});
server.listen(8080, () => console.log('[BotForge] Health server on :8080'));
process.on('message', (m) => { if (m === 'ready') healthy = true; });
" &
HEALTH_PID=$!

# ── Validate entry point ──────────────────────────────────────────────────
if [ ! -f "/app/$MAIN_FILE" ]; then
  echo "[BotForge] ERROR: Entry point not found: /app/$MAIN_FILE"
  echo "[BotForge] Files in /app:"
  ls -la /app/ || true
  exit 1
fi

# ── Start the bot process ─────────────────────────────────────────────────
echo "[BotForge] Launching bot process..."

if [ -n "$START_CMD" ]; then
  echo "[BotForge] Using custom start command: $START_CMD"
  cd /app && exec sh -c "$START_CMD"
else
  cd /app && exec node "$MAIN_FILE"
fi
