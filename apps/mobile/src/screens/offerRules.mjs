export function paise(value) {
    const raw=String(value).trim();
    if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw))return null;
    return Math.round(Number(raw)*100);
}
export function offerFields(discount, minimum, hours, minutes){
    const d=paise(discount),m=paise(minimum);
    if(!/^\d{1,3}$/.test(String(hours))||!/^\d{1,2}$/.test(String(minutes)))return null;
    const mm=Number(minutes),duration=Number(hours)*60+mm;
    if(d==null||m==null||d<100||d>10_000_000||m<=d||m>100_000_000||mm>=60||duration<60||duration>10080)return null;
    return {discount_paise:d,minimum_paise:m,duration_minutes:duration};
}
// These vendors schedule in India time, independent of device timezone.
export function offerStartsAt(date,time,now=Date.now()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return null;
    const local=Date.parse(date+"T"+time+":00Z");
    if(!Number.isFinite(local)||new Date(local).toISOString().slice(0,16)!==date+"T"+time)return null;
    const start=local-(5*60+30)*60000;
    return start>now?start/1000:null;
}
export function offerDateTime(seconds,locale){
    return new Date(seconds*1000).toLocaleString(locale,{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"});
}
export function offerError(code){
    return code==="OFFER_OVERLAP"?"offer_overlap":code==="OFFER_START_INVALID"?"offer_start_invalid":"couldnt_update";
}
export function checkoutOfferView({offer,subtotal,selected,loading,error,now=Date.now()}){
    if(error)return {state:"error"};
    if(loading)return {state:"loading"};
    if(!offer?.id||!(offer.expires_at*1000>now))return {state:"empty"};
    const eligible=eligibleOffer(offer,subtotal,now);
    return {state:"available",eligible,applied:eligible&&selected===offer.id};
}
export function eligibleOffer(offer,subtotal,now=Date.now()){
    return Boolean(offer?.id && offer.expires_at*1000>now && Math.round(subtotal*100)>=offer.minimum_paise);
}
