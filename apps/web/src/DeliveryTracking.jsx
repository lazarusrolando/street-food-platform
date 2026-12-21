import {useLanguage, enumLabel} from "./i18n";
import {useEffect,useId,useState} from "react";
import NavIcon from "./NavIcon";
import {authenticatedFetch} from "./auth";
import {googleMapDirections, googleMapPreview, isGooglePoint} from "./googleMapsView.mjs";
import "./GoogleMapsViews.css";
import GooglePointMap, {interactiveMapsConfigured} from "./GooglePointMap";

const END=["completed","cancelled","rejected"];
export function DeliveryTrackingAction({order}) {
    const {t}=useLanguage();
    const [open,setOpen]=useState(false);
    const region=useId();
    if(!order?.id || order.fulfillment_type!=="delivery" || END.includes(order.status))return null;
    return <div className="customer-tracking-action">
        <button type="button" className="share-button customer-track-button" aria-expanded={open}
            aria-controls={open ? region : undefined} onClick={()=>setOpen(value=>!value)}>
            <NavIcon name="map"/>{t(open?"web_hide_map":"web_track")}
        </button>
        {open && <div id={region}><DeliveryTracking key={order.id} orderId={order.id}/></div>}
    </div>;
}
function TripMap({trip}) {
    const {t,language}=useLanguage();
    const [view,setView]=useState(null);
    const markers=[
      {key:"driver",label:"web_driver",point:trip.driver},
      {key:"shop",label:"web_shop",point:trip.shop},
      {key:"drop",label:"web_drop",point:trip.dropoff},
    ].filter(marker=>isGooglePoint(marker.point));
    const guide=[trip.shop,trip.driver,trip.dropoff].filter(isGooglePoint);
    const active=markers.find(marker=>marker.key===view)??markers[0];
    // Round the live rider slightly so small GPS jitter doesn't reload the iframe.
    const preview=active&&googleMapPreview(active.point,{language,zoom:17,decimals:active.key==="driver"?4:5});
    const directions=googleMapDirections(trip.driver??trip.shop,trip.dropoff);
    return preview&&<div className="google-map-trip">
        <div className="google-map-controls">{markers.map(marker=><button type="button" key={marker.key}
            className="share-button" aria-pressed={active.key===marker.key} onClick={()=>setView(marker.key)}>{t(marker.label)}</button>)}
            {directions&&<a href={directions} target="_blank" rel="noopener noreferrer" className="share-button">{t("get_directions")} ↗</a>}
        </div>
        <div className="delivery-map-viewport">
        <GooglePointMap center={active.point} title={t("map_google")+": "+t(active.label)}
            points={markers.map(marker=>({...marker,label:t(marker.label),color:{shop:"#8a4100",drop:"#155794",driver:"#087747"}[marker.key]}))} trail={guide}
            fallback={<iframe className="google-map-frame" title={t("map_google")+": "+t(active.label)} src={preview}
              loading="lazy" referrerPolicy="no-referrer" allowFullScreen/>}/>
        </div>
        {interactiveMapsConfigured&&guide.length>1&&<small>{t("web_route_guide")}</small>}
    </div>;
}
export default function DeliveryTracking({orderId}) {
  const {t, locale, message} = useLanguage();
  const [trip,setTrip]=useState(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController(); let timer;
    async function poll() {
      try {
        const response=await authenticatedFetch("/orders/"+encodeURIComponent(orderId)+"/tracking",{signal:controller.signal,cache:"no-store"});
        if(controller.signal.aborted)return;
        if ([401,403,404].includes(response.status)) { setTrip(null);setError("location_unavailable");return; }
        if (!response.ok) throw new Error("error_loading");
        const row=await response.json();
        if(controller.signal.aborted)return;
        setTrip(row); setError("");
        if(END.includes(row.status)) return;
      } catch {
        if(controller.signal.aborted)return;
        setTrip(previous=>previous ? {...previous,driver:null,updated_at:null}:null);
        setError("web_refresh_connection");
      }
      timer=setTimeout(poll,5000);
    }
    void poll();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[orderId]);
  return <section aria-label={t("web_track")} style={{marginTop:12}}>
    {error && <p role="status">{message(error)}</p>}
    {!trip ? !error && <p>{t("loading")}</p> :
      END.includes(trip.status) ? <p>{t("web_driver_end",{status:enumLabel(t,trip.status)})}</p> :
      <><p aria-live="polite">{trip.driver ? t("web_driver_way",{time:new Date(trip.updated_at).toLocaleTimeString(locale)}) : trip.status==="ready" ? t("web_driver_wait") : t("web_preparing")}</p>
      <TripMap trip={trip}/></>}
  </section>;
}
