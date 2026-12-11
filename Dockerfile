# ==============================================================================
# Stage 1: Build Go cognitive difficulty grader (zoo-eval)
# ==============================================================================
FROM golang:1.22-bookworm AS go-builder

WORKDIR /build
COPY zoo-eval/ ./zoo-eval/
RUN cd zoo-eval && CGO_ENABLED=0 go build -o /build/bin/zoo-eval ./cmd/zoo-eval

# ==============================================================================
# Stage 2: Final Multi-Runtime Container (Bun + Python 3.12/uv + Go 1.22)
# ==============================================================================
FROM oven/bun:debian AS final

LABEL maintainer="ZERO Team"
LABEL description="ZERO (Zero Escape Realm Operator) — NODES 2026 Hackathon Multi-Runtime Container"

# Install system dependencies (Python 3, venv, curl, procps, openssh-client for relate signature check)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    curl \
    ca-certificates \
    procps \
    git \
    openssh-client \
    && rm -rf /var/lib/apt/lists/*

# Install Relate CLI (Native Embedded Cypher Engine)
RUN curl -sSfL https://relatedb.ai/install.sh | bash \
    && cp /root/.local/bin/relate /usr/local/bin/relate \
    && relate telemetry off

# Install Astral uv (Python package & venv manager)
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Copy Go toolchain and pre-built zoo-eval binary from Stage 1
COPY --from=go-builder /usr/local/go /usr/local/go
ENV PATH="/usr/local/go/bin:${PATH}"

WORKDIR /app

# Copy dependency specifications first for Docker layer caching
COPY package.json ./
COPY zoo-web/package.json ./zoo-web/
COPY dungeon/package.json ./dungeon/

# Install Bun workspace dependencies
RUN bun install

# Copy monorepo source code
COPY . .

# Sync Python environment in zoo-gen
RUN uv sync --directory zoo-gen

# Copy pre-compiled Go binary from Stage 1
RUN mkdir -p zoo-eval/bin
COPY --from=go-builder /build/bin/zoo-eval ./zoo-eval/bin/zoo-eval

# Ensure entrypoint and setup scripts are executable
RUN chmod +x setup.sh docker-entrypoint.sh zoo-eval/bin/zoo-eval

# Default host for Ollama LLM connections from inside Docker (points to host machine)
ENV OLLAMA_HOST=http://host.docker.internal:11434

# Expose service ports:
#   3000: Dungeon 3D Spatial Escape (Authoritative WebSocket Server)
#   5173: Zoo Escape Web App (Vite Dev Server)
#   8080: Architecture Explorer (Interactive 3D Presentation)
EXPOSE 3000 5173 8080

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["serve"]
