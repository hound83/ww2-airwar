"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const ctx = {window: {}};
vm.runInNewContext(read("dist/playback-evidence-data.js"), ctx);
const evidence = ctx.window.AtlasPlaybackEvidence;
const frames = Object.values(evidence).flat();
const expansionPage = read("campaign-expansion.html");
const record = (series, title) => frames.find(f => f.series === series && f.title === title);
const csv = read("research/exports/v12-atlantic-passages.csv");

for (const frame of frames) {
  assert.ok(/^19(?:3\d|4[0-5])-/.test(frame.date), frame.title);
  assert.ok(frame.sourceUrl.startsWith("https://") || frame.sourceUrl.startsWith("http://"), frame.title);
  assert.ok(frame.sourceLabel && fs.existsSync(path.join(root, frame.record.split(/[?#]/)[0])), frame.title);
  assert.equal(!!frame.period, !!frame.anchor, frame.title);
  assert.equal(Number.isFinite(frame.lat), Number.isFinite(frame.lng), frame.title);
  if (Number.isFinite(frame.lat)) assert.ok(frame.place && Math.abs(frame.lat) <= 90 && Math.abs(frame.lng) <= 180, frame.title);
  if (frame.geoUrl) assert.ok(frame.geoLabel && Number.isFinite(frame.lat), frame.title);
  if (frame.record.includes("#passage-")) assert.ok(expansionPage.includes('id="' + frame.record.split("#")[1] + '"'));
}

const missions = frames.filter(f => f.series === "Mission evidence");
assert.equal(missions.length, 78);
assert.ok(missions.every(m => m.record.includes("#mission-")));
assert.ok(missions.filter(m => Number.isFinite(m.lat)).length >= 41);
const allGermanDivisions = missions.find(m => m.title.includes("German divisions met the daylight"));
assert.equal(allGermanDivisions.lat, undefined);
const march = missions.find(m => m.title.includes("crews see over Nuremberg"));
assert.equal(march.date, "1944-03-30");
assert.equal(march.period, "1944-03-30/31");
assert.ok(march.geoUrl && march.anchor);

const arctic = "Arctic convoy ports", atlantic = "North Atlantic convoy ports";
assert.deepEqual([record(arctic,"PQ 17 · arrival").date, record(arctic,"PQ 17 · arrival").period],
  ["1942-07-11","1942-07-11 to 1942-07-25"]);
assert.equal(record(arctic,"QP 13 · arrival").place, "Reykjavik");
assert.equal(record(arctic,"QP 6 · arrival").lat, undefined);
assert.equal(record(atlantic,"SL 128 · arrival").lat, undefined);
assert.equal(record(atlantic,"HX 233 · departure").date, "1943-04-06");
assert.ok(csv.includes('"1943-04-06"') && !csv.includes("2043-"));
assert.equal(record(atlantic,"HX 233 · arrival").place, "Liverpool, etc.");
const night = record("Big Week · raids and fighter records","RAF Bomber Command · Leipzig");
assert.ok(night && night.anchor && night.record.includes("1944-02-19"));
const patrols = evidence.dieppe.filter(f => f.series.includes("403 Squadron"));
assert.equal(patrols.length, 6);
assert.equal(patrols.find(f => f.time === "16:20").lat, undefined);
assert.equal(patrols.find(f => f.time === "07:15").place, "Dieppe");
const noAreaCount = evidence.norway.find(f => f.series === "Narvik daily reporting" && f.date === "1940-06-01");
assert.ok(noAreaCount.note.includes("no entry") && noAreaCount.note.includes("no sortie count"));
console.log("PASS playback evidence: mixed-precision dates, mission locality sources, convoy ledgers and source links.");
