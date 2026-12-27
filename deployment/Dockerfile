# =============================================================================
# MEDORBITS GLOBAL
# PRODUCTION WEB DOCKERFILE
# =============================================================================
#
# File:          deployment/Dockerfile
# Version:       2.2.0
# Component:     web
# Runtime:       Node.js >= 22
# Base image:    Debian Bookworm Slim
# Build context: Repository root
#
# Build:
#   docker build -f deployment/Dockerfile \
#       --build-arg APP_VERSION=3.2.3 \
#       -t medorbits:latest .
#
# Run:
#   docker run --rm -p 3000:3000 medorbits:latest
#
# =============================================================================
# DEPENDENCY POLICY
# =============================================================================
#
# - package.json is mandatory.
# - package-lock.json is mandatory.
# - npm ci is the exclusive dependency installation method.
# - Development dependencies are excluded.
# - No npm install fallback.
# - No dependency installation during container startup.
# - Dependencies are installed as the non-root node user.
#
# =============================================================================
# SECURITY POLICY
# =============================================================================
#
# - Application runs as non-root node user.
# - Application source is root-owned and read-only to node.
# - Runtime writable locations must be explicitly provisioned.
# - No embedded application secrets.
# - No privileged container requirements.
# - SIGTERM shutdown support.
# - Build-time entrypoint and runtime validation.
# - Configurable HTTP health endpoint.
#
# =============================================================================


# =============================================================================
# 01. BASE IMAGE
# =============================================================================

FROM node:22-bookworm-slim


# =============================================================================
# 02. OCI IMAGE METADATA
# =============================================================================

LABEL org.opencontainers.image.title="MedOrbits"

LABEL org.opencontainers.image.description="MedOrbits Production Web Application"

LABEL org.opencontainers.image.vendor="MedOrbits Global"

LABEL org.opencontainers.image.version="2.2.0"

LABEL org.opencontainers.image.component="web"

LABEL org.opencontainers.image.licenses="UNLICENSED"

LABEL org.opencontainers.image.base.name="node:22-bookworm-slim"


# =============================================================================
# 03. BUILD ARGUMENTS
# =============================================================================

ARG APP_VERSION=unknown

ARG NODE_VERSION_MIN=22


# =============================================================================
# 04. RUNTIME ENVIRONMENT
# =============================================================================

ENV NODE_ENV=production \
    APP_NAME="MedOrbits Global" \
    APP_VERSION=${APP_VERSION} \
    APP_ROOT=/app \
    APP_ENTRYPOINT=server.js \
    NODE_VERSION_MIN=${NODE_VERSION_MIN} \
    HOST=0.0.0.0 \
    PORT=3000 \
    HEALTHCHECK_PATH=/api/health \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_PROGRESS=false \
    NPM_CONFIG_CACHE=/home/node/.npm \
    NPM_CONFIG_LOGLEVEL=warn \
    TZ=UTC


# =============================================================================
# 05. APPLICATION DIRECTORY
# =============================================================================
#
# Explicit ownership is required because npm ci runs as node.
#
# =============================================================================

WORKDIR /app

RUN install -d -o node -g node /app


# =============================================================================
# 06. COPY DEPENDENCY MANIFESTS
# =============================================================================
#
# Copy manifests separately to preserve Docker build caching.
#
# A missing package-lock.json intentionally fails the build.
#
# =============================================================================

COPY --chown=node:node package.json package-lock.json ./


# =============================================================================
# 07. PRODUCTION DEPENDENCY INSTALLATION
# =============================================================================
#
# Install dependencies as the non-root node user.
#
# npm ci:
# - Requires package-lock.json.
# - Enforces lockfile consistency.
# - Does not modify the lockfile.
# - Excludes development dependencies.
#
# =============================================================================

USER node

RUN npm ci \
    --omit=dev \
    --no-audit \
    --no-fund \
    --prefer-offline


