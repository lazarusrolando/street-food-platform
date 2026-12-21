import {Text,View} from "react-native";
import {checkoutOfferView,offerDateTime} from "../screens/offerRules.mjs";
import {money} from "../i18n/format";
import {useLanguage} from "../i18n";
import {colors} from "../theme";
import {Button,Card,SectionLabel} from "./UI";
import MaterialIcon from "./MaterialIcon";

export default function CheckoutOffers({offer,subtotal,selected,busy,onToggle,onRetry,loading,error}){
    const {t,language}=useLanguage();
    const view=checkoutOfferView({offer,subtotal,selected,loading,error});
    const price=paise=>money(language,paise/100);
    return <Card style={{gap:8,marginBottom:12}}>
        <SectionLabel>{t("offer_title")}</SectionLabel>
        {view.state==="loading"?<Text style={{color:colors.inkSoft}}>{t("loading")}</Text>:
        view.state==="error"?<><Text style={{color:colors.inkSoft}}>{t("error_loading")}</Text><Button secondary title={t("retry")} onPress={onRetry}/></>:
        view.state==="empty"?<Text style={{color:colors.inkSoft}}>{t("offer_none")}</Text>:
        <>
            <View style={{alignSelf:"flex-start",flexDirection:"row",alignItems:"center",gap:5,borderRadius:20,borderWidth:1,borderColor:colors.line,backgroundColor:colors.primarySoft,paddingHorizontal:10,paddingVertical:5}}>
                <MaterialIcon name="local-offer" size={16} color={colors.primary}/>
                <Text style={{color:colors.ink,fontWeight:"800"}}>{t("offer_badge",{discount:price(offer.discount_paise)})}</Text>
            </View>
            <Text style={{color:colors.ink}}>{t("offer_terms",{discount:price(offer.discount_paise),minimum:price(offer.minimum_paise)})}</Text>
            <Text style={{color:colors.inkSoft}}>{t("offer_ends_at",{end:offerDateTime(offer.expires_at,language+"-IN")})}</Text>
            {view.applied&&<Text accessibilityLiveRegion="polite" style={{color:colors.ink,fontWeight:"700"}}>{t("offer_applied")}</Text>}
            <Button secondary title={t(selected?"offer_remove":"offer_apply")} disabled={busy||(!selected&&!view.eligible)} onPress={onToggle}/>
        </>}
    </Card>;
}
