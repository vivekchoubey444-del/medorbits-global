
# ============================================================
# MEDORBITS GLOBAL
# File: /Dockerfile
# Version: 4.0.0
#
# Production Docker Image
#
# Runtime:
#   Node.js >= 22
#   npm >= 10.8
#   PostgreSQL (external service)
#
# Architecture:
#   1. Base image
#   2. Application build
#   3. Production dependencies
#   4. Minimal production runtime
#
# Security:
#   - Non-root execution
#   - Production-only runtime dependencies
#   - Multi-stage build
#   - No build dependencies in runtime
#   - Health monitoring
#   - Container-owned writable directories
# ============================================================


# ------------------------------------------------------------
# 1. BASE IMAGE
# ------------------------------------------------------------

FROM node:26-bookworm-slim AS base

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false


# ------------------------------------------------------------
# 2. APPLICATION BUILD
# ------------------------------------------------------------

FROM base AS build

ENV NODE_ENV=development

# Copy dependency manifests first for layer caching.
COPY package.json package-lock.json ./

# Install complete dependency tree.
RUN npm ci

# Copy application source.
COPY . .

# Run the build only when a build script exists.
# Build failures must stop the Docker build.
RUN if node -e "\
    const p = require('./package.json'); \
    process.exit(p.scripts && p.scripts.build ? 0 : 1); \
  "; then \
    npm run build; \
  else \
    echo 'No build script configured; skipping build.'; \
  fi

# Remove development dependencies before transferring source.
# Production dependencies are installed in a separate stage.
RUN rm -rf /app/node_modules \
    && npm cache clean --force


# ------------------------------------------------------------
# 3. PRODUCTION DEPENDENCIES
# ------------------------------------------------------------

FROM base AS production-dependencies

ENV NODE_ENV=production

# Copy dependency manifests.
COPY package.json package-lock.json ./

# Install production dependencies only.
RUN npm ci --omit=dev \
    && npm cache clean --force


# ------------------------------------------------------------
# 4. PRODUCTION RUNTIME
# ------------------------------------------------------------

FROM base AS production

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

# Copy application source and build output.
# Build-stage node_modules have already been removed.
COPY --from=build --chown=node:node /app/ ./

# Copy production dependencies separately.
COPY --from=production-dependencies --chown=node:node \
    /app/node_modules ./node_modules

# Create writable runtime directories.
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

# Container health monitoring.
HEALTHCHECK \
    --interval=30s \
    --timeout=10s \
    --start-period=40s \
    --retries=3 \
    CMD node -e "\
      fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health') \
        .then(response => process.exit(response.ok ? 0 : 1)) \
        .catch(() => process.exit(1)); \
    "

# Start the application.
CMD ["npm", "start"]
