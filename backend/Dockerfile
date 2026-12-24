FROM node:24-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node . .
RUN mkdir -p /app/community-media && chown node:node /app/community-media

USER node
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
