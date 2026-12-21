import {googleRoadStyles,watchGoogleRoadTheme} from "./googleMapTheme.mjs";

import {useEffect,useRef,useState} from "react";
import {useLanguage} from "./i18n";
import {authenticatedFetch} from "./auth";
import {exactPin} from "./shopAddress.mjs";
import NavIcon from "./NavIcon";

export const browserKey = import.meta.env.VITE_GOOGLE_MAPS_JS_KEY?.trim();
const initialCenter = {lat:13.0827,lng:80.2707};
let apiLoad;
export function loadGoogleMaps() {
    if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
    if (apiLoad) return apiLoad;
    const pending = new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        const callback="__nammaShopMapsReady";
        const finish=(error)=>{
            clearTimeout(timer);
            delete window[callback];
            if(error){script.remove();reject(error);}
            else resolve(window.google.maps);
        };
        let timer=setTimeout(()=>finish(new Error("timeout")),12000);
        window[callback]=()=>finish();
        script.onerror=()=>finish(new Error("script"));
        script.async=true;
        script.src="https://maps.googleapis.com/maps/api/js?"+new URLSearchParams({key:browserKey,v:"weekly",loading:"async",callback,region:"IN"});
        document.head.append(script);
    });
    apiLoad=pending.catch(error=>{apiLoad=null;throw error;});
    return apiLoad;
}
function pointOf(value){return value ? exactPin(value.lat(),value.lng()) : null;}
function samePoint(a,b){return a&&b&&Math.abs(a.latitude-b.latitude)<0.000001&&Math.abs(a.longitude-b.longitude)<0.000001;}

