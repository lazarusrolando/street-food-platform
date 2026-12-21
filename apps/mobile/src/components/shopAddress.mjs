
export const addressFields = [
    {name:"address1", key:"shop_address1", limit:70, required:true},
    {name:"address2", key:"shop_address2", limit:50},
    {name:"house", key:"shop_house", limit:20},
    {name:"flat", key:"shop_flat", limit:20},
    {name:"area", key:"shop_area", limit:55, required:true},
];

export function shopAddressLabel(fields, t) {
    const values = Object.fromEntries(addressFields.map(({name})=>[name,String(fields[name]??"").trim()]));
    if (!values.address1 || !values.area) return "";
    return [
        values.house && t("shop_house")+" "+values.house,
        values.flat && t("shop_flat")+" "+values.flat,
        values.address1, values.address2, values.area,
    ].filter(Boolean).join(", ");
}

export function shopPin(latitude,longitude,accuracy=null) {
    if (!Number.isFinite(latitude)||Math.abs(latitude)>90||
        !Number.isFinite(longitude)||Math.abs(longitude)>180) return null;
    return {latitude,longitude,accuracy_m:Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=100000?Math.round(accuracy):null};
}

export function liveLocationPayload(pin, label, addressMode) {
    const point = pin && shopPin(pin.latitude,pin.longitude,pin.accuracy_m);
    if (!point) return null;
    const value = label.trim();
    if ((addressMode && !value) || Array.from(value).length>180) return null;
    return {...point,label:value||null};
}
