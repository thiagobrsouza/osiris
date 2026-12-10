# syntax=docker/dockerfile:1
# Imagem de produção da API (multi-stage, usuário não-root, healthcheck). Contexto: raiz do repositório.

FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @osiris/api --include-workspace-root

FROM deps AS build
COPY tsconfig.base.json ./
COPY apps/api apps/api
# prisma generate não conecta no banco, mas o prisma.config exige a variável: valor fictício só para o build.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run db:generate -w @osiris/api \
  && npm run build -w @osiris/api

FROM node:26-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @osiris/api --omit=dev

FROM node:26-alpine AS runtime
ENV NODE_ENV=production TZ=America/Sao_Paulo
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/prisma ./apps/api/prisma
COPY --chown=node:node apps/api/prisma.config.ts apps/api/package.json ./apps/api/
WORKDIR /app/apps/api
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/health || exit 1
# Aplica migrações pendentes e sobe a API.
CMD ["sh", "-c", "node ../../node_modules/prisma/build/index.js migrate deploy && node dist/main.js"]
