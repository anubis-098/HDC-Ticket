FROM node:22.14.0-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/vendor apps/web/vendor
RUN npm ci
COPY apps/web apps/web
RUN npm run build -w @helpdesk/web

FROM nginxinc/nginx-unprivileged:1.28-alpine AS runtime
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
