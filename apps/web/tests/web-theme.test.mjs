import {test} from "node:test";
import assert from "node:assert/strict";

test("system theme follows device, explicit changes persist and storage failure is nonfatal",async()=>{
    let stored=null;
    let onChange;
    const media={matches:false,addEventListener(name,callback){assert.equal(name,"change");onChange=callback;}};
    globalThis.document={documentElement:{dataset:{}}};
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
        getItem:key=>{assert.equal(key,"namma-saapadu-theme");return stored;},
        setItem:(key,value)=>{assert.equal(key,"namma-saapadu-theme");stored=value;}
    }});
    globalThis.matchMedia=query=>{assert.equal(query,"(prefers-color-scheme: dark)");return media;};
    const theme=await import("../src/webTheme.mjs");
    theme.initializeTheme();
    assert.equal(theme.readTheme(),"system");
    assert.equal(document.documentElement.dataset.theme,"light");
    media.matches=true;onChange();
    assert.equal(document.documentElement.dataset.theme,"dark");
    assert.equal(theme.setTheme("light"),"light");
    assert.equal(stored,"light");
    onChange();assert.equal(document.documentElement.dataset.theme,"light");
    const reload=await import("../src/webTheme.mjs?reopen");
    reload.initializeTheme();
    assert.equal(reload.readTheme(),"light");
    assert.equal(document.documentElement.dataset.theme,"light");
    Object.defineProperty(globalThis,"localStorage",{configurable:true,get(){throw new Error("blocked");}});
    assert.equal(reload.setTheme("dark"),"dark");
    assert.equal(document.documentElement.dataset.theme,"dark");
});