import { useCallback, useEffect, useState } from "react";
import { authenticatedFetch } from "./auth";

type ManagedVendor = {
  id: string;
  name: string;
  status: string;
  delivery_enabled: boolean;
  delivery_fee: number;
  delivery_radius_m: number;
  currency: string;
};

type VendorOrder = {
  id: string;
  vendor_id: string;
  vendor_name: string;
  customer_name: string;
  status: string;
  fulfillment_type: "pickup" | "delivery";
  payment_method: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  delivery_address: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  customer_note: string | null;
  created_at: string;
  items: Array<{ item_name: string; unit_price: number; quantity: number; line_total: number }>;
};

const STATUS_FILTERS: ReadonlyArray<{ key: "new" | "active" | "completed" | "rejected"; label: string; statuses: readonly string[] }> = [
  { key: "new", label: "New", statuses: ["placed"] },
  { key: "active", label: "In progress", statuses: ["accepted", "preparing", "ready"] },
  { key: "completed", label: "Completed", statuses: ["completed"] },
  { key: "rejected", label: "Rejected", statuses: ["rejected", "cancelled"] },
];

const AVAILABILITY_OPTIONS = ["open", "closed", "temporarily_closed", "sold_out"] as const;

const NEXT_ACTION: Record<string, { label: string; next: string }> = {
  placed: { label: "Accept order", next: "accepted" },
  accepted: { label: "Start preparing", next: "preparing" },
  preparing: { label: "Mark ready", next: "ready" },
  ready: { label: "Mark completed", next: "completed" },
};

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function VendorDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [vendors, setVendors] = useState<ManagedVendor[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [orders, setOrders] = useState<VendorOrder[] | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyOrderId, setBusyOrderId] = useState("");
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]["key"]>("new");
  const [availability, setAvailability] = useState("location_unknown");
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [deliveryRadius, setDeliveryRadius] = useState("3000");
  const [settingsState, setSettingsState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const selected = vendors?.find((vendor) => vendor.id === selectedId) ?? null;

  const loadOrders = useCallback(async (vendorId: string) => {
    try {
      const response = await authenticatedFetch(`/orders/vendors/${vendorId}?limit=50`);
      if (!response.ok) throw new Error("Couldn't load the orders for this vendor.");
      setOrders(await response.json() as VendorOrder[]);
      setError("");
    } catch (reason) {
      setOrders([]);
      setError(reason instanceof Error ? reason.message : "Couldn't load orders.");
    }
  }, []);

  function syncVendorState(vendor: ManagedVendor) {
    setAvailability(vendor.status);
    setDeliveryEnabled(vendor.delivery_enabled);
    setDeliveryFee(String(Number(vendor.delivery_fee)));
    setDeliveryRadius(String(vendor.delivery_radius_m));
    setSettingsState("idle");
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setVendors(null);
    setOrders(null);
    setError("");
    setActionError("");
    void (async () => {
      try {
        const response = await authenticatedFetch("/vendors/mine");
        if (!response.ok) throw new Error("Couldn't load your vendor profiles.");
        const rows = await response.json() as ManagedVendor[];
        if (cancelled) return;
        setVendors(rows);
        const first = rows[0];
        if (first) {
          setSelectedId(first.id);
          syncVendorState(first);
          void loadOrders(first.id);
        }
      } catch (reason) {
        if (!cancelled) {
          setVendors([]);
          setError(reason instanceof Error ? reason.message : "Couldn't load your vendor profiles.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [open, loadOrders]);

  useEffect(() => {
    if (!open || !selectedId) return;
    const timer = window.setInterval(() => { void loadOrders(selectedId); }, 20_000);
    return () => window.clearInterval(timer);
  }, [open, selectedId, loadOrders]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  function switchVendor(vendorId: string) {
    const vendor = vendors?.find((row) => row.id === vendorId);
    if (!vendor) return;
    setSelectedId(vendor.id);
    syncVendorState(vendor);
    setOrders(null);
    void loadOrders(vendor.id);
  }

  async function updateStatus(order: VendorOrder, next: string) {
    setBusyOrderId(order.id);
    setActionError("");
    try {
      const response = await authenticatedFetch(`/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.detail?.message || "The order status change was rejected.");
      }
      setOrders((previous) => previous?.map((row) => row.id === order.id ? { ...row, status: next } : row) ?? previous);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Couldn't update the order.");
      if (selectedId) void loadOrders(selectedId);
    } finally {
      setBusyOrderId("");
    }
  }

  async function saveAvailability(next: string) {
    if (!selected || availabilityBusy) return;
    const previous = availability;
    setAvailability(next);
    setAvailabilityBusy(true);
    try {
      const response = await authenticatedFetch(`/vendors/${selected.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) throw new Error("rejected");
      setVendors((rows) => rows?.map((row) => row.id === selected.id ? { ...row, status: next } : row) ?? rows);
    } catch {
      setAvailability(previous);
      setActionError("Couldn't update availability. Please try again.");
    } finally {
      setAvailabilityBusy(false);
    }
  }

  async function saveSettings() {
    if (!selected) return;
    const fee = Number(deliveryFee);
    const radius = Math.round(Number(deliveryRadius));
    if (!Number.isFinite(fee) || fee < 0 || !Number.isFinite(radius) || radius < 250 || radius > 25_000) {
      setSettingsState("error");
      return;
    }
    setSettingsState("saving");
    try {
      const response = await authenticatedFetch(`/vendors/${selected.id}/ordering-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delivery_enabled: deliveryEnabled, delivery_fee: fee, delivery_radius_m: radius }),
      });
      if (!response.ok) throw new Error("rejected");
      setVendors((rows) => rows?.map((row) => row.id === selected.id
        ? { ...row, delivery_enabled: deliveryEnabled, delivery_fee: fee, delivery_radius_m: radius } : row) ?? rows);
      setSettingsState("saved");
    } catch {
      setSettingsState("error");
    }
  }

  if (!open) return null;

  const filtered = (orders ?? []).filter((order) =>
    STATUS_FILTERS.find((entry) => entry.key === filter)?.statuses.includes(order.status));
  const counts = Object.fromEntries(STATUS_FILTERS.map((entry) =>
    [entry.key, (orders ?? []).filter((order) => entry.statuses.includes(order.status)).length]));

  return (
    <div className="modal-backdrop order-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="order-modal vendor-dashboard" role="dialog" aria-modal="true" aria-label="Vendor dashboard">
        <button className="modal-close" onClick={onClose} aria-label="Close vendor dashboard">×</button>
        <span className="eyebrow">VENDOR DASHBOARD</span>
        <h2>{vendors?.length ? selected?.name ?? "Your stall" : "Your stall"}</h2>

        {vendors === null && <div className="modal-loading"><div className="spinner" /><b>Setting up your dashboard…</b></div>}

        {vendors !== null && vendors.length === 0 && (
          <div className="menu-empty" style={{ marginTop: 14 }}>
            No vendor profile is linked to this account yet. Create your vendor profile from the Android app, then sign in here to manage incoming orders.
          </div>
        )}

        {vendors !== null && vendors.length > 0 && selected && (
          <>
            {vendors.length > 1 && (
              <div className="vendor-toolbar">
                <label className="vendor-select-label">Stall
                  <select value={selectedId} onChange={(event) => switchVendor(event.target.value)}>
                    {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
                  </select>
                </label>
              </div>
            )}

            <div className="vendor-toolbar">
              <label className="availability-label">Availability
                <select value={availability} disabled={availabilityBusy} onChange={(event) => void saveAvailability(event.target.value)}>
                  {AVAILABILITY_OPTIONS.map((option) => <option key={option} value={option}>{titleCase(option)}</option>)}
                </select>
              </label>
              <span className="availability-hint">Customers see this on your profile.</span>
            </div>

            <div className="order-filters" role="tablist" aria-label="Order filters">
              {STATUS_FILTERS.map((entry) => (
                <button key={entry.key} className={filter === entry.key ? "active" : ""} onClick={() => setFilter(entry.key)}>
                  {entry.label}<b>{counts[entry.key] ?? 0}</b>
                </button>
              ))}
            </div>

            {actionError && <div className="auth-error" role="alert">{actionError}</div>}
            {error && <div className="auth-error" role="alert">{error}</div>}

            {orders === null && <div className="modal-loading"><div className="spinner" /><b>Loading orders…</b></div>}

            {orders !== null && filtered.length === 0 && (
              <div className="menu-empty">
                {filter === "new" ? "No new orders right now. New pickup and delivery orders land here." : "Nothing under this filter."}
              </div>
            )}

            {filtered.map((order) => {
              const action = NEXT_ACTION[order.status];
              return (
                <article className="vendor-order-card" key={order.id}>
                  <div className="vendor-order-head">
                    <b>{order.customer_name} · ₹{Number(order.total).toFixed(0)}</b>
                    <small>#{order.id.slice(0, 8)} · {new Date(order.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
                  </div>
                  <div className="vendor-order-lines">
                    {order.items.map((line, index) => (
                      <div key={`${line.item_name}-${index}`}><span>{line.quantity} × {line.item_name}</span><b>₹{Number(line.line_total).toFixed(0)}</b></div>
                    ))}
                  </div>
                  <div className="vendor-order-meta">
                    {order.fulfillment_type === "delivery"
                      ? <>Delivery · cash on delivery{order.delivery_address ? <> — {order.delivery_address}</> : null}</>
                      : "Pickup · paid at the stall"}
                    {order.customer_note && <><br />Note: “{order.customer_note}”</>}
                  </div>
                  {(action || order.status === "placed") && (
                    <div className="order-action-row">
                      {action && order.status !== "placed" && (
                        <button className="primary-action" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, action.next)}>
                          {busyOrderId === order.id ? "Updating…" : action.label}
                        </button>
                      )}
                      {order.status === "placed" && (
                        <>
                          <button className="primary-action" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, "accepted")}>
                            {busyOrderId === order.id ? "Updating…" : "Accept order"}
                          </button>
                          <button className="danger-action" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, "rejected")}>
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            <div className="dash-settings">
              <h3>Delivery settings</h3>
              <label className="dash-check">
                <input type="checkbox" checked={deliveryEnabled} onChange={(event) => { setDeliveryEnabled(event.target.checked); setSettingsState("idle"); }} />
                Offer delivery to customers
              </label>
              <div className="dash-settings-row">
                <label>Delivery fee (₹)
                  <input type="number" min={0} max={9999} step={1} value={deliveryFee} onChange={(event) => { setDeliveryFee(event.target.value); setSettingsState("idle"); }} />
                </label>
                <label>Radius (meters, 250–25000)
                  <input type="number" min={250} max={25000} step={50} value={deliveryRadius} onChange={(event) => { setDeliveryRadius(event.target.value); setSettingsState("idle"); }} />
                </label>
                <button className="dash-save" disabled={settingsState === "saving"} onClick={() => void saveSettings()}>
                  {settingsState === "saving" ? "Saving…" : "Save settings"}
                </button>
              </div>
              {settingsState === "saved" && <span className="dash-saved">Delivery settings saved.</span>}
              {settingsState === "error" && <span className="dash-error">Check the fee and radius values, then try again.</span>}
              <small className="availability-hint">Delivery customers pay cash on delivery; the API checks their address against this radius.</small>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
