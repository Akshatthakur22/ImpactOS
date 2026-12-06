# Sport Desk API image. Build from the repository root:
#   docker build -f apps/backend/Dockerfile -t sportdesk-api .
# The same image runs the API (default command) and the database migrations
# (`node_modules/.bin/drizzle-kit migrate`).

FROM node:22-bookworm-slim AS base
RUN npm install --global pnpm@12.14.0
WORKDIR /app

FROM base AS deps
# Build tools are a fallback in case a native module (argon2) has no prebuilt binary.
RUN apt-get update \
  && apt-get install --yes --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/admin/package.json apps/admin/
COPY packages/contracts/package.json packages/contracts/
# Dev dependencies are kept: the API runs its TypeScript through tsx and migrations use drizzle-kit.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile --filter "@sportdesk/backend..."

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app /app
COPY packages/contracts packages/contracts
COPY apps/backend apps/backend
WORKDIR /app/apps/backend
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health/live').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--import", "tsx", "src/server.ts"]
