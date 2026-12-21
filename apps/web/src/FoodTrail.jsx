import {useLanguage} from "./i18n";
import { useEffect, useState } from "react";
import { API_BASE_URL } from "./apiBaseUrl";
import "./FoodTrail.css";

const budgets = [150, 250, 400];
const localizedMoney = (n, locale) => Number(n).toLocaleString(locale, { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

export default function FoodTrail({ position, onLocate, onChooseLocation, onVendorSelect }) {
    const {t, locale} = useLanguage();
    const money = n => localizedMoney(n,locale);
    const [budget, setBudget] = useState(250);
    const [vegetarian, setVegetarian] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [result, setResult] = useState(null);
    const [surprise, setSurprise] = useState(null);
    const [error, setError] = useState("");
    const latitude = position?.latitude, longitude = position?.longitude;
    useEffect(() => {
        setResult(null); setError(""); setSurprise(null);
        if (latitude == null || longitude == null) return;
        const controller = new AbortController();
        const params = new URLSearchParams({ latitude, longitude, budget, vegetarian });
        fetch(API_BASE_URL + "/discovery/food-trail?" + params, { signal: controller.signal, cache: "no-store" })
            .then(response => { if (!response.ok) throw new Error(); return response.json(); })
            .then(data => { if (!controller.signal.aborted) setResult(data); })
            .catch(() => { if (!controller.signal.aborted) setError("error_loading"); });
        return () => controller.abort();
    }, [latitude, longitude, budget, vegetarian, refresh]);

    function surpriseMe() {
        const all = result?.surprise_choices ?? [];
        const other = all.filter(item => item.item_id !== surprise?.item_id);
        const options = other.length ? other : all;
        setSurprise(options[Math.floor(Math.random() * options.length)] ?? null);
    }

    return <section className="food-trail" aria-label={t("food_trail")}>
        <header className="trail-intro">
            <p className="trail-kicker">{t("food_close")}</p>
            <h2>{t("food_trail")}</h2>
            <p>{t("trail_intro")}</p>
        </header>
        <div className="trail-controls">
            <div role="group" aria-label={t("web_food_budget")}>{budgets.map(amount =>
                <button type="button" key={amount} aria-pressed={budget === amount} onClick={() => setBudget(amount)}>{money(amount)}</button>)}</div>
            <label><input type="checkbox" checked={vegetarian} onChange={event => setVegetarian(event.target.checked)}/> {t("veg_only")}</label>
            {position && <button type="button" onClick={() => setRefresh(x => x + 1)}>{t("refresh_stalls")}</button>}
        </div>
        {!position ? <div className="trail-empty">
            <p>{t("choose_location")}</p>
            <button type="button" onClick={onLocate}>{t("use_current_location")}</button>
            <button type="button" onClick={onChooseLocation}>{t("enter_coords")}</button>
        </div> : error ? <p className="trail-empty" role="alert">{t(error)} <button type="button" onClick={() => setRefresh(x => x + 1)}>{t("retry")}</button></p> :
            !result ? <p role="status">{t("loading")}</p> : !result.stops.length ? <p className="trail-empty">{t("no_vendors_area")}</p> : <>
                <div className="trail-summary"><strong>{t("trail_total", {count:result.stops.length,total:money(result.total)})}</strong>
                    {result.walking_url && <a href={result.walking_url} rel="noreferrer" target="_blank">{t("walk_google")}</a>}</div>
                <ol className="trail-stops">{result.stops.map((item, index) => <li key={item.item_id}>
                    <span className="trail-rank">{t("stop_number",{number:index+1})}</span>
                    <h3>{item.item_name}</h3><p>{item.vendor_name} · {item.distance_meters < 1000 ? t("m_away",{distance:item.distance_meters}) : t("km_away",{distance:(item.distance_meters/1000).toFixed(1)})}</p>
                    <strong>{money(item.price)}</strong>
                    <button type="button" onClick={() => onVendorSelect(item)}>{t("view_stall")}</button>
                </li>)}</ol>
                <aside className="trail-surprise">
                    <div><h3>{t("surprise_bite")}</h3><p>{t("surprise_intro")}</p></div>
                    <button type="button" onClick={surpriseMe}>{surprise ? t("another_bite") : t("surprise_me")}</button>
                    <div aria-live="polite">{surprise && <p><strong>{surprise.item_name}</strong> · {surprise.vendor_name} · {money(surprise.price)} <button type="button" onClick={() => onVendorSelect(surprise)}>{t("view_stall")}</button></p>}</div>
                </aside>
                <small>{t("trail_estimate")}</small>
            </>}
    </section>;
}
