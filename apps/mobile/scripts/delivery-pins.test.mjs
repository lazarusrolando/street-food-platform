import {test} from "node:test";
import assert from "node:assert/strict";
import {checkoutGpsPoint,confirmDropoff,deliveryMapLines} from "../src/screens/deliveryPins.mjs";
import {checkoutFields} from "../src/screens/mobileFormRules.mjs";
const shop={latitude:13.041,longitude:80.27}, drop={latitude:13.051,longitude:80.282}, rider={latitude:13.045,longitude:80.277};
test("uses a recent precise phone GPS fix, not a stale or invalid fallback",()=>{
    const now=100000;
    const fix={timestamp:98000,coords:{...drop,accuracy:12}};
    assert.deepEqual(checkoutGpsPoint(fix,now),{...drop,accuracy:12});
    for(const bad of [{...fix,timestamp:60000},{...fix,timestamp:106000},
      {...fix,coords:{...fix.coords,accuracy:200}},{...fix,coords:{...fix.coords,accuracy:null}},
      {...fix,coords:{...fix.coords,latitude:91}},null]){
        assert.equal(checkoutGpsPoint(bad,now),null);
    }
});
test("confirmed edited pin is used for the saved drop-off, not the shop or raw GPS fix",()=>{
    const sample={fulfillment:"delivery",address:"Fixture address",note:""};
    const corrected=confirmDropoff({...drop,latitude:13.0525,accuracy:12});
    assert.deepEqual(corrected,{latitude:13.0525,longitude:80.282});
    const checked=checkoutFields({...sample,...corrected});
    assert.equal(checked.delivery_latitude,13.0525);
    assert.equal(checked.delivery_longitude,drop.longitude);
    assert.equal(confirmDropoff({latitude:0,longitude:-181}),null);
});
test("a dotted guide reaches the saved pin even if Google snaps the road route to a nearby street",()=>{
    const roadStart={...shop,latitude:13.042};
    const roadEnd={...drop,latitude:13.052};
    assert.deepEqual(deliveryMapLines({shop,dropoff:drop},[]),[[shop,drop]]);
    assert.deepEqual(deliveryMapLines({shop,dropoff:drop},[roadStart,roadEnd]),[[shop,roadStart],[roadEnd,drop]]);
    assert.deepEqual(deliveryMapLines({shop,dropoff:drop,driver:rider},[]),[[rider,drop]]);
    assert.deepEqual(deliveryMapLines({shop,dropoff:drop},[shop,drop]),[]);
    assert.deepEqual(deliveryMapLines({shop},[]),[]);
});