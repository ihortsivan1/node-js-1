# ── Stage 1: builder ──────────────────────────────────────────
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vitest.config.ts ./
COPY src ./src
COPY test ./test

RUN npm test

# ── Stage 2: runner ─────────────────────────────────────────
FROM node:22-slim AS runner

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force

COPY tsconfig.json vitest.config.ts ./
COPY src ./src
COPY test ./test

ENV NODE_ENV=test

USER node

CMD ["npm", "test"]
