# Build with the repository root as the Docker context.
FROM mcr.microsoft.com/playwright:v1.58.2-noble
WORKDIR /srv/qutline
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit
COPY src/edit ./src/edit
COPY server/qutline ./server/qutline
RUN npm --prefix server/qutline ci --ignore-scripts --no-audit && \
    npx vite build --config server/qutline/vite.config.mjs && \
    apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-liberation && rm -rf /var/lib/apt/lists/*
USER pwuser
CMD ["node","server/qutline/worker.mjs"]
