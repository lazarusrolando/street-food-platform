import assert from "node:assert/strict";
import {test} from "node:test";
import {checkoutErrorKey, deliveryAvailability, deliveryOrderFields} from "../src/checkout.mjs";

test("outside-radius orders receive their own error, not a missing-details prompt",()=>{
  assert.equal(checkoutErrorKey("OUTSIDE_DELIVERY_AREA"),"web_outside_delivery_area");
  assert.equal(checkoutErrorKey("DELIVERY_LOCATION_UNAVAILABLE"),"delivery_location_unavailable");
  assert.equal(checkoutErrorKey("constructor"),"couldnt_place_order");
});
test("checkout accepts complete delivery fields and rejects empty or out-of-bounds coordinates",()=>{
  assert.deepEqual(deliveryOrderFields("delivery"," Sample Street ","0","80.27"),{payment_method:"cash_on_delivery",delivery_address:"Sample Street",delivery_latitude:0,delivery_longitude:80.27});
  for(const [a,x,y] of [["","13","80"],["Sample Street"," ","80"],["Sample Street","90.01","80"],["Sample Street","13","-180.1"],["Sample Street","0x10","80"]]) {
    assert.equal(deliveryOrderFields("delivery",a,x,y),null);
  }
  assert.deepEqual(deliveryOrderFields("pickup","Sample Street","13","80"),{payment_method:"pay_at_vendor",delivery_address:null,delivery_latitude:null,delivery_longitude:null});
});
test("delivery requires a current live pin or an active fixed pin for the cart shop",()=>{
  const shop={id:"shop",delivery_enabled:true};
  for(const freshness of ["stale","scheduled",undefined]){
    assert.equal(deliveryAvailability(shop,"shop",{freshness},"current"),"delivery_location_unavailable");
  }
  for(const freshness of ["live","fixed"]){
    assert.equal(deliveryAvailability(shop,"shop",{freshness},"current"),null);
  }
  assert.equal(deliveryAvailability(shop,"shop",null,"missing"),"delivery_location_unavailable");
  assert.equal(deliveryAvailability(shop,"other",{freshness:"live"},"current"),"error_loading");
  assert.equal(deliveryAvailability(shop,"shop",{freshness:"live"},"retrying"),"location_unavailable");
  assert.equal(deliveryAvailability({...shop,delivery_enabled:false},"shop",{freshness:"fixed"},"current"),"web_delivery_unavailable");
});
