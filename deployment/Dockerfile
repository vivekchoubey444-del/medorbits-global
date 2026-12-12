# ============================================================
# MEDORBITS - PRODUCTION WEB DOCKERFILE
# File: deployment/Dockerfile
# Version: 1.1.0
#
# Build context: Repository root
# Runtime: Node.js 22
# Application: Main MedOrbits web application
#
# Dependency policy:
#   - package-lock.json is mandatory
#   - npm ci is used exclusively
#   - Development dependencies are excluded
#   - No fallback to npm install
# ============================================================

FROM node:22-bookworm-slim

# ------------------------------------------------------------
# Runtime metadata
# ------------------------------------------------------------

LABEL maintainer="MedOrbits"
LABEL application="MedOrbits"
LABEL component="web"
LABEL version="1.1.0"

# ------------------------------------------------------------
# Runtime environment
# ------------------------------------------------------------

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

WORKDIR /app

# ------------------------------------------------------------
# Lockfile-first dependency installation
# ------------------------------------------------------------

COPY --chown=node:node package.json package-lock.json ./

# Install dependencies as the non-root runtime user.
USER node

RUN npm ci \
    --omit=dev \
    --no-audit \
    --no-fund \
    --prefer-offline \
    && npm cache clean --force

# ------------------------------------------------------------
# Application source
# ------------------------------------------------------------

COPY --chown=node:node . .

# ------------------------------------------------------------
# Entrypoint validation and permissions
# ------------------------------------------------------------

RUN test -f /app/deployment/entrypoint.sh \
    && chmod 755 /app/deployment/entrypoint.sh \
    && test -f /app/server.js

# ------------------------------------------------------------
# Network
# ------------------------------------------------------------

EXPOSE 3000

# ------------------------------------------------------------
# Container startup
# ------------------------------------------------------------

ENTRYPOINT ["/app/deployment/entrypoint.sh"]

CMD []
