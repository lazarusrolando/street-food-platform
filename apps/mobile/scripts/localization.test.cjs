const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const base = path.join(__dirname, "../src");
const en = require("../src/i18n/en.json");
const locales = ["en","ta","hi","te","ml","kn","bn","mr","gu"];
function load(relative, deps) {
  const name = path.join(base,relative);
  const src = ts.transpileModule(readFileSync(name,"utf8"), {fileName:name, compilerOptions:{module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const module = {exports:{}};
  new Function("module","exports","require",src)(module,module.exports, id => Object.hasOwn(deps,id) ? deps[id] : require(id));
  return module.exports;
}
const memory = new Map();
const state = load("i18n/index.ts", {
  "@react-native-async-storage/async-storage": {__esModule:true, default:{getItem: async k => memory.get(k), setItem: async (k,v) => memory.set(k,v)}},
  zustand: {create(init) {
    let state; const hook = sel => sel(state); hook.getState = () => state;
    state = init(partial => {state = {...state,...partial};}); return hook;
  }},
  ...Object.fromEntries(locales.map(l => ["./"+l+".json", {__esModule:true, default:require("../src/i18n/"+l+".json")}]))
});
test("all nine catalogs preserve keys and interpolation tokens", () => {
  const tokens = text => Array.from(text.matchAll(/\{\{([^{}]+)\}\}/g),x=>x[1]).sort();
  for (const language of locales) {
    const messages = require("../src/i18n/"+language+".json");
    assert.deepEqual(Object.keys(messages).sort(),Object.keys(en).sort(),language);
    for (const [key, pattern] of Object.entries(en)) {
      assert.ok(messages[key].trim(),language+":"+key);
      assert.deepEqual(tokens(messages[key]),tokens(pattern),language+":"+key);
      const replacements = Object.fromEntries(tokens(pattern).map(k=>[k,"123"]));
      assert.ok(!state.translate(language)(key,replacements).includes("{{"),language+":"+key);
    }
  }
});
test("saved language restores and sign-in/connection labels render in the selected language", async () => {
  memory.set("preferred_language","ta");
  await state.useLanguage.getState().restore();
  assert.equal(state.useLanguage.getState().language,"ta");
  const Tag = ({children,title,label}) => createElement("section",null,title ?? label,children);
  const {AuthScreen} = load("screens/AuthScreens.jsx",{
    "../i18n":state, "./mobileFormRules.mjs":await import("../src/screens/mobileFormRules.mjs"), "react-native":{useWindowDimensions:()=>({width:360,fontScale:1.35}),Alert:{},KeyboardAvoidingView:Tag, Platform:{OS:"android"},ScrollView:Tag,Text:Tag,View:Tag},
    "../theme":{colors:{},radius:{},shadow:()=>({})},
    "../components/UI":{Button:Tag,Card:Tag,Chip:Tag,Field:Tag,Page:Tag,Reveal:Tag},
    "../api/client":{api:{defaults:{}},errorMessage:()=>""},
    "../store/auth":{useAuth:selector=>selector({})}
  });
  const render = () => renderToStaticMarkup(createElement(AuthScreen,{route:{name:"Login"},navigation:{}}));
  for (const lang of locales) {
    await state.useLanguage.getState().setLanguage(lang);
    const markup = render();
    const messages = require("../src/i18n/"+lang+".json");
    for(const key of ["welcome_back","email","password","sign_in","connection_settings"]) {
      assert.ok(markup.includes(messages[key].replaceAll("&#39;","&#x27;").replaceAll("'","&#x27;").replaceAll("& ","&amp; ")),lang+":"+key);
    }
    assert.equal(memory.get("preferred_language"),lang);
  }
});
