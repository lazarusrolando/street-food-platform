export function decodeRoute(encoded) {
  if (typeof encoded !== "string" || encoded.length > 50000) return [];
  let index = 0, lat = 0, lng = 0;
  const points = [];
  const delta = () => {
    let value = 0, shift = 0, byte;
    do {
      if (index >= encoded.length || shift > 30) throw new Error("Invalid polyline");
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new Error("Invalid polyline");
      value += (byte & 31) * 2 ** shift;
      shift += 5;
    } while (byte >= 32);
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  try {
    while (index < encoded.length) {
      lat += delta();
      lng += delta();
      if (Math.abs(lat) > 9000000 || Math.abs(lng) > 18000000) return [];
      points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
    }
  } catch { return []; }
  return points;
}
