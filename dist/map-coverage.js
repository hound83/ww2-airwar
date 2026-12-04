(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const scope = document.querySelector("#scope");
  const search = document.querySelector("#search");
  const gapsOnly = document.querySelector("#gaps-only");
  const tables = Array.from(document.querySelectorAll("section[data-kind]"));
  const count = document.querySelector("#result-count");
  function apply() {
    const term = search.value.trim().toLocaleLowerCase();
    let matches = 0;
    for (const section of tables) {
      let visible = 0;
      for (const row of section.querySelectorAll("tbody tr")) {
        const relevant = (!scope.value || scope.value === section.dataset.kind)
          && (!gapsOnly.checked || row.dataset.priority === "true")
          && (!term || row.textContent.toLocaleLowerCase().includes(term));
        row.hidden = !relevant;
        if (relevant) visible++;
      }
      section.hidden = !visible;
      matches += visible;
    }
    count.textContent = matches + " " + count.dataset.label;
  }
  for (const control of [scope, search, gapsOnly]) control.addEventListener("input", apply);
  document.querySelector("#reset").addEventListener("click", () => {
    search.value = ""; scope.value = ""; gapsOnly.checked = false; apply();
  });
  const campaign = params.get("campaign"), operation = params.get("operation"), series = params.get("playback"), field = params.get("field");
  const rowIds = [field && "field-" + field, operation && "operation-" + operation,
    campaign && series && "series-" + campaign + "-" + series, campaign && "campaign-" + campaign];
  const target = rowIds.filter(Boolean).map(id => document.getElementById(id)).find(Boolean);
  const links = window.AtlasMapLinks;
  for (const anchor of document.querySelectorAll('header nav a,tbody tr a')) {
    const url = new URL(anchor.href);
    const file = url.pathname.split('/').pop();
    if (['dekkingsrapport.html','map-coverage.html'].includes(file) && anchor.closest('header')) {
      links.copy(params, url.searchParams, links.scopeKeys);
      anchor.href = url.href;
      continue;
    }
    if (!['grand-air-war-v80.html','airfields.html','aerial-comparison.html'].includes(file)) continue;
    links.copy(params, url.searchParams, ['fromChapter']);
    // The header and the selected row are the walk back to the same selection.
    // Every other row opens its own campaign, operation or field at the beginning.
    if (target && (anchor.closest('header') || target.contains(anchor))) {
      if (file === 'grand-air-war-v80.html') {
        anchor.href = links.explorer(params, url.href).href;
        continue;
      }
      links.copy(params, url.searchParams, links.scopeKeys);
    }
    anchor.href = url.href;
  }
  apply();
  if (target) {
    target.scrollIntoView({block:"start"}); target.setAttribute("tabindex", "-1"); target.focus({preventScroll:true});
  }
})();
