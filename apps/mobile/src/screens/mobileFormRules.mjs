export const OPEN_AVAILABILITY = "open";
export const toggleOpenAvailability = value => value === OPEN_AVAILABILITY ? null : OPEN_AVAILABILITY;
export const validAuthForm = ({registering, name, email, password}) =>
    Boolean(email.trim() && password.length >= (registering ? 12 : 1) && password.length <= 128 &&
        (!registering || (name.trim().length > 0 && name.trim().length <= 120)));

const asCoordinate = (value, limit) => {
    const text = String(value ?? "").trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
};
export function checkoutFields({fulfillment, address, latitude, longitude, note}) {
    const customer_note = note.trim() || null;
    if (fulfillment === "pickup") return {payment_method:"pay_at_vendor",delivery_address:null,delivery_latitude:null,delivery_longitude:null,customer_note};
    const delivery_address = address.trim();
    const delivery_latitude = asCoordinate(latitude,90);
    const delivery_longitude = asCoordinate(longitude,180);
    if (delivery_address.length < 5 || delivery_address.length > 500 || delivery_latitude === null || delivery_longitude === null) return null;
    return {payment_method:"cash_on_delivery",delivery_address,delivery_latitude,delivery_longitude,customer_note};
}
export async function submitOnce(lock, action) {
    if (lock.current) return;
    lock.current = true;
    try { return await action(); }
    finally { lock.current = false; }
}
export const favoritesKey = userId => ["favorites", userId];
export const favoriteKey = (userId,vendorId) => ["favorite", userId, vendorId];