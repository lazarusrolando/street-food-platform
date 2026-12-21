import {useEffect,useRef,useState} from "react";
import {authenticatedFetch,getSession} from "./auth";
import {API_BASE_URL} from "./apiBaseUrl";
import {useLanguage} from "./i18n";

const fields=["food_rating","hygiene_rating","value_rating"];
export default function WebVendorReviews({vendorId,userId,onReview}){
    const {t,locale}=useLanguage();
    const path="/discovery/vendors/"+encodeURIComponent(vendorId)+"/reviews";
    const [rows,setRows]=useState(null),[loadError,setLoadError]=useState(false),[saving,setSaving]=useState(false);
    const [ratings,setRatings]=useState({food_rating:5,hygiene_rating:5,value_rating:5});
    const [comment,setComment]=useState(""),[notice,setNotice]=useState("");
    const active=useRef(false),pending=useRef(false),request=useRef(0);
    async function load(signal){
        const id=++request.current;
        setLoadError(false);
        try{
            const response=await fetch(API_BASE_URL+path,{signal});
            if(!response.ok)throw new Error();
            const data=await response.json();
            if(active.current&&request.current===id)setRows(Array.isArray(data)?data:[]);
        }catch{if(active.current&&!signal?.aborted&&request.current===id)setLoadError(true);}
    }
    useEffect(()=>{
        active.current=true;
        const controller=new AbortController();
        void load(controller.signal);
        return ()=>{active.current=false;controller.abort();};
    },[]);
    async function submit(event){
        event.preventDefault();
        if(!userId||pending.current||getSession()?.user.id!==userId)return;
        pending.current=true;setSaving(true);setNotice("");
        try{
            const response=await authenticatedFetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...ratings,comment:comment.trim()||null})});
            if(!response.ok)throw new Error();
            if(active.current&&getSession()?.user.id===userId){setComment("");setNotice("review_added");void load();onReview?.();}
        }catch{if(active.current)setNotice("review_error");}
        finally{pending.current=false;if(active.current)setSaving(false);}
    }
    return <section className="web-vendor-reviews" aria-label={t("reviews")}>
        <h3>{t("reviews")}</h3>
        {loadError?<button type="button" className="share-button" onClick={()=>void load()}>{t("retry")}</button>
            :rows===null?<p role="status">{t("loading")}</p>
            :<ul>{rows.map(row=><li key={row.id}><strong>{row.display_name}</strong>
                <span> {Number(row.overall_rating).toLocaleString(locale,{maximumFractionDigits:1})} / 5</span>{row.comment&&<p>{row.comment}</p>}
            </li>)}</ul>}
        {userId&&<form onSubmit={submit}>
            <h4>{t("write_review")}</h4>
            {fields.map(key=><label key={key}>{t(key)} <select value={ratings[key]} disabled={saving} onChange={event=>{const score=Number(event.target.value);setRatings(previous=>({...previous,[key]:score}));}}>
                {[1,2,3,4,5].map(score=><option key={score} value={score}>{score.toLocaleString(locale)}</option>)}
            </select></label>)}
            <textarea aria-label={t("comment_placeholder")} placeholder={t("comment_placeholder")} value={comment} disabled={saving} maxLength={2000} onChange={event=>setComment(event.target.value)}/>
            <button type="submit" className="share-button" disabled={saving}>{t(saving?"sending":"post_review")}</button>
        </form>}
        {notice&&<p role={notice==="review_error"?"alert":"status"}>{t(notice)}</p>}
    </section>;
}