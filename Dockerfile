FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm run test:hosted

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DUEL_CONTAINER=1 PORT=8080 DUEL_DB=/data/game.sqlite
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package*.json tsconfig.json *.ts ./
COPY curriculum ./curriculum
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1))"
CMD ["node","--import","tsx","server.ts","--production","--hosted"]
