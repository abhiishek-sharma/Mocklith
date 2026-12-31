# Build from the repository root: the web app imports packages/shared-types.
FROM node:22-alpine AS base
WORKDIR /app/apps/web

COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY packages/shared-types /app/packages/shared-types
COPY apps/web ./
ARG NEXT_PUBLIC_API_URL=http://localhost:8100
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3100

COPY --from=base /app/apps/web/package.json ./
COPY --from=base /app/apps/web/node_modules ./node_modules
COPY --from=base /app/apps/web/.next ./.next
COPY --from=base /app/apps/web/public ./public

EXPOSE 3100
CMD ["npm", "run", "start"]
