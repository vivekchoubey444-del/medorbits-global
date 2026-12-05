FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=4000
WORKDIR /workspace/api
COPY api/package.json ./package.json
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund
COPY api/ ./
COPY database/postgresql/ /workspace/database/postgresql/
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
 CMD node -e "const h=require('node:http');const r=h.get('http://127.0.0.1:'+ (process.env.PORT||4000) +'/api/health',x=>{x.resume();process.exit(x.statusCode>=200&&x.statusCode<400?0:1)});r.on('error',()=>process.exit(1))"
CMD ["node","app.js"]
