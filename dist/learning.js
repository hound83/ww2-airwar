(() => {
  'use strict';
  const main = document.querySelector('#main');
  const stories = window.AtlasLearningStories || [];
  const storyById = new Map(stories.map(s => [s.id,s]));
  const params = new URLSearchParams(location.search);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const url = options => './?' + new URLSearchParams(Object.entries(options).filter(([,v]) => v !== '' && v != null));
  const link = (href,label) => '<a href="' + esc(href) + '">' + esc(label) + '</a>';
  const safe = href => typeof href === 'string' && /^(?:https?:\/\/|\.\/[^/])/.test(href);
  const listLinks = sources => {
    const seen = new Set();
    return (sources || []).filter(s => {
      if (!safe(s.url) || seen.has(s.url)) return false;
      seen.add(s.url); return true;
    }).map(s => '<li>' + link(s.url,s.label || 'Source record') + (s.locator ? ' · ' + esc(s.locator) : '') + '</li>').join('');
  };
  const button = (href,label,classes='secondary') => '<a class="' + classes + '" href="' + esc(href) + '">' + esc(label) + '</a>';
  const dateLabel = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return value || '';
    return new Intl.DateTimeFormat('en-GB',{day:'numeric', month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
  };
  let cataloguePromise, fieldsPromise, active, selected = 0;
  async function getJSON(file) {
    const response = await fetch('./dist/' + file);
    if (!response.ok) throw Error('Could not load ' + file);
    return response.json();
  }
  const catalogue = () => cataloguePromise ||= getJSON('learning-search.json');
  const airfields = () => fieldsPromise ||= getJSON('airfield-comparison-data.json');
  const title = text => { document.title = text + ' · European Air War Atlas'; };
  function notice(heading,explanation) {
    title(heading);
    main.innerHTML = '<div class="empty"><h1>'+esc(heading)+'</h1><p>'+esc(explanation)+'</p><p>'+link('./?explore=all','Browse the atlas')+' · '+link('./europe.html','Read the chapters')+'</p></div>';
  }
  function sceneIndex(story,p) {
    if (p.has('moment')) {
      const index = Number(p.get('moment'));
      if (Number.isInteger(index) && index >= 0 && index < story.moments.length) return index;
    }
    const focus = normalized(p.get('focus'));
    if (focus) {
      const index = story.moments.findIndex(m => normalized([m.label,m.place,m.text].join(' ')).includes(focus));
      if (index >= 0) return index;
    }
    return 0;
  }
  function reader(story,route,kind) {
    active = {story,route,kind};
    selected = sceneIndex(story,new URLSearchParams(location.search));
    const campaign = kind === 'Campaign' ? story.id : story.parentId;
    const parent = storyById.get(campaign);
    const back = kind === 'Campaign' || !parent ? button('./?explore=campaign','← All campaigns','crumb') : button(url({story:campaign}),'← '+parent.title,'crumb');
    title(story.title);
    main.innerHTML = back + '<header class="story-header"><p class="eyebrow">'+esc([story.title,story.period].filter(Boolean).join(' · '))+'</p><h1>'+esc(story.question)+'</h1><p class="intro">'+esc(story.answer)+'</p></header>'+
      '<section class="scene" aria-label="Turning point"><div class="map-slot" id="story-map"></div><article><div class="scene-heading"><p class="eyebrow" id="scene-date"></p><h2 tabindex="-1" id="scene-label"></h2></div><p class="scene-text" id="scene-text"></p><details class="evidence" id="scene-evidence"><summary>Evidence for this moment</summary><ul class="references" id="scene-sources"></ul></details><div class="controls" id="scene-controls"></div></article></section>'+
      '<div id="balance-chart"></div><details class="extras" id="all-scenes"><summary>Choose a turning point</summary><ol id="scene-list"></ol></details>'+
      '<section class="reader-section"><h2>Explore the evidence</h2><ul class="resources" id="related-links"></ul><details class="evidence" id="all-sources"><summary>Sources for this story</summary><ul class="references" id="story-sources"></ul></details></section>';
    const resources = [];
    if (campaign && parent) resources.push([url({explore:'places',in:campaign}),'Operations and airfields'],['./balance-audit.html?campaign='+encodeURIComponent(campaign),'Losses and replacements']);
    if (story.recordUrl) resources.push([story.recordUrl,'Open the full record']);
    else if (parent) resources.push(['./grand-air-war-v80.html?campaign='+encodeURIComponent(campaign)+'#campaign-dossier','Full campaign dossier']);
    if (story.id==='britain' || story.id==='reichdefense' || story.id==='bodenplatte') resources.push(['./pilot-lab.html','Pilot-loss calculator']);
    document.querySelector('#related-links').innerHTML = resources.filter(([href])=>safe(href)).map(([href,name])=>'<li>'+link(href,name)+'</li>').join('');
    const sources = listLinks(story.sources);
    document.querySelector('#story-sources').innerHTML = sources;
    document.querySelector('#all-sources').hidden = !sources;
    document.querySelector('#all-scenes').hidden = story.moments.length < 2;
    document.querySelector('#scene-list').innerHTML = story.moments.map((m,i)=>'<li><a data-scene="'+i+'" href="'+esc(url({...route,moment:i}))+'">'+esc(((m.period || dateLabel(m.date))+' · '+m.label))+'</a></li>').join('');
    if (kind === 'Campaign' && window.AtlasBalanceCharts?.[campaign]) {
      const detail=document.createElement('details');
      detail.className='extras';
      const heading=document.createElement('summary');
      heading.textContent='What do the local strength records show?';
      const plot=document.createElement('div');
      detail.append(heading,plot);
      document.querySelector('#balance-chart').append(detail);
      window.AtlasBalanceChart?.render(plot,campaign);
    }
    drawScene(false);
    main.addEventListener('click',changeScene);
  }
  function changeScene(e) {
    const target=e.target.closest('a[data-scene]');
    if (!target || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    selected = Number(target.dataset.scene);
    history.pushState(null,'',target.href);
    document.querySelector('#all-scenes').open = false;
    drawScene(true);
  }
  function drawScene(focus) {
    const {story,route} = active;
    const moment = story.moments[selected];
    document.querySelector('.scene').hidden = !moment;
    if (!moment) return;
    const when = moment.period || dateLabel(moment.date);
    document.querySelector('#scene-date').textContent = [when,moment.place].filter(Boolean).join(' · ');
    const heading=document.querySelector('#scene-label');
    heading.textContent = moment.label;
    document.querySelector('#scene-text').textContent = moment.text;
    const refs = [...(moment.sources || []), ...(moment.links || [])];
    if (moment.sourceUrl && !refs.some(s=>s.url===moment.sourceUrl)) refs.push({url:moment.sourceUrl,label:moment.sourceLabel || 'Historical source',locator:moment.locator});
    if (safe(moment.recordUrl)) refs.push({url:moment.recordUrl,label:'See the archive entry'});
    const evidence = document.querySelector('#scene-evidence');
    evidence.open = false;
    const sourceList = listLinks(refs);
    document.querySelector('#scene-sources').innerHTML = sourceList;
    evidence.hidden = !sourceList;
    function step(i,label,style) {return '<a data-scene="'+i+'" class="'+style+'" href="'+esc(url({...route,moment:i}))+'">'+label+'</a>';}
    document.querySelector('#scene-controls').innerHTML = (selected>0 ? step(selected-1,'← Previous','secondary') : '') + (selected+1<story.moments.length ? step(selected+1,'Next moment →','action next') : button('./?explore=campaign','Explore more campaigns →','secondary next'));
    const map=document.querySelector('#story-map');
    if (window.AtlasLearningMap) window.AtlasLearningMap.render(map,story,moment);
    else map.textContent=moment.place || '';
    document.querySelectorAll('#scene-list a').forEach((a,i)=>i===selected?a.setAttribute('aria-current','step'):a.removeAttribute('aria-current'));
    if (focus) { heading.focus({preventScroll:true}); document.querySelector('.scene').scrollIntoView({block:'start'}); }
  }
  window.addEventListener('popstate',()=>{if(active){selected=sceneIndex(active.story,new URLSearchParams(location.search));drawScene(false);}});
  const options = entries => entries.map(([value,name])=>'<option value="'+esc(value)+'">'+esc(name)+'</option>').join('');
  async function explore() {
    title('Explore the atlas');
    const scope = storyById.get(params.get('in'));
    main.innerHTML = '<section class="filters"><a class="crumb" href="'+esc(scope?url({story:scope.id}):'./')+'">← '+esc(scope?scope.title:'Stories')+'</a><h1>'+esc(scope?'Places and operations in '+scope.title:'Explore the atlas')+'</h1><form id="filters"><label for="query">Find a campaign, operation or airfield</label><div class="search-row"><input type="search" id="query" placeholder="Try Malta, Cobra or Northolt" autocomplete="off"></div><div class="filter-selects"><label>Show<select id="kind">'+options([['all','All subjects'],['campaign','Campaigns'],['places','Operations and airfields'],['operation','Operations'],['field','Airfields'],['record','Dated records']])+'</select></label><label>Region<select id="region">'+options([['','All regions'],...[...new Set(stories.map(s=>s.region))].sort().map(v=>[v,v])])+'</select></label></div></form></section><p id="result-status" class="status" role="status">Loading the catalogue…</p><ul id="results" class="results"></ul><button type="button" class="secondary more" hidden id="show-more">Show more</button>';
    const query=document.querySelector('#query'), kind=document.querySelector('#kind'), region=document.querySelector('#region');
    query.value=params.get('q') || '';
    kind.value=params.get('explore') || 'all';
    if (!kind.value) kind.value='all';
    region.value=params.get('region') || '';
    if (!scope && window.AtlasLearningMap?.overview) {
      const picker = document.createElement('details');
      picker.className = 'extras region-picker';
      picker.innerHTML = '<summary>Choose a region on the map</summary><div></div>';
      document.querySelector('.filters').after(picker);
      picker.addEventListener('toggle',()=>{if(picker.open) window.AtlasLearningMap.overview(picker.lastElementChild,stories);},{once:true});
    }
    const data=await catalogue();
    const rows=[
      ...stories.map(s=>({name:s.title,label:s.question,kind:'campaign',campaigns:[s.id],url:url({story:s.id})})),
      ...Object.entries(data.operations).map(([id,o])=>({name:o.name,label:o.question,kind:'operation',campaigns:[o.campaign],url:url({op:id})})),
      ...data.fields.map(f=>({name:f.name,kind:'field',aliases:f.aliases,campaigns:f.campaigns,url:url({field:f.id,in:scope?.id})})),
      ...data.records.map(r=>({name:r.name,label:[dateLabel(r.date),r.place].filter(Boolean).join(' · '),kind:'record',campaigns:r.campaign?[r.campaign]:[],url:r.url}))
    ];
    const names={campaign:'Campaign',operation:'Operation',field:'Airfield',record:'Archive record'};
    let limit=16;
    function results() {
      const words=normalized(query.value.trim()).split(/\s+/).filter(Boolean);
      const filtered=rows.filter(r=>{
        if(scope && !r.campaigns.includes(scope.id))return false;
        if(region.value && !r.campaigns.some(c=>storyById.get(c)?.region===region.value))return false;
        if(kind.value==='places' && !['field','operation'].includes(r.kind))return false;
        if(!['all','places'].includes(kind.value) && kind.value!==r.kind)return false;
        if(!words.length && kind.value==='all' && r.kind!=='campaign')return false;
        const key=normalized([r.name,r.label,...(r.aliases||[])].join(' '));
        return words.every(w=>key.includes(w));
      });
      const typeLabel=r=>names[r.kind]+(r.kind!=='campaign' && r.campaigns.length ? ' · '+(storyById.get(r.campaigns[0])?.title || 'Archive') : '');
      document.querySelector('#results').innerHTML=filtered.slice(0,limit).map(r=>'<li><a href="'+esc(r.url)+'"><small>'+esc(typeLabel(r))+'</small><span class="result-title">'+esc(r.name)+'</span>'+(r.label?'<p>'+esc(r.label)+'</p>':'')+'</a></li>').join('');
      document.querySelector('#show-more').hidden=filtered.length<=limit;
      document.querySelector('#result-status').textContent=filtered.length ? (filtered.length>limit?'Showing '+limit+' of '+filtered.length:'Showing '+filtered.length)+(filtered.length===1?' result':' results') : 'No matches. Try another spelling or a wider region.';
    }
    function refresh() {
      limit=16; history.replaceState(null,'',url({explore:kind.value,q:query.value.trim(),region:region.value,in:scope?.id})); results();
    }
    document.querySelector('#filters').addEventListener('submit',e=>{e.preventDefault();refresh();});
    query.addEventListener('input',refresh); kind.addEventListener('change',refresh); region.addEventListener('change',refresh);
    document.querySelector('#show-more').addEventListener('click',()=>{limit+=24;results();});
    results();
  }
  async function fieldReader(id) {
    const data=await airfields();
    const f=data.fields[id];
    if (!f) return notice('Airfield not found','Search by its wartime name or choose a campaign.');
    const parentId=f.campaigns.includes(params.get('in')) ? params.get('in') : f.campaigns[0];
    const records=f.observations.filter(o=>!params.get('in') || o.campaign===parentId);
    const observed=records.length ? records : f.observations;
    const moments=observed.map(o=>({date:o.from,period:o.from===o.to?dateLabel(o.from):dateLabel(o.from)+' – '+dateLabel(o.to),label:o.kind,text:o.text,place:f.name,lat:f.lat,lon:f.lon,sourceUrl:o.source,sourceLabel:o.locator || 'Station record'}));
    const kinds=[...new Set(observed.map(o=>String(o.kind).toLowerCase()))];
    const parent=storyById.get(parentId), page='./airfields.html?'+new URLSearchParams({campaign:parentId,field:id});
    reader({id:parentId,title:f.name,parentId,region:parent?.region,question:'What do the records tell us about '+f.name+'?',answer:kinds.length?'The surviving records for this site cover '+new Intl.ListFormat('en',{style:'long',type:'conjunction'}).format(kinds)+'. Follow the dated entries to see what happened here.':'The station register identifies this place. Its wartime role still needs a dated account.',period:parent?.period,moments,sources:f.geoSource?[{url:f.geoSource,label:'Location evidence',locator:f.geoLocator}]:[],recordUrl:page},{field:id,in:params.get('in')},'Airfield');
  }
  async function openRoute() {
    if (params.has('story')) {
      const story=storyById.get(params.get('story'));
      if (story) reader(story,{story:story.id},'Campaign');
      else notice('Campaign not found','Browse the campaign catalogue to choose a story.');
    } else if (params.has('op')) {
      const id=params.get('op'), op=(await catalogue()).operations[id];
      if (!op) return notice('Operation not found','Browse the operation catalogue.');
      const moments=op.moments.map(m=>({...m,lat:m.points[0]?.[0],lon:m.points[0]?.[1]}));
      reader({...op,id:op.campaign,parentId:op.campaign,title:op.name,region:storyById.get(op.campaign)?.region,moments,recordUrl:moments[0]?.recordUrl},{op:id},'Operation');
    } else if (params.has('field')) await fieldReader(params.get('field'));
    else if (params.has('explore') || params.has('q')) await explore();
  }
  openRoute().catch(error=>{console.error(error);notice('This record could not be opened','Reload the page to try again, or continue with the illustrated chapters.');});
})();
