export const REPORT_STATES = ["open", "under_review", "resolved", "rejected"];
export const REPORT_MUTATIONS = REPORT_STATES.filter(status => status !== "open");
export const REVIEW_STATES = ["visible", "pending", "hidden"];
export const VERIFICATION_LEVELS = ["unverified", "community_added", "community_verified", "platform_verified"];
export const canModerate = role => role === "moderator" || role === "admin";
export const moderationSections = role => !canModerate(role) ? [] : role === "admin" ? ["reports","vendors","users"] : ["reports","vendors"];

export function verifiedModerationRole(account, verified) {
    return verified?.id === account?.id && canModerate(account?.platform_role) && canModerate(verified.platform_role)
        ? verified.platform_role === "admin" && account.platform_role === "admin" ? "admin" : "moderator"
        : null;
}

export function moderationListing(role, section, filter, query, offset=0) {
    if (!moderationSections(role).includes(section)) return null;
    const params = {limit:50,offset};
    if (section === "reports" && REPORT_STATES.includes(filter)) params.status=filter;
    if (section !== "reports" && query?.trim()) params.q=query.trim().slice(0,120);
    return {path:"/admin/"+section, params};
}

const identifier = value => typeof value==="string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export function moderationAction(role, actorId, action, row, value) {
    if (!canModerate(role) || !identifier(row?.id)) return null;
    if (action==="report" && REPORT_MUTATIONS.includes(value) && value!==row.status)
        return {path:"/admin/reports/"+row.id, body:{status:value}};
    if (action==="review" && row.target_type==="review" && identifier(row.target_id) && REVIEW_STATES.includes(value))
        return {path:"/admin/reviews/"+row.target_id, body:{status:value}};
    if (action==="verification" && row.is_active && VERIFICATION_LEVELS.includes(value) && value!==row.verification_level)
        return {path:"/admin/vendors/"+row.id+"/verification",body:{verification_level:value}};
    if (role!=="admin" || typeof value!=="boolean" || value===row.is_active) return null;
    if (action==="vendorActive") return {path:"/admin/vendors/"+row.id+"/active",params:{is_active:value}};
    if (action==="userActive" && row.id!==actorId) return {path:"/admin/users/"+row.id+"/active",body:{is_active:value}};
    return null;
}
