# Sport Desk web app image (admin workspace plus the coach and parent PWA).
# Build from the repository root:
#   docker build -f apps/admin/Dockerfile --build-arg NEXT_PUBLIC_API_URL=/api/v1 -t sportdesk-web .
# NEXT_PUBLIC_API_URL is fixed into the build. `/api/v1` means "same address as the web app",
# which is how deploy/Caddyfile routes it.

FROM node:22-bookworm-slim AS base
RUN npm install --global pnpm@12.14.0
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/admin/package.json apps/admin/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile --filter "@sportdesk/admin..."

FROM deps AS build
ARG NEXT_PUBLIC_API_URL=/api/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
  NEXT_OUTPUT_STANDALONE=1 \
  NEXT_TELEMETRY_DISABLED=1
COPY packages/contracts packages/contracts
COPY apps/admin apps/admin
RUN pnpm --filter @sportdesk/admin build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  PORT=3000 \
  HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static
COPY --from=build --chown=node:node /app/apps/admin/public ./apps/admin/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/manifest.webmanifest').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/admin/server.js"]
