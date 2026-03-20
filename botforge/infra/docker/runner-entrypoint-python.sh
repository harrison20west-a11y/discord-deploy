#!/bin/sh
# BotForge Python Bot Runner Entrypoint

set -e

BOT_ID="${BOT_ID:-unknown}"
MAIN_FILE="${MAIN_FILE:-main.py}"
START_CMD="${START_CMD:-}"

echo "[BotForge] Starting bot: $BOT_ID"
echo "[BotForge] Runtime: Python $(python3 --version)"

# Health server (Python)
python3 -c "
import http.server, threading, os
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/health':
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'{\"status\":\"ok\"}')
        else:
            self.send_response(404); self.end_headers()
    def log_message(self, *a): pass
t = threading.Thread(target=lambda: http.server.HTTPServer(('',8080),H).serve_forever(), daemon=True)
t.start()
import time; time.sleep(999999)
" &

if [ ! -f "/app/$MAIN_FILE" ]; then
  echo "[BotForge] ERROR: Entry point not found: /app/$MAIN_FILE"
  exit 1
fi

# Add .deps to PYTHONPATH if pip install --target was used
export PYTHONPATH="/app/.deps:${PYTHONPATH:-}"

echo "[BotForge] Launching bot..."
if [ -n "$START_CMD" ]; then
  cd /app && exec sh -c "$START_CMD"
else
  cd /app && exec python3 "$MAIN_FILE"
fi
