'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const asset = name => JSON.parse(fs.readFileSync(path.join(root,'dist/assets/learning-map',name+'.json'),'utf8'));
global.window = {};
require('../dist/learning-stories.js');
require('../dist/aerial-comparison-data.js');
const {centers,plates}=asset('context');
const {sectors,towns}=asset('physical');
assert.deepEqual(Object.keys(centers).sort(),window.AtlasLearningStories.map(s=>s.id).sort());
assert.deepEqual(plates.map(p=>p.id),window.AtlasAerialPhotos.plates.map(p=>p.id));
const allRivers=new Set();
for(const sector of sectors) {
  const {tiles,rivers}=asset(sector.id);
  assert.ok(tiles.length);
  for (const tile of tiles) {
    assert.ok(tile.box[0]>=sector.box[0] && tile.box[2]<=sector.box[2]);
    assert.ok(tile.box[1]>=sector.box[1] && tile.box[3]<=sector.box[3]);
    for (const shape of [tile.land,tile.lakes]) assert.doesNotMatch(shape,/NaN|undefined|Infinity/);
  }
  for(const river of rivers) {
    allRivers.add(river.name);
    assert.ok(river.labels.length && river.labels.every(p=>p.length===2 && p.every(Number.isFinite)));
  }
}
for(const name of ['Orne','Seine','Volga','Thames','Rhine']) assert.ok(allRivers.has(name),'Missing '+name);
for(const name of ['Caen','London','Valletta','Stalingrad','Leningrad']) assert.ok(towns.some(t=>t[0]===name),name);
console.log('PASS learning map coverage, photo scopes, self-hosted geometry, named rivers and period labels');
