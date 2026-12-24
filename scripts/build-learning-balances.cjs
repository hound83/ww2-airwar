'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = name => JSON.parse(fs.readFileSync(path.join(root, 'research/transcriptions', name + '.json'), 'utf8'));
const write = (file, value) => fs.writeFileSync(path.join(root, file), value, 'utf8');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'dist/grand-air-war-v77-campaigns.js'), 'utf8'), ctx);
const original = ctx.window.GrandAirWarV77Campaigns;
const expansion = read('v12-campaigns');
const sources12 = read('v12-campaign-sources');
const audit = read('campaign-evidence-audit-2026-11-12');
const study = read('operational-balance');
const newMovements = read('v14-movement-register');
const notes = read('v14-force-questions');
const labels = {
  ready: 'Serviceable aircraft snapshot', readyOpen: 'Opening serviceability for a defined operation or day',
  readyClose: 'Closing serviceability for that operation or day', stock: 'Aircraft on strength',
  loss: 'Own aircraft losses or missing aircraft', damage: 'Damage recorded',
  deliveries: 'Deliveries or issues received', repair: 'Aircraft returned from repair',
  transferIn: 'Transfers into the formation', transferOut: 'Transfers out of the formation',
  crew: 'Aircrew strength, casualties or replacements'
};
const campaigns = [...original.campaigns, ...expansion].map(c => ({
  id:c.id, title:c.name, start:c.start, end:c.end, complete:false,
  sides:notes[c.id].map(([force, next]) => ({force,next,records:[],context:[]})), charts:[]
}));
const byId = Object.fromEntries(campaigns.map(c => [c.id,c]));
function record(id, side, force, period, tags, finding, source, locator, quality) {
  if (!byId[id] || !byId[id].sides[side] || !source || !source.url || !locator) throw Error('Unresolved record: ' + id + ' / ' + force);
  if (tags.some(tag => !(tag in labels))) throw Error('Unknown evidence category: '+tags);
  byId[id].sides[side].records.push({force,period,tags,finding,source:source.title || source.name,url:source.url,locator,quality});
}
// Explicit category decisions for the audited series. Combat, sortie and victory-claim
// counts appear only in the specialist source register unless the same record includes own losses.
const tagsBySeries = {
  'spain-republican-rgva-losses':'loss','spain-condor-losses':'loss',
  'poland-german-losses':'loss damage','poland-polish-strength':'stock','poland-polish-losses':'loss',
  'norway-luftwaffe-losses':'loss','france-vuillemin-losses':'loss','france-shaa-stocks':'stock ready',
  'france-shaa-receipts':'deliveries','france-netherlands-may-aircraft':'stock loss',
  'france-netherlands-may-german-losses':'loss','france-belgian-aviation-fighter-cases':'ready loss',
  'france-german-west-may-june-by-role':'loss damage','britain-raf-group-stock':'ready',
  'britain-luftflotte-stock':'stock','malta-raf-october-blitz-losses':'loss','malta-raf-october-daily':'ready loss damage',
  'barbarossa-northwest-fighter-regiments':'stock','dieppe-lf3-fighter-readiness':'ready readyOpen readyClose deliveries',
  'stalingrad-german-transport-losses':'loss','reich-eighth-af-sortie-loss-rates':'loss',
  'sicily-tactical-assault-losses-by-type':'loss','sicily-regia-airfield-readiness':'stock ready',
  'italy-maaf-campaign-returns':'loss','kursk-soviet-opening-strength':'ready readyOpen stock',
  'kursk-16va-first-week-losses':'loss','kursk-2va-south-daily':'loss','kursk-17va-south-daily':'loss',
  'kursk-viii-fliegerkorps-5-july-losses':'loss','kursk-2va-july-balanced-formation-movements':'stock deliveries repair transferIn transferOut loss',
  'kursk-16va-july-formation-losses':'loss','schweinfurt-august-wartime-targets':'loss',
  'schweinfurt-german-august-secondary-losses':'loss','bigweek-us-mission-losses':'loss','bigweek-zg-horst-wessel-cases':'loss damage',
  'normandy-early-june-german-unit-losses':'loss damage','normandy-us-airborne-d-and-d1':'loss',
  'normandy-lf3-holding-unit-receipts':'deliveries','normandy-lf3-ground-damage':'damage',
  'normandy-cobra-ahb-escort-and-flak':'loss','bagration-jg51-i-movement':'stock deliveries repair transferIn transferOut loss',
  'bagration-jg51-iv-movement':'stock deliveries repair transferIn transferOut loss',
  'market-ix-tcc-dispatch-loss':'loss','market-rasc-resupply-daily':'loss','market-hulsberg-german-airframe':'loss',
  'market-cuijk-fw190':'loss','market-grave-f5b':'loss','bodenplatte-axis-selected-units':'loss damage',
  'bodenplatte-polish-131wing':'loss','bodenplatte-asch-usaaf':'loss','berlin-16va-serviceable-opening':'ready readyOpen',
  'berlin-16va-operation-losses-and-claims':'loss','berlin-16va-daily-operation-excerpts':'loss'
};
const highlights = {
  'spain-republican-rgva-losses':'Of 567 aircraft in this Republican loss register, 201 were lost in accidents. Replacing combat losses alone would have left a substantial hole.',
  'poland-polish-losses':'Alongside 333 aircraft lost on operations, 116 serviceable aircraft were interned. An aircraft could disappear from the Polish fighting force while still fit to fly.',
  'france-shaa-receipts':'Some deliveries entered the French accounts while still incomplete at a depot. Only the separate unit-receipt figure shows how many reached the flying units before its cutoff.',
  'malta-raf-october-daily':'On 16 October, 46 Spitfires were serviceable and the RAF flew 125 sorties. The figures answer different questions: a fighter could go up more than once.',
  'schweinfurt-august-wartime-targets':'The wartime report lists 36 US aircraft lost on the Schweinfurt mission and 23 on the Regensburg mission that day. These were separate forces. A later account puts the Regensburg loss one aircraft higher.',
  'bigweek-us-mission-losses':'Both the Eighth and Fifteenth Air Forces took part. An Eighth Air Force loss total covers only part of the US bomber effort that week.',
  'normandy-lf3-holding-unit-receipts':'Luftflotte 3 recorded 1,105 aircraft received by its holding units in the month after D-Day. The report stops before delivery to front-line units, so it cannot tell us how many reinforcements actually flew.',
  'market-ix-tcc-dispatch-loss':'IX Troop Carrier Command recorded 98 powered aircraft and 137 gliders lost across the operation. Replacing a glider and replacing the aircraft and crew that towed it posed different problems.',
  'bodenplatte-polish-131wing':'For the Polish wing at this airfield, the reconstruction records 18 Spitfires destroyed on the ground and two lost in the air. Loss of flying machines and loss of trained pilots could therefore follow very different patterns.'
};
function span(start,end) { return start === end ? start : start + ' to ' + end; }
for (const [id, tags] of Object.entries(tagsBySeries)) {
  const series = audit.series.find(s => s.id === id);
  const starts = series.rows.map(r => r.from).sort(), ends = series.rows.map(r => r.to).sort();
  record(series.campaign, series.side === 'Axis' ? 1 : 0, series.force, span(starts[0],ends.at(-1)), tags.split(' '),
    series.scope,audit.sources[series.sourceId],series.locator,series.status + ' · ' + series.confidence + ' confidence');
  if (highlights[id]) byId[series.campaign].highlight={finding:highlights[id],force:series.force,period:span(starts[0],ends.at(-1)),source:audit.sources[series.sourceId].title,url:audit.sources[series.sourceId].url};
}
// Selected factual observations are attributed to the subject of the measure, including
// sources authored by the opposing command. Each claim/damage category retains its qualifier.
const chosen = {
  norway:[[0,10,'loss']],france1940:[[0,1,'loss']],britain:[[0,3,'ready'],[0,10,'loss'],[1,9,'ready'],[1,11,'loss']],
  malta:[[0,3,'deliveries'],[1,1,'loss']],barbarossa:[[1,3,'loss'],[0,5,'loss']],dieppe:[[0,3,'loss'],[1,0,'loss']],
  reichdefense:[[1,0,'loss']],sicily:[[0,5,'loss']],bigweek:[[0,2,'crew']],normandy:[[1,7,'stock'],[1,13,'loss']],
  bagration:[[0,0,'ready'],[0,1,'crew']],marketgarden:[[0,0,'loss']],bodenplatte:[[0,7,'stock'],[0,8,'loss'],[1,2,'loss']],
  'bomber-command':[[0,5,'loss']],'channel-offensive':[[0,2,'loss'],[0,3,'crew']],
  'north-africa':[[1,2,'loss'],[1,3,'damage'],[1,4,'loss']],romania:[[0,1,'loss'],[0,2,'crew']],
  'baltic-courland':[[0,3,'loss']]
};
for (const [id, rows] of Object.entries(chosen)) {
  const c = original.campaigns.find(x=>x.id===id);
  const facts = c ? c.facts : expansion.find(x=>x.id===id).episodes.flatMap(e=>e.figures);
  for (const [side,index,tag] of rows) {
    const f = facts[index];
    const ref = c ? original.sources[f.sourceId] : sources12[f.source];
    record(id,side,f.scope,f.period || f.date,[tag],f.label + ': ' + f.value + ' ' + f.unit + '.',ref,ref.locator || ref.title,f.type);
  }
}
function studyRows(id, studyId, side, items) {
  const s = study.studies.find(x=>x.id===studyId);
  for (const [rowId,tag] of items) {
    const r = s.rows.find(x=>x.id===rowId);
    record(id,side,r.scope,r.dates,[tag],r.label + ': ' + r.value + ' ' + r.unit + '.',study.sources[r.source],r.locator,r.qualifier);
  }
}
studyRows('britain','britain',0,[['overnight','repair'],['pilot-short','crew']]);
studyRows('reichdefense','germany',1,[['new-pilots','crew'],['lost-pilots','crew'],['june-ready','ready'],['july-ready','ready']]);
studyRows('malta','mediterranean',0,[['bow-in','deliveries']]);
for (const r of read('v14-additional-balance-evidence')) record(r.campaign,r.side,r.force,r.period,r.tags,r.finding,{title:r.source,url:r.url},r.locator,r.quality);
const soviet = read('v14-soviet-operation-losses');
for (const [id,operation,from,to,losses,scope] of soviet.rows) {
  record(id,id==='finland'?1:0,'Soviet forces in the '+operation,span(from,to),['loss'],
    losses.toLocaleString('en')+' combat aircraft recorded lost. '+scope,soviet.source,'Table 98, '+operation+' row, combat aircraft: in operation.',
    'Retrospective statistical compilation; equipment category, all reported causes.');
}

