FROM node:20-alpine AS base
WORKDIR /app
RUN apk add --no-cache unzip python3 make g++

COPY package*.json ./
RUN npm ci --only=production

COPY src ./src

EXPOSE 4000
CMD ["node", "src/index.js"]
