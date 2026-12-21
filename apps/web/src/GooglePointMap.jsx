import {googleRoadStyles,watchGoogleRoadTheme} from "./googleMapTheme.mjs";
import {useEffect,useRef,useState} from "react";
import {browserKey,loadGoogleMaps} from "./ShopMapPicker";
import {googleLatLng} from "./googleMapsView.mjs";

export const interactiveMapsConfigured=Boolean(browserKey);
export default function GooglePointMap({center,points,satellite=false,trail=null,title,onSelect,fallback}) {
    const host=useRef(null), model=useRef(null);
    const initial=useRef(center), selection=useRef(onSelect);
    selection.current=onSelect;
    const [ready,setReady]=useState(false);
    useEffect(()=>{
        if(!interactiveMapsConfigured||!host.current)return;
        let active=true, failed=false, timeout,idle, stopTheme;
        const old=window.gm_authFailure;
        function failure(){
            failed=true;
            if(active)setReady(false);
        }
        function handleAuthFailure(){failure();old?.();}
        window.gm_authFailure=handleAuthFailure;
        timeout=setTimeout(failure,12000);
        (async()=>{
            try {
                const google=await loadGoogleMaps();
                const [{Map:GM,Polyline},{Marker},{LatLngBounds}]=await Promise.all([
                    google.importLibrary("maps"),google.importLibrary("marker"),google.importLibrary("core")
                ]);
                if(!active||failed||!host.current)return;
                if(!GM||!Marker||!LatLngBounds)throw new Error("map capability unavailable");
                const element=host.current;
                const map=new GM(element,{center:googleLatLng(initial.current),zoom:15,mapTypeControl:false,
                    streetViewControl:false,fullscreenControl:true,gestureHandling:"cooperative",clickableIcons:false,
                    styles:googleRoadStyles(globalThis.document?.documentElement.dataset.theme)});
                stopTheme=watchGoogleRoadTheme(map);
                model.current={map,Marker,Polyline,LatLngBounds,google,markers:[],line:null,fitted:false};
                idle=map.addListener("idle",()=>{
                    if(!active||failed)return;
                    clearTimeout(timeout);setReady(true);idle?.remove();
                });
            } catch {failure();}
        })();
        return ()=>{
            active=false;clearTimeout(timeout);idle?.remove();stopTheme?.();
            if(window.gm_authFailure===handleAuthFailure)window.gm_authFailure=old;
            model.current=null;
        };
    },[]);
    useEffect(()=>{
        if(!ready||!model.current)return;
        const {map}=model.current;
        const target=googleLatLng(center);
        if(target)map.panTo(target);
    },[ready,center?.latitude,center?.longitude]);
    useEffect(()=>{
        if(!ready||!model.current)return;
        const {map}=model.current;
        map.setMapTypeId(satellite?"satellite":"roadmap");
        // Tilt is used where supported by the current imagery.
        map.setTilt?.(satellite?45:0);
    },[ready,satellite]);
    useEffect(()=>{
        const current=model.current;
        if(!ready||!current)return;
        const {map,Marker,Polyline,LatLngBounds,google}=current;
        const visible=points.filter(item=>googleLatLng(item.point));
        let line;
        if(trail?.length>1&&Polyline)line=new Polyline({map,path:trail.map(googleLatLng).filter(Boolean),
            strokeOpacity:0,icons:[{icon:{path:"M 0,-1 0,1",strokeColor:"#c16b38",strokeOpacity:1,scale:3},offset:"0",repeat:"14px"}]});
        const markers=visible.map(item=>{
            const marker=new Marker({map,position:googleLatLng(item.point),title:item.label,
                ...(item.color&&google.SymbolPath?{icon:{path:google.SymbolPath.CIRCLE,scale:7,fillColor:item.color,fillOpacity:1,strokeColor:"white",strokeWeight:2}}:{})});
            const listener=item.selectable?marker.addListener("click",()=>selection.current?.(item.key)):null;
            return {marker,listener};
        });
        if(!current.fitted&&visible.length>1&&trail){
            const bounds=new LatLngBounds();visible.forEach(item=>bounds.extend(googleLatLng(item.point)));
            map.fitBounds(bounds,36);current.fitted=true;
        }
        return ()=>{line?.setMap(null);markers.forEach(({marker,listener})=>{listener?.remove();marker.setMap(null);});};
    },[ready,points,trail]);
    if(!interactiveMapsConfigured)return fallback;
    return <div className="google-map-switch">
        <div className="google-map-frame google-map-js" data-ready={ready} ref={host} role="region" aria-label={title} aria-hidden={!ready}/>
        {!ready&&fallback}
    </div>;
}
