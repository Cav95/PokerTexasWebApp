# Immagine Node LTS leggera
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Installazione dipendenze in fase di build: il container non scarica nulla all'avvio
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY src ./src
COPY public ./public

# Cartella dati montata come volume, di proprietà dell'utente non root
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]

# Esecuzione con utente non root
USER node

EXPOSE 3000
CMD ["node", "src/app.js"]
