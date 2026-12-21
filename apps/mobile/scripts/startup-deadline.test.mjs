import { test } from "node:test";
import assert from "node:assert/strict";
import { startupDeadline } from "../src/startupDeadline.mjs";

test("fast startup completes without aborting", async () => {
    let signal;
    const result = await startupDeadline(s => { signal = s; return "ready"; }, 100);
    assert.equal(result, "ready");
    assert.equal(signal.aborted, false);
});

test("an unresponsive startup step expires and signals cancellation", async () => {
    let signal;
    await assert.rejects(startupDeadline(s => { signal = s; return new Promise(() => {}); }, 10), /timed out/);
    assert.equal(signal.aborted, true);
});

test("storage failures reach the startup coordinator", async () => {
    await assert.rejects(startupDeadline(() => { throw new Error("storage unavailable"); }, 100), /storage unavailable/);
});
