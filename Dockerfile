
# =============================================================================
# MEDORBITS | PRODUCTION DOCKERFILE
# File: /Dockerfile
# Project version: 3.0.0
# Dockerfile revision: 1.0.0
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
COPY package.json package-lock.json .npmrc ./

# Install dependencies using the committed lockfile.
RUN npm ci

# Copy application source.
COPY . .

# Run the build script when one is defined.
RUN npm run build --if-present

# Remove development dependencies after the build.
RUN npm prune --omit=dev \
    && npm cache clean --force


# -----------------------------------------------------------------------------
# 2. Production runtime stage
# -----------------------------------------------------------------------------

FROM node:22-bookworm-slim AS production

LABEL org.opencontainers.image.title="MedOrbits"
LABEL org.opencontainers.image.description="MedOrbits production application"
LABEL org.opencontainers.image.version="3.0.0"

WORKDIR /app

# Production environment.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    NODE_OPTIONS=--enable-source-maps

# Create application directories.
RUN mkdir -p \
    /app/storage/private \
    /app/storage/temporary \
    /app/storage/logs \
    && chown -R node:node /app

# Copy application and production dependencies.
COPY --from=builder --chown=node:node /app /app

# Run without root privileges.
USER node

# Application port.
EXPOSE 3000

# Start the Express application.
CMD ["node", "server.js"]

# =============================================================================
# END OF MEDORBITS DOCKERFILE
# =============================================================================
