/* Register of reported names with an independently identified town. */
(function () {
  'use strict';
  function indexPlaces(places) {
    const index = new Map();
    for (const p of places) for (const label of p.labels) index.set(label, p);
    return index;
  }
  function locations(record, index) {
    const labels = [...(record.localities || [])];
    if (record.kind === 'raid') labels.push(record.name);
    const positions = new Map();
    for (const label of labels) {
      const p = index.get(label);
      if (p) { positions.set(p.id, p); continue; }
      // Two aircraft-loss reports print coordinates directly in their locality field.
      const xy = /^(\d{1,2})°(\d{2})′([NS]), (\d{1,3})°(\d{2})′([EW])$/.exec(label);
      if (xy && +xy[2] < 60 && +xy[5] < 60) {
        const lat = (+xy[1] + +xy[2] / 60) * (xy[3] === 'N' ? 1 : -1);
        const lng = (+xy[4] + +xy[5] / 60) * (xy[6] === 'E' ? 1 : -1);
        if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) positions.set(label, {town: label, lat, lng, reported: true});
      }
    }
    return [...positions.values()];
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {indexPlaces, locations};
    return;
  }
  const registerUrl = new URL('../research/transcriptions/operations-1944-places.json', document.currentScript.src);
  const landUrl = new URL('./airfield-world-land.svg', document.currentScript.src);
  let register, previousFilter, bounds;
  const tokens = new WeakMap();
  function load() {
    if (!register) register = fetch(registerUrl).then(response => {
      if (!response.ok) throw Error('Place register unavailable');
      return response.json();
    }).then(data => indexPlaces(data.places)).catch(error => { register = null; throw error; });
    return register;
  }
  function viewBox(filtered, index) {
    let west = 180, east = -180, south = 90, north = -90;
    for (const record of filtered) for (const p of locations(record, index)) {
      west = Math.min(west, p.lng); east = Math.max(east, p.lng);
      south = Math.min(south, p.lat); north = Math.max(north, p.lat);
    }
    const width = Math.max(12, (east - west) * 1.15), height = Math.max(6, (north - south) * 1.22);
    return [180 + (west + east - width) / 2, 90 - (north + south + height) / 2, width, height];
  }
  function svgNode(name, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [k,v] of Object.entries(attributes)) node.setAttribute(k, v);
    return node;
  }
  async function draw(container, record, filtered) {
    const token = {};
    tokens.set(container, token);
    container.replaceChildren();
    if (!record) return;
    try {
      const index = await load();
      if (tokens.get(container) !== token) return;
      const points = locations(record, index);
      if (!points.length) {
        container.textContent = 'No mapped locality for this record.';
        return;
      }
      if (filtered !== previousFilter) {
        bounds = viewBox(filtered, index); previousFilter = filtered;
      }
      const figure = document.createElement('figure');
      const svg = svgNode('svg', {viewBox: bounds.join(' '), role: 'img',
        'aria-label': 'Approximate location of ' + points.map(p => p.town).join(', ')});
      svg.append(svgNode('image', {href: landUrl.href, x: 0, y: 0, width: 360, height: 180}));
      const radius = Math.max(bounds[2] / 120, bounds[3] / 46);
      for (const p of points) {
        const dot = svgNode('circle', {cx: p.lng + 180, cy: 90 - p.lat, r: radius, fill: '#e5ae44', stroke: '#273329',
          'stroke-width': radius / 2});
        const title = svgNode('title', {}); title.textContent = p.town; dot.append(title); svg.append(dot);
      }
      const caption = document.createElement('figcaption');
      caption.append(points.some(p => p.reported) ? 'Coordinates in the source · ' :
        'Reported town ' + (points.length === 1 ? 'vicinity' : 'vicinities') + ' · ');
      points.forEach((p, i) => {
        if (i) caption.append(', ');
        if (p.reported) { caption.append(p.town); return; }
        const link = document.createElement('a');
        link.href = 'https://www.geonames.org/' + p.id + '/'; link.textContent = p.town; caption.append(link);
      });
      const credits = document.createElement('small');
      const attribution = document.createElement('a');
      attribution.href = 'https://creativecommons.org/licenses/by/4.0/'; attribution.textContent = 'CC BY 4.0';
      const coast = document.createElement('a');
      coast.href = 'https://www.naturalearthdata.com/'; coast.textContent = 'Natural Earth';
      if (points.some(p => !p.reported)) credits.append('GeoNames towns rounded to 0.1° (', attribution, '). ');
      credits.append('Coastline from ', coast, '.');
      caption.append(credits); figure.append(svg, caption); container.append(figure);
    } catch {
      if (tokens.get(container) === token) container.textContent = 'The locality map could not be loaded.';
    }
  }
  window.AtlasArchivePlaces = {draw};
})();
