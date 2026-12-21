import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

const source = file => readFileSync(new URL("../src/"+file, import.meta.url),"utf8");
function renderAction() {
    let open=false;
    const modules={
        "./i18n":{useLanguage:()=>({t:key=>key})},
        react:{useState:()=>[open,update=>{open=update(open);}],useId:()=>"track-test"},
        "react/jsx-runtime":jsx,"./auth":{},"./googleMapsView.mjs":{},"./GoogleMapsViews.css":{},
        "./GooglePointMap":{default:()=>null},"./NavIcon":{default:()=>null},
    };
    const {outputText}=ts.transpileModule(source("DeliveryTracking.jsx"),{fileName:"DeliveryTracking.jsx",
        compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
    const module={exports:{}};
    new Function("module","exports","require",outputText)(module,module.exports,id=>modules[id]);
    return module.exports.DeliveryTrackingAction;
}

test("active customer delivery has an explicit control and only mounts the map when opened",()=>{
    const render=renderAction();
    const order={id:"order-1",fulfillment_type:"delivery",status:"pending"};
    const [button,hidden]=render({order}).props.children;
    assert.equal(button.props.children[1],"web_track");
    assert.equal(button.props["aria-expanded"],false);
    assert.equal(hidden,false);
    button.props.onClick();
    const [active,region]=render({order}).props.children;
    assert.equal(active.props["aria-controls"],region.props.id);
    assert.equal(region.props.children.props.orderId,order.id);
    active.props.onClick();
    assert.equal(render({order}).props.children[1],false);
});

test("pickup and terminal deliveries never show a live rider control",()=>{
    const render=renderAction();
    for(const status of ["completed","cancelled","rejected"]) {
        assert.equal(render({order:{id:"done",fulfillment_type:"delivery",status}}),null);
    }
    assert.equal(render({order:{id:"pickup",fulfillment_type:"pickup",status:"ready"}}),null);
});

test("web mounts tracking on the order confirmation and customer order history",()=>{
    const app=source("App.jsx");
    assert.match(app,/<DeliveryTrackingAction key=\{latestOrder\.id\} order=\{latestOrder\}\/>/);
    assert.match(app,/<DeliveryTrackingAction order=\{order\}\/>/);
});