// Context links are intentionally excluded from coverage calculations. In particular
// a convoy dispatch, civilian death or supply tonnage cannot fill a fighter/aircrew column.
const catalogueFacts = read('campaign-force-coverage');
for (const [id, c] of Object.entries(catalogueFacts)) {
  for(const s of byId[id].sides) s.context.push({title:c.title,url:c.source,locator:c.locator,scope:c.geography});
}
for(const c of expansion){
  for(const s of byId[c.id].sides){
    for (const key of new Set(c.episodes.flatMap(e=>e.sources))){
      const source=sources12[key];
      s.context.push({title:source.name,url:source.url,locator:source.locator,scope:c.gap});
    }
  }
}
const charts = {};
function chart(id, spec) {
  (charts[id] ||= []).push(spec);
  byId[id].charts.push(spec.title);
}
function ledgerPoint(row, period) {
  const received = row.newAircraft + row.fromRepair + row.transferIn;
  const removed = row.combat + row.other + row.toRepair + row.transferOut;
  if (row.opening + received - removed !== row.closing) throw Error('Unreconciled row: ' + period);
  return {label:period,value:row.closing,opening:row.opening,received,removed,flows:row};
}
function ledgerChart(id, side, title, source, locator, meaning, limit, rows, extraSource) {
  const points=rows.map(({period,...row})=>ledgerPoint(row,period));
  const end = rows.at(-1).period;
  const type = 'Historical unit inventory, aircraft held';
  chart(id,{title,kind:type,meaning,limit,points,source,locator,extraSource});
  record(id,side,title,span(rows[0].period,end),['stock','deliveries','repair','transferIn','transferOut','loss'],meaning+' '+limit,source,locator,'Reconciled transcription for the named unit and type');
}
for(const s of newMovements.series){
  const rows=s.rows.map(row=>Object.fromEntries(newMovements.columns.map((key,i)=>[key,row[i]])));
  ledgerChart(s.campaign,1,s.unit+' · '+s.type,newMovements.sources[s.returnKey || 'return'],s.locator,s.meaning,s.limit,rows,newMovements.sources[s.stationKey || 'stations']);
}
const b=read('bagration-air-campaign-1944');
for(const [unit,title,meaning] of [['i-jg51','I./JG 51','In July, new aircraft and repairs covered every departure, leaving the group with 28 of this type. In August, six arrivals fell short of fourteen departures.'],['iii-jg51','III./JG 51','The group held fewer aircraft after July. In August transfers and repair returns helped keep its closing stock level despite continued losses.']]){
  const src=b.balances.filter(r=>r.unit===unit);
  const rows=src.map(r=>({period:r.period,opening:r.open,newAircraft:r.newBuild,fromRepair:r.repair,transferIn:r.transferIn,combat:r.enemy,other:r.nonEnemy,toRepair:r.overhaul,transferOut:r.transferOut,closing:r.close}));
  ledgerChart('bagration',1,title+' · Bf 109 G-6',b.sources[src[0].source],'Movement sheet, Bf 109G-6 row in June, July and August 1944',meaning,'Calendar months include days outside the offensive. The count covers aircraft on the books, including unserviceable airframes. There is no matching monthly pilot ledger.',rows);
}
const fourthGroup=audit.series.find(s=>s.id==='bagration-jg51-iv-movement');
chart('bagration',{
  title:'IV./JG 51 · Bf 109 G-6',kind:'Historical unit inventory, aircraft held',
  meaning:'Fifteen aircraft transferred out in June. These transfers accounted for more of the drop in holdings than the unit’s enemy-action and other losses combined.',
  limit:fourthGroup.scope,source:audit.sources[fourthGroup.sourceId],locator:fourthGroup.locator,
  points:fourthGroup.rows.map(r=>{const v=r.values;return ledgerPoint({opening:v.opening,newAircraft:v.factory,fromRepair:v.repairReturns,transferIn:v.transfersIn,combat:v.enemyAction,other:v.otherLosses,toRepair:v.overhaulOut,transferOut:v.transfersOut,closing:v.closing},r.from);})
});
const kursk=audit.series.find(s=>s.id==='kursk-2va-july-balanced-formation-movements');
for(const r of kursk.rows){
  const v=r.values, row={period:r.from,opening:v.opening,newAircraft:v.factoryReceived,fromRepair:v.repairReturns,transferIn:v.transfersIn,combat:v.combatLosses,other:v.nonCombatLosses,toRepair:v.sentToRepair,transferOut:v.transfersOut,closing:v.closing};
  const point=ledgerPoint(row,r.from);
  chart('kursk',{title:r.formation+(r.aircraftClass?' · '+r.aircraftClass:''),kind:'Historical unit inventory, aircraft held',source:audit.sources[kursk.sourceId],locator:kursk.locator,limit:'1 July to 1 August 1943. This formation row reconciles. Summing the broader air-army table gives a discrepancy of eight aircraft. These holdings do not establish serviceability.',meaning:point.received>=point.removed?'Arrivals exceeded departures in July. Transfers into the formation accounted for most additions.':'July arrivals fell short of departures. The return distinguishes new aircraft and transfers from those coming back from repair.',points:[point]});
}
function snapshot(id,title,kind,meaning,limit,points,source,locator) { chart(id,{title,kind,meaning,limit,points,source,locator}); }
const dieppe=audit.series.find(s=>s.id==='dieppe-lf3-fighter-readiness');
snapshot('dieppe','Luftflotte 3 · fighters available','Available fighters','Availability fell during the raid and rebounded by the next morning. A returning fighter changes this figure without adding a new airframe to the unit stock.','The first count is approximate. The change cannot be attributed entirely to losses or to repair; the command also released aircraft from forwarding centres.',
  [{label:'19 Aug · morning',value:dieppe.rows[0].values.fighterOpening,approximate:true},{label:'19 Aug · evening',value:dieppe.rows[0].values.fighterEvening},{label:'20 Aug · morning',value:dieppe.rows[1].values.nextMorning}],audit.sources[dieppe.sourceId],dieppe.locator);
