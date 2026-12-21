import {useEffect,useRef,useState} from "react";
import {authenticatedFetch,getSession} from "./auth";
import {API_BASE_URL} from "./apiBaseUrl";
import {useLanguage} from "./i18n";
import "./FreshBatches.css";

function useLive(path, request, accept, polling) {
    const [value,setValue]=useState(null), [failed,setFailed]=useState(false), [revision,revise]=useState(0);
    useEffect(()=>{
        if(!path)return;
        let active=true, pending;
        async function load(){
            if(pending || document.hidden)return;
            const controller=new AbortController();
            pending=controller;
            try {
                const response=await request(path,{signal:controller.signal,cache:"no-store"});
                if(!response.ok)throw new Error();
                const result=await response.json();
                if(!accept(result))throw new Error();
                if(active){setValue(result);setFailed(false);}
            } catch { if(active)setFailed(true); }
            finally {pending=null;}
        }
        void load();
        const timer=polling?setInterval(load,10000):null;
        document.addEventListener("visibilitychange",load);
        return ()=>{active=false;pending?.abort();clearInterval(timer);document.removeEventListener("visibilitychange",load);};
    },[path,request,accept,polling,revision]);
    return {value,setValue,failed,refresh:()=>revise(n=>n+1)};
}
const publicGet=(path,options)=>fetch(API_BASE_URL+path,options);
const followShape=value=>typeof value?.following==="boolean";
const base=id=>"/fresh-batches/vendors/"+encodeURIComponent(id);
const activeRows=rows=>(rows??[]).filter(row=>row.expires_at*1000>Date.now());
const clock=(seconds,locale)=>new Date(seconds*1000).toLocaleTimeString(locale,{hour:"numeric",minute:"2-digit"});
const putFollow=following=>({method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({following})});

export function CustomerFreshBatches({vendorId,userId}){
    const {t,locale}=useLanguage();
    const path=base(vendorId);
    const rows=useLive(path,publicGet,Array.isArray,true);
    const follow=useLive(userId?path+"/follow":null,authenticatedFetch,followShape,false);
    const lock=useRef(false);
    const [busy,setBusy]=useState(false), [error,setError]=useState(false);
    async function toggle(){
        if(lock.current||!follow.value||getSession()?.user?.id!==userId)return;
        lock.current=true;setBusy(true);setError(false);
        try {
            const response=await authenticatedFetch(path+"/follow",putFollow(!follow.value.following));
            if(!response.ok)throw new Error();
            const value=await response.json();
            if(getSession()?.user?.id===userId)follow.setValue(value);
        }catch{setError(true);}
        finally{lock.current=false;setBusy(false);}
    }
    const active=rows.failed?[]:activeRows(rows.value);
    return <section className="fresh-batches" aria-label={t("batch_title")}>
        <h3>{t("batch_title")}</h3>
        {rows.failed?<button type="button" className="share-button" onClick={rows.refresh}>{t("retry")}</button>
        :rows.value===null?<p>{t("loading")}</p>:active.length?
            <ul>{active.map(row=><li key={row.id}><strong>{row.item_name}</strong><span>{t("batch_until",{time:clock(row.expires_at,locale)})}</span></li>)}</ul>
        :<p>{t("batch_none")}</p>}
        {userId ? follow.failed ? <button type="button" className="share-button" onClick={follow.refresh}>{t("retry")}</button>
            : <button type="button" className="share-button" aria-pressed={Boolean(follow.value?.following)} disabled={busy||follow.value===null} onClick={toggle}>{t(follow.value?.following?"batch_unfollow":"batch_follow")}</button>
            :<a className="share-button" href={"/login?next="+encodeURIComponent("/?vendor="+vendorId)}>{t("batch_sign_in")}</a>}
        {error&&<p role="alert">{t("couldnt_update")}</p>}
    </section>;
}

export function AdminFreshBatches({vendorId,items}){
    const {t,locale}=useLanguage();
    const path=base(vendorId);
    const rows=useLive(path,publicGet,Array.isArray,true);
    const lock=useRef(false);
    const [selected,setSelected]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(false);
    const eligible=items.filter(item=>item.is_available);
    const selectedId=eligible.some(item=>item.id===selected)?selected:(eligible[0]?.id??"");
    const active=rows.failed?[]:activeRows(rows.value);
    async function change(batch){
        if(lock.current||(!batch&&!selectedId))return;
        lock.current=true;setBusy(true);setError(false);
        try{
            const response=await authenticatedFetch(path+(batch?"/batches/"+encodeURIComponent(batch.id):"/items/"+encodeURIComponent(selectedId)),{method:batch?"DELETE":"POST"});
            if(!response.ok)throw new Error();
            const result=batch?null:await response.json();
            rows.setValue(current=>batch?(current??[]).filter(row=>row.id!==batch.id):[...(current??[]).filter(row=>row.id!==result.id),result]);
            rows.refresh();
        }catch{setError(true);rows.refresh();}
        finally{lock.current=false;setBusy(false);}
    }
    return <section className="fresh-batches" aria-label={t("batch_title")}>
        <h4>{t("batch_title")}</h4><p>{t("batch_admin_hint")}</p>
        {rows.failed?<button type="button" className="share-button" onClick={rows.refresh}>{t("retry")}</button>:
        rows.value===null?<p>{t("loading")}</p>:<>
            {!!active.length&&<ul>{active.map(batch=><li key={batch.id}><strong>{batch.item_name}</strong><span>{t("batch_until",{time:clock(batch.expires_at,locale)})}</span>
                <button type="button" className="share-button" aria-label={t("batch_sold_out")+": "+batch.item_name} disabled={busy} onClick={()=>change(batch)}>{t("batch_sold_out")}</button></li>)}</ul>}
            {!!eligible.length&&<div className="fresh-batch-controls"><select aria-label={t("batch_dish")} value={selectedId} onChange={e=>setSelected(e.target.value)}>{eligible.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
                <button type="button" className="primary-action" disabled={busy||active.some(row=>row.menu_item_id===selectedId)} onClick={()=>change(null)}>{t("batch_ready")}</button></div>}
        </>}
        {error&&<p role="alert">{t("couldnt_update")}</p>}
    </section>;
}
