import { useEffect, useId, useRef, useState } from "react";
import { authenticatedFetch, getSession } from "./auth";
import { useLanguage } from "./i18n";
import { makeMenuPayload, menuPaths } from "./adminShopMenuModel.mjs";
import "./AdminShopMenu.css";
import {AdminFreshBatches} from "./FreshBatches";

const empty = {name:"", price:"", prep:"10", portion:"", special:false, available:true};
const roleMessage = result => result.status === 401 ? "sign_in" : result.status === 403 ? "web_admin_only" : null;
const isAdmin = () => getSession()?.user?.platform_role === "admin";

function MenuFields({ draft, setDraft, disabled }) {
    const { t } = useLanguage();
    const field = name => ({
        value:draft[name],
        name, onChange:event => {const next=event.target.value;setDraft(value => ({...value,[name]:next}));},
    });
    const check = name => ({
        checked:draft[name],
        name, onChange:event => {const next=event.target.checked;setDraft(value => ({...value,[name]:next}));},
    });
    return <fieldset className="admin-shop-menu-fields" disabled={disabled}>
        <label>{t("food_name")}<input {...field("name")} maxLength={160} required placeholder={t("food_name_placeholder")}/></label>
        <label>{t("price")}<input {...field("price")} inputMode="decimal" maxLength={18} required placeholder={t("price_placeholder")}/></label>
        <label>{t("prep_time_minutes")}<input {...field("prep")} inputMode="numeric" maxLength={3} required placeholder={t("prep_time_placeholder")}/></label>
        <label>{t("serving_size_label")}<input {...field("portion")} maxLength={80} placeholder={t("serving_size_placeholder")}/></label>
        <label className="admin-shop-menu-checkbox"><input type="checkbox" {...check("special")}/> {t("house_special")}</label>
        <label className="admin-shop-menu-checkbox"><input type="checkbox" {...check("available")}/> {t("available").split(/[·—]/u)[0].trim()}</label>
    </fieldset>;
}

