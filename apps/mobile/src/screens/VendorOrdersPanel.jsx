import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { Button, Card, Chip, Field, Heading, Loading, Notice, Pill, Reveal } from "../components/UI";
import { colors } from "../theme";
export function VendorDeliverySettings({ vendor }) {
    const cache = useQueryClient();
    const [enabled, setEnabled] = useState(vendor.delivery_enabled ?? false);
    const [fee, setFee] = useState(String(vendor.delivery_fee ?? 0));
    const [radius, setRadius] = useState(String(vendor.delivery_radius_m ?? 3000));
    const [busy, setBusy] = useState(false);
    async function save() {
        const amount = Number(fee);
        const distance = Number(radius);
        if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(distance) || distance < 250 || distance > 25_000) {
            Alert.alert("Check delivery details", "Enter a non-negative fee and a radius between 250 and 25,000 metres.");
            return;
        }
        setBusy(true);
        try {
            await api.patch(`/vendors/${vendor.id}/ordering-settings`, { delivery_enabled: enabled, delivery_fee: amount, delivery_radius_m: distance });
            await cache.invalidateQueries({ queryKey: ["my-vendors"] });
            Alert.alert("Delivery settings saved", enabled ? `Delivery on · up to ${(distance / 1000).toFixed(1)} km` : "Pickup orders only");
        }
        catch (error) {
            Alert.alert("Couldn't save delivery settings", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    }
    return <Card style={{ marginTop: 13, backgroundColor: colors.cardAlt, borderColor: colors.lineStrong }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 15 }}>Offer delivery</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 17 }}>Orders are delivered by your own staff or courier.</Text>
      </View>
    </View>
    <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}><Chip label="Pickup only" active={!enabled} onPress={() => setEnabled(false)} /><Chip label="Delivery" active={enabled} onPress={() => setEnabled(true)} /></View>
    {enabled && <View style={{ marginTop: 14 }}><Field label="Delivery fee (₹)" value={fee} onChangeText={setFee} keyboardType="numeric"/><Field label="Maximum delivery distance (metres)" value={radius} onChangeText={setRadius} keyboardType="numeric"/></View>}
    <View style={{ marginTop: 10 }}><Button title={busy ? "Saving…" : "Save order settings"} onPress={() => void save()} disabled={busy}/></View>
  </Card>;
}
export function CustomerOrderHistory() {
    const cache = useQueryClient();
    const orders = useQuery({ queryKey: ["my-orders"], queryFn: async () => (await api.get("/orders/mine", { params: { limit: 30 } })).data, refetchInterval: 20_000 });
    async function cancel(order) {
        try {
            await api.post(`/orders/${order.id}/cancel`);
            await cache.invalidateQueries({ queryKey: ["my-orders"] });
        }
        catch (error) {
            Alert.alert("Couldn't cancel order", errorMessage(error));
        }
    }
    return <View style={{ marginTop: 16 }}><Reveal><Heading title="My food orders" subtitle="Track pickup and delivery updates"/></Reveal>
    {orders.isLoading ? <Loading label="Loading your orders…"/> : orders.isError ? <Notice text={errorMessage(orders.error)} onRetry={() => orders.refetch()}/> : orders.data?.length ? orders.data.map((order, index) => <Reveal key={order.id} index={Math.min(index + 1, 6)}><Card style={{ marginTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <Text style={{ flex: 1, color: colors.ink, fontWeight: "900", fontSize: 16, letterSpacing: -0.2 }} numberOfLines={1}>{order.vendor_name}</Text>
        <Pill text={order.status} positive={["accepted", "preparing", "ready", "completed"].includes(order.status)}/>
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>#{order.id.slice(0, 8)} · {order.fulfillment_type === "delivery" ? "Cash on delivery" : "Pickup · pay at vendor"}</Text>
      {order.delivery_address ? <Text style={{ color: colors.inkSoft, marginTop: 5, fontSize: 13 }}>Deliver to: {order.delivery_address}</Text> : null}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.line, marginTop: 10, paddingTop: 9 }}><Text style={{ color: colors.inkSoft, lineHeight: 21, fontSize: 13.5 }}>{order.items.map((item) => `${item.quantity} × ${item.item_name}`).join("\n")}</Text></View>
      <Text style={{ color: colors.primary, fontWeight: "900", marginTop: 9 }}>Total ₹{Number(order.total).toFixed(0)}{Number(order.delivery_fee) > 0 ? ` · delivery ₹${Number(order.delivery_fee).toFixed(0)}` : ""}</Text>
      {order.status === "placed" && <View style={{ marginTop: 9 }}><Button title="Cancel order" secondary onPress={() => void cancel(order)}/></View>}
    </Card></Reveal>) : <Notice text="Your orders will appear here after checkout."/>}
  </View>;
}
export function VendorOrdersPanel({ vendorId }) {
    const cache = useQueryClient();
    const orders = useQuery({ queryKey: ["vendor-orders", vendorId], queryFn: async () => (await api.get(`/orders/vendors/${vendorId}`, { params: { limit: 50 } })).data, refetchInterval: 20_000 });
    const [busyOrder, setBusyOrder] = useState(null);
    const advance = {
        placed: { next: "accepted", label: "Accept order" }, accepted: { next: "preparing", label: "Start preparing" },
        preparing: { next: "ready", label: "Mark ready for pickup" }, ready: { next: "completed", label: "Complete order" },
        completed: { next: null, label: "Completed" }, rejected: { next: null, label: "Rejected" }, cancelled: { next: null, label: "Cancelled" },
    };
    async function update(order, next) {
        setBusyOrder(order.id);
        try {
            await api.patch(`/orders/${order.id}/status`, { status: next });
            await cache.invalidateQueries({ queryKey: ["vendor-orders", vendorId] });
        }
        catch (error) {
            Alert.alert("Couldn't update this order", errorMessage(error));
        }
        finally {
            setBusyOrder(null);
        }
    }
    return <View style={{ marginTop: 18, gap: 8 }}><Reveal><Heading title="Restaurant orders" subtitle="Accept orders and update pickup status"/></Reveal>
    {orders.isLoading ? <Loading label="Loading incoming orders…"/> : orders.isError ? <Notice text={errorMessage(orders.error)} onRetry={() => orders.refetch()}/> : orders.data?.length ? orders.data.map((order, index) => {
            const action = advance[order.status];
            return <Reveal key={order.id} index={Math.min(index + 1, 6)}><Card style={{ backgroundColor: colors.cardAlt, marginTop: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <Text style={{ flex: 1, color: colors.ink, fontWeight: "900", fontSize: 16 }}>Order #{order.id.slice(0, 8)}</Text>
          <Pill text={order.status} positive={["accepted", "preparing", "ready", "completed"].includes(order.status)}/>
        </View>
        <Text style={{ color: colors.muted, marginTop: 7, fontSize: 12.5 }}>From {order.customer_name} · {order.fulfillment_type} · {order.payment_method.replaceAll("_", " ")}</Text>
        {order.delivery_address ? <Text style={{ color: colors.inkSoft, marginTop: 6, fontWeight: "700", fontSize: 13 }}>Deliver to: {order.delivery_address}</Text> : null}
        <View style={{ borderTopWidth: 1, borderTopColor: colors.line, marginTop: 10, paddingTop: 9 }}><Text style={{ color: colors.inkSoft, lineHeight: 22, fontSize: 13.5 }}>{order.items.map((item) => `${item.quantity} × ${item.item_name}`).join("\n")}</Text></View>
        {order.customer_note ? <Text style={{ color: colors.muted, marginTop: 6, fontSize: 12.5 }}>Note: {order.customer_note}</Text> : null}
        <Text style={{ color: colors.primary, fontWeight: "900", marginVertical: 10, fontSize: 16 }}>₹{Number(order.total).toFixed(0)}</Text>
        {action.next && <Button title={busyOrder === order.id ? "Updating…" : order.status === "preparing" && order.fulfillment_type === "delivery" ? "Ready for delivery handoff" : action.label} onPress={() => void update(order, action.next)} disabled={busyOrder === order.id}/>}
        {order.status === "placed" && <View style={{ marginTop: 7 }}><Button title="Reject order" secondary onPress={() => void update(order, "rejected")} disabled={busyOrder === order.id}/></View>}
      </Card></Reveal>;
        }) : <Notice text="New customer orders will appear here while your stall is open."/>}
  </View>;
}
