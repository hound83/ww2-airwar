'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {loadCatalogue, coverageCsv, archiveCoverage} = require('../scripts/build-playback-coverage.cjs');
const root = path.join(__dirname, '..');
const catalogue = loadCatalogue();
assert.equal(Object.keys(catalogue).length, 42);
const all = Object.values(catalogue).flat();
const frames = series => series.flatMap(t => t.frames);
assert.equal(frames(all.filter(t => t.kind === 'campaign')).length, 214);
assert.equal(frames(all.filter(t => t.kind === 'operation')).length, 20);
assert.equal(all.filter(t => t.kind === 'operation').length, 9);
assert.equal(catalogue.normandy[0].frames.filter(f => f.anchor).length, 8);
assert.deepEqual(Array.from(catalogue.normandy.find(t => t.id === 'cobra').frames, f => f.date),
  ['1944-07-24','1944-07-25','1944-07-27','1944-07-31']);
for (const [campaign, series] of Object.entries(catalogue)) {
  assert.equal(new Set(series.map(t => t.id)).size, series.length, campaign);
  for (const t of series) {
    assert.ok(t.frames.length, t.id);
    let last = '';
    for (const f of t.frames) {
      assert.ok(f.date >= last && /^19(?:3[6-9]|4[0-5])-\d\d-\d\d$/.test(f.date), t.name + ': ' + f.date);
      last = f.date;
      assert.ok(f.title && f.record && f.links.length > 0, campaign + '/' + t.id + ': ' + f.title);
      for (const l of f.links) {
        assert.ok(l.label && (l.href.startsWith('http') || l.href.startsWith('./')), l.href);
        if (l.href.startsWith('./')) assert.ok(fs.existsSync(path.resolve(root, l.href.split(/[?#]/)[0])), l.href);
      }
      for (const p of f.points) {
        assert.equal(p.length, 2);
        assert.ok(p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
      }
    }
  }
}
assert.equal(coverageCsv(catalogue), fs.readFileSync(path.join(root, 'research/exports/playback-coverage.csv'), 'utf8').replace(/\r\n/g, '\n'));
console.log('PASS dated playback coverage for all 42 campaigns, specialist dossiers and nine operation series.');

const archive = archiveCoverage();
assert.deepEqual(archive, require('../research/exports/playback-archive-coverage.json'));
assert.equal(archive.records, 2103);
assert.equal(archive.distinct_start_dates, 213);
assert.equal(archive.records_with_source_coordinates, 2);
assert.equal(archive.mapped_records, 777);
assert.equal(archive.records_with_town_or_printed_coordinates, 775);
assert.equal(archive.records_with_worksheet_airfields, 24);
assert.equal(archive.worksheet_airfields, 48);
assert.equal(archive.records_mapped_only_by_worksheet_airfield, 2);
assert.equal(archive.by_kind.reduce((n, k) => n + k.mapped_records, 0), archive.mapped_records);
const {indexPlaces, locations, mappedLocations} = require('../dist/archive-playback-places.js');
const reg = require('../research/transcriptions/operations-1944-places.json');
const index = indexPlaces(reg.places);
assert.equal(index.size, reg.places.reduce((n,p) => n + p.labels.length, 0), 'one unambiguous entry per printed label');
assert.equal(new Set(reg.places.map(p => p.id)).size, reg.places.length);
const records = require('../research/transcriptions/operations-january-june-1944.json').records;
const actualLabels = new Set(records.flatMap(r => [...(r.localities || []), ...(r.kind === 'raid' ? [r.name] : [])]));
for (const [label, p] of index) {
  assert.ok(actualLabels.has(label), label);
  assert.match(p.id, /^\d+$/);
  for (const n of [p.lat, p.lng]) assert.equal(n * 10, Math.round(n * 10));
}
assert.deepEqual(locations({kind: 'loss-return', name: 'Berlin'}, index), []);
assert.equal(locations({kind: 'raid', name: 'Berlin'}, index)[0].town, 'Berlin');
console.log('PASS 1944 archive coverage and bounded town-name matches, including report-only records.');

const vm = require('node:vm');
const parseCsv = require('../scripts/parse-csv.cjs');
const photoExport = 'research/exports/operations-1944-aerial-search.csv';
const aerialRegister = parseCsv(fs.readFileSync(path.join(root, photoExport), 'utf8'), photoExport);
const context = {window: {}};
vm.runInNewContext(fs.readFileSync(path.join(root, 'dist/archive-aerial-data.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'dist/archive-airfield-data.js'), 'utf8'), context);
const fieldIndex = context.window.AtlasArchiveAirfields;
for (const record of records) {
  const sites = mappedLocations(record, index, fieldIndex).filter(p => p.airfield);
  assert.deepEqual(sites.map(p => p.town), Array.from(fieldIndex[record.id] || [], f => f.name), record.id);
}
const onlyByField = records.filter(r => !locations(r, index).length && mappedLocations(r, index, fieldIndex).length);
assert.deepEqual(onlyByField.map(r => r.id), ['us8-1944-05-01-davis-332', 'us8-1944-07-14-davis-473']);
const {recordPhotos, photos} = context.window.AtlasArchiveAerial;
assert.equal(new Set(aerialRegister.map(row => row.archive_record)).size, archive.records);
assert.equal(Object.keys(recordPhotos).length, 130);
assert.equal(photos.length, 27);
assert.equal(new Set(photos.map(p => p.url)).size, 26);
let earlier = 0, later = 0;
for (const row of aerialRegister) {
  const match = photos[recordPhotos[row.archive_record]];
  if (!row.catalogue_or_scan) { assert.equal(match, undefined, row.archive_record); continue; }
  assert.equal(match.date, row.candidate_date);
  assert.equal(match.basis, row.candidate_place_basis);
  assert.equal(match.place, row.candidate_place);
  assert.equal(match.url, row.catalogue_or_scan);
  assert.equal(row.candidate_timing, 'outside record period');
  if (match.date < row.start_date.slice(0, match.date.length)) earlier++;
  if (match.date > row.end_date.slice(0, match.date.length)) later++;
}
assert.deepEqual([earlier, later], [21, 109]);
console.log('PASS all 2,103 mission-level photo statuses, 130 source links and original exposure date precision.');
