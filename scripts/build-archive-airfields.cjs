'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

// A Davis mission summary cites specific rows of a named workbook. The station register
// transcribes the same worksheet row separately for its A/F target. Place names are not keys.
function archiveAirfields(archive, fields) {
  const observations = new Map();
  for (const field of Object.values(fields)) {
    if (field.identity !== 'airfield' || !Number.isFinite(field.lat) || !Number.isFinite(field.lon)) continue;
    for (const observation of field.observations) {
      if (observation.campaign !== 'western-missions' || observation.kind !== 'Attack report') continue;
      const row = /^Worksheet (1944-[12]), original row (\d+) · A\/F$/.exec(observation.locator);
      if (!row) continue;
      const key = row[1] + ':' + row[2];
      if (observations.has(key)) throw Error('Multiple airfields on a single Davis target row: ' + key);
      observations.set(key, {field, observation});
    }
  }
  const linked = {};
  for (const record of archive.records) {
    if (record.kind !== 'target-summary' || !['davisMay', 'davisJuly'].includes(record.source)) continue;
    const locator = /^(1944-[12]) · worksheet rows? (\d+(?:[–-]\d+)?(?:, \d+(?:[–-]\d+)?)*)$/.exec(record.locator);
    if (!locator) throw Error('Unrecognized Davis mission worksheet reference: ' + record.id);
    const names = new Map();
    for (const token of locator[2].split(', ')) {
      const [first, last = first] = token.split(/[–-]/).map(Number);
      if (first < 1 || last < first) throw Error('Invalid Davis worksheet row range: ' + record.id);
      for (let number = first; number <= last; number++) {
        const entry = observations.get(locator[1] + ':' + number);
        if (!entry) continue;
        const {field, observation} = entry;
        if (archive.sources[record.source].url !== observation.source || record.date !== observation.from || record.date !== observation.to || observation.precision !== 'day') {
          throw Error('Davis mission and airfield record disagree on workbook or date: ' + record.id);
        }
        if (!field.geoSource || !field.geoLocator) throw Error('Verified airfield lacks coordinate provenance: ' + field.id);
        names.set(field.id, {id: field.id, name: field.name, lat: field.lat, lng: field.lon,
          geoSource: field.geoSource, geoLocator: field.geoLocator});
      }
    }
    if (names.size) linked[record.id] = Array.from(names.values()).sort((a,b) => a.name.localeCompare(b.name, 'en'));
  }
  return linked;
}
function build() {
  const archive = read('research/transcriptions/operations-january-june-1944.json');
  const {fields} = read('dist/airfield-comparison-data.json');
  const data = archiveAirfields(archive, fields);
  fs.writeFileSync(path.join(root, 'dist/archive-airfield-data.js'), '/* Generated from shared Davis worksheet rows. */\nwindow.AtlasArchiveAirfields='+JSON.stringify(data)+';\n');
  return data;
}
if (require.main === module) build();
module.exports = {archiveAirfields, build};
