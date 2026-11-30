import fs from "fs";
import https from "https";
import zlib from "zlib";

const j = JSON.parse(fs.readFileSync(new URL("./build_view.json", import.meta.url), "utf8"));
https.get(j.logFiles[0], (res) => {
  const chunks = [];
  res.on("data", (c) => chunks.push(c));
  res.on("end", () => {
    let buf = Buffer.concat(chunks);
    for (const fn of [zlib.gunzipSync, zlib.inflateSync, zlib.brotliDecompressSync, zlib.inflateRawSync]) {
      try { buf = fn(buf); break; } catch { /* try next */ }
    }
    const lines = buf.toString("utf8").split("\n").filter(Boolean);
    const msgs = lines
      .map((l) => { try { return JSON.parse(l).msg ?? ""; } catch { return ""; } })
      .filter(Boolean);
    console.log("--- last 30 messages ---");
    console.log(msgs.slice(-30).join("\n"));
  });
});
