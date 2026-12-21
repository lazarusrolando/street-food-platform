
import {useLanguage} from "../i18n";
import {useEffect,useRef,useState} from "react";
import {Text,View} from "react-native";
import * as Location from "expo-location";
import {useQueryClient} from "@tanstack/react-query";
import {api,errorMessage} from "../api/client";
import {Button,Chip,Field} from "./UI";
import ShopMapPicker from "./ShopMapPicker";
import {addressFields,liveLocationPayload,shopAddressLabel,shopPin} from "./shopAddress.mjs";
import {colors} from "../theme";

export default function VendorLiveLocation({vendorId,locked}) {
    const t=useLanguage(state=>state.t);
    const cache=useQueryClient();
    const [open,setOpen]=useState(false);
    const [mode,setMode]=useState("gps");
    const [address,setAddress]=useState({});
    const [pin,setPin]=useState(null);
    const [pickerOpen,setPickerOpen]=useState(false);
    const [landmark,setLandmark]=useState("");
    const [busy,setBusy]=useState("");
    const [message,setMessage]=useState("");
    const [failed,setFailed]=useState(false);
    const mounted=useRef(false), sending=useRef(false);
    useEffect(()=>{
        mounted.current=true;
        return ()=>{mounted.current=false;};
    },[]);
    const addressMode=mode==="address";
    const label=addressMode?shopAddressLabel(address,t):landmark;
    const payload=liveLocationPayload(pin,label,addressMode);
    const disabled=locked||!!busy;
    function clear(){setFailed(false);setMessage("");}
    function choose(next){
        if(disabled||next===mode)return;
        setMode(next);setPin(null);clear();
        if(next==="address")setPickerOpen(true);
    }
    async function detect(){
        if(disabled||sending.current)return;
        sending.current=true;clear();setBusy("gps");setPin(null);
        try{
            const permission=await Location.requestForegroundPermissionsAsync();
            if(!permission.granted)throw new Error("permission");
            const {coords}=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});
            const point=shopPin(coords.latitude,coords.longitude,coords.accuracy);
            if(!point)throw new Error("position");
            if(mounted.current)setPin(point);
        }catch{if(mounted.current){setFailed(true);setMessage(t("shop_gps_unavailable"));}}
        finally{sending.current=false;if(mounted.current)setBusy("");}
    }
    function invalidate(){
        void cache.invalidateQueries({queryKey:["nearby"]});
        void cache.invalidateQueries({queryKey:["vendor-location",vendorId]});
        void cache.invalidateQueries({queryKey:["food-trail"]});
    }
    async function publish(){
        if(disabled||sending.current||!payload)return;
        sending.current=true;clear();setBusy("share");
        try{
            await api.post("/vendors/"+vendorId+"/location/live",payload);
            if(mounted.current)setMessage(t("share_success"));
            invalidate();
        }catch(error){if(mounted.current){setFailed(true);setMessage(errorMessage(error));}}
        finally{sending.current=false;if(mounted.current)setBusy("");}
    }
    async function stop(){
        if(disabled||sending.current)return;
        sending.current=true;clear();setBusy("stop");
        try{
            await api.delete("/vendors/"+vendorId+"/location/live");
            if(mounted.current)setMessage(t("share_stopped"));
            invalidate();
        }catch(error){if(mounted.current){setFailed(true);setMessage(errorMessage(error));}}
        finally{sending.current=false;if(mounted.current)setBusy("");}
    }
    if(!open)return <Button icon="⌖" title={t("share_live")} disabled={locked} onPress={()=>setOpen(true)}/>;
    return <View style={{gap:10,padding:12,borderWidth:1,borderColor:colors.line,borderRadius:12}}>
        <Text style={{fontWeight:"900",color:colors.ink}}>{t("share_live")}</Text>
        <Text style={{color:colors.muted}}>{t("share_notice")}</Text>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
            <Chip label={t("auto_gps")} active={!addressMode} onPress={()=>choose("gps")}/>
            <Chip label={t("shop_enter_address")} active={addressMode} onPress={()=>choose("address")}/>
        </View>
        {addressMode?<>
            <Button icon="⌖" title={t(pin?"shop_change_pin":"shop_select_pin")} secondary disabled={disabled}
                onPress={()=>setPickerOpen(true)}/>
            {pin&&<>
                <Text style={{color:colors.ink,fontWeight:"800"}}>{t("shop_address_details")}</Text>
                {addressFields.map(({name,key,limit,required})=><Field key={name} label={t(key)+(required?" *":"")}
                    value={address[name]??""} onChangeText={value=>{
                        if(!disabled){setAddress(previous=>({...previous,[name]:value.slice(0,limit)}));clear();}
                    }}/>)}
                <Text style={{fontSize:12,color:colors.inkSoft}}>{t("shop_address_public")}</Text>
                {Array.from(label).length>180&&<Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{t("shop_address_length")}</Text>}
            </>}
        </>:<>
            <Button icon="⌖" title={t("detect_location")} secondary disabled={disabled} loading={busy==="gps"} onPress={detect}/>
            {pin&&<Text style={{color:colors.ink}}>{t("shop_location_ready")}</Text>}
            <Field label={t("public_landmark")} value={landmark} onChangeText={value=>{if(!disabled)setLandmark(value.slice(0,180));}}/>
        </>}
        <Button title={t("share_live")} disabled={disabled||!payload} loading={busy==="share"} onPress={publish}/>
        <Button title={t("stop_live_location")} secondary disabled={disabled} loading={busy==="stop"} onPress={stop}/>
        <Button title={t("hide_form")} secondary disabled={disabled} onPress={()=>setOpen(false)}/>
        {!!message&&<Text accessibilityLiveRegion="polite" style={{color:failed?colors.error:colors.ink}}>{message}</Text>}
        {pickerOpen&&<ShopMapPicker initialPin={pin} onClose={()=>setPickerOpen(false)}
            onConfirm={selected=>{setPin(selected);setPickerOpen(false);clear();}}/>}
    </View>;
}
