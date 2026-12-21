import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const text=readFileSync(new URL("../src/api.ts",import.meta.url),"utf8").replace("import.meta.env.VITE_API_URL",'"https://mock.invalid/api/v1"');
const {outputText}=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const old={access_token:"old-access",refresh_token:"old-refresh"};
const rotated={access_token:"new-access",refresh_token:"new-refresh"};
const expired=config=>Object.assign(new Error("Unauthorized"),{config,response:{status:401},isAxiosError:true});
function make(network, refresh) {
  const store=new Map(),module={exports:{}},window={location:{hostname:"mock.invalid"},dispatchEvent:()=>{}};
  const sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  let req,failed,logout=[];
  const api=async config=>{
    config.headers??=new Headers();
    config=await req(config);
    try {return await network(config);}
    catch(error){return await failed(error);}
  };
  api.interceptors={request:{use:fn=>{req=fn;}},response:{use:(_ok,fail)=>{failed=fail;}}};
  const axios={create:()=>api,CanceledError:Error,isAxiosError:e=>e.isAxiosError,post:(url,body)=>{
     if(url.endsWith("/auth/logout")){logout.push(body.refresh_token);return Promise.resolve({});}
     return refresh(url,body);
  }};
  new Function("module","exports","require","sessionStorage","window",outputText)(module,module.exports,()=>({default:axios}),sessionStorage,window);
  return {...module.exports,logout,store};
}
test("simultaneous 401s share one staff refresh and retry with rotated credentials",async()=>{
  let rotations=0,resolve;
  const auth=make(async config=>{
    if(config.headers.get("Authorization")==="Bearer old-access")throw expired(config);
    return config.headers.get("Authorization");
  },()=>{rotations++;return new Promise(done=>{resolve=done;});});
  auth.saveAdminSession(old.access_token,old.refresh_token);
  const a=auth.api({url:"/admin/reports"}),b=auth.api({url:"/admin/vendors"});
  await tick();
  assert.equal(rotations,1);
  resolve({data:rotated});
  assert.deepEqual(await Promise.all([a,b]),["Bearer new-access","Bearer new-access"]);
});
test("old refresh cannot restore or retry staff actions after sign out and new login",async()=>{
  let resolve,requests=[];
  const auth=make(async config=>{requests.push(config.headers.get("Authorization"));throw expired(config);},
    ()=>new Promise(done=>{resolve=done;}));
  auth.saveAdminSession(old.access_token,old.refresh_token);
  const rejected=assert.rejects(auth.api({url:"/admin/vendors/demo/active",method:"PATCH"}),/Unauthorized/);
  await tick();
  auth.signOutAdmin();auth.saveAdminSession("different-access","different-refresh");
  resolve({data:rotated});
  await rejected;
  assert.deepEqual(requests,["Bearer old-access"]);
  assert.deepEqual(auth.logout,["old-refresh","new-refresh"]);
  assert.equal(auth.store.get("admin_refresh_token"),"different-refresh");
});
