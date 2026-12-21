export const isGooglePoint = point => Number.isFinite(point?.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point?.longitude) && Math.abs(point.longitude) <= 180;
const pin = (point, decimals) => isGooglePoint(point) ? [point.latitude,point.longitude].map(x => x.toFixed(decimals)).join(",") : null;
export function googleMapPreview(point,{language="en",zoom=16,satellite=false,decimals=5}={}) {
    const q=pin(point,decimals);
    if (!q) return null;
    return "https://www.google.com/maps?" + new URLSearchParams({q,z:String(zoom),output:"embed",hl:language,...(satellite?{t:"k"}:{})});
}
export function googleMapOpen(point,{satellite=false,decimals=5}={}) {
    const q=pin(point,decimals);
    if (!q) return null;
    if (satellite) return "https://www.google.com/maps?" + new URLSearchParams({ll:q,z:"17",t:"k"});
    return "https://www.google.com/maps/search/?" + new URLSearchParams({api:"1",query:q});
}
export function googleMapDirections(origin,destination) {
    const start=pin(origin,5), end=pin(destination,5);
    return start&&end ? "https://www.google.com/maps/dir/?" + new URLSearchParams({api:"1",origin:start,destination:end,travelmode:"driving"}) : null;
}

export const googleLatLng = point => isGooglePoint(point) ? {lat:point.latitude,lng:point.longitude} : null;
