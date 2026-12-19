# =============================================================================
# MEDORBITS GLOBAL
# PRODUCTION WEB DOCKERFILE
# =============================================================================
#
# File:          deployment/Dockerfile
# Version:       2.1.0
# Component:     web
# Runtime:       Node.js >= 22
# Base image:    Debian Bookworm Slim
# Build context: Repository root
#
# Build:
#   docker build -f deployment/Dockerfile -t medorbits:latest .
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
# - Application runs as the non-root node user.
#
# =============================================================================
# SECURITY POLICY
# =============================================================================
#
# - Non-root runtime.
# - Restrictive file permissions.
# - No embedded application secrets.
# - No privileged container requirements.
# - SIGTERM shutdown support.
# - Build-time entrypoint validation.
# - Configurable health endpoint.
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

LABEL org.opencontainers.image.vendor="MedOrbits"

LABEL org.opencontainers.image.version="2.1.0"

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

WORKDIR /app


# =============================================================================
# 06. COPY PACKAGE MANIFESTS
# =============================================================================
#
# Dependency manifests are copied separately to preserve Docker caching.
#
# Missing package-lock.json intentionally fails the build.
#
# =============================================================================

COPY --chown=node:node package.json package-lock.json ./


# =============================================================================
# 07. NON-ROOT DEPENDENCY INSTALLATION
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
# .dockerignore must exclude:
# - .git/
# - .env files containing secrets
# - node_modules/
# - local caches
# - private keys and certificates
# - generated deployment reports
#
# =============================================================================

COPY --chown=node:node . .


# =============================================================================
# 09. BUILD-TIME VALIDATION
# =============================================================================

RUN set -eu; \
    test -f /app/package.json; \
    test -f /app/package-lock.json; \
    test -f /app/server.js; \
    test -f /app/deployment/entrypoint.sh; \
    test -r /app/server.js; \
    test -r /app/deployment/entrypoint.sh; \
    chmod 755 /app/deployment/entrypoint.sh; \
    node --version; \
    npm --version; \
    node -e " \
        const required = Number(process.env.NODE_VERSION_MIN); \
        const actual = Number(process.versions.node.split('.')[0]); \
        if (!Number.isInteger(required) || actual < required) { \
            console.error('Unsupported Node.js runtime:', process.version); \
            process.exit(1); \
        } \
    "; \
    node --check /app/server.js


# =============================================================================
# 10. RUNTIME PERMISSIONS
# =============================================================================
#
# The application executes as node.
#
# Persistent uploads, temporary files, and runtime state should use
# explicitly provisioned writable directories or mounted volumes.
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
# Override HEALTHCHECK_PATH if the deployed server uses another route.
#
# This check requires the application to return a successful HTTP response.
# It does not replace external readiness, database, or infrastructure checks.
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
        const url = 'http://127.0.0.1:' + port + path; \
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
# 15. DEFAULT COMMAND
# =============================================================================
#
# The entrypoint script must define the default application startup behavior.
# Its implementation must also preserve Docker command overrides correctly.
#
# =============================================================================

CMD []


# =============================================================================
# END OF FILE
# MEDORBITS PRODUCTION WEB DOCKERFILE
# =============================================================================
