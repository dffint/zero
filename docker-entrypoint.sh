#!/usr/bin/env bash
set -e

# Handle custom subcommands
if [ "$1" = "demo" ]; then
  exec bun run demo
elif [ "$1" = "dungeon-demo" ]; then
  exec bun run dungeon-demo
elif [ "$1" = "test" ] || [ "$1" = "test:all" ]; then
  exec bun run test:all
elif [ "$1" = "bash" ] || [ "$1" = "sh" ]; then
  exec /bin/bash "${@:2}"
elif [ "$#" -gt 0 ] && [ "$1" != "serve" ]; then
  exec "$@"
fi

# Default mode: "serve" or no arguments
echo "================================================================================"
echo "  🚀 ZERO (Zero Escape Realm Operator) — Docker Container Booting"
echo "================================================================================"

# Run automated suite verification
bun run demo

echo "================================================================================"
echo "  🌐 Launching Web Frontends & WebSocket Game Servers..."
echo "================================================================================"

# Trap SIGINT/SIGTERM to cleanly stop child processes
cleanup() {
  echo -e "\n🛑 Stopping all services..."
  kill $(jobs -p) 2>/dev/null || true
  exit 0
}
trap cleanup SIGINT SIGTERM

# 1. Dungeon Authoritative WebSocket Server (Port 3000)
bun --cwd dungeon server.ts --ws &
DUNGEON_PID=$!

# 2. Zoo Escape Relate WASM Web Client (Port 5173)
bun --cwd zoo-web dev --host 0.0.0.0 --port 5173 &
ZOO_PID=$!

# 3. Architecture Explorer Presentation Server (Port 8080)
python3 explorer/bin/explorer serve --port 8080 &
EXPLORER_PID=$!

echo ""
echo "================================================================================"
echo "  🎉 All ZERO services are running and accessible:"
echo "================================================================================"
echo "  • Dungeon 3D Spatial Escape: http://localhost:3000/"
echo "  • Zoo Escape Web App:        http://localhost:5173/"
echo "  • Architecture Explorer:     http://localhost:8080/"
echo "================================================================================"
echo "Press Ctrl+C to stop all servers."
echo ""

# Wait on background processes
wait
