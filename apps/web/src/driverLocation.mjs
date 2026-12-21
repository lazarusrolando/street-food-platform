export const deliveryPath = id => "/orders/"+encodeURIComponent(id)+"/tracking";
export function sanePosition(fix,now){
    const {latitude,longitude}=fix?.coords??{};
    return Number.isFinite(latitude)&&Math.abs(latitude)<=90&&Number.isFinite(longitude)&&Math.abs(longitude)<=180&&
        Number.isFinite(fix?.timestamp)&&fix.timestamp>=now-30000&&fix.timestamp<=now+5000 ? {latitude,longitude} : null;
}
export function tripDirections(destination,parkedOrigin){
    const valid=point=>Number.isFinite(point?.latitude)&&Math.abs(point.latitude)<=90&&
        Number.isFinite(point?.longitude)&&Math.abs(point.longitude)<=180;
    if(!valid(destination))return null;
    const args=new URLSearchParams({api:"1",travelmode:"driving",destination:destination.latitude+","+destination.longitude});
    if(valid(parkedOrigin))args.set("origin",parkedOrigin.latitude+","+parkedOrigin.longitude);
    return "https://www.google.com/maps/dir/?"+args.toString();
}

// One session at a time. Clearing the watcher is synchronous, even when the
// appointment or a GPS update is still awaiting a server response.
export function createDriverLocation({geo,visible,now=Date.now,claim,publish,release,onState,onNotice,schedule=setTimeout,cancel=clearTimeout}){
    let trip=null, disposed=false;
    async function releaseQuiet(state,session){
        try{return await release(state.orderId,session);}
        catch{return false;}
    }
    function disconnect(state){
        if(state.watch!==null)geo.clearWatch(state.watch);
        cancel(state.firstFixTimer);cancel(state.heartbeat);
        state.abort.abort();
        trip=null;
    }
    async function stop(reason="live_location_stopped"){
        if(!trip)return;
        const state=trip;
        disconnect(state);
        if(!disposed){onState(null);onNotice(reason);}
        if(state.session)await releaseQuiet(state,state.session);
    }
    function start(orderId){
        if(trip||disposed||!visible())return false;
        if(!geo){onNotice("location_permission_denied");return false;}
        const state={orderId,watch:null,starting:false,session:null,lastSent:-Infinity,inFlight:false,abort:new AbortController(),firstFixTimer:null,heartbeat:null};
        trip=state;
        onNotice("");
        onState({orderId,pending:true});
        state.firstFixTimer=schedule(()=>{if(trip===state)void stop("shop_gps_unavailable");},23000);
        const live=()=>trip===state&&!disposed&&visible();
        function queueHeartbeat(){
            if(!live()||state.heartbeat!==null||typeof geo.getCurrentPosition!=="function")return;
            state.heartbeat=schedule(()=>{
                state.heartbeat=null;
                if(!live())return;
                try {
                    geo.getCurrentPosition(fix=>{void update(fix);queueHeartbeat();},error=>{
                        if(error?.code===1){if(trip===state)void stop("location_permission_denied");}
                        else queueHeartbeat();
                    },{enableHighAccuracy:true,maximumAge:0,timeout:12000});
                }catch{queueHeartbeat();}
            },25000);
        }
        async function update(fix){
            if(!live()){if(trip===state)void stop();return;}
            const point=sanePosition(fix,now());
            if(!point)return;
            if(!state.session){
                if(state.starting)return;
                state.starting=true;
                let session;
                try{session=await claim(orderId);}
                catch(error){
                    if(trip===state)void stop("couldnt_share_location");
                    return;
                }
                if(!live()){
                    if(trip===state)void stop("live_location_stopped");
                    await releaseQuiet(state,session);
                    return;
                }
                state.session=session;
                onState({orderId,session,pending:false,hasFix:false});
                if(!sanePosition(fix,now()))return;
            }
            const time=now();
            if(!live()||state.inFlight||time-state.lastSent<4000)return;
            state.inFlight=true;
            state.lastSent=time;
            try{
                await publish(orderId,state.session,point,state.abort.signal);
                if(live()){
                    cancel(state.firstFixTimer);state.firstFixTimer=null;
                    onState({orderId,session:state.session,pending:false,hasFix:true});onNotice("");
                    queueHeartbeat();
                }
            }catch(reason){
                if(live()){
                    if([401,403,404,409,422].includes(reason?.status))void stop("couldnt_share_location");
                    else onNotice("couldnt_share_location");
                }
            }finally{state.inFlight=false;}
        }
        try{
            const id=geo.watchPosition(update,error=>{
                if(trip===state)void stop(error?.code===1?"location_permission_denied":"shop_gps_unavailable");
            },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
            if(trip===state)state.watch=id;else geo.clearWatch(id);
        }catch{if(trip===state)void stop("location_permission_denied");}
        return true;
    }
    return {start,stop,
        current:()=>trip?{orderId:trip.orderId}:null,
        dispose(){disposed=true;return stop();}
    };
}