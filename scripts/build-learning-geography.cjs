/* Refresh the self-hosted cartography from the four Natural Earth v5.1.2
 * GeoJSON layers in the supplied directory (see learning-map-geography.md). */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const input = process.argv[2];
if (!input) throw new Error('Supply the directory containing the Natural Earth GeoJSON sources.');
const read = name => JSON.parse(fs.readFileSync(path.join(input, name + '.geojson'), 'utf8')).features;
const output = path.join(root, 'dist/assets/learning-map');
fs.mkdirSync(output, { recursive: true });

function bounds(points) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  }
  return box;
}
function overlaps(a, b) { return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]; }
function inside([x, y], [w, s, e, n]) { return x >= w && x <= e && y >= s && y <= n; }
function reduceLine(points, tolerance) {
  if (points.length < 3) return points;
  const start = points[0], end = points.at(-1), dx = end[0] - start[0], dy = end[1] - start[1];
  const length = dx * dx + dy * dy;
  let distance = tolerance * tolerance, split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const t = length ? Math.max(0, Math.min(1, ((x - start[0]) * dx + (y - start[1]) * dy) / length)) : 0;
    const d = (x - start[0] - t * dx) ** 2 + (y - start[1] - t * dy) ** 2;
    if (d > distance) { distance = d; split = i; }
  }
  if (!split) return [start, end];
  return reduceLine(points.slice(0, split + 1), tolerance).slice(0, -1)
    .concat(reduceLine(points.slice(split), tolerance));
}
function clipRing(ring, box) {
  let points = ring;
  for (const [axis, edge, side] of [[0,box[0],1],[0,box[2],-1],[1,box[1],1],[1,box[3],-1]]) {
    if (!points.length) break;
    const next = [];
    let a = points.at(-1), aInside = side * (a[axis] - edge) >= 0;
    for (const b of points) {
      const bInside = side * (b[axis] - edge) >= 0;
      if (aInside !== bInside) {
        const t = (edge - a[axis]) / (b[axis] - a[axis]);
        const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        p[axis] = edge;
        next.push(p);
      }
      if (bInside) next.push(b);
      a = b; aInside = bInside;
    }
    points = next;
  }
  return points;
}
const coord = n => Number(n.toFixed(3));
function linePath(points) {
  return 'M' + points.map(p => coord(p[0]) + ',' + coord(p[1])).join('L');
}
const theatre = [-80, 10, 70, 85];
const polygons = (features, tolerance) => features.flatMap(f => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return polys.map(p => ({ box: bounds(p[0]), rings: p.map(r => reduceLine(r, tolerance)) }))
    .filter(p => overlaps(p.box, theatre));
});
const land = polygons(read('land'), 0.008);
const lakes = polygons(read('lakes').filter(f => /lake/i.test(f.properties.featurecla) &&
  !f.properties.dam_name && !/reservoir/i.test(f.properties.name || '') &&
  (f.properties.year <= 0 || f.properties.year <= 1935)), 0.008);
const riverLines = read('rivers_lake_centerlines').filter(f => f.properties.featurecla === 'River')
  .flatMap(f => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates)
    .map(line => ({box: bounds(line), points: reduceLine(line, 0.006),
      name: f.properties.name_en || f.properties.name, rank: f.properties.scalerank})))
  .filter(r => overlaps(r.box, theatre));
// Only cities attested in the period are selected for the reference layer.
// Period names are used where the modern gazetteer differs.
const labels = new Map(
  ('Amsterdam Antwerpen Archangel Athens Barcelona Bayeux Belfast Belgrade Bergen Berlin Bordeaux Brest ' +
  'Bremen Brussels Bucharest Budapest Caen Cairo Catania Cherbourg Cologne Copenhagen Cork Dresden Dublin ' +
  'Dunkirk Edinburgh Essen Frankfurt Gibraltar Glasgow Hamburg Helsinki Kyiv Kraków Kursk Le_Havre Leeds ' +
  'Leningrad Lille Lisbon Liverpool London Madrid Marseille Milan Minsk Moscow Munich Murmansk Naples Narvik ' +
  'Newcastle Oslo Palermo Paris Plymouth Portsmouth Prague Rennes Riga Rotterdam Rome Rouen Sevastopol ' +
  'Southampton Stalingrad Stockholm Strasbourg Tallinn Tartu Trondheim Tunis Valletta Vienna Vilnius Warsaw ' +
  'Zurich Oran Algiers Alexandria Casablanca Tripoli Seville Leipzig Lübeck Magdeburg Aachen Kiel Rostock ' +
  'Nürnberg Karlsruhe Mannheim Stuttgart Berlin Reims Amiens Orléans Toulon Lorient Toulon Rotterdam ' +
  'Gomel Kharkiv Odesa Danzig Breslau Königsberg Gdynia Turku Tampere Budapest Malta Reykjavík Halifax ' +
  'Scapa_Flow Tromsø Kirkenes Wick Dover Calais Messina Naples Palermo Genoa Bastia Cagliari Madrid ' +
  'Seine Belfast Inverness Birmingham Coventry Canterbury Utrecht Eindhoven Leiden Antwerp Arnhem Nijmegen ' +
  'Wrocław Volgograd St._Petersburg Gdańsk Kaliningrad København Zürich Antwerpen')
    .split(/\s+/).filter(Boolean).map(s => s.replaceAll('_',' ')).map(s => [s,s]));
