import { useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "./apiBaseUrl";
const API = API_BASE_URL;

const dishEmojis = [
  { veg: true, emoji: "🥞" }, { veg: true, emoji: "🍛" }, { veg: true, emoji: "🥣" },
  { veg: false, emoji: "🍗" }, { veg: false, emoji: "🍖" }, { veg: false, emoji: "🍢" },
  { veg: true, emoji: "🍵" }, { veg: true, emoji: "🥤" }, { veg: true, emoji: "🥭" },
];

function pickEmoji(name, isVeg) {
  const hash = (name ?? "").split("").reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const pool = dishEmojis.filter(d => isVeg ? d.veg : !d.veg);
  return pool[hash % pool.length]?.emoji || "🍽️";
}

function formatCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function TrendingCard({ dish, position, index, onOrder }) {
  const emoji = pickEmoji(dish.item_name, dish.item_is_vegetarian);
  const dist = dish.distance_meters != null
    ? dish.distance_meters < 1000
      ? `${Math.round(dish.distance_meters)} m`
      : `${(dish.distance_meters / 1000).toFixed(1)} km`
    : "—";

  return (
    <article
      className="trending-card"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="trending-rank">#{index + 1}</div>

      <div className="trending-media" aria-hidden="true">
        <span className="trending-emoji">{emoji}</span>
        <span className="trending-ring" />
        <span className="trending-ring outer" />
        {dish.item_is_vegetarian && <span className="veg-badge" aria-label="Vegetarian">veg</span>}
        {dish.item_is_house_special && <span className="special-badge">★ Special</span>}
      </div>

      <div className="trending-info">
        <h3 className="trending-name">{dish.item_name}</h3>
        <p className="trending-vendor">{dish.vendor_name}</p>
        <div className="trending-meta">
          <span className="trending-distance">📍 {dist}</span>
          <span className="trending-type">{dish.vendor_type.replaceAll("_", " ")}</span>
        </div>
        <div className="trending-stats">
          <span className="stat stat-30m" title="Orders in last 30 minutes">
            <span className="stat-icon">🔥</span>
            <span>{formatCount(dish.order_count_30m)}</span>
          </span>
          <span className="stat stat-2h" title="Orders in last 2 hours">
            <span className="stat-icon">⏱</span>
            <span>{formatCount(dish.order_count_2h)}</span>
          </span>
          <span className="stat stat-price">
            <span className="stat-icon">₹</span>
            <span>{Number(dish.item_price).toFixed(0)}</span>
          </span>
          {dish.item_prep_time_minutes && (
            <span className="stat stat-prep">
              <span className="stat-icon">⏱</span>
              <span>{dish.item_prep_time_minutes} min</span>
            </span>
          )}
        </div>
      </div>

      <button
        className="trending-order-btn"
        onClick={() => onOrder(dish)}
        aria-label={`Order ${dish.item_name} from ${dish.vendor_name}`}
      >
        <span>Order now</span>
        <span className="btn-arrow">→</span>
      </button>
    </article>
  );
}

export default function HotNowFeed({ position, onVendorSelect }) {
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchHotNow = useCallback(async () => {
    if (!position) {
      setDishes([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        latitude: String(position.latitude),
        longitude: String(position.longitude),
        radius_meters: "5000",
        limit: "15",
      });
      const res = await fetch(`${API}/discovery/hot-now?${params}`);
      if (!res.ok) throw new Error("Couldn't load trending dishes");
      const data = await res.json();
      setDishes(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [position]);

  useEffect(() => {
    fetchHotNow();
  }, [fetchHotNow, refreshKey]);

  // Auto-refresh every 60 seconds
  useEffect(() => {
    const id = setInterval(() => setRefreshKey(k => k + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const sortedDishes = useMemo(() => {
    return [...dishes].sort((a, b) => {
      // Primary: 30m order count
      if (b.order_count_30m !== a.order_count_30m)
        return b.order_count_30m - a.order_count_30m;
      // Secondary: 2h order count
      if (b.order_count_2h !== a.order_count_2h)
        return b.order_count_2h - a.order_count_2h;
      // Tertiary: distance
      const da = a.distance_meters ?? Infinity;
      const db = b.distance_meters ?? Infinity;
      return da - db;
    });
  }, [dishes]);

  if (!position) {
    return (
      <section className="hot-now-section" aria-label="Trending now">
        <div className="hot-now-empty">
          <div className="empty-icon">🔥</div>
          <h3>Trending dishes near you</h3>
          <p>Share your location to see what's hot right now</p>
        </div>
      </section>
    );
  }

  return (
    <section className="hot-now-section" aria-label="Trending now">
      <div className="hot-now-header">
        <div className="hot-now-title-row">
          <span className="hot-now-badge">🔥 Hot Now</span>
          <h2>Trending dishes around you</h2>
        </div>
        <div className="hot-now-controls">
          <span className="live-indicator" aria-live="polite">
            <span className="pulse-dot" />
            Live
          </span>
          <button className="refresh-btn" onClick={() => setRefreshKey(k => k + 1)} aria-label="Refresh trending">
            ↻
          </button>
        </div>
      </div>

      {error && (
        <div className="hot-now-error">
          <span>!</span>
          <p>{error}</p>
          <button onClick={() => setRefreshKey(k => k + 1)}>Retry</button>
        </div>
      )}

      {loading ? (
        <div className="hot-now-skeleton" aria-label="Loading trending dishes">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="trending-skeleton">
              <div className="skel-rank" />
              <div className="skel-media" />
              <div className="skel-info">
                <div className="skel-line long" />
                <div className="skel-line" />
                <div className="skel-line short" />
                <div className="skel-stats">
                  <div className="skel-stat" /><div className="skel-stat" /><div className="skel-stat" />
                </div>
              </div>
              <div className="skel-btn" />
            </div>
          ))}
        </div>
      ) : sortedDishes.length === 0 ? (
        <div className="hot-now-empty">
          <div className="empty-icon">🍲</div>
          <h3>It's quiet right now</h3>
          <p>No trending dishes in this area. Check back soon!</p>
          <button onClick={() => setRefreshKey(k => k + 1)}>Refresh</button>
        </div>
      ) : (
        <div className="hot-now-grid" role="list">
          {sortedDishes.map((dish, idx) => (
            <TrendingCard
              key={`${dish.vendor_id}-${dish.menu_item_id}`}
              dish={dish}
              position={position}
              index={idx}
              onOrder={onVendorSelect}
            />
          ))}
        </div>
      )}
    </section>
  );
}