#!/usr/bin/env bash
set -e

# ==============================================================================
# ZERO (Zero Escape Realm Operator) — Monorepo Quickstart Setup
# Runtimes configured: Bun (JS/TS), uv (Python 3.12+), Go 1.22+
# ==============================================================================

CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${CYAN}================================================================================${NC}"
echo -e "${CYAN}  ZERO (Zero Escape Realm Operator) — Unified Monorepo Setup${NC}"
echo -e "${CYAN}================================================================================${NC}"

# 1. Bun Workspaces
echo -e "\n${CYAN}📦 [1/4] Installing Bun workspace dependencies (root, zoo-web, dungeon)...${NC}"
if command -v bun >/dev/null 2>&1; then
  bun install
  echo -e "${GREEN}✓ Bun dependencies installed successfully.${NC}"
else
  echo -e "${RED}✗ Bun not found! Please install Bun: https://bun.sh ('curl -fsSL https://bun.sh/install | bash')${NC}"
  exit 1
fi

# 2. Python environment (zoo-gen) via uv
echo -e "\n${CYAN}🐍 [2/4] Setting up Python environment for zoo-gen...${NC}"
if command -v uv >/dev/null 2>&1; then
  uv sync --directory zoo-gen
  echo -e "${GREEN}✓ Python dependencies synced in zoo-gen via uv.${NC}"
else
  echo -e "${YELLOW}⚠️  'uv' not found. If you plan to compile or mutate levels with zoo-gen, install uv:${NC}"
  echo -e "   curl -LsSf https://astral.sh/uv/install.sh | sh"
fi

# 3. Go binary (zoo-eval)
echo -e "\n${CYAN}🐹 [3/4] Building Go cognitive grader binary (zoo-eval)...${NC}"
if command -v go >/dev/null 2>&1; then
  mkdir -p zoo-eval/bin
  (cd zoo-eval && go build -o bin/zoo-eval ./cmd/zoo-eval)
  echo -e "${GREEN}✓ Built zoo-eval binary at zoo-eval/bin/zoo-eval${NC}"
else
  echo -e "${YELLOW}⚠️  'go' not found. If you plan to run cognitive grading directly, install Go 1.22+:${NC}"
  echo -e "   brew install go (macOS) or https://go.dev/dl/"
fi

# 4. Relate CLI check & auto-installer
echo -e "\n${CYAN}🔍 [4/4] Checking Relate CLI (Native Embedded Cypher Engine)...${NC}"
if command -v relate >/dev/null 2>&1 || [ -x "$HOME/.local/bin/relate" ]; then
  RELATE_VER=$(relate --version 2>/dev/null || "$HOME/.local/bin/relate" --version 2>/dev/null || echo "detected")
  echo -e "${GREEN}✓ Relate CLI detected ($RELATE_VER).${NC}"
else
  echo -e "${YELLOW}ℹ️  Relate CLI not found in PATH. Installing via official installer...${NC}"
  if curl -sSfL https://relatedb.ai/install.sh | bash; then
    echo -e "${GREEN}✓ Relate CLI installed to $HOME/.local/bin/relate.${NC}"
    "$HOME/.local/bin/relate" telemetry off >/dev/null 2>&1 || true
  else
    echo -e "${YELLOW}⚠️  Relate install completed or skipped. In-memory Relate WASM will be used as fallback.${NC}"
  fi
fi

echo -e "\n${CYAN}================================================================================${NC}"
echo -e "${GREEN}🎉 All available runtimes configured and ready!${NC}"
echo -e "${CYAN}================================================================================${NC}"
echo -e "To verify the full suite in ~2 seconds:"
echo -e "  ${GREEN}bun run demo${NC}"
echo -e "To explore interactively:"
echo -e "  • Zoo Escape Web App:   ${CYAN}bun run game:dev${NC}       -> http://localhost:5173"
echo -e "  • Dungeon 3D Swarm:     ${CYAN}bun run dungeon-demo${NC}   -> http://localhost:3000"
echo -e "  • Architecture Explorer:${CYAN}./explorer/bin/explorer serve${NC} -> http://localhost:8080"
echo ""
