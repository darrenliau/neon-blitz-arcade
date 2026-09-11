# Builder — installs deps and compiles the TS server to plain CommonJS JS.
# Compiling ahead of time (rather than running ts-node in the container)
# avoids newer Node versions' ESM auto-detection fighting ts-node over these
# .ts files, and keeps the runtime image free of the TS toolchain.
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.server.json ./
COPY server-start.ts ./
COPY src/network ./src/network
COPY src/game ./src/game
RUN ./node_modules/.bin/tsc -p tsconfig.server.json

# Runtime — only the compiled server and its dependencies.
# NOTE: node_modules is carried over wholesale, which includes the RN/Expo
# client dependencies since this repo shares one package.json between the app
# and the server. If image size ever matters, split the server into its own
# package.json rather than trying to prune this.
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist-server ./dist-server
COPY package.json ./

# Abuse reports are appended here; mount a volume at /app/data to keep them
# across deploys (see docker-compose.yml). Owned by the unprivileged user
# the process actually runs as, or the appends would fail.
RUN mkdir -p /app/data && chown node:node /app/data
ENV REPORTS_LOG_PATH=/app/data/reports.log

EXPOSE 3000

# Uses the /health endpoint, which reports 503 while draining so an
# orchestrator stops routing new traffic here before the process exits.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

# Run as the node image's built-in unprivileged user rather than root.
USER node

# Direct exec form (no shell wrapper) so SIGTERM reaches Node itself and
# triggers the graceful drain in src/network/server.ts.
CMD ["node", "dist-server/server-start.js"]
