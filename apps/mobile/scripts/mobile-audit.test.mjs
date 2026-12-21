import {test} from "node:test";
import assert from "node:assert/strict";
import {OPEN_AVAILABILITY, checkoutFields, favoriteKey, favoritesKey, submitOnce, toggleOpenAvailability, validAuthForm} from "../src/screens/mobileFormRules.mjs";
import {canShareDriverPosition,createDriverForegroundGate} from "../src/screens/driverForeground.mjs";

test("Open Now submits the API enum, never translated display text",()=>{
    assert.equal(toggleOpenAvailability(null),"open");
    assert.equal(toggleOpenAvailability(OPEN_AVAILABILITY),null);
});
test("sign-in accepts API-supported existing passwords without weakening registration",()=>{
    const fields={name:"Test",email:"person@example.test",password:"short",registering:false};
    assert.equal(validAuthForm(fields),true);
    assert.equal(validAuthForm({...fields,registering:true}),false);
    assert.equal(validAuthForm({...fields,registering:true,password:"0123456789AB"}),true);
    assert.equal(validAuthForm({...fields,password:""}),false);
    assert.equal(validAuthForm({...fields,password:"x".repeat(129)}),false);
});
test("delivery requires bounded decimal coordinates while pickup sends no private address",()=>{
    const fields={fulfillment:"delivery",address:"  12 Market Lane  ",latitude:"0",longitude:"-180",note:"  bell  "};
    assert.deepEqual(checkoutFields(fields),{payment_method:"cash_on_delivery",delivery_address:"12 Market Lane",delivery_latitude:0,delivery_longitude:-180,customer_note:"bell"});
    for(const latitude of [" ","not a number","91","Infinity","0xA"]) assert.equal(checkoutFields({...fields,latitude}),null);
    assert.equal(checkoutFields({...fields,longitude:"181"}),null);
    assert.equal(checkoutFields({...fields,address:" abc "}),null);
    assert.deepEqual(checkoutFields({...fields,fulfillment:"pickup"}),{payment_method:"pay_at_vendor",delivery_address:null,delivery_latitude:null,delivery_longitude:null,customer_note:"bell"});
});
test("a simultaneous submission is blocked, and retry unlocks after a rejection",async()=>{
    const lock={current:false};let count=0,reject;
    const pending=submitOnce(lock,()=>{count++;return new Promise((_,r)=>{reject=r;});});
    assert.equal(await submitOnce(lock,()=>count++),undefined);
    assert.equal(count,1);
    const failed=assert.rejects(pending,/network/);
    reject(new Error("network"));await failed;
    await submitOnce(lock,()=>count++);
    assert.equal(count,2);
});
test("favorite lists and shop toggles are scoped to the signed-in account",()=>{
    assert.notDeepEqual(favoritesKey("alice"),favoritesKey("bob"));
    assert.notDeepEqual(favoriteKey("alice","shop"),favoriteKey("bob","shop"));
    assert.notDeepEqual(favoritesKey(),favoritesKey("alice"));
});
test("backgrounding revokes a pending driver session before it can begin publishing",()=>{
    const gate=createDriverForegroundGate();
    const ticket=gate.begin();
    assert.equal(gate.isCurrent(ticket),true);
    assert.equal(gate.begin(),null);
    gate.stop();
    assert.equal(gate.isCurrent(ticket),false);
    assert.equal(gate.begin(),null);
    assert.equal(gate.end(ticket),true);
    assert.ok(gate.begin());
});
test("only active, fresh, correctly spaced GPS updates may publish",()=>{
    const sample={appState:"active",timestamp:98000,now:100000,lastSent:90000};
    assert.equal(canShareDriverPosition(sample),true);
    for(const patch of [{appState:"background"},{appState:"inactive"},{timestamp:60000},{timestamp:NaN},{timestamp:105001},{lastSent:98000}])
        assert.equal(canShareDriverPosition({...sample,...patch}),false);
});