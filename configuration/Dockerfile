# ---- builder ----
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npm run build

# ---- migrator ----
# Runs the migrations, then the seeders (the default config every module publishes), and
# exits. sequelize-cli is a devDependency and the runtime image below carries only `dist`,
# so the app container cannot migrate; this stage builds off `builder`, which still has
# the full node_modules and `src/db` (migrations, seeders, seed data). Safe to run on every
# deploy: sequelize records what already ran (SequelizeMeta, SequelizeData).
FROM builder AS migrator
COPY .sequelizerc ./
COPY config ./config
CMD ["sh", "-c", "npx sequelize-cli db:migrate && npx sequelize-cli db:seed:all"]

# ---- runtime ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
# tini as PID 1: forwards signals to node and reaps orphaned child processes. Node as PID 1
# reaps nothing, so every probe left a zombie behind.
RUN apk add --no-cache tini
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
EXPOSE 4004
# Production serves HTTPS itself (see src/index.ts), every other NODE_ENV plain HTTP: probe
# whichever this container runs as. rejectUnauthorized:false: the probe hits localhost, not
# the certificate's domain. Node instead of BusyBox wget, whose ssl_client helper leaked
# a process on every HTTPS probe.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "const c=process.env.NODE_ENV==='production'?require('https'):require('http');c.get({host:'127.0.0.1',port:4004,path:'/health',rejectUnauthorized:false,timeout:4000},r=>process.exit(r.statusCode>=200&&r.statusCode<300?0:1)).on('timeout',()=>process.exit(1)).on('error',()=>process.exit(1))"]
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
