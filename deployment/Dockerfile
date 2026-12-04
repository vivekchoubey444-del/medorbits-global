
# ============================================================
# MEDORBITS -- Production Dockerfile
# Node.js 20 | Multi-stage | Non-root | Production optimized
# ============================================================

# ---------- Stage 1: Build ----------
FROM node:20-bookworm-slim AS builder

WORKDIR /app

ENV NODE_ENV=development

# Install dependencies first for Docker layer caching
COPY package*.json ./

# Install dependencies reproducibly when lockfile exists
RUN if [ -f package-lock.json ]; then \
      npm ci; \
    else \
      npm install; \
    fi

# Copy application source
COPY . .

# Build frontend/backend if a build script exists
RUN npm run build --if-present

# Remove development dependencies
RUN npm prune --omit=dev


# ---------- Stage 2: Production ----------
FROM node:20-bookworm-slim AS production

LABEL org.opencontainers.image.title="MEDORBITS"
LABEL org.opencontainers.image.description="MEDORBITS production application"
LABEL org.opencontainers.image.vendor="MEDORBITS"

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=10000

# Security: create a dedicated non-root user
RUN groupadd --system medorbits \
    && useradd --system --gid medorbits --create-home medorbits

# Copy production dependencies and application
COPY --from=builder --chown=medorbits:medorbits /app/package*.json ./
COPY --from=builder --chown=medorbits:medorbits /app/node_modules ./node_modules
COPY --from=builder --chown=medorbits:medorbits /app/ ./

# Remove unnecessary development and temporary files
RUN rm -rf /root/.npm /tmp/* \
    && chown -R medorbits:medorbits /app

USER medorbits

# Application port
EXPOSE 10000

# Health check -- requires GET /health in the application
HEALTHCHECK --interval=30s \
            --timeout=5s \
            --start-period=40s \
            --retries=3 \
    CMD node -e "const http=require('http');const p=process.env.PORT||10000;const r=http.get({host:'127.0.0.1',port:p,path:'/health',timeout:4000},res=>{res.resume();process.exit(res.statusCode>=200&&res.statusCode<400?0:1)});r.on('error',()=>process.exit(1));r.on('timeout',()=>{r.destroy();process.exit(1)})"

# Start MEDORBITS
CMD ["npm", "start"]
