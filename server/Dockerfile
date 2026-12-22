# Builds the workspace, then runs only the compiled API.
FROM docker.io/library/node:26-alpine AS build
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY server/package.json server/
RUN npm install --workspace=@approveit/server --workspace=@approveit/shared --include-workspace-root --no-audit --no-fund

COPY packages/shared packages/shared
COPY server server
RUN npm run build --workspace=@approveit/server

FROM docker.io/library/node:26-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/shared/src ./packages/shared/src
COPY --from=build /app/server/dist ./server/dist
# The shared workspace is consumed as TypeScript source, so tsx runs it directly.
COPY --from=build /app/server/src ./server/src
EXPOSE 4000
USER node
CMD ["node_modules/.bin/tsx", "server/src/server.ts"]
