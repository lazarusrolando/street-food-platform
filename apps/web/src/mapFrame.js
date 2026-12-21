// Small, read-only raster map for development and devices without WebGL/Google Maps.
const TILE = 256;
export const isMapPoint = p => p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude);
function project(p) {
  const lat = Math.max(-85.05112878, Math.min(85.05112878, p.latitude)) * Math.PI / 180;
  return [(p.longitude + 180) / 360, (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2];
}
export function mapFrame(points, width, height, maxZoom = 15) {
  const coords = points.filter(isMapPoint).map(project);
  if (!coords.length || width <= 0 || height <= 0) return null;
  const anchor = coords[0][0];
  const wrap = x => x - Math.round(x - anchor);
  const xs = coords.map(([x]) => wrap(x)), ys = coords.map(([,y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const padding = 42;
  const fit = Math.min(
    Math.max(32,width-2*padding) / Math.max(TILE*(right-left),1e-9),
    Math.max(32,height-2*padding) / Math.max(TILE*(bottom-top),1e-9),
  );
  const zoom = Math.max(0, Math.min(maxZoom, Math.floor(Math.log2(fit))));
  const side = 2 ** zoom, scale = TILE * side;
  const x0 = (left + right) / 2 * scale - width / 2;
  const y0 = (top + bottom) / 2 * scale - height / 2;
  const tiles = [];
  for (let x=Math.floor(x0/TILE); x<=Math.floor((x0+width-1)/TILE); x++) {
    for (let y=Math.floor(y0/TILE); y<=Math.floor((y0+height-1)/TILE); y++) {
      if (y<0 || y>=side) continue;
      const tx = ((x % side) + side) % side;
      tiles.push({ key: [zoom,x,y].join("/"), left: x*TILE-x0, top: y*TILE-y0,
        url: "https://tile.openstreetmap.org/" + [zoom,tx,y].join("/") + ".png" });
    }
  }
  return { tiles, pixel(p) { const [x,y]=project(p); return [wrap(x)*scale-x0,y*scale-y0]; } };
}
