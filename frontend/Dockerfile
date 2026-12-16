# ---- Build stage -----------------------------------------------------------
FROM node:22.24.0-alpine3.25 AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# ---- Runtime stage ---------------------------------------------------------
# Unprivileged nginx image: runs as UID 101, listens on 8080, no root needed.
FROM nginxinc/nginx-unprivileged:1.31-alpine3.24

# Pull the latest Alpine security updates available for this release.
USER root
RUN apk upgrade --no-cache && rm -rf /var/cache/apk/*

# Defaults target docker-compose. Kubernetes overrides NGINX_RESOLVER with the
# cluster DNS Service IP (10.96.0.10 on the default minikube service CIDR).
ENV NGINX_RESOLVER=127.0.0.11 \
    BACKEND_HOST=backend \
    BACKEND_PORT=5000

# The image's envsubst entrypoint renders /etc/nginx/templates/*.template into
# /etc/nginx/conf.d/default.conf on startup, as the unprivileged user.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html

USER 101
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
