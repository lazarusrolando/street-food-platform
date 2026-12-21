import assert from "node:assert/strict";
import {test} from "node:test";
import {createDriverLocation,deliveryPath,sanePosition,tripDirections} from "../src/driverLocation.mjs";

const fix=(timestamp,latitude=13.05,longitude=80.23)=>({coords:{latitude,longitude},timestamp});
function setup(overrides={}){
    let now=50000,visible=true,success,error;
    const watch=[],cleared=[],claims=[],posts=[],released=[],notices=[],states=[];
    const session={sharingId:"session"};
    const driver=createDriverLocation({
        geo:{watchPosition(ok,fail,opts){success=ok;error=fail;watch.push(opts);return 0;},clearWatch:id=>cleared.push(id)},
        visible:()=>visible,now:()=>now,
        claim:async id=>{claims.push(id);return session;},
        publish:async (id,s,p,signal)=>{posts.push([id,s,p,signal]);},
        release:async (id,s)=>{released.push([id,s]);return true;},
        onState:state=>states.push(state),onNotice:notice=>notices.push(notice),...overrides
    });
    return {driver,watch,cleared,claims,posts,released,notices,states,session,
        time(value){now=value;},hide(){visible=false;},show(){visible=true;},
        emit(position=fix(now)){return success(position);},deny(){error({code:1});}};
}
test("only explicit start and a valid fresh fix claim a delivery; sends are throttled and scoped",async()=>{
    const m=setup();
    assert.deepEqual(m.watch,[]);
    m.hide();
    assert.equal(m.driver.start("order/A"),false);
    m.show();
    assert.equal(m.driver.start("order/A"),true);
    assert.equal(m.driver.start("order/B"),false);
    assert.equal(m.watch.length,1);
    assert.equal(m.watch[0].maximumAge,0);
    assert.deepEqual(m.claims,[]);
    await m.emit(fix(1000));
    await m.emit(fix(50000,91,80));
    assert.deepEqual(m.claims,[]);
    await m.emit();
    assert.deepEqual(m.claims,["order/A"]);
    assert.equal(m.posts.length,1);
    assert.deepEqual(m.posts[0].slice(0,3),["order/A",m.session,{latitude:13.05,longitude:80.23}]);
    m.time(51000);await m.emit();
    assert.equal(m.posts.length,1);
    m.time(54000);await m.emit();
    assert.equal(m.posts.length,2);
    assert.equal(deliveryPath("order/A"),"/orders/order%2FA/tracking");
});
test("stopping on tab hide clears GPS, aborts in-flight updates and does not resume on show",async()=>{
    const m=setup();
    m.driver.start("one");
    await m.emit();
    m.hide();
    await m.driver.stop();
    assert.deepEqual(m.cleared,[0]);
    assert.equal(m.posts[0][3].aborted,true);
    assert.deepEqual(m.released,[["one",m.session]]);
    m.show();m.time(55000);
    await m.emit();
    assert.equal(m.posts.length,1);
    assert.equal(m.driver.current(),null);
});
test("closing a panel during claim prevents a late location upload",async()=>{
    let resolve;
    const m=setup({claim:()=>new Promise(done=>{resolve=done;})});
    m.driver.start("one");
    const emission=m.emit();
    await m.driver.dispose();
    assert.deepEqual(m.cleared,[0]);
    resolve(m.session);await emission;
    assert.deepEqual(m.released,[["one",m.session]]);
    assert.deepEqual(m.posts,[]);
    assert.equal(m.driver.start("two"),false);
});
test("permission rejection never claims the order or publishes a coordinate",async()=>{
    const m=setup();
    m.driver.start("one");m.deny();
    await m.emit();
    assert.deepEqual(m.claims,[]);
    assert.deepEqual(m.posts,[]);
    assert.deepEqual(m.cleared,[0]);
    assert.equal(m.notices.at(-1),"location_permission_denied");
});
test("conflict on position update stops and releases the current order",async()=>{
    const m=setup({publish:async()=>{throw {status:409};}});
    m.driver.start("one");await m.emit();
    assert.deepEqual(m.cleared,[0]);
    assert.deepEqual(m.released,[["one",m.session]]);
    assert.equal(m.notices.at(-1),"couldnt_share_location");
});
test("Google directions require a valid drop-off and never infer an origin from the GPS fix",()=>{
    const url=new URL(tripDirections({latitude:13,longitude:80}));
    assert.equal(url.origin,"https://www.google.com");
    assert.equal(url.searchParams.get("destination"),"13,80");
    assert.equal(url.searchParams.has("origin"),false);
    assert.equal(tripDirections({latitude:NaN,longitude:80}),null);
    assert.equal(sanePosition(fix(51000),50000)?.longitude,80.23);
    assert.equal(sanePosition(fix(56000),50000),null);
});

test("no usable initial fix times out without claiming the order and allows retry",async()=>{
    const timers=new Map();
    let id=0;
    const m=setup({schedule(fn,delay){timers.set(++id,{fn,delay});return id;},cancel(timer){timers.delete(timer);}});
    assert.equal(m.driver.start("one"),true);
    await m.emit(fix(100));
    const wait=[...timers.values()].find(timer=>timer.delay===23000);
    wait.fn();
    assert.equal(m.notices.at(-1),"shop_gps_unavailable");
    assert.deepEqual(m.claims,[]);
    assert.deepEqual(m.cleared,[0]);
    assert.equal(m.driver.start("one"),true);
    await m.driver.dispose();
    assert.equal(timers.size,0);
});
test("a stationary browser publishes a fresh heartbeat and stopping cancels its timer",async()=>{
    let watch,readCount=0;
    let time=50000,id=0;
    const timers=new Map();
    const m=setup({now:()=>time,geo:{
        watchPosition(fn){watch=fn;return 0;},clearWatch(){},
        getCurrentPosition(fn){readCount++;fn(fix(time));},
    },schedule(fn,delay){timers.set(++id,{fn,delay});return id;},cancel(timer){timers.delete(timer);}});
    m.driver.start("stationary");
    await watch(fix(time));
    const [key,hb]=[...timers.entries()].find(([,timer])=>timer.delay===25000);
    timers.delete(key);time+=25000;hb.fn();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(readCount,1);
    assert.equal(m.posts.length,2);
    await m.driver.stop();
    assert.equal(timers.size,0);
});