const reserve=study.studies.find(x=>x.id==='britain').rows;
const rv=id=>reserve.find(r=>r.id===id).value;
snapshot('britain','Fighter Command · reserve available for issue','Hurricanes and Spitfires in maintenance units ready to issue','The ready reserve more than halved. Squadrons could draw on fewer immediately available replacements while their own mechanics kept damaged aircraft in service.','These are reserve stocks on two dates. They exclude fighters already with the squadrons and do not give daily movements.',
  [{label:'10 Aug 1940',value:rv('aug-h')+rv('aug-s')},{label:'7 Sep 1940',value:rv('sep-h')+rv('sep-s')}],study.sources.usafUK,'Battle of Britain chapter, discussion of figure 3-3; Hurricane and Spitfire stocks on each date added.');
const germany=study.studies.find(x=>x.id==='germany').rows;
const gv=id=>germany.find(r=>r.id===id).value;
snapshot('reichdefense','Luftflotte Reich · ready single-engine fighters','Operationally ready fighters','Fewer fighters were ready at the second count. Although a larger share of holdings was serviceable, the command had a much smaller pool of aircraft.','The reporting command may gain or lose formations. The net change cannot be read as aircraft shot down.',
  [{label:'1 Jun 1944',value:gv('june-ready')},{label:'1 Jul 1944',value:gv('july-ready')}],study.sources.murray,'Chapter VII, table LIX: single-engine fighters, Ist / Einsatzbereit.');
for(const c of campaigns){
  for(const s of c.sides) s.covered=Object.keys(labels).filter(t=>s.records.some(r=>r.tags.includes(t)));
  c.status=c.charts.length?'chart':c.sides.some(s=>s.records.length)?'partial':'gap';
}
const exportData={labels,campaigns};
write('research/exports/campaign-balance-audit.json',JSON.stringify(exportData,null,2)+'\n');
write('dist/learning-balance-charts.js','/* Generated by scripts/build-learning-balances.cjs. */\nwindow.AtlasBalanceCharts = '+JSON.stringify(charts,null,2)+';\n');
console.log('Campaign balance audit: '+campaigns.length+' campaigns, '+campaigns.reduce((sum,c)=>sum+c.sides.length,0)+' opposing-force reviews, '+Object.keys(charts).length+' campaigns with comparable bounded charts.');
