import {test} from "node:test";
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import * as jsx from "react/jsx-runtime";
import ts from "typescript";
import * as offerRules from "../../mobile/src/screens/offerRules.mjs";

const src=readFileSync(new URL("../src/CheckoutOffers.jsx",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
const module={exports:{}};
new Function("module","exports","require",outputText)(module,module.exports,id=>({
    "./NavIcon":{default:()=>null},"react/jsx-runtime":jsx,"../../mobile/src/screens/offerRules.mjs":offerRules
})[id]);
const Panel=module.exports.default;
const fixture={id:"panda",discount_paise:20000,minimum_paise:50000,expires_at:Date.now()/1000+3600};
const render=props=>renderToStaticMarkup(createElement(Panel,{subtotal:630,locale:"en-IN",money:n=>"INR "+n,t:(key,fields)=>key+" "+Object.values(fields??{}).join(" "),...props}));

test("active offer has a badge, terms and a working action for eligible carts",()=>{
    const view=render({offer:fixture});
    assert.match(view,/<ul><li>/);
    assert.match(view,/checkout-offer-badge[^>]*>offer_badge INR 200/);
    assert.match(view,/offer_terms INR 200 INR 500/);
    assert.match(view,/offer_apply/);
    assert.doesNotMatch(view,/disabled/);
    assert.match(render({offer:fixture,selected:fixture.id}),/offer_applied/);
    assert.match(render({offer:fixture,subtotal:499}),/disabled/);
});
test("no-offer, expired, loading, and error each have a clear state without a badge",()=>{
    assert.match(render({}),/offer_none/);
    assert.match(render({offer:{...fixture,expires_at:1}}),/offer_none/);
    assert.match(render({loading:true}),/loading/);
    assert.match(render({error:true}),/retry/);
    assert.doesNotMatch(render({error:true,offer:fixture}),/checkout-offer-badge/);
});
