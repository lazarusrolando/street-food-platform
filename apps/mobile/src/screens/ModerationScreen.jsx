import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import { Button, Card, Chip, Heading, Loading, Notice, Page } from "../components/UI";
import { colors } from "../theme";
import { useLanguage } from "../i18n";
import { dateText, vendorState, vendorType } from "../i18n/format";
import { canModerate, moderationAction, moderationListing, moderationSections, REPORT_STATES, REPORT_MUTATIONS, REVIEW_STATES, VERIFICATION_LEVELS, verifiedModerationRole } from "./moderationModel.mjs";

const sectionLabels={reports:"moderation_reports",vendors:"moderation_vendors",users:"moderation_users"};
const states={under_review:"moderation_under_review",resolved:"moderation_resolved",visible:"moderation_visible",pending:"moderation_pending",hidden:"moderation_hidden"};
const roles={admin:"admin_tab",moderator:"moderation_moderator",user:"moderation_user"};
const rowStyle={gap:10,marginVertical:5};
const chipsStyle={flexDirection:"row",flexWrap:"wrap",gap:6};

export default function ModerationScreen(){
    const user=useAuth(s=>s.user);
    const t=useLanguage(s=>s.t);
    const language=useLanguage(s=>s.language);
    const [verification,setVerification]=useState(null);
    const [check,setCheck]=useState(0);
    const [section,setSection]=useState("reports");
    const [filter,setFilter]=useState("open");
    const [draft,setDraft]=useState(""),[query,setQuery]=useState("");
    const [page,setPage]=useState(0),[version,setVersion]=useState(0);
    const [listing,setListing]=useState(null);
    const [busy,setBusy]=useState(false);
    const [feedback,setFeedback]=useState(null);
    const focused=useRef(null), mutation=useRef(null), acting=useRef(null);
    const id=user?.id, claimedRole=user?.platform_role;
    const role=verification?.id===id&&verification?.claimedRole===claimedRole&&verification?.check===check ? verification?.role : null;

    const resetSession=useCallback(()=>{
        focused.current=null;acting.current=null;
        mutation.current?.abort();mutation.current=null;
        setVerification(null);setListing(null);setFeedback(null);setBusy(false);
    },[]);
    useFocusEffect(useCallback(()=>{
        resetSession();
        if(!id||!canModerate(claimedRole))return;
        const controller=new AbortController(), ticket={id,role:null};
        focused.current=ticket;
        void api.get("/auth/me",{signal:controller.signal}).then(({data})=>{
            if(focused.current!==ticket||controller.signal.aborted)return;
            ticket.role=verifiedModerationRole({id,platform_role:claimedRole},data);
            setVerification({id,claimedRole,check,role:ticket.role,denied:!ticket.role});
        }).catch(error=>{
            if(focused.current!==ticket||controller.signal.aborted)return;
            setVerification({id,claimedRole,check,role:null,denied:[401,403].includes(error?.response?.status),error});
        });
        return ()=>{controller.abort();resetSession();};
    },[id,claimedRole,check,resetSession]));
    const selected=moderationSections(role).includes(section)?section:"reports";
    const status=selected==="reports"?filter:undefined;
    const search=selected==="reports"?"":query;
    const pageKey=JSON.stringify([id,role,selected,status,search,page,version]);
    const entries=listing?.key===pageKey?listing:null;

    useEffect(()=>{
        const ticket=focused.current;
        const request=moderationListing(role,selected,status,search,page*50);
        if(!ticket?.role||!request)return;
        const controller=new AbortController();
        void api.get(request.path,{params:request.params,signal:controller.signal}).then(({data})=>{
            if(focused.current===ticket&&!controller.signal.aborted)
                setListing({key:pageKey,rows:Array.isArray(data)?data:[]});
        }).catch(error=>{
            if(focused.current!==ticket||controller.signal.aborted)return;
            if([401,403].includes(error?.response?.status)){
                ticket.role=null;setVerification({id,claimedRole,check,role:null,denied:true});setListing(null);
            } else setListing({key:pageKey,error});
        });
        return ()=>controller.abort();
    },[id,check,role,selected,status,search,page,pageKey]);

    async function mutate(action,row,value,ticket){
        const current=useAuth.getState().user;
        if(focused.current!==ticket||!ticket?.role||current?.id!==id||current?.platform_role!==claimedRole||acting.current)return;
        const request=moderationAction(ticket.role,id,action,row,value);
        if(!request)return;
        const controller=new AbortController();
        mutation.current=controller;acting.current=ticket;setBusy(true);setFeedback(null);
        try{
            await api.patch(request.path,request.body,{params:request.params,signal:controller.signal});
            if(focused.current===ticket&&!controller.signal.aborted){setFeedback({ok:true});setVersion(x=>x+1);}
        }catch(error){
            if(focused.current!==ticket||controller.signal.aborted)return;
            if([401,403].includes(error?.response?.status)){
                ticket.role=null;setVerification({id,claimedRole,check,role:null,denied:true});setListing(null);
            } else setFeedback({error});
        }finally{
            if(acting.current===ticket){acting.current=null;mutation.current=null;setBusy(false);}
        }
    }
    function ask(action,row,value,label){
        const ticket=focused.current;
        if(busy||!ticket?.role||!moderationAction(ticket.role,id,action,row,value))return;
        Alert.alert(label,row.display_name||row.name||t("moderation_confirm"),[
            {text:t("cancel"),style:"cancel"},
            {text:label,style:(action==="review"&&value==="hidden")||value===false?"destructive":"default",onPress:()=>void mutate(action,row,value,ticket)},
        ]);
    }
    const stateLabel=value=>t(states[value]||value);
    const choice=(kind,row,values,labelOf)=> <View style={chipsStyle}>{values.map(value=><Button key={value} title={labelOf(value)}
        secondary disabled={busy||!moderationAction(role,id,kind,row,value)} onPress={()=>ask(kind,row,value,labelOf(value))}/>)}</View>;
    const caption=value=><Text style={{color:colors.inkSoft,fontSize:13}}>{value}</Text>;
    return <Page><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:28}}>
      <Heading title={t("moderation_title")} />
      {!canModerate(claimedRole)||verification?.denied ? <Notice text={t("moderation_denied")} /> : !role
        ? verification?.error ? <Notice text={errorMessage(verification.error)} onRetry={()=>setCheck(x=>x+1)}/> : <Loading label={t("loading")}/>
        : <>
          <View style={chipsStyle}>{moderationSections(role).map(next=><Chip key={next} label={t(sectionLabels[next])} active={selected===next}
            onPress={()=>{if(busy||next===selected)return;setSection(next);setDraft("");setQuery("");setPage(0);setFeedback(null);}}/>)}</View>
          <View style={{gap:8,marginVertical:12}}>
            {selected==="reports"?<View style={chipsStyle}>{REPORT_STATES.map(next=><Chip key={next} label={stateLabel(next)} active={status===next}
              onPress={()=>{if(!busy&&next!==status){setFilter(next);setPage(0);setFeedback(null);}}}/>)}</View>:<>
                <TextInput accessibilityLabel={t("search")} placeholder={t("search")} placeholderTextColor={colors.muted} style={{color:colors.ink,backgroundColor:colors.card,borderWidth:1,borderColor:colors.line,borderRadius:10,padding:10}} maxLength={120} value={draft} onChangeText={setDraft} returnKeyType="search"
                    onSubmitEditing={()=>{if(!busy){setQuery(draft.trim());setPage(0);setVersion(x=>x+1);}}}/>
                <Button title={t("search")} secondary disabled={busy} onPress={()=>{setQuery(draft.trim());setPage(0);setVersion(x=>x+1);}}/>
            </>}
            <Button title={t("refresh")} secondary disabled={busy} onPress={()=>setVersion(x=>x+1)}/>
          </View>
          {feedback?.ok&&<Text accessibilityLiveRegion="polite" style={{color:colors.ink}}>{t("saved")}</Text>}
          {feedback?.error&&<Notice text={errorMessage(feedback.error)}/>}
          {!entries?<Loading label={t("loading")}/>:entries.error?<Notice text={errorMessage(entries.error)} onRetry={()=>setVersion(x=>x+1)}/>
           : !entries.rows.length?<Notice text={t("moderation_empty")}/>
           : entries.rows.map(row=><Card key={row.id} style={rowStyle}>
              <Text style={{color:colors.ink,fontWeight:"800"}}>{selected==="reports"?[row.target_type,row.reason].map(value=>String(value??"").replaceAll("_"," ")).join(" · "):row.name??row.display_name}</Text>
              {selected==="reports"?<>
                {caption([row.reporter_name,row.target_id?.slice(0,8),stateLabel(row.status)].filter(Boolean).join(" · "))}
                {!!row.details&&caption(row.details)}
                {choice("report",row,REPORT_MUTATIONS,stateLabel)}
                {row.target_type==="review"&&<><Text style={{color:colors.ink}}>{t("moderation_review_visibility")}</Text>{choice("review",row,REVIEW_STATES,stateLabel)}</>}
              </>:selected==="vendors"?<>
                {caption([vendorType(t,row.vendor_type),row.is_active?vendorState(t,row.status):t("moderation_disabled"),t(row.verification_level)].join(" · "))}
                {row.is_active&&choice("verification",row,VERIFICATION_LEVELS,t)}
                {role==="admin"&&<Button secondary disabled={busy} title={t(row.is_active?"moderation_suspend":"moderation_reactivate")}
                    onPress={()=>ask("vendorActive",row,!row.is_active,t(row.is_active?"moderation_suspend":"moderation_reactivate"))}/>}
              </>:<>
                {!!(row.email||row.phone_number)&&caption(row.email||row.phone_number)}
                {caption([t(roles[row.platform_role]||"moderation_user"),t(row.is_active?"moderation_active":"moderation_disabled")].join(" · "))}
                {row.id!==id&&<Button secondary disabled={busy} title={t(row.is_active?"moderation_disable":"moderation_enable")}
                    onPress={()=>ask("userActive",row,!row.is_active,t(row.is_active?"moderation_disable":"moderation_enable"))}/>}
              </>}
              {row.created_at&&caption(dateText(language,row.created_at))}
          </Card>)}
          <View style={chipsStyle}>
            {page>0&&<Button title={t("back")} secondary disabled={busy} onPress={()=>setPage(x=>Math.max(0,x-1))}/>}
            {entries?.rows?.length===50&&<Button title={t("moderation_more")} secondary disabled={busy} onPress={()=>setPage(x=>x+1)}/>}
          </View>
        </>}
    </ScrollView></Page>;
}
