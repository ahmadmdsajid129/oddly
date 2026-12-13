FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY services/worker/package.json services/worker/

RUN pnpm install --frozen-lockfile --filter @oddly/worker...

COPY packages/shared packages/shared
COPY services/worker services/worker
COPY tsconfig.base.json ./

RUN pnpm --filter @oddly/shared exec prisma generate

CMD ["pnpm", "--filter", "@oddly/worker", "exec", "tsx", "src/index.ts"]

