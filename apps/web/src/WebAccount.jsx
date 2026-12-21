import {useEffect,useRef,useState} from "react";
import {authenticatedFetch,clearSession,getSession,saveSession} from "./auth";
import {useLanguage} from "./i18n";
import {readTheme,setTheme} from "./webTheme.mjs";
import "./WebAccount.css";

const preferences=[["vendor_updates","vendor_updates"],["favorites","favorites_updates"],["promotions","promotions"],["system","service_notices"]];
const json=(method,value)=>({method,headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
async function request(path,options){
    const response=await authenticatedFetch(path,options);
    if(!response.ok)throw new Error(response.status===401?"web_invalid_login":"error_loading");
    return response.status===204?null:response.json();
}

export default function WebAccount({account,onClose,onUser,onVendor,onSignOut,onDriver}){
    const {t,locale}=useLanguage();
    const dialog=useRef(null), action=useRef(false), mounted=useRef(false), actionRevision=useRef(0);
    const [name,setName]=useState(account.display_name);
    const [theme,setThemeState]=useState(readTheme);
    const [deleteStage,setDeleteStage]=useState(0);
    const [password,setPassword]=useState("");
    const [deleteBusy,setDeleteBusy]=useState(false);
    const [tab,setTab]=useState("account_settings");
    const [favorites,setFavorites]=useState(null);
    const [prefs,setPrefs]=useState(null),[inbox,setInbox]=useState(null);
    const [busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState("");
    const live=()=>mounted.current&&getSession()?.user.id===account.id;
    useEffect(()=>{
        mounted.current=true;
        const element=dialog.current;
        element?.showModal();
        return ()=>{mounted.current=false;element?.close();};
    },[]);
    async function perform(fn){
        if(action.current)return;
        action.current=true;actionRevision.current++;setBusy(true);setError("");setSaved("");
        try{await fn();}
        catch(reason){if(mounted.current)setError(reason?.message==="web_invalid_login"?"web_invalid_login":"error_loading");}
        finally{action.current=false;if(mounted.current)setBusy(false);}
    }
    async function refresh(signal,revision=actionRevision.current){
        const options={signal,cache:"no-store"};
        const applies=()=>!signal?.aborted&&live()&&revision===actionRevision.current;
        const results=await Promise.allSettled([
            request("/notifications/preferences",options).then(value=>{if(applies())setPrefs(value);}),
            request("/notifications?limit=50",options).then(value=>{if(applies())setInbox(value);}),
        ]);
        const failed=results.find(result=>result.status==="rejected");
        if(failed)throw failed.reason;
    }
    useEffect(()=>{
        if(tab!=="notifications_title")return;
        let pending;
        async function loadInbox(){
            if(document.hidden||pending||action.current||!live())return;
            const controller=new AbortController();
            const revision=actionRevision.current;
            pending=controller;
            try{
                await refresh(controller.signal,revision);
            }catch{/* Keep the manual refresh control available. */}
            finally{pending=null;}
        }
        const timer=setInterval(loadInbox,15000);
        document.addEventListener("visibilitychange",loadInbox);
        return ()=>{clearInterval(timer);pending?.abort();document.removeEventListener("visibilitychange",loadInbox);};
    },[tab,account.id]);
    function choose(key){
        if(busy)return;
        setTab(key);setError("");setSaved("");setDeleteStage(0);setPassword("");
        if(key==="notifications_title")void perform(refresh);
        if(key==="saved_title")void perform(refreshFavorites);
    }
    async function refreshFavorites(){
        const rows=await request("/discovery/favorites");
        if(live())setFavorites(rows);
    }
    function unsave(vendor){
        void perform(async()=>{
            await request("/discovery/favorites/"+encodeURIComponent(vendor.id),{method:"DELETE"});
            if(live())setFavorites(rows=>rows.filter(row=>row.id!==vendor.id));
        });
    }
    function saveName(event){
        event.preventDefault();
        if(!name.trim()||name.trim()===account.display_name)return;
        void perform(async()=>{
            const user=await request("/auth/me",json("PATCH",{display_name:name.trim()}));
            const session=getSession();
            if(live()&&user.id===account.id){saveSession({...session,user});onUser(user);setName(user.display_name);setSaved("profile_saved");}
        });
    }
    function cancelDelete(){
        if(action.current)return;
        setDeleteStage(0);setPassword("");setError("");
    }
    function continueDelete(event){
        event.preventDefault();
        if(deleteStage===1&&password&&live()&&!action.current){
            setError("");setDeleteStage(2);
        }
    }
    async function deleteAccount(){
        if(deleteStage!==2||!password||!live()||action.current)return;
        action.current=true;
        setDeleteBusy(true);setError("");setSaved("");
        const credential=password;
        setPassword("");
        try{
            // Refresh an expired session before forwarding the password. A
            // wrong password must never be sent twice through refresh/retry.
            const current=await request("/auth/me");
            if(!live()||current?.id!==account.id)throw new Error("web_invalid_login");
            const response=await authenticatedFetch("/auth/me",json("DELETE",{password:credential}),false);
            if(response.status!==204)throw new Error(response.status===401?"web_invalid_login":"error_loading");
            if(live()){clearSession();onSignOut();}
        }catch(reason){
            if(mounted.current){
                setDeleteStage(1);
                setError(reason?.message==="web_invalid_login"?"web_delete_verify":"error_loading");
            }
        }finally{action.current=false;if(mounted.current)setDeleteBusy(false);}
    }
    function change(field,checked){
        void perform(async()=>{
            const updated=await request("/notifications/preferences",json("PATCH",{[field]:checked}));
            if(!live())return;
            setPrefs(updated);
            // Muting vendor updates also hides live batch alerts immediately.
            if(field==="vendor_updates"){
                if(!checked)setInbox(rows=>rows?.filter(item=>item.data?.kind!=="fresh_batch")??null);
                try {
                    const rows=await request("/notifications?limit=50",{cache:"no-store"});
                    if(live())setInbox(rows);
                }catch{/* The saved preference is valid even if the inbox refresh fails. */}
            }
        });
    }
    function read(item){
        void perform(async()=>{
            if(!item.read_at)await request("/notifications/"+encodeURIComponent(item.id)+"/read",{method:"PATCH"});
            if(!live())return;
            setInbox(rows=>rows.map(row=>row.id===item.id?{...row,read_at:row.read_at??new Date().toISOString()}:row));
            if(typeof item.data?.vendor_id==="string")onVendor(item.data.vendor_id);
        });
    }
    return <dialog className="web-profile" ref={dialog} aria-labelledby="web-profile-title" onCancel={event=>{event.preventDefault();if(!deleteBusy)onClose();}}>
        <header><h2 id="web-profile-title">{t("profile")}</h2><button type="button" disabled={deleteBusy} onClick={onClose}>{t("web_close")}</button></header>
        <nav aria-label={t("profile")}>
            {["account_settings","notifications_title","saved_title"].map(key=><button key={key} type="button" aria-pressed={tab===key} disabled={busy||deleteBusy} onClick={()=>choose(key)}>{t(key)}</button>)}
        </nav>
        {tab==="account_settings"?<>{deleteStage===0?<><form onSubmit={saveName}>
            {account.email&&<p>{account.email}</p>}
            <label>{t("account_display_name")}<input value={name} onChange={event=>setName(event.target.value)} required maxLength={120} autoComplete="nickname" /></label>
            <button type="submit" disabled={busy||!name.trim()||name.trim()===account.display_name}>{t("account_save_changes")}</button>
            <button type="button" onClick={onSignOut} disabled={busy}>{t("sign_out")}</button>
        </form><fieldset className="web-theme-field"><legend>{t("appearance")}</legend>
            <p>{t("theme_description")}</p>
            <label>{t("appearance")} <select value={theme} onChange={event=>setThemeState(setTheme(event.target.value))}>
                <option value="system">{t("system_default")}</option>
                <option value="light">{t("light_mode")}</option>
                <option value="dark">{t("dark_mode")}</option>
            </select></label>
        </fieldset>{onDriver&&<button type="button" disabled={busy} onClick={onDriver}>{t("driver_deliveries")}</button>}<button type="button" className="web-delete-button" disabled={busy} onClick={()=>{setError("");setSaved("");setDeleteStage(1);}}>{t("delete_account")}</button></>:<section className="web-delete-panel" aria-labelledby="web-delete-heading">
            <h3 id="web-delete-heading">{t("delete_account_title")}</h3>
            <p><strong>{t("cannot_undo")}</strong> {t("delete_warning")}</p>
            {deleteStage===1?<form onSubmit={continueDelete}>
                <label>{t("current_password")}
                    <input type="password" autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)} required maxLength={128} />
                </label>
                <button type="submit" disabled={!password}>{t("continue_delete")}</button>
            </form>:<button type="button" className="web-delete-button" disabled={deleteBusy} onClick={()=>void deleteAccount()}>{t(deleteBusy?"deleting":"delete_account")}</button>}
            <button type="button" disabled={deleteBusy} onClick={cancelDelete}>{t("cancel")}</button>
        </section>}</>:tab==="saved_title"?<section aria-label={t("saved_title")}>
            <button type="button" disabled={busy} onClick={()=>void perform(refreshFavorites)}>{t("refresh")}</button>
            {favorites&&(!favorites.length?<p>{t("saved_empty")}</p>:<ul>{favorites.map(vendor=><li key={vendor.id}>
                <button type="button" onClick={()=>onVendor(vendor.id)}>{vendor.name}</button>
                <button type="button" disabled={busy} aria-label={t("remove")+": "+vendor.name} onClick={()=>unsave(vendor)}>{t("remove")}</button>
            </li>)}</ul>)}
        </section>:<>
            <button type="button" disabled={busy} onClick={()=>void perform(refresh)}>{t("refresh")}</button>
            {prefs&&<fieldset><legend>{t("what_you_hear_about")}</legend>
                {preferences.map(([field,key])=><label key={field}><input type="checkbox" checked={!!prefs[field]} disabled={busy} onChange={event=>change(field,event.target.checked)}/>{t(key)}</label>)}
            </fieldset>}
            {inbox&&<section aria-label={t("recent_activity")}><h3>{t("recent_activity")}</h3>
                {!inbox.length?<p>{t("no_notifications")}</p>:<ul>{inbox.map(item=><li key={item.id} data-unread={!item.read_at}>
                    <button type="button" disabled={busy} onClick={()=>read(item)}><strong>{item.data?.kind==="fresh_batch"?t("batch_title"):item.category==="favorites"&&item.title.endsWith(" is open")?t("shop_open_message",{name:item.title.slice(0,-8)}):item.title}</strong>
                    <span>{item.data?.kind==="fresh_batch"?t("batch_notice",{dish:item.data.item_name,shop:item.data.vendor_name}):item.category==="favorites"&&item.body==="A vendor you saved says it is open now."?t("saved_shop_open_body"):item.body}</span>
                    <small>{new Date(item.created_at).toLocaleString(locale)}</small></button>
                </li>)}</ul>}
            </section>}
        </>}
        {busy&&<p role="status">{t("loading")}</p>}
        {saved&&<p role="status">{t(saved)}</p>}
        {error&&<p role="alert">{t(error)}</p>}
    </dialog>;
}