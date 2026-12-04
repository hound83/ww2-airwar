/* A report on one date cannot establish the state of a runway on a later date. */
(function () {
  "use strict";
  function onDate(records, date) {
    const direct=records.filter(r=>r.from<=date && r.to>=date && (r.precision==="day" || r.precision==="interval"));
    const windows=records.filter(r=>r.from<=date && r.to>=date && (r.precision==="window" || r.precision==="approximate"));
    const previous=records.filter(r=>r.to<date);
    const last=previous.reduce((latest,r)=>r.to>latest?r.to:latest,"");
    return {direct,windows,prior:previous.filter(r=>r.to===last),last};
  }
  function inPeriod(r, from, to) {return r.to>from && r.from<=to;}
  function datedChange(r,from,to){
    if (!inPeriod(r,from,to))return false;
    // A broad date straddling a cutoff cannot establish which side the event fell on.
    if(r.precision==="window")return r.from>from && r.to<=to;
    return r.from>from || r.to<=to;
  }
  function stateFor(records,from,to) {
    if(records.some(r=>datedChange(r,from,to)))return "new";
    return records.some(r=>r.from<=to)?"same":"missing";
  }
  if(typeof module!=="undefined" && module.exports){module.exports={onDate,inPeriod,datedChange,stateFor};return;}
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const format=new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"});
  const day=d=>format.format(new Date(d+"T00:00:00Z"));
  const span=r=>r.from===r.to?day(r.from):day(r.from)+" – "+day(r.to);
  const option=(id,name)=>new Option(name,id);
  const order=(a,b)=>a.name.localeCompare(b.name,"en");
  const iso=value=>/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
    new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
  let data, fieldId="",campaignId="normandy",operationId="";
  let allFields=[];
  function selectedFields() {
    const ids=operationId?data.operations[operationId].fields:data.campaigns[campaignId]?.fields;
    return ids?ids.map(id=>data.fields[id]).sort(order):allFields;
  }
  function observations(f){
    return f.observations.filter(r=>campaignId==="all" || r.campaign===campaignId);
  }
  function updateFieldSelect(){
    const choices=selectedFields();
    $("field").replaceChildren(option("","All fields in this selection"),...choices.map(f=>option(f.id,f.name)));
    if (!choices.some(f=>f.id===fieldId))fieldId="";
    $("field").value=fieldId;
  }
  function defaultDates() {
    const c=data.campaigns[campaignId];
    if(operationId){const op=data.operations[operationId];return [op.start,op.end];}
    if(!fieldId && (campaignId==="normandy" || campaignId==="all"))return ["1944-06-06","1944-07-25"];
    const fields=fieldId?[data.fields[fieldId]]:selectedFields();
    const records=fields.flatMap(observations);
    const endpoints=records.flatMap(r=>[r.from,r.to]).sort();
    if(endpoints.length)return [endpoints[0],endpoints.at(-1)];
    return [c.start+"-01",new Date(Date.UTC(+c.end.slice(0,4),+c.end.slice(5,7),0)).toISOString().slice(0,10)];
  }
  function row(r,f,withDate,showField){
    const who=showField?'<button class="field-link" type="button" data-field="'+esc(f.id)+'">'+esc(f.name)+'</button> · ':"";
    const precision=r.precision==="approximate"?"Approximate date · ":r.precision==="window"?"Reporting window · ":r.precision==="interval"?"Documented interval · ":"";
    return '<div class="ev">'+(withDate?'<span class="ev-time">'+esc(precision+span(r))+'</span>':"")+who+'<span class="type">'+esc(r.kind)+'</span><div>'+esc(r.text)+'</div><a class="refs" href="'+esc(r.source)+'">'+esc(r.locator)+' ↗</a></div>';
  }
  function compact(rows,max=4){
    if(!rows.length)return "";
    return rows.slice(0,max).join("")+(rows.length>max?'<details><summary>Show '+(rows.length-max)+' more records</summary>'+rows.slice(max).join("")+'</details>':"");
  }
  function panel(fields,date,label){
    const reports=fields.map(f=>({f,result:onDate(observations(f),date)}));
    const exact=reports.filter(o=>o.result.direct.length),broad=reports.filter(o=>o.result.windows.length);
    let summary;
    if(fieldId){
      const o=reports[0];
      if(o.result.direct.length)summary='<strong>Documented on this date</strong>'+compact(o.result.direct.map(r=>row(r,o.f,false,false)),2);
      else summary='<strong>No exact-day or continuous record</strong>';
      if(o.result.windows.length)summary+='<p>An approximate date or reporting window includes this date. The exact day remains unresolved.</p>'+compact(o.result.windows.map(r=>row(r,o.f,true,false)),1);
      if(!o.result.direct.length && o.result.prior.length)summary+='<p>Most recent earlier evidence</p>'+compact(o.result.prior.map(r=>row(r,o.f,true,false)),1);
      if(!o.result.direct.length&&!o.result.windows.length&&!o.result.prior.length)summary+='<p>The selected register has no earlier observation for this field.</p>';
    }else{
      const noCurrent=reports.length-new Set([...exact,...broad].map(o=>o.f.id)).size;
      summary='<strong>'+exact.length+' of '+fields.length+' locations directly documented</strong><p>'+broad.length+' covered by an approximate date or reporting window. '+noCurrent+' with no observation covering this date.</p>';
      if(exact.length)summary+=compact(exact.flatMap(o=>o.result.direct.map(r=>row(r,o.f,false,true))),1);
    }
    return '<article class="date-panel"><span class="date">'+label+'</span><h3>'+day(date)+'</h3>'+summary+'</article>';
  }
  function matchesSelection(params) {
    return params.get("campaign")===campaignId && (params.get("operation") || "")===operationId;
  }
  function updateUrl(){
    const url=new URL(location.href);
    if (!matchesSelection(url.searchParams)) {url.searchParams.delete("playback");url.searchParams.delete("moment");}
    if (campaignId!=="western-missions" || fieldId!==url.searchParams.get("field")) url.searchParams.delete("archiveRecord");
    for(const [key,val] of [["campaign",campaignId],["operation",operationId],["field",fieldId],["from",$("from").value],["to",$("to").value]]){
      if(val)url.searchParams.set(key,val);else url.searchParams.delete(key);
    }
    history.replaceState(null,"",url);
  }
  function compare(save=true) {
    const from=$("from").value,to=$("to").value;
    if(!iso(from)||!iso(to)||from>to){
      $("validation").hidden=false;$("validation").textContent="Choose two valid dates, with the earlier date first.";$("comparison").hidden=true;return;
    }
    $("validation").hidden=true;$("comparison").hidden=false;
    const scoped=selectedFields(), current=fieldId?[data.fields[fieldId]]:scoped;
    const title=operationId?data.operations[operationId].name:data.campaigns[campaignId]?.name || "All campaigns and mission ledgers";
    $("scope-heading").textContent=title;
    $("date-evidence").disabled=!current.some(f=>observations(f).length);
    $("scope-note").textContent=scoped.length?scoped.length+" locations or reporting labels in this selection. The map follows dated observations. A gap leaves the field’s condition unknown.":"No named airfield has a verified dated observation for this selection yet.";
    if(!operationId && data.campaigns[campaignId]?.heldLocations) $("scope-note").textContent+=" "+data.campaigns[campaignId].heldLocations+" other roster locations are listed separately in the unresolved-stations download.";
    const origin=new URLSearchParams(location.search), context=new URLSearchParams();
    const links=window.AtlasMapLinks;
    if(campaignId!=="all" && campaignId!=="western-missions")context.set("campaign",campaignId);
    if(operationId)context.set("operation",operationId);
    if(fieldId)context.set("field",fieldId);
    links.copy(origin,context,["fromChapter"]);
    if(matchesSelection(origin))links.copy(origin,context,["playback","moment"]);
    context.set("from",from);context.set("to",to);
    const explorer=links.explorer(context,location.href);
    $("atlas-back").href=explorer.href;
    for(const [id,file] of [["coverage","map-coverage.html"],["air-photos","aerial-comparison.html"]]) $(id).href="./"+file+(context.size?"?"+context:"");
    const dossier=$("dossier");dossier.hidden=campaignId==="all";
    if(campaignId==="western-missions"){
      const id=origin.get("archiveRecord");
      const fromRecord=fieldId===origin.get("field") && /^us8-1944-\d{2}-\d{2}-davis-\d+$/.test(id || "");
      dossier.textContent=fromRecord?"Return to the mission record →":"Open mission ledger →";
      dossier.href="./operations-1944.html"+(fromRecord?"?playback="+encodeURIComponent(id)+"#archive-playback":"");
    }
    else {dossier.textContent=context.has("playback")?"Return to playback →":operationId?"Operation dossier →":"Campaign dossier →";dossier.href=explorer.href;}
    if (window.AtlasStationMap) {
      window.AtlasStationMap.render($("field-map"),scoped,fieldId,id=>chooseField(id));
      const svg=$("field-map").querySelector("svg.fsm-coast");
      if(svg && !svg.querySelector(".world-coast")){
        const world=document.createElementNS("http://www.w3.org/2000/svg","image");
        for (const [k,v] of Object.entries({class:"world-coast",href:"./dist/airfield-world-land.svg",x:(-180+16)*480/72,y:(72-90)*9,width:360*480/72,height:180*9,preserveAspectRatio:"none"}))world.setAttribute(k,v);
        svg.prepend(world);
      }
      for(const pin of $("field-map").querySelectorAll("[data-station]")){
        const f=data.fields[pin.dataset.station],state=stateFor(observations(f),from,to);
        pin.dataset.state=state;
        pin.ariaLabel=f.name+" · "+({new:"new evidence between dates",same:"earlier or ongoing evidence",missing:"no evidence by either date"})[state];
      }
    }
    $("date-panels").innerHTML=panel(current,from,"Earlier date")+panel(current,to,"Later date");
    const changes=current.flatMap(f=>observations(f).filter(r=>datedChange(r,from,to)).map(r=>({f,r}))).sort((a,b)=>a.r.from.localeCompare(b.r.from)||a.f.name.localeCompare(b.f.name));
    $("changes-count").textContent=changes.length+" source records";
    $("change-list").innerHTML=changes.length?compact(changes.map(({f,r})=>row(r,f,true,!fieldId)),5):'<p class="none">No new dated observation falls between these cutoffs in the selected records.</p>';
    $("field-evidence").hidden=!fieldId;
    if(fieldId){
      const f=data.fields[fieldId];
      $("field-title").textContent=f.name;
      $("identity-note").textContent=[f.identity==="reported target"?"The worksheet names an airfield target. Its individual site and position have not been independently reconciled.":"",f.aliases.length?"Also recorded as "+f.aliases.join(", ")+".":"",f.geoLocator].filter(Boolean).join(" ");
      $("position-source").hidden=!f.geoSource;$("position-source").href=f.geoSource || "#";
      $("field-history").innerHTML='<details><summary>Full evidence for this selection ('+observations(f).length+' records)</summary>'+observations(f).map(r=>row(r,f,true,false)).join("")+'</details>';
    }
    if(save)updateUrl();
  }
  function chooseField(id){fieldId=id;$("field").value=id;compare();}
  function start(catalogue){
    data=catalogue;allFields=Object.values(data.fields).sort(order);
    const q=new URLSearchParams(location.search);
    operationId=Object.hasOwn(data.operations,q.get("operation"))?q.get("operation"):"";
    const requested=q.get("campaign");
    const inputField=q.get("field")||q.get("station")||"";
    const canonical=Object.hasOwn(data.aliases,inputField)?data.aliases[inputField]:inputField.toLowerCase();
    fieldId=Object.hasOwn(data.fields,canonical)?canonical:"";
    campaignId=operationId?data.operations[operationId].campaign:requested==="all"||Object.hasOwn(data.campaigns,requested)?requested:
      fieldId?data.fields[fieldId].campaigns[0]:"normandy";
    $("campaign").replaceChildren(option("all","All campaigns and mission ledgers"),...Object.entries(data.campaigns).sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(([id,c])=>option(id,c.name)));
    const group=document.createElement("optgroup");group.label="Named operations";
    for (const [id,op] of Object.entries(data.operations)) group.append(option("operation:"+id,op.name));
    $("campaign").append(group);
    $("campaign").value=operationId?"operation:"+operationId:campaignId;
    updateFieldSelect();const [a,b]=defaultDates();
    $("from").value=iso(q.get("from")||"")?q.get("from"):a;$("to").value=iso(q.get("to")||"")?q.get("to"):b;
    $("campaign").addEventListener("change",()=>{
      operationId=$("campaign").value.startsWith("operation:")?$("campaign").value.slice(10):"";
      campaignId=operationId?data.operations[operationId].campaign:$("campaign").value;
      fieldId="";updateFieldSelect();[$("from").value,$("to").value]=defaultDates();compare();
    });
    $("field").addEventListener("change",()=>chooseField($("field").value));
    $("date-evidence").addEventListener("click",()=>{
      const scope=fieldId?[data.fields[fieldId]]:selectedFields();
      const bounds=scope.flatMap(observations).flatMap(r=>[r.from,r.to]).sort();
      if(bounds.length){$("from").value=bounds[0];$("to").value=bounds.at(-1);compare();}
    });
    for(const id of ["from","to"]) $(id).addEventListener("change",()=>compare());
    $("filters").addEventListener("submit",e=>{e.preventDefault();compare();});
    document.addEventListener("click",e=>{const target=e.target.closest("[data-field]");if(target)chooseField(target.dataset.field);});
    $("load-status").hidden=true;compare(false);
  }
  fetch("./dist/airfield-comparison-data.json").then(r=>{if(!r.ok)throw Error(r.status);return r.json();}).then(start)
    .catch(()=>{$("load-status").textContent="The airfield register could not be loaded. The evidence and coverage downloads remain available below.";});
})();
