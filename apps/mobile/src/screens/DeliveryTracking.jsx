import { useLanguage } from "../i18n";
import { amount, orderState, timeText } from "../i18n/format";
import {useEffect,useMemo,useRef,useState} from "react";
import {Alert,AppState,Linking,Text,View} from "react-native";
import {useIsFocused} from "@react-navigation/native";
import {canShareDriverPosition,createDriverForegroundGate} from "./driverForeground.mjs";
import * as Location from "expo-location";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {api,errorMessage} from "../api/client";
import {Button,Notice} from "../components/UI";
import MapView, { Marker, Polyline } from "react-native-maps";
import { GoogleMapStatus, isMapPoint, useGoogleMap } from "../components/GoogleMapTheme";
import {colors,radius} from "../theme";
import {useAuth} from "../store/auth";
import { RiderMarker } from "./RiderMarker";
import { decodeRoute } from "./deliveryRoute";
import { deliveryMapLines } from "./deliveryPins.mjs";

export const finishedDelivery=status=>["completed","cancelled","rejected"].includes(status);
const marker = (point, id, name, color) => isMapPoint(point) ? { ...point, id, name, color } : null;
const coords = ({ latitude, longitude }) => ({ latitude, longitude });
function googleDirections(origin, destination) {
  const pair = p => encodeURIComponent(p.latitude + "," + p.longitude);
  return "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" + pair(origin) +
    "&destination=" + pair(destination);
}

function DeliveryMap({ trip, route }) {
    const t = useLanguage(state => state.t);
  const google = useRef(null);
  const framed = useRef(null);
  const map = useGoogleMap();
  const points = [
    marker(trip.shop, "shop", t("shop"), colors.primary),
    marker(trip.dropoff, "drop", t("dropoff"), colors.saffron),
    marker(trip.driver, "driver", t("delivery_rider"), colors.green),
  ].filter(Boolean);
  const polyline = useMemo(() => decodeRoute(route?.encoded_polyline), [route?.encoded_polyline]);
  const guides=deliveryMapLines(trip,polyline);
  const fit = () => {
    const coordinates = [...points.map(coords), ...polyline];
    if (!coordinates.length) return;
    const first = coordinates[0];
    if (coordinates.every(p => p.latitude === first.latitude && p.longitude === first.longitude)) {
      google.current?.animateCamera({ center: first, zoom: 15 }, { duration: 350 });
    } else {
      google.current?.fitToCoordinates(coordinates, {
        edgePadding: { top: 45, right: 36, bottom: 48, left: 36 }, animated: true,
      });
    }
  };
  // Frame once when endpoints, the first rider fix or the first road route arrives.
  // Subsequent GPS updates move the rider, not the customer's camera.
  const endpoints = JSON.stringify([trip.shop, trip.dropoff].filter(isMapPoint).map(coords));
  const fitKey = JSON.stringify([map.attempt, endpoints, isMapPoint(trip.driver), polyline.length > 1]);
  useEffect(() => {
    if (map.status !== "loaded" || !points.length || framed.current === fitKey) return;
    framed.current = fitKey;
    fit();
  }, [map.status, fitKey]);

  if (!points.length) return <Text style={{ color: colors.muted }}>{t("location_unavailable")}</Text>;
  const center = coords(points[0]);
  return <View style={{ gap: 9 }}>
    <View style={{ height: 320, borderRadius: radius.lg, overflow: "hidden", borderColor: colors.line,
      borderWidth: 1, backgroundColor: colors.canvasDeep }}>
      <MapView key={map.attempt} ref={google} {...map.mapProps} style={{ flex: 1 }}
        initialRegion={{ ...center, latitudeDelta: 0.035, longitudeDelta: 0.035 }}
        maxZoomLevel={17} zoomControlEnabled={false}>
        {polyline.length > 1 && <Polyline coordinates={polyline} strokeColor={colors.primary}
          strokeWidth={5} lineCap="round" lineJoin="round" />}
        {guides.map((line,index)=><Polyline key={index} coordinates={line}
          strokeColor={colors.muted} strokeWidth={3} lineDashPattern={[6,6]}/>)}
        {points.map(point => point.id === "driver" ?
          <RiderMarker key={point.id} point={point} color={point.color} /> :
          <Marker key={point.id} coordinate={coords(point)} title={point.name} pinColor={point.color} />)}
      </MapView>
      <GoogleMapStatus map={map} />
    </View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
      {points.map(({ id, name, color }) => <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 6,
        backgroundColor: colors.cardAlt, borderColor: colors.line, borderWidth: 1, borderRadius: radius.pill,
        paddingHorizontal: 10, paddingVertical: 5 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
        <Text style={{ color: colors.inkSoft, fontWeight: "700", fontSize: 12 }}>{name}</Text>
      </View>)}
    </View>
    {map.status === "loaded" && <Button title={t("recenter_map")} secondary onPress={fit} />}
  </View>;
}

