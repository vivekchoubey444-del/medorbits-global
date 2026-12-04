
# =============================================================================
# MEDORBITS | PRODUCTION DOCKERFILE
# File: /Dockerfile
# Project version: 3.0.0
# Dockerfile revision: 2.0.0
# Runtime: Node.js 22 LTS
# Package manager: npm
# =============================================================================

# -----------------------------------------------------------------------------
# 1. Build stage
# -----------------------------------------------------------------------------

FROM node:22-bookworm-slim AS builder

WORKDIR /app

ENV NODE_ENV=development

# Copy dependency manifests first for Docker layer caching.
COPY package.json package-lock.json ./

# Install all dependencies required for building.
RUN npm ci --include=dev --no-audit --no-fund

# Copy application source.
COPY . .

# Run the build script if one is defined.
RUN npm run build --if-present

# Remove development dependencies before transferring the application.
RUN npm prune --omit=dev --no-audit --no-fund \
    && npm cache clean --force


# -----------------------------------------------------------------------------
# 2. Production runtime stage
# -----------------------------------------------------------------------------

FROM node:22-bookworm-slim AS production

LABEL org.opencontainers.image.title="MedOrbits"
LABEL org.opencontainers.image.description="MedOrbits production application"
LABEL org.opencontainers.image.version="3.0.0"
LABEL org.opencontainers.image.vendor="MedOrbits"

WORKDIR /app

# Production environment.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    NODE_OPTIONS=--enable-source-maps

# Copy application and pruned production dependencies.
COPY --from=builder --chown=node:node /app /app

# Create writable application storage directories.
RUN mkdir -p \
    /app/storage/private \
    /app/storage/temporary \
    /app/storage/logs \
    && chown -R node:node /app/storage \
    && chmod 750 /app/storage \
    && chmod 700 /app/storage/private

# Run without root privileges.
USER node

# Application port.
EXPOSE 3000

# Start the Express application.
CMD ["node", "server.js"]

# =============================================================================
# END OF MEDORBITS DOCKERFILE
# =============================================================================
