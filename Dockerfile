# 게임(정적 빌드) + WebSocket 릴레이(Bun)를 한 컨테이너로 서빙한다.
# 배포: Render / Railway / Fly.io / Koyeb 등 Docker 를 지원하는 곳에 이 저장소를 연결.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM oven/bun:1-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY server ./server
ENV PORT=8080
EXPOSE 8080
CMD ["bun", "server/online.mjs"]
