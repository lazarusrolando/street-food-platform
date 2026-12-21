import {test} from "node:test";
import * as theme from "../src/googleMapTheme.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import * as helpers from "../src/shopAddress.mjs";
const source=readFileSync(new URL("../src/ShopMapPicker.jsx",import.meta.url),"utf8");
function harness(key, onConfirm, authenticatedFetch){
  const compiled=ts.transpileModule(source.replace("import.meta.env.VITE_GOOGLE_MAPS_JS_KEY",JSON.stringify(key)),{fileName:"ShopMapPicker.jsx",compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const state=[],refs=[],effects=[];
  let si,ri,initial=true;
  const react={useState(v){const i=si++;if(!(i in state))state[i]=v;return [state[i],next=>state[i]=typeof next==="function"?next(state[i]):next];},useRef(v){const i=ri++;return refs[i]??=( {current:v} );},useEffect(fn){if(initial)effects.push(fn);}};
  const me={exports:{}};
  const deps={"react/jsx-runtime":jsxRuntime,react,"./i18n":{useLanguage:()=>({t:k=>k,language:"en"})},"./NavIcon":{default:()=>null},"./shopAddress.mjs":helpers, "./googleMapTheme.mjs":theme,"./auth":{authenticatedFetch}};
  new Function("module","exports","require",compiled)(me,me.exports,x=>deps[x]);
  function render(){si=0;ri=0;const tree=me.exports.default({initialPin:null,onConfirm});initial=false;return tree;}
  return {render,effects,refs};
}
function findAll(node,p){
  if(Array.isArray(node))return node.flatMap(n=>findAll(n,p));
  if(!node?.props)return [];
  return [...(p(node)?[node]:[]),...findAll(node.props.children,p)];
}
const button=(tree,label)=>findAll(tree,n=>n.type==="button"&&n.props.children===label)[0].props;
const latlng=(a,b)=>({lat:()=>a,lng:()=>b});
test("Google Maps starts without a confirmable default, then confirms the moved center", async () => {
  const picked=[];const h=harness("test-browser-key",pin=>picked.push(pin));
  let map;
  class FakeMap{
    constructor(_el,options){this.handlers={};map=this;this.pos=latlng(options.center.lat,options.center.lng);}
    getCenter(){return this.pos;}
    addListener(name,fn){this.handlers[name]=fn;return {remove:()=>delete this.handlers[name]};}
    setCenter(p){this.pos=p;}
  }
  globalThis.window={google:{maps:{importLibrary:async()=>({Map:FakeMap})}}};
  h.render();h.refs[0].current={};const cleanup=h.effects.map(f=>f());
  try{
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    map.handlers.idle();
    assert.equal(button(h.render(),"shop_confirm_pin").disabled,true);
    const origin=map.getCenter();
    map.handlers.click({latLng:latlng(13.04,80.25)});map.handlers.idle();
    map.pos=latlng(13.041,80.251);map.handlers.idle();
    assert.equal(button(h.render(),"shop_confirm_pin").disabled,false);
    button(h.render(),"shop_confirm_pin").onClick();
    assert.deepEqual(picked,[{latitude:13.041,longitude:80.251,accuracy_m:null}]);
    map.pos=origin;map.handlers.idle();
    globalThis.window.gm_authFailure();
    const fallback=findAll(h.render(),n=>n.type==="iframe")[0];
    assert.match(fallback.props.src,/q=13\.0827%2C80\.2707/);
    button(h.render(),"shop_confirm_pin").onClick();
    assert.deepEqual(picked.at(-1),{latitude:13.0827,longitude:80.2707,accuracy_m:null});
  }finally{cleanup.forEach(f=>f?.());delete globalThis.window;}
});
test("without a browser key, GPS provides a pin preview and still needs explicit confirmation", () => {
  const picked=[];const h=harness("",p=>picked.push(p));
  const old=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{geolocation:{getCurrentPosition:fn=>fn({coords:{latitude:13.04,longitude:80.25,accuracy:18}})}}});
  try{
    assert.equal(button(h.render(),"shop_confirm_pin").disabled,true);
    button(h.render(),"use_current_location").onClick();
    assert.equal(findAll(h.render(),n=>n.type==="iframe").length,1);
    assert.equal(picked.length,0);
    button(h.render(),"shop_confirm_pin").onClick();
    assert.deepEqual(picked,[{latitude:13.04,longitude:80.25,accuracy_m:18}]);
  }finally {if(old)Object.defineProperty(globalThis,"navigator",old);else delete globalThis.navigator;}
});