for (const [now, then] of [['St. Petersburg','Leningrad'],['Volgograd','Stalingrad'],['Kaliningrad','Königsberg'],
  ['Gdańsk','Danzig'],['Wrocław','Breslau'],['Antwerpen','Antwerp'],['København','Copenhagen']]) labels.set(now,then);
const towns = read('populated_places_simple').flatMap(f => {
  const [lon,lat] = f.geometry.coordinates, key = f.properties.name.replace(/\s+/g,' ').trim();
  return labels.has(key) && inside([lon,lat], theatre) ? [[labels.get(key),coord(lon),coord(lat),f.properties.scalerank]] : [];
});
// Tiles keep pan and zoom inexpensive: only visible geography is parsed by SVG.
const tileSize = 10, tiles = [];
function shapes(layer, box) {
  return layer.filter(p => overlaps(p.box,box)).map(p => p.rings.map(r => clipRing(r,box))
    .filter(r => r.length >= 3).map(r => linePath(r)+'Z').join('')).filter(Boolean).join('');
}
for (let w = theatre[0]; w < theatre[2]; w += tileSize) {
  for (let s = theatre[1]; s < theatre[3]; s += tileSize) {
    const box = [w,s,w+tileSize,Math.min(s+tileSize,theatre[3])];
    tiles.push({box, land:shapes(land,box), lakes:shapes(lakes,box)});
  }
}
const rivers = riverLines.map(r => ({
  box:r.box.map(coord), path:linePath(r.points), name:r.name, rank:r.rank,
  labels:[.5,.25,.75,.1,.9,.03,.97].map(f=>r.points[Math.floor((r.points.length-1)*f)].map(coord))
}));
const orne = read('orne').find(f=>f.properties.CdEntiteHydrographique==='I2--0200');
if (!orne || orne.geometry.type!=='LineString') throw new Error('Expected the SANDRE Orne river line.');
const lowerOrne=orne.geometry.coordinates.filter(p => p[1]>=49.04);
const orneLabel=lowerOrne.reduce((best,p)=>Math.abs(p[1]-49.21)<Math.abs(best[1]-49.21)?p:best);
rivers.push({box:bounds(lowerOrne).map(coord),path:linePath(reduceLine(lowerOrne,.0006)),
  name:'Orne',rank:4,labels:[orneLabel.map(coord)]});
// Divide the detailed geometry into regional responses so a phone visiting
// Malta need not download the fjords, Great Lakes and Arctic coastline.
const sectors = [];
for (let w = theatre[0]; w < theatre[2]; w += 30) {
  for (let s = theatre[1]; s < theatre[3]; s += 20) {
    const box = [w,s,Math.min(w+30,theatre[2]),Math.min(s+20,theatre[3])];
    const subset = tiles.filter(t => t.box[0]>=w && t.box[0]<box[2] && t.box[1]>=s && t.box[1]<box[3]);
    const id = 'sector-' + (w + 180) + '-' + s;
    const water = rivers.flatMap((river,index) => overlaps(river.box,box) ? [{...river,id:index}] : []);
    fs.writeFileSync(path.join(output,id+'.json'),JSON.stringify({tiles:subset,rivers:water})+'\n');
    sectors.push({box,id});
  }
}
const data = { sourceVersion:'Natural Earth 5.1.2', sectors, towns };
fs.writeFileSync(path.join(output, 'physical.json'), JSON.stringify(data) + '\n');

global.window = {};
require(path.join(root, 'dist/grand-air-war-v77-campaigns.js'));
require(path.join(root, 'dist/campaign-expansion-data.js'));
require(path.join(root, 'dist/aerial-comparison-data.js'));
const centers = Object.fromEntries([...window.GrandAirWarV77Campaigns.campaigns.map(c =>
  [c.id,[c.focus.lng,c.focus.lat,Math.max(230,c.focus.radiusKm*2.7)]]),
  ...window.AtlasExpansion.campaigns.map(c => [c.id,[c.lng,c.lat,c.id==='atlantic'?4300:800]])]);
const plates = window.AtlasAerialPhotos.plates.map(({id,label,date,dateISO,campaigns,fields,bbox}) =>
  ({id,label,date,dateISO,campaigns,fields,bbox}));
fs.writeFileSync(path.join(output,'context.json'), JSON.stringify({centers,plates})+'\n');
