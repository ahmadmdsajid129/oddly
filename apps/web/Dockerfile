FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/ui-tokens/package.json packages/ui-tokens/
COPY packages/api-client/package.json packages/api-client/
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --filter @oddly/web...

COPY packages/ui-tokens packages/ui-tokens
COPY packages/api-client packages/api-client
COPY packages/shared packages/shared
COPY apps/web apps/web
COPY tsconfig.base.json ./

RUN pnpm --filter @oddly/shared exec prisma generate
RUN pnpm --filter @oddly/web build

EXPOSE 3000
CMD ["pnpm", "--filter", "@oddly/web", "start"]

