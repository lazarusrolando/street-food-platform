import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import * as helpers from "../src/components/shopAddress.mjs";
const address={address1:" 12 Example Street ",address2:"Near market",house:"3B",flat:"5",area:"Chennai"};
test("an address requires street and area; optional fields and Unicode are preserved",()=>{
  const translate=k=>({shop_house:"House no.",shop_flat:"Flat no."})[k];
  assert.equal(helpers.shopAddressLabel({...address,area:" "},translate),"");
  assert.equal(helpers.shopAddressLabel(address,translate),"House no. 3B, Flat no. 5, 12 Example Street, Near market, Chennai");
  assert.equal(helpers.shopAddressLabel({address1:"மயிலாப்பூர்",area:"சென்னை"},translate),"மயிலாப்பூர், சென்னை");
  assert.equal(helpers.liveLocationPayload(helpers.shopPin(13,80),"x".repeat(181),true),null);
  assert.equal(helpers.liveLocationPayload(helpers.shopPin(13,80),"",true),null);
  assert.equal(helpers.shopPin(91,80),null);
});
function harness(file,deps){
  const state=[],effects=[],refs=[];let i,r,init=true;
  const react={useState(v){const n=i++;if(!(n in state))state[n]=v;return [state[n],next=>state[n]=typeof next==="function"?next(state[n]):next];},useRef(v){const j=r++;return refs[j]??={current:v};},useEffect(fn){if(init)effects.push(fn);}};
  const source=readFileSync(new URL("../src/components/"+file,import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
  const module={exports:{}};
  const modules={"react/jsx-runtime":jsxRuntime,react,"../i18n":{useLanguage:select=>select({t:k=>k,language:"en"})},"./shopAddress.mjs":helpers,"../theme":{colors:{},radius:{}},...deps};
  new Function("module","exports","require",outputText)(module,module.exports,id=>modules[id]);
  return {render(props){i=0;r=0;const out=module.exports.default(props);if(init){init=false;effects.forEach(fn=>fn());}return out;},refs};
}
function all(node,fn){if(Array.isArray(node))return node.flatMap(n=>all(n,fn));if(!node?.props)return [];return [...(fn(node)?[node]:[]),...all(node.props.children,fn)];}
const named=(tree,type,name,key="title")=>all(tree,n=>n.type===type&&n.props[key]===name)[0].props;
const native={Modal:"Modal",ScrollView:"ScrollView",Keyboard:{dismiss(){}},Pressable:"Pressable",StyleSheet:{absoluteFill:{}},Text:"Text",TextInput:"TextInput",View:"View"};
test("Android picker does not confirm its default, but confirms a user-moved point",()=>{
  const confirmed=[];
  const h=harness("ShopMapPicker.jsx",{"react-native":native,"react-native-safe-area-context":{SafeAreaView:"SafeAreaView"},"react-native-maps":{__esModule:true,default:"MapView"},"expo-location":{},"./MaterialIcon":{__esModule:true,default:"MaterialIcon"},"./UI":{Button:"Button"},"./GoogleMapTheme":{useGoogleMap:()=>({attempt:0,status:"loaded",mapProps:{provider:"google"}}),GoogleMapStatus:"GoogleMapStatus"}});
  const render=()=>h.render({onConfirm:p=>confirmed.push(p)});
  const map=all(render(),n=>n.type==="MapView")[0].props;
  assert.equal(map.provider,"google");
  assert.equal(named(render(),"Button","shop_confirm_pin").disabled,true);
  map.onRegionChangeComplete({latitude:13,longitude:80},{isGesture:false});
  assert.equal(named(render(),"Button","shop_confirm_pin").disabled,true);
  map.onPanDrag();
  map.onRegionChangeComplete({latitude:13.04,longitude:80.25},{isGesture:true});
  named(render(),"Button","shop_confirm_pin").onPress();
  assert.deepEqual(confirmed,[{latitude:13.04,longitude:80.25,accuracy_m:null}]);
});
test("Android address form unlocks only after pin confirmation and does not post until Share",async()=>{
  const requests=[];
  const h=harness("VendorLiveLocation.jsx",{"react-native":native,"expo-location":{},"@tanstack/react-query":{useQueryClient:()=>({invalidateQueries:()=>Promise.resolve()})},"./UI":{Button:"Button",Chip:"Chip",Field:"Field"},"./ShopMapPicker":{__esModule:true,default:"ShopMapPicker"},"../api/client":{api:{post:async(path,body)=>requests.push({path,body})},errorMessage:()=>""}});
  const render=()=>h.render({vendorId:"test-shop",locked:false});
  named(render(),"Button","share_live").onPress();
  named(render(),"Chip","shop_enter_address","label").onPress();
  assert.equal(all(render(),n=>n.type==="Field").length,0);
  all(render(),n=>n.type==="ShopMapPicker")[0].props.onConfirm(helpers.shopPin(13.04,80.25));
  assert.equal(named(render(),"Button","share_live").disabled,true);
  named(render(),"Field","shop_address1 *","label").onChangeText("Example Street");
  named(render(),"Field","shop_area *","label").onChangeText("Chennai");
  assert.equal(named(render(),"Button","share_live").disabled,false);
  assert.deepEqual(requests,[]);
  await named(render(),"Button","share_live").onPress();
  assert.deepEqual(requests,[{path:"/vendors/test-shop/location/live", body:{latitude:13.04,longitude:80.25,accuracy_m:null,label:"Example Street, Chennai"}}]);
});
test("area search centers the picker but still waits for confirmation",async()=>{
  const confirmed=[],searches=[];
  const api={post:async (path,body)=>{searches.push({path,body});return {data:{places:[{id:"test",name:"T. Nagar",address:"Chennai",latitude:13.06,longitude:80.21}]}};}};
  const h=harness("ShopMapPicker.jsx",{"react-native":native,"react-native-safe-area-context":{SafeAreaView:"SafeAreaView"},"react-native-maps":{__esModule:true,default:"MapView"},"expo-location":{},"../api/client":{api},"./MaterialIcon":{__esModule:true,default:"MaterialIcon"},"./UI":{Button:"Button"},"./GoogleMapTheme":{useGoogleMap:()=>({attempt:0,status:"loaded",mapProps:{provider:"google"}}),GoogleMapStatus:"GoogleMapStatus"}});
  const render=()=>h.render({onConfirm:p=>confirmed.push(p)});
  named(render(),"TextInput","shop_search_places","accessibilityLabel").onChangeText("T. Nagar, Chennai");
  await named(render(),"Button","search").onPress();
  assert.deepEqual(searches,[{path:"/vendors/place-search",body:{query:"T. Nagar, Chennai",language:"en"}}]);
  assert.equal(named(render(),"Button","shop_confirm_pin").disabled,true);
  all(render(),n=>n.type==="Pressable"&&n.key==="test")[0].props.onPress();
  assert.deepEqual(confirmed,[]);
  named(render(),"Button","shop_confirm_pin").onPress();
  assert.deepEqual(confirmed,[{latitude:13.06,longitude:80.21,accuracy_m:null}]);
});


test("failed native tiles still allow a search result or GPS to be previewed, never selecting the default",async()=>{
  const confirmed=[],requests=[];
  const api={post:async(path,body)=>{requests.push({path,body});return {data:{places:[{id:"landmark",name:"Public fixture",address:"Chennai",latitude:13.08,longitude:80.27}]}};}};
  const location={Accuracy:{High:4},requestForegroundPermissionsAsync:async()=>({granted:true}),getCurrentPositionAsync:async()=>({coords:{latitude:13.1,longitude:80.21,accuracy:10}})};
  const h=harness("ShopMapPicker.jsx",{"react-native":native,"react-native-safe-area-context":{SafeAreaView:"SafeAreaView"},
    "react-native-maps":{__esModule:true,default:"MapView"},"expo-location":location,"../api/client":{api},
    "./MaterialIcon":{__esModule:true,default:"MaterialIcon"},"./UI":{Button:"Button"},"./VendorGoogleMap":{GoogleShopPreview:"GoogleShopPreview"},
    "./GoogleMapTheme":{useGoogleMap:()=>({attempt:0,status:"slow",retry(){}}),GoogleMapStatus:"GoogleMapStatus"}});
  const render=()=>h.render({onConfirm:p=>confirmed.push(p)});
  assert.equal(all(render(),n=>n.type==="MapView"||n.type==="GoogleShopPreview").length,0);
  assert.equal(named(render(),"Button","shop_confirm_pin").disabled,true);
  named(render(),"TextInput","shop_search_places","accessibilityLabel").onChangeText("Public fixture");
  await named(render(),"Button","search").onPress();
  assert.deepEqual(requests,[{path:"/vendors/place-search",body:{query:"Public fixture",language:"en"}}]);
  assert.equal(named(render(),"Button","shop_confirm_pin").disabled,true);
  all(render(),n=>n.type==="Pressable"&&n.key==="landmark")[0].props.onPress();
  const preview=all(render(),n=>n.type==="GoogleShopPreview")[0];
  assert.deepEqual(preview.props.point,{latitude:13.08,longitude:80.27,accuracy_m:null});
  assert.equal(preview.props.readOnly,true);
  assert.deepEqual(confirmed,[]);
  await named(render(),"Button","use_current_location").onPress();
  assert.equal(all(render(),n=>n.type==="GoogleShopPreview")[0].props.point.accuracy_m,10);
  named(render(),"Button","shop_confirm_pin").onPress();
  assert.deepEqual(confirmed,[{latitude:13.1,longitude:80.21,accuracy_m:10}]);
});
