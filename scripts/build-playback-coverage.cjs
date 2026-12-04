'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function loadCatalogue() {
  const ctx = vm.createContext({window: {}, URLSearchParams});
  const scripts = ['grand-air-war-v77-campaigns', 'normandy-1944-story', 'force-rosters-data',
    'campaign-expansion-data', 'campaign-expansion', 'grand-air-war-v86-data',
    'grand-air-war-v87-data', 'playback-evidence-data', 'campaign-playback-catalogue'];
  for (const script of scripts) {
    vm.runInContext(fs.readFileSync(path.join(root, 'dist', script + '.js'), 'utf8'), ctx, {filename: script});
  }
  return ctx.window.AtlasPlaybackCatalogue;
}
function coverageCsv(catalogue) {
  const rows = [['campaign', 'sequence', 'kind', 'label', 'records', 'mapped_records',
    'distinct_dates', 'period_anchors', 'first_date', 'last_date', 'url']];
  for (const [campaign, series] of Object.entries(catalogue)) {
    for (const track of series) {
      const frames = track.frames;
      const href = './grand-air-war-v80.html?campaign=' + campaign + '&playback=' + track.id + '#campaign-playback';
      rows.push([campaign, track.id, track.kind, track.name, frames.length, frames.filter(f => f.points.length).length,
        new Set(frames.map(f => f.date)).size, frames.filter(f => f.anchor).length, frames[0].date, frames.at(-1).date, href]);
    }
  }
  const quote = value => '"' + String(value).replaceAll('"', '""') + '"';
  return rows.map(row => row.map(quote).join(',')).join('\n') + '\n';
}
function archiveCoverage() {
  const {indexPlaces, locations, mappedLocations} = require('../dist/archive-playback-places.js');
  const {archiveAirfields} = require('./build-archive-airfields.cjs');
  const data = require('../research/transcriptions/operations-january-june-1944.json');
  const registry = require('../research/transcriptions/operations-1944-places.json');
  const index = indexPlaces(registry.places);
  const fields = archiveAirfields(data, require('../dist/airfield-comparison-data.json').fields);
  const scope = rows => ({
    records: rows.length, mapped_records: rows.filter(r => mappedLocations(r, index, fields).length).length,
    distinct_start_dates: new Set(rows.map(r => r.date)).size, period_records: rows.filter(r => r.endDate).length
  });
  return {
    id: 'operations-1944', name: 'Air operations, January–July 1944', url: './operations-1944.html#archive-playback',
    first_date: data.period[0], last_date: data.period[1], ...scope(data.records),
    locality_register: './research/transcriptions/operations-1944-places.json',
    towns: registry.places.length, source_labels: index.size,
    records_with_town_or_printed_coordinates: data.records.filter(r => locations(r, index).length).length,
    records_with_worksheet_airfields: Object.keys(fields).length,
    worksheet_airfields: new Set(Object.values(fields).flat().map(f => f.id)).size,
    records_mapped_only_by_worksheet_airfield: data.records.filter(r => fields[r.id] && !locations(r, index).length).length,
    records_with_source_coordinates: data.records.filter(r => locations(r, index).some(p => p.reported)).length,
    by_kind: Object.entries(data.kinds).map(([id, name]) =>
      ({id, name, ...scope(data.records.filter(r => r.kind === id))}))
  };
}
if (require.main === module) {
  const file = path.join(root, 'research/exports/playback-coverage.csv');
  fs.writeFileSync(file, coverageCsv(loadCatalogue()));
  fs.writeFileSync(path.join(root, 'research/exports/playback-archive-coverage.json'), JSON.stringify(archiveCoverage(), null, 2) + '\n');
}
module.exports = {loadCatalogue, coverageCsv, archiveCoverage};
