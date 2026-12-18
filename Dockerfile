# Step 1: compile the TypeScript
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build

# Step 2: a small image that only runs the compiled code
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
# Do not run as "root" (the all-powerful user). If someone breaks into the app, they get a small, powerless account.
USER node
EXPOSE 4000
# Docker asks the app "are you alive?" every 30 seconds. Our /api/health route answers.
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:4000/api/health || exit 1
CMD ["node", "dist/server.js"]
