# Production Dockerfile for MY DAY OS / Raa's Diary (Hugging Face Spaces, Fly.io, VPS)
FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data

# Copy package manifests first for clean Docker layer caching
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm install --no-audit --no-fund

# Copy clean source files (.dockerignore excludes backups, node_modules, zips, .env)
COPY . .

# Build frontend dist if missing
RUN npm run build

# Ensure /app/data is writable even on non-root platforms (like Hugging Face Spaces UID 1000)
RUN mkdir -p /app/data && chmod -R 777 /app/data

EXPOSE 3000 7860

CMD ["node", "node_modules/tsx/dist/cli.mjs", "server.ts"]
