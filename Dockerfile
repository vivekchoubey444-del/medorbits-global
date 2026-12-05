
# ============================================================
# MEDORBITS -- Production Dockerfile
# Node.js 22 / Debian Bookworm Slim
# ============================================================

# ----------------------------
# Dependency installation
# ----------------------------
FROM node:22-bookworm-slim AS dependencies

ENV NODE_ENV=production

WORKDIR /app

# Copy package manifests first for better Docker layer caching.
COPY package.json package-lock.json ./

# Install production dependencies from the lockfile.
# Lifecycle scripts are disabled to reduce supply-chain risk.
RUN npm ci \
    --omit=dev \
    --ignore-scripts \
    --no-audit \
    --no-fund \
    && npm cache clean --force


# ----------------------------
# Production runtime
# ----------------------------
FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    NODE_OPTIONS=--enable-source-maps

WORKDIR /app

# Copy installed production dependencies.
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules

# Copy application manifests.
COPY --chown=node:node package.json package-lock.json ./

# Copy application source.
COPY --chown=node:node . .

# Prepare writable runtime directories.
RUN mkdir -p \
        /app/storage/private \
        /app/storage/temporary \
        /app/storage/logs \
    && chown -R node:node /app/storage \
    && chmod 750 /app/storage \
    && chmod 750 /app/storage/private \
    && chmod 750 /app/storage/temporary \
    && chmod 750 /app/storage/logs

# Run without root privileges.
USER node

EXPOSE 3000

# Application health check.
# The application must expose GET /health and return HTTP 200.
HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=30s \
    --retries=3 \
    CMD node -e "const http=require('node:http');const req=http.get({hostname:'127.0.0.1',port:Number(process.env.PORT||3000),path:'/health',timeout:4000},res=>{res.resume();process.exit(res.statusCode===200?0:1)});req.on('timeout',()=>req.destroy(new Error('Health check timeout')));req.on('error',()=>process.exit(1));"

CMD ["node", "server.js"]
