import test from "node:test";
import assert from "node:assert/strict";
import {offerFields,eligibleOffer,offerStartsAt} from "../src/screens/offerRules.mjs";

test("offers validate paise, minimum food subtotal, duration, and expiry",()=>{
    const offer={id:"offer",...offerFields("25.05","200","24","30"),expires_at:100};
    assert.equal(offer.discount_paise,2505);
    assert.equal(offer.duration_minutes,1470);
    assert.equal(offerFields("25","200","168","01"),null);
    assert.equal(offerFields("25","200","10","60"),null);
    assert.equal(offerFields("25.005","200","24","00"),null);
    assert.equal(offerFields("25","25","24","00"),null);
    assert.equal(offerFields("25","200","169","00"),null);
    assert.equal(eligibleOffer(offer,200,99999),true);
    assert.equal(eligibleOffer(offer,199.99,99999),false);
    assert.equal(eligibleOffer(offer,200,100000),false);
});
test("scheduled offer wall time is converted from IST and rejects impossible dates",()=>{
    const now=Date.parse("2027-01-01T00:00:00Z");
    assert.equal(offerStartsAt("2027-01-02","10:00",now),Date.parse("2027-01-02T04:30:00Z")/1000);
    assert.equal(offerStartsAt("2027-02-29","10:00",now),null);
    assert.equal(offerStartsAt("2027-01-02","24:00",now),null);
    assert.equal(offerStartsAt("2027-01-02","",now),null);
    assert.equal(offerStartsAt("2027-01-01","05:00",now),null);
    assert.equal(offerStartsAt("2027-06-01","10:00",now),Date.parse("2027-06-01T04:30:00Z")/1000);
});
