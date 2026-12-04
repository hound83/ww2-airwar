/* Compile the same station identities for the two-date map and its evidence exports. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const read = p => fs.readFileSync(path.join(root,p),"utf8");
const transcription = name => JSON.parse(read("research/transcriptions/" + name + ".json"));
function browserData(file, key) {
  const box = {window:{}};
  vm.runInNewContext(read("dist/" + file + ".js"), box);
  return box.window[key] || Object.values(box.window)[0];
}
function dates(value) {
  const clean=value.replace(/\s*\([^)]*\)\s*$/,"");
  const [start,end] = clean.split(/\/| to /);
  const first=v=>v.length===7?v+"-01":v;
  const last=v=>v.length===7?new Date(Date.UTC(+v.slice(0,4),+v.slice(5,7),0)).toISOString().slice(0,10):v;
  if (!end && start.length===10) return [start,start,"day"];
  const stop=end?.length===2?start.slice(0,8)+end:end || start;
  return [first(start),last(stop),"window"];
}
const campaigns = {};
const operations = {};
const fields = {};
const aliases = {"ford-yapton":"ford-sussex","ghent":"sint-denijs-westrem","sinttruiden":"st-trond",
  "ponteolivo":"med-ponte-olivo","licata":"med-licata"};
const canonical = key => aliases[key] || key;
const unique = array => [...new Set(array)];
const norm = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
function addField(input) {
  const id = canonical(input.id);
  if (!fields[id]) fields[id] = {id, name:input.name, lat:input.lat ?? null, lon:input.lon ?? null,
    geoSource:input.geoSource || "",geoLocator:input.geoLocator || "", identity:input.identity || "airfield",
    aliases:[], campaigns:[], operations:[], observations:[]};
  const field = fields[id];
  if ((field.lat == null || input.preferredPosition) && input.lat != null) {
    Object.assign(field,{lat:input.lat,lon:input.lon,geoSource:input.geoSource,geoLocator:input.geoLocator});
  }
  if (input.name !== field.name && !field.aliases.includes(input.name)) field.aliases.push(input.name);
  return field;
}
function addObservation({field, campaign, from, to = from, precision = "day", kind, text, source, locator}) {
  const f = fields[canonical(field)];
  if (!f || !campaigns[campaign]) throw Error("Unknown field or campaign: "+field+" / "+campaign);
  if (![from,to].every(v => /^\d{4}-\d\d-\d\d$/.test(v) && new Date(v+"T00:00:00Z").toISOString().startsWith(v)) ||
    from>to || !["day","window","interval","approximate"].includes(precision) || (from !== to && precision==="day")) throw Error("Invalid date at "+field+" / "+from+" / "+to);
  if (!source || !locator || !kind || !text) throw Error("Missing observation evidence: "+field);
  const rec = {campaign,from,to,precision,kind,text,source,locator};
  if (!f.observations.some(r=>JSON.stringify(r)===JSON.stringify(rec))) f.observations.push(rec);
  if (!f.campaigns.includes(campaign)) f.campaigns.push(campaign);
}
const original = browserData("grand-air-war-v77-campaigns","GrandAirWarV77Campaigns").campaigns;
for (const c of [...original,...transcription("v12-campaigns")]) campaigns[c.id] = {name:c.name,start:c.start,end:c.end,fields:[]};
campaigns["western-missions"] = {name:"1944 western mission ledger",start:"1944-05",end:"1944-07",type:"ledger",fields:[]};

const roster = browserData("force-rosters-data","AtlasForceRosters");
for (const [id,s] of Object.entries(roster.stations).sort(([a],[b])=>Number(Boolean(aliases[a]))-Number(Boolean(aliases[b])))) {
  addField({id,name:s.name,lat:s.lat,lon:s.lon,geoSource:s.source,geoLocator:s.locator});
}
for (const [campaign,c] of Object.entries(roster.campaigns)) {
  for (const p of c.populations) {
    const [from,to,precision] = dates(p.date);
    for (const m of p.members) for (const station of m.stations) {
      addObservation({field:station,campaign,from,to,precision,kind:"Station",text:m.unit+" · "+m.place,
        source:m.source || p.source,locator:m.locator || p.locator});
    }
  }
}

const normandy = browserData("grand-air-war-v76-data");
for (const f of normandy.airfields) {
  const id=f.code.toLowerCase(), site=normandy.sources[f.siteSourceKey].url, official=normandy.sources.johnson.url;
  const locator=f.code+", "+f.name;
  addField({id,name:f.name+" ("+f.code+")",lat:f.lat,lon:f.lon,geoSource:["A-6","A-10"].includes(f.code)?"./grand-air-war-v76.html":site,geoLocator:locator+" · "+f.locationConfidence});
  const obs=(date,kind,text,source=site,loc=locator)=>date && addObservation({field:id,campaign:"normandy",from:date,kind,text,source,locator:loc});
  obs(f.constructionStart,"Construction","Construction by "+f.engineer+" began.");
  obs(f.originalJohnsonFirstUse,"Operational use","First-use date in the USAAF airfield register.",official,
    locator+" · Johnson "+f.units.map(u=>u.sourceRowId).join(", "));
  if (f.declaredOperational) obs(f.declaredOperational,id==="a-7"||id==="a-10"?"Construction":"Operational use",f.story);
  if (f.groupArrival) obs(f.groupArrival,"Station","Reported arrival of the first listed group: "+f.units[0].name+".");
  for (const u of f.units) {
    const [start] = dates(u.first), [,end] = dates(u.last);
    addObservation({field:id,campaign:"normandy",from:start,to:end,precision:"window",kind:"Station",
      text:u.name+" appears in the station register for "+u.first+" to "+u.last+". Arrival and departure are resolved to months.",
      source:official,locator:u.sourceRowId+" · "+locator});
  }
}
const forward = transcription("normandy-v86-operations");
for (const f of forward.airfields) {
  const id=f.id.toLowerCase();
  if (!fields[id]) {
    const source=forward.sources[f.source].url;
    addField({id,name:f.name+" ("+f.id+")",lat:f.lat,lon:f.lng,geoSource:"./research/transcriptions/normandy-v86-operations.json",geoLocator:"airfields · "+f.id});
    addObservation({field:id,campaign:"normandy",from:f.firstUse,kind:"Construction",text:f.dateMeaning,source,locator:f.page});
  }
  if (f.completed) addObservation({field:id,campaign:"normandy",from:f.completed,kind:"Construction",text:"Completion of the full mesh runway.",source:normandy.sources.alg3.url,locator:"A-3 · runway completion"});
}
const sicily=transcription("sicily-air-campaign-1943");
for (const r of [...sicily.stations,{site:"termini",date:"1943-07-27",status:"31st Fighter Group moved from Ponte Olivo to Termini Imerese.",caseId:"termini"}]) {
  const site=sicily.sites.find(s=>s.id===r.site), c=sicily.cases.find(x=>x.id===r.caseId);
  addField({id:site.id,name:site.name,lat:site.lat,lon:site.lng,geoSource:"./sicily.html?case="+c.id,geoLocator:site.precision+" · "+site.name});
  // Different returns sometimes disagree on the date. Attach the cited return for this row.
  const markers={"pantelleria-basing":{"1943-06-18":"wing33","1943-06-19":"maurer"},biscari:{"1943-07-14":"biscari"},
    licata:{"1943-07-16":"nataf","1943-07-18":"maurer"},ponteolivo:{"1943-07-15":"nataf","1943-07-16":"nataf"}};
  const matches=c.evidence.filter(e=>e.source===markers[c.id]?.[r.date]);
  const e=matches.find(x=>r.status.includes("build-up") && x.locator.startsWith("Appendix I,")) || matches[0] || c.evidence[0];
  const kind=/captur|occup/i.test(r.status)?"Captured":/engineering work/i.test(r.status)?"Construction":
    /unserviceable|serviceable|operational in engineering/i.test(r.status)?"Field condition":/arrival|arrived|station|relocat|move|group listed/i.test(r.status)?"Station":"Operational use";
  addObservation({field:site.id,campaign:"sicily",from:r.date,precision:r.site==="gozo"||r.status.startsWith("Approximate")?"approximate":"day",kind,text:r.status.replace(/\.$/,"")+". "+e.note,source:sicily.sources[e.source][1],locator:e.locator});
}
const boden=transcription("bodenplatte-operation-scope-1944-1945"), baseMap=transcription("bodenplatte-map");
for (const site of boden.sites) {
  const p=baseMap.sites[site.id], basis=site.sources[0];
  addField({id:site.id,name:site.name,lat:p.lat,lon:p.lng,geoSource:baseMap.sources[p.source].url,geoLocator:p.locator});
  addObservation({field:site.id,campaign:"bodenplatte",from:boden.raidDate,kind:site.status==="attacked"?"Attack":"Raid report",
    text:site.status.charAt(0).toUpperCase()+site.status.slice(1)+". "+site.scope,source:boden.sources[basis.source].url,locator:basis.locator});
}
for (const t of boden.timeline.filter(t=>Object.hasOwn(baseMap.sites,t.place))) {
  addObservation({field:t.place,campaign:"bodenplatte",from:t.date,kind:"Dated report",text:t.text,source:boden.sources[t.source].url,locator:t.locator});
}

// Preserve the worksheet's reporting label if a particular airfield cannot be identified.
// These are targets of reported attacks, never a runway-damage assessment.
const supplements=["airfield-western-research","airfield-additional","airfield-expansion-research"].map(transcription);
for (const data of supplements) for (const f of data.fields) addField(f);
const matchedTargets=transcription("airfield-target-crosswalk");
const explicitTargets=new Map(matchedTargets.map(t=>[t.country+":"+t.label,t.id]));
for (const target of matchedTargets) addField(target);
const worksheet=read("research/transcriptions/davis-western-targets-may-july-1944.csv").trimEnd().split(/\r?\n/);
function csvCells(line) {
  const matches=line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g) || [];
  return matches.filter((m,i)=>i<matches.length-1 || m!=="").map(m=>m.replace(/,$/,"").replace(/^"(.*)"$/,"$1").replaceAll('""','"'));
}
const header=csvCells(worksheet.shift());
const knownTargets={"Be:Brussels/Melsbrock":"melsbroek","Be:Le Culot":"leculot","Be:St. Trond":"st-trond",
  "Fr:Caen/Carpiquet":"carpiquet","NL:Eindhoven":"eindhoven","NL:Volkel":"volkel","NL:Gilze-Rijen":"gilze"};
for (const line of worksheet) {
  const values=csvCells(line);
  if (values.length!==header.length) throw Error("Davis CSV column mismatch");
  const row=Object.fromEntries(header.map((h,i)=>[h,values[i]]));
  if (row.target_code!=="A/F") continue;
  const label=row.target_location.trim(), id=knownTargets[row.country_code+":"+label] || explicitTargets.get(row.country_code+":"+label) || "davis-"+norm(row.country_code+"-"+label);
  if (!fields[id]) addField({id,name:label+" (Davis A/F, "+row.country_code+")",identity:"reported target"});
  const source="https://www.airuniversity.af.edu/Portals/10/AUPress/Books/Davis_Disk/Worksheets/"+row.worksheet+".xls";
  addObservation({field:id,campaign:"western-missions",from:row.date,kind:"Attack report",text:"Eighth Air Force Mission "+row.mission+" lists "+row.aircraft_attacking+" aircraft attacking the A/F target “"+label+"” ("+row.country_code+").",source,locator:"Worksheet "+row.worksheet+", original row "+row.worksheet_row+" · A/F"});
}

for (const data of supplements) {
  for (const r of data.observations) addObservation(r);
}
const heldRows=[];
const rosterCrosswalk=["airfield-roster-west","airfield-roster-east"].map(transcription);
const links=new Map(),held=new Map();
for (const cross of rosterCrosswalk) {
  for (const l of cross.locations) {
    addField({id:l.field,name:l.name,lat:l.lat,lon:l.lon,geoSource:l.geoSource,geoLocator:l.geoLocator,preferredPosition:l.preferredPosition});
    const key=l.campaign+"|"+l.place;
    if (!links.has(key))links.set(key,[]);
    links.get(key).push(l);
  }
  for(const entry of cross.held) held.set(entry.campaign+"|"+entry.place,entry.reason);
}
for (const [campaign,c] of Object.entries(roster.campaigns)) {
  for (const pop of c.populations) for(const m of pop.members) {
    if (!m.place || m.stations.length)continue;
    const k=campaign+"|"+m.place, matches=links.get(k);
    if (!matches && !held.has(k))throw Error("Unreviewed named roster location: "+k);
    if (!matches){
      heldRows.push([campaign,pop.id,pop.date,m.unit,m.place,held.get(k),m.source||pop.source,m.locator||pop.locator]);continue;
    }
    for (const l of matches) {
      const [from,to,precision]=dates(l.date || pop.date);
      addObservation({field:l.field,campaign,from,to,precision,kind:"Station report",
        text:m.unit+" · "+m.place+(l.note?" · "+l.note:""),source:m.source || pop.source,locator:m.locator || pop.locator});
    }
  }
}
for(const [id,c] of Object.entries(campaigns)) c.heldLocations=unique(heldRows.filter(r=>r[0]===id).map(r=>r[4])).length;

const britain=transcription("britain-v87-operations");
const britainSites={"britain-15-aug":["driffield"],"britain-7-sep":["croydon","northolt"],"britain-18-aug":unique(Object.values(fields).filter(f=>f.observations.some(r=>r.campaign==="britain" && r.from==="1940-08-18" && r.kind==="Attack")).map(f=>f.id)), "britain-15-sep":["duxford"]};
for (const [campaign,data] of [["normandy",forward],["britain",britain]]) {
  for (const op of data.operations) {
    const fieldIds=campaign==="normandy"?op.fields.map(id=>id.toLowerCase()):(britainSites[op.id] || []);
    operations[op.id]={name:op.name,campaign,start:op.start,end:op.end,fields:fieldIds};
    for (const id of fieldIds) fields[id].operations.push(op.id);
  }
}
for (const f of Object.values(fields)) {
  f.observations.sort((a,b)=>a.from.localeCompare(b.from)||a.to.localeCompare(b.to)||a.text.localeCompare(b.text));
  f.campaigns.sort();
  for (const id of f.campaigns) campaigns[id].fields.push(f.id);
}
for (const c of Object.values(campaigns)) c.fields.sort();
function asCSV(headings,rows) {
  const cell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
  return [headings,...rows].map(r=>r.map(cell).join(",")).join("\n")+"\n";
}
const list=Object.values(fields).sort((a,b)=>a.id.localeCompare(b.id));
const write=(p,data)=>fs.writeFileSync(path.join(root,p),data);
write("dist/airfield-comparison-data.json",JSON.stringify({campaigns,operations,aliases,fields:Object.fromEntries(list.map(f=>[f.id,f]))})+"\n");
write("research/exports/airfield-unresolved-stations.csv",asCSV(["campaign","roster","reporting_date","unit","reported_location","reason_unmapped","source","locator"],heldRows));
write("research/exports/airfield-observations.csv",asCSV(["field_id","field","identity","campaign","from","to","date_precision","observation","reported_evidence","source","locator"],
  list.flatMap(f=>f.observations.map(r=>[f.id,f.name,f.identity,r.campaign,r.from,r.to,r.precision,r.kind,r.text,r.source,r.locator]))));
write("research/exports/airfield-coverage.csv",asCSV(["field_id","field","identity","campaigns","operation_context","observation_rows","distinct_reporting_windows","earliest","latest","coordinate_status","location_locator","location_source","gaps"],
  list.map(f=>{
    const windows=unique(f.observations.map(r=>r.from+"/"+r.to)), end=f.observations.map(r=>r.to).sort().at(-1);
    const gaps=[f.lat==null?"Position unverified":"",windows.length<2?"Fewer than two distinct reporting windows":"","Serviceability outside explicit dated evidence unknown"].filter(Boolean);
    return [f.id,f.name,f.identity,f.campaigns.join(" | "),f.operations.join(" | "),f.observations.length,windows.length,f.observations[0]?.from,end,
      f.lat==null?"unlocated":"mapped",f.geoLocator,f.geoSource,gaps.join("; ")];
  })));
console.log("Built airfield catalogue:",list.length,"locations and reporting labels,",list.reduce((n,f)=>n+f.observations.length,0),"observations.");
