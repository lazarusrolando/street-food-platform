import { useLanguage } from "../i18n";
import { amount, deliveryType, orderPayment, orderState } from "../i18n/format";
import { useRef, useState } from "react";
import { useAuth } from "../store/auth";
import { Alert, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { Button, Card, Chip, Field, Heading, Loading, Notice, Pill, Reveal } from "../components/UI";
import { colors } from "../theme";
import { CustomerDeliveryTracker, finishedDelivery } from "./DeliveryTracking";
export function VendorDeliverySettings({ vendor }) {
    const t = useLanguage(state => state.t);
    const cache = useQueryClient();
    const [enabled, setEnabled] = useState(vendor.delivery_enabled ?? false);
    const [fee, setFee] = useState(String(vendor.delivery_fee ?? 0));
    const [radius, setRadius] = useState(String(vendor.delivery_radius_m ?? 3000));
    const [busy, setBusy] = useState(false);
    async function save() {
        const amount = Number(fee);
        const distance = Number(radius);
        if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(distance) || distance < 250 || distance > 25_000) {
            Alert.alert(t("check_delivery_details"), t("valid_fee_radius"));
            return;
        }
        setBusy(true);
        try {
            await api.patch(`/vendors/${vendor.id}/ordering-settings`, { delivery_enabled: enabled, delivery_fee: amount, delivery_radius_m: distance });
            await cache.invalidateQueries({ queryKey: ["my-vendors"] });
            Alert.alert(t("delivery_saved"), enabled ? t("delivery_on",{distance:(distance/1000).toFixed(1)}) : "Pickup orders only");
        }
        catch (error) {
            Alert.alert(t("couldnt_update"), errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    }
    return <Card style={{ marginTop: 13, backgroundColor: colors.cardAlt, borderColor: colors.lineStrong }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 15 }}>{t("offer_delivery")}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 17 }}>{t("delivery_note")}</Text>
      </View>
    </View>
    <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}><Chip label={t("pickup_only")} active={!enabled} onPress={() => setEnabled(false)} /><Chip label={t("delivery")} active={enabled} onPress={() => setEnabled(true)} /></View>
    {enabled && <View style={{ marginTop: 14 }}><Field label={t("delivery_fee_label")} value={fee} onChangeText={setFee} keyboardType="numeric"/><Field label={t("max_delivery_distance")} value={radius} onChangeText={setRadius} keyboardType="numeric"/></View>}
    <View style={{ marginTop: 10 }}><Button title={busy ? t("saving") : t("save_order_settings")} onPress={() => void save()} disabled={busy}/></View>
  </Card>;
}
export function CustomerOrderHistory() {
    const language = useLanguage(state => state.language);
    const t = useLanguage(state => state.t);
    const [tracked,setTracked] = useState(null);
    const userId=useAuth(state=>state.user?.id);
    const [changing,setChanging]=useState(false);
    const changingRef=useRef(false);
    const cache = useQueryClient();
    const orders = useQuery({ queryKey: ["my-orders",userId], enabled:!!userId,
        queryFn: async ({signal}) => (await api.get("/orders/mine", { params: { limit: 30 }, signal })).data, refetchInterval: 20_000 });
    async function changeVisibility(order) {
        if(changingRef.current || useAuth.getState().user?.id!==userId)return;
        changingRef.current=true;setChanging(true);
        try{
            await api.put("/orders/mine/"+encodeURIComponent(order.id)+"/visibility",{hidden:true,permanent:true});
            if(useAuth.getState().user?.id===userId)
                await cache.invalidateQueries({queryKey:["my-orders",userId]});
        }catch(error){if(useAuth.getState().user?.id===userId)Alert.alert(t("couldnt_update"),errorMessage(error));}
        finally{changingRef.current=false;setChanging(false);}
    }
    async function cancel(order) {
        try {
            await api.post(`/orders/${order.id}/cancel`);
            await cache.invalidateQueries({ queryKey: ["my-orders"] });
        }
        catch (error) {
            Alert.alert(t("order_cant_be_cancelled"), errorMessage(error));
        }
    }
    return <View style={{ marginTop: 16 }}><Reveal><Heading title={t("my_orders")} subtitle={t("my_orders_subtitle")}/></Reveal>
    {orders.isLoading ? <Loading label={t("loading_orders")}/> : orders.isError ? <Notice text={errorMessage(orders.error)} onRetry={() => orders.refetch()}/> : orders.data?.length ? orders.data.map((order, index) => <Reveal key={order.id} index={Math.min(index + 1, 6)}><Card style={{ marginTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <Text style={{ flex: 1, color: colors.ink, fontWeight: "900", fontSize: 16, letterSpacing: -0.2 }} numberOfLines={1}>{order.vendor_name}</Text>
        <Pill text={orderState(t,order.status)} positive={["accepted", "preparing", "ready", "completed"].includes(order.status)}/>
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>#{order.id.slice(0, 8)} · {order.fulfillment_type === "delivery" ? t("cash_on_delivery_short") : t("pickup_pay")}</Text>
      {order.delivery_address ? <Text style={{ color: colors.inkSoft, marginTop: 5, fontSize: 13 }}>{t("deliver_to",{address:order.delivery_address})}</Text> : null}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.line, marginTop: 10, paddingTop: 9 }}><Text style={{ color: colors.inkSoft, lineHeight: 21, fontSize: 13.5 }}>{order.items.map((item) => `${item.quantity} × ${item.item_name}`).join("\n")}</Text></View>
      <Text style={{ color: colors.primary, fontWeight: "900", marginTop: 9 }}>{t("order_total",{total:amount(language,order.total)})}{Number(order.delivery_fee) > 0 ?  " · " + t("delivery_fee_short",{fee:amount(language,order.delivery_fee)}) : ""}</Text>
      {Number(order.discount)>0&&<Text style={{color:colors.ink,fontWeight:"700",marginTop:5}}>{t("offer_discount")}: −₹{amount(language,order.discount)}</Text>}
      {order.fulfillment_type === "delivery" && !finishedDelivery(order.status) && <View style={{marginTop:9,gap:8}}>
        <Button icon="⌖" title={tracked===order.id?t("hide_delivery_map"):t("track_delivery")} secondary onPress={()=>setTracked(tracked===order.id?null:order.id)}/>
        {tracked===order.id && <CustomerDeliveryTracker key={order.id} orderId={order.id}/>}
      </View>}
      {finishedDelivery(order.status)&&<View style={{marginTop:9}}><Button title={t("remove_order_from_list")} secondary disabled={changing} onPress={()=>{
        Alert.alert(t("remove_order_from_list"),t("order_remove_permanent_confirm"),[
          {text:t("cancel"),style:"cancel"},
          {text:t("remove"),style:"destructive",onPress:()=>void changeVisibility(order)},
        ]);
      }}/></View>}
      {order.status === "placed" && <View style={{ marginTop: 9 }}><Button icon="×" title={t("cancel_order")} secondary onPress={() => void cancel(order)}/></View>}
    </Card></Reveal>) : <Notice text={t("your_orders_empty")}/>}
  </View>;
}
export function VendorOrdersPanel({ vendorId }) {
    const language = useLanguage(state => state.language);
    const t = useLanguage(state => state.t);
    const cache = useQueryClient();
    const orders = useQuery({ queryKey: ["vendor-orders", vendorId], queryFn: async () => (await api.get(`/orders/vendors/${vendorId}`, { params: { limit: 50 } })).data, refetchInterval: 20_000 });
    const [busyOrder, setBusyOrder] = useState(null);
    const advance = {
        placed: { next: "accepted", label: t("accept_order") }, accepted: { next: "preparing", label: t("start_preparing") },
        preparing: { next: "ready", label: t("mark_ready") }, ready: { next: "completed", label: t("complete_order") },
        completed: { next: null, label: t("completed") }, rejected: { next: null, label: t("rejected") }, cancelled: { next: null, label: t("cancelled") },
    };
    async function update(order, next) {
        setBusyOrder(order.id);
        try {
            await api.patch(`/orders/${order.id}/status`, { status: next });
            await cache.invalidateQueries({ queryKey: ["vendor-orders", vendorId] });
        }
        catch (error) {
            Alert.alert(t("couldnt_update"), errorMessage(error));
        }
        finally {
            setBusyOrder(null);
        }
    }
    return <View style={{ marginTop: 18, gap: 8 }}><Reveal><Heading title={t("vendor_orders")} subtitle={t("vendor_orders_subtitle")}/></Reveal>
    {orders.isLoading ? <Loading label={t("loading_incoming")}/> : orders.isError ? <Notice text={errorMessage(orders.error)} onRetry={() => orders.refetch()}/> : orders.data?.length ? orders.data.map((order, index) => {
            const action = advance[order.status];
            return <Reveal key={order.id} index={Math.min(index + 1, 6)}><Card style={{ backgroundColor: colors.cardAlt, marginTop: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <Text style={{ flex: 1, color: colors.ink, fontWeight: "900", fontSize: 16 }}>{t("order_id",{id:order.id.slice(0,8)})}</Text>
          <Pill text={orderState(t,order.status)} positive={["accepted", "preparing", "ready", "completed"].includes(order.status)}/>
        </View>
        <Text style={{ color: colors.muted, marginTop: 7, fontSize: 12.5 }}>{t("order_from",{name:order.customer_name,type:deliveryType(t,order.fulfillment_type),payment:orderPayment(t,order.payment_method)})}</Text>
        {order.delivery_address ? <Text style={{ color: colors.inkSoft, marginTop: 6, fontWeight: "700", fontSize: 13 }}>{t("deliver_to",{address:order.delivery_address})}</Text> : null}
        <View style={{ borderTopWidth: 1, borderTopColor: colors.line, marginTop: 10, paddingTop: 9 }}><Text style={{ color: colors.inkSoft, lineHeight: 22, fontSize: 13.5 }}>{order.items.map((item) => `${item.quantity} × ${item.item_name}`).join("\n")}</Text></View>
        {order.customer_note ? <Text style={{ color: colors.muted, marginTop: 6, fontSize: 12.5 }}>{t("customer_note",{note:order.customer_note})}</Text> : null}
        <Text style={{ color: colors.primary, fontWeight: "900", marginVertical: 10, fontSize: 16 }}>{t("order_amount",{total:amount(language,order.total)})}</Text>
        {action.next && <Button title={busyOrder === order.id ? t("updating") : order.status === "preparing" && order.fulfillment_type === "delivery" ? t("ready_for_delivery") : action.label} onPress={() => void update(order, action.next)} disabled={busyOrder === order.id}/>}
        {order.status === "placed" && <View style={{ marginTop: 7 }}><Button title={t("reject_order")} secondary onPress={() => void update(order, "rejected")} disabled={busyOrder === order.id}/></View>}
      </Card></Reveal>;
        }) : <Notice text={t("no_orders_yet")}/>}
  </View>;
}
