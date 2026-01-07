# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY packages/shared/package*.json ./packages/shared/
COPY packages/sync-server/package*.json ./packages/sync-server/

# Install dependencies
WORKDIR /app/packages/shared
RUN npm ci

WORKDIR /app/packages/sync-server
RUN npm ci

# Copy source
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/sync-server ./packages/sync-server

# Build shared first
WORKDIR /app/packages/shared
RUN npm run build

# Build sync-server
WORKDIR /app/packages/sync-server
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy built files and production dependencies
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/package*.json ./packages/shared/
COPY --from=builder /app/packages/sync-server/dist ./packages/sync-server/dist
COPY --from=builder /app/packages/sync-server/package*.json ./packages/sync-server/

# Install production dependencies only
WORKDIR /app/packages/shared
RUN npm ci --omit=dev

WORKDIR /app/packages/sync-server
RUN npm ci --omit=dev

# Environment
ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1

CMD ["node", "dist/index.js"]
