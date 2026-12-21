import {useState} from "react";
import {useLanguage} from "./i18n";
import {googleMapOpen,googleMapPreview,isGooglePoint} from "./googleMapsView.mjs";
import "./GoogleMapsViews.css";
import GooglePointMap from "./GooglePointMap";

export default function MapView({position,vendors=[],onVendorSelect,className="",style={}}) {
    const {t,language}=useLanguage();
    const [picked,setPicked]=useState(null);
    const [satellite,setSatellite]=useState(false);
    const shops=vendors.filter(isGooglePoint);
    const focused=shops.find(vendor=>vendor.id===picked);
    // An approximate map center is enough when no public vendor pin is selected.
    const options={decimals:focused?5:3,zoom:focused?16:14,language,satellite};
    const preview=googleMapPreview(focused??position,options);
    if(!preview)return null;
    return <section className={"google-map-discovery "+className} aria-label={t("map_google")} style={{minHeight:style.height}}>
        <div className="google-map-controls">
            <button type="button" className="share-button" aria-pressed={!satellite} onClick={()=>setSatellite(false)}>{t("map")}</button>
            <button type="button" className="share-button" aria-pressed={satellite} onClick={()=>setSatellite(true)}>{t("web_map_satellite")}</button>
            <a className="share-button" href={googleMapOpen(focused??position,options)} target="_blank" rel="noopener noreferrer">{t("map_google")} ↗</a>
        </div>
        <GooglePointMap center={focused??position} title={t("map_google")} satellite={satellite} onSelect={setPicked}
            points={shops.map(shop=>({key:shop.id,label:shop.name,point:shop,selectable:true}))}
            fallback={<iframe className="google-map-frame" title={t("map_google")} src={preview} loading="lazy" referrerPolicy="no-referrer" allowFullScreen/>}/>
        {!!shops.length&&<ul className="google-map-shop-list" aria-label={t("nearby")}>{shops.map(shop=><li key={shop.id}>
            <button type="button" className="share-button" aria-pressed={picked===shop.id} onClick={()=>setPicked(picked===shop.id?null:shop.id)}>{shop.name}</button>
            <button type="button" className="share-button" onClick={()=>onVendorSelect?.(shop)} aria-label={t("view_stall")+": "+shop.name}>{t("view_stall")}</button>
        </li>)}</ul>}
    </section>;
}
