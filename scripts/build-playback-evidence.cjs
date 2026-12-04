"use strict";

const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = file => JSON.parse(fs.readFileSync(path.join(root, "research/transcriptions", file + ".json"), "utf8"));
const evidence = {};

function add(campaign, series, frame) {
  if (!/^19(?:3\d|4[0-5])-\d{2}-\d{2}$/.test(frame.date) ||
      new Date(frame.date + "T12:00Z").toISOString().slice(0, 10) !== frame.date) {
    throw Error("Invalid date for " + series + ": " + frame.date);
  }
  if (!frame.title || !frame.sourceUrl || !frame.record ||
      Number.isFinite(frame.lat) !== Number.isFinite(frame.lng)) {
    throw Error("Incomplete frame: " + JSON.stringify(frame));
  }
  (evidence[campaign] ||= []).push({series, ...frame});
}

function span(date, end) {
  return end && end !== date ? {date, period: date + " to " + end, anchor: true} : {date};
}

function source(ref, locator) {
  if (!ref) throw Error("Missing registered source " + locator);
  return {sourceUrl: ref.url, sourceLabel: [ref.title || ref.name, locator].filter(Boolean).join(" · ")};
}

function point(place, site) {
  return {...(place ? {place} : {}), ...(Number.isFinite(site?.lat) && Number.isFinite(site?.lng) ? {lat: site.lat, lng: site.lng} : {})};
}

const locations = read("playback-localities");
function mapped(id, label) {
  const site = locations.places[id];
  if (!site) throw Error("Missing locality " + id);
  return {...point(label || site.name, site), geoUrl: site.geoUrl, geoLabel: site.geoLabel};
}

// The original date text can describe a single day, a night, or a longer reporting window.
for (const part of ["dieppe", "east", "med", "opening", "reich", "west"]) {
  const {campaigns} = read("v102-" + part);
  for (const [id, campaign] of Object.entries(campaigns)) {
    const pins = new Map((locations.missions[id] || []).map(pin => [pin.title, pin]));
    for (const title of pins.keys()) {
      if (!campaign.cases.some(c => c.title === title)) throw Error("Unmatched mission locality: " + title);
    }
    campaign.cases.forEach((c, i) => {
      const pin = pins.get(c.title);
      const firstDay = c.date.slice(0, 10);
      add(id, "Mission evidence", {
        date: firstDay, ...(firstDay === c.date ? {} : {period: c.date, anchor: true}),
        title: c.title, note: c.mission, ...(pin ? mapped(pin.point, pin.label) : {}),
        record: "./campaign-evidence.html?campaign=" + id + "#mission-" + (i + 1),
        ...source(c.sources[0], c.sources[0].locator)
      });
    });
  }
}

const bagration = read("bagration-air-campaign-1944");
for (const c of bagration.cases) {
  add("bagration", "Bagration campaign cases", {
    ...span(c.start, c.end), title: c.title, note: c.summary, ...point(c.point, c),
    record: "./bagration.html?case=" + c.id + "#campaign",
    ...source(bagration.sources[c.source], c.locator)
  });
}

const malta = read("malta-air-campaign-1940-1942");
for (const c of malta.cases) {
  const site = malta.sites[c.site], first = c.evidence[0];
  add("malta", "Malta campaign cases", {
    ...span(c.date, c.end), title: c.title, note: c.story, ...point(c.place || site.name, site),
    record: "./malta.html#" + c.id, ...source(malta.sources[first.source], first.locator)
  });
}

const sicily = read("sicily-air-campaign-1943");
for (const c of sicily.cases) {
  const site = sicily.sites.find(s => s.id === c.site), first = c.evidence[0];
  add("sicily", "Sicily campaign cases", {
    ...span(c.date, c.end), title: c.title, note: c.summary, ...point(site.name, site),
    record: "./sicily.html?case=" + c.id + "#campaign", ...source({title: sicily.sources[first.source][0], url: sicily.sources[first.source][1]}, first.locator)
  });
}

