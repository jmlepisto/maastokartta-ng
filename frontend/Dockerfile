# === Build stage ===
FROM node:20 AS build

WORKDIR /app

# Accept build-time arguments
ARG VITE_TILE_URL
ARG VITE_SPRITE_URL

# Set them as environment variables so Vite can use them
ENV VITE_TILE_URL=$VITE_TILE_URL
ENV VITE_SPRITE_URL=$VITE_SPRITE_URL

# Copy package files first for caching
COPY package*.json ./
RUN npm install

# Copy the rest of the app
COPY . .

# Build the frontend
RUN npm run build

# === Serve stage ===
FROM nginx:alpine

# Copy build artifacts
COPY --from=build /app/dist /usr/share/nginx/html
COPY static /usr/share/nginx/html/static

# Replace default Nginx config with SPA-friendly version
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
