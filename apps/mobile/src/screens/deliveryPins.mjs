const valid = p => Boolean(p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) &&
  Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180);

export function checkoutGpsPoint(fix, now = Date.now()) {
  if (!valid(fix?.coords) || !Number.isFinite(fix.timestamp) ||
      now - fix.timestamp > 30000 || fix.timestamp > now + 5000 ||
      !Number.isFinite(fix.coords.accuracy) || fix.coords.accuracy < 0 || fix.coords.accuracy > 100) return null;
  const {latitude,longitude,accuracy}=fix.coords;
  return {latitude,longitude,accuracy};
}

export function confirmDropoff(point) {
  return valid(point) ? {latitude:point.latitude,longitude:point.longitude} : null;
}

function near(a,b) {
  return Math.abs(a.latitude-b.latitude)<0.00012 && Math.abs(a.longitude-b.longitude)<0.00012;
}
export function deliveryMapLines(trip, road) {
  const origin=trip.driver ?? trip.shop;
  const destination=trip.dropoff;
  if(!valid(origin)||!valid(destination)||near(origin,destination))return [];
  if(road.length<2)return [[origin,destination]];
  return [[origin,road[0]],[road.at(-1),destination]].filter(([a,b])=>!near(a,b));
}
