import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const text=readFileSync(new URL("../src/auth.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const reply=(status,data)=>({ok:status<400,status,json:async()=>data});
const user=id=>({id,display_name:id});
const tokens=name=>({access_token:name+"-access",refresh_token:name+"-refresh"});
function make(fetch){
    const database=new Map(),module={exports:{}};
    const storage={getItem:k=>database.get(k)??null,setItem:(k,v)=>database.set(k,v),removeItem:k=>database.delete(k)};
    new Function("module","exports","require","sessionStorage","fetch",outputText)(module,module.exports,()=>({API_BASE_URL:"http://mock"}),storage,fetch);
    return module.exports;
}
test("parallel 401 responses use one refresh token rotation",async()=>{
    let rotations=0,resolveRefresh;
    const requests=[];
    const auth=make(async (url,init)=>{
        if(url.endsWith("/auth/refresh")){
            rotations++;
            return new Promise(resolve=>{resolveRefresh=resolve;});
        }
        const access=init.headers.get("Authorization");
        requests.push(access);
        return reply(access==="Bearer old-access"?401:200);
    });
    auth.saveSession({user:user("a"),tokens:tokens("old")});
    const first=auth.authenticatedFetch("/first");
    const second=auth.authenticatedFetch("/second");
    await wait();
    assert.equal(rotations,1);
    resolveRefresh(reply(200,tokens("new")));
    assert.deepEqual((await Promise.all([first,second])).map(r=>r.status),[200,200]);
    assert.deepEqual(requests,["Bearer old-access","Bearer old-access","Bearer new-access","Bearer new-access"]);
});
test("a refresh that crosses sign-out never retries under a different account",async()=>{
    let resolveRefresh;
    const requests=[],revoked=[];
    const auth=make(async (url,init)=>{
        if(url.endsWith("/auth/refresh"))return new Promise(resolve=>{resolveRefresh=resolve;});
        if(url.endsWith("/auth/logout")){revoked.push(JSON.parse(init.body).refresh_token);return reply(204);}
        requests.push(init.headers.get("Authorization"));
        return reply(401);
    });
    auth.saveSession({user:user("a"),tokens:tokens("old")});
    const job=auth.authenticatedFetch("/driver",{method:"PUT"});
    await wait();
    await auth.signOut();
    auth.saveSession({user:user("b"),tokens:tokens("next-user")});
    resolveRefresh(reply(200,tokens("replacement")));
    assert.equal((await job).status,401);
    assert.deepEqual(revoked,["old-refresh","replacement-refresh"]);
    assert.deepEqual(requests,["Bearer old-access"]);
    assert.equal(auth.getSession().tokens.refresh_token,"next-user-refresh");
});
