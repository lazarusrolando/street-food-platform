# Namma Saapadu customer website

Responsive React + TypeScript site for public food discovery. It uses the same FastAPI service as the Android app.

## Run locally

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The development server is available at `http://localhost:5173`. The API defaults to `http://localhost:8000/api/v1`; set `VITE_API_URL` in `.env.local` to override it. The API must allow the website origin in `CORS_ORIGINS`.

## Included flows

- Search foods and vendors, optionally filtered by distance, price and open status.
- Browse nearby vendors after granting foreground browser location access.
- Enter coordinates manually if location access is denied.
- View vendor menus, current status, location freshness and community rating aggregates.
- Open OpenStreetMap directions, share vendor links, and read privacy, terms and community guidelines.

Build static assets with `npm run build`; Vite writes them to `dist/` for static hosting. Set `VITE_API_URL` at build time to the deployed API URL.
