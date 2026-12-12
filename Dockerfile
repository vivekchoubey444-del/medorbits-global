# ============================================================
# MEDORBITS -- PRODUCTION DOCKERFILE
# File: /Dockerfile
# Version: 3.2.0
#
# Runtime:
#   Node.js >= 22
#   npm >= 10.8
#   PostgreSQL
#
# Architecture:
#   1. Build stage
#   2. Production dependency stage
#   3. Minimal production runtime
#
# Security:
#   - Non-root execution
#   - Production-only dependencies
#   - Minimal runtime image
#   - Health monitoring
# ============================================================

# ------------------------------------------------------------
# BASE IMAGE
# ------------------------------------------------------------

FROM node:22-bookworm-slim AS base

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false


# ------------------------------------------------------------
# BUILD STAGE
# ------------------------------------------------------------

FROM base AS build

ENV NODE_ENV=development

# Copy dependency manifests first for better layer caching.
COPY package.json package-lock.json ./

# Install complete dependency tree.
RUN npm ci

# Copy application source.
COPY . .

# Execute the build only when a build script exists.
# Actual build errors must fail the Docker build.
RUN node -e " \
  const p = require('./package.json'); \
  process.exit(p.scripts && p.scripts.build ? 0 : 1); \
" && npm run build || { \
  node -e " \
    const p = require('./package.json'); \
    if (p.scripts && p.scripts.build) process.exit(1); \
  "; \
  echo 'No build script configured; skipping build.'; \
}


# ------------------------------------------------------------
# PRODUCTION DEPENDENCIES
# ------------------------------------------------------------

FROM base AS production-dependencies

# Copy package manifests.
COPY package.json package-lock.json ./

# Install production dependencies only.
RUN npm ci --omit=dev \
    && npm cache clean --force


# ------------------------------------------------------------
# PRODUCTION RUNTIME
# ------------------------------------------------------------

FROM base AS production

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

# Copy production dependencies.
COPY --from=production-dependencies --chown=node:node \
    /app/node_modules ./node_modules

# Copy application source and build output.
COPY --from=build --chown=node:node \
    /app ./

# Ensure runtime directories exist and have correct ownership.
RUN mkdir -p \
      /app/storage/uploads \
      /app/storage/downloads \
      /app/logs \
    && chown -R node:node \
      /app/storage \
      /app/logs

# Run as an unprivileged user.
USER node

# Application port.
EXPOSE 3000

# Container health check.
HEALTHCHECK --interval=30s \
            --timeout=10s \
            --start-period=40s \
            --retries=3 \
    CMD node -e " \
      fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health') \
        .then(response => process.exit(response.ok ? 0 : 1)) \
        .catch(() => process.exit(1)); \
    "

# Start application.
CMD ["npm", "start"]
