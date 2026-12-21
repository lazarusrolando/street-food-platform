import {useLanguage,enumLabel} from "./i18n";
import { useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "./apiBaseUrl";
import "./HotNowFeed.css";
import NavIcon from "./NavIcon";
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

function formatCount(n, locale) {
  return Number(n).toLocaleString(locale,{notation:"compact",maximumFractionDigits:1});
}

function TrendingCard({ dish, index, onOrder }) {
    const {t, locale} = useLanguage();
  const emoji = pickEmoji(dish.item_name, dish.item_is_vegetarian);
  const dist = dish.distance_meters != null
    ? dish.distance_meters < 1000
      ? t("m_away",{distance:Math.round(dish.distance_meters).toLocaleString(locale)})
      : t("km_away",{distance:(dish.distance_meters/1000).toLocaleString(locale,{maximumFractionDigits:1})})
    : "—";

  return (
    <article className="trending-card" role="listitem">
      <div className="trending-rank">#{index + 1}</div>

      <div className="trending-media" aria-hidden="true">
        <span className="trending-emoji">{emoji}</span>
        <span className="trending-ring" />
        <span className="trending-ring outer" />
        {dish.item_is_vegetarian && <span className="veg-badge" aria-label={t("vegetarian")}>{t("vegetarian")}</span>}
        {dish.item_is_house_special && <span className="special-badge">{t("house_special")}</span>}
      </div>

      <div className="trending-info">
        <h3 className="trending-name">{dish.item_name}</h3>
        <p className="trending-vendor">{dish.vendor_name}</p>
        <div className="trending-meta">
          <span className="trending-distance">📍 {dist}</span>
          <span className="trending-type">{dish.vendor_type ? enumLabel(t,dish.vendor_type) : t("vendor_profile")}</span>
        </div>
        <div className="trending-stats">
          <span className="stat stat-30m" title={t("recent_activity")}>
            <NavIcon name="trending" className="stat-icon"/>
            <span>{formatCount(dish.order_count_30m,locale)} / {t("web_mins",{count:30})}</span>
          </span>
          <span className="stat stat-2h" title={t("recent_activity")}>
            <NavIcon name="timer" className="stat-icon"/>
            <span>{formatCount(dish.order_count_2h,locale)} / {t("web_hours",{count:2})}</span>
          </span>
          <span className="stat stat-price">
            <NavIcon name="rupee" className="stat-icon"/>
            <span>{Number(dish.item_price).toLocaleString(locale, { maximumFractionDigits: 2 })}</span>
          </span>
          {dish.item_prep_time_minutes && (
            <span className="stat stat-prep">
              <NavIcon name="timer" className="stat-icon"/>
              <span>{t("web_mins",{count:dish.item_prep_time_minutes})}</span>
            </span>
          )}
        </div>
      </div>

      <button
        className="trending-order-btn"
        onClick={() => onOrder(dish)}
        aria-label={t("order_now") + ": " + dish.item_name}
      >
        <span>{t("order_now")}</span>
        <NavIcon name="arrow" className="btn-arrow"/>
      </button>
    </article>
  );
}

export default function HotNowFeed({ position, onVendorSelect, onLocate, onChooseLocation }) {
    const {t, message} = useLanguage();
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!position) {
      setDishes([]);
      setError("");
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      latitude: String(position.latitude),
      longitude: String(position.longitude),
      radius_meters: "5000",
      limit: "15",
    });
    async function fetchHotNow() {
      try {
        const res = await fetch(API + "/discovery/hot-now?" + params, { signal: controller.signal });
        if (!res.ok) throw new Error("Couldn't load trending dishes");
        const data = await res.json();
        if (!controller.signal.aborted) setDishes(data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setDishes([]);
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void fetchHotNow();
    return () => controller.abort();
  }, [position, refreshKey]);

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
      <section className="hot-now-section" aria-label={t("hot_now")}>
        <div className="hot-now-empty">
          <div className="empty-icon">🔥</div>
          <h3>{t("trending_dishes")}</h3>
          <p>{t("choose_location")}</p>
          <button type="button" onClick={onLocate}>{t("use_current_location")}</button>
          <button type="button" onClick={onChooseLocation}>{t("enter_coords")}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="hot-now-section" aria-label={t("hot_now")}>
      <div className="hot-now-header">
        <div className="hot-now-title-row">
          <span className="hot-now-badge">{t("hot_now")}</span>
          <h2>{t("trending_dishes")}</h2>
        </div>
        <div className="hot-now-controls">
          <span className="live-indicator" aria-live="polite">
            <span className="pulse-dot" />
            {t("live_now")}
          </span>
          <button className="refresh-btn" onClick={() => setRefreshKey(k => k + 1)} aria-label={t("refresh")}>
            ↻
          </button>
        </div>
      </div>

      {error && (
        <div className="hot-now-error">
          <NavIcon name="warning"/>
          <p>{message(error)}</p>
          <button onClick={() => setRefreshKey(k => k + 1)}>{t("retry")}</button>
        </div>
      )}

      {error ? null : loading ? (
        <div className="hot-now-skeleton" aria-label={t("loading")}>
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
          <h3>{t("no_data")}</h3>
          <p>{t("web_trending_empty")}</p>
          <button onClick={() => setRefreshKey(k => k + 1)}>{t("refresh")}</button>
        </div>
      ) : (
        <div className="hot-now-grid" role="list">
          {sortedDishes.map((dish, idx) => (
            <TrendingCard
              key={`${dish.vendor_id}-${dish.menu_item_id}`}
              dish={dish}
              index={idx}
              onOrder={onVendorSelect}
            />
          ))}
        </div>
      )}
    </section>
  );
}