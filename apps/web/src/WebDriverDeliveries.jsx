import {useEffect,useRef,useState} from "react";
import {API_BASE_URL} from "./apiBaseUrl";
import {authenticatedFetch,getSession} from "./auth";
import {useLanguage} from "./i18n";
import {createDriverLocation,deliveryPath,tripDirections} from "./driverLocation.mjs";
import "./WebDriverDeliveries.css";

const validRows=data=>Array.isArray(data)?data.filter(item=>item&&typeof item.id==="string"):[];
const check=response=>{
    if(!response.ok)throw Object.assign(new Error("request failed"),{status:response.status});
    return response;
};
export default function WebDriverDeliveries({userId,initialShops,onClose}){
    const {t}=useLanguage();
    const dialog=useRef(null), controller=useRef(null), lock=useRef(false), mounted=useRef(false);
    const [shops,setShops]=useState(initialShops);
    const [rows,setRows]=useState(null),[error,setError]=useState(false);
    const [trip,setTrip]=useState(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
    const [revision,setRevision]=useState(0);
    const signedIn=()=>getSession()?.user?.id===userId;
    useEffect(()=>{
        const element=dialog.current;
        mounted.current=true;
        element.showModal();
        const geo=window.isSecureContext?navigator.geolocation:null;
        const driver=createDriverLocation({
            geo,
            visible:()=>document.visibilityState==="visible"&&signedIn(),
            onState:setTrip,onNotice:setNotice,
            async claim(orderId){
                if(!signedIn())throw new Error("missing session");
                const response=check(await authenticatedFetch(deliveryPath(orderId)+"/start",{method:"POST",cache:"no-store"}));
                const session=await response.json();
                if(typeof session.sharing_id!=="string")throw new Error("missing sharing id");
                return {sharingId:session.sharing_id,address:session.delivery_address,dropoff:session.dropoff,shop:session.shop};
            },
            async publish(orderId,session,point,signal){
                if(!signedIn()||signal.aborted)throw Object.assign(new Error("missing session"),{status:401});
                check(await authenticatedFetch(deliveryPath(orderId)+"/position",{
                    method:"PUT",headers:{"Content-Type":"application/json"},
                    body:JSON.stringify({sharing_id:session.sharingId,...point}),signal
                }));
            },
            async release(orderId,session){
                const current=getSession();
                if(current?.user?.id!==userId)return false;
                const response=await fetch(API_BASE_URL+deliveryPath(orderId)+"?"+new URLSearchParams({sharing_id:session.sharingId}),{
                    method:"DELETE",headers:{Authorization:"Bearer "+current.tokens.access_token},keepalive:true,cache:"no-store"
                });
                return response.ok;
            }
        });
        controller.current=driver;
        function hide(){if(document.visibilityState!=="visible")void driver.stop();}
        function leave(){void driver.stop();}
        document.addEventListener("visibilitychange",hide);
        window.addEventListener("pagehide",leave);
        return ()=>{
            mounted.current=false;
            document.removeEventListener("visibilitychange",hide);
            window.removeEventListener("pagehide",leave);
            void driver.dispose();
            if(controller.current===driver)controller.current=null;
            element.close();
        };
    },[userId]);
    useEffect(()=>{
        const abort=new AbortController();let timer;
        async function load(){
            if(!signedIn()){void controller.current?.stop();return;}
            if(document.visibilityState!=="visible"){timer=setTimeout(load,15000);return;}
            try{
                const opts={signal:abort.signal,cache:"no-store"};
                const available=validRows(await check(await authenticatedFetch("/vendors/driver-shops",opts)).json());
                const lists={};
                // A sequential load also avoids overlapping refresh-token rotation.
                for(const vendor of available){
                    if(abort.signal.aborted||!signedIn())return;
                    lists[vendor.id]=validRows(await check(await authenticatedFetch("/orders/vendors/"+encodeURIComponent(vendor.id)+"/deliveries",opts)).json());
                }
                if(abort.signal.aborted)return;
                if(!signedIn()){void controller.current?.stop();return;}
                setShops(available);setRows(lists);setError(false);
                const current=controller.current?.current();
                if(current&&!Object.values(lists).some(list=>list.some(row=>row.id===current.orderId)))
                    void controller.current.stop("delivery_finished");
            }catch(reason){
                if(abort.signal.aborted)return;
                if(!signedIn()){void controller.current?.stop();return;}
                setError(true);setRows(null);
                if([401,403,404].includes(reason?.status))void controller.current?.stop("couldnt_share_location");
            }
            if(!abort.signal.aborted)timer=setTimeout(load,15000);
        }
        void load();
        return ()=>{abort.abort();clearTimeout(timer);};
    },[userId,revision]);
    function canStart(vendorId,orderId){
        return signedIn()&&!busy&&!trip&&rows?.[vendorId]?.some(row=>row.id===orderId);
    }
    async function deliver(orderId){
        if(lock.current||!signedIn())return;
        const order=Object.values(rows??{}).flat().find(row=>row.id===orderId);
        if(!order?.yours&&!(trip?.session&&trip.orderId===orderId))return;
        if(!window.confirm(t("delivery_confirm_text")))return;
        lock.current=true;setBusy(true);setNotice("");
        try{
            if(controller.current?.current()?.orderId===orderId)void controller.current.stop("");
            check(await authenticatedFetch(deliveryPath(orderId)+"/delivered",{method:"POST",cache:"no-store"}));
            if(mounted.current&&signedIn()){setNotice("delivery_finished");setRevision(value=>value+1);}
        }catch{if(mounted.current&&signedIn())setNotice("couldnt_update");}
        finally{lock.current=false;if(mounted.current)setBusy(false);}
    }
    const directions=trip?.session?tripDirections(trip.session.dropoff):null;
    function close(){void controller.current?.stop();onClose();}
    return <dialog className="web-driver-panel" ref={dialog} aria-labelledby="driver-panel-title" onCancel={event=>{event.preventDefault();close();}}>
        <header><h2 id="driver-panel-title">{t("driver_deliveries")}</h2><button type="button" onClick={close}>{t("web_close")}</button></header>
        <p>{t("web_driver_foreground")}</p>
        {!window.isSecureContext&&<p role="alert">{t("web_driver_secure_context")}</p>}
        {notice&&<p role="status">{t(notice)}</p>}
        {trip&&<section className="web-driver-trip">
            <strong>{t("delivery")} #{trip.orderId.slice(0,8)}</strong>
            {trip.session?.address&&<p>{trip.session.address}</p>}
            <p role="status">{t(trip.pending?"loading":trip.hasFix?"live_location":"driver_wait")}</p>
            {directions&&<a href={directions} target="_blank" rel="noreferrer" onClick={()=>void controller.current?.stop()}>{t("open_directions")}</a>}
            <div className="web-driver-actions">
                <button type="button" onClick={()=>void controller.current?.stop()}>{t("stop_live_location")}</button>
                {trip.session&&<button type="button" disabled={busy} onClick={()=>void deliver(trip.orderId)}>{t("mark_delivered")}</button>}
            </div>
        </section>}
        {error&&!trip&&<p role="alert">{t("error_loading")} <button type="button" onClick={()=>setRevision(value=>value+1)}>{t("retry")}</button></p>}
        {!rows&&!error&&!trip&&<p role="status">{t("loading")}</p>}
        {rows&&!shops.length&&<p>{t("no_driver_shops")}</p>}
        {rows&&shops.map(vendor=><section key={vendor.id} className="web-driver-shop">
            <h3>{vendor.name}</h3>
            {rows[vendor.id]?.length ? <ul>{rows[vendor.id].map(order=><li key={order.id}>
                <button type="button" disabled={!canStart(vendor.id,order.id)}
                    onClick={()=>{
                        if(!canStart(vendor.id,order.id))return;
                        if(!window.isSecureContext){setNotice("web_driver_secure_context");return;}
                        controller.current?.start(order.id);
                    }}>
                    {t(order.yours?"resume_gps":"start_gps",{id:order.id.slice(0,8)})}
                </button>
                {Boolean(order.yours)&&trip?.orderId!==order.id&&<button type="button" disabled={busy||Boolean(trip)} onClick={()=>void deliver(order.id)}>{t("mark_delivered")}</button>}
            </li>)}</ul>:<p>{t("delivery_none")}</p>}
        </section>)}
    </dialog>;
}