test("Places search uses the authenticated backend and waits for explicit pin confirmation", async ()=>{
  const picked=[],calls=[];
  const h=harness("test-browser-key",p=>picked.push(p),async (path,init)=>{
    calls.push([path,JSON.parse(init.body)]);
    return {ok:true,json:async()=>({places:[{id:"sample",name:"Central",address:"Chennai",latitude:13.082,longitude:80.275}]})};
  });
  let map;
  class FakeMap {
    constructor(_el,opts){map=this;this.handlers={};this.pos=latlng(opts.center.lat,opts.center.lng);}
    getCenter(){return this.pos;}
    addListener(name,fn){this.handlers[name]=fn;return {remove:()=>delete this.handlers[name]};}
    setZoom(){}
    setCenter(p){this.pos=latlng(p.lat,p.lng);}
  }
  globalThis.window={google:{maps:{importLibrary:async(name)=>{
    assert.equal(name,"maps");
    return {Map:FakeMap};
  }}}};
  h.render();h.refs[0].current={};const cleanup=h.effects.map(f=>f());
  try {
    await Promise.resolve();await Promise.resolve();await Promise.resolve();map.handlers.idle();
    findAll(h.render(),n=>n.type==="input")[0].props.onChange({target:{value:"Chennai Central"}});
    await findAll(h.render(),n=>n.type==="form")[0].props.onSubmit({preventDefault(){}});
    assert.deepEqual(calls,[["/vendors/place-search",{query:"Chennai Central",language:"en"}]]);
    findAll(h.render(),n=>n.type==="ul")[0].props.children[0].props.children.props.onClick();
    assert.equal(picked.length,0);
    button(h.render(),"shop_confirm_pin").onClick();
    assert.deepEqual(picked,[{latitude:13.082,longitude:80.275,accuracy_m:null}]);
  }finally{cleanup.forEach(f=>f?.());delete globalThis.window;}
});

const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
async function searchFor(h,query){
  findAll(h.render(),n=>n.type==="input")[0].props.onChange({target:{value:query}});
  return findAll(h.render(),n=>n.type==="form")[0].props.onSubmit({preventDefault(){}});
}
const resultFixture={id:"demo-place",name:"Synthetic Market",address:"Demo street",latitude:13.041,longitude:80.251};
const fakeSearch=async()=>({ok:true,json:async()=>({places:[resultFixture]})});

test("search and confirm work when interactive Google Maps has no key",async()=>{
  const picked=[]; const h=harness("",pin=>picked.push(pin),fakeSearch);
  await searchFor(h,"Synthetic Market");
  assert.equal(button(h.render(),"shop_confirm_pin").disabled,true);
  assert.equal(findAll(h.render(),n=>n.type==="iframe").length,0);
  findAll(h.render(),n=>n.type==="ul")[0].props.children[0].props.children.props.onClick();
  const preview=findAll(h.render(),n=>n.type==="iframe")[0];
  assert.equal(new URL(preview.props.src).hostname,"www.google.com");
  assert.equal(new URL(preview.props.src).searchParams.get("q"),"13.041,80.251");
  assert.equal(preview.props.style.pointerEvents,"none");
  assert.deepEqual(picked,[]);
  button(h.render(),"shop_confirm_pin").onClick();
  assert.deepEqual(picked,[{latitude:13.041,longitude:80.251,accuracy_m:null}]);
});

test("late initialization cannot replace a place chosen while the interactive map is loading",async()=>{
  let resolveMap,map;
  class FakeMap{
    constructor(_el,opts){map=this;this.handlers={};this.pos=latlng(opts.center.lat,opts.center.lng);}
    getCenter(){return this.pos;}
    addListener(name,fn){this.handlers[name]=fn;return {remove:()=>delete this.handlers[name]};}
    setZoom(){}
    setCenter(p){this.pos=latlng(p.lat,p.lng);}
  }
  globalThis.window={google:{maps:{importLibrary:()=>new Promise(resolve=>{resolveMap=resolve;})}}};
  const picked=[]; const h=harness("test-key",p=>picked.push(p),fakeSearch);
  h.render();h.refs[0].current={};const cleanup=h.effects.map(f=>f());
  try {
    await flush();
    assert.equal(button(h.render(),"use_current_location").disabled,false);
    await searchFor(h,"Synthetic Market");
    findAll(h.render(),n=>n.type==="ul")[0].props.children[0].props.children.props.onClick();
    assert.equal(findAll(h.render(),n=>n.type==="iframe").length,1);
    assert.equal(button(h.render(),"shop_confirm_pin").disabled,false);
    resolveMap({Map:FakeMap});await flush();map.handlers.idle();
    assert.equal(map.getCenter().lat(),13.041);
    assert.equal(findAll(h.render(),n=>n.type==="iframe").length,0);
    button(h.render(),"shop_confirm_pin").onClick();
    assert.deepEqual(picked,[{latitude:13.041,longitude:80.251,accuracy_m:null}]);
  } finally {cleanup.forEach(f=>f?.());delete globalThis.window;}
});

test("search remains available after the JavaScript map fails",async()=>{
  globalThis.window={google:{maps:{importLibrary:async()=>{throw new Error("simulated failure");}}}};
  const h=harness("test-key",()=>assert.fail("selection must not publish or confirm by itself"),fakeSearch);
  h.render();h.refs[0].current={};const cleanup=h.effects.map(f=>f());
  try {
    await flush();
    assert.ok(findAll(h.render(),n=>n.type==="p"&&n.props.children==="shop_map_picker_fallback").length);
    await searchFor(h,"Synthetic Market");
    assert.equal(findAll(h.render(),n=>n.type==="ul")[0].props.children.length,1);
    assert.equal(button(h.render(),"shop_confirm_pin").disabled,true);
  } finally {cleanup.forEach(f=>f?.());delete globalThis.window;}
});
