/* Reported towns, printed coordinates and airfields identified by original worksheet row. */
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
  function mappedLocations(record, index, fieldIndex) {
    const fields = (fieldIndex?.[record.id] || []).map(field => ({...field, town: field.name, airfield: true}));
    const localities = locations(record, index).filter(place =>
      !fields.some(field => field.lat === place.lat && field.lng === place.lng));
    return [...localities, ...fields];
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {indexPlaces, locations, mappedLocations};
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
    for (const record of filtered) for (const p of mappedLocations(record, index, window.AtlasArchiveAirfields)) {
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
      const points = mappedLocations(record, index, window.AtlasArchiveAirfields);
      if (!points.length) {
        container.textContent = 'No mapped locality for this record.';
        return 0;
      }
      if (filtered !== previousFilter) {
        bounds = viewBox(filtered, index); previousFilter = filtered;
      }
      const figure = document.createElement('figure');
      const svg = svgNode('svg', {viewBox: bounds.join(' '), role: 'img',
        'aria-label': 'Source locations for this record: ' + points.map(p => p.town).join(', ')});
      svg.append(svgNode('image', {href: landUrl.href, x: 0, y: 0, width: 360, height: 180}));
      const radius = Math.max(bounds[2] / 120, bounds[3] / 46);
      for (const p of points) {
        const x = p.lng + 180, y = 90 - p.lat;
        const mark = p.airfield ? svgNode('path', {
          d: 'M ' + x + ' ' + (y - radius) + ' l ' + radius + ' ' + radius + ' l ' + -radius + ' ' + radius +
            ' l ' + -radius + ' ' + -radius + ' Z', fill: '#fff2c4', 'data-point-type': 'airfield', 'data-field': p.id
        }) : svgNode('circle', {cx: x, cy: y, r: radius, fill: '#e5ae44', 'data-point-type': p.reported ? 'source-coordinate' : 'town'});
        mark.setAttribute('stroke', '#273329');
        mark.setAttribute('stroke-width', radius / 2);
        const title = svgNode('title', {});
        title.textContent = p.airfield ? 'Airfield recorded on the worksheet · ' + p.town : p.town;
        mark.append(title); svg.append(mark);
      }
      const caption = document.createElement('figcaption');
      const towns = points.filter(p => !p.airfield && !p.reported);
      const reported = points.filter(p => p.reported);
      const fields = points.filter(p => p.airfield);
      function addGroup(label, places) {
        if (!places.length) return;
        const line = document.createElement('div');
        line.append(label + ' · ');
        places.forEach((p, i) => {
          if (i) line.append(', ');
          if (p.reported) { line.append(p.town); return; }
          const link = document.createElement('a');
          link.href = p.airfield ? p.geoSource : 'https://www.geonames.org/' + p.id + '/';
          if (p.airfield) link.title = p.geoLocator;
          link.textContent = p.town; line.append(link);
        });
        caption.append(line);
      }
      addGroup(towns.length === 1 ? 'Reported town vicinity' : 'Reported town vicinities', towns);
      addGroup('Coordinates in the source', reported);
      addGroup(fields.length === 1 ? 'Airfield recorded on the worksheet' : 'Airfields recorded on the worksheet', fields);
      const credits = document.createElement('small');
      const attribution = document.createElement('a');
      attribution.href = 'https://creativecommons.org/licenses/by/4.0/'; attribution.textContent = 'CC BY 4.0';
      const coast = document.createElement('a');
      coast.href = 'https://www.naturalearthdata.com/'; coast.textContent = 'Natural Earth';
      if (fields.length) credits.append('Diamonds mark the airfields named as targets in the worksheet. ');
      if (towns.length) credits.append('GeoNames towns rounded to 0.1° (', attribution, '). ');
      credits.append('Coastline from ', coast, '.');
      caption.append(credits); figure.append(svg, caption); container.append(figure);
      return points.length;
    } catch {
      if (tokens.get(container) === token) container.textContent = 'The locality map could not be loaded.';
    }
  }
  window.AtlasArchivePlaces = {draw};
})();
