import {useRef,useState} from "react";
import {Alert,Text,View} from "react-native";
import {useIsFocused} from "@react-navigation/native";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {api} from "../api/client";
import {useAuth} from "../store/auth";
import {useLanguage} from "../i18n";
import {useTheme} from "../store/theme";
import {colors} from "../theme";
import {Button,Card,SectionLabel} from "./UI";

const endpoint=id=>"/fresh-batches/vendors/"+encodeURIComponent(id);

function useBatches(vendorId,focused){
    const path=endpoint(vendorId);
    const key=["fresh-batches",vendorId];
    const query=useQuery({queryKey:key,queryFn:async({signal})=>(await api.get(path,{signal})).data,
        enabled:focused,refetchInterval:focused?10000:false});
    return {path,key,query,active:query.isError?[]:(query.data??[]).filter(row=>row.expires_at*1000>Date.now())};
}

function BatchLabel({row}){
    const {t,language}=useLanguage();
    const time=new Date(row.expires_at*1000).toLocaleTimeString(language+"-IN",{hour:"numeric",minute:"2-digit"});
    return <View style={{flex:1,minWidth:0}}>
        <Text style={{fontWeight:"800",color:colors.ink}}>{row.item_name}</Text>
        <Text style={{color:colors.inkSoft,marginTop:2}}>{t("batch_until",{time})}</Text>
    </View>;
}

export function CustomerFreshBatches({vendorId,navigation}){
    useTheme();
    const t=useLanguage(state=>state.t), userId=useAuth(state=>state.user?.id), focused=useIsFocused();
    const cache=useQueryClient(), lock=useRef(false);
    const [busy,setBusy]=useState(false);
    const {path,query,active}=useBatches(vendorId,focused);
    const followKey=["fresh-batch-follow",userId,vendorId];
    const follow=useQuery({queryKey:followKey,queryFn:async({signal})=>(await api.get(path+"/follow",{signal})).data,
        enabled:Boolean(userId&&focused),gcTime:0});
    async function toggle(){
        if(!userId){navigation.navigate("Login");return;}
        if(lock.current||!follow.data||useAuth.getState().user?.id!==userId)return;
        lock.current=true;setBusy(true);
        try{
            await cache.cancelQueries({queryKey:followKey,exact:true});
            if(useAuth.getState().user?.id!==userId)return;
            const response=await api.put(path+"/follow",{following:!follow.data.following});
            if(useAuth.getState().user?.id===userId)cache.setQueryData(followKey,response.data);
        }catch{Alert.alert(t("couldnt_update"));}
        finally{lock.current=false;setBusy(false);}
    }
    return <Card style={{marginBottom:14,gap:8}}>
        <SectionLabel>{t("batch_title")}</SectionLabel>
        {query.isError?<Button secondary title={t("retry")} onPress={()=>query.refetch()}/>
        :query.isPending?<Text style={{color:colors.inkSoft}}>{t("loading")}</Text>
        :active.length?active.map(row=><BatchLabel key={row.id} row={row}/>)
        :<Text style={{color:colors.inkSoft}}>{t("batch_none")}</Text>}
        {follow.isError?<Button secondary title={t("retry")} onPress={()=>follow.refetch()}/>
        :<Button secondary title={t(!userId?"batch_sign_in":follow.data?.following?"batch_unfollow":"batch_follow")}
            onPress={toggle} disabled={busy||Boolean(userId&&!follow.data)}/>}
    </Card>;
}

export function AdminFreshBatches({vendorId,items}){
    useTheme();
    const t=useLanguage(state=>state.t), focused=useIsFocused(), cache=useQueryClient();
    const lock=useRef(false);
    const [busy,setBusy]=useState(false);
    const {path,key,query,active}=useBatches(vendorId,focused);
    const activeByItem=new Map(active.map(row=>[row.menu_item_id,row]));
    async function change(item,batch){
        if(lock.current)return;
        lock.current=true;setBusy(true);
        try{
            await cache.cancelQueries({queryKey:key,exact:true});
            if(batch){
                await api.delete(path+"/batches/"+encodeURIComponent(batch.id));
                cache.setQueryData(key,current=>(current??[]).filter(row=>row.id!==batch.id));
            }else{
                const {data}=await api.post(path+"/items/"+encodeURIComponent(item.id));
                cache.setQueryData(key,current=>[...(current??[]).filter(row=>row.id!==data.id),data]);
            }
        }catch{Alert.alert(t("couldnt_update"));}
        finally{lock.current=false;setBusy(false);void cache.invalidateQueries({queryKey:key,exact:true});}
    }
    return <Card style={{marginVertical:10,gap:8}}>
        <SectionLabel>{t("batch_title")}</SectionLabel>
        <Text style={{color:colors.inkSoft}}>{t("batch_admin_hint")}</Text>
        {query.isError?<Button secondary title={t("retry")} onPress={()=>query.refetch()}/>
        :query.isPending?<Text style={{color:colors.inkSoft}}>{t("loading")}</Text>
        :items.filter(item=>item.is_available).map(item=>{
            const batch=activeByItem.get(item.id);
            return <View key={item.id} style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap",paddingVertical:4}}>
                {batch?<BatchLabel row={batch}/>:<Text style={{flex:1,color:colors.ink,fontWeight:"700"}}>{item.name}</Text>}
                <Button title={t(batch?"batch_sold_out":"batch_ready")} secondary={Boolean(batch)} disabled={busy} onPress={()=>change(item,batch)}/>
            </View>;
        })}
    </Card>;
}
