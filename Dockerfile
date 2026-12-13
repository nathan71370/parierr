# syntax=docker/dockerfile:1
# One image: the Node server runs Socket.io and serves the built web app on the same port.

FROM node:26-bookworm-slim AS base
WORKDIR /app

# ---- build the web app ----
FROM base AS builder
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY . .
RUN npm run build

# ---- production dependencies only ----
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --omit=dev --workspace server

# ---- runner ----
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    STATIC_DIR=/app/client/dist
RUN groupadd -r app && useradd -r -g app app \
    && mkdir -p /data && chown -R app:app /data

COPY --from=prod-deps --chown=app:app /app/node_modules ./node_modules
COPY --chown=app:app shared ./shared
COPY --chown=app:app server ./server
COPY --from=builder --chown=app:app /app/client/dist ./client/dist

USER app
EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=2s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Node runs the TypeScript sources directly (type stripping): no build step for the server.
CMD ["node", "server/src/index.ts"]