const reich = read("reich-defence-1943-1945");
const archive = read("operations-january-june-1944");
for (const c of reich.cases) {
  const item = c.extra?.[0] || (c.refs?.length ? {source: c.refs[0]} : archive.records.find(r => r.id === c.records?.[0]));
  const ref = reich.sources[item.source] || archive.sources[item.source];
  add("reichdefense", "Defence of the Reich raid cases", {
    ...span(c.date, c.endDate), title: c.title, note: c.story, ...point(c.place, c),
    record: "./reich-defence.html#" + c.id, ...source(ref, item.locator)
  });
}

// These are published operation-specific records. Contemporary theatre returns can include
// other operations on the same day and are left in the broader 1944 archive.
const argumentRecordIds = [
  "raf-5-28419", "us8-1944-02-20-226", "zg26-1944-02-20",
  "us8-1944-02-21-228", "zg26-1944-02-21", "us15-449-1944-02-22",
  "us8-1944-02-22-230", "zg26-1944-02-22", "us8-1944-02-24-233",
  "us8-445-1944-02-24", "zg26-1944-02-24", "raf-5-28827",
  "us15-449-1944-02-25", "us8-1944-02-25-235", "raf-5-28927"
];
const raidAreas = {"raf-5-28419":"2879139", "us8-445-1944-02-24":"2918752", "raf-5-28827":"2834498"};
for (const id of argumentRecordIds) {
  const item = archive.records.find(r => r.id === id);
  if (!item) throw Error("Missing Big Week archive record: " + id);
  const localities = item.localities?.join(", ");
  const command = archive.forces[item.force].label;
  const query = new URLSearchParams({from: item.date, to: item.date, force: item.force, q: item.name});
  add("bigweek", "Big Week · raids and fighter records", {
    ...span(item.date, item.endDate), title: command + " · " + item.name,
    ...(raidAreas[id] ? mapped(raidAreas[id], (localities || item.name) + " · raid area") :
      (localities ? {place: localities} : {})),
    note: item.note || [item.units, item.aircraft, item.locator].filter(Boolean).join(" · "),
    record: "./operations-1944.html?" + query,
    ...source(archive.sources[item.source], item.locator)
  });
}

const patrolDiary = "https://rcaf403squadron.wordpress.com/2015/12/14/august-1942/";
const patrols = [
  ["06:45", "No. 403 Squadron leaves Manston", "manston", "landing", "The first patrol left Manston under Squadron Leader Ford."],
  ["07:15", "Fighters over the ships at Dieppe", "3021411", "landing", "The diary places the first patrol over Dieppe on close cover for the ships. The point marks the coastal area."],
  ["08:20", "First patrol lands", null, "landing", "Three aircraft failed to return from the first patrol. The diary records the landing time."],
  ["11:15", "Second patrol leaves Manston", "manston", "withdrawal", "The second patrol left for withdrawal cover."],
  ["13:15", "Twelve aircraft return", null, "withdrawal", "All twelve aircraft in the second patrol returned."],
  ["16:20", "Third patrol covers the homeward convoy", null, "withdrawal", "The squadron observed most of the ships already well offshore. No exact position is given."]
];
for (const [time, title, locality, section, note] of patrols) {
  add("dieppe", "Dieppe · No. 403 Squadron patrols", {
    date: "1942-08-19", time, title, note, ...(locality ? mapped(locality) : {}),
    record: "./dieppe.html#" + section, sourceUrl: patrolDiary, sourceLabel: "No. 403 Squadron diary · 19 August 1942"
  });
}

const bodenplatte = read("bodenplatte-operation-scope-1944-1945");
const fieldMap = read("bodenplatte-map").sites;
for (const c of bodenplatte.timeline) {
  const field = bodenplatte.sites.find(s => s.id === c.place);
  add("bodenplatte", "Bodenplatte operational chronology", {
    date: c.date, title: c.text.match(/^.*?[.!?](?=\s|$)/)?.[0] || c.text, note: c.text,
    ...point(field?.name || "Operation-wide record", fieldMap[c.place]),
    record: "./bodenplatte.html#event-" + c.id, ...source(bodenplatte.sources[c.source], c.locator)
  });
}

