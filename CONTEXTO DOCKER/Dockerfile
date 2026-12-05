# Imagen del front. Se construye en dos etapas: la primera arma la página con Vite (npm run build) y la
# segunda la sirve con nginx, que además reparte las peticiones /api a los microservicios (nginx.conf).

# Etapa 1: construir la página
FROM node:24-alpine AS build
WORKDIR /app

# Primero solo package*.json: mientras no cambien, Docker reutiliza los node_modules ya instalados.
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Etapa 2: servirla
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
