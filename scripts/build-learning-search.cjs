'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {loadCatalogue} = require('./build-playback-coverage.cjs');
const root = path.join(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const records = [];
const operations = {};
const books = {
  normandy: read('research/transcriptions/normandy-v86-operations.json'),
  britain: read('research/transcriptions/britain-v87-operations.json')
};
for (const [campaign, tracks] of Object.entries(loadCatalogue())) {
  for (const track of tracks) {
    if (track.kind === 'operation') {
      const book = books[campaign];
      const operation = book.operations.find(o => o.id === track.id);
      operations[track.id] = {
        campaign, name: operation.name, question: operation.question,
        answer: operation.consequence, context: operation.intent,
        period: operation.start + ' – ' + operation.end,
        sources: operation.sources.map(id => book.sources[id]).filter(Boolean)
          .map(source => ({label: source.title || source.name, url: source.url})),
        moments: track.frames.map(frame => ({
          date: frame.date, label: frame.title, text: frame.note,
          place: frame.place, points: frame.points, recordUrl: frame.record,
          links: frame.links.map(s => ({label:s.label, url:s.href}))
        }))
      };
    }
    for (const frame of track.frames) {
      records.push({campaign, name: frame.title, date: frame.date, place: frame.place || '', url: frame.record});
    }
  }
}
const archive = read('research/transcriptions/operations-january-june-1944.json');
for (const row of archive.records) {
  const params = new URLSearchParams({from:row.date,to:row.endDate || row.date,playback:row.id});
  records.push({name:row.name, date:row.date, place:archive.forces[row.force]?.label || '', url:'./operations-1944.html?' + params + '#archive-playback'});
}
const coverage = read('dist/airfield-comparison-data.json');
const fields = Object.values(coverage.fields).map(field => ({
  id:field.id, name:field.name, aliases:field.aliases || [], campaigns:field.campaigns
}));
const result = {operations,fields,records:[...new Map(records.filter(r => r.url).map(r => [r.url, r])).values()]};
fs.writeFileSync(path.join(root,'dist/learning-search.json'), JSON.stringify(result) + '\n');
