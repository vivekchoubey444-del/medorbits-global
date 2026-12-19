# ==============================================================================
# MEDORBITS GLOBAL
# File: /Dockerfile
# Version: 5.0.0
# Project Version: 3.2.3
# Policy: MO-DOCKER-001
#
# Production Next.js Docker Image
#
# Runtime:
#   Node.js 26
#   npm >= 10.9.0
#   Docker Engine
#   Docker Compose v2
#   External PostgreSQL
#
# Architecture:
#   1. Base image
#   2. Dependency installation
#   3. Next.js standalone build
#   4. Minimal production runtime
#
# Security:
#   - Non-root UID/GID 10001
#   - Multi-stage production build
#   - Standalone Next.js runtime
#   - No development dependencies in runtime
#   - Read-only filesystem compatible
#   - Persistent storage directories
#   - No embedded credentials
#   - Container health monitoring
# ==============================================================================


# ------------------------------------------------------------------------------
# 1. BASE IMAGE
# ------------------------------------------------------------------------------

FROM node:26-bookworm-slim AS base

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false


# ------------------------------------------------------------------------------
# 2. DEPENDENCY INSTALLATION
# ------------------------------------------------------------------------------

FROM base AS dependencies

# Install development dependencies because Next.js and build tools
# may be declared under devDependencies.

COPY package.json package-lock.json ./

RUN npm ci --include=dev \
    && npm cache clean --force


# ------------------------------------------------------------------------------
# 3. NEXT.JS PRODUCTION BUILD
# ------------------------------------------------------------------------------

FROM dependencies AS build

ARG APP_VERSION=3.2.3

ARG API_INTERNAL_BASE_URL=""

# Force standalone output.
# This value is read by the root next.config.js during the build.

ENV NEXT_OUTPUT_MODE=standalone \
    APP_VERSION=${APP_VERSION} \
    API_INTERNAL_BASE_URL=${API_INTERNAL_BASE_URL}

# Copy application source.
# .dockerignore must exclude credentials and local dependencies.

COPY . .

# Verify the required build script exists.
RUN node -e "\
  const p = require('./package.json'); \
  if (!p.scripts || !p.scripts.build) { \
    throw new Error('Missing required npm build script.'); \
  } \
"

# Build must succeed; do not silently skip production builds.
RUN npm run build

# Validate standalone output and prepare production assets.
RUN set -eu; \
    test -f .next/standalone/server.js; \
    mkdir -p .next/standalone/.next/static; \
    if [ -d .next/static ]; then \
      cp -a .next/static/. .next/standalone/.next/static/; \
    fi; \
    if [ -d public ]; then \
      mkdir -p .next/standalone/public; \
      cp -a public/. .next/standalone/public/; \
    fi


# ------------------------------------------------------------------------------
# 4. PRODUCTION RUNTIME
# ------------------------------------------------------------------------------

FROM base AS production

LABEL org.opencontainers.image.title="MedOrbits Global" \
      org.opencontainers.image.description="Medical education, admissions, student services and career guidance platform" \
      org.opencontainers.image.version="3.2.3" \
      org.opencontainers.image.vendor="MedOrbits Global"

# Runtime identity.
# Matches Docker Compose tmpfs UID/GID configuration.

RUN groupadd --system --gid 10001 medorbits \
    && useradd \
       --system \
       --uid 10001 \
       --gid 10001 \
       --home-dir /app \
       --no-create-home \
       --shell /usr/sbin/nologin \
       medorbits

# Copy only the standalone production application.
# No separate production npm installation is necessary.

COPY --from=build --chown=10001:10001 \
    /app/.next/standalone/ ./

# Create persistent storage directories.
# Docker named volumes will mount over these directories.

RUN mkdir -p \
      /app/storage/uploads \
      /app/storage/downloads \
      /app/storage/private \
      /app/logs \
      /app/.next/cache \
    && chown -R 10001:10001 \
      /app/storage \
      /app/logs \
      /app/.next

# Production environment.
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

# Application process runs without root privileges.
USER 10001:10001

# Application port.
EXPOSE 3000

# Container health monitoring.
# Docker Compose also defines its own health check.

HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=60s \
    --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health', {signal: AbortSignal.timeout(4000)}).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# Start the Next.js standalone server.
CMD ["node", "server.js"]

# ==============================================================================
# END OF MEDORBITS DOCKERFILE
# ==============================================================================
