"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {loadCatalogue} = require("./build-playback-coverage.cjs");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g,"\n");
const {campaigns, operations, fields} = JSON.parse(read("dist/airfield-comparison-data.json"));
const archives = JSON.parse(read("research/transcriptions/aerial-archive-search.json"));
const context = {window:{}};
vm.runInNewContext(read("dist/aerial-comparison-data.js"), context);
const plates = context.window.AtlasAerialPhotos.plates;
const catalogue = loadCatalogue();
const baseArg = process.argv.indexOf("--public-base");
const offlineBase = baseArg>=0 ? new URL(process.argv[baseArg+1]) : null;
const language = process.argv.includes("--dutch") ? "nl" : "en";
const dutch = language === "nl";
const t = (en, nl) => dutch ? nl : en;
const escape = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const href = (file, query, hash) => {
  const relative = "./" + file + (query ? "?" + new URLSearchParams(query) : "") + (hash ? "#" + hash : "");
  return offlineBase ? new URL(relative,offlineBase).href : relative;
};
const link = (url, label) => '<a href="'+escape(url)+'">'+escape(label)+'</a>';
const small = text => "<small>"+escape(text)+"</small>";
const photoCount = n => n ? String(n) : t("No aligned photograph", "Geen uitgelijnde foto");
const fieldCount = n => n ? String(n) : t("No linked field", "Geen gekoppeld veld");
const separatePeriods = observations => observations.length>1 && observations.map(r=>r.to).sort()[0]<observations.map(r=>r.from).sort().at(-1);
const windows = observations => new Set(observations.map(r => r.from+"/"+r.to)).size;
const framesLabel = t("records / with map position","momenten / met kaartpositie");
const counts = items => {
  const frames = items.flatMap(s=>s.frames);
  return [frames.length, frames.filter(frame=>frame.points.length).length];
};
function archiveNote(record) {
  if (!record) return "";
  const parts=[record.finding,record.nextStep].filter(value=>typeof value==="string" && value);
  const examples=(record.catalogue?.examples || []).filter(frame=>/^https?:/.test(frame.url || ""));
  const archiveLinks=(record.sources || []).map(id=>archives.sources[id]).filter(source=>source?.url);
  if (!parts.length && !examples.length && !archiveLinks.length) return "";
  const frames=examples.slice(0,3).map(frame=>"<li>"+link(frame.url,frame.id+" · "+frame.date)+" "+escape(frame.place)+"</li>").join("");
  return "<details><summary>"+t("Archive research","Archiefnotities (Engels)")+"</summary>"+
    parts.map(note=>"<p>"+escape(note)+"</p>").join("")+(frames?"<ul>"+frames+"</ul>":"")+
    archiveLinks.slice(0,3).map(source=>link(source.url,source.title)).join(" ")+"</details>";
}
function photoGap(count, research) {
  if (count) return "";
  const hit=research?.catalogue;
  if (hit?.inPeriod) return hit.inPeriod+t(" in-period catalogue frames intersect a recorded place. Check the image and register it."," catalogusopnamen uit de periode overlappen een bekende locatie. Controleer het beeld en lijn het uit.");
  if (hit?.otherWartime) return t("Located wartime frames fall outside the selected period.","De gevonden oorlogsopnamen vallen buiten de geselecteerde periode.");
  return noPhoto;
}
function row(id, name, subtitle, cells, priority) {
  return '<tr id="'+escape(id)+'" data-priority="'+priority+'"><th scope="row">'+escape(name)+small(subtitle)+'</th>'+
    cells.map(([title,html])=>'<td data-title="'+escape(title)+'">'+html+'</td>').join("")+'</tr>';
}
const playbackLink = (campaign,series) => link(href("grand-air-war-v80.html",{campaign,playback:series},"campaign-playback"),t("Play","Afspelen"));
const photoLink = query => link(href("aerial-comparison.html",query),t("Photographs","Luchtfoto’s"));
const fieldLink = query => link(href("airfields.html",query),t("Compare dates","Vergelijk datums"));
const labels = {
  playback:t("Playback","Tijdlijn"),photos:t("Aligned photographs","Uitgelijnde foto’s"),fields:t("Airfields & dates","Vliegvelden & datums"),
  next:t("What is missing","Wat ontbreekt"),links:t("Open","Openen"),position:t("Position","Kaartpositie"),observations:t("Evidence dates","Dateringen")
};
const join = texts => texts.filter(Boolean).join(" ");
const noPhoto = t("Find and register a dated, reusable image.","Zoek een gedateerde, herbruikbare opname en lijn deze uit.");
const noFields = t("Find dated airfield records.","Zoek gedateerde vliegveldwaarnemingen.");
const list = Object.entries(catalogue);
const groups = [];
const campaignRows = [], sequenceRows = [], fieldRows = [];
for (const [cid, series] of list) {
  const campaign = campaigns[cid];
  const photo = plates.filter(p=>p.campaigns.includes(cid)).length;
  const stationIds = campaign.fields;
  const [total, located] = counts(series);
  const withSecond = stationIds.filter(id=>windows(fields[id].observations.filter(o=>o.campaign===cid))>1).length;
  const missingDates = stationIds.length - withSecond;
  const query = {campaign:cid};
  const notes = join([photoGap(photo,archives.campaigns[cid]), !stationIds.length && noFields, missingDates && (t("A second reporting period is missing for ","Bij ")+missingDates+t(" locations."," locaties ontbreekt een tweede waarnemingsperiode.")), total>located && (String(total-located)+t(" records lack a map position."," momenten missen een kaartpositie."))]);
  campaignRows.push(row("campaign-"+cid, campaign.name, campaign.start+" – "+campaign.end, [
    [labels.playback, total+" / "+located+small(framesLabel)],
    [labels.photos,escape(photoCount(photo))],
    [labels.fields,escape(fieldCount(stationIds.length))+(stationIds.length?small(withSecond+t(" with two or more periods"," met twee of meer waarnemingsperioden")):"")],
    [labels.next,escape(notes || t("Coverage is limited to the documented dates and image footprints.","Dekking geldt voor de vastgelegde datums en de afgebeelde locaties."))+archiveNote(archives.campaigns[cid])],
    [labels.links,[playbackLink(cid,"campaign"),photoLink(query),fieldLink(query)].join(" ")]
  ],Boolean(!photo || !stationIds.length || missingDates || total>located)));
  for (const seq of series.filter(s=>s.kind!=="campaign")) {
    const isOp=seq.kind==="operation";
    const q=isOp?{campaign:cid,operation:seq.id}:query;
    const [n,m]=counts([seq]);
    const nPhoto=isOp?plates.filter(p=>p.operations.includes(seq.id)).length:0;
    const nFields=isOp?(operations[seq.id]?.fields.length || 0):0;
    const note=join([n===1 && t("Only one documented moment.","Eén gedocumenteerd moment."),m<n && ((n-m)+t(" records lack a mapped position."," momenten missen een kaartpositie.")),isOp&&photoGap(nPhoto,archives.operations?.[seq.id]),isOp&&!nFields&&noFields]);
    sequenceRows.push(row((isOp?"operation-":"series-"+cid+"-")+seq.id,seq.name,campaign.name,[
      [labels.playback,n+" / "+m+small(framesLabel)],
      [labels.photos,escape(isOp?photoCount(nPhoto):t("See campaign scope","Zie campagneniveau"))],
      [labels.fields,escape(isOp?fieldCount(nFields):t("See campaign scope","Zie campagneniveau"))],
      [labels.next,escape(note || t("Only sourced moments are included.","Alleen de gedocumenteerde momenten zijn opgenomen."))+archiveNote(isOp?archives.operations?.[seq.id]:archives.sequences?.[cid+"/"+seq.id])],
      [labels.links,[playbackLink(cid,seq.id),isOp&&photoLink(q),isOp&&fieldLink(q)].filter(Boolean).join(" ")]
    ],Boolean(n===1 || m<n || (isOp&&(!nPhoto||!nFields)))));
  }
}
for (const f of Object.values(fields).sort((a,b)=>a.name.localeCompare(b.name,"en"))) {
  const distinct = windows(f.observations);
  const exact = f.observations.filter(r=>r.precision==="day").length;
  const intervals = f.observations.filter(r=>r.precision==="interval").length;
  const mapped = Number.isFinite(f.lat) && Number.isFinite(f.lon);
  const photo = plates.filter(p=>p.fields.includes(f.id)).length;
  const dates=f.observations.flatMap(r=>[r.from,r.to]).sort();
  const note=join([distinct>1&&!separatePeriods(f.observations)&&t("All documented reporting periods overlap.","De gedocumenteerde waarnemingsperioden overlappen elkaar."),!mapped&&t("Verify the geographic location.","Verifieer de locatie."),distinct<2&&t("A second reporting period is missing.","Een tweede waarnemingsperiode ontbreekt."),photoGap(photo,archives.fields?.[f.id])]);
  fieldRows.push(row("field-"+f.id,f.name,f.campaigns.map(c=>campaigns[c]?.name||c).join(" · "),[
    [labels.observations,distinct+t(" periods"," perioden")+small(dates.length?dates[0]+" – "+dates.at(-1):t("No dated record","Geen gedateerde waarneming"))+small(exact+t(" exact-day records"," waarnemingen op dagprecisie")+(intervals?" · "+intervals+t(" documented intervals"," gedocumenteerde intervallen"):""))],
    [labels.position,escape(mapped?t("Mapped","Op kaart"):t("Unverified","Onbevestigd"))],
    [labels.photos,escape(photoCount(photo))],
    [labels.next,escape(note||t("Status outside the recorded dates is unknown.","Status buiten de gedocumenteerde datums is onbekend."))+archiveNote(archives.fields?.[f.id])],
    [labels.links,[fieldLink({campaign:"all",field:f.id}),photoLink({field:f.id})].join(" ")]
  ],Boolean(!mapped||distinct<2||!photo)));
}
const groupNames = [t("Campaigns","Campagnes"),t("Operations and dossier sequences","Operaties en dossiertijdlijnen"),t("Airfields and reported locations","Vliegvelden en gerapporteerde locaties")];
function section(kind,title,columns,rows) {
  return '<section data-kind="'+kind+'"><h2>'+escape(title)+'</h2><table><thead><tr>'+[title,...columns].map(c=>'<th scope="col">'+escape(c)+'</th>').join("")+'</tr></thead><tbody>'+rows.join("\n")+'</tbody></table></section>';
}
groups.push(section("campaigns",groupNames[0],[labels.playback,labels.photos,labels.fields,labels.next,labels.links],campaignRows));
groups.push(section("operations",groupNames[1],[labels.playback,labels.photos,labels.fields,labels.next,labels.links],sequenceRows));
groups.push(section("fields",groupNames[2],[labels.observations,labels.position,labels.photos,labels.next,labels.links],fieldRows));
const fieldList=Object.values(fields),seqList=list.flatMap(([,s])=>s);
const metrics=[
  [t("Campaigns with playback","Campagnes met afspeelbare tijdlijn"),list.length],
  [t("Distinct sequences","Afzonderlijke tijdlijnen"),seqList.length],
  [t("Registered photographs","Uitgelijnde luchtfoto’s"),plates.length],
  [t("Locations with ≥2 reporting periods","Locaties met ≥2 waarnemingsperioden"),fieldList.filter(f=>windows(f.observations)>1).length+" / "+fieldList.length]
];
const imagedCampaigns = new Set(plates.flatMap(p=>p.campaigns));
const imagedFields = new Set(plates.flatMap(p=>p.fields));
const unmappedFields = fieldList.filter(f=>!Number.isFinite(f.lat) || !Number.isFinite(f.lon)).length;
const singlePeriod = fieldList.filter(f=>windows(f.observations)<2).length;
const singleOps = Object.values(catalogue).flat().filter(s=>s.kind==="operation" && s.frames.length===1).length;
const researchCandidates = fieldList.filter(f=>!imagedFields.has(f.id) && archives.fields?.[f.id]?.catalogue?.inPeriod>0)
  .sort((a,b)=>archives.fields[b.id].catalogue.inPeriod-archives.fields[a.id].catalogue.inPeriod || a.name.localeCompare(b.name,"en"));