const narvik = read("narvik-daily-1940");
for (const day of narvik.rows) {
  const area = day.areaSorties === null ? "The area table has no entry."
    : "The area table records " + (day.areaApproximate ? "about " : "") + day.areaSorties + " sorties.";
  const qualifier = {"lower-bound-exclusive":"more than ", approximate:"about "}[day.squadronQualifier] || "";
  const diary = day.squadronSorties === null ? "No. 263 Squadron’s diary gives no sortie count."
    : "No. 263 Squadron’s diary records " + qualifier + day.squadronSorties + " sorties.";
  add("norway", "Narvik daily reporting", {
    date: day.date, title: "Narvik · area return and No. 263 Squadron diary", note: area + " " + diary,
    ...mapped("3144987", "Narvik reporting area · regional marker"), record: "./narvik.html#day-" + day.date,
    sourceUrl: day.areaSorties === null ? narvik.squadronSource : narvik.areaSource,
    sourceLabel: day.areaSorties === null ? "No. 263 Squadron · operations record book" : "RAF Air Historical Branch · Campaign in Norway, April–June 1940"
  });
}

// Gazetted port centres and the Atlas's sourced fjord locations identify areas. They cannot reconstruct a ship's track.
const ports = read("playback-ports");
const expansion = read("v12-campaign-sources");
function portFrame(campaign, series, row, edge, dateDetails, printedPlace, note) {
  const {port, qualifier} = dateDetails;
  const place = port || printedPlace;
  const gazetteer = ports[place];
  const coordinates = point(place, gazetteer);
  const qualifierNote = [qualifier, gazetteer?.note].filter(Boolean).join(" ");
  add(campaign, series, {
    date: dateDetails.date, ...(dateDetails.period ? {period: dateDetails.period, anchor:true} : {}),
    title: row.convoy + " · " + edge, note: [note, qualifierNote].filter(Boolean).join(" "),
    ...coordinates, ...(gazetteer ? {geoUrl: gazetteer.url, geoLabel: gazetteer.source} : {}),
    record: "./campaign-expansion.html#passage-" + campaign + "-" + row.convoy.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    ...source(campaign === "atlantic" ? {...expansion.roskill, url: expansion.roskill.url + "#table32"} : expansion.arcticTable,
      (campaign === "atlantic" ? "Table 32" : "Tables A/B") + ", " + row.convoy)
  });
}

for (const row of read("v12-atlantic-passages")) {
  const scope = "Roskill lists " + row.ships + " merchant ships in this convoy.";
  portFrame("atlantic", "North Atlantic convoy ports", row, "departure", {date: row.departure}, row.departurePort, scope);
  portFrame("atlantic", "North Atlantic convoy ports", row, "arrival", {date: row.arrival}, row.arrivalPort, scope);
}

function arcticDate(value) {
  const m = /^(\d+)(?:–(\d+))?\.(\d+)\.(\d{2})(?: \(([^)]+)\))?$/.exec(value);
  if (!m) throw Error("Unknown Arctic date format: " + value);
  const iso = day => "19" + m[4] + "-" + m[3].padStart(2, "0") + "-" + day.padStart(2, "0");
  return {date: iso(m[1]), ...(m[2] ? {period: iso(m[1]) + " to " + iso(m[2])} : {}),
    ...(m[5] ? {port:m[5], qualifier:"The table dates " + m[5] + " only."} : {})};
}
for (const row of read("v12-arctic-passages")) {
  portFrame("arctic-convoys", "Arctic convoy ports", row, "departure", arcticDate(row.departureDate),
    row.departure, row.sailed + " merchant ships sailed on this " + row.direction + " convoy.");
  portFrame("arctic-convoys", "Arctic convoy ports", row, "arrival", arcticDate(row.arrivalDate),
    row.arrival, "The table reports " + row.arrived + " merchant ships arrived.");
}

for (const records of Object.values(evidence)) records.sort((a, b) => a.date.localeCompare(b.date));
fs.writeFileSync(path.join(root, "dist/playback-evidence-data.js"),
  "/* Generated from the historical transcriptions by scripts/build-playback-evidence.cjs. */\nwindow.AtlasPlaybackEvidence = " +
  JSON.stringify(evidence) + ";\n");
