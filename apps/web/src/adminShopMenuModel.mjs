const digits = [
    "०१२३४५६७८९", "০১২৩৪৫৬৭৮৯", "૦૧૨૩૪૫૬૭૮૯", "௦௧௨௩௪௫௬௭௮௯",
    "౦౧౨౩౪౫౬౭౮౯", "೦೧೨೩೪೫೬೭೮೯", "൦൧൨൩൪൫൬൭൮൯",
];
const numeric = value => String(value).trim().replace(/\p{Nd}/gu, char => {
    for (const row of digits) if (row.includes(char)) return String(row.indexOf(char));
    return char;
});

export function menuPaths(vendorId, itemId) {
    const menu = `/discovery/vendors/${encodeURIComponent(vendorId)}/menu`;
    return { menu, item: itemId == null ? `${menu}/items` : `${menu}/items/${encodeURIComponent(itemId)}` };
}

export function makeMenuPayload(draft) {
    const name = draft.name.trim();
    const price = numeric(draft.price).replace(",", ".").replace(/^\./, "0.").replace(/^0+(?=\d)/, "");
    const prep = numeric(draft.prep);
    const portion = draft.portion.trim();
    if (!name || name.length > 160) return { error: "food_name" };
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(price)) return { error: "valid_price" };
    if (!/^\d{1,3}$/.test(prep) || Number(prep) < 1 || Number(prep) > 240) return { error: "valid_prep_time" };
    if (portion.length > 80) return { error: "serving_size_label" };
    return { data: {
        name, price, prep_time_minutes: Number(prep),
        serving_size: portion || null, is_house_special: !!draft.special,
        is_available: !!draft.available,
    } };
}
