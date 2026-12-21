import {useEffect,useRef,useState} from "react";
import {authenticatedFetch,getSession} from "./auth";
import {useLanguage} from "./i18n";

export default function WebFavoriteButton({vendorId,userId}){
    const {t}=useLanguage();
    const [saved,setSaved]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
    const live=useRef(false), lock=useRef(false);
    async function load(signal){
        const response=await authenticatedFetch("/discovery/favorites",{signal});
        if(!response.ok)throw new Error();
        const rows=await response.json();
        if(live.current&&!signal?.aborted&&getSession()?.user.id===userId)setSaved(rows.some(row=>row.id===vendorId));
    }
    useEffect(()=>{
        live.current=true;
        const controller=new AbortController();
        void load(controller.signal).catch(()=>{if(!controller.signal.aborted)setError(true);});
        return ()=>{live.current=false;controller.abort();};
    },[]);
    async function toggle(){
        if(lock.current||getSession()?.user.id!==userId)return;
        lock.current=true;setBusy(true);setError(false);
        try{
            if(saved===null)await load();
            else {
                const response=await authenticatedFetch("/discovery/favorites/"+encodeURIComponent(vendorId),{method:saved?"DELETE":"PUT"});
                if(!response.ok)throw new Error();
                if(live.current&&getSession()?.user.id===userId)setSaved(!saved);
            }
        }catch{if(live.current)setError(true);}
        finally{lock.current=false;if(live.current)setBusy(false);}
    }
    return <div><button type="button" className="share-button" aria-pressed={saved??undefined} disabled={busy||(saved===null&&!error)} onClick={toggle}>
        {saved===null?t(error?"retry":"loading"):t(saved?"unsave_vendor":"save_vendor")}
    </button>{error&&<small role="alert">{t("couldnt_update")}</small>}</div>;
}