import NavIcon from "./NavIcon";
import {checkoutOfferView,offerDateTime} from "../../mobile/src/screens/offerRules.mjs";
import "./CheckoutOffers.css";

export default function CheckoutOffers({offer,subtotal,selected,busy,onToggle,onRetry,loading,error,t,money,locale}){
    const view=checkoutOfferView({offer,subtotal,selected,loading,error});
    return <section className="checkout-offers" aria-label={t("offer_title")}>
        <h3><NavIcon name="offer"/>{t("offer_title")}</h3>
        {view.state==="loading"?<p role="status">{t("loading")}</p>:
        view.state==="error"?<div role="status"><p>{t("error_loading")}</p>
            <button type="button" className="share-button" onClick={onRetry}>{t("retry")}</button></div>:
        view.state==="empty"?<p>{t("offer_none")}</p>:
        <ul><li>
            <div className="checkout-offer-detail">
                <strong className="checkout-offer-badge"><NavIcon name="offer"/>{t("offer_badge",{discount:money(offer.discount_paise/100)})}</strong>
                {view.applied&&<span role="status">{t("offer_applied")}</span>}
                <p>{t("offer_terms",{discount:money(offer.discount_paise/100),minimum:money(offer.minimum_paise/100)})}</p>
                <small>{t("offer_ends_at",{end:offerDateTime(offer.expires_at,locale)})}</small>
            </div>
            <button className="share-button" type="button" disabled={busy||(!selected&&!view.eligible)} onClick={onToggle}>{t(selected?"offer_remove":"offer_apply")}</button>
        </li></ul>}
    </section>;
}
