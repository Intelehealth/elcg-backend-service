# ---- builder ----
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npm run build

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
EXPOSE 3004
# Production terminates TLS itself (see src/index.ts), every other NODE_ENV
# serves plain HTTP — probe whichever this container is actually running as.
# rejectUnauthorized:false: we're hitting localhost, not the cert's own domain.
# Node instead of BusyBox wget, whose ssl_client helper leaked a process on every
# HTTPS probe.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "const c=process.env.NODE_ENV==='production'?require('https'):require('http');c.get({host:'127.0.0.1',port:3004,path:'/health',rejectUnauthorized:false,timeout:4000},r=>process.exit(r.statusCode>=200&&r.statusCode<300?0:1)).on('timeout',()=>process.exit(1)).on('error',()=>process.exit(1))"]
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
