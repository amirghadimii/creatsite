FROM node:22-bullseye-slim AS base

# Install system dependencies: python3, ffmpeg, and Chromium dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    ffmpeg \
    libnss3 \
    libatk-bridge2.0-0 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install python crawler tools
RUN pip3 install --no-cache-dir instaloader yt-dlp

# Enable pnpm
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable pnpm

WORKDIR /app

# Copy root configurations
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json .npmrc ./
COPY packages/ ./packages/
COPY apps/ ./apps/
COPY workers/ ./workers/

# Install dependencies and build
RUN pnpm install --frozen-lockfile || pnpm install
RUN pnpm build

EXPOSE 3000 3001 8787

ENV NODE_ENV=production

# Default start command: PWA on 3000
CMD ["pnpm", "dev:pwa"]
