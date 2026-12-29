# syntax=docker/dockerfile:1
# Build context must be the repository root.

ARG NODE_IMAGE=node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e

FROM ${NODE_IMAGE} AS base
ENV TURBO_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@12.31.0
WORKDIR /repo

FROM base AS prune
COPY . .
RUN pnpm dlx turbo@2.11.17 prune @elitehub/eddn-listener --docker

FROM base AS build
# Toolchain for native addons without a glibc prebuild for linux-arm64 (msgpackr-extract)
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 make g++ && \
    rm -rf /var/lib/apt/lists/*
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY --from=prune /repo/out/full/ .
RUN pnpm turbo run build --filter=@elitehub/eddn-listener...
# Reinstall with production dependencies only
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    rm -rf node_modules apps/*/node_modules packages/*/node_modules && \
    pnpm install --frozen-lockfile --prod --store-dir /pnpm/store

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
COPY --from=build /repo /app
WORKDIR /app/apps/eddn-listener
USER node
CMD ["node", "--import", "./dist/sentry.js", "dist/index.js"]
