FROM node:26-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 NODE_OPTIONS=--enable-source-maps
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund
COPY . .
RUN mkdir -p /app/storage/private /app/storage/temporary /app/storage/logs \
 && chown -R node:node /app \
 && chmod 750 /app/storage /app/storage/private
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
 CMD node -e "const h=require('node:http');const r=h.get('http://127.0.0.1:'+ (process.env.PORT||3000) +'/health',x=>{x.resume();process.exit(x.statusCode===200?0:1)});r.on('error',()=>process.exit(1))"
CMD ["node","server.js"]