export default function ShopMapPicker({initialPin,onConfirm}) {
    const {t,language} = useLanguage();
    const host=useRef(null), instance=useRef(null), gpsRequest=useRef(0), searchRequest=useRef(0);
    const candidate=useRef(initialPin ?? null), interactive=useRef(false), lookup=useRef(null);
    const [mapState,setMapState]=useState(browserKey?"loading":"unconfigured");
    const [target,setTarget]=useState(initialPin ?? null);
    const [gpsFix,setGpsFix]=useState(null);
    const [locating,setLocating]=useState(false);
    const [query,setQuery]=useState("");
    const [searching,setSearching]=useState(false);
    const [matches,setMatches]=useState([]);
    const [error,setError]=useState("");
    useEffect(()=>{
        if(!browserKey)return;
        let live=true, failed=false;
        let listeners=[], readyTimer, stopTheme;
        const previous=window.gm_authFailure;
        const onAuthFailure=()=>{
            failed=true;interactive.current=false;
            if(live)setMapState("error");
            if(typeof previous==="function")previous();
        };
        window.gm_authFailure=onAuthFailure;
        (async ()=>{
            try {
                const api=await loadGoogleMaps();
                const {Map:GoogleMap}=await api.importLibrary("maps");
                if(!live || failed || !host.current)return;
                const initial=candidate.current;
                const center=initial?{lat:initial.latitude,lng:initial.longitude}:initialCenter;
                const map=new GoogleMap(host.current,{center,zoom:initial?17:13,streetViewControl:false,fullscreenControl:false,mapTypeControl:false,keyboardShortcuts:true,gestureHandling:"greedy",clickableIcons:false,
                    styles:googleRoadStyles(globalThis.document?.documentElement.dataset.theme)});
                stopTheme=watchGoogleRoadTheme(map);
                instance.current=map;
                let first=true, lastCenter;
                const settle=()=>{
                    if(!live || failed)return;
                    const point=pointOf(map.getCenter());
                    if(!point)return;
                    if(first){
                        first=false;lastCenter=point;clearTimeout(readyTimer);
                        interactive.current=true;
                        const pending=candidate.current;
                        if(pending&&!samePoint(pending,point)){
                            lastCenter=pending;
                            map.setZoom(17);map.setCenter({lat:pending.latitude,lng:pending.longitude});
                        }
                        setMapState("ready");
                    }else if(!samePoint(point,lastCenter)){
                        lastCenter=point;
                        if(!samePoint(candidate.current,point))select(point);
                    }
                };
                listeners=[
                    map.addListener("idle",settle),
                    map.addListener("click",event=>{
                        if(!interactive.current)return;
                        const point=pointOf(event.latLng);
                        if(!point)return;
                        select(point);map.setCenter(event.latLng);
                    }),
                ];
                readyTimer=setTimeout(()=>{if(live&&!interactive.current){failed=true;setMapState("error");}},12000);
            } catch {if(live)setMapState("error");}
        })();
        return ()=>{
            live=false;interactive.current=false;clearTimeout(readyTimer);stopTheme?.();instance.current=null;
            for (const listener of listeners)listener.remove();
            if(window.gm_authFailure===onAuthFailure)window.gm_authFailure=previous;
        };
    },[]);
    useEffect(()=>()=>{gpsRequest.current++;searchRequest.current++;lookup.current?.abort();},[]);

    function select(point) {
        gpsRequest.current++;
        setLocating(false);
        candidate.current=point;
        setTarget(point);setError("");
    }
    function move(point) {
        select(point);
        const map=instance.current;
        if(map&&interactive.current){
            map.setZoom(17);map.setCenter({lat:point.latitude,lng:point.longitude});
        }
    }
    function useGps(){
        setError("");
        if(!navigator.geolocation){setError("shop_gps_unavailable");return;}
        const request=++gpsRequest.current;
        setLocating(true);
        navigator.geolocation.getCurrentPosition(({coords})=>{
            if(request!==gpsRequest.current)return;
            setLocating(false);
            const accuracy=Number.isFinite(coords.accuracy)&&coords.accuracy>=0&&coords.accuracy<=100000?Math.round(coords.accuracy):null;
            const point=exactPin(coords.latitude,coords.longitude,accuracy);
            if(!point){setError("shop_gps_unavailable");return;}
            setGpsFix(point);move(point);
        },()=>{
            if(request!==gpsRequest.current)return;
            setLocating(false);setError("shop_gps_unavailable");
        },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    }
    async function search(event){
        event.preventDefault();
        const text=query.trim();
        if(text.length<3||searching)return;
        const request=++searchRequest.current;
        lookup.current?.abort();
        lookup.current=new AbortController();
        setSearching(true);setMatches([]);setError("");
        try{
            const response=await authenticatedFetch("/vendors/place-search",{
                method:"POST",headers:{"Content-Type":"application/json"},signal:lookup.current.signal,
                body:JSON.stringify({query:text,language}),
            });
            if(!response.ok)throw new Error(response.status===429?"retry":"shop_search_unavailable");
            const {places}=await response.json();
            if(searchRequest.current!==request)return;
            const results=(Array.isArray(places)?places:[]).flatMap(place=>{
                const point=exactPin(place?.latitude,place?.longitude);
                return point?[{id:place.id,point,name:place.name,address:place.address}]:[];
            });
            setMatches(results);
            if(!results.length)setError("shop_no_places");
        }catch(reason){if(searchRequest.current===request)setError(reason?.message==="retry"?"retry":"shop_search_unavailable");}
        finally{if(searchRequest.current===request)setSearching(false);}
    }
    function confirm(){
        if(!target||locating)return;
        const point=candidate.current;
        if(point)onConfirm({...point,accuracy_m:samePoint(point,gpsFix)?gpsFix.accuracy_m:point.accuracy_m});
    }
    const fallback=mapState!=="ready"&&target;
    const previewQuery=fallback ? target.latitude+","+target.longitude : null;
    return <div className="shop-map-step">
        <h3>{t("shop_select_pin")}</h3>
        <form className="shop-map-search" onSubmit={search}>
            <label>{t("shop_search_places")}<input type="search" maxLength={160} value={query}
                onChange={event=>{searchRequest.current++;lookup.current?.abort();setSearching(false);setMatches([]);setError("");setQuery(event.target.value);}}/></label>
            <button type="submit" disabled={searching||query.trim().length<3}>{searching?t("loading"):t("search")}</button>
        </form>
        {matches.length>0&&<ul className="shop-map-results">{matches.map(place=><li key={place.id}>
            <button type="button" onClick={()=>{setMatches([]);move(place.point);}}><strong>{place.name}</strong><small>{place.address}</small></button>
        </li>)}</ul>}
        {browserKey&&<div className="shop-map-viewport" hidden={mapState==="error"} style={mapState==="loading"&&target?{height:0,border:0,visibility:"hidden"}:undefined}>
            <div ref={host} className="shop-map-canvas" role="region" aria-label={t("map_google")}/>
            {mapState==="ready"&&<NavIcon name="nearby" className="shop-map-center-pin" size={38}/>} 
        </div>}
        {mapState==="loading"&&<p role="status">{t("loading")}</p>}
        {(mapState==="unconfigured"||mapState==="error")&&<p>{t("shop_map_picker_fallback")}</p>}
        {mapState==="ready"&&<small>{t("shop_move_map")}</small>}
        {previewQuery&&<iframe className="shop-map-preview" title={t("shop_map_preview_only")}
            src={"https://www.google.com/maps?"+new URLSearchParams({q:previewQuery,z:"17",output:"embed",hl:language})}
            loading="lazy" referrerPolicy="strict-origin-when-cross-origin" tabIndex={-1} style={{pointerEvents:"none"}}/>}
        <div className="vendor-live-actions">
            <button type="button" onClick={useGps} disabled={locating}>{locating?t("loading"):t("use_current_location")}</button>
            <button type="button" className="publish-live" onClick={confirm} disabled={!target||locating}>{t("shop_confirm_pin")}</button>
        </div>
        {error&&<p role="alert">{t(error)}</p>}
    </div>;
}
