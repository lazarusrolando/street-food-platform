const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), {test}=require("node:test");
const src=path.join(__dirname,"../src");
const shared=path.join(__dirname,"../../mobile/src/i18n");
const supplemental=require("../src/webLocales.json");
const english=require(path.join(shared,"en.json"));
const expected=["en","ta","hi","te","ml","kn","bn","mr","gu"];
const tokens=text=>Array.from(String(text).matchAll(/\{\{(\w+)\}\}/g),m=>m[1]).sort();
for(const language of expected) {
  test(language+": all web UI keys and placeholders are available",()=>{
    const local=require(path.join(shared,language+".json"));
    const combined={...local,...supplemental[language]};
    const patterns={...english,...supplemental.en};
    assert.deepEqual(Object.keys(supplemental[language]).sort(),Object.keys(supplemental.en).sort());
    for(const file of fs.readdirSync(src).filter(f=>f.endsWith(".jsx"))) {
      const content=fs.readFileSync(path.join(src,file),"utf8");
      for(const [_,key] of content.matchAll(/\bt\("([a-z][a-z0-9_]*)"/g)) {
        assert.ok(Object.hasOwn(combined,key) && typeof combined[key]==="string" && combined[key].trim(),file+": "+key);
        assert.deepEqual(tokens(combined[key]),tokens(patterns[key]),file+": "+key);
      }
    }
    if(language!=="en") {
      for(const key of ["web_brand","web_track","web_food_budget","web_terms_agree","web_invalid_login","web_order_placed"]) 
        assert.notEqual(combined[key],patterns[key],key+" untranslated");
    }
  });
}
