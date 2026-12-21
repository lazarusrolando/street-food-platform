import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import * as rules from "../../mobile/src/screens/offerRules.mjs";

test("offer lookup remains safe before opening a shop and never reuses another shop's offer",()=>{
    const source=readFileSync(new URL("../src/ShopOffers.jsx",import.meta.url),"utf8");
    const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
    let state=null;
    const module={exports:{}};
    new Function("module","exports","require",outputText)(module,module.exports,id=>({
        react:{useState:init=>[init===null?state:init,()=>{}],useEffect:()=>{}},
        "react/jsx-runtime":jsx,"./auth":{},"./apiBaseUrl":{},"./i18n":{},"../../mobile/src/screens/offerRules.mjs":rules
    })[id]);
    const read=module.exports.useShopOffer;
    assert.equal(read(undefined,false).offer,null);
    assert.equal(read(undefined,false).error,false);
    state={vendorId:"one",offer:{id:"discount"},error:false};
    assert.deepEqual(read("one",true).offer,{id:"discount"});
    assert.equal(read("two",true).offer,null);
});
