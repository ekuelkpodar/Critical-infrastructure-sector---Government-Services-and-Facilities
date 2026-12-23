FROM node:22-slim AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/types/package.json packages/types/package.json
COPY packages/visualizations/package.json packages/visualizations/package.json
RUN pnpm install --frozen-lockfile
COPY apps/web apps/web
COPY packages/ui packages/ui
COPY packages/types packages/types
COPY packages/visualizations packages/visualizations
# The API address is written into the build for the /api rewrite. Pages render on request, so the build does not need the API itself.
ARG ATLAS_API_URL=http://api:8000
ENV ATLAS_API_URL=$ATLAS_API_URL
RUN pnpm --filter @atlas/web build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
USER node
WORKDIR /app/apps/web
EXPOSE 3000
# Started directly: the package manager would check for updates to node_modules first.
CMD ["node", "node_modules/next/dist/bin/next", "start", "--port", "3000"]
