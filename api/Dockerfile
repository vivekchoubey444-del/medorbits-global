# =============================================================================
# MEDORBITS API -- PRODUCTION DOCKER IMAGE
# File: /api/Dockerfile
# Version: 2.0.0
# Runtime: Node.js 22 / Debian Bookworm Slim
# =============================================================================

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=4000 \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_FUND=false

WORKDIR /workspace/api

# Install production dependencies from the committed lockfile.
COPY api/package.json api/package-lock.json ./

RUN npm ci \
    --omit=dev \
    --ignore-scripts \
    --no-audit \
    --no-fund \
    && npm cache clean --force

# Copy API application source.
COPY api/ ./

# Include PostgreSQL schema and migration assets.
COPY database/postgresql/ /workspace/database/postgresql/

# Use the unprivileged Node.js account.
USER node

EXPOSE 4000

# API health check.
HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=20s \
    --retries=3 \
    CMD node -e "const h=require('node:http');const r=h.get('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health',x=>{x.resume();process.exit(x.statusCode>=200&&x.statusCode<400?0:1)});r.on('error',()=>process.exit(1))"

# Start the API server.
CMD ["node", "app.js"]
