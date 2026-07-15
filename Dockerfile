# Puppeteer's own image ships every OS-level shared library headless
# Chrome needs (fonts, libnss3, etc.) that a plain node:slim image lacks.
# Pinned to the exact puppeteer version in package-lock.json so its
# pre-baked Chrome revision matches what the npm package expects — no
# redundant Chrome download at build time.
FROM ghcr.io/puppeteer/puppeteer:22.15.0

WORKDIR /app
USER root

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN chown -R pptruser:pptruser /app

USER pptruser
EXPOSE 3000
CMD ["node", "server.js"]
