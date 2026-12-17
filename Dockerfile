FROM node:20-alpine
WORKDIR /app
COPY package.json server.mjs index.html ./
ENV BIND=0.0.0.0
EXPOSE 8791
CMD ["node", "server.mjs"]
