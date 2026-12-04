"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const data=JSON.parse(fs.readFileSync(path.join(root,"dist/airfield-comparison-data.json")));
const {onDate,stateFor}=require("../dist/airfield-comparison.js");
const fields=Object.values(data.fields);
assert.equal(Object.keys(data.campaigns).length,43,"42 campaigns and the separate mission ledger");
assert.equal(Object.keys(data.operations).length,9);
assert.ok(fields.length>=250);
for (const [id,c] of Object.entries(data.campaigns)) {
  assert.ok(c.fields.length,id+" has a sourced airfield context");
  for (const f of c.fields) assert.ok(data.fields[f].campaigns.includes(id),id+" reverse field membership");
}
for (const [id,o] of Object.entries(data.operations)) {
  assert.ok(o.fields.length,id+" has at least one operation-specific airfield");
  for (const f of o.fields) assert.ok(data.fields[f].operations.includes(id),id+" operation membership");
}
for (const f of fields) {
  assert.ok(f.observations.length>0,f.id+" evidence");
  assert.equal(Number.isFinite(f.lat),Number.isFinite(f.lon),f.id+" coordinate pair");
  if(f.lat!==null)assert.ok(f.geoSource && f.geoLocator,f.id+" position source");
  assert.equal(f.id,data.fields[f.id].id);
  for(const r of f.observations){
    assert.ok(r.locator && /^(https?:\/\/|\.\/)/.test(r.source),f.id+" report locator");
    assert.ok(r.from<=r.to && (r.precision!=="day" || r.from===r.to),f.id+" date precision");
  }
}
assert.ok(data.fields["ford-sussex"].aliases.includes("Ford (Yapton)"));
assert.equal(data.aliases.ghent,"sint-denijs-westrem");
assert.equal(data.fields["davis-fr-caen-carpiquet"],undefined);
assert.ok(data.fields.carpiquet.campaigns.includes("western-missions"));
assert.ok(data.fields["greenham-common"].campaigns.includes("marketgarden"),"named unpinned Market Garden roster stations enter the register");
assert.equal(data.fields.biscari.lat,37.095833,"the historical station location supersedes the district marker");
assert.ok(data.campaigns.britain.heldLocations>0,"unresolved British reporting locations retained in the audit");
const b1=data.fields["b-1"].observations;
assert.equal(onDate(b1,"1944-06-06").direct.length,0);
assert.ok(onDate(b1,"1944-06-07").direct.some(r=>r.kind==="Construction"));
assert.equal(onDate(b1,"1944-07-25").direct.length,0,"strip completion does not prove serviceability on a later date");
assert.equal(stateFor(b1,"1944-06-06","1944-07-25"),"new");
const capture=data.fields.woensdrecht.observations.filter(r=>r.campaign==="scheldt");
assert.ok(onDate(capture,"1944-10-21").windows.length);
assert.equal(onDate(capture,"1944-10-21").direct.length,0);
assert.ok(onDate(data.fields["st-eval"].observations,"1943-07-25").direct.some(r=>r.precision==="interval"));
const evidence=fs.readFileSync(path.join(root,"research/exports/airfield-observations.csv"),"utf8");
const coverage=fs.readFileSync(path.join(root,"research/exports/airfield-coverage.csv"),"utf8");
const unresolved=fs.readFileSync(path.join(root,"research/exports/airfield-unresolved-stations.csv"),"utf8");
assert.ok(unresolved.split("\n").length>10 && unresolved.includes("reason_unmapped"));
assert.equal(evidence.trimEnd().split("\n").length-1,fields.reduce((n,f)=>n+f.observations.length,0));
assert.equal(coverage.trimEnd().split("\n").length-1,fields.length);
assert.equal(fields.flatMap(f=>f.observations).filter(r=>r.locator.startsWith("Worksheet ")&&r.locator.endsWith(" · A/F")).length,112);
console.log("PASS airfield register, all campaigns and named operations, date precision, identity reconciliation and CSV coverage");
