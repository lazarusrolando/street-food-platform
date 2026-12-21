import axios from "axios";

const hostname = typeof window === "undefined" ? "localhost" : window.location.hostname || "localhost";
const apiBaseUrl = import.meta.env.VITE_API_URL || `http://${hostname}:8000/api/v1`;
const ACCESS = "admin_access_token";
const REFRESH = "admin_refresh_token";
let version = 0;
const session = () => ({version,access:sessionStorage.getItem(ACCESS),refresh:sessionStorage.getItem(REFRESH)});
export function saveAdminSession(access:string,refresh:string) {
  version++;
  sessionStorage.setItem(ACCESS,access);
  sessionStorage.setItem(REFRESH,refresh);
}
export function clearAdminSession() {
  version++;
  sessionStorage.removeItem(ACCESS);
  sessionStorage.removeItem(REFRESH);
}
function sameSession(snapshot:ReturnType<typeof session>) { return version===snapshot.version; }
async function revoke(refresh:string) {
  try { await axios.post(`${apiBaseUrl}/auth/logout`,{refresh_token:refresh},{timeout:15_000}); } catch { /* work offline */ }
}
export function signOutAdmin() {
  const {refresh}=session();
  clearAdminSession();
  if(refresh) void revoke(refresh);
}
export const api=axios.create({baseURL:apiBaseUrl,timeout:15_000});
const isAuth=(url="")=>/\/auth\/(login|register|refresh|logout)(\?|$)/.test(url);

api.interceptors.request.use(config=>{
  const active=session();
  // A retry holds the session it was started in. Never replay it as a new login.
  const tagged=config as typeof config & {_sessionVersion?:number;_access?:string|null};
  if(tagged._sessionVersion!==undefined && tagged._sessionVersion!==active.version) throw new axios.CanceledError();
  tagged._sessionVersion=active.version;
  tagged._access=null;
  if(!isAuth(config.url)&&active.access){
    config.headers.set("Authorization",`Bearer ${active.access}`);
    tagged._access=active.access;
  } else config.headers.delete("Authorization");
  return config;
});

let refreshing: {version:number;token:string;pending:Promise<string|null>} | null=null;
async function renew(prior:ReturnType<typeof session>) {
  const token=prior.refresh;
  if(!token)return null;
  try{
    const {data}=await axios.post(`${apiBaseUrl}/auth/refresh`,{refresh_token:token},{timeout:15_000});
    if(!sameSession(prior)) {
      if(typeof data?.refresh_token==="string")void revoke(data.refresh_token);
      return null;
    }
    if(typeof data?.access_token!=="string"||typeof data?.refresh_token!=="string")return null;
    sessionStorage.setItem(ACCESS,data.access_token);
    sessionStorage.setItem(REFRESH,data.refresh_token);
    return data.access_token as string;
  } catch(error) {
    if(sameSession(prior)&&session().refresh===token&&axios.isAxiosError(error)&&[401,403].includes(error.response?.status??0)){
      clearAdminSession();
      window.dispatchEvent(new Event("admin-session-expired"));
    }
    return null;
  }
}

api.interceptors.response.use(response=>response,async error=>{
  const original=error.config;
  if(error.response?.status!==401||!original||original._retry||isAuth(original.url)||original.signal?.aborted)throw error;
  const active=session();
  if(original._sessionVersion!==active.version||!original._access||!active.refresh)throw error;
  original._retry=true;
  if(active.access&&active.access!==original._access)return api(original);
  if(refreshing?.version!==active.version||refreshing.token!==active.refresh){
    const pending=renew(active);
    refreshing={version:active.version,token:active.refresh,pending};
    const clean=()=>{if(refreshing?.pending===pending)refreshing=null;};
    void pending.then(clean,clean);
  }
  const next=await refreshing.pending;
  if(!next||!sameSession(active)||original.signal?.aborted)throw error;
  return api(original);
});
export const message = (error: unknown) => axios.isAxiosError(error)
  ? error.response?.data?.detail?.message || "Request failed. Check the API and try again."
  : "Something went wrong.";

export type Report = { id: string; reporter_name: string; target_type: string; target_id: string; reason: string; details?: string; status: string; created_at: string };
export type Vendor = { id: string; name: string; vendor_type: string; verification_level: string; is_active: boolean; status: string; created_at: string };
export type User = { id: string; email?: string; phone_number?: string; display_name: string; platform_role: string; is_active: boolean; created_at: string };
