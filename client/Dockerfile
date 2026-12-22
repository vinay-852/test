# Builds the SPA, then serves it with nginx and proxies /api to the api service.
FROM docker.io/library/node:26-alpine AS build
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY client/package.json client/
RUN npm install --workspace=@approveit/client --workspace=@approveit/shared --include-workspace-root --no-audit --no-fund

COPY packages/shared packages/shared
COPY client client
RUN npm run build --workspace=@approveit/client

FROM docker.io/library/nginx:1.27-alpine AS runtime
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
