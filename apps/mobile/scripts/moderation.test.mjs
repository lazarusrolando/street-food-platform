import { test } from "node:test";
import assert from "node:assert/strict";
import { canModerate, moderationSections, moderationListing, moderationAction, verifiedModerationRole } from "../src/screens/moderationModel.mjs";

const actor="2db7f69a-b150-4ae8-a6f3-5916a5c6b123";
const id="7f98bf77-da0d-41df-b376-7775ae23d201";
const target="4a777a60-b23a-4ab9-87e6-3666ef2d48ae";
test("moderation requires a matching server-verified staff account and never upgrades a stale claim", () => {
    for (const role of [null,"user","vendor","driver"]) assert.equal(canModerate(role),false);
    assert.deepEqual(moderationSections("moderator"),["reports","vendors"]);
    assert.deepEqual(moderationSections("admin"),["reports","vendors","users"]);
    assert.equal(verifiedModerationRole({id:actor,platform_role:"admin"},{id,platform_role:"admin"}),null);
    assert.equal(verifiedModerationRole({id:actor,platform_role:"admin"},{id:actor,platform_role:"moderator"}),"moderator");
    assert.equal(verifiedModerationRole({id:actor,platform_role:"admin"},{id:actor,platform_role:"user"}),null);
    assert.equal(verifiedModerationRole({id:actor,platform_role:"moderator"},{id:actor,platform_role:"admin"}),"moderator");
});
test("moderators can search, filter, and update reports but cannot touch accounts or vendor suspension", () => {
    const row={id,target_type:"review",target_id:target,status:"open",is_active:true,verification_level:"unverified"};
    assert.equal(moderationListing("user","reports","open"),null);
    assert.equal(moderationListing("moderator","users","","name"),null);
    assert.deepEqual(moderationListing("moderator","reports","open","unused"),{path:"/admin/reports",params:{status:"open",limit:50,offset:0}});
    assert.deepEqual(moderationListing("moderator","vendors","","  Dosa ",50),{path:"/admin/vendors",params:{q:"Dosa",limit:50,offset:50}});
    assert.equal(moderationAction("user",actor,"report",row,"resolved"),null);
    assert.equal(moderationAction("moderator",actor,"report",{...row,status:"resolved"},"open"),null);
    assert.deepEqual(moderationAction("moderator",actor,"report",row,"resolved"),{path:"/admin/reports/"+id,body:{status:"resolved"}});
    assert.deepEqual(moderationAction("moderator",actor,"review",row,"hidden"),{path:"/admin/reviews/"+target,body:{status:"hidden"}});
    assert.deepEqual(moderationAction("moderator",actor,"verification",row,"platform_verified"),{path:"/admin/vendors/"+id+"/verification",body:{verification_level:"platform_verified"}});
    assert.equal(moderationAction("moderator",actor,"vendorActive",row,false),null);
    assert.equal(moderationAction("moderator",actor,"userActive",row,false),null);
    assert.equal(moderationAction("admin",id,"userActive",row,false),null);
    assert.deepEqual(moderationAction("admin",actor,"userActive",row,false),{path:"/admin/users/"+id+"/active",body:{is_active:false}});
    assert.deepEqual(moderationAction("admin",actor,"vendorActive",row,false),{path:"/admin/vendors/"+id+"/active",params:{is_active:false}});
    assert.equal(moderationAction("admin",actor,"vendorActive",{...row,id:"other/path"},false),null);
});
