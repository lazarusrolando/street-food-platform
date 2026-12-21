const errorKeys=Object.freeze({
    VENDOR_NOT_ACCEPTING_ORDERS:"closed", DELIVERY_LOCATION_UNAVAILABLE:"delivery_location_unavailable",
    DELIVERY_UNAVAILABLE:"web_delivery_unavailable", OUTSIDE_DELIVERY_AREA:"web_outside_delivery_area",
    MENU_ITEM_UNAVAILABLE:"sold_out", MENU_ITEM_NOT_FOUND:"menu_empty",
});
export const checkoutErrorKey=code=>Object.hasOwn(errorKeys,code)?errorKeys[code]:"couldnt_place_order";
export function deliveryAvailability(vendor, cartVendorId, location, locationSync){
    if (!vendor || vendor.id !== cartVendorId) return "error_loading";
    if (!vendor.delivery_enabled) return "web_delivery_unavailable";
    if (locationSync === "loading" || locationSync === "retrying") return "location_unavailable";
    return location?.freshness === "live" || location?.freshness === "fixed"
        ? null : "delivery_location_unavailable";
}
function coordinate(raw,max){
    if(typeof raw!=="string"||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw.trim()))return null;
    const value=Number(raw.trim());
    return Number.isFinite(value)&&Math.abs(value)<=max?value:null;
}
export function deliveryOrderFields(mode,address,latitude,longitude){
    if(mode!=="delivery")return {payment_method:"pay_at_vendor",delivery_address:null,delivery_latitude:null,delivery_longitude:null};
    const line=typeof address==="string"?address.trim():"";
    const lat=coordinate(latitude,90),lng=coordinate(longitude,180);
    if(Array.from(line).length<5||Array.from(line).length>500||lat===null||lng===null)return null;
    return {payment_method:"cash_on_delivery",delivery_address:line,delivery_latitude:lat,delivery_longitude:lng};
}
