# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable

FROM dependencies AS build
RUN --mount=type=cache,id=s/6e69215c-5f53-46bd-a6a5-010f7fe64630-/root/.local/share/pnpm/store,target=/root/.local/share/pnpm/store,sharing=locked pnpm install --frozen-lockfile
COPY tsconfig*.json ./
COPY src ./src
RUN pnpm build

FROM dependencies AS production-dependencies
RUN --mount=type=cache,id=s/6e69215c-5f53-46bd-a6a5-010f7fe64630-/root/.local/share/pnpm/store,target=/root/.local/share/pnpm/store,sharing=locked pnpm install --prod --frozen-lockfile

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node drizzle ./drizzle
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "dist/main.js"]