# =============================================================================
# 08. COPY APPLICATION SOURCE
# =============================================================================
#
# Build context must be the repository root.
#
# Application source is root-owned so the runtime user cannot modify it.
#
# .dockerignore MUST exclude:
# - .git/
# - .env and other secret-bearing environment files
# - node_modules/
# - Python caches and test caches
# - local caches
# - private keys and certificates
# - generated reports
# - local uploads and temporary data
#
# =============================================================================

USER root

COPY --chown=root:root . .


# =============================================================================
# 09. BUILD-TIME VALIDATION
# =============================================================================

RUN set -eu; \
    test -f /app/package.json; \
    test -f /app/package-lock.json; \
    test -f /app/server.js; \
    test -f /app/deployment/entrypoint.sh; \
    test -d /app/node_modules; \
    test -r /app/package.json; \
    test -r /app/package-lock.json; \
    test -r /app/server.js; \
    test -r /app/deployment/entrypoint.sh; \
    chown -R root:root /app; \
    chmod 755 /app; \
    chmod 755 /app/deployment; \
    chmod 755 /app/deployment/entrypoint.sh; \
    node --version; \
    npm --version; \
    node -e " \
        const required = Number(process.env.NODE_VERSION_MIN); \
        const actual = Number(process.versions.node.split('.')[0]); \
        if (!Number.isInteger(required) || required < 22 || actual < required) { \
            console.error('Unsupported Node.js runtime:', process.version); \
            process.exit(1); \
        } \
    "; \
    node --check /app/server.js; \
    node -e " \
        const pkg = require('/app/package.json'); \
        if (!pkg.name || !pkg.version) { \
            console.error('Invalid application package metadata.'); \
            process.exit(1); \
        } \
    "


# =============================================================================
# 10. RUNTIME USER
# =============================================================================
#
# Application source and dependencies remain read-only to the runtime user.
#
# Provision writable directories explicitly when required by the application.
# Prefer mounted volumes for persistent user uploads and application state.
#
# Do not make the entire application directory world-writable.
#
# =============================================================================

USER node


# =============================================================================
# 11. NETWORK CONFIGURATION
# =============================================================================

EXPOSE 3000


# =============================================================================
# 12. CONTAINER STOP SIGNAL
# =============================================================================

STOPSIGNAL SIGTERM


# =============================================================================
# 13. DOCKER HEALTH CHECK
# =============================================================================
#
# Default endpoint:
#   GET /api/health
#
# Override HEALTHCHECK_PATH when the deployed server uses another route.
#
# The application must return a successful HTTP response.
#
# This check does not replace external readiness, database, or infrastructure
# monitoring.
#
# =============================================================================

HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=40s \
    --retries=3 \
    CMD node -e " \
        const port = process.env.PORT || '3000'; \
        const path = process.env.HEALTHCHECK_PATH || '/api/health'; \
        const url = new URL(path, 'http://127.0.0.1:' + port); \
        fetch(url, { \
            signal: AbortSignal.timeout(4000) \
        }) \
        .then(response => { \
            if (!response.ok) { \
                console.error('Health check failed:', response.status); \
                process.exit(1); \
            } \
        }) \
        .catch(error => { \
            console.error('Health check error:', error.message); \
            process.exit(1); \
        }); \
    "


# =============================================================================
# 14. CONTAINER ENTRYPOINT
# =============================================================================

ENTRYPOINT ["/app/deployment/entrypoint.sh"]


# =============================================================================
# 15. DEFAULT APPLICATION COMMAND
# =============================================================================
#
# The entrypoint must execute the supplied command using:
#
#   exec "$@"
#
# This preserves SIGTERM delivery and supports docker run command overrides.
#
# =============================================================================

CMD ["node", "server.js"]


# =============================================================================
# END OF FILE
# MEDORBITS PRODUCTION WEB DOCKERFILE
# =============================================================================
