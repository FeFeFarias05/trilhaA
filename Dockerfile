FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY prisma ./prisma
RUN npx prisma generate
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3001
CMD ["sh", "-c", "DATABASE_URL=\"$DATABASE_URL_ADMIN\" npx prisma migrate deploy && node dist/prisma/provisionar-papeis && DATABASE_URL=\"$DATABASE_URL_ADMIN\" node dist/seed/main && exec env -u DATABASE_URL_ADMIN -u APP_DB_PASSWORD -u POSTGRES_PASSWORD node dist/main"]
