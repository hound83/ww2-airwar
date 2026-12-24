#!/usr/bin/env node
/* Reproducible Github Pages entrypoint. Individual stylesheet/data/model scripts
   stay as modular, inspectable files in dist/; no duplicated all-in-one bundle. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
require('./build-narvik.cjs');
require('./build-formations.cjs');
require('./build-operational-balance.cjs');
require('./build-europe.cjs');
require('./build-force-rosters.cjs');
require('./build-campaign-expansion.cjs');
const normandy=JSON.parse(fs.readFileSync(path.join(root,'research/transcriptions/normandy-v86-operations.json'),'utf8'));
fs.writeFileSync(path.join(root,'dist/grand-air-war-v86-data.js'),'/* Generated from research/transcriptions/normandy-v86-operations.json. */\nwindow.NormandyV86Data = '+JSON.stringify(normandy,null,2)+';\n','utf8');
const britain=JSON.parse(fs.readFileSync(path.join(root,'research/transcriptions/britain-v87-operations.json'),'utf8'));
fs.writeFileSync(path.join(root,'dist/grand-air-war-v87-data.js'),'/* Generated from research/transcriptions/britain-v87-operations.json. */\nwindow.BritainV87Data = '+JSON.stringify(britain,null,2)+';\n','utf8');
const claimCases=JSON.parse(fs.readFileSync(path.join(root,'research/transcriptions/claims-losses-v88.json'),'utf8'));
fs.writeFileSync(path.join(root,'dist/grand-air-war-v88-data.js'),'/* Generated from research/transcriptions/claims-losses-v88.json. */\nwindow.AtlasClaimLossData = '+JSON.stringify(claimCases,null,2)+';\n','utf8');
const britainCampaign=JSON.parse(fs.readFileSync(path.join(root,'research/transcriptions/battle-of-britain-campaign-claims-1940.json'),'utf8'));
fs.writeFileSync(path.join(root,'dist/grand-air-war-v90-data.js'),'/* Generated from research/transcriptions/battle-of-britain-campaign-claims-1940.json. */\nwindow.AtlasBritainCampaignLossData = '+JSON.stringify(britainCampaign,null,2)+';\n','utf8');
const performance=JSON.parse(fs.readFileSync(path.join(root,'research/transcriptions/aircraft-performance.json'),'utf8'));
fs.writeFileSync(path.join(root,'dist/atlas-v75-performance-data.js'),'/* Generated from research/transcriptions/aircraft-performance.json; do not edit. */\nwindow.AirWarV75PerformanceData = '+JSON.stringify(performance,null,2)+';\n','utf8');
const source=fs.readFileSync(path.join(root,'dist/index.html'),'utf8').replace(/\r\n/g,'\n');
const assets=['atlas.css','atlas-v75.css','model-v3-data.js','model-v3.js','model-v4-data.js','atlas-v6-data.js','atlas-v7-data.js','atlas-v71-data.js','atlas-v72-data.js','atlas-v73-data.js','atlas-v74-data.js','atlas-v75-production.js','atlas-v75-evidence.js','atlas-v75-performance-data.js','atlas-v75-aircraft.js','atlas-v75-aircraft-view.js','atlas-v75-lab.js','atlas-v75-evidence-views.js','atlas-v75-german-production.js','atlas-v75-german-views.js','atlas-v75-map.js','atlas-v75.js','model-v4.js','atlas-v5.js','atlas-v6.js'];
let html=source;
for(const asset of assets){
  const attr=asset.endsWith('.css')?'href':'src';
  const version=asset.startsWith('atlas-v75')?'7.5-preview':asset==='model-v4.js'?'7.4&preview=7.5':'7.4';
  const revision=createHash('sha256').update(fs.readFileSync(path.join(root,'dist',asset),'utf8').replace(/\r\n/g,'\n')).digest('hex').slice(0,12);
  const old=`${attr}="./${asset}"`,next=`${attr}="./dist/${asset}?v=${version}&r=${revision}"`;
  if(!html.includes(old))throw Error('Missing expected local asset '+old);
  if(!fs.existsSync(path.join(root,'dist',asset)))throw Error('Missing dependency '+asset);
  html=html.replace(old,next);
}
if(/(?:src)="\.\/(?!dist\/)/.test(html))throw Error('Unexpected unresolved relative dependency');
fs.writeFileSync(path.join(root,'pilot-lab.html'),html,'utf8');
const learningHome=fs.readFileSync(path.join(root,'dist/learning-home.html'),'utf8').replace(/\r\n/g,'\n');
fs.writeFileSync(path.join(root,'index.html'),learningHome,'utf8');
console.log('Built learning homepage and pilot lab ('+Buffer.byteLength(html)+' bytes; '+assets.length+' modular assets).');

// The visual coverage report uses the generated operations, station register and playback evidence.
require('./build-playback-evidence.cjs');
require('./build-airfield-comparison.cjs');
require('./build-archive-airfields.cjs').build();
require('./build-archive-aerial.cjs');
const {loadCatalogue, coverageCsv, archiveCoverage} = require('./build-playback-coverage.cjs');
fs.writeFileSync(path.join(root,'research/exports/playback-coverage.csv'),coverageCsv(loadCatalogue()));
fs.writeFileSync(path.join(root,'research/exports/playback-archive-coverage.json'),JSON.stringify(archiveCoverage(),null,2)+'\n');
require('./build-historical-coverage.cjs');
require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'build-historical-coverage.cjs'),'--dutch',path.join(root,'dekkingsrapport.html')]);

require('./build-learning-search.cjs');
require('./build-learning-stories.cjs');
require('./build-learning-balances.cjs');