const reportedTargets = fieldList.filter(f=>f.identity==="reported target").length;
const nonOverlapping = fieldList.filter(f=>separatePeriods(f.observations)).length;
const withheld = read("research/exports/airfield-unresolved-stations.csv").trimEnd().split("\n").length-1;
const outstanding = [
  t("A registered plate is available for "+imagedCampaigns.size+" of "+list.length+" campaigns. "+(list.length-imagedCampaigns.size)+" still lack one.",
    "Voor "+imagedCampaigns.size+" van de "+list.length+" campagnes kun je al een kaart en luchtfoto vergelijken. Bij "+(list.length-imagedCampaigns.size)+" ontbreekt zo’n opname."),
  t(singlePeriod+" of "+fieldList.length+" locations have fewer than two distinct reporting periods. "+unmappedFields+" have no verified position.",
    "Bij "+singlePeriod+" van de "+fieldList.length+" locaties ontbreekt een tweede waarnemingsperiode. Voor "+unmappedFields+" locaties ontbreekt een bevestigde kaartpositie."),
  t(nonOverlapping+" locations have records from two completely separate periods. The inventory includes "+reportedTargets+" source target labels awaiting positive airfield identification. An additional "+withheld+" unresolved unit-roster entries are listed separately with the original wording.",
    "Voor "+nonOverlapping+" locaties zijn er bronnen uit twee volledig gescheiden perioden. Het register bevat "+reportedTargets+" doelvermeldingen waarvan de identificatie als vliegveld nog openstaat. Nog eens "+withheld+" vermeldingen uit eenheidslijsten staan met hun oorspronkelijke omschrijving in een afzonderlijk bestand."),
  t(singleOps+" named operations have one documented snapshot. These open on that moment until additional dated records are found.",
    singleOps+" benoemde operaties hebben één gedocumenteerd kaartbeeld. Ze openen op dat moment totdat er een tweede gedateerde bron is."),
  t("For "+researchCandidates.length+" further locations, an in-period archive frame intersects the field location. Visual identification, reuse and registration still need checking.",
    "Voor "+researchCandidates.length+" extra locaties overlapt een archiefopname uit de periode de plek van het vliegveld. Beeldinhoud, hergebruik en uitlijning vragen nog controle.")
];
const indexedFrames = Object.values(archives.archivesCompared).reduce((sum,n)=>sum+n,0);
const survey = t("The geographic archive search examined "+indexedFrames.toLocaleString("en")+" frame footprints from IGN and Historic England. Other collections were checked by campaign.","Het geografische archiefonderzoek omvat "+indexedFrames.toLocaleString("nl")+" opnamegebieden van IGN en Historic England. Per campagne zijn ook andere collecties geraadpleegd.");
const candidates = researchCandidates.slice(0,6).map(f=>link("#field-"+f.id,f.name)).join(" · ");
const publishedPlates = plates.map(p => "<li>"+link(href("aerial-comparison.html",{photo:p.id}),p.label)+" · "+escape(p.date)+
  " · "+escape(p.campaigns.map(cid=>campaigns[cid]?.name || cid).join(", "))+" · "+link(p.catalogue,t("Archive","Archief"))+"</li>").join("");
