FROM node:24.22.3-bookworm-slim AS build
WORKDIR /app

COPY .nvmrc package.json package-lock.json ./
COPY ci/npm-version ./ci/npm-version
RUN --mount=type=secret,id=npm_ca test "$(node --version)" = "v$(cat .nvmrc)" \
    && test "$(npm --version)" = "$(cat ci/npm-version)" \
    && if [ -f /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi \
    && npm ci

COPY . .
ARG VITE_API_BASE_URL=http://localhost:8080/api/v1
ARG VITE_SITE_URL=http://localhost:4173
ARG VITE_APP_TITLE="Quản trị LOCEN STUDIO"
RUN npm run build

FROM nginx:1.28-alpine
COPY ci/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
