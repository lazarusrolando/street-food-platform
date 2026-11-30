const hostname = typeof window === "undefined" ? "localhost" : window.location.hostname || "localhost";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || `http://${hostname}:8000/api/v1`
).replace(/\/$/, "");
