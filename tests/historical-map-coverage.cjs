"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root,file),"utf8");
const {loadCatalogue} = require("../scripts/build-playback-coverage.cjs");
const catalogue = loadCatalogue();
const {fields} = JSON.parse(read("dist/airfield-comparison-data.json"));
const html = read("map-coverage.html");
const rows = new Set([...html.matchAll(/<tr id="([^"]+)"/g)].map(match=>match[1]));
const archive = JSON.parse(read("research/transcriptions/aerial-archive-search.json"));
const expectedKeys = Object.fromEntries(["campaigns","operations","sequences","fields"].map(scope=>[scope,[]]));
expectedKeys.fields = Object.keys(fields);
let expected = 0;
for (const [cid, series] of Object.entries(catalogue)) {
  expectedKeys.campaigns.push(cid);
  assert.ok(rows.has("campaign-"+cid));
  for (const track of series.filter(s=>s.kind!=="campaign")) {
    if (track.kind==="operation") expectedKeys.operations.push(track.id);
    else expectedKeys.sequences.push(cid+"/"+track.id);
    assert.ok(rows.has((track.kind==="operation"?"operation-":"series-"+cid+"-")+track.id));
  }
  expected += series.length;
}
for (const id of Object.keys(fields)) assert.ok(rows.has("field-"+id),id);
for (const [scope, keys] of Object.entries(expectedKeys)) {
  assert.deepEqual(Object.keys(archive[scope]).sort(), keys.sort(), scope+" archive-search coverage");
}
const register = JSON.parse(read("research/transcriptions/aerial-comparison-register.json"));
const photoContext = {window:{}};
require("node:vm").runInNewContext(read("dist/aerial-comparison-data.js"),photoContext);
const plates = Array.from(photoContext.window.AtlasAerialPhotos.plates);
for (const scope of ["campaigns","operations","fields"]) {
  for (const [id, evidence] of Object.entries(archive[scope])) {
    const expected = plates.filter(p=>p[scope].includes(id)).map(p=>p.id).sort();
    assert.deepEqual((evidence.registeredPlates || []).slice().sort(),expected,scope+"/"+id+" registered aerial photographs");
  }
  for(const p of plates) for(const id of p[scope]) assert.ok(archive[scope][id],scope+"/"+id);
}
assert.equal(plates.length,register.length);
const dutch = read("dekkingsrapport.html");
assert.match(dutch,/<html lang="nl">/);
assert.deepEqual(new Set([...dutch.matchAll(/<tr id="([^"]+)"/g)].map(match=>match[1])),rows);
assert.equal(rows.size,expected+Object.keys(fields).length);
assert.doesNotMatch(html,/\[object Object\]|>undefined<|>NaN</);
console.log("PASS coverage inventory ties each campaign, operation, dossier sequence and airfield to the published source records");
