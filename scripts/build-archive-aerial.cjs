"use strict";

const fs = require("node:fs");
const path = require("node:path");
const parseCsv = require("./parse-csv.cjs");
const {indexPlaces, mappedLocations} = require("../dist/archive-playback-places.js");
const archive = require("../research/transcriptions/operations-january-june-1944.json");
const {archiveAirfields} = require("./build-archive-airfields.cjs");
const fieldIndex = archiveAirfields(archive, require("../dist/airfield-comparison-data.json").fields);
const records = archive.records;
const places = indexPlaces(require("../research/transcriptions/operations-1944-places.json").places);
const root = path.join(__dirname, "..");
const register = "research/exports/operations-1944-aerial-search.csv";
const rows = parseCsv(fs.readFileSync(path.join(root, register), "utf8"), register);
const byId = new Map(records.map(record => [record.id, record]));
const photos = [], photoIndex = new Map(), recordPhotos = {};

for (const row of rows) {
  const id = row.archive_record;
  const record = byId.get(id);
  if (!record || row.start_date !== record.date || row.end_date !== (record.endDate || record.date)) {
    throw Error("Unknown, duplicated or misdated archive record: " + id);
  }
  byId.delete(id);
  const points = mappedLocations(record, places, fieldIndex);
  const fields = points.filter(p => p.airfield).length;
  const printed = points.filter(p => p.reported).length;
  if (Number(row.airfield_points) !== fields || Number(row.source_coordinate_points) !== printed ||
      Number(row.town_points) !== points.length - fields - printed || Number(row.mapped_points) !== points.length) throw Error("Locality index disagrees with search for " + id);
  if (!row.candidate_date && !row.candidate_place && !row.catalogue_or_scan) {
    if (+row.in_window_frames || +row.same_day_frames || +row.other_wartime_frames) throw Error("Missing archived example: " + id);
    continue;
  }
  const {candidate_date: date, candidate_place: place, catalogue_or_scan: url} = row;
  const basis = row.candidate_place_basis;
  const locationBasis = p => p.airfield ? "identified airfield" : p.reported ? "coordinates printed in source" : "town vicinity";
  if (!points.some(p => p.town === place && locationBasis(p) === basis) || !/^\d{4}-\d{2}(-\d{2})?$/.test(date) ||
      !/^https:\/\/(data\.geopf\.fr|historicengland\.org\.uk)\//.test(url)) {
    throw Error("Incomplete or unverified archive example: " + id);
  }
  const key = JSON.stringify([date, place, url, basis]);
  if (!photoIndex.has(key)) {
    photoIndex.set(key, photos.length);
    photos.push({date, place, url, basis});
  }
  recordPhotos[id] = photoIndex.get(key);
}
if (byId.size) throw Error("Aerial register is missing " + byId.size + " archive records.");
const destination = path.join(root, "dist/archive-aerial-data.js");
fs.writeFileSync(destination, "/* Generated from " + register + ". */\nwindow.AtlasArchiveAerial = " +
  JSON.stringify({photos, recordPhotos}) + ";\n");
