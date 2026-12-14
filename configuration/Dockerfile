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
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
EXPOSE 4004
# Production serves HTTPS itself (see src/index.ts), every other NODE_ENV plain HTTP: probe
# whichever this container runs as. --no-check-certificate: the probe hits localhost, not
# the certificate's domain.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD sh -c 'if [ "$NODE_ENV" = "production" ]; then wget -q -O - --no-check-certificate https://localhost:4004/health; else wget -q -O - http://localhost:4004/health; fi' || exit 1
CMD ["node", "dist/index.js"]
