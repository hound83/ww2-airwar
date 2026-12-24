'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const readRegister = name => JSON.parse(read('research/transcriptions/' + name + '.json'));
const {execFileSync} = require('node:child_process');
execFileSync(process.execPath, [path.join(root, 'scripts/build-learning-stories.cjs'), '--check']);
const context = {window:{}};
for (const name of ['grand-air-war-v77-campaigns.js', 'learning-stories.js']) {
  vm.runInNewContext(read('dist/' + name), context, {filename:name});
}
const stories = [...context.window.AtlasLearningStories];
const expected = [...context.window.GrandAirWarV77Campaigns.campaigns, ...readRegister('v12-campaigns')]
  .map(c => c.id).sort();
assert.deepEqual(stories.map(s => s.id).sort(), expected, 'Every available campaign has a learning story');
const get = id => stories.find(s => s.id === id);
for (const story of stories) {
  assert.ok(story.question.endsWith('?') && story.answer.length > 40, story.id + ': editorial question and answer');
  assert.ok(story.moments.length >= 2 && story.sources.length, story.id + ': linked events and sources');
  let previous = '';
  for (const moment of story.moments) {
    assert.match(moment.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(previous <= moment.date, story.id + ': chronological order');
    previous = moment.date;
    assert.ok(moment.date.slice(0,7) >= story.start && moment.date.slice(0,7) <= story.end, story.id + ': within campaign');
    assert.ok(moment.place && moment.text && moment.sourceLabel && moment.sourceUrl, story.id + ': evidence');
    const record = new URL(moment.recordUrl, 'https://atlas.test/');
    assert.ok(record.host === 'atlas.test' && fs.existsSync(path.join(root, record.pathname.slice(1))), moment.recordUrl);
    assert.ok(moment.sources.every(s => new URL(s.url).protocol.match(/^https?:$/) && s.label.length > 0));
    if (moment.lat != null || moment.lon != null) {
      assert.ok(Number.isFinite(moment.lat) && Number.isFinite(moment.lon) && Math.abs(moment.lat) <= 90 && Math.abs(moment.lon) <= 180);
    }
    if (moment.dating === 'period-anchor') assert.ok(moment.period);
  }
}
const northolt = get('britain').moments.find(m => m.fieldId === 'northolt');
assert.match(northolt.sourceUrl, /rafmuseum.org.uk/);
assert.match(northolt.text, /nine damaged Hurricanes/);
const stalingrad = get('stalingrad').moments;
assert.equal(stalingrad.find(m => m.fieldId === 'tatsinskaya').date, '1942-12-24');
const pitomnik = stalingrad.find(m => m.fieldId === 'stalingrad-pitomnik');
assert.equal(pitomnik.lon, 44.2, 'Use the sourced wartime airfield instead of a regional campaign dot');
assert.equal(pitomnik.period, 'Mid-January 1943');
assert.match(pitomnik.text, /four days earlier/);
assert.equal(get('normandy').moments.find(m => m.date === '1944-07-07').place, 'Caen, Normandy');
assert.equal(get('marketgarden').moments[0].photoId,'wolfheze-gliders');
assert.ok(get('dieppe').moments.every(m => m.date === '1942-08-19'), 'A single-day operation may tell more than one story');
console.log(stories.length + ' campaign stories and ' + stories.reduce((n,s) => n+s.moments.length,0) + ' sourced moments verified.');
