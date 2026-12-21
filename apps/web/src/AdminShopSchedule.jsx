import {useEffect,useRef,useState} from "react";
import {authenticatedFetch} from "./auth";
import {useLanguage} from "./i18n";
import {MAX_WEEKLY_STOPS,removeWeeklyStop,scheduleDays,scheduleEntry,validWeeklyHours,writableSchedule} from "./adminShopSchedule.mjs";
import "./AdminShopSchedule.css";

const defaultHours={day:0,start:"07:00",end:"11:00",label:""};
const requestPosition=()=>new Promise((resolve,reject)=>{
    if (!navigator.geolocation) {reject(new Error("location"));return;}
    navigator.geolocation.getCurrentPosition(
        ({coords})=>resolve(coords),reject,{enableHighAccuracy:true,timeout:12000,maximumAge:0},
    );
});

async function fetchSchedule(path,signal,entries) {
    const response=await authenticatedFetch(path,entries ? {
        method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({entries}),signal,
    } : {signal,cache:"no-store"});
    if(!response.ok)throw new Error("schedule");
    const rows=await response.json();
    if(!Array.isArray(rows))throw new Error("invalid schedule");
    return rows;
}

function WeeklySchedule({vendorId}) {
    const {t}=useLanguage();
    const path="/vendors/"+encodeURIComponent(vendorId)+"/schedule";
    const [opened,setOpened]=useState(false), [rows,setRows]=useState(null), [input,setInput]=useState(defaultHours);
    const [busy,setBusy]=useState(""), [status,setStatus]=useState(null);
    const [selected,setSelected]=useState(null);
    const active=useRef(null);
    useEffect(()=>()=>{active.current?.abort();},[]);

    async function run(kind, handler) {
        if(active.current)return;
        const request=new AbortController();
        active.current=request;
        setBusy(kind);setStatus(null);
        try {
            await handler(request.signal);
        } catch {
            if(!request.signal.aborted)setStatus({key:kind==="add"?"couldnt_save_schedule":
                kind==="remove"?"couldnt_remove":"error_loading",failed:true});
        } finally {
            if(active.current===request)active.current=null;
            if(!request.signal.aborted)setBusy("");
        }
    }

    function load() {
        void run("load",async signal=>{
            const current=await fetchSchedule(path,signal);
            if(!signal.aborted)setRows(current);
        });
    }

    async function add(event) {
        event.preventDefault();
        if (!rows || rows.length>=MAX_WEEKLY_STOPS || !validWeeklyHours(input.start,input.end)) return;
        await run("add",async signal=>{
            let coords;
            try {coords=await requestPosition();}
            catch {
                if(!signal.aborted)setStatus({key:"location_permission_denied",failed:true});
                return;
            }
            if(signal.aborted)return;
            const entry=scheduleEntry(input,coords);
            if(!entry)throw new Error("invalid stop");
            // Reread after GPS so changes made in another client while waiting aren't lost.
            const current=await fetchSchedule(path,signal);
            if(signal.aborted)return;
            setRows(current);
            if(current.length>=MAX_WEEKLY_STOPS)throw new Error("schedule limit");
            const next=await fetchSchedule(path,signal,[...writableSchedule(current),entry]);
            if(signal.aborted)return;
            setRows(next);setSelected(null);
            setInput(previous=>({...previous,label:""}));
            setStatus({key:"schedule_saved"});
        });
    }

    async function remove(id) {
        await run("remove",async signal=>{
            const current=await fetchSchedule(path,signal);
            if(signal.aborted)return;
            setRows(current);setSelected(null);
            const remaining=removeWeeklyStop(current,id);
            if(remaining===null)throw new Error("stale stop");
            const next=await fetchSchedule(path,signal,remaining);
            if(!signal.aborted){setRows(next);setStatus({key:"schedule_saved"});}
        });
    }

    return <details className="admin-shop-schedule" onToggle={event=>{
        const open=event.currentTarget.open;
        setOpened(open);
        if(open&&rows===null&&!active.current)load();
    }}>
        <summary>{t("weekly_schedule")}</summary>
        {opened&&<>
            <p>{t("schedule_title")}</p>
            <form onSubmit={add} noValidate={false}>
                <fieldset disabled={!!busy || rows===null || rows.length>=MAX_WEEKLY_STOPS}>
                    <legend>{t("add_weekly_time")}</legend>
                    <label>{t("weekly_schedule")}
                        <select value={input.day} onChange={event=>setInput({...input,day:Number(event.target.value)})}>
                            {scheduleDays.map((day,index)=><option key={day} value={index}>{t(day)}</option>)}
                        </select>
                    </label>
                    <div className="admin-schedule-times">
                        <label>{t("from_24h")}<input required type="time" value={input.start}
                            onChange={event=>setInput({...input,start:event.target.value})}/></label>
                        <label>{t("until_24h")}<input required type="time" value={input.end}
                            onChange={event=>setInput({...input,end:event.target.value})}/></label>
                    </div>
                    <label>{t("location_label")}<input value={input.label} maxLength={180}
                        placeholder={t("location_label_placeholder")} onChange={event=>setInput({...input,label:event.target.value})}/></label>
                    <small>{t("schedule_note")}</small>
                    <button className="admin-schedule-save" type="submit" disabled={!validWeeklyHours(input.start,input.end)}>
                        {busy==="add"?t("saving"):t("save_hours",{day:t(scheduleDays[input.day])})}
                    </button>
                </fieldset>
            </form>
            <h3>{t("usual_stops")}</h3>
            {rows===null ? (busy==="load"?<p role="status">{t("loading")}</p>:
                <button type="button" onClick={load} disabled={!!busy}>{t("retry")}</button>) :
                rows.length ? <ul>{rows.map(row=>{
                    const time=String(row.start_time).slice(0,5)+"–"+String(row.end_time).slice(0,5);
                    const day=t(scheduleDays[row.day_of_week]);
                    return <li key={row.id}>
                        <div><strong>{day} · {time}</strong>
                            <small>{row.label || [row.latitude,row.longitude].map(value=>Number(value).toFixed(4)).join(", ")}</small>
                        </div>
                        {selected===row.id?<div className="admin-schedule-actions">
                            <button type="button" disabled={!!busy} onClick={()=>setSelected(null)}>{t("cancel")}</button>
                            <button type="button" className="admin-schedule-danger" disabled={!!busy}
                                onClick={()=>void remove(row.id)}>{busy==="remove"?t("saving"):t("remove")}</button>
                        </div>:<button type="button" disabled={!!busy} aria-label={t("remove_schedule")+" · "+day+" · "+time}
                            onClick={()=>setSelected(row.id)}>{t("remove_schedule")}</button>}
                    </li>;
                })}</ul> : <p>{t("schedule_empty")}</p>}
            {status&&<p role={status.failed?"alert":"status"}>{t(status.key)}</p>}
        </>}
    </details>;
}

export default function AdminShopSchedule({vendorId}) {
    // Reset pending work and form state when the dashboard switches shops.
    return vendorId ? <WeeklySchedule key={vendorId} vendorId={vendorId}/> : null;
}
