import {useEffect,useRef,useState} from "react";
import {API_BASE_URL} from "./apiBaseUrl";
import {authenticatedFetch} from "./auth";
import {useLanguage} from "./i18n";
import {eligibleOffer,offerFields,offerStartsAt,offerDateTime,offerError} from "../../mobile/src/screens/offerRules.mjs";
export {eligibleOffer};

const path=id=>"/checkout-offers/vendors/"+encodeURIComponent(id);

export function useShopOffer(vendorId,enabled,management=false){
    const [state,setState]=useState(null), [revision,setRevision]=useState(0);
    useEffect(()=>{
        if(!vendorId||!enabled)return;
        let pending;
        const controller=new AbortController();
        async function load(){
            if(pending||document.hidden)return;
            pending=true;
            try{
                const options={cache:"no-store",signal:controller.signal};
                const response=management?await authenticatedFetch(path(vendorId)+"/schedule",options):await fetch(API_BASE_URL+path(vendorId),options);
                if(!response.ok)throw Error();
                const offer=await response.json();
                if(!controller.signal.aborted)setState({vendorId,offer,error:false});
            }catch{if(!controller.signal.aborted)setState({vendorId,offer:null,error:true});}
            finally{pending=false;}
        }
        void load();
        const timer=setInterval(load,15000);
        document.addEventListener("visibilitychange",load);
        return ()=>{controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",load);};
    },[vendorId,enabled,management,revision]);
    return {offer:state?.vendorId===vendorId?state?.offer??null:null,error:state?.vendorId===vendorId&&!!state?.error,
            loading:!!(vendorId&&enabled&&state?.vendorId!==vendorId),
            refresh:()=>setRevision(n=>n+1), update:offer=>setState({vendorId,offer,error:false})};
}

export function ShopOfferSettings({vendorId}){
    const {t,locale}=useLanguage();
    const {offer:offers,error,refresh}=useShopOffer(vendorId,true,true);
    const [date,setDate]=useState(""),[time,setTime]=useState("");
    const [discount,setDiscount]=useState(""),[minimum,setMinimum]=useState(""),[hours,setHours]=useState("24"),[minutes,setMinutes]=useState("00");
    const [busy,setBusy]=useState(false),[failure,setFailure]=useState("");
    const lock=useRef(false);
    const money=paise=>(paise/100).toLocaleString(locale,{style:"currency",currency:"INR"});
    async function change(event,ending=null){
        event.preventDefault();
        if(lock.current)return;
        const fields=offerFields(discount,minimum,hours,minutes);
        const scheduled=Boolean(date||time), startsAt=scheduled?offerStartsAt(date,time):null;
        if(!ending&&!fields){setFailure("offer_invalid");return;}
        if(!ending&&scheduled&&!startsAt){setFailure("offer_start_invalid");return;}
        lock.current=true;setBusy(true);setFailure("");
        try{
            const response=await authenticatedFetch(path(vendorId)+(ending?"/"+encodeURIComponent(ending.id):scheduled?"/schedule":""),ending?{method:"DELETE"}:
                {method:scheduled?"POST":"PUT",headers:{"Content-Type":"application/json"},
                 body:JSON.stringify(scheduled?{...fields,starts_at:startsAt}:fields)});
            if(!response.ok){setFailure(offerError((await response.json().catch(()=>null))?.detail?.code));return;}
            if(!ending){setDate("");setTime("");}
            refresh();
        }catch{setFailure("couldnt_update");}
        finally{lock.current=false;setBusy(false);}
    }
    return <form className="dash-settings" onSubmit={change}>
        <h3>{t("offer_title")}</h3>
        {error&&<button type="button" className="share-button" onClick={refresh}>{t("retry")}</button>}
        {offers?.map(offer=><div key={offer.id} className="admin-shop-menu-item">
            <p>{t("offer_terms",{discount:money(offer.discount_paise),minimum:money(offer.minimum_paise)})}</p>
            <p>{offer.starts_at?t("offer_window",{start:offerDateTime(offer.starts_at,locale),end:offerDateTime(offer.expires_at,locale)}):t("offer_ends_at",{end:offerDateTime(offer.expires_at,locale)})}</p>
            <button type="button" className="share-button" disabled={busy} onClick={event=>change(event,offer)}>{t(offer.starts_at*1000>Date.now()?"offer_cancel_schedule":"offer_end")}</button>
        </div>)}
        <div className="dash-settings-row">
            <label>{t("offer_discount")}<input required type="number" min="1" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label>
            <label>{t("offer_minimum")}<input required type="number" min="1" step="0.01" value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>
            <fieldset className="offer-validity"><legend>{t("offer_hours")}</legend>
                <input type="number" aria-label={t("offer_hours")+" (HH)"} required min="1" max="168" step="1" value={hours} onChange={e=>setHours(e.target.value)}/>
                <span aria-hidden="true">:</span>
                <input type="number" aria-label={t("offer_hours")+" (MM)"} required min="0" max="59" step="1" value={minutes} onChange={e=>setMinutes(e.target.value)}/>
            </fieldset>
        </div>
        <p>{t("offer_start_hint")}</p>
        <div className="dash-settings-row">
            <label>{t("offer_start_date")}<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
            <label>{t("offer_start_time")}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
        </div>
        <button type="submit" className="primary-action" disabled={busy}>{t(date||time?"offer_schedule":"offer_publish")}</button>
        {failure&&<p role="alert">{t(failure)}</p>}
    </form>;
}
