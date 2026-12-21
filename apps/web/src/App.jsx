import {version as webVersion} from "../package.json";
import NavIcon from "./NavIcon";
import "./NavIcon.css";
import {LanguageSelector, useLanguage, enumLabel} from "./i18n";
import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { authenticatedFetch, clearSession, getSession, saveSession, signOut } from "./auth";
import { API_BASE_URL } from "./apiBaseUrl";
import VendorDashboard from "./VendorDashboard";
import WebAccount from "./WebAccount";
import HeaderProfileButton from "./HeaderProfileButton";
import WebDriverDeliveries from "./WebDriverDeliveries";
import WebFavoriteButton from "./WebFavoriteButton";
import {CustomerFreshBatches} from "./FreshBatches";
import {useShopOffer,eligibleOffer} from "./ShopOffers";
import CheckoutOffers from "./CheckoutOffers";
import WebVendorReviews from "./WebVendorReviews";
import HotNowFeed from "./HotNowFeed";
import FoodTrail from "./FoodTrail";
import MapView from "./MapView";
import {DeliveryTrackingAction} from "./DeliveryTracking";
import VendorLocationMap from "./VendorLocationMap";
import {checkoutErrorKey, deliveryAvailability, deliveryOrderFields} from "./checkout.mjs";
const API = API_BASE_URL;
const foodTagLabels = ["web_dosa","web_biryani","web_chaat","web_tea","web_idli","web_parotta","web_tiffin"];
const foodTags = ["Dosa", "Biryani", "Chaat", "Tea & coffee", "Idli", "Parotta", "Tiffin", "Under ₹50"];
function distance(value, t, locale) {
    if (value == null)
        return t("location_not_shared");
    return value < 1000 ? t("m_away", {distance:Math.round(value).toLocaleString(locale)}) : t("km_away", {distance:(value/1000).toLocaleString(locale,{maximumFractionDigits:1})});
}
function freshLabel(type, updatedAt, t) {
    if (!updatedAt)
        return t("location_unavailable");
    if (type === "scheduled")
        return t("scheduled_location");
    if (type === "fixed")
        return t("fixed_location");
    const mins = Math.max(0, Math.floor((Date.now() - new Date(updatedAt).getTime()) / 60_000));
    if (mins < 60)
        return t("live_updated_min_ago", {minutes:mins});
    return t("hours_ago", {hours:Math.floor(mins/60)});
}

