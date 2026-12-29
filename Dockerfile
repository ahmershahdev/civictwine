FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit
COPY . .
RUN npm run build && npm prune --ignore-scripts --omit=dev --no-audit
FROM cgr.dev/chainguard/glibc-dynamic:latest@sha256:2f24fad7f0c4ebec78c018db762824c9ba744d6f60f64b52915d323ed66253df
WORKDIR /app
COPY --from=build /usr/local/bin/node /usr/bin/node
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY shared shared
COPY server server
COPY scripts/container.mjs scripts/container.mjs
USER 65532:65532
ENTRYPOINT ["/usr/bin/node"]
CMD ["--import","tsx","scripts/container.mjs"]
