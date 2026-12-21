import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import * as helpers from "../src/shopAddress.mjs";
const labels = {shop_house:"House no.",shop_flat:"Flat no."};
const tr = key => labels[key] ?? key;
const address = {address1:" 12 Example Road  ",address2:"Ground floor",house:"3B",flat:"5A",area:"Mylapore, Chennai"};
test("formats the five address fields, skipping blanks and requiring street and area", () => {
    assert.equal(helpers.publicShopAddress(address,tr),"House no. 3B, Flat no. 5A, 12 Example Road, Ground floor, Mylapore, Chennai");
    assert.equal(helpers.publicShopAddress({address1:"Example Road",area:"Chennai"},tr),"Example Road, Chennai");
    assert.equal(helpers.publicShopAddress({...address,area:"  "},tr),"");
    const url = new URL(helpers.googleMapsSearch("10 A & B, சென்னை"));
    assert.equal(url.hostname,"www.google.com");
    assert.equal(url.searchParams.get("api"),"1");
    assert.equal(url.searchParams.get("query"),"10 A & B, சென்னை");
});
test("address details follow pin confirmation and only share on submit", async () => {
    let state=[], index=0; const requests=[];
    const react = {useState(initial){const at=index++; if (!(at in state)) state[at]=initial; return [state[at],v=>state[at]=typeof v==="function"?v(state[at]):v];},useRef(v){return {current:v};},useEffect(){}};
    const compiled=ts.transpileModule(readFileSync(new URL("../src/VendorLiveLocation.jsx",import.meta.url),"utf8"),{fileName:"VendorLiveLocation.jsx",compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    const module={exports:{}};
    const picker=()=>null;
    const modules={"react/jsx-runtime":jsxRuntime,react,"./ShopMapPicker":{__esModule:true,default:picker},"./i18n":{useLanguage:()=>({t:tr,message:tr})},"./auth":{authenticatedFetch:async (path,opts)=>{requests.push([path,opts]); return {ok:true};}},"./shopAddress.mjs":helpers,"./VendorLiveLocation.css":{}};
    new Function("module","exports","require",compiled)(module,module.exports,id=>modules[id]);
    function render(){index=0;return module.exports.default({vendorId:"synthetic-shop"});}
    function all(node,fn){if(Array.isArray(node))return node.flatMap(x=>all(x,fn));if(!node?.props)return [];return [...(fn(node)?[node]:[]),...all(node.props.children,fn)];}
    const button=(tree,label)=>all(tree,n=>n.type==="button"&&n.props.children===label)[0].props;
    render().props.onToggle({currentTarget:{open:true}});
    button(render(),"shop_enter_address").onClick();
    const mapStep=all(render(),n=>n.type===picker)[0];
    assert.ok(mapStep);
    assert.equal(all(render(),n=>n.type==="input").length,0);
    mapStep.props.onConfirm(helpers.exactPin(13.032,80.266));
    assert.equal(button(render(),"share_live").disabled,true);
    function input(name){const tree=render();const l=all(tree,n=>n.type==="label"&&n.props.children?.[0]?.type==="span"&&String(n.props.children[0].props.children[0]).startsWith(name))[0];return all(l,n=>n.type==="input")[0].props;}
    input("shop_address1").onChange({target:{value:"Example Road"}});
    input("shop_area").onChange({target:{value:"Chennai"}});
    assert.equal(requests.length,0);
    assert.equal(button(render(),"share_live").disabled,false);
    await all(render(),n=>n.type==="form")[0].props.onSubmit({preventDefault(){}});
    assert.equal(requests.length,1);
    assert.equal(requests[0][0],"/vendors/synthetic-shop/location/live");
    assert.deepEqual(JSON.parse(requests[0][1].body),{latitude:13.032,longitude:80.266,accuracy_m:null,label:"Example Road, Chennai"});
    button(render(),"shop_change_pin").onClick();
    assert.ok(all(render(),n=>n.type===picker)[0]);
    assert.equal(all(render(),n=>n.type==="input").length,0);
});