const title=t("Historical map coverage","Dekkingsrapport historische luchtkaarten");
const languageLink = link(href(dutch?"map-coverage.html":"dekkingsrapport.html"),dutch?"English":"Nederlands");
const studyNav=languageLink+" "+link(href("grand-air-war-v80.html"),"European Air War Atlas")+" "+link(href("aerial-comparison.html"),t("Aerial photographs","Luchtfoto’s"))+" "+link(href("airfields.html"),t("Airfields","Vliegvelden"));
const links=[
  ["research/exports/playback-coverage.csv",t("Playback records (CSV)","Tijdlijndekking (CSV)")],
  ["research/exports/airfield-coverage.csv",t("Airfield gaps (CSV)","Hiaten per vliegveld (CSV)")],
  ["research/exports/airfield-observations.csv",t("Dated airfield evidence (CSV)","Gedateerde vliegveldbronnen (CSV)")],
  ["research/exports/airfield-unresolved-stations.csv",t("Unresolved station references (CSV)","Onopgeloste verwijzingen naar standplaatsen (CSV)")],
  ["research/exports/operations-1944-aerial-search.csv",t("1944 mission aerial archive matches (CSV)","Fotoarchiefonderzoek per missie in 1944 (CSV)")],
  ["research/exports/aerial-frame-candidates.csv",t("Archive frame candidates (CSV)","Gevonden archiefopnamen (CSV)")],
  ["research/transcriptions/aerial-archive-search.json",t("Aerial archive research (JSON)","Luchtfoto-archiefonderzoek (JSON)")]
];
const summary=t("Coverage for the 1936–45 Atlas release. A photograph covers its surveyed footprint. Reporting dates may describe a visit, damage, capture or a unit posting. Two dates can support a comparison even when the airfield’s condition between them is unknown.","Stand van de Atlas bij deze release. Een luchtfoto bestrijkt het afgebeelde terrein. Een vliegveldwaarneming kan gaan over een bezoek, schade, verovering of stationering. Twee gedocumenteerde datums geven een vergelijking, ook wanneer de toestand daartussen onbekend is.");
const guidance=t("Start with campaigns missing both an image and airfield dates. Then fill the second date for locations with one reporting period. A dossier can describe the same event as its campaign chronology; record totals count entries in each sequence.","Begin bij campagnes die zowel een uitgelijnde luchtfoto als gedateerde vliegvelden missen. Zoek daarna een tweede datum voor locaties met één waarnemingsperiode. Een gebeurtenis kan in een campagne én een operatiedossier staan. De aantallen tellen vermeldingen in de afzonderlijke tijdlijnen.");
const archive = JSON.parse(read("research/exports/playback-archive-coverage.json"));
const unlocated = archive.records - archive.mapped_records;
const photoRegister = require("./parse-csv.cjs")(read("research/exports/operations-1944-aerial-search.csv"),"operations-1944-aerial-search.csv");
const laterEarlier = photoRegister.filter(r=>r.catalogue_or_scan && Number(r.in_window_frames)===0).length;
const inWindow = photoRegister.filter(r=>Number(r.in_window_frames)>0).length;
vm.runInNewContext(read("dist/archive-airfield-data.js"),context);
const identifiedFields = Object.keys(context.window.AtlasArchiveAirfields).length;
const archiveImages = t(laterEarlier+" reports link directly to an archive photo of a recorded locality on a different date. "+inWindow+" have a frame within the report dates in the two geographic catalogues. "+identifiedFields+" reports link to specific airfields through matching source worksheet rows.",
  "Bij "+laterEarlier+" rapporten kun je rechtstreeks een opname van een genoemde plaats op een andere datum openen. Voor "+inWindow+" rapporten vonden de twee geografische catalogi een opname binnen de rapportagedatums. Bij "+identifiedFields+" rapporten kun je via een overeenkomstige bronregel doorklikken naar de vliegvelden.");
