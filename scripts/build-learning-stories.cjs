// Build the reader's small, standalone catalogue from the maintained campaign registers.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const register = name => JSON.parse(read('research/transcriptions/' + name + '.json'));
const context = {window: {}};
vm.runInNewContext(read('dist/grand-air-war-v77-campaigns.js'), context);
const early = context.window.GrandAirWarV77Campaigns;
const expansion = register('v12-campaigns');
const selections = register('learning-story-selections');
const chapters = register('europe-chapters');
const sources = {
  custom: selections.sources,
  balance: register('operational-balance').sources,
  malta: register('malta-air-campaign-1940-1942').sources,
  bodenplatte: register('bodenplatte-1945-01-01').sources,
  chapter: Object.fromEntries(Object.entries(chapters.sources).map(([id, [label, locator, url]]) =>
    [id, {label, locator, url}]))
};
const sites = {
  ...register('deployment-stations').stations,
  ...Object.fromEntries(register('airfield-expansion-research').fields.map(field => [field.id, field]))
};
const localities = register('playback-localities').places;
const expansionSources = register('v12-campaign-sources');
const photos = register('aerial-comparison-register');
const regions = {
  east: 'Eastern Front', west: 'Western Europe', med: 'Mediterranean and North Africa',
  reich: 'Germany and the air offensive', north: 'Northern Europe', atlantic: 'North Atlantic'
};
const formatMonth = new Intl.DateTimeFormat('en-GB', {month:'short',year:'numeric',timeZone:'UTC'});
const month = date => formatMonth.format(new Date(date + '-01T12:00:00Z'));

function uniqueSources(items) {
  const found = new Map();
  for (const item of items) {
    if (!item || !item.url) throw new Error('Unresolved source in a learning story');
    if (!found.has(item.url)) {
      found.set(item.url, {label:item.label || item.name || item.title, url:item.url,
        ...(item.locator ? {locator:item.locator} : {})});
    }
  }
  return [...found.values()];
}

function makeMoment(campaign, entry, originalEvents, originalSources) {
  const candidates = originalEvents.filter(e => e.date === entry.date &&
    (!entry.match || e.title.startsWith(entry.match)));
  if (candidates.length > 1) throw new Error('Ambiguous event: ' + campaign.id + ' ' + entry.date);
  const event = candidates[0];
  const refs = (entry.refs || []).map(ref => {
    const [set, key] = ref.split('.');
    return sources[set]?.[key];
  });
  const registerRefs = (event?.sourceIds || event?.sources || []).map(key => originalSources[key]);
  const citations = uniqueSources([...refs, ...registerRefs]);
  if (!citations.length) throw new Error('Uncited moment: ' + campaign.id + ' ' + entry.date);
  const place = entry.place || event?.place;
  const site = entry.fieldId ? sites[entry.fieldId] : localities[entry.localityId];
  if ((entry.fieldId || entry.localityId) && !site) throw new Error('Unknown mapped site: ' + entry.label);
  // A new locality must not accidentally inherit the previous campaign marker.
  const inheritPoint = event && !entry.omitCoordinates && (!entry.place || entry.place === event.place);
  const lat = site?.lat ?? entry.lat ?? (inheritPoint ? event.lat : null);
  const lon = site?.lon ?? site?.lng ?? entry.lon ?? (inheritPoint ? event.lng : null);
  const query = new URLSearchParams({campaign:campaign.id, event:entry.date});
  if (event) query.set('episode',event.title);
  const moment = {
    date:entry.date, label:entry.label, text:entry.text, place:site?.name || place,
    lat, lon, sourceLabel:citations[0].label, sourceUrl:citations[0].url, sources:citations,
    recordUrl:entry.recordUrl || './grand-air-war-v80.html?' + query + '#moment-detail'
  };
  if (entry.period) moment.period = entry.period;
  if (entry.dating || event?.dating) moment.dating = entry.dating || event.dating;
  if (moment.dating === 'period-anchor' && !moment.period) throw new Error('Reporting period missing: ' + moment.label);
  if (entry.fieldId) moment.fieldId = entry.fieldId;
  if (site) moment.geoSource = site.geoSource || site.geoUrl || site.source;
  if (entry.geoSource) moment.geoSource = entry.geoSource;
  if (entry.photoId) {
    const photo = photos.find(p => p.id === entry.photoId && p.campaigns.includes(campaign.id));
    if (!photo || photo.date !== entry.date) throw new Error('Photo and moment do not match: ' + entry.photoId);
    moment.photoId = entry.photoId;
  }
  return moment;
}

function makeStory(campaign, originalSources) {
  const selection = selections.campaigns[campaign.id];
  if (!selection || !regions[campaign.theater]) throw new Error('Missing story or region: ' + campaign.id);
  const moments = selection.moments.map(entry =>
    makeMoment(campaign, entry, campaign.moments || campaign.episodes, originalSources));
  const chapter = chapters.chapters.find(c => c.campaigns.includes(campaign.id));
  const period = month(campaign.start) + (campaign.end === campaign.start ? '' : ' – ' + month(campaign.end));
  return {
    id:campaign.id, title:campaign.name, region:regions[campaign.theater], theater:campaign.theater,
    period, start:campaign.start, end:campaign.end, question:selection.question || campaign.question,
    answer:selection.answer, moments, sources:uniqueSources(moments.flatMap(m => m.sources)),
    ...(chapter ? {chapterUrl:'./europe.html#' + chapter.id} : {}),
    recordUrl:'./grand-air-war-v80.html?campaign=' + encodeURIComponent(campaign.id) + '#campaign-dossier'
  };
}

const stories = [...early.campaigns.map(c => makeStory(c, early.sources)),
  ...expansion.map(c => makeStory(c, expansionSources))];
const data = '/* Generated by scripts/build-learning-stories.cjs. */\nwindow.AtlasLearningStories = ' +
  JSON.stringify(stories, null, 2) + ';\n';
const output = 'dist/learning-stories.js';
if (process.argv.includes('--check')) {
  if (read(output).replace(/\r\n/g, '\n') !== data) throw new Error(output + ' is stale');
} else {
  fs.writeFileSync(path.join(root, output), data);
}
