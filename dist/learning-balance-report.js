(() => {
  'use strict';
  const form=document.querySelector('#audit-choice');
  const select=document.querySelector('#audit-select');
  const region=document.querySelector('#audit-campaign');
  const summary=document.querySelector('#audit-summary');
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  function link(text,url){const a=el('a',text);a.href=url;return a;}
  function disclosure(title){const d=el('details');d.append(el('summary',title));return d;}
  const statuses={chart:'Comparable local series',partial:'Scoped evidence',gap:'Balance still open'};
  function displayForce(side,labels){
    const section=el('section',undefined,'audit-force');
    section.append(el('h3',side.force),el('p',side.next));
    const evidence=disclosure('What the records cover');
    if(side.covered.length)evidence.append(el('p','Documented for at least one named unit or time window: '+side.covered.map(k=>labels[k].toLowerCase()).join(', ')+'.'));
    const unknown=Object.keys(labels).filter(t=>!side.covered.includes(t));
    if(unknown.length)evidence.append(el('p','Still untraced in the reviewed records: '+unknown.map(k=>labels[k].toLowerCase()).join(', ')+'.'));
    evidence.append(el('p','The reviewed material does not yet link ready aircraft, movements and trained crews across the whole campaign.','audit-meta'));
    section.append(evidence);
    if(side.records.length){
      const records=disclosure('Read the dated evidence and sources');
      for(const row of side.records){
        const group=el('div',undefined,'source-record');
        group.append(el('strong',row.force),el('small',row.period+' · '+row.quality,'audit-meta'),el('p',row.finding),link(row.source,row.url),el('small',row.locator,'audit-meta'));records.append(group);
      }
      section.append(records);
    }
    return section;
  }
  function displayCampaign(c,labels){
    region.replaceChildren();
    region.append(el('h2',c.title),el('p',c.start+' – '+c.end+' · '+statuses[c.status],'audit-meta'));
    const linkRow=el('p');linkRow.append(link('Read the campaign story','./?story='+encodeURIComponent(c.id)));region.append(linkRow);
    if(c.charts.length){
      const block=el('div',undefined,'audit-chart');window.AtlasBalanceChart.render(block,c.id);region.append(block);
    }else if(c.status==='partial'){
      const rows=c.sides.flatMap(s=>s.records);
      const first=c.highlight||rows.find(r=>r.quality.startsWith('Retrospective statistical')||r.quality==='Official campaign narrative')||rows.find(r=>/\d/.test(r.finding))||rows[0];
      region.append(el('p',first.finding),el('small',first.force+' · '+first.period,'audit-meta'));
      if(first.source&&first.url){const p=el('p');p.append(link(first.source,first.url));region.append(p);}
    }else{
      region.append(el('p','The reviewed material establishes operations and their context. A sourced aircraft or aircrew balance for these forces remains open.'));
    }
    c.sides.forEach(s=>region.append(displayForce(s,labels)));
    const appendix=disclosure('Campaign context and further reading');
    const context=c.sides[0].context;
    if(context.length)appendix.append(el('p',context[0].scope));
    for(const s of context){const p=el('p');p.append(link(s.title,s.url),document.createTextNode(' · '+s.locator));appendix.append(p);}
    region.append(appendix);
  }
  function directory(campaigns){
    region.replaceChildren();
    const groups=Object.entries(statuses).map(([status,label])=>({label,rows:campaigns.filter(c=>c.status===status),open:status==='chart'}));
    groups.push({label:'Campaigns still missing figures for one opposing force',rows:campaigns.filter(c=>c.sides.some(s=>!s.records.length))});
    for(const {label,rows,open} of groups){
      if(!rows.length)continue;
      const d=disclosure(label+' ('+rows.length+')');d.open=!!open;
      const list=el('ul',undefined,'campaign-options');for(const c of rows){const li=el('li');li.append(link(c.title,'?campaign='+encodeURIComponent(c.id)));list.append(li);}d.append(list);region.append(d);
    }
  }
  async function load(){
    const res=await fetch('./research/exports/campaign-balance-audit.json');if(!res.ok)throw Error('Missing audit');
    const {campaigns,labels}=await res.json();
    const local=campaigns.filter(c=>c.status==='chart').length,partial=campaigns.filter(c=>c.status==='partial').length;
    const sides=campaigns.flatMap(c=>c.sides),open=sides.filter(s=>!s.records.length).length;
    summary.textContent='Across '+campaigns.length+' campaigns, '+local+' have comparable local series and '+partial+' more have dated losses, strength, crew or movement records. A complete operational balance for both opponents remains open in every campaign. For '+open+' of the '+sides.length+' opposing-force reviews, only campaign context is available.';
    select.append(new Option('All campaigns',''));
    for(const c of [...campaigns].sort((a,b)=>a.title.localeCompare(b.title)))select.append(new Option(c.title,c.id));
    function render(){const id=new URL(location.href).searchParams.get('campaign');const c=campaigns.find(x=>x.id===id);select.value=c?.id||'';if(c)displayCampaign(c,labels);else directory(campaigns);}
    form.hidden=false;form.addEventListener('submit',e=>e.preventDefault());
    select.addEventListener('change',()=>{const url=new URL(location.href);if(select.value)url.searchParams.set('campaign',select.value);else url.searchParams.delete('campaign');history.pushState(null,'',url);render();});
    addEventListener('popstate',render);render();
  }
  load().catch(()=>{summary.textContent='The campaign register could not load. The source notes and downloadable register are available below.';document.querySelector('.method').open=true;});
})();