function ShopMenuContent({ vendorId }) {
    const { t, locale } = useLanguage();
    const heading = useId();
    const [items,setItems] = useState(null);
    const [loadError,setLoadError] = useState("");
    const [failure,setFailure] = useState("");
    const [revision,setRevision] = useState(0);
    const [draft,setDraft] = useState(empty);
    const [editing,setEditing] = useState(null);
    const [editDraft,setEditDraft] = useState(empty);
    const [confirming,setConfirming] = useState(null);
    const [busy,setBusy] = useState(null);
    const operation = useRef(null);
    const { menu } = menuPaths(vendorId);
    const sorted = items?.slice().sort((a,b) => (a.category_name ? 0 : 1) - (b.category_name ? 0 : 1)
        || (a.category_name ?? "").localeCompare(b.category_name ?? "",locale) || a.name.localeCompare(b.name,locale));

    useEffect(() => {
        const controller = new AbortController();
        setLoadError("");
        authenticatedFetch(menu, {cache:"no-store",signal:controller.signal})
            .then(async response => {
                if (!response.ok) throw new Error(roleMessage(response) || "error_loading");
                const value = await response.json();
                if (!Array.isArray(value)) throw new Error("error_loading");
                if (!controller.signal.aborted) setItems(value);
            }).catch(error => {
                if (!controller.signal.aborted) setLoadError(["sign_in","web_admin_only"].includes(error.message) ? error.message : "error_loading");
            });
        return () => controller.abort();
    },[menu,revision]);

    function beginEdit(item) {
        setFailure("");
        setConfirming(null);
        setEditing(item.id);
        setEditDraft({ name:item.name, price:String(item.price), prep:String(item.prep_time_minutes), portion:item.serving_size ?? "",
            special:item.is_house_special, available:item.is_available });
    }

    async function mutate(kind, itemId, data) {
        if (operation.current) return;
        if (!isAdmin()) { setFailure("web_admin_only"); return; }
        operation.current = kind;
        setBusy(kind);
        setFailure("");
        const {item:path} = menuPaths(vendorId,itemId);
        const failureKey = kind === "create" ? "couldnt_add_item" : kind === "remove" ? "couldnt_remove" : "couldnt_update";
        try {
            const method = kind === "create" ? "POST" : kind === "remove" ? "DELETE" : "PATCH";
            const response = await authenticatedFetch(path, data ? {
                method, headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)
            } : {method});
            if (!response.ok) {
                setFailure(roleMessage(response) || failureKey);
                return;
            }
            if (kind === "remove") {
                setItems(current => current.filter(item => item.id !== itemId));
                setConfirming(null);
                if (editing === itemId) setEditing(null);
            } else {
                const row = await response.json();
                setItems(current => kind === "create" ? [...current,row] : current.map(item => item.id === itemId ? row : item));
                if (kind === "create") setDraft(empty);
                if (kind === "edit") setEditing(null);
            }
        } catch {
            setFailure(failureKey);
        } finally {
            operation.current = null;
            setBusy(null);
        }
    }

    function submit(event, values, itemId = null) {
        event.preventDefault();
        const {data,error} = makeMenuPayload(values);
        if (error) { setFailure(error); return; }
        void mutate(itemId ? "edit" : "create",itemId,data);
    }

    return <section className="admin-shop-menu" aria-labelledby={heading} aria-busy={busy != null || (!items && !loadError)}>
        <h3 id={heading}>{t("manage_menu")}</h3>
        {loadError ? <div role="alert"><p>{t(loadError)}</p><button className="share-button" type="button" onClick={() => setRevision(value => value+1)}>{t("retry")}</button></div>
        : !items ? <p role="status">{t("loading")}</p>
        : <>
            <form className="admin-shop-menu-add" onSubmit={event => submit(event,draft)}>
                <h4>{t("add_item")}</h4>
                <MenuFields draft={draft} setDraft={setDraft} disabled={busy != null}/>
                <button type="submit" className="primary-action" disabled={busy != null || !draft.name.trim() || !draft.price.trim()}>{t(busy === "create" ? "adding" : "add_to_menu")}</button>
            </form>
            <AdminFreshBatches vendorId={vendorId} items={items}/>
            <h4>{t("current_menu")}</h4>
            {!items.length && <p>{t("menu_empty")}</p>}
            {!!items.length && <ul className="admin-shop-menu-list">
                {sorted.map(item => <li key={item.id} className="admin-shop-menu-item">
                    <div className="admin-shop-menu-item-meta">
                        <b>{item.name}</b>
                        <b>{Number(item.price).toLocaleString(locale,{style:"currency",currency:"INR"})}</b>
                    </div>
                    <p>{t("ready_in",{minutes:item.prep_time_minutes})}{item.serving_size ? " · "+t("serving_size",{size:item.serving_size}) : ""}</p>
                    {item.is_house_special && <p>{t("house_special")}</p>}
                    <div className="admin-shop-menu-actions">
                        <button type="button" className="share-button" onClick={() => {setConfirming(null);void mutate("toggle",item.id,{is_available:!item.is_available});}} disabled={busy != null || editing === item.id}
                            aria-pressed={item.is_available}>{t(item.is_available ? "available" : "sold_out_tap")}</button>
                        <button type="button" className="share-button" disabled={busy != null} onClick={() => editing === item.id ? setEditing(null) : beginEdit(item)} aria-expanded={editing === item.id}>{t(editing === item.id ? "cancel" : "edit_food_details")}</button>
                        <button type="button" className="danger-action" disabled={busy != null} onClick={() => {setFailure("");setEditing(null);setConfirming(item.id);}} aria-expanded={confirming === item.id}>{t("remove_item")}</button>
                    </div>
                    {editing === item.id && <form className="admin-shop-menu-edit" onSubmit={event => submit(event,editDraft,item.id)}>
                        <MenuFields draft={editDraft} setDraft={setEditDraft} disabled={busy != null}/>
                        <button type="submit" className="primary-action" disabled={busy != null}>{t(busy === "edit" ? "saving" : "save_food_details")}</button>
                    </form>}
                    {confirming === item.id && <div className="admin-shop-menu-confirm">
                        <p>{t("remove_item_confirm")} <b>{item.name}</b></p>
                        <div className="admin-shop-menu-actions">
                            <button type="button" className="share-button" disabled={busy != null} onClick={() => setConfirming(null)}>{t("cancel")}</button>
                            <button type="button" className="danger-action" disabled={busy != null} onClick={() => void mutate("remove",item.id)}>{t("remove_item")}</button>
                        </div>
                    </div>}
                </li>)}
            </ul>}
            {failure && <p className="auth-error" role="alert">{t(failure)}</p>}
        </>}
    </section>;
}

export default function AdminShopMenu({ vendorId }) {
    // The API independently restricts every mutation to a platform admin.
    return vendorId && isAdmin() ? <ShopMenuContent key={vendorId} vendorId={vendorId}/> : null;
}
