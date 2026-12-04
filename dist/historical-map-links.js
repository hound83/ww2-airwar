/* The playback position travels with the selected campaign or operation across the three map views. */
window.AtlasMapLinks = (() => {
  'use strict';
  function copy(source, target, keys) {
    for (const key of keys) {
      const value = source.get(key);
      if (value) target.set(key, value);
    }
  }
  function explorer(params, base) {
    const url = new URL('./grand-air-war-v80.html', base);
    copy(params, url.searchParams, ['campaign', 'fromChapter']);
    const series = params.get('playback') || params.get('operation');
    if (series) {
      url.searchParams.set('playback', series);
      copy(params, url.searchParams, ['moment']);
      url.hash = 'campaign-playback';
    } else if (params.get('campaign')) {
      url.hash = 'campaign-dossier';
    }
    return url;
  }
  const scopeKeys = ['campaign', 'operation', 'field', 'playback', 'moment', 'from', 'to', 'fromChapter'];
  return {copy, explorer, scopeKeys};
})();
