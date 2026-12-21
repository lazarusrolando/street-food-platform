import {test} from "node:test";
import * as theme from "../src/googleMapTheme.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import * as helpers from "../src/googleMapsView.mjs";
const source=readFileSync(new URL("../src/GooglePointMap.jsx",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{fileName:"GooglePointMap.jsx",compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test("existing Google JS key draws multiple markers and delivery guide; auth failure restores Google preview",async()=>{
  const state=[],refs=[],effects=[],pins=[],lines=[];
  const fallback={type:"iframe"};
  let si=0,ri=0,googleMap;
  const react={
    useState(value){const i=si++;if(!(i in state))state[i]=value;return[state[i],next=>state[i]=next];},
    useRef(value){const i=ri++;return refs[i]??={current:value};},
    useEffect(fn){effects.push(fn);},
  };
  class MapMock {
    constructor(){googleMap=this;}
    addListener(key,fn){this[key]=fn;return{remove(){}};}
    panTo(){} setMapTypeId(){} fitBounds(){}
    setTilt(amount){this.tilt=amount;}
  }
  class Marker {
    constructor(options){pins.push(options);}
    setMap(){}
  }
  class Polyline {
    constructor(options){lines.push(options);}
    setMap(){}
  }
  const google={
    importLibrary:async lib=>({maps:{Map:MapMock,Polyline},marker:{Marker},core:{LatLngBounds:class{extend(){}}}}[lib]),
  };
  const me={exports:{}};
  const deps={react,"react/jsx-runtime":jsxRuntime,"./ShopMapPicker":{browserKey:"mock",loadGoogleMaps:async()=>google},"./googleMapsView.mjs":helpers, "./googleMapTheme.mjs":theme};
  const window={};
  new Function("module","exports","require","window",compiled)(me,me.exports,name=>deps[name],window);
  const pos=(latitude,longitude)=>({latitude,longitude});
  const path=[pos(13.0,80.0),pos(13.1,80.1),pos(13.2,80.2)];
  function render(){si=0;ri=0;effects.length=0;return me.exports.default({
      center:path[0],points:path.map((point,i)=>({point,key:String(i),label:"Mock "+i})),satellite:true,trail:path,title:"Map",fallback,
  });}
  assert.equal(render().props.children[1],fallback);
  refs[0].current={};
  const dispose=effects[0]();
  try{
    await tick();
    googleMap.idle();
    assert.equal(render().props.children[1],false);
    const cleanups=effects.slice(1).map(effect=>effect());
    assert.equal(pins.length,3);assert.equal(lines[0].path.length,3);assert.equal(googleMap.tilt,45);
    cleanups.forEach(fn=>fn?.());
    window.gm_authFailure();
    assert.equal(render().props.children[1],fallback);
  }finally{dispose();}
});
