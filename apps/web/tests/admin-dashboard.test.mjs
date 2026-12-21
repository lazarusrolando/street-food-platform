import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
const source=readFileSync(new URL("../src/VendorDashboard.jsx",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{fileName:"VendorDashboard.jsx",compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function harness(fetcher){
 const state=[],effects=[];let index,first=true;
 const react={useState(value){const n=index++;if(!(n in state))state[n]=typeof value==="function"?value():value;return [state[n],next=>state[n]=typeof next==="function"?next(state[n]):next];},useRef:()=>({current:null}),useEffect(fn){if(first)effects.push(fn);}};
 const stub={__esModule:true,default:()=>null};
 const deps={"react/jsx-runtime":jsxRuntime,react,"./i18n":{useLanguage:()=>({t:key=>key}),enumLabel:(_t,key)=>key},"./auth":{authenticatedFetch:fetcher},"./VendorLiveLocation":stub,"./NavIcon":stub,"./ShopOffers":{ShopOfferSettings:()=>null},"./AdminShopOrders":stub,"./AdminShopMenu.jsx":stub,"./AdminShopSchedule.jsx":stub,"./AdminShopDashboard.css":{}};
 const module={exports:{}};
 new Function("module","exports","require","document",compiled)(module,module.exports,id=>deps[id],{activeElement:null});
 return ()=>{index=0;const tree=module.exports.default({open:true,onClose(){}});if(first){first=false;effects.forEach(fn=>fn());}return tree;};
}
function all(node,p){if(Array.isArray(node))return node.flatMap(child=>all(child,p));if(!node?.props)return [];return [...(p(node)?[node]:[]), ...all(node.props.children,p)];}
const button=(tree,name)=>all(tree,n=>n.type==="button"&&n.props.children===name)[0];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});
test("a server-denied session cannot see the create-shop control",async()=>{
 const requests=[];const render=harness(async (path,init)=>{requests.push([path,init?.method]);return response(403,{});});
 render();await settle();const tree=render();
 assert.equal(button(tree,"add_business"),undefined);
 assert.ok(all(tree,n=>n.props.role==="alert").length);
 assert.deepEqual(requests,[["/vendors/mine",undefined]]);
});
test("an empty admin shop list can create the first shop and selects it immediately",async()=>{
 const writes=[];
 const shop={id:"fixture-id",name:"Example stall",vendor_type:"cart",status:"closed",delivery_enabled:false,delivery_fee:0,delivery_radius_m:3000};
 const render=harness(async (path,init)=>{
   if(path==="/vendors/mine")return response(200,[]);
   writes.push([path,init.method,JSON.parse(init.body)]);return response(201,shop);
 });
 render();await settle();button(render(),"add_business").props.onClick();
 all(render(),node=>node.type==="input")[0].props.onChange({target:{value:" Example stall "}});
 assert.deepEqual(writes,[]);
 await all(render(),node=>node.type==="form")[0].props.onSubmit({preventDefault(){}});
 assert.deepEqual(writes,[["/vendors","POST",{name:"Example stall",vendor_type:"cart",description:null}]]);
 const updated=render();
 assert.ok(all(updated,node=>node.type==="strong"&&node.props.children==="Example stall").length);
 assert.ok(button(updated,"admin_shop_settings"));
 assert.ok(button(updated,"manage_menu"));
 assert.ok(button(updated,"weekly_schedule"));
 assert.ok(button(updated,"vendor_orders"));
});
