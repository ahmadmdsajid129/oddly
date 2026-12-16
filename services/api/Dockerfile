FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY services/api/package.json services/api/
COPY services/worker/package.json services/worker/

RUN pnpm install --frozen-lockfile --filter @oddly/api...

COPY packages/shared packages/shared
COPY services/api services/api
COPY tsconfig.base.json ./

RUN pnpm --filter @oddly/shared exec prisma generate

EXPOSE 4000
CMD ["pnpm", "--filter", "@oddly/api", "exec", "tsx", "src/index.ts"]

