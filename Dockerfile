
# ============================================================
# MEDORBITS -- PRODUCTION DOCKERFILE
# File: /Dockerfile
# Node.js >= 22 | PostgreSQL
# ============================================================

# ---------- Build stage ----------
FROM node:22-bookworm-slim AS build

WORKDIR /app

ENV NODE_ENV=development

# Install dependencies using the lockfile
COPY package.json package-lock.json ./

RUN npm ci

# Copy application source
COPY . .

# Run build only when a build script exists
RUN node -e "const p=require('./package.json'); process.exit(p.scripts?.build ? 0 : 1)" \
    && npm run build \
    || echo "No build script configured; skipping build"

# ---------- Production stage ----------
FROM node:22-bookworm-slim AS production

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

WORKDIR /app

# Install production dependencies
COPY package.json package-lock.json ./

RUN npm ci --omit=dev \
    && npm cache clean --force

# Copy application files from build stage
COPY --from=build --chown=node:node /app ./

# Create runtime directories
RUN mkdir -p /app/storage/uploads \
             /app/storage/downloads \
             /app/logs \
    && chown -R node:node /app

# Use non-root user
USER node

EXPOSE 3000

# Container health check
HEALTHCHECK --interval=30s \
            --timeout=10s \
            --start-period=40s \
            --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Start application
CMD ["npm", "start"]
