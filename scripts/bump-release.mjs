import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const read = relative => {
  const filename = fileURLToPath(new URL(relative, new URL("../", import.meta.url)));
  const raw = readFileSync(filename, "utf8");
  return {filename, raw, data: JSON.parse(raw)};
};
const apps = ["web", "admin", "mobile"].map(app => ({
  manifest: read(`apps/${app}/package.json`),
  lock: read(`apps/${app}/package-lock.json`),
}));
const expo = read("apps/mobile/app.json");
const current = expo.data.expo.version;
const build = expo.data.expo.android.versionCode;
const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(current);
assert(match && match.slice(1).every(part => Number.isSafeInteger(Number(part))), "Expected a numeric app version (major.minor.patch)");
assert(Number.isSafeInteger(build) && build > 0, "Expected a positive Android build number");
for (const {manifest, lock} of apps) {
  for (const actual of [manifest.data.version, lock.data.version, lock.data.packages?.[""]?.version]) {
    assert.equal(actual, current, `Version out of sync in ${manifest.data.name}`);
  }
}
const action = process.argv[2] ?? "patch";
assert(process.argv.length <= 3 && ["--check", "patch", "minor", "major"].includes(action), "Usage: node scripts/bump-release.mjs [--check|patch|minor|major]");
if (action === "--check") {
  console.log(`Versions in sync: ${current} (Android build ${build})`);
} else {
  const [major,minor,patch] = match.slice(1).map(Number);
  const next = (action === "major" ? [major+1,0,0] : action === "minor" ? [major,minor+1,0] : [major,minor,patch+1]).join(".");
  assert(build < 2100000000, "Android build number limit reached");
  const changed = [];
  for (const {manifest, lock} of apps) {
    manifest.data.version = lock.data.version = lock.data.packages[""].version = next;
    changed.push(manifest, lock);
  }
  expo.data.expo.version = next;
  expo.data.expo.android.versionCode = build + 1;
  changed.push(expo);
  const writes = changed.map(({filename, raw, data}) => {
    const newline = raw.includes("\r\n") ? "\r\n" : "\n";
    const pending = filename + "." + randomUUID() + ".tmp";
    assert(!existsSync(pending));
    writeFileSync(pending, (JSON.stringify(data,null,2)+"\n").replaceAll("\n",newline), {flag:"wx"});
    return [pending, filename];
  });
  for (const [pending, filename] of writes) renameSync(pending, filename);
  console.log(`Web, admin and app: ${current} → ${next}; Android build ${build} → ${build + 1}`);
}
