/* Compile the public Explorer, specialist dossiers and operation maps into dated series. */
(function () {
  'use strict';
  const atlas = window.GrandAirWarV77Campaigns;
  if (!atlas) return;
  const datasets = [window.NormandyV86Data, window.BritainV87Data].filter(Boolean);
  const supplements = window.AtlasPlaybackEvidence || {};
  const catalogue = {};
  const point = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) ? [[lat, lng]] : [];
  function sourceLinks(ids, register) {
    return (ids || []).map(id => register[id] || atlas.sources[id]).filter(Boolean)
      .map(s => ({label: s.title || s.name, href: s.url}));
  }
  function campaignMoment(c, e) {
    const query = new URLSearchParams({campaign: c.id, event: e.date, episode: e.title});
    return {
      date: e.date, title: e.title, place: e.place, points: point(e.lat, e.lng),
      note: e.summary || e.airAction || e.outcome, anchor: e.dating === 'period-anchor',
      links: sourceLinks(e.sourceIds, atlas.sources),
      record: './grand-air-war-v80.html?' + query + '#moment-detail'
    };
  }
  for (const c of atlas.campaigns) {
    const series = [{id: 'campaign', name: 'Campaign chronology', kind: 'campaign',
      frames: c.moments.map(e => campaignMoment(c, e)).sort((a, b) => a.date.localeCompare(b.date))}];
    const detailSeries = new Map();
    for (const e of supplements[c.id] || []) {
      const label = e.series || 'Detailed dossier chronology';
      if (!detailSeries.has(label)) {
        const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        detailSeries.set(label, {id: 'dossier-' + slug, name: label, kind: 'dossier', frames: []});
      }
      detailSeries.get(label).frames.push({
        date: e.date, title: e.title, place: e.place, points: point(e.lat, e.lng),
        note: e.note, anchor: !!e.anchor, period: e.period, record: e.record || e.sourceUrl, time: e.time,
        links: [{label: e.sourceLabel || 'Dossier evidence', href: e.sourceUrl},
          ...(e.geoUrl ? [{label: e.geoLabel || 'Locality source', href: e.geoUrl}] : [])]
      });
    }
    for (const item of detailSeries.values()) {
      item.frames.sort((a, b) => a.date.localeCompare(b.date));
      series.push(item);
    }
    for (const dataset of datasets.filter(d => d.campaign === c.id)) {
      for (const op of dataset.operations) {
        const frames = op.snapshots.map((s, i) => {
          const places = s.points.map(key => dataset.places[key]);
          const links = sourceLinks([s.source], dataset.sources);
          if (links.length && s.page) links[0].label += ' · ' + s.page;
          return {date: s.date, title: s.title, note: s.text, anchor: false,
            pointKeys: s.points, points: places.map(p => p.slice(1)), place: places.map(p => p[0]).join(' · '),
            record: './grand-air-war-v80.html#operation=' + op.id + '&step=' + i, links};
        });
        series.push({id: op.id, name: op.name, kind: 'operation', frames});
      }
    }
    catalogue[c.id] = series;
  }
  window.AtlasPlaybackCatalogue = catalogue;
})();
