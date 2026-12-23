'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),parent=path.resolve(os.tmpdir()),tmp=fs.mkdtempSync(path.join(parent,'airwar-build-'));
try{
 for(const folder of ['dist','scripts','research/transcriptions','research/exports'])fs.mkdirSync(path.join(tmp,folder),{recursive:true});
 // The historical views join the shared transcription catalogue. Exercise that complete
 // input set with LF and CRLF, including new research files as they are added.
 const files=["research/exports/operations-1944-aerial-search.csv"];
 for (const [folder,extensions] of [['scripts',/\.cjs$/],['dist',/\.(?:js|css|html|svg)$/],['research/transcriptions',/\.(?:csv|json|geojson)$/]]) {
   for (const entry of fs.readdirSync(path.join(root,folder),{withFileTypes:true})) {
     if (entry.isFile() && extensions.test(entry.name)) files.push(folder+'/'+entry.name);
   }
 }
 const expansionOutputs=["campaign-expansion.html","dist/campaign-expansion-data.js",...["episodes","figures","sources","atlantic-passages","arctic-passages","balkan-airlift","romanian-oil"].map(f=>"research/exports/v12-"+f+".csv")];
 const mapOutputs=["dist/archive-airfield-data.js","dist/archive-aerial-data.js","dekkingsrapport.html","research/exports/airfield-unresolved-stations.csv","research/exports/playback-archive-coverage.json","dist/playback-evidence-data.js","research/exports/playback-coverage.csv","dist/airfield-comparison-data.json","research/exports/airfield-coverage.csv","research/exports/airfield-observations.csv","map-coverage.html"];
 const build=()=>cp.execFileSync(process.execPath,[path.join(tmp,'scripts/build-web.cjs')],{stdio:'pipe'});
 for(const file of files)fs.writeFileSync(path.join(tmp,file),fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n'));
 build();
 const histories=fs.readFileSync(path.join(tmp,'formations.html'),'utf8');
 const balanceFiles=['pilot-lab.html','dist/learning-search.json','dist/learning-stories.js','dist/learning-balance-charts.js','research/exports/campaign-balance-audit.json',...mapOutputs,...expansionOutputs,'operational-effects.html','dossier-audit.html','research/exports/operational-effects.csv','research/exports/dossier-audit.csv','research/exports/campaign-coverage.csv','research/exports/campaign-missions.csv','dist/force-rosters-data.js','research/exports/force-rosters.csv','europe.html','dist/europe-index.js','operational-balance.html','dist/operational-balance-index.js',...fs.readdirSync(path.join(tmp,'research/exports')).filter(n=>n.startsWith('operational-balance')).map(n=>'research/exports/'+n)];
 const balanceOutputs=balanceFiles.map(p=>fs.readFileSync(path.join(tmp,p),'utf8'));
 const narvik=fs.readFileSync(path.join(tmp,'narvik.html'),'utf8');
 const lf=fs.readFileSync(path.join(tmp,'index.html'),'utf8'),data=fs.readFileSync(path.join(tmp,'dist/atlas-v75-performance-data.js'),'utf8');
 for(const file of files)fs.writeFileSync(path.join(tmp,file),fs.readFileSync(path.join(tmp,file),'utf8').replace(/\r\n/g,'\n').replace(/\n/g,'\r\n'));
 build();
 balanceFiles.forEach((p,i)=>{
   assert.equal(fs.readFileSync(path.join(tmp,p),'utf8'),balanceOutputs[i],p+' CRLF rebuild');
   assert.equal(fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n'),balanceOutputs[i],p+' published content');
 });
 assert.equal(fs.readFileSync(path.join(tmp,'formations.html'),'utf8'),histories,'formation pages must survive CRLF checkouts');
 assert.equal(fs.readFileSync(path.join(root,'formations.html'),'utf8').replace(/\r\n/g,'\n'),histories,'published formation pages must match the source graph');
 assert.equal(fs.readFileSync(path.join(tmp,'narvik.html'),'utf8'),narvik,'Narvik table must survive CRLF checkouts');
 assert.equal(fs.readFileSync(path.join(root,'narvik.html'),'utf8').replace(/\r\n/g,'\n'),narvik,'published Narvik table must match its transcription');
 assert.equal(fs.readFileSync(path.join(tmp,'index.html'),'utf8'),lf,'LF and CRLF checkouts produce identical HTML and cache hashes');
 assert.equal(fs.readFileSync(path.join(tmp,'dist/atlas-v75-performance-data.js'),'utf8'),data,'generated evidence is deterministic across platforms');
 assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/\r\n/g,'\n'),lf,'committed root entrypoint is current');
 console.log('PASS reproducible build: Windows and Linux line endings produce identical HTML, cache keys and evidence');
}finally{
 if(path.dirname(path.resolve(tmp))!==parent||!path.basename(tmp).startsWith('airwar-build-'))throw Error('Unexpected temporary cleanup path');
 fs.rmSync(tmp,{recursive:true,force:true});
}
// The standalone v7.6 page is not in build-web's generated root entrypoint.
// Validate its independent source/asset graph alongside normal reproducibility checks.
require('./grand-air-war-v76.cjs');
require('./europe.cjs');
require('./campaign-evidence.cjs');

// Historical Europe overview modules and data populations are tested in default CI.
require('./grand-air-war-v77.cjs');

// Verify v7.7 changes visible source data when the user actually operates controls.
require('./grand-air-war-v77-interactions.cjs');

// Grand Air War v8.0 German research and physical chart map regressions.
require('./grand-air-war-v80.cjs');

// Cross-check every rendered campaign, date, scope, aggregation and missing value.
require('./grand-air-war-v80-audit.cjs');

// Full campaign filter/zoom and separated research-population interaction matrix.
require('./grand-air-war-v80-interactions.cjs');

// Normandy operation journeys and dated evidence integrity.
require('./grand-air-war-v86.cjs');

// Bodenplatte airfield observations and source boundaries.
require('./bodenplatte.cjs');

// Operation Bagration campaign evidence and source boundaries.
require('./bagration.cjs');

// Reich defence case chronology, population boundaries and source graph.
require('./reich-defence.cjs');

// Malta campaign chronology, provenance and populations.
require('./malta.cjs');

// Sicily campaign chronology, capture dates, readiness and source scope.
require('./sicily.cjs');

require('./campaign-review.cjs');
require('./formations.cjs');
require('./operational-balance.cjs');

require("./campaign-expansion.cjs");

require("./campaign-playback.cjs");
require("./playback-evidence.cjs");
require("./airfield-comparison.cjs");
require("./archive-airfields.cjs");
require("./aerial-comparison.cjs");
require("./historical-map-coverage.cjs");

require('./learning-stories.cjs');
require('./learning-map.cjs');
require('./learning-balances.cjs');
