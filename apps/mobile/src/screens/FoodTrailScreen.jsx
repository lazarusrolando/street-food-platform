import {useLanguage} from "../i18n";
import { money as formatMoney } from "../i18n/format";
import { useState } from "react";
import { Alert, Linking, ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Button, Card, Chip, Heading, Loading, Notice, Page } from "../components/UI";
import { colors } from "../theme";

const budgets = [150, 250, 400];

export default function FoodTrailScreen({ route, navigation }) {
    const t = useLanguage(state => state.t);
    const language = useLanguage(state => state.language);
    const money = value => formatMoney(language,value);
    const { latitude, longitude, area } = route.params;
    const [budget, setBudget] = useState(250);
    const [vegetarian, setVegetarian] = useState(false);
    const [surprise, setSurprise] = useState(null);
    const query = useQuery({
        queryKey: ["food-trail", latitude, longitude, budget, vegetarian],
        queryFn: async ({signal}) => (await api.get("/discovery/food-trail", {
            params: { latitude, longitude, budget, vegetarian }, signal,
        })).data,
    });
    const result = query.data;
    const chooseVendor = item => navigation.navigate("Vendor", {vendorId: item.vendor_id, name: item.vendor_name});
    const refresh = () => { setSurprise(null); void query.refetch(); };
    const handleSurprise = () => {
        const all = result?.surprise_choices ?? [];
        const other = all.filter(item => item.item_id !== surprise?.item_id);
        const options = other.length ? other : all;
        setSurprise(options[Math.floor(Math.random()*options.length)] ?? null);
    };
    return <Page><ScrollView contentContainerStyle={{padding:16,paddingBottom:30,gap:12}}>
        <Card style={{backgroundColor:colors.primarySoft,gap:8}}>
            <Text style={{color:colors.primary,fontSize:11,fontWeight:"800",letterSpacing:1}}>{t("food_close")}</Text>
            <Heading title={t("food_trail")} subtitle={area}/>
            <Text style={{color:colors.inkSoft}}>{t("trail_intro")}</Text>
        </Card>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{budgets.map(amount =>
            <Chip key={amount} label={money(amount)} active={budget===amount} onPress={()=>{setSurprise(null);setBudget(amount);}}/>)}</View>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
            <Chip label={t("veg_only")} active={vegetarian}
                onPress={()=>{setSurprise(null);setVegetarian(value=>!value);}}/>
            <Chip label={t("refresh_stalls")} onPress={refresh}/>
        </View>
        {query.isError ? <Notice text={t("error_loading")} onRetry={refresh}/> :
            query.isPending ? <Loading/> : !result.stops.length ?
            <Notice text={t("no_vendors_area")}/> : <>
            <Text style={{color:colors.ink,fontWeight:"800"}}>{t("trail_total",{count:result.stops.length,total:money(result.total)})}</Text>
            {result.walking_url && <Button icon="➜" title={t("walk_google")} onPress={() =>
                Linking.openURL(result.walking_url).catch(()=>Alert.alert(t("couldnt_open_google")))}/>}
            {result.stops.map((item,index)=><Card key={item.item_id} style={{gap:6}}>
                <Text style={{fontSize:11,fontWeight:"800",color:colors.primary}}>{t("stop_number",{number:index+1})}</Text>
                <Text style={{fontSize:18,fontWeight:"900",color:colors.ink}}>{item.item_name}</Text>
                <Text style={{color:colors.inkSoft}}>{item.vendor_name} · {item.distance_meters < 1000 ? t("m_away",{distance:item.distance_meters}) : t("km_away",{distance:(item.distance_meters/1000).toFixed(1)})} · {money(item.price)}</Text>
                <Button icon="↗" title={t("view_stall")} secondary onPress={()=>chooseVendor(item)}/>
            </Card>)}
            <Card style={{gap:8,backgroundColor:"#EDF3E8"}}>
                <Heading title={t("surprise_bite")} subtitle={t("surprise_intro")}/>
                <Button title={surprise ? t("another_bite") : t("surprise_me")} onPress={handleSurprise}/>
                {surprise && <>
                    <Text accessibilityLiveRegion="polite" style={{color:colors.ink,fontWeight:"800"}}>{surprise.item_name} · {surprise.vendor_name} · {money(surprise.price)}</Text>
                    <Button icon="↗" title={t("view_stall")} secondary onPress={()=>chooseVendor(surprise)}/>
                </>}
            </Card>
            <Text style={{color:colors.muted}}>{t("trail_estimate")}</Text>
        </>}
    </ScrollView></Page>;
}
