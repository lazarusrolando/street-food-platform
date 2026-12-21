
import {useEffect,useRef,useState} from "react";
import {useLanguage,enumLabel} from "./i18n";
import {authenticatedFetch} from "./auth";
import VendorLiveLocation from "./VendorLiveLocation";
import NavIcon from "./NavIcon";
import {ShopOfferSettings} from "./ShopOffers";
import AdminShopOrders from "./AdminShopOrders";
import AdminShopMenu from "./AdminShopMenu.jsx";
import AdminShopSchedule from "./AdminShopSchedule.jsx";
import "./AdminShopDashboard.css";

const KINDS=["cart","stall","dhaba","mess","tiffin","food_truck","shop","temporary"];
const STATUS=["open","closed","temporarily_closed","sold_out"];
const PANELS=[["settings","admin_shop_settings"],["orders","vendor_orders"],["menu","manage_menu"],["schedule","weekly_schedule"]];
const emptyDraft=()=>({name:"",vendor_type:"cart",description:""});
const jsonOptions=(method,data)=>({method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});

function AdminShopSettings({vendor,updateVendor,removeVendor,working,setWorking}) {
    const {t}=useLanguage();
    const [deliveryEnabled,setDeliveryEnabled]=useState(vendor.delivery_enabled);
    const [deliveryFee,setDeliveryFee]=useState(String(vendor.delivery_fee));
    const [deliveryRadius,setDeliveryRadius]=useState(String(vendor.delivery_radius_m));
    const [settingsMessage,setSettingsMessage]=useState("");
    const [availabilityError,setAvailabilityError]=useState("");
    const [confirmDelete,setConfirmDelete]=useState(false);
    const [deleteError,setDeleteError]=useState(false);
    const busy=!!working;
    async function availability(next){
        if(busy||next===vendor.status)return;
        setWorking("availability");setAvailabilityError("");
        try{
            const response=await authenticatedFetch("/vendors/"+vendor.id+"/status",jsonOptions("PATCH",{status:next}));
            if(!response.ok)throw Error();
            updateVendor(vendor.id,{status:next});
        }catch{setAvailabilityError("couldnt_update_status");}
        finally{setWorking("");}
    }
    async function saveDelivery(event){
        event.preventDefault();
        if(busy)return;
        const fee=Number(deliveryFee),radius=Number(deliveryRadius);
        if(!String(deliveryFee).trim()||!String(deliveryRadius).trim()||!Number.isFinite(fee)||fee<0||fee>9999||!Number.isInteger(radius)||radius<250||radius>25000){
            setSettingsMessage("valid_fee_radius");return;
        }
        setWorking("delivery");setSettingsMessage("");
        try{
            const data={delivery_enabled:deliveryEnabled,delivery_fee:fee,delivery_radius_m:radius};
            const response=await authenticatedFetch("/vendors/"+vendor.id+"/ordering-settings",jsonOptions("PATCH",data));
            if(!response.ok)throw Error();
            updateVendor(vendor.id,data);
            setSettingsMessage("delivery_saved");
        }catch{setSettingsMessage("couldnt_update");}
        finally{setWorking("");}
    }
    async function remove(){
        if(busy||!confirmDelete)return;
        setWorking("delete");setDeleteError(false);
        try{
            const response=await authenticatedFetch("/vendors/"+vendor.id,{method:"DELETE"});
            if(!response.ok)throw Error();
            removeVendor(vendor);
        }catch{setDeleteError(true);}
        finally{setWorking("");}
    }
    return <div className="admin-shop-settings">
        <div className="vendor-toolbar">
            <label className="availability-label">{t("web_available")}
                <select value={vendor.status} disabled={busy} onChange={event=>void availability(event.target.value)}>
                    {!STATUS.includes(vendor.status)&&<option value={vendor.status}>{enumLabel(t,vendor.status)}</option>}
                    {STATUS.map(value=><option key={value} value={value}>{enumLabel(t,value)}</option>)}
                </select>
            </label>
            <span className="availability-hint">{t("vendor_dashboard_subtitle")}</span>
        </div>
        {availabilityError&&<p role="alert" className="auth-error">{t(availabilityError)}</p>}
        <VendorLiveLocation vendorId={vendor.id}/>
        <ShopOfferSettings key={vendor.id} vendorId={vendor.id}/>
        <form className="dash-settings" onSubmit={saveDelivery}>
            <h3>{t("delivery_settings")}</h3>
            <label className="dash-check">
                <input type="checkbox" checked={deliveryEnabled} disabled={busy} onChange={event=>{setDeliveryEnabled(event.target.checked);setSettingsMessage("");}}/>{t("offer_delivery")}
            </label>
            <div className="dash-settings-row">
                <label>{t("delivery_fee_label")}<input type="number" min="0" max="9999" step="0.01" required value={deliveryFee} disabled={busy}
                    onChange={event=>{setDeliveryFee(event.target.value);setSettingsMessage("");}}/></label>
                <label>{t("max_delivery_distance")}<input type="number" min="250" max="25000" step="1" required value={deliveryRadius} disabled={busy}
                    onChange={event=>{setDeliveryRadius(event.target.value);setSettingsMessage("");}}/></label>
                <button className="dash-save" type="submit" disabled={busy}>{t(working==="delivery"?"saving":"save_order_settings")}</button>
            </div>
            {settingsMessage&&<small role={settingsMessage==="delivery_saved"?"status":"alert"}
                className={settingsMessage==="delivery_saved"?"dash-saved":"dash-error"}>{t(settingsMessage)}</small>}
        </form>
        <section className="admin-shop-remove">
            {confirmDelete?<>
                <strong>{t("delete_shop_confirm",{name:vendor.name})}</strong>
                <p>{t("delete_shop_warning")}</p>
                <div className="order-action-row">
                    <button type="button" className="primary-action" disabled={busy} onClick={()=>{setConfirmDelete(false);setDeleteError(false);}}>{t("keep_shop")}</button>
                    <button type="button" className="danger-action" disabled={busy} onClick={()=>void remove()}>{t(working==="delete"?"deleting":"delete_shop_btn")}</button>
                </div>
            </>:<button type="button" className="danger-action" disabled={busy} onClick={()=>setConfirmDelete(true)}>{t("delete_shop")}</button>}
            {deleteError&&<p className="auth-error" role="alert">{t("delete_error")}</p>}
        </section>
    </div>;
}

