FROM node:22-bookworm-slim
WORKDIR /srv/foodmap
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/ packages/contracts/
RUN npm ci --no-audit --no-fund
COPY apps/ apps/
COPY database/certs/supabase-root-2021.crt database/certs/supabase-root-2021.crt
ENV NEXT_TELEMETRY_DISABLED=1 API_INTERNAL_URL=http://127.0.0.1:3000
RUN npm run build && mkdir -p apps/web/.next/cache && chown -R node:node apps/web/.next/cache
USER node
ENV NODE_ENV=production HOST=127.0.0.1 CATALOG_SOURCE=database COOKIE_SECURE=true
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3001/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["sh", "-c", "export PORT=3000; exec npm run start"]
