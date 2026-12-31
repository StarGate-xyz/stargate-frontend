# syntax=docker/dockerfile:1
FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The /api/v1 rewrite is fixed at build time, so the API address is a build argument.
ARG API_URL
RUN test -n "$API_URL" || { echo "Pass --build-arg API_URL=https://your-api" >&2; exit 1; }
RUN API_URL="$API_URL" npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3100
COPY --from=build --chown=node:node /app/.next/standalone ./
USER node
EXPOSE 3100
CMD ["node", "server.js"]
