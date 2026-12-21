import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {safeAuthReturn} from "../src/authReturn.mjs";
import {googleMapPreview,googleMapOpen,googleMapDirections} from "../src/googleMapsView.mjs";
const a={latitude:13.001234,longitude:80.012346};
const b={latitude:13.02,longitude:80.03};
test("sign-in keeps navigation on the current site and retains ordinary cart links",()=>{
  const origin="https://example.test";
  assert.equal(safeAuthReturn("/?vendor=sample#cart",origin),origin+"/?vendor=sample#cart");
  for(const path of [undefined,"https://example.org","//example.org","settings"])assert.equal(safeAuthReturn(path,origin),"/");
  assert.equal(new URL(safeAuthReturn("/first/..//sample.test",origin),origin).origin,origin);
});
test("Google map URLs are provider-specific, localize controls and reject invalid points",()=>{
  const preview=new URL(googleMapPreview(a,{language:"ta",satellite:true,decimals:3}));
  assert.equal(preview.hostname,"www.google.com");
  assert.equal(preview.searchParams.get("q"),"13.001,80.012");
  assert.equal(preview.searchParams.get("hl"),"ta");
  assert.equal(preview.searchParams.get("t"),"k");
  assert.equal(googleMapOpen({latitude:91,longitude:0}),null);
  assert.equal(googleMapPreview(null),null);
  const route=new URL(googleMapDirections(a,b));
  assert.equal(route.hostname,"www.google.com");
  assert.equal(route.searchParams.get("origin"),"13.00123,80.01235");
  assert.equal(route.searchParams.get("destination"),"13.02000,80.03000");
  assert.equal(googleMapDirections(null,b),null);
});
test("customer map entry points no longer load OpenStreetMap or MapLibre",()=>{
  for(const file of ["MapView","VendorLocationMap","DeliveryTracking","ShopMapPicker"]){
    const text=readFileSync(new URL("../src/"+file+".jsx",import.meta.url),"utf8");
    assert.doesNotMatch(text,/openstreetmap|openfreemap|maplibre|StreetVendorMap|mapFrame/i,file);
  }
});
