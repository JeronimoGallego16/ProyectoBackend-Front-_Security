FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY . .
ARG DOCKER_GATEWAY=false
RUN if [ "$DOCKER_GATEWAY" = "true" ]; then \
    node -e "const fs=require('fs');const p='src/environment/environment.ts';let s=fs.readFileSync(p,'utf8');for(const [oldValue,newValue] of [['\\x27http://localhost:8181\\x27',\"window.location.origin + '/api/security'\"],['\\x27http://localhost:3000\\x27',\"window.location.origin + '/api/negocio'\"]]){if(!s.includes(oldValue))throw new Error('Missing frontend URL: '+oldValue);s=s.replace(oldValue,newValue)}fs.writeFileSync(p,s)"; \
    fi
RUN npm run build -- --configuration production

FROM nginx:alpine
RUN printf '%s\n' \
    'server {' \
    '    listen 80;' \
    '    server_name _;' \
    '    root /usr/share/nginx/html;' \
    '    index index.html;' \
    '    location / {' \
    '        try_files $uri $uri/ /index.html;' \
    '    }' \
    '}' > /etc/nginx/conf.d/default.conf

COPY --from=build /app/dist/TailwindAdmin/browser/ /usr/share/nginx/html/
EXPOSE 80