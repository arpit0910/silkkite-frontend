# Postpecker Frontend

Standalone React + Vite + Tailwind + Zustand + TanStack Query web application for Postpecker.

## Deploy on a Separate Server
1. Set `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1` at build time.
2. Run `corepack pnpm install && corepack pnpm build`.
3. Serve `dist/` with Nginx (`Dockerfile` + `nginx.conf` included) or any static CDN.
4. Ensure the backend server includes this frontend's origin in `CORS_ALLOWED_ORIGINS`.

## Local Development
```bash
cp .env.example .env
corepack pnpm install
corepack pnpm dev
```
