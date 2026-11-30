import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { authenticatedFetch, clearSession, getSession, signOut } from "./auth";
import { API_BASE_URL } from "./apiBaseUrl";
import VendorDashboard from "./VendorDashboard";
import HotNowFeed from "./HotNowFeed";
import MapView from "./MapView";
const API = API_BASE_URL;
const foodTags = ["Dosa", "Biryani", "Chaat", "Tea & coffee", "Idli", "Parotta", "Tiffin", "Under ₹50"];
function distance(value) {
    if (value == null)
        return "Location not shared";
    return value < 1000 ? `${Math.round(value)} m away` : `${(value / 1000).toFixed(1)} km away`;
}
function freshLabel(type, updatedAt) {
    if (!updatedAt)
        return "Location unavailable";
    if (type === "scheduled")
        return "Scheduled location";
    if (type === "fixed")
        return "Usual spot";
    const mins = Math.max(0, Math.floor((Date.now() - new Date(updatedAt).getTime()) / 60_000));
    if (mins < 60)
        return `Live location · ${mins} min ago`;
    return `Last seen · ${Math.floor(mins / 60)} hr ago`;
}
function titleCase(value) {
    return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
export default function App() {
    const [query, setQuery] = useState("");
    const [submittedQuery, setSubmittedQuery] = useState("");
    const [position, setPosition] = useState(null);
    const [locationLabel, setLocationLabel] = useState("Choose your location");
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
    const [menu, setMenu] = useState([]);
    const [ratings, setRatings] = useState(null);
    const [busy, setBusy] = useState(false);
    const [detailBusy, setDetailBusy] = useState(false);
    const [error, setError] = useState("");
    const [detailError, setDetailError] = useState("");
    const [account, setAccount] = useState(() => getSession()?.user ?? null);
    const [cart, setCart] = useState(() => { try {
        return JSON.parse(sessionStorage.getItem("namma-cart") || "null") ?? { vendorId: "", vendorName: "", items: [] };
    }
    catch {
        return { vendorId: "", vendorName: "", items: [] };
    } });
    const [cartOpen, setCartOpen] = useState(false);
    const [cartBusy, setCartBusy] = useState(false);
    const [orderError, setOrderError] = useState("");
    const [orderNote, setOrderNote] = useState("");
    const [ordersLoading, setOrdersLoading] = useState(false);
    const [latestOrder, setLatestOrder] = useState(null);
    const [myOrders, setMyOrders] = useState(null);
    const [ordersOpen, setOrdersOpen] = useState(false);
    const [dashOpen, setDashOpen] = useState(false);
    const [fulfillmentType, setFulfillmentType] = useState(() => sessionStorage.getItem("namma-fulfillment") === "delivery" ? "delivery" : "pickup");
    const [deliveryAddress, setDeliveryAddress] = useState(() => sessionStorage.getItem("namma-delivery-address") || "");
    const [deliveryLatitude, setDeliveryLatitude] = useState(() => sessionStorage.getItem("namma-delivery-latitude") || "");
    const [deliveryLongitude, setDeliveryLongitude] = useState(() => sessionStorage.getItem("namma-delivery-longitude") || "");
    const [activeTab, setActiveTab] = useState("nearby"); // nearby, hot-now, map
    const showResults = Boolean(submittedQuery.trim());
    const visibleResults = useMemo(() => {
        if (!category)
            return results;
        const needle = category.toLocaleLowerCase();
        return results.filter((item) => `${item.menu_item_name || ""} ${item.vendor_name}`.toLocaleLowerCase().includes(needle));
    }, [results, category]);
    async function loadNearby(where) {
        setBusy(true);
        setError("");
        try {
            const params = new URLSearchParams({ latitude: String(where.latitude), longitude: String(where.longitude), radius_meters: "5000", limit: "50" });
            const response = await fetch(`${API}/vendors/nearby?${params}`);
            if (!response.ok)
                throw new Error(response.status === 503 ? "The food map is waking up. Please try again shortly." : "Couldn't load nearby vendors.");
            setNearby(await response.json());
        }
        catch (reason) {
            setNearby([]);
            setError(reason instanceof Error ? reason.message : "Couldn't connect to the food map.");
        }
        finally {
            setBusy(false);
        }
    }
    async function search(nextQuery = query, nextMaxPrice = maxPrice, nextAvailability = openOnly, searchPosition = position) {
        const value = nextQuery.trim();
        setCategory("");
        setSubmittedQuery(value);
        setActiveVendor(null);
        if (value.length < 2) {
            setResults([]);
            if (position)
                await loadNearby(position);
            else
                setError("");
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
            const response = await fetch(`${API}/search?${params}`);
            if (!response.ok)
                throw new Error("Search is unavailable right now. Please try again.");
            setResults(await response.json());
            setNearby([]);
        }
        catch (reason) {
            setResults([]);
            setError(reason instanceof Error ? reason.message : "Couldn't connect to search.");
        }
        finally {
            setBusy(false);
        }
    }
    function useCurrentLocation() {
        setError("");
        if (!navigator.geolocation) {
            setError("Location isn't supported by this browser. Enter coordinates instead.");
            setManualLocation(true);
            return;
        }
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            const point = { latitude: coords.latitude, longitude: coords.longitude };
            setPosition(point);
            setLatText(point.latitude.toFixed(5));
            setLngText(point.longitude.toFixed(5));
            setLocationLabel("Your current location");
            setManualLocation(false);
            if (submittedQuery)
                void search(submittedQuery, maxPrice, openOnly, point);
            else
                void loadNearby(point);
        }, () => {
            setError("Location permission wasn't granted. You can still search by food or enter coordinates.");
            setManualLocation(true);
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 120000 });
    }
    function setManualCoordinates() {
        const latitude = Number(latText);
        const longitude = Number(lngText);
        if (!latText || !lngText || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            setError("Enter a valid latitude and longitude.");
            return;
        }
        const point = { latitude, longitude };
        setPosition(point);
        setLocationLabel(`${latitude.toFixed(3)}, ${longitude.toFixed(3)}`);
        setManualLocation(false);
        if (submittedQuery)
            void search(submittedQuery, maxPrice, openOnly, point);
        else
            void loadNearby(point);
    }
    async function openVendor(id, item) {
        setActiveVendor(null);
        setDetailLocation(null);
        setMenu([]);
        setRatings(null);
        setDetailError("");
        setDetailBusy(true);
        try {
            const [vendorResponse, menuResponse, ratingsResponse, locationResponse] = await Promise.all([
                fetch(`${API}/vendors/${id}`),
                fetch(`${API}/vendors/${id}/menu`),
                fetch(`${API}/vendors/${id}/ratings`),
                fetch(`${API}/vendors/${id}/location`),
            ]);
            if (!vendorResponse.ok)
                throw new Error("This vendor profile isn't available right now.");
            const vendor = await vendorResponse.json();
            const [items, ratingData] = await Promise.all([
                menuResponse.ok ? menuResponse.json() : [],
                ratingsResponse.ok ? ratingsResponse.json() : null,
            ]);
            setActiveVendor(vendor);
            setDetailLocation(locationResponse.ok ? await locationResponse.json() : null);
            setMenu(items);
            setRatings(ratingData);
            if (item?.latitude != null && item.longitude != null) {
                setActiveVendor({ ...vendor, status: item.status || vendor.status });
            }
        }
        catch (reason) {
            setDetailError(reason instanceof Error ? reason.message : "Couldn't load this vendor.");
        }
        finally {
            setDetailBusy(false);
        }
    }
    useEffect(() => {
        if (!activeVendor)
            return;
        const onKeyDown = (event) => { if (event.key === "Escape")
            setActiveVendor(null); };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [activeVendor]);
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
        if (!getSession())
            return;
        void authenticatedFetch("/auth/me").then(async (response) => {
            if (response.ok)
                setAccount(await response.json());
            else {
                clearSession();
                setAccount(null);
            }
        }).catch(() => { });
    }, []);
    useEffect(() => {
        if (!ordersOpen || !getSession())
            return;
        const timer = window.setInterval(() => {
            void authenticatedFetch("/orders/mine?limit=30").then(async (response) => {
                if (response.ok)
                    setMyOrders(await response.json());
            }).catch(() => undefined);
        }, 20_000);
        return () => window.clearInterval(timer);
    }, [ordersOpen]);
    async function handleSignOut() {
        await signOut();
        setAccount(null);
    }
    function changeCart(item, vendor, difference) {
        if (cart.vendorId && cart.vendorId !== vendor.id && !window.confirm(`Start a new cart for ${vendor.name}? Your ${cart.vendorName} cart will be cleared.`))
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
    const deliveryFee = fulfillmentType === "delivery" ? Number(activeVendor?.delivery_fee ?? 0) : 0;
    const orderTotal = cartTotal + deliveryFee;
    function useDeliveryLocation() {
        if (!navigator.geolocation) {
            setOrderError("This browser can't read your location. Enter latitude and longitude instead.");
            return;
        }
        navigator.geolocation.getCurrentPosition(({ coords }) => { setDeliveryLatitude(coords.latitude.toFixed(6)); setDeliveryLongitude(coords.longitude.toFixed(6)); setOrderError(""); }, () => setOrderError("Location permission wasn't granted. Enter your delivery coordinates instead."), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 120_000 });
    }
    async function placeOrder() {
        if (!cart.items.length)
            return;
        if (!getSession()) {
            sessionStorage.setItem("namma-open-cart", "1");
            window.location.assign(`/login?next=${encodeURIComponent(`/?vendor=${cart.vendorId}`)}`);
            return;
        }
        setCartBusy(true);
        setOrderError("");
        try {
            const response = await authenticatedFetch("/orders", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ vendor_id: cart.vendorId, fulfillment_type: fulfillmentType, payment_method: fulfillmentType === "delivery" ? "cash_on_delivery" : "pay_at_vendor", delivery_address: fulfillmentType === "delivery" ? deliveryAddress.trim() : null, delivery_latitude: fulfillmentType === "delivery" ? Number(deliveryLatitude) : null, delivery_longitude: fulfillmentType === "delivery" ? Number(deliveryLongitude) : null, customer_note: orderNote.trim() || null, items: cart.items.map(({ item, quantity }) => ({ menu_item_id: item.id, quantity })) }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok)
                throw new Error(payload?.detail?.message || "We couldn't place your order. Please try again.");
            setLatestOrder(payload);
            setCart({ vendorId: "", vendorName: "", items: [] });
            setOrderNote("");
            setMyOrders(null);
        }
        catch (reason) {
            setOrderError(reason instanceof Error ? reason.message : "Couldn't connect to place your order.");
        }
        finally {
            setCartBusy(false);
        }
    }
    async function loadMyOrders() {
        if (!getSession()) {
            window.location.assign("/login");
            return;
        }
        setLatestOrder(null);
        setMyOrders(null);
        setOrdersOpen(true);
        setOrdersLoading(true);
        setOrderError("");
        try {
            const response = await authenticatedFetch("/orders/mine?limit=30");
            if (!response.ok)
                throw new Error("We couldn't load your orders.");
            setMyOrders(await response.json());
        }
        catch (reason) {
            setOrderError(reason instanceof Error ? reason.message : "Couldn't load your orders.");
        }
        finally {
            setOrdersLoading(false);
        }
    }
    const rows = showResults ? visibleResults : nearby;
    const selectedRow = activeVendor ? rows.find((row) => ("vendor_id" in row ? row.vendor_id : row.id) === activeVendor.id) : undefined;
    const targetLatitude = detailLocation?.latitude ?? selectedRow?.latitude ?? null;
    const targetLongitude = detailLocation?.longitude ?? selectedRow?.longitude ?? null;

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
      if (dish?.vendor_id) {
        void openVendor(dish.vendor_id, dish);
      }
    }, []);

    return (<div className="site-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Namma Saapadu home"><span className="brand-mark">N</span><span>Namma <b>Saapadu</b></span></a>
        <nav className="top-links" aria-label="Main navigation"><a href="#nearby">Explore</a><a href="#about">How it works</a><a className="vendor-link" href="#vendor-note">Are you a vendor? <span>↗</span></a></nav>        <div className="web-account">{account ? <><button className="orders-link" onClick={() => setDashOpen(true)}>Vendor dashboard</button><button className="orders-link" onClick={() => void loadMyOrders()}>My orders{cartCount ? ` · ${cartCount}` : ""}</button><span>Hi, {account.display_name}</span><button className="account-button" onClick={() => void handleSignOut()}>Sign out</button></> : <a className="account-button" href="/login">Sign in</a>}</div>
        <button className="location-button" onClick={useCurrentLocation} aria-label="Use my current location"><span>📍</span><span className="location-copy"><small>YOUR LOCATION</small><b>{locationLabel}</b></span><span className="chevron">⌄</span></button>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-art" aria-hidden="true"><span className="sun"></span><span className="orbit-ring"></span><span className="steam"><i></i><i></i><i></i></span><span className="plate"></span><span className="plate-inner"></span><span className="dosa dosa-one"></span><span className="dosa dosa-two"></span><span className="leaf leaf-one">✦</span><span className="leaf leaf-two">✧</span><span className="food-label label-top">MADE FRESH</span><span className="food-label label-bottom">LOCAL FAVOURITE</span></div>
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot"></span> GOOD FOOD HAS A WAY OF FINDING YOU</div>
            <h1>Your next favourite<br /><em>is just around</em> <span>the corner.</span></h1>
            <p>Find the carts, stalls and little local legends cooking something wonderful near you.</p>
            <form className="search-box" onSubmit={(event) => { event.preventDefault(); void search(); }}>
              <span className="search-icon" aria-hidden="true">🔍</span><input aria-label="Search food, vendors or areas" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Dosa, biryani, that tea stall…"/><button type="submit" disabled={busy}>{busy ? "Looking…" : "Find food"}<span>→</span></button>
            </form>
            <div className="hero-hints"><span>Try something tasty</span>{["Masala dosa", "Biryani", "Chai"].map((hint) => <button key={hint} onClick={() => { setQuery(hint); void search(hint); }}>{hint}</button>)}</div>
          </div>
          <div className="hero-stamp"><span>MADE</span><b>NEAR</b><span>YOU ♡</span></div>
        </section>

        <div className="ticker" aria-hidden="true"><div className="ticker-track">{[0, 1].map((round) => <span key={round}>Fresh off the tawa · Cart to plate in minutes · Prices set by vendors · Community rated · Hyperlocal by design ·&nbsp;</span>)}</div></div>

        {manualLocation && <section className="manual-location" aria-label="Set a location manually"><div><b>Choose a spot to explore</b><span>Enter coordinates if you don't want to share your current location.</span></div><label>Latitude<input inputMode="decimal" value={latText} onChange={(event) => setLatText(event.target.value)} placeholder="Enter latitude"/></label><label>Longitude<input inputMode="decimal" value={lngText} onChange={(event) => setLngText(event.target.value)} placeholder="Enter longitude"/></label><button onClick={setManualCoordinates}>Use this spot</button><button className="quiet-button" onClick={() => setManualLocation(false)} aria-label="Close location entry">×</button></section>}

        {/* Tab Navigation */}
        <nav className="tab-nav" aria-label="Discovery modes" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === "nearby"}
            className={`tab-btn ${activeTab === "nearby" ? "active" : ""}`}
            onClick={() => { setActiveTab("nearby"); setCategory(""); }}
          >
            <span className="tab-icon">🏪</span>
            <span>Nearby</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "hot-now"}
            className={`tab-btn ${activeTab === "hot-now" ? "active" : ""}`}
            onClick={() => setActiveTab("hot-now")}
          >
            <span className="tab-icon">🔥</span>
            <span>Hot Now</span>
            <span className="tab-pulse" aria-hidden="true" />
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "map"}
            className={`tab-btn ${activeTab === "map" ? "active" : ""}`}
            onClick={() => setActiveTab("map")}
          >
            <span className="tab-icon">🗺️</span>
            <span>3D Map</span>
          </button>
        </nav>

        {/* Nearby Tab */}
        {activeTab === "nearby" && (
          <section className="discovery" id="nearby">
            <div className="section-heading"><div><span className="eyebrow muted-eyebrow">A LITTLE TASTE OF AROUND HERE</span><h2>{showResults ? <>Results for <em>“{submittedQuery}”</em></> : position ? <>A good thing is <em>nearby.</em></> : <>Good things are <em>nearby.</em></>}</h2></div><button className="gps-button" onClick={position ? () => setManualLocation((value) => !value) : useCurrentLocation}><span>📍</span>{position ? "Change location" : "Use my location"}</button></div>
            <div className="category-row" aria-label="Popular food searches">{foodTags.map((tag, index) => <button className={`food-chip ${category === tag ? "selected" : ""}`} key={tag} onClick={() => { if (tag === "Under ₹50") {
        setMaxPrice("50");
        setQuery("dosa");
        void search("dosa", "50");
    }
    else {
        setMaxPrice("");
        setQuery(tag);
        void search(tag, "");
    } }}><span className={`chip-icon icon-${index}`} aria-hidden="true">{["●", "♨", "✦", "☕", "○", "▤", "☼", "₹"][index]}</span>{tag}</button>)}</div>

            <div className="discovery-toolbar"><div><h3>{showResults ? "Found around you" : "Around your location"}</h3><span className="result-count">{busy ? "Finding the good stuff…" : `${rows.length} ${rows.length === 1 ? "place" : "places"}${position ? " · within 5 km" : ""}`}</span></div><div className="filters"><label className="select-wrap"><span className="sr-only">Maximum price</span><select value={maxPrice} onChange={(event) => { const value = event.target.value; setMaxPrice(value); if (showResults)
        void search(submittedQuery, value); }}><option value="">Any price</option><option value="50">Under ₹50</option><option value="100">Under ₹100</option><option value="200">Under ₹200</option></select><span>⌄</span></label><button className={`filter-toggle ${openOnly ? "active" : ""}`} onClick={() => { const value = !openOnly; setOpenOnly(value); if (showResults)
        void search(submittedQuery, maxPrice, value); }}><span></span> Open now</button></div></div>

            {error && <div className="notice error-notice"><span>!</span><div><b>We hit a small bump</b><p>{error}</p></div><button onClick={() => showResults ? void search() : position ? void loadNearby(position) : useCurrentLocation()}>Try again</button></div>}
            {busy && <div className="vendor-grid" aria-label="Loading nearby vendors">{[1, 2, 3].map((n) => <div className="vendor-skeleton" key={n}><div></div><span></span><span></span></div>)}</div>}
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
                      void openVendor(id, row); }} aria-label={`View ${name}`}>
                <div className={`card-photo photo-${imageNumber}`}><span className="photo-orbit orbit-a"></span><span className="photo-orbit orbit-b"></span><span className="photo-dish">{["🥞", "🍛", "🥣", "🍵"][imageNumber]}</span><span className="photo-caption">{titleCase(kind)}</span>{row.verification_level !== "unverified" && <span className="verified-badge" title="Community or platform verified">✓</span>}</div>
                <div className="card-body"><div className="card-title-line"><h4>{name}</h4><span className={`status-dot ${status === "open" ? "is-open" : ""}`}></span></div><div className="food-subtitle">{isSearch && row.result_type === "food" ? <><b>{row.menu_item_name}</b><span> · </span></> : null}{titleCase(kind)}{distanceMeters != null ? <><span> · </span>{distance(distanceMeters)}</> : null}</div>{(row.location_label || row.latitude != null && row.longitude != null) && <div className="vendor-location-label">📍 {row.location_label || `${Number(row.latitude).toFixed(5)}, ${Number(row.longitude).toFixed(5)}`}</div>}<div className="card-meta"><span className={`status-pill ${status === "open" ? "open" : ""}`}>{status === "open" ? "Open now" : titleCase(status)}</span>{isSearch && row.price != null && <span className="price-pill">₹{Number(row.price).toFixed(0)}</span>}<span className="freshness">{freshLabel(locType, updatedAt)}</span></div><div className="card-bottom"><span className="community-note"><span>✦</span> Local favourite</span><span className="card-arrow">↗</span></div></div>
              </article>;
              })}</div>}
            {!busy && !error && rows.length === 0 && <div className="empty-state"><span className="empty-illustration">◌</span><h3>{showResults ? "Nothing on the menu yet" : position ? "It's quiet around this spot" : "Start with what's near you"}</h3><p>{showResults ? "Try another dish or a nearby vendor name." : position ? "Try a wider search or look for a favourite dish." : "Use your location or search a dish to find the local food around you."}</p><button onClick={position ? () => { setQuery("dosa"); void search("dosa"); } : useCurrentLocation}>{position ? "Search masala dosa" : "Find food near me"}<span>→</span></button></div>}
          </section>
        )}

        {/* Hot Now Tab */}
        {activeTab === "hot-now" && (
          <HotNowFeed position={position} onVendorSelect={handleVendorSelect} />
        )}

        {/* 3D Map Tab */}
        {activeTab === "map" && (
          <section className="map-section" id="map">
            <div className="map-header">
              <h2>Food map</h2>
              <p className="map-subtitle">
                {position
                  ? `Exploring near ${locationLabel} · ${vendorsForMap.length} vendors`
                  : "Share your location to explore the 3D food map"}
              </p>
            </div>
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
                <div className="empty-icon">🗺️</div>
                <h3>Enable location to explore</h3>
                <p>The 3D map shows vendors with live status, building heights, and terrain.</p>
                <button className="gps-button" onClick={useCurrentLocation}>
                  <span>📍</span> Use my location
                </button>
              </div>
            )}
          </section>
        )}

        <section className="manifesto" id="about"><div className="manifesto-scribble" aria-hidden="true">✳</div><div><span className="eyebrow">SMALL STALLS. BIG FLAVOURS.</span><h2>The best bites<br />aren't always <em>on the map.</em></h2></div><p>We're making it easier to find the local carts, roadside stalls and tiffin spots that make a neighbourhood feel like home. Fresh locations. Honest prices. People-powered trust.</p><span className="manifesto-heart">Made with love, for local food <b>♡</b></span></section>

        <section className="vendor-cta" id="vendor-note"><div className="cta-art" aria-hidden="true"><span>₹</span><i></i><b>✳</b></div><div><span className="eyebrow">COOKING SOMETHING GOOD?</span><h2>Your stall deserves<br />to be <em>found.</em></h2><p>Vendor profiles can share menus, weekly stops and live serving status. Sign in and open the vendor dashboard from the top bar to accept orders and manage your stall.</p></div><span className="vendor-app-note">Simple vendor tools <b>↗</b></span></section>
      </main>

      <footer className="footer"><a className="brand" href="#top"><span className="brand-mark">N</span><span>Namma <b>Saapadu</b></span></a><p>Local food, found together.</p><div><a href="#about">Our idea</a><a href="/community.html">Community guidelines</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></div><small>© {new Date().getFullYear()} Namma Saapadu</small></footer>

        {(activeVendor || detailBusy || detailError) && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) {
        setActiveVendor(null);
        setDetailError("");
    } }}><section className="vendor-modal" role="dialog" aria-modal="true" aria-label={activeVendor ? `${activeVendor.name} profile` : "Vendor profile"}><button className="modal-close" onClick={() => { setActiveVendor(null); setDetailError(""); }} aria-label="Close vendor profile">×</button>{detailBusy && <div className="modal-loading"><div className="spinner"></div><b>Bringing up the menu…</b></div>}{detailError && !detailBusy && <div className="modal-loading"><b>{detailError}</b><button onClick={() => setDetailError("")}>Close</button></div>}{activeVendor && !detailBusy && <><div className="modal-cover"><span className="modal-food">🍲</span><span className="verified-badge">{activeVendor.verification_level === "unverified" ? "LOCAL LISTING" : "✓ COMMUNITY TRUST"}</span></div><div className="modal-content"><span className={`status-pill ${activeVendor.status === "open" ? "open" : ""}`}>{activeVendor.status === "open" ? "Open now" : titleCase(activeVendor.status)}</span><h2>{activeVendor.name}</h2><span className="modal-kind">{titleCase(activeVendor.vendor_type)} · {activeVendor.verification_level === "unverified" ? "Community listed" : titleCase(activeVendor.verification_level)}</span>{activeVendor.description && <p className="vendor-description">{activeVendor.description}</p>}<div className="rating-row">{ratings?.food_rating != null ? <div><span>★ {ratings.food_rating.toFixed(1)}</span><small>Food · {ratings.review_count} {ratings.review_count === 1 ? "review" : "reviews"}</small></div> : <div><span>★ —</span><small>No reviews yet</small></div>}{ratings?.community_hygiene_rating != null && <div><span>✦ {ratings.community_hygiene_rating.toFixed(1)}</span><small>Community hygiene</small></div>}{ratings?.value_rating != null && <div><span>₹ {ratings.value_rating.toFixed(1)}</span><small>Value</small></div>}</div>{(targetLatitude != null && targetLongitude != null) && <div className="vendor-location-card"><b>Vendor location{detailLocation?.freshness === "stale" ? " · last shared" : ""}</b><span>📍 {detailLocation?.label || selectedRow?.location_label || "Map pin"}</span><small>{Number(targetLatitude).toFixed(5)}, {Number(targetLongitude).toFixed(5)}{(detailLocation?.recorded_at || selectedRow?.location_updated_at) ? ` · Updated ${new Date(detailLocation?.recorded_at || selectedRow?.location_updated_at || "").toLocaleString()}` : ""}{detailLocation?.accuracy_m ? ` · GPS ±${detailLocation.accuracy_m} m` : ""}</small></div>}<div className="menu-heading"><h3>On the menu</h3><span>Prices set by the vendor</span></div>{menu.length ? <div className="menu-list">{menu.map((entry) => <div className={`menu-row ${entry.is_available ? "" : "sold-out"}`} key={entry.id}><span className={`veg-mark ${entry.is_vegetarian ? "veg" : "nonveg"}`} aria-label={entry.is_vegetarian ? "Vegetarian" : "Non-vegetarian"}></span><span className="menu-name"><b>{entry.name}{entry.is_house_special ? " ★" : ""}</b>{entry.is_house_special && <small>House special</small>}{entry.description && <small>{entry.description}</small>}<small>Ready in about {entry.prep_time_minutes} min{entry.serving_size ? ` · ${entry.serving_size}` : ""}</small>{!entry.is_available && <small>Sold out for now</small>}</span><b className="menu-price">₹{Number(entry.price).toFixed(0)}</b><span className="menu-add-controls">{(cart.items.find((line) => line.item.id === entry.id)?.quantity ?? 0) > 0 ? <><button onClick={() => changeCart(entry, activeVendor, -1)} aria-label={`Remove one ${entry.name}`}>−</button><b>{cart.items.find((line) => line.item.id === entry.id)?.quantity}</b><button onClick={() => changeCart(entry, activeVendor, 1)} aria-label={`Add one ${entry.name}`}>+</button></> : <button onClick={() => changeCart(entry, activeVendor, 1)} disabled={!entry.is_available}>Add</button>}</span></div>)}</div> : <div className="menu-empty">This vendor hasn't added a menu yet.</div>}{cart.vendorId === activeVendor.id && cartCount > 0 && <button className="view-cart-button" onClick={() => setCartOpen(true)}>View cart · {cartCount} item{cartCount === 1 ? "" : "s"} · ₹{cartTotal.toFixed(0)}<span>Review order →</span></button>}<div className="modal-actions"><a className="directions-button" href={position && targetLatitude != null && targetLongitude != null ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${position.latitude}%2C${position.longitude}%3B${targetLatitude}%2C${targetLongitude}` : `https://www.openstreetmap.org/search?query=${encodeURIComponent(activeVendor.name)}`} target="_blank" rel="noreferrer">Get directions <span>↗</span></a><button className="share-button" onClick={async () => { const url = `${window.location.origin}/?vendor=${activeVendor.id}`; try {
        await navigator.clipboard.writeText(url);
        window.alert("Vendor link copied.");
    }
    catch {
        window.prompt("Copy this vendor link", url);
    } }}>Share vendor</button></div><p className="trust-note">Ratings and hygiene feedback are community provided, not official certification.</p></div></>}</section></div>}

        {(cartOpen || latestOrder || ordersOpen) && <div className="modal-backdrop order-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) {
            setCartOpen(false);
            setLatestOrder(null);
            setMyOrders(null);
            setOrdersOpen(false);
            setOrderError("");
        } }}><section className="order-modal" role="dialog" aria-modal="true" aria-label={latestOrder ? "Order confirmation" : ordersOpen ? "Your orders" : "Your cart"}><button className="modal-close" onClick={() => { setCartOpen(false); setLatestOrder(null); setMyOrders(null); setOrdersOpen(false); setOrderError(""); }} aria-label="Close orders">×</button>
          {latestOrder ? <><span className="eyebrow">ORDER PLACED</span><h2>It's with {latestOrder.vendor_name}.</h2><p className="auth-subtitle">Order #{latestOrder.id.slice(0, 8)} · the vendor will confirm shortly.</p><div className="order-status-card"><b>{titleCase(latestOrder.status)}</b><span>{latestOrder.fulfillment_type === "delivery" ? "Delivery · cash on delivery" : "Pickup · pay at the vendor"}</span>{latestOrder.delivery_address && <small className="order-address">{latestOrder.delivery_address}</small>}<strong>₹{Number(latestOrder.total).toFixed(0)}</strong></div><div className="order-list-lines">{latestOrder.items.map((line, index) => <div key={`${line.item_name}-${index}`}><span>{line.quantity} × {line.item_name}</span><b>₹{Number(line.line_total).toFixed(0)}</b></div>)}</div><button className="auth-submit" onClick={() => { setLatestOrder(null); void loadMyOrders(); }}>Track my orders <span>→</span></button></> : ordersOpen ? <><span className="eyebrow">YOUR LOCAL FOOD ORDERS</span><h2>My orders</h2>{orderError && <div className="auth-error" role="alert">{orderError}</div>}{ordersLoading ? <div className="modal-loading"><div className="spinner"/><b>Loading your orders…</b></div> : myOrders?.length ? <div className="order-history">{myOrders.map((order) => <article className="order-history-card" key={order.id}><div><b>{order.vendor_name}</b><span className="status-pill">{titleCase(order.status)}</span></div><small>#{order.id.slice(0, 8)} · {new Date(order.created_at).toLocaleString()}</small><div className="order-list-lines">{order.items.map((line, index) => <div key={`${line.item_name}-${index}`}><span>{line.quantity} × {line.item_name}</span><b>₹{Number(line.line_total).toFixed(0)}</b></div>)}</div><strong>₹{Number(order.total).toFixed(0)} · {order.fulfillment_type === "delivery" ? "Delivery · cash on delivery" : "Pickup · pay at vendor"}</strong>{order.delivery_address && <small className="order-address">{order.delivery_address}</small>}</article>)}</div> : <div className="menu-empty">No orders yet. Choose a nearby vendor to get started.</div>}<button className="share-button order-refresh" onClick={() => void loadMyOrders()}>Refresh order status</button></> : <><span className="eyebrow">PICKUP ORDER</span><h2>Your cart</h2><p className="auth-subtitle">Ordering from {cart.vendorName}. Choose how you want to receive it.</p><div className="fulfillment-choice"><button className={fulfillmentType === "pickup" ? "selected" : ""} onClick={() => setFulfillmentType("pickup")}>Pickup · pay at stall</button>{activeVendor?.delivery_enabled ? <button className={fulfillmentType === "delivery" ? "selected" : ""} onClick={() => setFulfillmentType("delivery")}>Delivery · ₹{Number(activeVendor.delivery_fee).toFixed(0)}</button> : <span>Delivery is not available from this vendor.</span>}</div>{fulfillmentType === "delivery" && <div className="delivery-fields"><label>Delivery address<textarea value={deliveryAddress} required minLength={5} maxLength={500} onChange={(event) => setDeliveryAddress(event.target.value)} placeholder="House / flat, street, area, city"/></label><div className="delivery-coordinates"><label>Latitude<input inputMode="decimal" value={deliveryLatitude} onChange={(event) => setDeliveryLatitude(event.target.value)} placeholder="Enter latitude"/></label><label>Longitude<input inputMode="decimal" value={deliveryLongitude} onChange={(event) => setDeliveryLongitude(event.target.value)} placeholder="Enter longitude"/></label></div><button type="button" className="use-delivery-location" onClick={useDeliveryLocation}>Use my current location</button><small>Delivery radius: up to {((activeVendor?.delivery_radius_m ?? 0) / 1000).toFixed(1)} km from the shared vendor location. Payment is cash on delivery.</small></div>}{cart.items.map(({ item, quantity }) => <div className="cart-line" key={item.id}><div><b>{item.name}</b><small>₹{Number(item.price).toFixed(0)} each</small></div><span className="menu-add-controls"><button onClick={() => changeCart(item, { id: cart.vendorId, name: cart.vendorName }, -1)} aria-label={`Remove one ${item.name}`}>−</button><b>{quantity}</b><button onClick={() => changeCart(item, { id: cart.vendorId, name: cart.vendorName }, 1)} aria-label={`Add one ${item.name}`}>+</button></span><strong>₹{(Number(item.price) * quantity).toFixed(0)}</strong></div>)}<label className="order-note-field">Note for the vendor<textarea value={orderNote} maxLength={500} onChange={(event) => setOrderNote(event.target.value)} placeholder="Optional: less spicy, no onions…"/></label><div className="order-total"><span>Subtotal</span><b>₹{cartTotal.toFixed(0)}</b></div>{fulfillmentType === "delivery" && <div className="order-total"><span>Delivery fee</span><b>₹{deliveryFee.toFixed(0)}</b></div>}<div className="order-total grand-total"><span>Total</span><b>₹{orderTotal.toFixed(0)}</b></div><p className="order-pay-note">{fulfillmentType === "delivery" ? "Cash on delivery. The vendor arranges a local courier." : "Pay the vendor when you collect your order."}</p>{orderError && <div className="auth-error" role="alert">{orderError}</div>}<button className="auth-submit" onClick={() => void placeOrder()} disabled={cartBusy || !cart.items.length || !activeVendor || activeVendor.status !== "open" || (fulfillmentType === "delivery" && (!activeVendor.delivery_enabled || deliveryAddress.trim().length < 5 || !Number.isFinite(Number(deliveryLatitude)) || !Number.isFinite(Number(deliveryLongitude)) || !deliveryLatitude || !deliveryLongitude))}>{cartBusy ? "Placing order…" : account ? `Place ${fulfillmentType} order` : "Sign in to place order"}<span>→</span></button></>}
        </section></div>}

        {cartCount > 0 && !cartOpen && !ordersOpen && !latestOrder && !activeVendor && <button className="cart-fab" onClick={() => setCartOpen(true)} aria-label={`Open cart, ${cartCount} items, ₹${cartTotal.toFixed(0)}`}><span aria-hidden="true" style={{ fontSize: 16 }}>🛍</span><span className="cart-fab-total">₹{cartTotal.toFixed(0)}</span><span className="cart-fab-count">{cartCount}</span></button>}

        <VendorDashboard open={dashOpen} onClose={() => setDashOpen(false)}/>
    </div>);
}
