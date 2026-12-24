'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const baseName = 'research/exports/campaign-balance-audit.json';
const chartName = 'dist/learning-balance-charts.js';
const data = JSON.parse(read(baseName));
const ctx = {window:{}};
vm.runInNewContext(read(chartName), ctx);
vm.runInNewContext(read('dist/grand-air-war-v77-campaigns.js'), ctx);
const expected = [...ctx.window.GrandAirWarV77Campaigns.campaigns,
  ...JSON.parse(read('research/transcriptions/v12-campaigns.json'))].map(c=>c.id);
const charts = ctx.window.AtlasBalanceCharts;
const ids = data.campaigns.map(c=>c.id);
assert.equal(new Set(ids).size,42);
assert.deepEqual(ids,expected);
const byId = Object.fromEntries(data.campaigns.map(c=>[c.id,c]));
const defined = (value, label) => assert.ok(typeof value==='string' && value.trim(), label);
function url(value) { assert.ok(['http:','https:'].includes(new URL(value).protocol),value); }

let observations=0, openSides=0;
for(const c of data.campaigns) {
  assert.equal(c.sides.length,2,c.id);
  assert.equal(c.complete,false,c.id);
  assert.equal(c.status,c.charts.length?'chart':c.sides.some(s=>s.records.length)?'partial':'gap',c.id);
  assert.deepEqual(c.charts,Array.from(charts[c.id]||[],s=>s.title));
  for(const s of c.sides) {
    defined(s.force,c.id); defined(s.next,c.id);
    if(!s.records.length) openSides++;
    observations+=s.records.length;
    assert.ok(s.context.length,c.id);
    for(const ref of s.context){defined(ref.locator,c.id);url(ref.url);}
    const coverage=Object.keys(data.labels).filter(k=>s.records.some(r=>r.tags.includes(k)));
    assert.deepEqual(s.covered,coverage,c.id);
    for(const r of s.records) {
      for(const field of ['force','period','finding','source','locator','quality']) defined(r[field],c.id+' '+field);
      assert.ok(r.tags.length&&r.tags.every(t=>t in data.labels),c.id);
      url(r.url);
    }
  }
  if(c.highlight) {
    for(const field of ['force','period','finding','source']) defined(c.highlight[field],c.id+' '+field);
    url(c.highlight.url);
  }
}
assert.equal(observations,129);
assert.equal(openSides,15);
assert.equal(Object.keys(charts).length,10);
assert.equal(data.campaigns.filter(c=>c.status==='partial').length,32);
assert.equal(data.campaigns.filter(c=>c.status==='gap').length,0);
assert.equal(byId.finland.sides[1].records.filter(r=>r.finding.startsWith('311 combat aircraft')).length,1);
assert.ok(byId.berlin.sides[0].covered.includes('readyOpen'));
assert.ok(!byId.berlin.sides[0].covered.includes('readyClose'));
assert.deepEqual(byId.berlin.sides[1].covered,[]);
assert.ok(byId.dieppe.sides[1].covered.includes('readyClose'));
assert.ok(!byId.bagration.sides[1].covered.includes('ready'));
assert.ok(byId.spain.sides[0].force.includes('Republican'));

for(const [id,series] of Object.entries(charts)) {
  for(const s of series) {
    for(const field of ['title','kind','meaning','limit','locator']) defined(s[field],id+' '+field);
    url(s.source.url);
    if(s.extraSource) {url(s.extraSource.url);defined(s.extraSource.locator,id);}
    let previous;
    for(const p of s.points) {
      assert.ok(Number.isInteger(p.value) && p.value>=0,id);
      if(p.opening!==undefined) {
        const f=p.flows;
        const amounts=['opening','newAircraft','fromRepair','transferIn','combat','other','toRepair','transferOut','closing'];
        for(const k of amounts) assert.ok(Number.isInteger(f[k]) && f[k]>=0,id+' '+k);
        assert.equal(p.received,f.newAircraft+f.fromRepair+f.transferIn,id);
        assert.equal(p.removed,f.combat+f.other+f.toRepair+f.transferOut,id);
        assert.equal(p.value,p.opening+p.received-p.removed,id);
        if(previous) assert.equal(previous.value,p.opening,id+' continuity');
      }
      previous=p;
    }
  }
}
assert.deepEqual(Array.from(charts.dieppe[0].points,p=>p.value),[230,70,194]);
assert.equal(charts.dieppe[0].points[0].approximate,true);
assert.equal(charts.kursk.length,5);
assert.equal(charts.bagration.length,3);
assert.equal(charts.hungary[0].points.at(-1).value,6);
assert.equal(charts['baltic-courland'][0].points.at(-1).value,32);
assert.ok(fs.existsSync(path.join(root,'research/sources/atlas-v14-balance-review.md')));
console.log('Campaign balances verified across 42 dossiers, 84 opposing-force reviews, 129 observations and every chart row.');
