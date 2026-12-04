"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {createHash} = require("node:crypto");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,"dist/aerial-comparison-data.js"),"utf8"),context);
const {plates} = context.window.AtlasAerialPhotos;
assert.ok(plates.length >= 3);
assert.equal(new Set(plates.map(p => p.id)).size, plates.length);
const register = JSON.parse(fs.readFileSync(path.join(root,"research/transcriptions/aerial-comparison-register.json"),"utf8"));
assert.equal(register.length,plates.length,"every registered pair retains a capture record");
for (const p of plates) {
  assert.match(p.id,/^[a-z0-9-]+$/);
  for (const key of ["label","date","context","alt","features","method","source","license","reference","mapLabel"]) {
    assert.ok(typeof p[key] === "string" && p[key].trim(), p.id + " " + key);
  }
  assert.ok(p.campaigns.length);
  for (const key of ["campaigns","operations","fields"]) {
    assert.ok(Array.isArray(p[key]) && p[key].every(id => /^[a-z0-9-]+$/.test(id)));
  }
  for (const key of ["catalogue","referenceUrl"]) assert.equal(new URL(p[key]).protocol,"https:");
  const [west,south,east,north] = p.bbox;
  assert.ok(west < east && south < north && west >= -180 && east <= 180 && south >= -85 && north <= 85);
  const record = register.find(r => r.id === p.id);
  assert.ok(record && record.registration, p.id+" registration");
  assert.deepEqual(Array.from(p.bbox),record.boundsWGS84);
  assert.equal(record.rasterSize[0] * 2, record.rasterSize[1] * 3);
  for (const key of ["campaigns","operations","fields"]) {
    assert.deepEqual(Array.from(p[key]),record[key],p.id + " " + key);
  }
  for (const layer of ["image","map"]) {
    assert.ok(p[layer].startsWith("./dist/assets/aerial/"));
    const data = fs.readFileSync(path.join(root,p[layer]));
    assert.equal(data.toString("ascii",0,4),"RIFF");
    assert.equal(data.toString("ascii",8,12),"WEBP");
    const sha = createHash("sha256").update(data).digest("hex");
    assert.equal(sha,record[layer === "image" ? "photoSHA256" : "mapSHA256"]);
  }
  assert.notDeepEqual(fs.readFileSync(path.join(root,p.image)),fs.readFileSync(path.join(root,p.map)));
}
assert.ok(plates.some(p=>p.campaigns.includes("marketgarden")));
assert.ok(plates.some(p=>p.campaigns.includes("finland") && p.fields.includes("helsinki-malmi")));
console.log("PASS " + plates.length + " registered photo/map pairs with distinct images, geographic bounds, date, archive, map and reuse metadata.");
