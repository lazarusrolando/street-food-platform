import assert from "node:assert/strict";
import {test} from "node:test";
import {removeWeeklyStop,scheduleDays,scheduleEntry,validWeeklyHours,writableSchedule} from "../src/adminShopSchedule.mjs";

const stop={day:0,start:"21:00",end:"06:30",label:"  Opposite the market  "};
const coords={latitude:13.03,longitude:80.24};
const entry={day_of_week:0,start_time:"21:00:00",end_time:"06:30:00",latitude:13.03,longitude:80.24,label:"Opposite the market",valid_from:null,valid_until:null};

test("weekly schedule keeps Monday-first India wall times and allows overnight stops",()=>{
    assert.equal(scheduleDays[0],"monday");
    assert.equal(scheduleDays[6],"sunday");
    assert.ok(validWeeklyHours(stop.start,stop.end));
    assert.deepEqual(scheduleEntry(stop,coords),entry);
    assert.equal(scheduleEntry({...stop,start:"25:00"},coords),null);
    assert.equal(scheduleEntry({...stop,start:stop.end},coords),null);
    assert.equal(scheduleEntry(stop,{latitude:100,longitude:80}),null);
    assert.equal(scheduleEntry(stop,null),null);
});

test("append preserves scheduled fields; remove never drops a different stale stop",()=>{
    const old=[{...entry,id:"old",location_id:"location",timezone:"Asia/Kolkata",valid_from:"2026-12-01",valid_until:"2027-01-01"},{...entry,id:"keep",label:"Keep"}];
    assert.deepEqual(writableSchedule(old),[{...entry,valid_from:"2026-12-01",valid_until:"2027-01-01"},{...entry,label:"Keep"}]);
    assert.deepEqual(removeWeeklyStop(old,"old"),[{...entry,label:"Keep"}]);
    assert.equal(removeWeeklyStop(old,"missing"),null);
    assert.deepEqual(removeWeeklyStop([old[0]],"old"),[]);
});

import {readFileSync} from "node:fs";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import * as helpers from "../src/adminShopSchedule.mjs";

test("schedule admin form waits for GPS and rereads before appending without dropping newer stops",async()=>{
    const source=readFileSync(new URL("../src/AdminShopSchedule.jsx",import.meta.url),"utf8");
    const {outputText}=ts.transpileModule(source,{fileName:"AdminShopSchedule.jsx",compilerOptions:{
        target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
    }});
    const state=[],refs=[],requests=[];
    let i=0,j=0,sendPosition;
    const react={
        useState(initial){const n=i++;if(!(n in state))state[n]=initial;return [state[n],update=>{state[n]=typeof update==="function"?update(state[n]):update;}];},
        useRef(initial){const n=j++;return refs[n]??={current:initial};},
        useEffect(){},
    };
    const before={...entry,id:"before",label:"Before"};
    const newer={...entry,id:"newer",label:"Newer"};
    const api={async authenticatedFetch(path,options){
        requests.push({path,options});
        if(options.method==="PUT"){
            const posted=JSON.parse(options.body).entries;
            return {ok:true,json:async()=>posted.map((row,n)=>({...row,id:"updated-"+n}))};
        }
        return {ok:true,json:async()=>requests.length===1?[before]:[before,newer]};
    }};
    const module={exports:{}};
    const modules={"react/jsx-runtime":jsxRuntime,react,"./auth":api,"./i18n":{useLanguage:()=>({t:key=>key})},"./adminShopSchedule.mjs":helpers,"./AdminShopSchedule.css":{}};
    new Function("module","exports","require",outputText)(module,module.exports,name=>modules[name]);
    const old=Object.getOwnPropertyDescriptor(globalThis,"navigator");
    Object.defineProperty(globalThis,"navigator",{configurable:true,value:{geolocation:{getCurrentPosition(resolve){sendPosition=resolve;}}}});
    function render(){
        i=j=0;
        const wrap=module.exports.default({vendorId:"fake-vendor"});
        return wrap.type(wrap.props);
    }
    function find(node,tag){
        if(Array.isArray(node))return node.map(value=>find(value,tag)).find(Boolean);
        if(!node?.props)return null;
        if(node.type===tag)return node.props;
        return find(node.props.children,tag);
    }
    try {
        render().props.onToggle({currentTarget:{open:true}});
        await new Promise(resolve=>setImmediate(resolve));
        const saving=find(render(),"form").onSubmit({preventDefault(){}});
        assert.equal(requests.length,1,"no write until geolocation returns");
        sendPosition({coords});
        await saving;
        assert.deepEqual(requests.map(r=>r.options.method??"GET"),["GET","GET","PUT"]);
        assert.equal(requests[2].path,"/vendors/fake-vendor/schedule");
        assert.deepEqual(JSON.parse(requests[2].options.body).entries,[
            {...entry,label:"Before"},
            {...entry,label:"Newer"},
            {...entry,start_time:"07:00:00",end_time:"11:00:00",label:null},
        ]);
    } finally {
        if(old)Object.defineProperty(globalThis,"navigator",old);else delete globalThis.navigator;
    }
});
