/* Campaign geography for the learning reader. All layers are served by the Atlas. */
(() => {
  'use strict';
  const svgNS = 'http://www.w3.org/2000/svg';
  const widgets = new WeakMap(), responses = new Map();
  const mapAssets = './dist/assets/learning-map/';
  const kmPerDegree = 111.2;
  const minWidthKm = 28, maxWidthKm = 8500;
  const clamp = (n,low,high) => Math.min(high,Math.max(low,n));
  const hasPoint = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) &&
    Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
  const intersects = (a,b) => a[0]<=b[2] && a[2]>=b[0] && a[1]<=b[3] && a[3]>=b[1];
  const within = ([x,y],b) => x>=b[0] && x<=b[2] && y>=b[1] && y<=b[3];
  function load(url) {
    if (!responses.has(url)) {
      responses.set(url, fetch(url).then(r => {
        if (!r.ok) throw new Error('Unavailable layer');
        return r.json();
      }).catch(e => { responses.delete(url); throw e; }));
    }
    return responses.get(url);
  }
  function el(tag,cls,text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  function svg(tag,attrs,text) {
    const node = document.createElementNS(svgNS,tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    if (text) node.textContent = text;
    return node;
  }
  function control(label,icon,fn) {
    const node = el('button','lm-control',icon);
    node.type = 'button'; node.title = label; node.setAttribute('aria-label',label);
    node.addEventListener('click',fn);
    return node;
  }
  function link(label,page,params) {
    const a = el('a','lm-link',label);
    const url = new URL(page,document.baseURI);
    for (const [name,val] of Object.entries(params || {})) if (val) url.searchParams.set(name,val);
    a.href = url.href; return a;
  }
  const observationDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '';
  function regionalMoment(m) {
    return !!m && !m.fieldId && /\b(broad|area|regional|region|sector|pocket|beaches|approaches|peninsula|crossing|airfields|strait)\b/i.test(m.place || '');
  }
  function fieldRecords(field,campaign,date) {
    const rows = field.observations.filter(r => r.campaign===campaign && (!date || r.from<=date));
    if (!rows.length) return [];
    if (date) {
      const current = rows.filter(r => r.to>=date);
      if (current.length) return current;
    }
    const last = rows.reduce((a,r) => r.to>a ? r.to : a,'');
    return rows.filter(r => r.to===last);
  }
  function dateLabel(iso) {
    return new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
      .format(new Date(iso+'T00:00:00Z'));
  }
  function scaleAt(lat) { return Math.max(.18,Math.cos(lat*Math.PI/180)); }
  function campaignFrame(story,context) {
    const [lon,lat,width] = context?.centers[story.id] || [];
    if (Number.isFinite(lat)) return {lon,lat,width};
    const points = (story.moments||[]).filter(hasPoint);
    if (!points.length) return {lon:13,lat:50,width:6200};
    const lons = points.map(p=>p.lon), lats=points.map(p=>p.lat);
    const x0=Math.min(...lons), x1=Math.max(...lons), y0=Math.min(...lats), y1=Math.max(...lats);
    const centerLat=(y0+y1)/2;
    return {lon:(x0+x1)/2,lat:centerLat,width:clamp(kmPerDegree*Math.max(
      (x1-x0)*scaleAt(centerLat)*1.5,(y1-y0)*2.8),300,maxWidthKm)};
  }
  class LearningMap {
    constructor(container) {
      this.container = container; this.resources = {}; this.sectors = new Map(); this.tried = new Set();
      this.selected = null; this.pointers = new Map(); this.moved = false;
      this.shell = el('section','lm'); this.shell.setAttribute('aria-label','Historical map');
      this.board = el('div','lm-board'); this.board.tabIndex = 0;
      this.board.setAttribute('aria-label','Map. Use arrow keys to pan and plus or minus to zoom.');
      this.canvas = svg('svg',{class:'lm-canvas',role:'group','aria-label':'Campaign places'});
      this.tools = el('div','lm-tools');
      this.full = control('Open full-screen map','⛶',()=>this.toggleFull());
      this.full.classList.add('lm-full'); this.full.setAttribute('aria-pressed','false');
      this.plus = control('Zoom in','+',()=>this.zoom(0.52));
      this.minus = control('Zoom out','−',()=>this.zoom(1.9));
      this.home = control('Return to the selected place','⌖',()=>this.reset());
      this.tools.append(this.plus,this.minus,this.home);
      this.scale = el('div','lm-scale'); this.scale.setAttribute('aria-hidden','true');
      this.board.append(this.canvas,this.full,this.tools,this.scale);
      this.detail=el('div','lm-detail'); this.detail.setAttribute('aria-live','polite');
      this.refs=el('div','lm-refs');
      this.credit=el('div','lm-credit');
      this.credit.append(link('Geography · Natural Earth','https://www.naturalearthdata.com/'),
        document.createTextNode(' · '),link('Waterways · Sandre','https://www.sandre.eaufrance.fr/geo/CoursEau_Carthage2017/I2--0200'));
      this.shell.append(this.board,this.detail,this.refs,this.credit);
      container.replaceChildren(this.shell);
      this.observe = new ResizeObserver(()=>this.schedule()); this.observe.observe(this.board);
      this.bindControls();
      this.fetchLayer('physical',mapAssets+'physical.json');
      this.fetchLayer('context',mapAssets+'context.json');
      this.fetchLayer('fields','./dist/airfield-comparison-data.json');
    }
    fetchLayer(key,url) {
      load(url).then(data=>{
        if (this.closed) return;
        this.resources[key]=data;
        if (!this.movedByVisitor && this.story) this.frame=this.startFrame();
        this.schedule();
      }).catch(()=>{});
    }
    show(story,moment) {
      this.story=story; this.moment=moment || null; this.selected=null;
      this.movedByVisitor=false; this.frame=this.startFrame();
      this.schedule();
    }
    selectedField() {
      return this.resources.fields?.fields[this.moment?.fieldId];
    }
    currentPoint() {
      const field = this.selectedField();
      if (hasPoint(field)) return field;
      return hasPoint(this.moment) ? this.moment : null;
    }
    startFrame() {
      const p=this.currentPoint();
      if (p) return {lat:p.lat,lon:p.lon,width:this.moment.fieldId ? 145 : regionalMoment(this.moment) ? 760 : 360};
      return campaignFrame(this.story,this.resources.context);
    }
    reset() {
      this.selected=null; this.movedByVisitor=false; this.frame=this.startFrame();
      this.schedule();
    }
    schedule() {
      if (!this.pending && !this.closed) this.pending=requestAnimationFrame(()=>{
        this.pending=0; if (this.story) this.draw();
      });
    }
    zoom(factor) {
      this.frame.width=clamp(this.frame.width*factor,minWidthKm,maxWidthKm);
      this.movedByVisitor=true; this.schedule();
    }
    pan(dx,dy) {
      const pxPerKm=this.board.clientWidth/this.frame.width;
      this.frame.lon=clamp(this.frame.lon-dx/(pxPerKm*kmPerDegree*scaleAt(this.frame.lat)),-150,110);
      this.frame.lat=clamp(this.frame.lat+dy/(pxPerKm*kmPerDegree),10,80);
      this.movedByVisitor=true; this.schedule();
    }
    bindControls() {
      this.board.addEventListener('keydown',e=>{
        if (e.target!==this.board && e.target!==this.canvas) return;
        const actions={'+':()=>this.zoom(.52),'=':()=>this.zoom(.52),'-':()=>this.zoom(1.9),
          Home:()=>this.reset(),ArrowLeft:()=>this.pan(64,0),ArrowRight:()=>this.pan(-64,0),
          ArrowUp:()=>this.pan(0,52),ArrowDown:()=>this.pan(0,-52)};
        if (actions[e.key]) { e.preventDefault(); actions[e.key](); }
      });
      this.canvas.addEventListener('pointerdown',e=>{
        if (e.button!==0) return;
        this.pointers.set(e.pointerId,[e.clientX,e.clientY]); this.moved=false;
        if (!e.target.closest('[role=button]')) this.canvas.setPointerCapture(e.pointerId);
      });
      this.canvas.addEventListener('pointermove',e=>{
        const old=this.pointers.get(e.pointerId);
        if (!old) return;
        const pt=[e.clientX,e.clientY], dx=pt[0]-old[0], dy=pt[1]-old[1];
        if (!this.moved && Math.abs(dx)+Math.abs(dy)<4) return;
        this.moved=true;
        if (!this.canvas.hasPointerCapture(e.pointerId)) this.canvas.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId,pt);
        const second=[...this.pointers].find(([id])=>id!==e.pointerId)?.[1];
        if (second && this.shell.classList.contains('lm-expanded')) {
          const before=Math.hypot(old[0]-second[0],old[1]-second[1]);
          const after=Math.hypot(pt[0]-second[0],pt[1]-second[1]);
          if (before>8 && after>8) this.zoom(before/after);
        } else this.pan(dx,dy);
      });
      for (const ev of ['pointerup','pointercancel','lostpointercapture']) {
        this.canvas.addEventListener(ev,e=>this.pointers.delete(e.pointerId));
      }
      this.canvas.addEventListener('wheel',e=>{
        if (!this.shell.classList.contains('lm-expanded') && !e.ctrlKey) return;
        e.preventDefault(); this.zoom(e.deltaY>0 ? 1.24 : .8);
      },{passive:false});
      this.fullChange=()=>{
        if (!document.fullscreenElement && this.nativeFull) { this.nativeFull=false; this.setFull(false); }
      };
      this.escape=e=>{
        if (e.key==='Escape' && this.shell.classList.contains('lm-expanded')) this.toggleFull();
      };
      document.addEventListener('fullscreenchange',this.fullChange);
      this.shell.addEventListener('keydown',this.escape);
    }
    setFull(on) {
      this.shell.classList.toggle('lm-expanded',on);
      this.full.setAttribute('aria-pressed',String(on));
      this.full.setAttribute('aria-label',on?'Close full-screen map':'Open full-screen map');
      this.full.title=this.full.getAttribute('aria-label');
      this.full.textContent=on?'×':'⛶';
      this.full.focus({preventScroll:true}); this.schedule();
    }
    async toggleFull() {
      const turningOn=!this.shell.classList.contains('lm-expanded');
      this.setFull(turningOn);
      if (turningOn && this.shell.requestFullscreen) {
        try { await this.shell.requestFullscreen(); this.nativeFull=true; }
        catch { /* The full-viewport CSS view also works in embedded browsers. */ }
      } else if (!turningOn && document.fullscreenElement===this.shell) {
        try { await document.exitFullscreen(); } catch { /* Already left full screen. */ }
      }
    }
    fetchSector(sector) {
      if (this.tried.has(sector.id)) return;
      this.tried.add(sector.id);
      load(mapAssets+sector.id+'.json').then(data=>{
        if (!this.closed) { this.sectors.set(sector.id,data); this.schedule(); }
      }).catch(()=>{});
    }
    geoLayer(layer,world,xy,drawLabel) {
      const tiles=[], rivers=new Map();
      if (this.frame.width<2700) for (const sector of this.resources.physical?.sectors||[]) {
        if (!intersects(sector.box,world)) continue;
        this.fetchSector(sector);
        const data=this.sectors.get(sector.id);
        if (!data) continue;
        tiles.push(...data.tiles.filter(t=>intersects(t.box,world)));
        for (const r of data.rivers) if (intersects(r.box,world) && (this.frame.width<550 || r.rank<=5)) rivers.set(r.id,r);
      }
      for (const tile of tiles) {
        const [w,s,e,n]=tile.box;
        layer.append(svg('rect',{x:w,y:s,width:e-w,height:n-s,class:'lm-water'}));
        if (tile.land) layer.append(svg('path',{d:tile.land,class:'lm-land','fill-rule':'evenodd'}));
        if (tile.lakes) layer.append(svg('path',{d:tile.lakes,class:'lm-water','fill-rule':'evenodd'}));
      }
      const riverLabels=new Set();
      for (const r of rivers.values()) {
        layer.append(svg('path',{d:r.path,class:'lm-river','vector-effect':'non-scaling-stroke'}));
        const label = r.labels.find(p=>within(p,world));
        if (this.frame.width<700 && r.name && label && !riverLabels.has(r.name)) {
          riverLabels.add(r.name); drawLabel(r.name,xy(...label),'river');
        }
      }
    }
    draw() {
      const w=this.board.clientWidth,h=this.board.clientHeight;
      if (!w || !h) return;
      const f=this.frame, sy=w*kmPerDegree/f.width, sx=sy*scaleAt(f.lat);
      const cx=w/2-f.lon*sx,cy=h/2+f.lat*sy;
      const xy=(lon,lat)=>[cx+lon*sx,cy-lat*sy];
      const world=[-cx/sx,(cy-h)/sy,(w-cx)/sx,cy/sy];
      this.canvas.setAttribute('viewBox','0 0 '+w+' '+h);
      const geography=svg('g',{transform:'translate('+cx+' '+cy+') scale('+sx+' '+(-sy)+')'});
      const base=svg('image',{href:'./dist/airfield-world-land.svg',x:cx-180*sx,y:cy-90*sy,
        width:360*sx,height:180*sy,preserveAspectRatio:'none','aria-hidden':'true'});
      const markers=svg('g',{}), labels=svg('g',{'pointer-events':'none'});
      const occupied=[], riverLabels=[];
      const placeLabel=(name,[x,y],kind,force=false)=>{
        const short=name.length>34?name.slice(0,32)+'…':name;
        const length=Math.min(w-20,short.length*6.7+7);
        const offsets=[[9,-6],[9,17],[-length-9,-6],[-length-9,17]];
        const options=offsets.map(([dx,dy])=>{
          const left=clamp(x+dx,4,w-length-4), baseY=clamp(y+dy,17,h-10);
          return {left,baseY,area:[left-4,baseY-14,left+length+4,baseY+4]};
        });
        const spot=options.find(({left,baseY,area})=>!occupied.some(b=>intersects(b,area)) &&
          !(left<150 && baseY>h-46) && !(left+length>w-55 && baseY<49));
        if (!spot && !force) return;
        const {left,baseY,area}=spot||options[0];
        const t=svg('text',{x:left,y:baseY,class:'lm-label lm-'+kind+'-label'},short);
        labels.append(t); occupied.push(area);
      };
      this.geoLayer(geography,world,xy,(...args)=>riverLabels.push(args));
      const current=this.currentPoint(), date=observationDate(this.moment?.date);
      const currentId=this.moment?.fieldId;
      const historicalName=this.moment?.place||current?.name||'Selected place';
      if (current && within([current.lon,current.lat],world)) {
        const position=xy(current.lon,current.lat);
        const recent=currentId && this.selectedField() && fieldRecords(this.selectedField(),this.story.id,date)
          .some(r=>r.from===date && /capture|withdrawal|closure/i.test(r.kind));
        if (!regionalMoment(this.moment)) this.mark(markers,position,'focus',historicalName,this.selectedField(),recent);
        placeLabel(historicalName,position,'focus',true);
      }
      const registered=this.resources.fields;
      const fields=(registered?.campaigns[this.story.id]?.fields||[]).map(id=>registered.fields[id])
        .filter(p=>p.id!==currentId && hasPoint(p) && within([p.lon,p.lat],world) && fieldRecords(p,this.story.id,date).length);
      fields.sort((a,b)=>Math.hypot(a.lat-f.lat,(a.lon-f.lon)*scaleAt(f.lat))-Math.hypot(b.lat-f.lat,(b.lon-f.lon)*scaleAt(f.lat)));
      const usedMarkers=current ? [xy(current.lon,current.lat)] : [];
      if (f.width<=780) for (const p of fields) {
        const pos=xy(p.lon,p.lat);
        if (usedMarkers.some(q=>Math.hypot(q[0]-pos[0],q[1]-pos[1])<24)) continue;
        usedMarkers.push(pos);
        const rows=fieldRecords(p,this.story.id,date);
        const changed=rows.some(r=>r.from===date && /capture|withdrawal|closure/i.test(r.kind));
        this.mark(markers,pos,'field',p.name,p,changed); placeLabel(p.name,pos,'field');
        if (usedMarkers.length>=15) break;
      }
      if (!current) for (const m of this.story.moments||[]) {
        if (!hasPoint(m)|| !m.place || !within([m.lon,m.lat],world)) continue;
        const pos=xy(m.lon,m.lat);
        if (usedMarkers.some(q=>Math.hypot(q[0]-pos[0],q[1]-pos[1])<28)) continue;
        usedMarkers.push(pos);
        if (!regionalMoment(m)) this.mark(markers,pos,'scene',m.place,{moment:m});
        placeLabel(m.place,pos,'scene');
        if (usedMarkers.length>=15) break;
      }
      const towns=(this.resources.physical?.towns||[]).filter(t=>within([t[1],t[2]],world))
        .sort((a,b)=>a[3]-b[3]);
      for (const [name,lon,lat,rank] of towns) {
        const pos=xy(lon,lat);
        if (f.width>2400 && rank>2 || usedMarkers.some(q=>Math.hypot(q[0]-pos[0],q[1]-pos[1])<20)) continue;
        markers.append(svg('circle',{cx:pos[0],cy:pos[1],r:2,class:'lm-town'}));
        placeLabel(name,pos,'town');
      }
      for (const args of riverLabels) placeLabel(...args);
      // Preserve keyboard focus when a redraw rebuilds the SVG markers.
      const key=this.canvas.contains(document.activeElement)?document.activeElement?.dataset.mapKey:null;
      this.canvas.replaceChildren(base,geography,markers,labels);
      if (key) Array.from(markers.children).find(n=>n.dataset.mapKey===key)?.focus({preventScroll:true});
      const kms=[1,2,5,10,20,50,100,200,500,1000].filter(v=>v*w/f.width<=w*.16).at(-1)||1;
      this.scale.textContent=kms+' km'; this.scale.style.width=(kms*w/f.width)+'px';
      this.plus.disabled=f.width<=minWidthKm; this.minus.disabled=f.width>=maxWidthKm;
      this.legendAndDetail(date);
    }
    mark(container,[x,y],kind,name,target,changed=false) {
      const attrs={transform:'translate('+x+' '+y+')',class:'lm-point lm-'+kind+(changed?' lm-changed':'')};
      if (target) {attrs.role='button';attrs.tabindex='0';attrs['aria-label']='Read map record: '+name;}
      const g=svg('g',attrs);
      if (target) g.dataset.mapKey=target.id||target.moment?.date+'-'+name;
      g.append(svg('title',{},name),svg('circle',{r:14,class:'lm-hit'}));
      if (kind==='field' || target?.observations) {
        g.append(svg('rect',{x:-5,y:-5,width:10,height:10,rx:1,transform:'rotate(45)',class:'lm-symbol'}));
        if (changed) g.append(svg('path',{d:'M-7 7L7 -7',class:'lm-change-mark'}));
      } else {
        g.append(svg('circle',{r:kind==='focus'?6:4,class:'lm-symbol'}));
      }
      if (kind==='focus') g.prepend(svg('circle',{r:10,class:'lm-halo'}));
      if (target) {
        const activate=()=>{this.selected=target;this.legendAndDetail(observationDate(this.moment?.date));};
        g.addEventListener('click',()=>{if (!this.moved) activate();});
        g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}});
      }
      container.append(g);
    }
    legendAndDetail(date) {
      const target=this.selected||this.selectedField(), field=target?.observations?target:null;
      const plates=this.resources.context?.plates.filter(p=>p.campaigns.includes(this.story.id))||[];
      const key=[this.story.id,this.moment?.date,this.moment?.place,field?.id,target?.moment?.label,!!this.selected,
        !!this.resources.fields,!!this.resources.context].join('|');
      if (key===this.detailKey) return;
      this.detailKey=key; this.detail.replaceChildren(); this.refs.replaceChildren();
      if (field) {
        const rows=fieldRecords(field,this.story.id,date);
        const first=rows.find(r=>r.precision==='day')||rows[0];
        if (first) {
          const range=first.from===first.to?dateLabel(first.from):dateLabel(first.from)+' – '+dateLabel(first.to);
          const scenePeriod=this.moment?.period||(date?dateLabel(date):'');
          const heading=this.selected?range:scenePeriod;
          this.detail.append(el('strong','',field.name),document.createTextNode(heading?' · '+heading:''));
          if (this.selected) this.detail.append(el('p','lm-field-note',first.text));
        }
        this.refs.append(link('Airfield record','./airfields.html',{campaign:this.story.id,field:field.id,
          from:first?.from,to:date||first?.to}));
      } else if (target?.moment) {
        this.detail.append(el('strong','',target.moment.place),document.createTextNode(' · '+target.moment.label));
      } else if (this.moment && !this.currentPoint()) {
        this.detail.textContent='Campaign area · The source does not locate this moment precisely.';
      } else if (regionalMoment(this.moment)) {
        this.detail.textContent='Regional view · '+this.moment.place;
      }
      const p=this.currentPoint();
      const nearPhoto=plate=>p && plate.bbox && Math.hypot(
        ((plate.bbox[0]+plate.bbox[2])/2-p.lon)*scaleAt(p.lat),
        (plate.bbox[1]+plate.bbox[3])/2-p.lat)*kmPerDegree<18;
      const matched=plates.find(v=>v.id===this.moment?.photoId)||
        plates.find(v=>field && v.fields.includes(field.id))||
        plates.find(v=>date && v.dateISO===date && nearPhoto(v));
      if (matched) this.refs.append(link('Aerial photograph · '+matched.label+' · '+matched.date,'./aerial-comparison.html',
        {campaign:this.story.id,photo:matched.id}));
      else if (plates.length) this.refs.append(link('Campaign photographs','./aerial-comparison.html',{campaign:this.story.id}));
      const campaign=this.resources.fields?.campaigns[this.story.id];
      if (!field && campaign?.fields.length) this.refs.append(link('Dated airfields','./airfields.html',{campaign:this.story.id}));
    }
    destroy() {
      this.closed=true; if (this.pending) cancelAnimationFrame(this.pending);
      this.observe.disconnect(); document.removeEventListener('fullscreenchange',this.fullChange);
      this.shell.removeEventListener('keydown',this.escape); this.shell.remove();
    }
  }
  // Label positions are editorial; the pin at the end of each leader locates
  // the theatre. No wartime borders or front-line positions are implied.
  const regionPins = [
    {key:'atlantic',label:'North Atlantic',geo:[-28,48],pos:[9,122]},
    {key:'north',label:'Northern Europe',geo:[15,65],pos:[157,21]},
    {key:'west',label:'Western Europe',geo:[1.5,50],pos:[64,77]},
    {key:'reich',label:'Germany',geo:[11,51.4],pos:[191,148]},
    {key:'east',label:'Eastern Front',geo:[33.5,53.8],pos:[274,84]},
    {key:'med',label:'Mediterranean',geo:[12.3,36.8],pos:[111,212]}
  ];
  function overview(container,stories) {
    const old=widgets.get(container);
    if (old) {old.destroy();widgets.delete(container);}
    const groups = new Map((stories||[]).filter(s=>s.region).map(s=>[s.theater,s.region]));
    const board=el('div','lm-overview');
    const chart=svg('svg',{viewBox:'0 0 384 246',role:'group','aria-label':'Choose campaigns by region'});
    const px=lon=>(lon+42)*4.2, py=lat=>(74-lat)*5.35;
    chart.append(svg('image',{href:'./dist/airfield-world-land.svg',x:px(-180),y:py(90),width:360*4.2,
      height:180*5.35,preserveAspectRatio:'none','aria-hidden':'true'}));
    const included = new Set();
    for (const r of regionPins) {
      const region=groups.get(r.key);
      if (!region) continue;
      included.add(region);
      const dest=link(region,'./',{explore:'campaign',region}).href;
      const a=svg('a',{href:dest,'aria-label':'Explore '+region,tabindex:'0'});
      const [x,y]=r.pos, width=r.label.length*7+18, mx=px(r.geo[0]), my=py(r.geo[1]);
      const hx=clamp(mx,x+4,x+width-4), hy=clamp(my,y+2,y+26);
      a.append(svg('line',{x1:mx,y1:my,x2:hx,y2:hy}),svg('circle',{cx:mx,cy:my,r:4}),
        svg('rect',{x,y:y-5,width,height:39,rx:4,class:'lm-hit'}),
        svg('rect',{x,y,width,height:27,rx:4,class:'lm-region-label'}),
        svg('text',{x:x+9,y:y+18},r.label));
      chart.append(a);
    }
    board.append(chart);
    const otherRegions = [...new Set((stories||[]).map(s=>s.region).filter(Boolean))].filter(region=>!included.has(region));
    if(otherRegions.length) {
      const links=el('div','lm-refs');
      for (const region of otherRegions) links.append(link(region,'./',{explore:'campaign',region}));
      board.append(links);
    }
    container.replaceChildren(board);
  }
  window.AtlasLearningMap = {
    overview,
    render(container,story,moment) {
      let map=widgets.get(container);
      if (!map || !container.contains(map.shell)) {
        if (map) map.destroy(); map=new LearningMap(container); widgets.set(container,map);
      }
      map.show(story,moment);
      return ()=>this.destroy(container);
    },
    destroy(container) { widgets.get(container)?.destroy(); widgets.delete(container); }
  };
})();
