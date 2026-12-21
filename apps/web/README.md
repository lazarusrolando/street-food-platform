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

## Vendor location map

Vendor profiles request the latest shared location every five seconds. The Google Maps frame updates when the coordinates change; street map and external Google Maps link remain available.

The default uses Google's public map embed. For the documented [Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map), optionally set `VITE_GOOGLE_MAPS_EMBED_KEY` in `apps/web/.env.local` and restart Vite. Use a separate website-restricted key allowed on your web origins and restricted to the Maps Embed API. Do not use the Android key here.

## Interactive shop pin picker

Admin → Vendor Dashboard → Share live location → Enter shop address. Select the map pin (or use GPS while at the shop), confirm it, enter the public address details, then share. Neither selecting the pin nor editing the address publishes anything.

For a draggable Google Map, set VITE_GOOGLE_MAPS_JS_KEY in a Git-ignored web .env.development.local and restart Vite. Use a dedicated browser-safe [Google Maps Demo Key](https://developers.google.com/maps/documentation/javascript/demo-key) for local testing, or a website-restricted browser key with Maps JavaScript API for deployment. Never copy the server-only Routes API key into a VITE_ variable. If Maps cannot load, use GPS at the shop and the Google Maps preview instead. No separate billing setup is created by the app.

Address search is an authenticated admin-only request to the local backend. The backend uses the existing server-only Google Maps Demo Key for Places API (New) as well as Routes. The key is never shared with the browser; the search does not save shop addresses. The demo is for local testing, not a production billing setup.
