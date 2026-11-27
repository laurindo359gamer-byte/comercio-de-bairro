FROM node:22-alpine
ENV NODE_ENV=production PORT=3000 DB_PATH=/app/dados/comercio.db
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY db ./db
COPY public ./public
COPY scripts ./scripts
RUN mkdir -p /app/dados && chown -R node:node /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/api/saude || exit 1
CMD ["npm", "start"]
