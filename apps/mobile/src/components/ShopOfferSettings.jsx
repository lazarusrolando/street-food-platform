import {useRef,useState} from "react";
import {Platform,Text,View} from "react-native";
import {DateTimePickerAndroid} from "@react-native-community/datetimepicker";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useIsFocused} from "@react-navigation/native";
import {api} from "../api/client";
import {useLanguage} from "../i18n";
import {money} from "../i18n/format";
import {colors} from "../theme";
import {Button,Card,Field,SectionLabel} from "./UI";
import {offerFields,offerStartsAt,offerDateTime,offerError} from "../screens/offerRules.mjs";

const path=id=>"/checkout-offers/vendors/"+encodeURIComponent(id);
export function useShopOffer(vendorId,visible){
    return useQuery({queryKey:["shop-offer",vendorId],enabled:Boolean(vendorId&&visible),
        refetchInterval:visible?15000:false,queryFn:async({signal})=>(await api.get(path(vendorId),{signal})).data});
}

export default function ShopOfferSettings({vendorId}){
    const {t,language}=useLanguage(),visible=useIsFocused(),cache=useQueryClient();
    const key=["shop-offer-schedule",vendorId];
    const query=useQuery({queryKey:key,enabled:visible,refetchInterval:visible?15000:false,
        queryFn:async({signal})=>(await api.get(path(vendorId)+"/schedule",{signal})).data});
    const [date,setDate]=useState(""),[time,setTime]=useState("");
    const pick=mode=>{
        const zoneShift=330*60_000;
        const fallback=new Date(Date.now()+zoneShift).toISOString();
        const initial=new Date((date||fallback.slice(0,10))+"T"+(time||fallback.slice(11,16))+":00+05:30");
        DateTimePickerAndroid.open({value:initial,mode,timeZoneName:"Asia/Kolkata",is24Hour:true,
            minimumDate:mode==="date"?new Date():undefined,
            onValueChange:(_event,value)=>{
                const local=new Date(value.getTime()+zoneShift).toISOString();
                if(mode==="date")setDate(local.slice(0,10));else setTime(local.slice(11,16));
            },onError:()=>setFailure("offer_start_invalid")});
    };
    const [discount,setDiscount]=useState(""),[minimum,setMinimum]=useState(""),[hours,setHours]=useState("24"),[minutes,setMinutes]=useState("00");
    const lock=useRef(false), [busy,setBusy]=useState(false),[failure,setFailure]=useState("");
    async function change(ending=null){
        if(lock.current)return;
        const fields=offerFields(discount,minimum,hours,minutes);
        const scheduled=Boolean(date||time),startsAt=scheduled?offerStartsAt(date,time):null;
        if(!ending&&!fields){setFailure("offer_invalid");return;}
        if(!ending&&scheduled&&!startsAt){setFailure("offer_start_invalid");return;}
        lock.current=true;setBusy(true);setFailure("");
        try{
            if(ending)await api.delete(path(vendorId)+"/"+encodeURIComponent(ending.id));
            else{
                if(scheduled)await api.post(path(vendorId)+"/schedule",{...fields,starts_at:startsAt});
                else await api.put(path(vendorId),fields);
                setDate("");setTime("");
            }
            await Promise.all([cache.invalidateQueries({queryKey:key,exact:true}),
                cache.invalidateQueries({queryKey:["shop-offer",vendorId],exact:true})]);
        }catch(error){setFailure(offerError(error?.response?.data?.detail?.code));}
        finally{lock.current=false;setBusy(false);}
    }
    return <Card style={{gap:8,marginTop:10}}>
        <SectionLabel>{t("offer_title")}</SectionLabel>
        {query.data?.map(offer=><Card key={offer.id} style={{gap:5}}>
            <Text style={{color:colors.ink}}>{t("offer_terms",{discount:money(language,offer.discount_paise/100),minimum:money(language,offer.minimum_paise/100)})}</Text>
            <Text style={{color:colors.inkSoft}}>{offer.starts_at?t("offer_window",{start:offerDateTime(offer.starts_at,language+"-IN"),end:offerDateTime(offer.expires_at,language+"-IN")}):t("offer_ends_at",{end:offerDateTime(offer.expires_at,language+"-IN")})}</Text>
            <Button secondary title={t(offer.starts_at*1000>Date.now()?"offer_cancel_schedule":"offer_end")} disabled={busy} onPress={()=>change(offer)}/>
        </Card>)}
        {query.isError&&<Button secondary title={t("retry")} onPress={()=>query.refetch()}/>}
        <Field label={t("offer_discount")} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" maxLength={10}/>
        <Field label={t("offer_minimum")} value={minimum} onChangeText={setMinimum} keyboardType="decimal-pad" maxLength={10}/>
        <Text style={{color:colors.ink,fontWeight:"700"}}>{t("offer_hours")}</Text>
        <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
            <View style={{flex:1}}><Field label="HH" value={hours} onChangeText={setHours} keyboardType="numeric" maxLength={3}/></View>
            <Text style={{color:colors.ink}}>:</Text>
            <View style={{flex:1}}><Field label="MM" value={minutes} onChangeText={setMinutes} keyboardType="numeric" maxLength={2}/></View>
        </View>
        <Text style={{color:colors.inkSoft}}>{t("offer_start_hint")}</Text>
        {Platform.OS==="android"?<>
            <Button secondary disabled={busy} title={t("offer_start_date")+(date?": "+date:"")} onPress={()=>pick("date")}/>
            <Button secondary disabled={busy} title={t("offer_start_time")+(time?": "+time:"")} onPress={()=>pick("time")}/>
        </>:<>
            <Field label={t("offer_start_date")} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10}/>
            <Field label={t("offer_start_time")} value={time} onChangeText={setTime} placeholder="HH:MM" maxLength={5}/>
        </>}
        {!!(date||time)&&<Button secondary disabled={busy} title={t("cancel")} onPress={()=>{setDate("");setTime("");}}/>}
        <Button title={t(date||time?"offer_schedule":"offer_publish")} disabled={busy} onPress={()=>change()}/>
        {failure&&<Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{t(failure)}</Text>}
    </Card>;
}
