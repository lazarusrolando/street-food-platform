
import {useCallback,useEffect,useRef,useState} from "react";
import {useLanguage,enumLabel} from "./i18n";
import {authenticatedFetch} from "./auth";

const FILTERS=[
    ["new","web_order_new",["placed"]],
    ["active","web_in_progress",["accepted","preparing","ready"]],
    ["completed","completed",["completed"]],
    ["rejected","rejected",["rejected","cancelled"]],
];
const NEXT={
    placed:["accept_order","accepted"],accepted:["start_preparing","preparing"],
    preparing:["mark_ready","ready"],ready:["complete_order","completed"],
};
export default function AdminShopOrders({vendorId}) {
    const {t,locale}=useLanguage();
    const [rows,setRows]=useState(null);
    const [error,setError]=useState("");
    const [actionError,setActionError]=useState("");
    const [working,setWorking]=useState("");
    const [filter,setFilter]=useState("new");
    const current=useRef(null), active=useRef(false), pending=useRef(false);
    const load=useCallback(async()=>{
        if(pending.current)return;
        current.current?.abort();
        const controller=new AbortController();current.current=controller;
        try{
            const response=await authenticatedFetch("/orders/vendors/"+vendorId+"?limit=50",{signal:controller.signal});
            if(!response.ok)throw Error(response.status===403?"web_admin_only":"error_loading");
            const next=await response.json();
            if(!controller.signal.aborted){setRows(next);setError("");}
        }catch(reason){
            if(!controller.signal.aborted){
                setRows(previous=>previous??[]);
                setError(reason.message==="web_admin_only"?"web_admin_only":"error_loading");
            }
        }
    },[vendorId]);
    useEffect(()=>{
        active.current=true;void load();
        const timer=window.setInterval(()=>void load(),20000);
        return ()=>{active.current=false;current.current?.abort();window.clearInterval(timer);};
    },[load]);
    const money=value=>Number(value).toLocaleString(locale,{style:"currency",currency:"INR"});
    async function advance(order,status){
        if(pending.current)return;
        pending.current=true;current.current?.abort();
        setWorking(order.id);setActionError("");
        try{
            const response=await authenticatedFetch("/orders/"+order.id+"/status",{
                method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status}),
            });
            if(!response.ok)throw Error(response.status===403?"web_admin_only":"couldnt_update_status");
            const updated=await response.json();
            if(active.current)setRows(previous=>previous?.map(row=>row.id===order.id?updated:row)??previous);
        }catch(reason){if(active.current)setActionError(reason.message==="web_admin_only"?"web_admin_only":"couldnt_update_status");}
        finally{
            pending.current=false;
            if(active.current){setWorking("");void load();}
        }
    }
    const filtered=(rows??[]).filter(order=>FILTERS.find(([id])=>id===filter)?.[2].includes(order.status));
    return <div>
        <div className="order-filters" role="group" aria-label={t("status")}>{FILTERS.map(([id,label,statuses])=><button key={id}
            type="button" aria-pressed={filter===id} className={filter===id?"active":""}
            onClick={()=>setFilter(id)}>{t(label)} <b>{(rows??[]).filter(row=>statuses.includes(row.status)).length}</b></button>)}</div>
        {error&&<div className="auth-error" role="alert">
            {t(error)} {error!=="web_admin_only"&&<button type="button" className="primary-action" disabled={!!working} onClick={()=>void load()}>{t("retry")}</button>}
        </div>}
        {actionError&&<p className="auth-error" role="alert">{t(actionError)}</p>}
        {rows===null&&<p role="status">{t("web_loading_orders")}</p>}
        {rows!==null&&!error&&!filtered.length&&<p className="menu-empty">{t(filter==="new"?"no_orders_yet":"no_data")}</p>}
        {!error&&filtered.map(order=>{
            const action=NEXT[order.status];
            return <article key={order.id} className="vendor-order-card">
                <div className="vendor-order-head"><b>{order.customer_name} · {money(order.total)}</b>
                    <small>{t("order_id",{id:order.id.slice(0,8)})} · {new Date(order.created_at).toLocaleString(locale)}</small></div>
                <p className="vendor-order-meta">{enumLabel(t,order.status)} · {t(order.fulfillment_type==="delivery"?"cash_on_delivery":"pickup_pay")}</p>
                <div className="vendor-order-lines">{order.items.map((line,index)=><div key={index}>
                    <span>{line.quantity} × {line.item_name}</span><b>{money(line.line_total)}</b>
                </div>)}</div>
                {order.delivery_address&&<p className="vendor-order-meta">{t("deliver_to",{address:order.delivery_address})}</p>}
                {order.customer_note&&<p className="vendor-order-meta">{t("customer_note",{note:order.customer_note})}</p>}
                {action&&<div className="order-action-row">
                    <button type="button" className="primary-action" disabled={!!working} onClick={()=>void advance(order,action[1])}>
                        {t(working===order.id?"updating":order.status==="preparing"&&order.fulfillment_type==="delivery"?"ready_for_delivery":action[0])}
                    </button>
                    {order.status==="placed"&&<button type="button" className="danger-action" disabled={!!working}
                        onClick={()=>void advance(order,"rejected")}>{t("reject_order")}</button>}
                </div>}
            </article>;
        })}
    </div>;
}
