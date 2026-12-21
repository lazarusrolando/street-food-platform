import {test} from "node:test";
import assert from "node:assert/strict";
import {googleRoadStyles,watchGoogleRoadTheme} from "../src/googleMapTheme.mjs";

test("Google road map uses distinct light and dark palettes",()=>{
  const road=(theme)=>googleRoadStyles(theme).find(row=>row.featureType==="road"&&row.elementType==="geometry.fill").stylers[0].color;
  assert.equal(road("light"),"#fffaf2");
  assert.equal(road("dark"),"#4b3c32");
});

test("switching theme restyles the existing map and the observer cleans up",()=>{
  const root={dataset:{theme:"light"}};
  const calls=[];
  let notify,disconnected=false;
  class Observer {
    constructor(callback){notify=callback;}
    observe(target,opts){assert.equal(target,root);assert.deepEqual(opts.attributeFilter,["data-theme"]);}
    disconnect(){disconnected=true;}
  }
  const dispose=watchGoogleRoadTheme({setOptions(opt){calls.push(opt);}},root,Observer);
  assert.equal(calls.length,1);
  root.dataset.theme="dark";notify();notify();
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1],{styles:googleRoadStyles("dark")});
  dispose();
  assert.equal(disconnected,true);
});
