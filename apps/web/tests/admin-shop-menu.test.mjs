import { test } from "node:test";
import assert from "node:assert/strict";
import { makeMenuPayload, menuPaths } from "../src/adminShopMenuModel.mjs";

const draft = {name:"  Dosa  ",price:"45.50",prep:"12",portion:" 2 pcs ",special:true,available:false};

test("prepare create and edit payloads without rounding prices or inventing a size", () => {
    assert.deepEqual(makeMenuPayload(draft), {data:{
        name:"Dosa",price:"45.50",prep_time_minutes:12,serving_size:"2 pcs",is_house_special:true,is_available:false,
    }});
    assert.deepEqual(makeMenuPayload({...draft,price:"0",portion:" "}).data.serving_size,null);
});

test("accept local digits and decimal separators", () => {
    const {data} = makeMenuPayload({...draft,price:"৪৫,৫০",prep:"௧௨"});
    assert.equal(data.price,"45.50");
    assert.equal(data.prep_time_minutes,12);
});

test("reject invalid preparation minutes, prices, names and portions before writing", () => {
    for (const price of ["", "1.999", "-5", "Infinity", "100000000", "1e2", "2,00,000"]) {
        assert.equal(makeMenuPayload({...draft,price}).error,"valid_price",price);
    }
    for (const prep of ["0","241","1.5","-1",""]) assert.equal(makeMenuPayload({...draft,prep}).error,"valid_prep_time");
    assert.equal(makeMenuPayload({...draft,name:" "}).error,"food_name");
    assert.equal(makeMenuPayload({...draft,portion:"x".repeat(81)}).error,"serving_size_label");
});

test("build only shop-scoped paths and escape path segments", () => {
    assert.deepEqual(menuPaths("shopA"), {menu:"/discovery/vendors/shopA/menu",item:"/discovery/vendors/shopA/menu/items"});
    assert.equal(menuPaths("shop/A","different?item").item,"/discovery/vendors/shop%2FA/menu/items/different%3Fitem");
});
