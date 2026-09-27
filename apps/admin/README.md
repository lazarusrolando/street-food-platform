# Namma Saapadu admin console

React + TypeScript + Vite console for moderator and admin roles. All authorization is enforced by the API.

Run `npm install`, set `VITE_API_URL` if the backend is not at `http://localhost:8000/api/v1`, then run `npm run dev`. `npm run build` produces the static console in `dist/`.

The console includes report queues, vendor trust and active-state management, review moderation through report targets, and admin-only account inspection. Create a staff account using normal registration, then promote it with a controlled SQL statement as described in the root README.