const archiveNote1944 = t(
  "The separate 1944 mission ledger plays through "+archive.records.toLocaleString("en")+" reports on "+archive.distinct_start_dates+" dates. "+archive.mapped_records+" records have a verified locality. Another "+unlocated.toLocaleString("en")+" currently play as text only.",
  "Het aparte missieregister van 1944 bevat "+archive.records.toLocaleString("nl")+" rapporten op "+archive.distinct_start_dates+" datums. Voor "+archive.mapped_records+" rapporten is een plaats bevestigd. De overige "+unlocated.toLocaleString("nl")+" kun je als tekst afspelen."
);
const scopeOptions = ["campaigns","operations","fields"].map((kind,i) =>
  '<option value="'+kind+'">'+groupNames[i]+'</option>').join("");
const html = `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} · European Air War Atlas</title>
  <style>${read("dist/map-coverage.css")}</style>
</head>
<body>
  <header><nav>${studyNav}</nav></header>
  <main>
    <h1>${title}</h1>
    <p class="intro">${summary}</p>
    <details><summary>${t("Available photographs and capture dates","Beschikbare luchtfoto’s en opnamedatums")}</summary><ul>${publishedPlates}</ul></details>
    <dl class="stats">${metrics.map(([label,value])=>'<div><dt>'+escape(label)+'</dt><dd>'+value+'</dd></div>').join("")}</dl>
    <h2>${t("Outstanding evidence","Wat ontbreekt er nog?")}</h2>
    <ul class="intro">${outstanding.map(note=>"<li>"+escape(note)+"</li>").join("")}</ul>
    ${candidates?'<p class="intro">'+t("Fields with archive leads","Vliegvelden met archiefsporen")+' · '+candidates+'</p>':""}
    <p class="intro">${guidance} ${survey}</p>
    <p class="intro">${archiveNote1944} ${archiveImages} ${link(href("operations-1944.html",null,"archive-playback"),t("Open the 1944 ledger","Open het missieregister"))} · ${link(href("operations-1944.html",{evidence:"aerial"},"archive-playback"),t("Missions with archive photographs","Missies met archieffoto’s"))} · ${link(href("operations-1944.html",{evidence:"airfield"},"archive-playback"),t("Missions with identified fields","Missies met geïdentificeerde vliegvelden"))}</p>
    <nav class="links">${links.map(([url,label])=>link(href(url),label)).join(" ")}</nav>
    <div class="controls">
      <label>${t("Show","Toon")}<select id="scope"><option value="">${t("Everything","Alles")}</option>${scopeOptions}</select></label>
      <label>${t("Find","Zoeken")}<input id="search" type="search" placeholder="${t("Campaign, airfield or operation","Campagne, vliegveld of operatie")}"></label>
      <label><span><input id="gaps-only" type="checkbox"> ${t("Only records with gaps","Alleen met hiaten")}</span></label>
      <button id="reset" type="button">${t("Reset","Wis filters")}</button>
    </div>
    <p id="result-count" class="count" aria-live="polite" data-label="${t("rows","rijen")}"></p>
    ${groups.join("\n")}
  </main>
  <script>${read("dist/historical-map-links.js")}
${read("dist/map-coverage.js")}</script>
</body>
</html>
`;
const destination=dutch?process.argv[process.argv.indexOf("--dutch")+1]:path.join(root,"map-coverage.html");
if (!destination) throw Error("The Dutch report needs an output filename.");
fs.writeFileSync(destination,html);
console.log("Map coverage report",Object.fromEntries(metrics));
