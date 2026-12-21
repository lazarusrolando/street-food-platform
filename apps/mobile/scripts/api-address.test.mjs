import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

test("a user-saved Android server address takes precedence after restart",async()=>{
    const source=readFileSync(new URL("../src/api/client.ts",import.meta.url),"utf8");
    const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}});
    let saved=null;
    const modules={axios:{create:options=>({defaults:options,interceptors:{request:{use(){}},response:{use(){}}}})},
        "expo-constants":{expoConfig:{hostUri:"192.168.1.27:8082",extra:{apiBaseUrl:"http://192.168.1.18:8000/api/v1"}}},
        "@react-native-async-storage/async-storage":{getItem:async()=>saved,setItem:async(_key,value)=>{saved=value;},removeItem:async()=>{saved=null;}},
        "expo-secure-store":{},"react-native":{},"../i18n":{}};
    const module={exports:{}};
    new Function("module","exports","require","process","__DEV__",outputText)(module,module.exports,id=>modules[id],{env:{EXPO_PUBLIC_API_URL:"http://192.168.1.31:8000/api/v1"}},true);
    const {restoreApiBaseUrl,saveApiBaseUrl,resetApiBaseUrl}=module.exports;
    assert.equal(await restoreApiBaseUrl(),"http://192.168.1.31:8000/api/v1");
    await saveApiBaseUrl("http://192.168.1.29:8000");
    assert.equal(await restoreApiBaseUrl(),"http://192.168.1.29:8000/api/v1");
    await saveApiBaseUrl("http://192.168.1.18:8000");
    assert.equal(await restoreApiBaseUrl(),"http://192.168.1.18:8000/api/v1");
    assert.equal(await resetApiBaseUrl(),"http://192.168.1.31:8000/api/v1");
});