export default function App() {
    const {t, locale, message} = useLanguage();
    const money = value => Number(value).toLocaleString(locale,{style:"currency",currency:"INR",maximumFractionDigits:2,minimumFractionDigits:0});
    const [query, setQuery] = useState("");
    const [submittedQuery, setSubmittedQuery] = useState("");
    const [position, setPosition] = useState(null);
    const [locationLabel, setLocationLabel] = useState("choose_location");
    const [manualLocation, setManualLocation] = useState(false);
    const [latText, setLatText] = useState("");
    const [lngText, setLngText] = useState("");
    const [maxPrice, setMaxPrice] = useState("");
    const [openOnly, setOpenOnly] = useState(false);
    const [category, setCategory] = useState("");
    const [results, setResults] = useState([]);
    const [nearby, setNearby] = useState([]);
    const [activeVendor, setActiveVendor] = useState(null);
    const [detailLocation, setDetailLocation] = useState(null);
    const [locationSync, setLocationSync] = useState("loading");
    const [menu, setMenu] = useState([]);
    const [ratings, setRatings] = useState(null);
    const [busy, setBusy] = useState(false);
    const [detailBusy, setDetailBusy] = useState(false);
    const [error, setError] = useState("");
    const [detailError, setDetailError] = useState("");
    const [account, setAccount] = useState(() => getSession()?.user ?? null);
    const [profileOpen, setProfileOpen] = useState(false);
    const [driverOpen, setDriverOpen] = useState(false);
    const [driverEntry, setDriverEntry] = useState(null);
    const driverShops = driverEntry?.userId === account?.id ? driverEntry?.shops : null;
    const [verifiedAdminId,setVerifiedAdminId] = useState(null);
    const isAdmin = Boolean(account?.id && account.id === verifiedAdminId && account.platform_role === "admin");
    const [cart, setCart] = useState(() => { try {
        return JSON.parse(sessionStorage.getItem("namma-cart") || "null") ?? { vendorId: "", vendorName: "", items: [] };
    }
    catch {
        return { vendorId: "", vendorName: "", items: [] };
    } });
    const [cartOpen, setCartOpen] = useState(false);
    const [cartBusy, setCartBusy] = useState(false);
    const orderSubmission=useRef(false), ordersRequest=useRef(0), deliveryRequest=useRef(0);
    const [orderError, setOrderError] = useState("");
    const [orderNote, setOrderNote] = useState("");
    const [ordersLoading, setOrdersLoading] = useState(false);
    const [latestOrder, setLatestOrder] = useState(null);
    const [myOrders, setMyOrders] = useState(null);
    const [orderVisibilityBusy, setOrderVisibilityBusy] = useState(false);
    const orderVisibilityLock = useRef(false);
    const [ordersOpen, setOrdersOpen] = useState(false);
    const [dashOpen, setDashOpen] = useState(false);
    const [fulfillmentType, setFulfillmentType] = useState(() => sessionStorage.getItem("namma-fulfillment") === "delivery" ? "delivery" : "pickup");
    const [deliveryAddress, setDeliveryAddress] = useState(() => sessionStorage.getItem("namma-delivery-address") || "");
    const [deliveryLatitude, setDeliveryLatitude] = useState(() => sessionStorage.getItem("namma-delivery-latitude") || "");
    const [deliveryLongitude, setDeliveryLongitude] = useState(() => sessionStorage.getItem("namma-delivery-longitude") || "");
    const [activeTab, setActiveTab] = useState("nearby"); // nearby, hot-now, map
    const discoveryRequest = useRef(0);
    const vendorRequest = useRef(0);
    const showResults = submittedQuery.trim().length >= 2;
    const visibleResults = useMemo(() => {
        if (!category)
            return results;
        const needle = category.toLocaleLowerCase();
        return results.filter((item) => `${item.menu_item_name || ""} ${item.vendor_name}`.toLocaleLowerCase().includes(needle));
    }, [results, category]);
    async function loadNearby(where, background = false) {
        const request = ++discoveryRequest.current;
        if (!background) { setBusy(true); setError(""); }
        try {
            const params = new URLSearchParams({ latitude: String(where.latitude), longitude: String(where.longitude), radius_meters: "5000", limit: "50" });
            const response = await fetch(`${API}/vendors/nearby?${params}`);
            if (!response.ok)
                throw new Error(response.status === 503 ? "error_loading" : "Couldn't load nearby vendors.");
            const data = await response.json();
            if (request === discoveryRequest.current) {
                setNearby(data);
                setError("");
            }
        }
        catch (reason) {
            if (request !== discoveryRequest.current) return;
            if (!background) setNearby([]);
            setError(reason instanceof Error ? reason.message : "error_loading");
        }
        finally {
            if (request === discoveryRequest.current) setBusy(false);
        }
    }
    async function search(nextQuery = query, nextMaxPrice = maxPrice, nextAvailability = openOnly, searchPosition = position) {
        const request = ++discoveryRequest.current;
        const value = nextQuery.trim();
        setCategory("");
        setSubmittedQuery(value);
        closeVendor();
        if (value.length < 2) {
            setResults([]);
            if (searchPosition)
                await loadNearby(searchPosition);
            else {
                setError("");
                setBusy(false);
            }
            return;
        }
        setBusy(true);
        setError("");
        try {
            const params = new URLSearchParams({ q: value, limit: "50" });
            if (searchPosition) {
                params.set("latitude", String(searchPosition.latitude));
                params.set("longitude", String(searchPosition.longitude));
            }
            if (nextMaxPrice)
                params.set("max_price", nextMaxPrice);
            if (nextAvailability)
                params.set("availability", "open");
            const response = await fetch(`${API}/discovery/search?${params}`);
            if (!response.ok)
                throw new Error("error_loading");
            const data = await response.json();
            if (request !== discoveryRequest.current) return;
            setResults(data);
        }
        catch (reason) {
            if (request !== discoveryRequest.current) return;
            setResults([]);
            setError(reason instanceof Error ? reason.message : "error_loading");
        }
        finally {
            if (request === discoveryRequest.current) setBusy(false);
        }
    }
    useEffect(() => {
        if (activeTab !== "map" || !position) return;
        const refresh = () => { if (!document.hidden) void loadNearby(position, true); };
        const timer = window.setInterval(refresh, 10000);
        return () => window.clearInterval(timer);
    }, [activeTab, position]);
    function useCurrentLocation() {
        setError("");
        if (!navigator.geolocation) {
            setError("enter_coords");
            setManualLocation(true);
            return;
        }
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            const point = { latitude: coords.latitude, longitude: coords.longitude };
            setPosition(point);
            setLatText(point.latitude.toFixed(5));
            setLngText(point.longitude.toFixed(5));
            setLocationLabel("web_current_location");
            setManualLocation(false);
            if (activeTab === "nearby" && submittedQuery)
                void search(submittedQuery, maxPrice, openOnly, point);
            else
                void loadNearby(point);
        }, () => {
            setError("permission_location_delivery");
            setManualLocation(true);
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 120000 });
    }
    function setManualCoordinates() {
        const latitude = Number(latText);
        const longitude = Number(lngText);
        if (!latText || !lngText || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            setError("web_loc_invalid");
            return;
        }
        const point = { latitude, longitude };
        setPosition(point);
        setLocationLabel(`${latitude.toFixed(3)}, ${longitude.toFixed(3)}`);
        setManualLocation(false);
        if (activeTab === "nearby" && submittedQuery)
            void search(submittedQuery, maxPrice, openOnly, point);
        else
            void loadNearby(point);
    }
    function closeVendor() {
        ++vendorRequest.current;
        setActiveVendor(null);
        setDetailBusy(false);
        setDetailError("");
    }
    async function openVendor(id) {
        const request = ++vendorRequest.current;
        setActiveVendor(null);
        setDetailLocation(null);
        setLocationSync("loading");
        setMenu([]);
        setRatings(null);
        setDetailError("");
        setDetailBusy(true);
        try {
            const [vendorResponse, menuResponse, ratingsResponse] = await Promise.all([
                fetch(`${API}/vendors/${id}`),
                fetch(`${API}/discovery/vendors/${id}/menu`),
                fetch(`${API}/discovery/vendors/${id}/ratings`),
            ]);
            if (!vendorResponse.ok)
                throw new Error("error_loading");
            const vendor = await vendorResponse.json();
            const [items, ratingData] = await Promise.all([
                menuResponse.ok ? menuResponse.json() : [],
                ratingsResponse.ok ? ratingsResponse.json() : null,
            ]);
            if (request !== vendorRequest.current) return;
            setActiveVendor(vendor);
            setMenu(items);
            setRatings(ratingData);
        }
        catch (reason) {
            if (request === vendorRequest.current)
                setDetailError(reason instanceof Error ? reason.message : "Couldn't load this vendor.");
        }
        finally {
            if (request === vendorRequest.current) setDetailBusy(false);
        }
    }
    const activeVendorId = activeVendor?.id;
    useEffect(() => {
        if (!activeVendorId) return;
        const lifetime = new AbortController();
        let next;
        async function refresh() {
            try {
                const response = await fetch(`${API}/vendors/${activeVendorId}/location`, {
                    signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(8000)]),
                    cache: "no-store",
                });
                if (!response.ok && response.status !== 404) throw new Error("location_unavailable");
                const point = response.status === 404 ? null : await response.json();
                if (lifetime.signal.aborted) return;
                setDetailLocation(point);
                setLocationSync(point ? "current" : "missing");
            } catch {
                if (lifetime.signal.aborted) return;
                setLocationSync("retrying");
            }
            next = setTimeout(refresh, 5000);
        }
        void refresh();
        return () => { lifetime.abort(); clearTimeout(next); };
    }, [activeVendorId]);
    useEffect(() => {
        if (!activeVendor && !detailBusy)
            return;
        const onKeyDown = (event) => { if (event.key === "Escape")
            closeVendor(); };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [activeVendor, detailBusy]);
    useEffect(() => {
        const vendorId = new URLSearchParams(window.location.search).get("vendor");
        if (vendorId)
            void openVendor(vendorId);
    }, []);
    useEffect(() => { sessionStorage.setItem("namma-cart", JSON.stringify(cart)); }, [cart]);
    useEffect(() => { sessionStorage.setItem("namma-fulfillment", fulfillmentType); }, [fulfillmentType]);
    useEffect(() => { sessionStorage.setItem("namma-delivery-address", deliveryAddress); }, [deliveryAddress]);
    useEffect(() => { sessionStorage.setItem("namma-delivery-latitude", deliveryLatitude); }, [deliveryLatitude]);
    useEffect(() => { sessionStorage.setItem("namma-delivery-longitude", deliveryLongitude); }, [deliveryLongitude]);
    useEffect(() => {
        if (sessionStorage.getItem("namma-open-cart") !== "1")
            return;
        sessionStorage.removeItem("namma-open-cart");
        setCartOpen(true);
        const vendorId = new URLSearchParams(window.location.search).get("vendor");
        if (vendorId)
            void openVendor(vendorId);
    }, []);
    useEffect(() => {
        const signedInId=getSession()?.user?.id;
        if(!signedInId)return;
        let active=true;
        void authenticatedFetch("/auth/me").then(async response=>{
            const user=response.ok?await response.json():null;
            const current=getSession();
            if(!active||(current&&current.user.id!==signedInId))return;
            if(current&&user?.id===signedInId){
                saveSession({...current,user});
                setAccount(user);setVerifiedAdminId(user.platform_role==="admin"?user.id:null);
            }
            else if(response.status===401||response.status===403){clearSession();setAccount(null);setVerifiedAdminId(null);}
        }).catch(()=>{});
        return ()=>{active=false;};
    }, []);
    useEffect(() => {
        const accountId=account?.id;
        if(!ordersOpen||!accountId)return;
        const controller=new AbortController();
        let pending=false;
        const timer=window.setInterval(async ()=>{
            if(pending||getSession()?.user?.id!==accountId)return;
            pending=true;
            const request=ordersRequest.current;
            try{
                const response=await authenticatedFetch("/orders/mine?limit=30",{signal:controller.signal,cache:"no-store"});
                if(!response.ok)return;
                const orders=await response.json();
                if(!controller.signal.aborted&&ordersRequest.current===request&&getSession()?.user?.id===accountId)setMyOrders(orders);
            }catch{/* Keep the last verified list until the next poll. */}
            finally{pending=false;}
        },20_000);
        return ()=>{controller.abort();window.clearInterval(timer);};
    },[ordersOpen,account?.id]);
    useEffect(() => {
        const userId=account?.id;
        if(!userId||!profileOpen){if(!userId){setDriverEntry(null);setDriverOpen(false);}return;}
        const controller=new AbortController();
        void authenticatedFetch("/vendors/driver-shops",{signal:controller.signal,cache:"no-store"}).then(async response=>{
            const rows=response.ok?await response.json():null;
            if(!controller.signal.aborted&&getSession()?.user?.id===userId)
                setDriverEntry({userId,shops:Array.isArray(rows)?rows.filter(row=>row&&typeof row.id==="string"):[]});
        }).catch(()=>{
            if(!controller.signal.aborted&&getSession()?.user?.id===userId)setDriverEntry({userId,shops:[]});
        });
        return ()=>controller.abort();
    },[account?.id,profileOpen]);
    async function handleSignOut() {
        ordersRequest.current++;deliveryRequest.current++;
        setCartOpen(false);setOrderError("");setOrderNote("");setLatestOrder(null);setMyOrders(null);
        setOrdersOpen(false);setOrdersLoading(false);
        setDeliveryAddress("");setDeliveryLatitude("");setDeliveryLongitude("");
        setDriverEntry(null);
        setDriverOpen(false);
        setVerifiedAdminId(null);
        setDashOpen(false);
        setAccount(null);
        await signOut();
    }
    function changeCart(item, vendor, difference) {
        if (cart.vendorId && cart.vendorId !== vendor.id && !window.confirm(t("web_cart_reset",{name:vendor.name})))
            return;
        setCart((previous) => {
            const base = previous.vendorId === vendor.id ? previous : { vendorId: vendor.id, vendorName: vendor.name, items: [] };
            const existing = base.items.find((line) => line.item.id === item.id);
            const quantity = (existing?.quantity ?? 0) + difference;
            const items = quantity <= 0
                ? base.items.filter((line) => line.item.id !== item.id)
                : existing
                    ? base.items.map((line) => line.item.id === item.id ? { ...line, item, quantity } : line)
                    : [...base.items, { item, quantity }];
            return { ...base, items, ...(items.length ? {} : { vendorId: "", vendorName: "" }) };
        });
    }
    const cartCount = cart.items.reduce((sum, line) => sum + line.quantity, 0);
    const cartTotal = cart.items.reduce((sum, line) => sum + Number(line.item.price) * line.quantity, 0);
    const deliveryBlocked = deliveryAvailability(activeVendor, cart.vendorId, detailLocation, locationSync);
    const deliveryFee = fulfillmentType === "delivery" && !deliveryBlocked ? Number(activeVendor?.delivery_fee ?? 0) : 0;
    const viewingCart=cartOpen&&!ordersOpen&&!latestOrder;
    const offerVendorId=viewingCart?cart.vendorId:activeVendor?.id;
    const shopOffer=useShopOffer(offerVendorId,viewingCart||!!activeVendor);
    const cartOffer=offerVendorId===cart.vendorId?shopOffer.offer:null;
    const [offerSelection,setOfferSelection]=useState(null);
    const pendingOffer=offerSelection?.vendorId===cart.vendorId?offerSelection.id:null;
    const availableOffer=eligibleOffer(cartOffer,cartTotal);
    const appliedOffer=availableOffer&&pendingOffer===cartOffer.id?cartOffer:null;
    const offerText=o=>t("offer_terms",{discount:money(o.discount_paise/100),minimum:money(o.minimum_paise/100)});
    const orderTotal = cartTotal + deliveryFee - (appliedOffer?.discount_paise??0)/100;
    const deliveryFields = deliveryOrderFields(fulfillmentType, deliveryAddress, deliveryLatitude, deliveryLongitude);
    const changeDeliveryField = (setter, value) => {
        deliveryRequest.current++;
        setter(value);
        setOrderError(previous => ["web_outside_delivery_area","add_delivery_details","permission_location_delivery"].includes(previous) ? "" : previous);
    };
    function useDeliveryLocation() {
        if (!navigator.geolocation) {
            setOrderError("permission_location_delivery");
            return;
        }
        const request=++deliveryRequest.current;
        navigator.geolocation.getCurrentPosition(({ coords }) => { if(request!==deliveryRequest.current)return;setDeliveryLatitude(coords.latitude.toFixed(6)); setDeliveryLongitude(coords.longitude.toFixed(6)); setOrderError(""); }, () => {if(request===deliveryRequest.current)setOrderError("permission_location_delivery");}, { enableHighAccuracy: true, timeout: 12_000, maximumAge: 120_000 });
    }
    async function placeOrder() {
        if (!cart.items.length || orderSubmission.current || activeVendor?.id !== cart.vendorId || activeVendor?.status !== "open") return;
        if (fulfillmentType === "delivery" && deliveryBlocked) { setOrderError(deliveryBlocked); return; }
        const accountId=getSession()?.user?.id;
        if (!accountId) {
            sessionStorage.setItem("namma-open-cart", "1");
            window.location.assign(`/login?next=${encodeURIComponent(`/?vendor=${cart.vendorId}`)}`);
            return;
        }
        if (!deliveryFields) { setOrderError("add_delivery_details"); return; }
        if(pendingOffer&&!appliedOffer){setOfferSelection(null);setOrderError("offer_changed");shopOffer.refresh();return;}
        orderSubmission.current=true;
        setCartBusy(true);
        setOrderError("");
        try {
            const response = await authenticatedFetch("/orders", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ vendor_id: cart.vendorId, fulfillment_type: fulfillmentType, ...deliveryFields, customer_note: orderNote.trim() || null, offer_id: appliedOffer?.id, items: cart.items.map(({ item, quantity }) => ({ menu_item_id: item.id, quantity })) }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok){
                if(getSession()?.user?.id===accountId && ["OFFER_CHANGED","OFFER_MINIMUM"].includes(payload?.detail?.code)){
                    setOfferSelection(null);shopOffer.refresh();throw new Error("offer_changed");
                }
                throw new Error(checkoutErrorKey(payload?.detail?.code));
            }
            if(getSession()?.user?.id!==accountId)return;
            if(!payload?.id)throw new Error("couldnt_place_order");
            setLatestOrder(payload);
            setOfferSelection(null);
            setCart({ vendorId: "", vendorName: "", items: [] });
            setOrderNote("");
            setMyOrders(null);
        }
        catch (reason) {
            if(getSession()?.user?.id===accountId)setOrderError(reason instanceof Error ? reason.message : "couldnt_place_order");
        }
        finally {
            orderSubmission.current=false;
            setCartBusy(false);
        }
    }
    async function loadMyOrders() {
        const accountId=getSession()?.user?.id;
        if (!accountId) {
            window.location.assign("/login");
            return;
        }
        const request=++ordersRequest.current;
        const isCurrent=()=>ordersRequest.current===request&&getSession()?.user?.id===accountId;
        setLatestOrder(null);
        setMyOrders(null);
        setOrdersOpen(true);
        setOrdersLoading(true);
        setOrderError("");
        try {
            const response = await authenticatedFetch("/orders/mine?limit=30",{cache:"no-store"});
            if (!response.ok)
                throw new Error("error_loading");
            const orders=await response.json();
            if(isCurrent())setMyOrders(orders);
        }
        catch (reason) {
            if(isCurrent())setOrderError(reason instanceof Error ? reason.message : "error_loading");
        }
        finally {
            if(isCurrent())setOrdersLoading(false);
        }
    }
    async function setHistoryVisibility(order) {
        const accountId=getSession()?.user?.id;
        if(!accountId||orderVisibilityLock.current)return;
        if(!window.confirm(t("order_remove_permanent_confirm")))return;
        orderVisibilityLock.current=true;
        setOrderVisibilityBusy(true);setOrderError("");
        const request=ordersRequest.current;
        try{
            const response=await authenticatedFetch("/orders/mine/"+encodeURIComponent(order.id)+"/visibility",{
                method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({hidden:true,permanent:true})
            });
            if(!response.ok)throw new Error("couldnt_update");
            if(request===ordersRequest.current&&getSession()?.user?.id===accountId)await loadMyOrders();
        }catch{
            if(request===ordersRequest.current&&getSession()?.user?.id===accountId)setOrderError("couldnt_update");
        }finally{orderVisibilityLock.current=false;setOrderVisibilityBusy(false);}
    }
    const rows = showResults ? visibleResults : nearby;
    const selectedRow = activeVendor ? rows.find((row) => ("vendor_id" in row ? row.vendor_id : row.id) === activeVendor.id) : undefined;
    const targetLatitude = detailLocation?.latitude ?? (locationSync !== "missing" ? selectedRow?.latitude : null) ?? null;
    const targetLongitude = detailLocation?.longitude ?? (locationSync !== "missing" ? selectedRow?.longitude : null) ?? null;

    // Prepare vendors for map/trending with emoji
    const vendorsForMap = useMemo(() => {
      return nearby.map(v => ({
        id: v.id,
        name: v.name,
        latitude: v.latitude,
        longitude: v.longitude,
        status: v.status,
        vendor_type: v.vendor_type,
        emoji: ["🥞", "🍛", "🥣", "🍵"][Math.abs(v.name.split("").reduce((s, c) => s + c.charCodeAt(0), 0)) % 4],
      }));
    }, [nearby]);

    const handleVendorSelect = useCallback((dish) => {
      const vendorId = dish?.vendor_id ?? dish?.id;
      if (vendorId) {
        void openVendor(vendorId, dish);
      }
    }, []);

    const headerRef = useRef(null);
    const tabNavRef = useRef(null);
    useEffect(() => {
        const header = headerRef.current;
        if (!header) return;
        const tabs = tabNavRef.current;
        const updateHeight = () => {
            const layout = header.parentElement?.style;
            layout?.setProperty("--customer-header-height", Math.ceil(header.getBoundingClientRect().height) + "px");
            if (tabs) layout?.setProperty("--customer-tabs-height", Math.ceil(tabs.getBoundingClientRect().height) + "px");
        };
        updateHeight();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(updateHeight);
        observer.observe(header);
        if (tabs) observer.observe(tabs);
        return () => observer.disconnect();
    }, []);

    return (<div className="customer-page">
      <header ref={headerRef} className="customer-header">
        <a className="brand" href="#top" aria-label={t("home")}><span className="brand-mark">N</span><span>{t("web_brand")}</span></a>
        <div className="web-account"><LanguageSelector/>{account ? <>{isAdmin && <button className="orders-link" onClick={() => setDashOpen(true)}><NavIcon name="admin"/>{t("vendor_dashboard")}</button>}<button className="orders-link" onClick={() => void loadMyOrders()}><NavIcon name="orders"/>{t("my_orders")}{cartCount ? ` · ${cartCount}` : ""}</button><HeaderProfileButton displayName={account.display_name} profileLabel={t("profile")} onOpen={() => setProfileOpen(true)}/><button className="account-button" onClick={() => void handleSignOut()}>{t("sign_out")}</button></> : <a className="account-button" href="/login"><NavIcon name="account"/>{t("sign_in")}</a>}</div>
        <button className="location-button" onClick={() => setManualLocation((value) => !value)} aria-label={t("choose_location")}><NavIcon name="nearby"/><span className="location-copy"><small>{t("location")}</small><b>{t(locationLabel)}</b></span><NavIcon name="chevron" className="chevron"/></button>
      </header>

      <div className="site-shell">
      <main id="top">
        <section className="hero">
          <div className="hero-art" aria-hidden="true"><span className="sun"></span><span className="orbit-ring"></span><span className="steam"><i></i><i></i><i></i></span><span className="plate"></span><span className="plate-inner"></span><span className="dosa dosa-one"></span><span className="dosa dosa-two"></span><span className="leaf leaf-one">✦</span><span className="leaf leaf-two">✧</span><span className="food-label label-top">{t("web_fresh")}</span><span className="food-label label-bottom">{t("web_local_favourite")}</span></div>
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot"></span> {t("food_close")}</div>
            <h1>{t("whats_cooking")}<br /><em>{t("food_close")}</em></h1>
            <p>{t("welcome_subtitle")}</p>
            <form className="search-box" onSubmit={(event) => { event.preventDefault(); void search(); }}>
              <NavIcon name="search" className="search-icon"/><input aria-label={t("search")} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("search_hint")}/><button type="submit" disabled={busy}>{busy ? t("loading") : t("find_food")}<NavIcon name="arrow"/></button>
            </form>
            <div className="hero-hints"><span>{t("find_food")}</span>{[["Masala dosa","web_masala_dosa"], ["Biryani","web_biryani"], ["Chai","web_tea"]].map(([hint,label]) => <button key={hint} onClick={() => { setQuery(hint); void search(hint); }}>{t(label)}</button>)}</div>
          </div>
        </section>

        <div className="ticker" aria-hidden="true"><div className="ticker-track">{[0, 1].map((round) => <span key={round}>{t("web_fresh")} · {t("web_local_favourite")} · {t("food_close")} ·&nbsp;</span>)}</div></div>

        {manualLocation && <section className="manual-location" aria-label={t("manual_entry")}><div><b>{t("choose_location")}</b>{error && <p role="alert">{message(error)}</p>}<span>{t("enter_coords")}</span></div><label>{t("latitude")}<input inputMode="decimal" value={latText} onChange={(event) => setLatText(event.target.value)} placeholder={t("latitude")}/></label><label>{t("longitude")}<input inputMode="decimal" value={lngText} onChange={(event) => setLngText(event.target.value)} placeholder={t("longitude")}/></label><button onClick={setManualCoordinates}>{t("location")}</button><button type="button" onClick={useCurrentLocation}>{t("use_current_location")}</button><button className="quiet-button" onClick={() => setManualLocation(false)} aria-label={t("web_close")}><NavIcon name="close"/></button></section>}

        {/* Tab Navigation */}
        <nav ref={tabNavRef} className="tab-nav" aria-label={t("home")} role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === "nearby"}
            className={`tab-btn ${activeTab === "nearby" ? "active" : ""}`}
            onClick={() => { setActiveTab("nearby"); setCategory(""); if (submittedQuery) void search(submittedQuery); else if (position) void loadNearby(position); }}
          >
            <NavIcon name="nearby" className="tab-icon"/>
            <span>{t("nearby")}</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "hot-now"}
            className={`tab-btn ${activeTab === "hot-now" ? "active" : ""}`}
            onClick={() => setActiveTab("hot-now")}
          >
            <NavIcon name="trending" className="tab-icon"/>
            <span>{t("hot_now")}</span>
            <span className="tab-pulse" aria-hidden="true" />
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "map"}
            className={`tab-btn ${activeTab === "map" ? "active" : ""}`}
            onClick={() => { setActiveTab("map"); if (position) void loadNearby(position); }}
          >
            <NavIcon name="map" className="tab-icon"/>
            <span>{t("map_google")}</span>
          </button>
          <button type="button" role="tab" aria-selected={activeTab === "trail"}
            className={`tab-btn ${activeTab === "trail" ? "active" : ""}`} onClick={() => setActiveTab("trail")}><NavIcon name="trail" className="tab-icon"/>{t("food_trail")}</button>
        </nav>

        {/* Nearby Tab */}
        {activeTab === "nearby" && (
          <section className="discovery" id="nearby">
            <div className="section-heading"><div><span className="eyebrow muted-eyebrow">{t("nearby")}</span><h2>{showResults ? t("web_results_for",{query:submittedQuery}) : t("food_close")}</h2></div><button className="gps-button" onClick={position ? () => setManualLocation((value) => !value) : useCurrentLocation}><NavIcon name="nearby"/>{position ? t("change_area") : t("use_current_location")}</button></div>
            <div className="category-row" aria-label={t("search")}>{foodTags.map((tag, index) => <button className={`food-chip ${category === tag ? "selected" : ""}`} key={tag} onClick={() => { if (tag === "Under ₹50") {
        setMaxPrice("50");
        setQuery("dosa");
        void search("dosa", "50");
    }
    else {
        setMaxPrice("");
        setQuery(tag);
        void search(tag, "");
    } }}><span className={`chip-icon icon-${index}`} aria-hidden="true"><NavIcon name={index===3?"cafe":index===7?"rupee":"food"} size={13}/></span>{tag==="Under ₹50" ? t("web_under",{amount:money(50)}) : t(foodTagLabels[index])}</button>)}</div>

            <div className="discovery-toolbar"><div><h3>{showResults ? t("nearby") : t("nearby")}</h3><span className="result-count">{busy ? t("loading") : `${rows.length.toLocaleString(locale)} ${t("places_found")}${position ? " · " + t("web_within",{distance:5}) : ""}`}</span></div><div className="filters"><label className="select-wrap"><span className="sr-only">{t("price")}</span><select value={maxPrice} onChange={(event) => { const value = event.target.value; setMaxPrice(value); if (showResults)
        void search(submittedQuery, value); }}><option value="">{t("web_any_price")}</option><option value="50">{t("web_under",{amount:money(50)})}</option><option value="100">{t("web_under",{amount:money(100)})}</option><option value="200">{t("web_under",{amount:money(200)})}</option></select><NavIcon name="chevron"/></label><button className={`filter-toggle ${openOnly ? "active" : ""}`} onClick={() => { const value = !openOnly; setOpenOnly(value); if (showResults)
        void search(submittedQuery, maxPrice, value); }}><span></span> {t("open_now")}</button></div></div>

            {error && <div className="notice error-notice"><span>!</span><div><b>{t("error_loading")}</b><p>{message(error)}</p></div><button onClick={() => showResults ? void search() : position ? void loadNearby(position) : useCurrentLocation()}>{t("retry")}</button></div>}
            {busy && <div className="vendor-grid" aria-label={t("loading")}>{[1, 2, 3].map((n) => <div className="vendor-skeleton" key={n}><div></div><span></span><span></span></div>)}</div>}
            {!busy && rows.length > 0 && <div className="vendor-grid">{rows.map((row) => {
                  const isSearch = "vendor_id" in row;
                  const id = isSearch ? row.vendor_id : row.id;
                  const name = isSearch ? row.vendor_name : row.name;
                  const kind = isSearch ? row.vendor_type : row.vendor_type;
                  const status = row.status;
                  const distanceMeters = row.distance_meters;
                  const locType = isSearch ? row.location_type : row.location_type;
                  const updatedAt = isSearch ? row.location_updated_at : row.location_updated_at;
                  const imageNumber = Math.abs(name.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 4;
                  return <article className="vendor-card" key={`${id}-${isSearch && row.result_type === "food" ? row.menu_item_id : "vendor"}`} onClick={() => void openVendor(id, row)} tabIndex={0} role="button" onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ")
                      void openVendor(id, row); }} aria-label={t("web_stall_kind") + ": " + name}>
                <div className={`card-photo photo-${imageNumber}`}><span className="photo-orbit orbit-a"></span><span className="photo-orbit orbit-b"></span><span className="photo-dish">{["🥞", "🍛", "🥣", "🍵"][imageNumber]}</span><span className="photo-caption">{enumLabel(t, kind)}</span>{row.verification_level !== "unverified" && <span className="verified-badge" title={t("verification_level")}><NavIcon name="check" size={13}/></span>}</div>
                <div className="card-body"><div className="card-title-line"><h4>{name}</h4><span className={`status-dot ${status === "open" ? "is-open" : ""}`}></span></div><div className="food-subtitle">{isSearch && row.result_type === "food" ? <><b>{row.menu_item_name}</b><span> · </span></> : null}{enumLabel(t, kind)}{distanceMeters != null ? <><span> · </span>{distance(distanceMeters,t,locale)}</> : null}</div>{(row.location_label || row.latitude != null && row.longitude != null) && <div className="vendor-location-label"><NavIcon name="nearby"/> {row.location_label || `${Number(row.latitude).toFixed(5)}, ${Number(row.longitude).toFixed(5)}`}</div>}<div className="card-meta"><span className={`status-pill ${status === "open" ? "open" : ""}`}>{status === "open" ? t("open_now") : enumLabel(t, status)}</span>{isSearch && row.price != null && <span className="price-pill">{money(row.price)}</span>}<span className="freshness">{freshLabel(locType,updatedAt,t)}</span></div><div className="card-bottom"><span className="community-note"><span>✦</span> {t("web_local_favourite")}</span><NavIcon name="external" className="card-arrow"/></div></div>
              </article>;
              })}</div>}
            {!busy && !error && rows.length === 0 && <div className="empty-state"><div className="empty-illustration" aria-hidden="true"><NavIcon name="search"/></div><h3>{showResults ? t("no_search_results") : position ? t("no_vendors_area") : t("start_search")}</h3>{(showResults || position) && <p>{t("search_hint")}</p>}<button onClick={position ? () => { setQuery("dosa"); void search("dosa"); } : useCurrentLocation}>{position ? t("search") : t("find_food")}<NavIcon name="arrow"/></button></div>}
          </section>
        )}

        {/* Hot Now Tab */}
        {activeTab === "hot-now" && (
          <HotNowFeed position={position} onVendorSelect={handleVendorSelect} onLocate={useCurrentLocation} onChooseLocation={() => setManualLocation(true)} />
        )}

        {activeTab === "trail" && <FoodTrail position={position} onLocate={useCurrentLocation}
          onChooseLocation={() => setManualLocation(true)} onVendorSelect={handleVendorSelect}/>}
        {/* Google Maps tab */}
        {activeTab === "map" && (
          <section className="map-section" id="map">
            <div className="map-header">
              <h2>{t("map")}</h2>
              <p className="map-subtitle">
                {position
                  ? `${t(locationLabel)} · ${vendorsForMap.length.toLocaleString(locale)} ${t("places_found")}`
                  : t("choose_location")}
              </p>
            </div>
            {position && error && <p role="alert">{message(error)} <button type="button" onClick={() => void loadNearby(position)}>{t("retry")}</button></p>}
            {position && (
              <MapView
                position={position}
                vendors={vendorsForMap}
                onVendorSelect={handleVendorSelect}
                style={{ height: 600 }}
              />
            )}
            {!position && (
              <div className="map-empty">
                <div className="empty-icon"><NavIcon name="map"/></div>
                <h3>{t("choose_location")}</h3><button type="button" className="gps-button" onClick={() => setManualLocation(true)}>{t("enter_coords")}</button>
                <p>{t("web_map_explore")}</p>
                <button className="gps-button" onClick={useCurrentLocation}>
                  <NavIcon name="nearby"/> {t("use_current_location")}
                </button>
              </div>
            )}
          </section>
        )}

        <section className="manifesto" id="about"><div className="manifesto-scribble" aria-hidden="true">✳</div><div><span className="eyebrow">{t("web_local_favourite")}</span><h2>{t("food_close")}</h2></div><p>{t("web_about_pitch")}</p><span className="manifesto-heart">{t("food_close")} <b>♡</b></span></section>

      </main>

      <footer className="footer"><a className="brand" href="#top"><span className="brand-mark">N</span><span>{t("web_brand")}</span></a><p>{t("food_close")}</p><div><a href="/community.html">{t("web_community")}</a><a href="/privacy.html">{t("web_privacy")}</a><a href="/terms.html">{t("web_terms")}</a></div><small>© {new Date().getFullYear()} Namma Saapadu · v{webVersion}</small></footer>

        {(activeVendor || detailBusy || detailError) && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) {
        closeVendor();
    } }}><section className="vendor-modal" role="dialog" aria-modal="true" aria-label={activeVendor ? t("vendor_profile") + ": " + activeVendor.name : t("vendor_profile")}><button className="modal-close" onClick={closeVendor} aria-label={t("web_close")}><NavIcon name="close"/></button>{detailBusy && <div className="modal-loading"><div className="spinner"></div><b>{t("loading")}</b></div>}{detailError && !detailBusy && <div className="modal-loading"><b>{message(detailError)}</b><button onClick={() => setDetailError("")}>{t("web_close")}</button></div>}{activeVendor && !detailBusy && <><div className="modal-cover"><span className="modal-food">🍲</span><span className="verified-badge">{activeVendor.verification_level === "unverified" ? t("vendor_profile") : t("community_hygiene")}</span></div><div className="modal-content"><span className={`status-pill ${activeVendor.status === "open" ? "open" : ""}`}>{activeVendor.status === "open" ? t("open_now") : enumLabel(t, activeVendor.status)}</span><h2>{activeVendor.name}</h2><span className="modal-kind">{enumLabel(t, activeVendor.vendor_type)} · {activeVendor.verification_level === "unverified" ? t("vendor_profile") : enumLabel(t, activeVendor.verification_level)}</span>{activeVendor.description && <p className="vendor-description">{activeVendor.description}</p>}<div className="rating-row">{ratings?.food_rating != null ? <div><span><NavIcon name="star"/> {ratings.food_rating.toFixed(1)}</span><small>{t("food_rating")} · {ratings.review_count.toLocaleString(locale)} {t("reviews")}</small></div> : <div><span><NavIcon name="star"/> —</span><small>{t("web_no_reviews")}</small></div>}{ratings?.community_hygiene_rating != null && <div><span>✦ {ratings.community_hygiene_rating.toFixed(1)}</span><small>{t("community_hygiene")}</small></div>}{ratings?.value_rating != null && <div><span>₹ {ratings.value_rating.toFixed(1)}</span><small>{t("value_rating")}</small></div>}</div><div className="vendor-location-card">
            <b>{t("location")}</b>
            <small role="status">{locationSync === "retrying" ? t("web_refresh_connection")
                : locationSync === "loading" ? t("checking")
                : locationSync === "missing" ? t("no_location_shared")
                : detailLocation?.freshness === "live" ? t("live_location")
                : detailLocation?.freshness === "stale" ? t("location_stale_warning")
                : detailLocation?.freshness === "scheduled" ? t("scheduled_location") : t("fixed_location")}</small>
            {targetLatitude != null && targetLongitude != null && <>
                <span>{detailLocation?.label || selectedRow?.location_label || t("location")}</span>
                <small>{Number(targetLatitude).toFixed(5)}, {Number(targetLongitude).toFixed(5)}
                    {(detailLocation?.recorded_at || selectedRow?.location_updated_at) && " · " + t("web_changed_at",{date:new Date(detailLocation?.recorded_at || selectedRow?.location_updated_at).toLocaleString(locale)})}
                    {detailLocation?.accuracy_m != null && " · "+t("gps_accuracy",{meters:detailLocation.accuracy_m})}</small>
                <VendorLocationMap key={activeVendor.id} vendorName={activeVendor.name} point={{latitude:targetLatitude, longitude:targetLongitude}}/>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${targetLatitude},${targetLongitude}`)}`} target="_blank" rel="noreferrer">{t("map_google")}</a>
            </>}
          {account && <WebFavoriteButton key={account.id+":"+activeVendor.id} userId={account.id} vendorId={activeVendor.id}/>}</div><CustomerFreshBatches key={activeVendor.id+":"+String(account?.id)} vendorId={activeVendor.id} userId={account?.id}/>{activeVendor.id===offerVendorId&&shopOffer.offer?.expires_at*1000>Date.now()&&<div className="checkout-offer-banner"><b>{t("offer_title")}</b><span>{offerText(shopOffer.offer)}</span></div>}<div className="menu-heading"><h3>{t("menu")}</h3><span>{t("prices_in_inr")}</span></div>{menu.length ? <div className="menu-list">{menu.map((entry) => <div className={`menu-row ${entry.is_available ? "" : "sold-out"}`} key={entry.id}><span className={`veg-mark ${entry.is_vegetarian ? t("vegetarian") : "nonveg"}`} aria-label={entry.is_vegetarian ? t("vegetarian") : t("web_nonveg")}></span><span className="menu-name"><b>{entry.name}{entry.is_house_special ? " ★" : ""}</b>{entry.is_house_special && <small>{t("house_special")}</small>}{entry.description && <small>{entry.description}</small>}<small>{t("prep_time",{minutes:entry.prep_time_minutes})}{entry.serving_size ? " · " + t("serving_size",{size:entry.serving_size}) : ""}</small>{!entry.is_available && <small>{t("sold_out")}</small>}</span><b className="menu-price">{money(entry.price)}</b><span className="menu-add-controls">{(cart.items.find((line) => line.item.id === entry.id)?.quantity ?? 0) > 0 ? <><button onClick={() => changeCart(entry, activeVendor, -1)} aria-label={t("remove_item") + ": " + entry.name}><NavIcon name="remove"/></button><b>{cart.items.find((line) => line.item.id === entry.id)?.quantity}</b><button onClick={() => changeCart(entry, activeVendor, 1)} aria-label={t("add_to_order") + ": " + entry.name}><NavIcon name="add"/></button></> : <button onClick={() => changeCart(entry, activeVendor, 1)} disabled={!entry.is_available}>{t("add_to_order")}</button>}</span></div>)}</div> : <div className="menu-empty">{t("menu_empty")}</div>}{cart.vendorId === activeVendor.id && cartCount > 0 && <button className="view-cart-button" onClick={() => setCartOpen(true)}>{t("web_view_cart")} · {cartCount.toLocaleString(locale)} · {money(cartTotal)}<span>{t("web_view_cart")}</span></button>}<div className="modal-actions"><a className="directions-button" href={targetLatitude != null && targetLongitude != null ? "https://www.google.com/maps/dir/?"+new URLSearchParams({api:"1",destination:targetLatitude+","+targetLongitude,...(position?{origin:position.latitude+","+position.longitude}:{})}) : "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:activeVendor.name})} target="_blank" rel="noreferrer">{t("get_directions")} <NavIcon name="external"/></a><button className="share-button" onClick={async () => { const url = `${window.location.origin}/?vendor=${activeVendor.id}`; try {
        await navigator.clipboard.writeText(url);
        window.alert(t("web_link_copied"));
    }
    catch {
        window.prompt(t("web_share"), url);
    } }}>{t("web_share")}</button></div><p className="trust-note">{t("not_official_certification")}</p><WebVendorReviews key={activeVendor.id+":"+String(account?.id)} vendorId={activeVendor.id} userId={account?.id} onReview={()=>{const id=activeVendor.id;const request=vendorRequest.current;void fetch(API+"/discovery/vendors/"+encodeURIComponent(id)+"/ratings").then(r=>r.ok?r.json():null).then(data=>{if(data&&request===vendorRequest.current)setRatings(data);}).catch(()=>{});}}/></div></>}</section></div>}

        {(cartOpen || latestOrder || ordersOpen) && <div className="modal-backdrop order-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) {
            ordersRequest.current++;
            setCartOpen(false);
            setLatestOrder(null);
            setMyOrders(null);
            setOrdersOpen(false);
            setOrderError("");
        } }}><section className="order-modal" role="dialog" aria-modal="true" aria-label={latestOrder ? t("order_placed") : ordersOpen ? t("my_orders") : t("web_cart")}><button className="modal-close" onClick={() => { ordersRequest.current++; setCartOpen(false); setLatestOrder(null); setMyOrders(null); setOrdersOpen(false); setOrderError(""); }} aria-label={t("web_close")}><NavIcon name="close"/></button>
          {latestOrder ? <><span className="eyebrow">{t("order_placed")}</span><h2>{latestOrder.vendor_name}</h2><p className="auth-subtitle">{t("web_ready_order",{id:latestOrder.id.slice(0,8)})}</p><div className="order-status-card"><b>{enumLabel(t, latestOrder.status)}</b><span>{latestOrder.fulfillment_type === "delivery" ? t("cash_on_delivery") : t("pickup_pay")}</span>{latestOrder.delivery_address && <small className="order-address">{latestOrder.delivery_address}</small>}{Number(latestOrder.discount)>0&&<small>{t("offer_discount")}: −{money(latestOrder.discount)}</small>}<strong>{money(latestOrder.total)}</strong></div><div className="order-list-lines">{latestOrder.items.map((line, index) => <div key={`${line.item_name}-${index}`}><span>{line.quantity} × {line.item_name}</span><b>{money(line.line_total)}</b></div>)}</div><DeliveryTrackingAction key={latestOrder.id} order={latestOrder}/><button className="auth-submit" onClick={() => { setLatestOrder(null); void loadMyOrders(); }}>{t("my_orders")} <NavIcon name="arrow"/></button></> : ordersOpen ? <><span className="eyebrow">{t("my_orders")}</span><h2>{t("my_orders")}</h2>{orderError && <div className="auth-error" role="alert">{message(orderError)}</div>}{ordersLoading ? <div className="modal-loading"><div className="spinner"/><b>{t("web_loading_orders")}</b></div> : myOrders?.length ? <div className="order-history">{myOrders.map((order) => <article className="order-history-card" key={order.id}><div><b>{order.vendor_name}</b><span className="status-pill" data-status={order.status}>{enumLabel(t, order.status)}</span></div><small>#{order.id.slice(0, 8)} · {new Date(order.created_at).toLocaleString(locale)}</small><div className="order-list-lines">{order.items.map((line, index) => <div key={`${line.item_name}-${index}`}><span>{line.quantity} × {line.item_name}</span><b>{money(line.line_total)}</b></div>)}</div>{Number(order.discount)>0&&<p className="checkout-offer-banner"><span>{t("offer_discount")}</span><b>−{money(order.discount)}</b></p>}<strong>{money(order.total)} · {order.fulfillment_type === "delivery" ? t("cash_on_delivery") : t("pickup_pay")}</strong>{order.delivery_address && <small className="order-address">{order.delivery_address}</small>}<DeliveryTrackingAction order={order}/>{["completed","cancelled","rejected"].includes(order.status)&&<button type="button" className="share-button order-history-visibility" disabled={orderVisibilityBusy} aria-label={t("remove_order_from_list")+": #"+order.id.slice(0,8)} onClick={()=>void setHistoryVisibility(order)}>{t("remove_order_from_list")}</button>}</article>)}</div> : <div className="menu-empty">{t("your_orders_empty")}</div>}<button className="share-button order-refresh" disabled={ordersLoading||orderVisibilityBusy} onClick={() => void loadMyOrders()}>{t("refresh")}</button></> : <><span className="eyebrow">{t("your_order")}</span><h2>{t("web_cart")}</h2><p className="auth-subtitle">{t("web_order_from",{name:cart.vendorName})}</p><CheckoutOffers offer={cartOffer} subtotal={cartTotal} selected={pendingOffer} busy={cartBusy} loading={shopOffer.loading} error={shopOffer.error} t={t} money={money} locale={locale} onRetry={shopOffer.refresh} onToggle={()=>setOfferSelection(pendingOffer?null:{vendorId:cart.vendorId,id:cartOffer.id})}/><div className="fulfillment-choice"><button className={fulfillmentType === "pickup" ? "selected" : ""} aria-pressed={fulfillmentType === "pickup"} onClick={() => { setFulfillmentType("pickup"); setOrderError(""); }}>{t("pickup_pay")}</button>{!deliveryBlocked ? <button className={fulfillmentType === "delivery" ? "selected" : ""} aria-pressed={fulfillmentType === "delivery"} onClick={() => { setFulfillmentType("delivery"); setOrderError(""); }}>{t("delivery")} · {money(activeVendor.delivery_fee)}</button> : <span role="status">{t(deliveryBlocked)}</span>}</div>{fulfillmentType === "delivery" && !deliveryBlocked && <div className="delivery-fields"><label>{t("delivery_address")}<textarea value={deliveryAddress} required minLength={5} maxLength={500} onChange={(event) => changeDeliveryField(setDeliveryAddress, event.target.value)} placeholder={t("delivery_address_placeholder")}/></label><div className="delivery-coordinates"><label>{t("latitude")}<input inputMode="decimal" value={deliveryLatitude} onChange={(event) => changeDeliveryField(setDeliveryLatitude, event.target.value)} placeholder={t("latitude")}/></label><label>{t("longitude")}<input inputMode="decimal" value={deliveryLongitude} onChange={(event) => changeDeliveryField(setDeliveryLongitude, event.target.value)} placeholder={t("longitude")}/></label></div><button type="button" className="use-delivery-location" onClick={useDeliveryLocation}>{t("use_current_location")}</button><small>{t("web_radius",{distance:((activeVendor?.delivery_radius_m ?? 0)/1000).toLocaleString(locale,{maximumFractionDigits:1})})} {t("cash_on_delivery")}.</small></div>}{cart.items.map(({ item, quantity }) => <div className="cart-line" key={item.id}><div><b>{item.name}</b><small>{money(item.price)}</small></div><span className="menu-add-controls"><button onClick={() => changeCart(item, { id: cart.vendorId, name: cart.vendorName }, -1)} aria-label={t("remove_item") + ": " + item.name}><NavIcon name="remove"/></button><b>{quantity}</b><button onClick={() => changeCart(item, { id: cart.vendorId, name: cart.vendorName }, 1)} aria-label={t("add_to_order") + ": " + item.name}><NavIcon name="add"/></button></span><strong>{money(Number(item.price)*quantity)}</strong></div>)}<label className="order-note-field">{t("web_order_note")}<textarea value={orderNote} maxLength={500} onChange={(event) => setOrderNote(event.target.value)} placeholder={t("note_placeholder")}/></label><div className="order-total"><span>{t("web_subtotal")}</span><b>{money(cartTotal)}</b></div>{fulfillmentType === "delivery" && !deliveryBlocked && <div className="order-total"><span>{t("delivery_fee_label")}</span><b>{money(deliveryFee)}</b></div>}{appliedOffer&&<div className="order-total"><span>{t("offer_discount")}</span><b>−{money(appliedOffer.discount_paise/100)}</b></div>}<div className="order-total grand-total"><span>{t("web_total")}</span><b>{money(orderTotal)}</b></div><p className="order-pay-note">{fulfillmentType === "delivery" ? (!deliveryBlocked ? t("cash_on_delivery") : null) : t("collect_at_vendor")}</p>{orderError && <div className="auth-error" role="alert">{message(orderError)}</div>}<button className="auth-submit" onClick={() => void placeOrder()} disabled={cartBusy || !cart.items.length || !activeVendor || activeVendor.id !== cart.vendorId || activeVendor.status !== "open" || (fulfillmentType === "delivery" && (deliveryBlocked || !deliveryFields))}>{cartBusy ? t("placing_order") : account ? t("place_order",{type:t(fulfillmentType)}) : t("sign_in_to_order")}<NavIcon name="arrow"/></button></>}
        </section></div>}

        {cartCount > 0 && !cartOpen && !ordersOpen && !latestOrder && !activeVendor && <button className="cart-fab" onClick={() => { setCartOpen(true); void openVendor(cart.vendorId); }} aria-label={t("web_view_cart") + ": " + cartCount}><NavIcon name="cart"/><span className="cart-fab-total">{money(cartTotal)}</span><span className="cart-fab-count">{cartCount}</span></button>}

        {account && profileOpen && <WebAccount key={account.id} account={account} onClose={()=>setProfileOpen(false)} onUser={setAccount} onSignOut={()=>{setProfileOpen(false);void handleSignOut();}} onVendor={id=>{setProfileOpen(false);void openVendor(id);}} onDriver={driverShops?.length?()=>{setProfileOpen(false);setDriverOpen(true);}:undefined}/>}
        {account && driverOpen && driverShops?.length>0 && <WebDriverDeliveries key={account.id} userId={account.id} initialShops={driverShops} onClose={()=>{setDriverOpen(false);setProfileOpen(true);}}/>}
        {isAdmin && dashOpen && <VendorDashboard key={account.id} open={dashOpen} onClose={() => setDashOpen(false)}/>}
      </div>
    </div>);
}
