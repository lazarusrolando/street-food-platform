import assert from "node:assert/strict";
import {test} from "node:test";
import {googleShopPreview,previewDocument,allowShopMapNavigation,previewBase} from "../src/components/googleShopPreview.mjs";

test("Google preview uses only the public pin and supported language, without a key or credentials",()=>{
  const p={latitude:13.0827,longitude:80.2707,address:"not forwarded"};
  const url=new URL(googleShopPreview(p,"ta"));
  assert.equal(url.origin,"https://www.google.com");
  assert.deepEqual(Object.fromEntries(url.searchParams),{q:"13.08270,80.27070",z:"16",output:"embed",hl:"ta"});
  assert.match(previewDocument(p,"ta"),/<iframe[^>]*src="https:\/\/www\.google\.com\/maps\?q=13\.08270%2C80\.27070&amp;z=16&amp;output=embed&amp;hl=ta"/);
  assert.ok(!previewDocument(p,"ta").includes(p.address));
  assert.equal(googleShopPreview({latitude:100,longitude:80},"en"),null);
  assert.equal(googleShopPreview({latitude:13,longitude:NaN},"en"),null);
});
test("maps preview permits only Google HTTPS embed navigation and the local document",()=>{
 for(const url of [previewBase,"about:blank","https://www.google.com/maps?q=1","https://www.google.com/maps/embed?pb=x"]) assert.equal(allowShopMapNavigation(url),true);
 for(const url of ["https://www.google.com.evil.test/maps","https://www.google.com/search","http://www.google.com/maps","file:///test","intent://maps"]) assert.equal(allowShopMapNavigation(url),false);
});


test("Android shop keeps the native map until timeout, then selects the embedded preview",async()=>{
  const {readFileSync}=await import("node:fs");
  const {default:ts}=await import("typescript");
  const jsx=await import("react/jsx-runtime");
  const source=readFileSync(new URL("../src/components/VendorGoogleMap.jsx",import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{fileName:"VendorGoogleMap.jsx",compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
  const module={exports:{}};
  let status="loading",retries=0;
  const modules={"react/jsx-runtime":jsx,react:{useRef:()=>({current:null}),useEffect:()=>{},useState:value=>[value,()=>{}],useMemo:fn=>fn()},
    "react-native":{View:"View",ActivityIndicator:"Spinner",Text:"Text"},"react-native-maps":{__esModule:true,default:"MapView",Marker:"Marker"},"react-native-webview":{WebView:"WebView"},
    "../theme":{colors:{},radius:{}},"../i18n":{useLanguage:select=>select({language:"en",t:key=>key})},"./UI":{Button:"Button"},
    "./GoogleMapTheme":{GoogleMapStatus:"GoogleMapStatus",useGoogleMap:()=>({status,attempt:0,mapProps:{provider:"google"},retry:()=>retries++})},
    "./googleShopPreview.mjs":{previewDocument,previewBase,allowShopMapNavigation}};
  new Function("module","exports","require",outputText)(module,module.exports,id=>modules[id]);
  const p={point:{latitude:13.0827,longitude:80.2707},name:"Fixture"};
  assert.equal(module.exports.default(p).props.children.props.children[0].type,"MapView");
  status="loaded";
  assert.equal(module.exports.default(p).props.children.props.children[0].props.provider,"google");
  status="slow";
  const fallback=module.exports.default(p).props.children;
  assert.equal(fallback.type(fallback.props).props.children.type,"WebView");
  assert.match(fallback.type(fallback.props).props.children.props.source.html,/output=embed/);
  fallback.props.onRetry(); assert.equal(retries,1);
});
