(function () {
  'use strict';
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  function sourceLink(ref) {
    const a=make('a',ref.title || ref.name);
    a.href=ref.url; return a;
  }
  function show(container, series) {
    container.replaceChildren();
    const title=make('h3',series.title);
    const note=make('p',series.meaning);
    const caption=make('p',series.kind,'balance-unit');
    const bars=make('ul',undefined,'balance-bars');
    const hasFlow=series.points[0].opening!==undefined;
    const plotted=hasFlow ? [{label:'Opening · '+series.points[0].label,value:series.points[0].opening},...series.points.map(p=>({label:'Close · '+p.label,value:p.value}))] : series.points;
    const max=Math.max(1,...plotted.map(p=>p.value));
    for (const point of plotted) {
      const li=make('li'), label=make('span',point.label), value=make('strong',(point.approximate?'≈ ':'')+point.value.toLocaleString('en'));
      const track=make('span',undefined,'balance-track'), fill=make('span',undefined,'balance-fill');
      fill.style.width=(100*point.value/max)+'%'; track.setAttribute('aria-hidden','true'); track.append(fill); li.append(label,track,value); bars.append(li);
    }
    const details=make('details'); details.append(make('summary',hasFlow?'Movements, scope and source':'Scope and source'),make('p',series.limit));
    if(hasFlow){
      for(const point of series.points){
        const f=point.flows;
        const line=make('p'); line.append(make('strong',point.label+' · '));
        line.append('Received '+point.received+' ('+f.newAircraft+' new, '+f.fromRepair+' from repair, '+f.transferIn+' transferred in). Removed '+point.removed+' ('+f.combat+' enemy action, '+f.other+' other losses, '+f.toRepair+' to overhaul, '+f.transferOut+' transferred out).');
        details.append(line);
      }
    }
    const p=make('p',series.locator+' '); p.append(sourceLink(series.source)); details.append(p);
    if(series.extraSource){const p=make('p',series.extraSource.locator+' ');p.append(sourceLink(series.extraSource));details.append(p);}
    container.append(title,note,caption,bars,details);
  }
  function render(container,id){
    if(!container) return false;
    container.replaceChildren();
    const series=window.AtlasBalanceCharts?.[id];
    if(!series?.length) return false;
    const box=make('section',undefined,'learning-balance-chart'),content=make('div');
    if(series.length>1){
      const label=make('label','Formation '),select=make('select');
      series.forEach((s,i)=>{const option=make('option',s.title);option.value=i;select.append(option);});
      select.addEventListener('change',()=>show(content,series[Number(select.value)]));
      label.append(select);box.append(label);
    }
    show(content,series[0]);box.append(content);container.append(box);return true;
  }
  window.AtlasBalanceChart={render};
})();
