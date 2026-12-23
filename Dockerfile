# ==============================================================================
# MEDORBITS GLOBAL
# File: /Dockerfile
# Version: 5.2.0
# Project Version: 3.2.3
# Policy: MO-DOCKER-001
#
# Runtime:
#   Node.js 22.19.0
#   Express 4
#   PostgreSQL external
#
# Architecture:
#   Production dependency stage
#   Minimal Express runtime
#
# ==============================================================================

FROM node:22.19.0-bookworm-slim AS dependencies

WORKDIR /app

ENV NODE_ENV=production \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false

# Native dependency build requirements.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       python3 \
       make \
       g++ \
    && rm -rf /var/lib/apt/lists/*

# Copy root and workspace manifests.
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json

# Install only production dependencies.
RUN npm ci --omit=dev --no-audit --no-fund \
    && npm cache clean --force


# ==============================================================================
# PRODUCTION RUNTIME
# ==============================================================================

FROM node:22.19.0-bookworm-slim AS production

WORKDIR /app

LABEL org.opencontainers.image.title="MedOrbits Global" \
      org.opencontainers.image.description="Medical education, admissions, student services, career guidance and recruitment platform" \
      org.opencontainers.image.version="3.2.3" \
      org.opencontainers.image.vendor="MedOrbits Global"

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    NODE_OPTIONS=--enable-source-maps \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# Create a dedicated unprivileged runtime identity.
RUN groupadd --system --gid 10001 medorbits \
    && useradd \
       --system \
       --uid 10001 \
       --gid 10001 \
       --home-dir /app \
       --no-create-home \
       --shell /usr/sbin/nologin \
       medorbits

# Copy production dependencies.
COPY --from=dependencies --chown=10001:10001 \
    /app/node_modules ./node_modules

# Copy application source.
COPY --chown=10001:10001 . .

# Create writable runtime directories.
RUN mkdir -p \
      /app/storage/uploads \
      /app/storage/downloads \
      /app/storage/private \
      /app/logs \
    && chown -R 10001:10001 \
      /app/storage \
      /app/logs

# Runtime identity.
USER 10001:10001

EXPOSE 3000

# Liveness health check.
HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=60s \
    --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/health/live', {signal: AbortSignal.timeout(4000)}).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# Start the Express server.
CMD ["node", "server.js"]

# ==============================================================================
# END OF MEDORBITS DOCKERFILE
# ==============================================================================
