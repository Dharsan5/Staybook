FROM node:24.18.0-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run typecheck && npm run build && npm prune --omit=dev --ignore-scripts
FROM node:24.18.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production STAYBOOK_BIND=0.0.0.0
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/www ./www
COPY backend ./backend
COPY web ./web
COPY site ./site
COPY package*.json server.mjs ./
RUN mkdir /app/private && chown node:node /app/private
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=4s CMD node -e "fetch('http://127.0.0.1:4173/ready').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.mjs"]
