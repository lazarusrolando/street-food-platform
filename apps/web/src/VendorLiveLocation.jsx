
import {useLanguage} from "./i18n";
import {useEffect,useRef,useState} from "react";
import {authenticatedFetch} from "./auth";
import {addressFields,exactPin,googleMapsSearch,publicShopAddress} from "./shopAddress.mjs";
import ShopMapPicker from "./ShopMapPicker";
import "./VendorLiveLocation.css";

export default function VendorLiveLocation({vendorId}) {
    const {t,message:localizedError}=useLanguage();
    const [mode,setMode]=useState("address");
    const [address,setAddress]=useState({});
    const [pin,setPin]=useState(null);
    const [previousPin,setPreviousPin]=useState(null);
    const [landmark,setLandmark]=useState("");
    const [busy,setBusy]=useState("");
    const [message,setMessage]=useState("");
    const [error,setError]=useState("");
    const [open,setOpen]=useState(false);
    const gpsRequest=useRef(0);
    useEffect(()=>()=>{gpsRequest.current++;},[]);
    const label=publicShopAddress(address,t);
    const addressValid=label.length>0&&[...label].length<=180;
    const ready=!!pin&&(mode==="gps"||addressValid);
    function clearFeedback(){setError("");setMessage("");}
    function choose(next){
        if(next===mode)return;
        setMode(next);setPin(null);setPreviousPin(null);clearFeedback();
    }
    function pinConfirmed(point){
        setPin(point);setPreviousPin(point);clearFeedback();
    }
    function detect(){
        clearFeedback();setPin(null);
        if(!navigator.geolocation){setError("location_permission_denied");return;}
        const request=++gpsRequest.current;
        setBusy("gps");
        navigator.geolocation.getCurrentPosition(({coords})=>{
            if(request!==gpsRequest.current)return;
            const accuracy=Number.isFinite(coords.accuracy)&&coords.accuracy>=0&&coords.accuracy<=100000?Math.round(coords.accuracy):null;
            const location=exactPin(coords.latitude,coords.longitude,accuracy);
            if(location)setPin(location);
            else setError("location_permission_denied");
            setBusy("");
        },()=>{
            if(request!==gpsRequest.current)return;
            setError("location_permission_denied");setBusy("");
        },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    }
    async function publish(event){
        event.preventDefault();
        if(busy||!ready)return;
        clearFeedback();setBusy("share");
        try{
            const response=await authenticatedFetch("/vendors/"+vendorId+"/location/live",{
                method:"POST",headers:{"Content-Type":"application/json"},
                body:JSON.stringify({...pin,label:mode==="address"?label:(landmark.trim()||null)}),
            });
            if(!response.ok)throw new Error(response.status===429?"retry":"couldnt_share_location");
            setMessage("share_success");
        }catch(reason){setError(reason.message);}
        finally{setBusy("");}
    }
    async function stop(){
        clearFeedback();setBusy("stop");
        try{
            const response=await authenticatedFetch("/vendors/"+vendorId+"/location/live",{method:"DELETE"});
            if(!response.ok)throw new Error("couldnt_stop_sharing");
            setMessage("share_stopped");
        }catch(reason){setError(reason.message);}
        finally{setBusy("");}
    }
    return <details className="vendor-live-location" onToggle={event=>setOpen(event.currentTarget.open)}>
        <summary>{t("share_live")}</summary>
        <p>{t("share_notice")}</p>
        <div className="vendor-live-actions shop-map-modes" role="group" aria-label={t("choose_location")}>
            <button type="button" disabled={!!busy} aria-pressed={mode==="gps"} onClick={()=>choose("gps")}>{t("auto_gps")}</button>
            <button type="button" disabled={!!busy} aria-pressed={mode==="address"} onClick={()=>choose("address")}>{t("shop_enter_address")}</button>
        </div>
        {mode==="address"&&!pin ?
            open&&<ShopMapPicker initialPin={previousPin} onConfirm={pinConfirmed}/> :
            <form onSubmit={publish}>
                {mode==="address"?<>
                    <div className="vendor-live-actions">
                        <strong>{t("shop_address_details")}</strong>
                        <button type="button" disabled={!!busy} onClick={()=>{setPin(null);clearFeedback();}}>{t("shop_change_pin")}</button>
                    </div>
                    <div className="shop-address-fields">
                        {addressFields.map(({name,key,limit,required})=><label key={name}>
                            <span>{t(key)}{required?" *":""}</span>
                            <input required={required} maxLength={limit} type="text" disabled={!!busy}
                                value={address[name]??""} onChange={event=>{
                                    const value=event.target.value;setAddress(previous=>({...previous,[name]:value}));clearFeedback();
                                }}/>
                        </label>)}
                    </div>
                    <small>{t("shop_address_public")}</small>
                    {[...label].length>180&&<p role="alert">{t("shop_address_length")}</p>}
                </>:<>
                    <div className="vendor-live-actions">
                        <button type="button" disabled={!!busy} onClick={detect}>{busy==="gps"?t("loading"):t("detect_location")}</button>
                        {pin&&<a target="_blank" rel="noopener noreferrer" href={googleMapsSearch(pin.latitude+","+pin.longitude)}>{t("shop_preview_pin")}</a>}
                    </div>
                    <label>{t("public_landmark")}<input value={landmark} maxLength={180} disabled={!!busy} onChange={event=>setLandmark(event.target.value)}/></label>
                </>}
                <div className="vendor-live-actions">
                    <button type="submit" className="publish-live" disabled={!!busy||!ready}>{t("share_live")}</button>
                </div>
            </form>}
        <div className="vendor-live-actions shop-map-modes">
            <button type="button" disabled={!!busy} onClick={stop}>{t("stop_live_location")}</button>
        </div>
        {error&&<p role="alert">{localizedError(error)}</p>}
        {message&&<p role="status">{t(message)}</p>}
    </details>;
}
