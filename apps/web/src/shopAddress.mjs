
export const addressFields = [
    {name:"address1", key:"shop_address1", limit:70, required:true},
    {name:"address2", key:"shop_address2", limit:50},
    {name:"house", key:"shop_house", limit:20},
    {name:"flat", key:"shop_flat", limit:20},
    {name:"area", key:"shop_area", limit:55, required:true},
];

export function publicShopAddress(fields, t) {
    const values = Object.fromEntries(addressFields.map(({name}) => [name, String(fields[name] ?? "").trim()]));
    if (!values.address1 || !values.area) return "";
    return [
        values.house && t("shop_house") + " " + values.house,
        values.flat && t("shop_flat") + " " + values.flat,
        values.address1, values.address2, values.area,
    ].filter(Boolean).join(", ");
}

export function googleMapsSearch(query) {
    if (!query) return null;
    const url = "https://www.google.com/maps/search/?" + new URLSearchParams({api:"1",query});
    return url.length <= 2048 ? url : null;
}

export function exactPin(latitude, longitude, accuracy_m = null) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    return {latitude, longitude, accuracy_m};
}
