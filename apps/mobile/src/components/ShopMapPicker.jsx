
import {useEffect,useRef,useState} from "react";
import {Keyboard,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import MapView from "react-native-maps";
import * as Location from "expo-location";
import {useLanguage} from "../i18n";
import {colors,radius} from "../theme";
import {Button} from "./UI";
import MaterialIcon from "./MaterialIcon";
import {useGoogleMap,GoogleMapStatus} from "./GoogleMapTheme";
import {shopPin} from "./shopAddress.mjs";
import {api} from "../api/client";
import {GoogleShopPreview} from "./VendorGoogleMap";

const overview={latitude:13.0827,longitude:80.2707,latitudeDelta:0.08,longitudeDelta:0.08};
const zoomForPin={latitudeDelta:0.006,longitudeDelta:0.006};

export default function ShopMapPicker({initialPin,onClose,onConfirm}) {
    const t=useLanguage(state=>state.t);
    const language=useLanguage(state=>state.language);
    const mapStatus=useGoogleMap();
    const map=useRef(null), request=useRef(0), panning=useRef(false);
    const [target,setTarget]=useState(initialPin??null);
    const [moving,setMoving]=useState(false);
    const [locating,setLocating]=useState(false);
    const [query,setQuery]=useState("");
    const [searching,setSearching]=useState(false);
    const [matches,setMatches]=useState([]);
    const [error,setError]=useState("");
    const initial=target?{latitude:target.latitude,longitude:target.longitude,...zoomForPin}:overview;
    const previewMode=mapStatus.status==="slow";
    useEffect(()=>()=>{request.current++;},[]);
    function choosePoint(point,moveMap=true){
        if(!point)return;
        setTarget(point);setError("");
        if(moveMap)map.current?.animateToRegion?.({latitude:point.latitude,longitude:point.longitude,...zoomForPin},240);
    }
    function pan(){
        if(mapStatus.status!=="loaded")return;
        panning.current=true;setMoving(true);
    }
    function regionChanged(region,details){
        const moved=panning.current || details?.isGesture === true;
        panning.current=false;setMoving(false);
        if(moved&&mapStatus.status==="loaded")choosePoint(shopPin(region.latitude,region.longitude),false);
    }
    async function locate(){
        if(locating||searching)return;
        const id=++request.current;
        setLocating(true);setError("");
        try{
            const permission=await Location.requestForegroundPermissionsAsync();
            if(!permission.granted)throw new Error("permission");
            const {coords}=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});
            if(request.current!==id)return;
            const point=shopPin(coords.latitude,coords.longitude,coords.accuracy);
            if(!point)throw new Error("position");
            choosePoint(point);
        }catch{if(request.current===id)setError("shop_gps_unavailable");}
        finally{if(request.current===id)setLocating(false);}
    }
    async function search(){
        const address=query.trim();
        if(address.length<3||locating||searching)return;
        Keyboard.dismiss();
        const id=++request.current;
        setSearching(true);setError("");setMatches([]);
        try{
            const {data}=await api.post("/vendors/place-search",{query:address,language});
            if(request.current!==id)return;
            const results=(Array.isArray(data?.places)?data.places:[]).flatMap(place=>{
                if(typeof place?.latitude!=="number"||typeof place?.longitude!=="number")return [];
                const point=shopPin(place.latitude,place.longitude);
                return point?[{...place,point}]:[];
            });
            setMatches(results);
            if(!results.length)setError("shop_no_places");
        }catch(reason){if(request.current===id)setError(reason?.response?.status===429?"retry":previewMode?"shop_map_search_or_gps":"shop_search_unavailable");}
        finally{if(request.current===id)setSearching(false);}
    }
    function confirm(){
        if(target&&!moving&&!locating&&!searching)onConfirm(target);
    }
    return <Modal visible animationType="slide" onRequestClose={onClose}>
        <SafeAreaView style={{flex:1,backgroundColor:colors.canvas}}>
            <View style={{flex:1,padding:16,gap:12}}>
                <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
                    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("back")} hitSlop={8}
                        style={{padding:8}}><MaterialIcon name="chevron-left" size={24} color={colors.primary}/></Pressable>
                    <Text style={{flex:1,color:colors.ink,fontSize:20,fontWeight:"900"}}>{t("shop_select_pin")}</Text>
                </View>
                <View style={{flexDirection:"row",alignItems:"center",gap:6}}>
                    <TextInput style={{flex:1,minWidth:0,borderWidth:1,borderColor:colors.line,borderRadius:radius.md,paddingHorizontal:12,paddingVertical:9,color:colors.ink,backgroundColor:colors.card}}
                        placeholder={t("shop_search_places")} placeholderTextColor={colors.muted} accessibilityLabel={t("shop_search_places")}
                        maxLength={160} value={query} onChangeText={value=>{setQuery(value);setMatches([]);setError("");}} editable={!searching&&!locating} returnKeyType="search" onSubmitEditing={search}/>
                    <Button title={t("search")} secondary loading={searching} disabled={query.trim().length<3||locating||searching} onPress={search}/>
                </View>
                {!!matches.length&&<ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:132,flexGrow:0}}>
                    {matches.map(place=><Pressable key={place.id} accessibilityRole="button" style={{padding:8,borderBottomWidth:1,borderBottomColor:colors.line}} onPress={()=>{setMatches([]);choosePoint(place.point);}}>
                        <Text style={{color:colors.ink,fontWeight:"700"}}>{place.name}</Text>
                        <Text style={{color:colors.inkSoft}}>{place.address}</Text>
                    </Pressable>)}
                </ScrollView>}
                <View style={{flex:1,minHeight:180,borderRadius:radius.lg,overflow:"hidden",backgroundColor:colors.canvasDeep}}>
                    {previewMode ? (target ?
                        <GoogleShopPreview key={target.latitude+":"+target.longitude} point={target} onRetry={mapStatus.retry} readOnly/> :
                        <View style={{flex:1,justifyContent:"center",alignItems:"center",gap:10,padding:14}}>
                            <Text style={{color:colors.ink,textAlign:"center"}}>{t("shop_map_choose_place")}</Text>
                            <Button title={t("retry")} onPress={mapStatus.retry} secondary/>
                        </View>) : <>
                    <MapView key={mapStatus.attempt} ref={map} {...mapStatus.mapProps}
                        style={StyleSheet.absoluteFill} initialRegion={initial}
                        onPanDrag={pan} onRegionChangeComplete={regionChanged}
                        onPress={event=>{
                            if(mapStatus.status!=="loaded")return;
                            const {latitude,longitude}=event.nativeEvent.coordinate;
                            choosePoint(shopPin(latitude,longitude));
                        }}/>
                    {mapStatus.status==="loaded"&&<View pointerEvents="none" accessible={false}
                        importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
                        <View style={{position:"absolute",top:"50%",left:"50%",transform:[{translateX:-16},{translateY:-32}]}}>
                            <MaterialIcon name="place" size={32} color={colors.primary}/>
                        </View>
                    </View>}
                    <GoogleMapStatus map={mapStatus}/></>}
                </View>
                <Text style={{color:colors.inkSoft,fontSize:13}}>
                    {t(mapStatus.status==="loaded"?"shop_move_map":previewMode&&target?"shop_map_preview_only":"shop_map_choose_place")}
                </Text>
                {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{t(error)}</Text>}
                <Button icon="⌖" title={t("use_current_location")} secondary onPress={locate} loading={locating} disabled={searching}/>
                <Button icon="✓" title={t("shop_confirm_pin")} onPress={confirm} disabled={!target||moving||locating||searching}/>
            </View>
        </SafeAreaView>
    </Modal>;
}
