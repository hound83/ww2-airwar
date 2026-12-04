(() => {
  "use strict";
  const {plates} = window.AtlasAerialPhotos;
  const byId = id => document.getElementById(id);
  const scopeKeys = {campaign:"campaigns", operation:"operations", field:"fields"};
  const labels = {marketgarden:"Market Garden", dday:"D-Day", finland:"Finland", bodenplatte:"Bodenplatte"};
  const name = id => labels[id] || id.replaceAll("-", " ").replace(/^./, c => c.toUpperCase());
  const frame = byId("frame");
  const input = byId("curtain");
  let dragging = false;

  function setSplit(value) {
    const split = Math.max(0, Math.min(100, Math.round(value)));
    input.value = split;
    byId("curtain-value").textContent = split + "%";
    frame.style.setProperty("--split", split + "%");
    byId("photo-label").hidden = split < 23;
    byId("map-label").hidden = split > 77;
  }

  function archiveLink(id, label, url) {
    const node = document.createElement("a");
    node.href = url;
    node.textContent = label;
    byId(id).replaceChildren(node);
  }

  function sourceImage(id, src, alt) {
    const img = byId(id);
    img.alt = alt;
    img.src = src;
  }

  function landmarkControls(plate) {
    const group = byId("landmark-choices");
    const pin = byId("landmark-pin");
    const [west,south,east,north] = plate.bbox;
    const projectY = latitude => Math.log(Math.tan(Math.PI/4 + latitude * Math.PI/360));
    pin.hidden = true;
    const landmarks = (plate.landmarks || []).filter(p => p.lon >= west && p.lon <= east && p.lat >= south && p.lat <= north);
    group.hidden = landmarks.length === 0;
    group.replaceChildren();
    for (const point of landmarks) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = point.name;
      button.setAttribute("aria-pressed","false");
      button.addEventListener("click", () => {
        const enable = button.getAttribute("aria-pressed") !== "true";
        for (const sibling of group.children) sibling.setAttribute("aria-pressed","false");
        button.setAttribute("aria-pressed",String(enable));
        pin.hidden = !enable;
        pin.style.left = (point.lon-west)/(east-west)*100 + "%";
        pin.style.top = (projectY(north)-projectY(point.lat))/(projectY(north)-projectY(south))*100 + "%";
      });
      group.append(button);
    }
  }

  function show(plate) {
    byId("plate").value = plate.id;
    byId("plate-title").textContent = plate.label;
    byId("context").textContent = plate.context;
    byId("photo-label").textContent = "Photograph · " + plate.date;
    byId("map-label").textContent = plate.mapLabel;
    byId("alignment").textContent = plate.method;
    byId("landmarks").textContent = plate.features;
    landmarkControls(plate);
    archiveLink("photo-source", plate.source, plate.catalogue);
    archiveLink("map-source", plate.reference, plate.referenceUrl);
    byId("rights").textContent = plate.license;
    if (plate.licenseUrl) {
      const link = document.createElement("a");
      link.href = plate.licenseUrl;
      link.textContent = "Terms";
      byId("rights").append(" · ",link);
    }
    const extraSources = byId("additional-sources");
    extraSources.replaceChildren(...(plate.extraSources || []).map(([title,url]) => {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.textContent = title;
      link.href = url;
      row.append(link);
      return row;
    }));
    extraSources.hidden = extraSources.childElementCount === 0;
    byId("image-error").hidden = true;
    sourceImage("photo-img", plate.image, plate.alt);
    sourceImage("map-img", plate.map, plate.reference);
    setSplit(50);
  }

  function renderFromURL() {
    const params = new URLSearchParams(location.search);
    const scope = Object.keys(scopeKeys).filter(key => params.get(key));
    const requested = params.get("photo");
    const options = plates.filter(p => scope.every(key => p[scopeKeys[key]].includes(params.get(key))));
    const selected = requested ? options.find(p => p.id === requested) : options[0];
    const field = params.get("field");
    const links = window.AtlasMapLinks;
    const coverage = new URL("./map-coverage.html", location.href);
    links.copy(params, coverage.searchParams, links.scopeKeys);
    const campaign = params.get("campaign") || selected?.campaigns[0];
    const context = new URLSearchParams(coverage.search);
    if (campaign) context.set("campaign", campaign);
    const site = field ? new URL("./airfields.html", location.href) : links.explorer(context, location.href);
    if (field) links.copy(context, site.searchParams, links.scopeKeys);
    byId("atlas-back").textContent = field ? "Airfield comparison" : "Campaign Explorer";
    for (const id of ["all-photos", "other-photos"]) {
      const all = new URL("./aerial-comparison.html", location.href);
      links.copy(params, all.searchParams, ["fromChapter"]);
      byId(id).href = all.href;
    }
    byId("atlas-back").href = site.href;
    byId("coverage-link").href = coverage.href;
    byId("comparison").hidden = !selected;
    byId("gap").hidden = Boolean(selected);
    if (!selected) {
      const label = scope.length ? name(params.get(scope[scope.length - 1])) : "this selection";
      byId("gap-title").textContent = requested && !options.some(p => p.id === requested)
        ? "Photograph unavailable for " + label : "No aligned photograph for " + label;
      byId("gap-text").textContent = "The Atlas has no published, map-aligned photograph matching this selection. The coverage register records the available evidence.";
      const related = campaign && (scope.length > 1 || requested) && plates.some(p => p.campaigns.includes(campaign));
      byId("related-photos").hidden = !related;
      if (related) {
        const url = new URL("./aerial-comparison.html",location.href);
        url.searchParams.set("campaign",campaign);
        links.copy(params,url.searchParams,["fromChapter"]);
        byId("related-link").href = url.href;
        byId("related-link").textContent = "View photographs for the wider campaign";
      }
      return;
    }
    byId("all-photos").hidden = scope.length === 0;
    const select = byId("plate");
    select.replaceChildren(...options.map(p => new Option(p.label + " · " + p.date, p.id)));
    select.disabled = options.length === 1;
    show(selected);
  }

  byId("plate").addEventListener("change", event => {
    const url = new URL(location.href);
    url.searchParams.set("photo", event.target.value);
    history.pushState({}, "", url.href);
    renderFromURL();
  });
  input.addEventListener("input", () => setSplit(input.value));
  for (const id of ["photo-img","map-img"]) {
    byId(id).addEventListener("error", () => {byId("image-error").hidden = false;});
  }
  function pointerSplit(event) {
    const bounds = frame.getBoundingClientRect();
    if (bounds.width) setSplit((event.clientX - bounds.left) * 100 / bounds.width);
  }
  frame.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragging = true;
    frame.setPointerCapture(event.pointerId);
    pointerSplit(event);
  });
  frame.addEventListener("pointermove", event => {if (dragging && event.isPrimary) pointerSplit(event);});
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
    frame.addEventListener(type, () => {dragging = false;});
  }
  window.addEventListener("popstate", renderFromURL);
  renderFromURL();
})();
