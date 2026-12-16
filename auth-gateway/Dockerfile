# ---- builder ----
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npm run build

# ---- migrator ----
# sequelize-cli lives in devDependencies and migrations/config are never part of
# the runtime image below, so `docker exec <runtime container> npm run migrate`
# cannot work — this stage carries what migrations actually need (built off
# `builder`, which still has the full node_modules) and runs standalone,
# never started as part of the normal app container.
FROM builder AS migrator
COPY .sequelizerc ./
COPY migrations ./migrations
COPY config ./config
CMD ["npx", "sequelize-cli", "db:migrate"]

# ---- runtime ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
# tini as PID 1: forwards signals to node and reaps orphaned child processes. Node as
# PID 1 reaps nothing, so every probe left a zombie behind.
RUN apk add --no-cache tini
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
EXPOSE 3030
# Production terminates TLS itself (see src/index.ts), every other NODE_ENV
# serves plain HTTP — probe whichever this container is actually running as.
# rejectUnauthorized:false: we're hitting localhost, not the cert's own domain.
# Node instead of BusyBox wget, whose ssl_client helper leaked a process on every
# HTTPS probe.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "const c=process.env.NODE_ENV==='production'?require('https'):require('http');c.get({host:'127.0.0.1',port:3030,path:'/health',rejectUnauthorized:false,timeout:4000},r=>process.exit(r.statusCode>=200&&r.statusCode<300?0:1)).on('timeout',()=>process.exit(1)).on('error',()=>process.exit(1))"]
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
