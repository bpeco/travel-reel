FROM node:20-slim AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npx tsc

FROM node:20-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 python3-pip ffmpeg && \
    pip3 install --break-system-packages "yt-dlp[curl-cffi] @ https://github.com/yt-dlp/yt-dlp/archive/master.tar.gz" && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY src/scripts/ ./src/scripts/

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "dist/index.js"]
