/* Playback uses documented dates. The map extent is set once for the sequence. */
(function () {
  'use strict';
  const app = window.GrandAirWarV77;
  const catalogue = window.AtlasPlaybackCatalogue;
  const $ = id => document.getElementById(id);
  const panel = $('campaign-playback');
  if (!panel || !catalogue || !app) return;
  const tracks = $('playback-series'), moments = $('playback-moment');
  const play = $('playback-play'), previous = $('playback-prev'), next = $('playback-next');
  const formatter = new Intl.DateTimeFormat('en-GB', {timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'});
  const dateLabel = f => f.period || formatter.format(new Date(f.date + 'T12:00:00Z'));
  let campaignId, series, index = 0, active = false, writing = false, timer = null;
  let previousMapOptions = null;

  function linkForMoment() {
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set('campaign', campaignId);
    url.searchParams.set('playback', series.id);
    url.searchParams.set('moment', index + 1);
    const chapter = window.AtlasReading?.params?.fromChapter;
    if (chapter) url.searchParams.set('fromChapter', chapter);
    url.hash = 'campaign-playback';
    return url.href;
  }
  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    $('playback-frame').setAttribute('aria-live', 'polite');
    play.textContent = series && index === series.frames.length - 1 && index > 0 ? 'Replay' : 'Play';
  }
  function leave() {
    stop();
    active = false;
    panel.open = false;
    if (previousMapOptions) {
      const map = app.map();
      map.setMinZoom(previousMapOptions.minZoom);
      map.setMaxBounds(previousMapOptions.maxBounds);
      previousMapOptions = null;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.has('playback')) {
      url.searchParams.delete('playback');
      url.searchParams.delete('moment');
      if (url.hash === '#campaign-playback') url.hash = '';
      window.history.replaceState(window.history.state, '', url.href);
    }
    app.syncMapLinks(app.selected(), window.AtlasNormandyOperations?.current()?.operation);
  }
  // Existing explorer navigation retains its normal map and timeline behaviour.
  function navigate() {
    if (writing) return;
    if (active) leave();
    queueMicrotask(sync);
  }
  function chooseSeries(id) {
    const available = catalogue[campaignId];
    series = available.find(t => t.id === id) ||
      (id === 'dossier' && available.find(t => t.kind === 'dossier')) || available[0];
    tracks.value = series.id;
    moments.replaceChildren(...series.frames.map((f, i) =>
      new Option(dateLabel(f) + (f.anchor && !f.period ? ' (period context)' : '') + ' · ' + f.title, i)));
    index = 0;
  }
  function sync() {
    if (writing) return;
    const selected = app.selected();
    if (active && selected !== campaignId) leave();
    const available = catalogue[selected];
    panel.hidden = !available;
    if (!available) { campaignId = null; series = null; return; }
    const op = window.AtlasNormandyOperations?.current();
    if (selected !== campaignId) {
      campaignId = selected;
      tracks.replaceChildren(...available.map(t => new Option(t.name + ' (' + t.frames.length + ')', t.id)));
      chooseSeries(op?.operation || 'campaign');
    } else if (!active && series.id !== (op?.operation || 'campaign')) {
      chooseSeries(op?.operation || 'campaign');
    }
    if (!active && op && series.id === op.operation) index = op.step;
    const name = app.campaigns.find(c => c.id === selected).name;
    $('playback-caption').textContent = name + ' · ' + available.length + (available.length === 1 ? ' sequence' : ' sequences');
  }
  function fitSeries() {
    const map = app.map(), L = window.L;
    const points = series.frames.flatMap(frame => frame.points);
    if (map && L) {
      map.stop();
      map.invalidateSize({pan: false});
      if (points.length) {
        if (!previousMapOptions) previousMapOptions = {minZoom: map.getMinZoom(), maxBounds: map.options.maxBounds};
        // Atlantic ports reach Freetown and a full convoy region can exceed a zoom-3 phone viewport.
        const bounds = L.latLngBounds(points).pad(.16);
        const permitted = previousMapOptions.maxBounds;
        map.setMaxBounds(L.latLngBounds(permitted.getSouthWest(), permitted.getNorthEast()).extend(bounds));
        map.setMinZoom(Math.min(previousMapOptions.minZoom, 2));
        map.fitBounds(bounds, {maxZoom: 9, padding: [24, 28], animate: false});
      } else {
        const c = app.campaigns.find(c => c.id === campaignId);
        map.setView([c.focus.lat, c.focus.lng], 6, {animate: false});
      }
    }
  }
  function show(position, fit) {
    const previousFrame = fit ? null : series.frames[index];
    index = Math.max(0, Math.min(series.frames.length - 1, position));
    const f = series.frames[index];
    moments.value = String(index);
    writing = true;
    try {
      if (series.kind === 'operation') {
        window.AtlasNormandyOperations.choose(series.id, index, {fit: false, share: false});
      } else if (series.kind === 'campaign') {
        app.chooseMoment(campaignId, f.date, ...f.points[0], f.title, false, false);
      } else {
        app.choose(campaignId, false);
        app.setMonth(f.date.slice(0, 7));
      }
      if (fit) fitSeries();
      app.refreshMap();
    } finally { writing = false; }
    if (series.kind === 'operation') {
      const earlier = new Set(previousFrame?.pointKeys || []);
      for (const marker of document.querySelectorAll('#campaign-map .operation-place[data-place]')) {
        if (!earlier.has(marker.dataset.place)) marker.classList.add('playback-arrived');
      }
    } else if (f.points.some(p => !previousFrame?.points.some(q => q[0] === p[0] && q[1] === p[1]))) {
      document.querySelector('#campaign-map .playback-place')?.classList.add('arrived');
    }
    const count = series.frames.length;
    previous.disabled = index === 0;
    next.disabled = index === count - 1;
    play.disabled = count <= 1;
    if (timer === null || index === count - 1) stop();
    const place = f.place || (f.points.length ? '' : 'Location unrecorded');
    const timing = dateLabel(f) + (f.anchor ? ' · period context' : '') + (f.time ? ' · ' + f.time : '');
    $('playback-dateline').textContent = [timing, place, (index + 1) + ' of ' + count].filter(Boolean).join(' · ');
    $('playback-title').textContent = f.title;
    $('playback-note').textContent = f.note || '';
    $('playback-record').href = f.record;
    const permalink = linkForMoment();
    $('playback-permalink').href = permalink;
    window.history.replaceState(window.history.state, '', permalink);
    app.syncMapLinks(campaignId, series.kind === 'operation' ? series.id : undefined);
    const sources = $('playback-sources');
    sources.hidden = !f.links.length;
    sources.querySelector('ul').replaceChildren(...f.links.map(s => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = s.href; a.textContent = s.label; li.append(a); return li;
    }));
  }
  function enter(position = index) {
    if (!series) return;
    stop();
    active = true;
    panel.open = true;
    show(position, true);
  }
  function draw(state) {
    if (!active || state.selected !== campaignId || series.kind === 'operation') return false;
    const frame = series.frames[index], L = window.L;
    $('map-heading').textContent = dateLabel(frame) + ' · ' + frame.title;
    $('map-legend').textContent = frame.points.length ? 'Gold marker · approximate documented locality' : 'This record has no mapped position.';
    $('map-source-note').textContent = frame.anchor ? 'Representative date for the period described.' : 'The sequence advances between documented moments.';
    for (const xy of frame.points) {
      const icon = L.divIcon({className: 'gaw-icon', html: '<span class="playback-place"></span>', iconSize: [20, 20], iconAnchor: [10, 10]});
      const marker = L.marker(xy, {icon, title: frame.place || frame.title});
      const label = document.createElement('span');
      label.textContent = frame.place || frame.title;
      marker.bindTooltip(label);
      const record = document.createElement('a');
      record.href = frame.record; record.textContent = frame.title;
      marker.bindPopup(record);
      state.mapMarkers.addLayer(marker);
    }
    return true;
  }
  panel.addEventListener('toggle', () => {
    if (panel.open && !active) enter();
    if (!panel.open && active) {
      leave(); sync(); app.refreshMap();
    }
  });
  tracks.addEventListener('change', () => { stop(); chooseSeries(tracks.value); show(0, true); });
  moments.addEventListener('change', () => { stop(); show(moments.selectedIndex, false); });
  previous.addEventListener('click', () => { stop(); show(index - 1, false); });
  next.addEventListener('click', () => { stop(); show(index + 1, false); });
  play.addEventListener('click', () => {
    if (timer !== null) { stop(); return; }
    if (index === series.frames.length - 1) show(0, false);
    $('playback-frame').setAttribute('aria-live', 'off');
    timer = setInterval(() => show(index + 1, false), 4500);
    play.textContent = 'Pause';
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
  function position(campaign, operation) {
    if (!active || campaign !== campaignId || (series.kind === 'operation' ? series.id !== operation : operation)) return null;
    return {series: series.id, moment: index + 1};
  }
  window.AtlasPlayback = {draw, navigate, sync, position};
  function init() {
    sync();
    const query = new URLSearchParams(location.search);
    if (!series || !query.has('playback') || query.get('campaign') !== campaignId) return;
    chooseSeries(query.get('playback'));
    const number = Number(query.get('moment'));
    const jump = location.hash === '#campaign-playback';
    enter(Number.isSafeInteger(number) && number > 0 ? number - 1 : 0);
    if (jump) panel.scrollIntoView({block: 'start', behavior: 'instant'});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
