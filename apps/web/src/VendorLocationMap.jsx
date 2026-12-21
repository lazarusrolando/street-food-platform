import {useLanguage} from "./i18n";
import {googleMapOpen,googleMapPreview} from "./googleMapsView.mjs";
import "./GoogleMapsViews.css";

export default function VendorLocationMap({point,vendorName}) {
    const {t,language}=useLanguage();
    const preview=googleMapPreview(point,{language});
    if(!preview)return null;
    return <div className="google-map-vendor">
        <iframe className="google-map-frame" title={t("map_google")+": "+vendorName} src={preview}
            referrerPolicy="strict-origin-when-cross-origin" loading="lazy" allowFullScreen/>
        <a className="share-button" href={googleMapOpen(point)} target="_blank" rel="noopener noreferrer">{t("map_google")} ↗</a>
    </div>;
}
