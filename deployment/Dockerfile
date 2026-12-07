
# ============================================================
# MEDORBITS - PRODUCTION WEB DOCKERFILE
# File: deployment/Dockerfile
# Version: 1.0.0
#
# Build context: Repository root
# Runtime: Node.js 22
# Application: Main MedOrbits web application
# ============================================================

FROM node:22-bookworm-slim

# ------------------------------------------------------------
# Runtime metadata
# ------------------------------------------------------------

LABEL maintainer="MedOrbits"
LABEL application="MedOrbits"
LABEL component="web"
LABEL version="1.0.0"

# ------------------------------------------------------------
# Runtime environment
# ------------------------------------------------------------

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

WORKDIR /app

# ------------------------------------------------------------
# Install production dependencies
# ------------------------------------------------------------

COPY --chown=node:node package.json package-lock.json ./

RUN npm ci \
    --omit=dev \
    --no-audit \
    --no-fund \
    && npm cache clean --force

# ------------------------------------------------------------
# Copy application source
# ------------------------------------------------------------

COPY --chown=node:node . .

# ------------------------------------------------------------
# Install container entrypoint
# ------------------------------------------------------------

COPY --chown=node:node deployment/entrypoint.sh \
    /app/deployment/entrypoint.sh

RUN chmod 755 /app/deployment/entrypoint.sh

# ------------------------------------------------------------
# Security
# ------------------------------------------------------------

USER node

# ------------------------------------------------------------
# Network
# ------------------------------------------------------------

EXPOSE 3000

# ------------------------------------------------------------
# Container startup
# ------------------------------------------------------------

ENTRYPOINT ["/app/deployment/entrypoint.sh"]

# Empty CMD allows entrypoint.sh to perform its default
# Node.js runtime validation and launch server.js.
CMD []
