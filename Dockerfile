# Multi-stage production Dockerfile for Next.js 15 + Node 24 (node:sqlite) on Cloud Run / Render / Railway
FROM node:24-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=8080

# Copy standalone Next.js build + static assets + cached book covers
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Ensure SQLite data directory exists and is writable
RUN mkdir -p /app/data

EXPOSE 8080
CMD ["node", "server.js"]
