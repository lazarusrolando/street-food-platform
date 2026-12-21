import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

const response=(body,status=200)=>({ok:status<400,status,json:async()=>body});
const wait=()=>new Promise(resolve=>setImmediate(resolve));
function harness(file,authenticatedFetch,fetch=()=>Promise.resolve(response([])),browser=null){
    const state=[],refs=[],effects=[],dependencies=[],cleanups=[];
    let i=0,j=0,e=0,first=true;
    let session={user:{id:"user1",display_name:"Before"}};
    const react={useState(value){const k=i++;if(!(k in state))state[k]=typeof value==="function"?value():value;return [state[k],value=>{state[k]=typeof value==="function"?value(state[k]):value;}];},
        useRef(value){return refs[j]??(refs[j++]={current:value});},useEffect(fn,deps){const n=e++;if(first||browser&&deps?.some((value,k)=>value!==dependencies[n]?.[k])){dependencies[n]=deps;effects.push(()=>{cleanups[n]?.();cleanups[n]=fn();});}}};
    react.useRef=value=>{const k=j++;return refs[k]??(refs[k]={current:value});};
    const modules={"./apiBaseUrl":{API_BASE_URL:"http://test"},react,"react/jsx-runtime":jsx,"./auth":{authenticatedFetch,getSession:()=>session,saveSession:value=>{session=value;},clearSession:()=>{session=null;}},
        "./webTheme.mjs":{readTheme:()=>"system",setTheme:value=>value},"./i18n":{useLanguage:()=>({t:k=>k,locale:"en-IN"})},"./WebAccount.css":{},"./NavIcon":{default:()=>null}};
    const src=readFileSync(new URL("../src/"+file,import.meta.url),"utf8");
    const {outputText}=ts.transpileModule(src,{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
    const module={exports:{}};
    new Function("module","exports","require","fetch","document","setInterval","clearInterval",outputText)
        (module,module.exports,id=>modules[id],fetch,browser?.document,browser?.setInterval,browser?.clearInterval);
    return props=>{i=0;j=0;e=0;const element=module.exports.default(props);first=false;effects.splice(0).forEach(fn=>fn());return element;};
}
function nodes(node,condition){
    if(Array.isArray(node))return node.flatMap(x=>nodes(x,condition));
    if(!node?.props)return [];
    return [...(condition(node)?[node]:[]),...nodes(node.props.children,condition)];
}
const find=(tree,type)=>nodes(tree,node=>node.type===type)[0].props;
const byText=(tree,label)=>nodes(tree,node=>node.type==="button"&&node.props.children===label)[0].props;
test("web profile loads and saves account data, reads notifications, and saves preferences",async()=>{
    const calls=[],updated=[];
    const render=harness("WebAccount.jsx",async(path,init={})=>{
        calls.push([path,init.method??"GET",init.body&&JSON.parse(init.body)]);
        if(path==="/auth/me")return response({id:"user1",display_name:"New name"});
        if(path==="/notifications/preferences")return response({favorites:!!init.body});
        if(path==="/notifications?limit=50")return response([{id:"notice1",title:"Fixture",body:"New update",created_at:"2026-12-01T00:00:00Z"}]);
        if(path==="/notifications/notice1/read")return response(null,204);
        throw new Error("Unexpected request");
    });
    const draw=()=>render({account:{id:"user1",display_name:"Before"},onUser:user=>updated.push(user)});
    find(draw(),"input").onChange({target:{value:"New name"}});
    find(draw(),"form").onSubmit({preventDefault(){}});await wait();
    assert.equal(updated[0].display_name,"New name");
    byText(draw(),"notifications_title").onClick();await wait();
    const box=nodes(draw(),node=>node.type==="input"&&node.props.type==="checkbox")[1].props;
    assert.equal(box.checked,false);
    box.onChange({target:{checked:true}});await wait();
    assert.equal(nodes(draw(),node=>node.type==="input"&&node.props.type==="checkbox")[1].props.checked,true);
    find(find(draw(),"li").children,"button").onClick();await wait();
    assert.equal(find(draw(),"li")["data-unread"],false);
    assert.deepEqual(calls.map(row=>row.slice(0,2)),[["/auth/me","PATCH"],["/notifications/preferences","GET"],["/notifications?limit=50","GET"],["/notifications/preferences","PATCH"],["/notifications/notice1/read","PATCH"]]);
});
test("an open web inbox picks up mobile preference and read changes, without overwriting a local save",async()=>{
    let tick, deferred;
    let prefs={vendor_updates:true}, inbox=[{id:"n",title:"Test",body:"Text",created_at:"2026-12-01T00:00:00Z"}];
    const browser={document:{hidden:false,addEventListener(){},removeEventListener(){}},
        setInterval:callback=>{tick=callback;return 1;},clearInterval(){}};
    const render=harness("WebAccount.jsx",async(path,opts={})=>{
        if(path==="/notifications/preferences"){
            if(opts.method==="PATCH"){prefs={...prefs,...JSON.parse(opts.body)};return response(prefs);}
            if(deferred)return await new Promise(resolve=>{deferred=resolve;});
            return response(prefs);
        }
        if(path==="/notifications?limit=50")return response(inbox);
        throw new Error("Unexpected request");
    },undefined,browser);
    const draw=()=>render({account:{id:"user1",display_name:"Before"}});
    const box=()=>nodes(draw(),node=>node.type==="input"&&node.props.type==="checkbox")[0].props;
    byText(draw(),"notifications_title").onClick();
    draw();
    await wait();
    assert.equal(box().checked,true);
    prefs={vendor_updates:false};
    inbox=[{...inbox[0],read_at:"2026-12-01T00:01:00Z"}];
    await tick();
    assert.equal(box().checked,false);
    assert.equal(find(draw(),"li")["data-unread"],false);
    deferred=true;
    const oldTick=tick();
    await wait();
    box().onChange({target:{checked:true}});
    await wait();
    assert.equal(box().checked,true);
    deferred(response({vendor_updates:false}));
    await oldTick;
    assert.equal(box().checked,true);
});
test("web save and unsave use the same account-level favorites as Android",async()=>{
    const calls=[];
    const render=harness("WebFavoriteButton.jsx",async(path,init)=>{
        calls.push([path,init.method??"GET"]); return init.method?response(null,204):response([]);
    });
    const draw=()=>render({vendorId:"shop1",userId:"user1"});
    draw();await wait();
    await byText(draw(),"save_vendor").onClick();
    await byText(draw(),"unsave_vendor").onClick();
    assert.deepEqual(calls,[["/discovery/favorites","GET"],["/discovery/favorites/shop1","PUT"],["/discovery/favorites/shop1","DELETE"]]);
});
test("web customer can submit the three Android review ratings; guests cannot post",async()=>{
    const calls=[];
    const render=harness("WebVendorReviews.jsx",async(path,init)=>{calls.push([path,JSON.parse(init.body)]);return response({},201);});
    const draw=()=>render({vendorId:"shop1",userId:"user1"});
    draw();await wait();
    find(draw(),"select").onChange({target:{value:"3"}});
    find(draw(),"textarea").onChange({target:{value:"  Nice lunch  "}});
    await find(draw(),"form").onSubmit({preventDefault(){}});
    assert.deepEqual(calls,[["/discovery/vendors/shop1/reviews",{food_rating:3,hygiene_rating:5,value_rating:5,comment:"Nice lunch"}]]);
    const guest=harness("WebVendorReviews.jsx",()=>assert.fail("guest posted a review"));
    assert.equal(nodes(guest({vendorId:"shop1"}),node=>node.type==="form").length,0);
});
test("theme selection and the optional driver shortcut are exposed in profile",()=>{
    const render=harness("WebAccount.jsx",()=>assert.fail("theme must be browser-local"));
    const account={id:"user1",display_name:"Test"};
    assert.equal(nodes(render({account}),node=>node.type==="button"&&node.props.children==="driver_deliveries").length,0);
    let opened=0;
    const draw=()=>render({account,onDriver:()=>opened++});
    find(draw(),"select").onChange({target:{value:"dark"}});
    assert.equal(find(draw(),"select").value,"dark");
    byText(draw(),"driver_deliveries").onClick();
    assert.equal(opened,1);
});

test("deletion needs password plus final action; cancel and bad passwords do not sign out",async()=>{
    const calls=[];
    let signOuts=0;
    let status=401;
    const render=harness("WebAccount.jsx",async(path,init,retry)=>{
        calls.push([path,init?.method??"GET",init?.body&&JSON.parse(init.body),retry]);
        if(!init)return response({id:"user1"});
        return response(null,status);
    });
    const draw=()=>render({account:{id:"user1",display_name:"Test"},onSignOut:()=>signOuts++});
    const proceed=()=>find(draw(),"form").onSubmit({preventDefault(){}});
    const enter=()=>{byText(draw(),"delete_account").onClick();assert.equal(find(draw(),"input").value,"");};
    enter();proceed();
    assert.equal(byText(draw(),"continue_delete").disabled,true);
    find(draw(),"input").onChange({target:{value:"dummy fixture"}});
    proceed();assert.equal(calls.length,0);
    byText(draw(),"cancel").onClick();
    assert.equal(calls.length,0);
    enter();find(draw(),"input").onChange({target:{value:"dummy fixture"}});
    proceed();byText(draw(),"delete_account").onClick();await wait();
    assert.deepEqual(calls,[["/auth/me","GET",undefined,undefined],["/auth/me","DELETE",{password:"dummy fixture"},false]]);
    assert.equal(signOuts,0);
    assert.equal(find(draw(),"input").value,"");
    assert.equal(nodes(draw(),node=>node.props.role==="alert")[0].props.children,"web_delete_verify");
    status=204;
    find(draw(),"input").onChange({target:{value:"dummy fixture 2"}});
    proceed();byText(draw(),"delete_account").onClick();await wait();
    assert.equal(signOuts,1);
    assert.deepEqual(calls.at(-1),["/auth/me","DELETE",{password:"dummy fixture 2"},false]);
});
test("storefront profile button shows the saved name, updates on rename, and falls back for unnamed users",()=>{
    const render=harness("HeaderProfileButton.jsx",()=>assert.fail("profile label does not fetch"));
    let opens=0;
    const draw=(displayName)=>render({displayName,profileLabel:"Localized profile",onOpen:()=>opens++});
    const first=draw("  John Paul  ");
    assert.equal(find(first,"bdi").children,"John Paul");
    assert.equal(first.props["aria-label"],"Localized profile: John Paul");
    first.props.onClick();
    assert.equal(opens,1);
    assert.equal(find(draw("New name"),"bdi").children,"New name");
    assert.equal(find(draw("  "),"bdi").children,"Localized profile");
    assert.equal(find(draw(undefined),"bdi").children,"Localized profile");
});