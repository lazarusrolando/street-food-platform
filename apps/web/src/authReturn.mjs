export function safeAuthReturn(value,origin) {
    if (typeof value!=="string" || !value.startsWith("/")) return "/";
    try {
        const destination=new URL(value,origin);
        if (destination.origin!==origin) return "/";
        return destination.href;
    } catch { return "/"; }
}