export function CustomerDeliveryTracker({orderId}) {
    const t = useLanguage(state => state.t);
  const language = useLanguage(state => state.language);
  const userId = useAuth(state => state.user?.id);
  const query=useQuery({
    queryKey:["delivery-tracking",userId,orderId],
    queryFn:async ({signal})=>(await api.get("/orders/"+orderId+"/tracking",{signal})).data,
    enabled: Boolean(userId),
    refetchInterval:q=>finishedDelivery(q.state.data?.status) ? false:5000,
    staleTime:0,gcTime:0,retry:false,
  });
  const trip = query.data;
  const live = isMapPoint(trip?.driver) && !query.isError;
  const road = useQuery({
    queryKey: ["delivery-road-route", userId, orderId, live ? "rider" : "shop"],
    queryFn: async ({signal}) => (await api.get("/orders/"+orderId+"/tracking/route", {signal})).data,
    enabled: Boolean(userId && trip?.route_enabled && !query.isError && !finishedDelivery(trip?.status) &&
      (live || isMapPoint(trip?.shop)) && isMapPoint(trip?.dropoff)),
    refetchInterval: 60000, staleTime: 55000, gcTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  if (query.isError && !trip) return <Notice text={t("tracking_disconnected")} onRetry={()=>void query.refetch()}/>;
  if (!trip) return <Text style={{ color: colors.muted }}>{t("loading")}</Text>;
  if (finishedDelivery(trip.status)) return <Text style={{ color: colors.ink }}>{orderState(t,trip.status)} · {t("delivery_finished")}</Text>;

  const route = !query.isError && road.data?.from_rider === live &&
    Date.now() - road.dataUpdatedAt <= 120000 ? road.data : null;
  const lastFix = new Date(trip.updated_at ?? "");
  const showFix = live && Number.isFinite(lastFix.getTime());
  const origin = live ? trip.driver : trip.shop;
  const canOpenDirections = isMapPoint(origin) && isMapPoint(trip.dropoff);
  const routeSummary = route && Number.isFinite(route.duration_seconds) && Number.isFinite(route.distance_meters)
    ? t("route_summary",{minutes:amount(language,Math.max(1,Math.ceil(route.duration_seconds/60))),distance:amount(language,Math.round(route.distance_meters/100)/10)}) : null;

  return <View style={{ gap: 12, borderRadius: radius.lg, padding: 12, backgroundColor: colors.cardAlt,
    borderColor: colors.line, borderWidth: 1 }}>
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.ink, fontSize: 17, fontWeight: "900" }}>
        {query.isError ? t("checking") : live ? t("rider_on_way") :
          trip.status === "ready" ? t("driver_wait") : t("preparing")}
      </Text>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.inkSoft, fontSize: 12 }}>
        {showFix ? t("live_location") + " · " + timeText(language,lastFix) : query.isError ?
          t("driver_reconnect") :
          t("driver_wait")}
      </Text>
      {routeSummary && <Text style={{ color: colors.primaryDark, fontSize: 13, fontWeight: "800" }}>
        {t(live ? "eta_rider" : "eta_shop",{route:routeSummary})}
      </Text>}
    </View>
    <DeliveryMap trip={live ? trip : { ...trip, driver: null }} route={route} />
    {canOpenDirections && <Button icon="➜" title={t("open_directions")} secondary onPress={() => {
      void Linking.openURL(googleDirections(origin, trip.dropoff))
        .catch(() => Alert.alert(t("couldnt_open_google"), t("error_loading")));
    }} />}
    {!routeSummary && canOpenDirections &&
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        {road.isFetching ? t("loading") : t("route_unavailable")}
      </Text>}
  </View>;
}
export function DriverDeliveries({vendorId}) {
    const t = useLanguage(state => state.t);
  const cache=useQueryClient();
  const driverId=useAuth(state=>state.user?.id);
  const focused=useIsFocused();
  const foreground=useRef(null);
  foreground.current ??= createDriverForegroundGate();
  const [active,setActive]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const current=useRef(null);
  const subscription=useRef(null);
  const permissionPrompt=useRef(null);
  const lastSent=useRef(0);
  const inFlight=useRef(false);
  const alive=useRef(true);
  const deliveries=useQuery({queryKey:["driver-deliveries",vendorId,driverId],enabled:!!driverId&&focused,
    queryFn:async ({signal})=>(await api.get("/orders/vendors/"+vendorId+"/deliveries",{signal})).data,refetchInterval:15000,retry:false});
  const root=id=>"/orders/"+id+"/tracking";
  function disconnect(){
    subscription.current?.remove(); subscription.current=null;
    const session=current.current; current.current=null;
    return session;
  }
  function clearServer(session){
    return session ? api.delete(root(session.id),{params:{sharing_id:session.sharing_id}}) : Promise.resolve();
  }
  const automaticStop=()=>{
    foreground.current.stop();
    const session=disconnect();
    if(alive.current&&session){
      setActive(null);
      setNotice(useLanguage.getState().t("live_location_stopped"));
    }
    void clearServer(session).catch(()=>{});
  };
  useEffect(()=>{
    alive.current=true;
    const listener=AppState.addEventListener("change",state=>{
      // Android can temporarily pause the activity for its own permission dialog.
      // Do not cancel only that pending prompt; sharing itself still requires active state.
      if(state==="background" && !permissionPrompt.current)automaticStop();
    });
    return ()=>{
      alive.current=false;
      listener.remove();
      automaticStop();
    };
  },[]);
  useEffect(()=>{if(!focused)automaticStop();},[focused]);
  async function start(id) {
    if(!focused||!driverId||current.current)return;
    if(AppState.currentState!=="active"){setNotice(t("driver_help"));return;}
    const attempt=foreground.current.begin();
    if(!attempt)return;
    setBusy(true);setNotice(t("loading"));
    const stillCurrent=()=>alive.current&&foreground.current.isCurrent(attempt)&&useAuth.getState().user?.id===driverId;
    const allowed=()=>stillCurrent()&&AppState.currentState==="active";
    let timer,resumeListener;
    const bounded=(task,ms)=>Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms);})])
        .finally(()=>{clearTimeout(timer);timer=null;});
    try {
      permissionPrompt.current=attempt;
      const permission=await Location.requestForegroundPermissionsAsync()
        .finally(()=>{if(permissionPrompt.current===attempt)permissionPrompt.current=null;});
      if(!stillCurrent())return;
      if(!permission.granted){setNotice(t("location_permission_denied"));return;}
      if(AppState.currentState!=="active"){
        await bounded(new Promise(resolve=>{
          resumeListener=AppState.addEventListener("change",state=>{if(state==="active")resolve(true);});
          if(AppState.currentState==="active")resolve(true);
        }),3500);
        resumeListener?.remove();
      }
      if(!allowed())return;
      if(!await Location.hasServicesEnabledAsync()){
        if(allowed())setNotice(t("shop_gps_unavailable"));
        return;
      }
      if(!allowed())return;
      const fresh=await bounded(Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High}),20000);
      if(!allowed())return;
      const initialPoint=fresh?.coords;
      if(!isMapPoint(initialPoint)||!canShareDriverPosition({
        appState:AppState.currentState,timestamp:fresh?.timestamp,now:Date.now(),lastSent:0
      })){setNotice(t("shop_gps_unavailable"));return;}
      const {data}=await api.post(root(id)+"/start",null,{timeout:10000});
      const session={...data,id};
      if(!allowed()){void clearServer(session).catch(()=>{});return;}
      current.current=session;lastSent.current=0;
      const send=async location=>{
        if(current.current!==session || inFlight.current || !isMapPoint(location?.coords) || !canShareDriverPosition({
          appState:AppState.currentState,timestamp:location.timestamp,now:Date.now(),lastSent:lastSent.current
        }))return false;
        inFlight.current=true;lastSent.current=Date.now();
        const {latitude,longitude}=location.coords;
        const driver={latitude,longitude};
        try {
          await api.put(root(id)+"/position",{sharing_id:session.sharing_id,latitude,longitude},{timeout:10000});
          if(current.current!==session||!alive.current)return false;
          setActive({...session,driver});setNotice("");
          return true;
        } catch(e) {
          if(current.current===session && alive.current)setNotice(t("couldnt_share_location") + ": "+errorMessage(e));
          if(current.current===session && [401,403,404,409,422].includes(e.response?.status)){
            void clearServer(disconnect()).catch(()=>{});if(alive.current)setActive(null);
          }
          return false;
        } finally {inFlight.current=false;}
      };
      const published=await send(fresh);
      if(!published){
        if(current.current===session)void clearServer(disconnect()).catch(()=>{});
        if(stillCurrent()&&allowed())setNotice(previous=>previous===t("loading")?t("shop_gps_unavailable"):previous);
        return;
      }
      if(!allowed()||current.current!==session)return;
      let expired=false;
      const watcher=Location.watchPositionAsync({accuracy:Location.Accuracy.High,timeInterval:5000,distanceInterval:0},
        position=>void send(position),()=>{if(current.current===session&&alive.current)setNotice(t("shop_gps_unavailable"));})
        .then(watch=>{if(expired||current.current!==session){watch.remove();return null;}return watch;});
      const watch=await bounded(watcher,10000);
      if(!watch){
        expired=true;
        if(current.current===session)void clearServer(disconnect()).catch(()=>{});
        if(stillCurrent()){setActive(null);setNotice(t("shop_gps_unavailable"));}
        return;
      }
      if(current.current===session)subscription.current=watch;else watch.remove();
    } catch(e) {
      void clearServer(disconnect()).catch(()=>{});
      if(stillCurrent()){setActive(null);setNotice(errorMessage(e));}
    } finally {
      resumeListener?.remove();clearTimeout(timer);
      if(foreground.current.end(attempt)&&alive.current){
        setBusy(false);
        setNotice(previous=>previous===t("loading")?"":previous);
      }
    }
  }
  async function pause(){
    foreground.current.stop();
    const session=disconnect();setActive(null);
    try {await clearServer(session);setNotice(t("live_location_stopped"));}
    catch {setNotice(t("live_location_stopped"));}
  }
  async function complete(id) {
    setBusy(true);
    try {
      await api.post(root(id)+"/delivered");
      disconnect();setActive(null);setNotice(t("delivery_finished"));
      await Promise.all([cache.invalidateQueries({queryKey:["driver-deliveries",vendorId]}),cache.invalidateQueries({queryKey:["vendor-orders",vendorId]})]);
    } catch(e){setNotice(errorMessage(e));}
    finally{setBusy(false);}
  }
  const confirm=id=>Alert.alert(t("mark_delivered"),t("delivery_confirm_text"),[
    {text:t("cancel"),style:"cancel"},{text:t("mark_delivered"),onPress:()=>void complete(id)},
  ]);
  const others=deliveries.data ?? [];
  return <View style={{gap:8,marginTop:14}}>
    <Text style={{color:colors.ink,fontSize:17,fontWeight:"800"}}>{t("driver_deliveries")}</Text>
    <Text style={{color:colors.muted}}>{t("driver_help")}</Text>
    {notice ? <Text accessibilityLiveRegion="polite" style={{color:colors.ink}}>{notice}</Text> : null}
    {active ? <>
      <Text style={{color:colors.ink}}>{t("delivery")} #{active.id.slice(0,8)} · {active.delivery_address}</Text>
      <DeliveryMap trip={active}/>
      {active.dropoff && <Button title={t("open_directions")} secondary onPress={()=>{
        const p=active.dropoff;
        const url="https://www.google.com/maps/dir/?api=1&travelmode=driving&destination="+encodeURIComponent(p.latitude+","+p.longitude);
        void Linking.openURL(url).catch(()=>setNotice(t("couldnt_open_google")));
      }}/>}
      <Button icon="■" title={t("stop_live_location")} secondary onPress={()=>void pause()} disabled={busy}/>
      <Button icon="✓" title={t("mark_delivered")} onPress={()=>confirm(active.id)} disabled={busy}/>
    </> : deliveries.isError ? <Notice text={errorMessage(deliveries.error)} onRetry={()=>void deliveries.refetch()}/> :
      others.length ? others.map(order=><View key={order.id} style={{gap:5}}>
        <Button title={t(order.yours ? "resume_gps" : "start_gps",{id:order.id.slice(0,8)})} onPress={()=>void start(order.id)} disabled={busy}/>
        {Boolean(order.yours) && <Button title={t("mark_delivered")} secondary onPress={()=>confirm(order.id)} disabled={busy}/>}
      </View>) : <Text style={{color:colors.muted}}>{t("delivery_none")}</Text>}
  </View>;
}