export default function VendorDashboard({open,onClose}) {
    const {t}=useLanguage();
    const dialog=useRef(null);
    const [shops,setShops]=useState(null);
    const [selection,setSelection]=useState("");
    const [view,setView]=useState("settings");
    const [editing,setEditing]=useState(false);
    const [draft,setDraft]=useState(emptyDraft);
    const [working,setWorking]=useState("");
    const [loadVersion,reload]=useState(0);
    const [loadError,setLoadError]=useState("");
    const [formError,setFormError]=useState("");
    const [notice,setNotice]=useState(null);
    const selected=shops?.find(shop=>shop.id===selection)??null;
    useEffect(()=>{
        if(!open)return;
        const controller=new AbortController();
        setShops(null);setLoadError("");
        void (async()=>{
            try{
                const response=await authenticatedFetch("/vendors/mine",{signal:controller.signal});
                if(response.status===401||response.status===403)throw new Error("web_admin_only");
                if(!response.ok)throw new Error("error_loading");
                const list=await response.json();
                if(controller.signal.aborted)return;
                setShops(list);
                setSelection(previous=>list.some(shop=>shop.id===previous)?previous:list[0]?.id??"");
            }catch(error){
                if(!controller.signal.aborted)setLoadError(error?.message==="web_admin_only"?"web_admin_only":"error_loading");
            }
        })();
        return ()=>controller.abort();
    },[open,loadVersion]);
    useEffect(()=>{
        if(!open)return;
        const before=document.activeElement;
        dialog.current?.focus();
        return ()=>{if(before instanceof HTMLElement&&before.isConnected)before.focus();};
    },[open]);
    function keyboard(event){
        if(event.key==="Escape"&&!working){event.preventDefault();onClose();return;}
        if(event.key!=="Tab")return;
        const items=[...dialog.current.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),summary,[tabindex="0"]')]
            .filter(element=>element.getClientRects().length);
        if(!items.length){event.preventDefault();return;}
        if(event.shiftKey&&(document.activeElement===items[0]||document.activeElement===dialog.current)){
            event.preventDefault();items.at(-1).focus();
        }else if(!event.shiftKey&&document.activeElement===items.at(-1)){
            event.preventDefault();items[0].focus();
        }
    }
    function choose(id){
        if(working)return;
        setSelection(id);setEditing(false);setView("settings");setNotice(null);
    }
    function updateVendor(id,patch){
        setShops(previous=>previous?.map(shop=>shop.id===id?{...shop,...patch}:shop)??null);
    }
    function removeVendor(vendor){
        const remaining=shops.filter(shop=>shop.id!==vendor.id);
        setShops(remaining);setSelection(remaining[0]?.id??"");setView("settings");
        setNotice({key:"shop_removed",values:{name:vendor.name}});
    }
    function startCreate(){
        setDraft(emptyDraft());setEditing(true);setFormError("");setNotice(null);
    }
    async function create(event){
        event.preventDefault();
        const name=draft.name.trim();
        if(!shops||working||name.length<2||!KINDS.includes(draft.vendor_type))return;
        setWorking("create");setFormError("");
        try{
            const response=await authenticatedFetch("/vendors",jsonOptions("POST",{name,vendor_type:draft.vendor_type,description:draft.description.trim()||null}));
            if(!response.ok)throw Error(response.status===403?"web_admin_only":"couldnt_create_vendor");
            const vendor=await response.json();
            setShops(previous=>[...previous,vendor].sort((a,b)=>a.name.localeCompare(b.name)));
            setSelection(vendor.id);setEditing(false);setView("settings");
            setNotice({key:"profile_created"});
        }catch(error){setFormError(error.message==="web_admin_only"?"web_admin_only":"couldnt_create_vendor");}
        finally{setWorking("");}
    }
    if(!open)return null;
    return <div className="modal-backdrop order-backdrop" role="presentation"
        onClick={event=>{if(event.currentTarget===event.target&&!working)onClose();}}>
        <section ref={dialog} tabIndex={-1} onKeyDown={keyboard} role="dialog" aria-modal="true" aria-labelledby="admin-shop-heading"
            className="order-modal vendor-dashboard admin-shop-dashboard">
            <button type="button" className="modal-close" onClick={onClose} disabled={!!working} aria-label={t("web_close")}><NavIcon name="close"/></button>
            <h2 id="admin-shop-heading">{t("vendor_dashboard")}</h2>
            {loadError?<div className="auth-error" role="alert">
                {t(loadError)} {loadError!=="web_admin_only"&&<button type="button" className="primary-action" onClick={()=>reload(v=>v+1)}>{t("retry")}</button>}
            </div>:shops===null?<p role="status">{t("loading")}</p>:<>
                <div className="admin-shop-toolbar">
                    <h3>{t("admin_shops")}</h3>
                    <button type="button" className="primary-action" disabled={!!working} onClick={startCreate}>{t("add_business")}</button>
                </div>
                {notice&&<p role="status" className="dash-saved">{t(notice.key,notice.values)}</p>}
                {shops.length>0&&<ul className="admin-shop-list">
                    {shops.map(shop=><li key={shop.id}>
                        <button type="button" aria-pressed={!editing&&selection===shop.id} disabled={!!working} onClick={()=>choose(shop.id)}>
                            <strong>{shop.name}</strong>
                            <small>{enumLabel(t,shop.vendor_type)} · {enumLabel(t,shop.status)}</small>
                        </button>
                    </li>)}
                </ul>}
                {editing?<form className="admin-shop-create auth-form" onSubmit={create}>
                    <h3>{t("create_vendor_title")}</h3>
                    <label>{t("business_name")}<input required minLength={2} maxLength={180} value={draft.name} disabled={!!working}
                        onChange={event=>setDraft(previous=>({...previous,name:event.target.value}))}/></label>
                    <label>{t("what_kind")}<select value={draft.vendor_type} disabled={!!working}
                        onChange={event=>setDraft(previous=>({...previous,vendor_type:event.target.value}))}>
                        {KINDS.map(kind=><option key={kind} value={kind}>{enumLabel(t,kind)}</option>)}
                    </select></label>
                    <label>{t("short_description")}<textarea maxLength={4000} value={draft.description} disabled={!!working}
                        onChange={event=>setDraft(previous=>({...previous,description:event.target.value}))}/></label>
                    {formError&&<p role="alert" className="auth-error">{t(formError)}</p>}
                    <div className="order-action-row">
                        <button className="primary-action" type="submit" disabled={!!working||draft.name.trim().length<2}>{t(working?"creating":"create_vendor_profile")}</button>
                        <button type="button" className="danger-action" disabled={!!working} onClick={()=>setEditing(false)}>{t("cancel")}</button>
                    </div>
                </form>:selected?<section className="admin-shop-panel" aria-label={selected.name}>
                    <h3>{selected.name}</h3>
                    <div role="group" aria-label={t("admin_shop_settings")} className="order-filters">
                        {PANELS.map(([id,key])=><button key={id} type="button" aria-pressed={view===id} className={view===id?"active":""}
                            disabled={!!working} onClick={()=>setView(id)}>{t(key)}</button>)}
                    </div>
                    {view==="settings"&&<AdminShopSettings key={selected.id} vendor={selected} working={working} setWorking={setWorking}
                        updateVendor={updateVendor} removeVendor={removeVendor}/>}
                    {view==="orders"&&<AdminShopOrders key={selected.id} vendorId={selected.id}/>}
                    {view==="menu"&&<AdminShopMenu key={selected.id} vendorId={selected.id}/>}
                    {view==="schedule"&&<AdminShopSchedule key={selected.id} vendorId={selected.id}/>}
                </section>:<p className="menu-empty">{t("no_vendors_yet")}</p>}
            </>}
        </section>
    </div>;
}
