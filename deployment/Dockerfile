# =============================================================================
# MEDORBITS GLOBAL
# PRODUCTION WEB DOCKERFILE
# =============================================================================
#
# File:          deployment/Dockerfile
# Version:       2.0.0
# Component:     web
# Runtime:       Node.js >= 22
# Base image:    Debian Bookworm Slim
# Build context: Repository root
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
#
# =============================================================================


# =============================================================================
# 01. BASE IMAGE
# =============================================================================

FROM node:25-bookworm-slim


# =============================================================================
# 02. OCI IMAGE METADATA
# =============================================================================

LABEL org.opencontainers.image.title="MedOrbits"

LABEL org.opencontainers.image.description="MedOrbits Production Web Application"

LABEL org.opencontainers.image.vendor="MedOrbits"

LABEL org.opencontainers.image.version="2.0.0"

LABEL org.opencontainers.image.component="web"

LABEL org.opencontainers.image.licenses="UNLICENSED"

LABEL org.opencontainers.image.base.name="node:22-bookworm-slim"


# =============================================================================
# 03. BUILD ARGUMENTS
# =============================================================================

ARG APP_VERSION=3.0.6

ARG NODE_VERSION_MIN=22


# =============================================================================
# 04. RUNTIME ENVIRONMENT
# =============================================================================

ENV NODE_ENV=production \
    APP_NAME=MedOrbits \
    APP_VERSION=${APP_VERSION} \
    APP_ROOT=/app \
    APP_ENTRYPOINT=server.js \
    NODE_VERSION_MIN=${NODE_VERSION_MIN} \
    HOST=0.0.0.0 \
    PORT=3000 \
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
# Copy dependency manifests separately to preserve Docker layer caching.
#
# A missing package-lock.json intentionally fails the build.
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
# .dockerignore must exclude secrets, local dependencies, Git metadata,
# generated reports, development artifacts and unnecessary files.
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
        const major = Number(process.versions.node.split('.')[0]); \
        if (major < Number(process.env.NODE_VERSION_MIN)) { \
            console.error('Unsupported Node.js runtime:', process.version); \
            process.exit(1); \
        } \
    "; \
    node --check /app/server.js


# =============================================================================
# 10. RUNTIME PERMISSIONS
# =============================================================================
#
# The application runs as the node user.
#
# Do not make the entire application directory writable by every user.
# Persistent upload and temporary directories should be provisioned
# separately with appropriate ownership and volume permissions.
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
# Requires the application to expose GET /health.
#
# This check runs inside the container and does not replace external
# gateway, API, or deployment health checks.
#
# =============================================================================

HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=40s \
    --retries=3 \
    CMD node -e " \
        const port = process.env.PORT || '3000'; \
        fetch('http://127.0.0.1:' + port + '/health', { \
            signal: AbortSignal.timeout(4000) \
        }) \
        .then(response => { \
            if (!response.ok) process.exit(1); \
        }) \
        .catch(() => process.exit(1)); \
    "


# =============================================================================
# 14. CONTAINER ENTRYPOINT
# =============================================================================

ENTRYPOINT ["/app/deployment/entrypoint.sh"]


# =============================================================================
# 15. DEFAULT COMMAND
# =============================================================================
#
# Empty CMD means the entrypoint starts APP_ENTRYPOINT by default.
#
# Docker command overrides remain supported:
#
# docker run medorbits node --version
# docker run medorbits npm --version
# docker run medorbits sh
#
# =============================================================================

CMD []


# =============================================================================
# END OF FILE
# MEDORBITS PRODUCTION WEB DOCKERFILE
# =============================================================================
