# Finding wartime aerial photographs for the atlas

## Results of the archive search on 4 December 2026

The spatial search compared 32,506 IGN photographic footprints and 6,948 Historic England vertical photographic footprints with the atlas’s historical places. All 39,454 exposure dates fall between September 1939 and May 1945 at the precision given by the archive. Spain’s earlier civil war has a separate Barcelona and Catalonia catalogue check. Other regional collections and individual prints are listed in the [research ledger](../transcriptions/aerial-archive-search.json).

| Atlas records | Records checked | Records with a dated frame in their time window in the two spatial catalogues |
| --- | ---: | ---: |
| Campaigns | 42 | 6 |
| Named operations | 9 | 1, Operation Cobra |
| Additional dossier sequences | 30 | 1, Arctic convoy ports |
| Airfield register (358 identified fields and 36 unresolved source labels) | 394 | 8 |
| Separate January–July 1944 archive | 2,103 | 0 |

The field register supplied 308 points for spatial matching. The 86 remaining entries still need a reliable historical location.

The 206 campaign, sequence, operation and airfield associations identify **77 distinct frames**. Tangmere has an RAF frame dated 25 July 1940. An IGN frame covers the western approaches to Avranches on 25 July 1944, the first day of Cobra. The catalogue also returns Liverpool during the Atlantic and Arctic convoy periods. Those results concern the port. They cannot locate a convoy at sea. [Complete in-window associations, with individual catalogue or scan links](../exports/aerial-frame-candidates.csv)

The 1944 archive has 775 records with a geographically identified place. At 128 of these records a wartime frame covers a mapped point on a different date from the record. The other 1,328 records had no usable point. Each row in the [archive search results](../exports/operations-1944-aerial-search.csv) names the record, its dates, spatial coverage, and the date and source of an example exposure when available. Named town points are tied to the town and can be approximate. They do not establish the scene in a specific street or at an industrial installation.

## How to read a catalogue match

1. The input to the spatial search is a published **frame footprint**, the area the catalogue attributes to a photograph. A frame must contain an atlas observation point. The point can refer to a town, airfield or broader locality. The catalogue does not say which features, if any, are visible through cloud, haze, smoke or damage to the original.
2. Campaign windows use the month-level start and end dates in the campaign register. Dossier and operation windows use the earliest and latest dated entry. A field uses the windows of its linked campaigns. Station observations taken from the separate 1944 western mission archive use their individual report dates. A period match at a field does not establish that a unit occupied it on the date of exposure. The individual 1944 archive records use their own start and end dates.
3. An exposure qualified when its **entire stated dating interval** fitted within the applicable window. An archive label of July 1944 remains July 1944 even if a database date column is stored as 1 July. An exact day requires a day-precise exposure and an independently dated atlas observation at the same place. Period markers in playback are excluded from same-day matching.
4. `inPeriod` counts distinct frames per entity and `pointsWithPeriodCandidate` counts distinct mapped points. A frame can appear in the export for more than one place, observation, record or campaign. `otherWartime` counts overlapping frames outside the relevant window. `examples` prioritizes same-day and in-window matches and gives up to three distinct date/place examples. The full in-window associations for the main registers are in the CSV. An empty result only describes the two queried indexes and the available atlas coordinates.
5. A downloadable scan can have margins, rotation, perspective and local displacement. Displayed comparisons require a separately checked transform or a documented source orthophoto, and adequate rights for the imagery and comparison map. The [photograph register](../transcriptions/aerial-comparison-register.json) records the dated images actually prepared for the viewer. It includes local sources beyond the two nationwide footprint queries.

## Repeating the footprint queries

**France.** The national `pva:image` feature type supplies original identifiers, mission identifiers and polygons. Query `GetFeature` in GeoJSON, request `srsName=urn:ogc:def:crs:OGC::CRS84`, sort by `image_identifier` and paginate with `startIndex` and `count`. Filter `date_cliche` by year. The audit retrieved the 1939–1945 catalogues through 31 May 1945, then used the precision encoded between `__` in `image_identifier`, including any month-only and year-only dates. The original scan is at `https://data.geopf.fr/telechargement/download/pva/{dataset_identifier}/{image_identifier}.tif`. [National metadata catalogue](https://www.data.gouv.fr/datasets/metadonnee-des-photos-aeriennes-anciennes-de-lign) · [WFS service](https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities) · [Remonter le temps](https://remonterletemps.ign.fr/telecharger/)

**England.** Use the vertical-photography layer in the archive’s public web map. The service URL can change when Historic England republishes an index. The December snapshot used the `Verticals_20260529_poly_Full_for_PORTAL_FS` service. Its `query` returned 11,059 rows for `YEAR_FLOWN BETWEEN 1936 AND 1945`, including prewar and later 1945 exposures and three decade-only records. Request polygon geometry in EPSG:4326, paginate on `OBJECTID`, and preserve `DATE_FLOWN`, `Date_Flown_modified`, `Filename`, `SORTIE_NUMBER`, `FRAME_NUMBER` and `Copyright`. Retain the archive’s displayed date precision. `Filename` identifies individual public catalogue records. Photographs in this collection have differing rights holders. [Historic England Aerial Photo Explorer](https://historicengland.org.uk/images-books/archive/collections/aerial-photos/) · [Web map listing the published layer](https://www.arcgis.com/sharing/rest/content/items/7cf714670f96436493d488a072b5c083/data?f=pjson)

## Other collections and remaining work

The ledger contains 35 source entries. Individual cases illustrate why the remaining work varies by country and by photograph.

| Place | Archival evidence | What remains to establish |
| --- | --- | --- |
| Barcelona, Spanish Civil War | [Universitat de Barcelona, photograph 006938](https://www.ub.edu/imatgespavello_temp/content/006938) | Identify ground controls and reuse terms for a comparison. The Catalan vertical collection starting in 1942 cannot supply the earlier war. |
| Kraków-Rakowice, September 1939 | [Polish Aviation Museum, captioned view after the attack on 1 September](https://muzeumlotnictwa.pl/en/about-the-museum/museum-history/) | Locate the source negative or print, geographic controls and reproduction status. |
| Crete, 1941 | [Alexander Turnbull Library, Maleme aerial photograph](https://natlib.govt.nz/records/22583463) | Check the image geometry and access terms. The catalogue identification concerns Maleme. |
| Italy and Sicily | [ICCD Aerofototeca Nazionale, Second World War collection](https://www.iccd.beniculturali.it/it/aerofototeca-nazionale/fondo-seconda-guerra-mondiale) | Read the flight sheets and match individual exposures to the named airfields, beaches or towns. |
| Ploiești, 1 August 1943 | [Library of Congress, USAAF low-altitude photograph](https://www.loc.gov/item/2002709622/) | The smoke, viewpoint and aircraft limit registration. A vertical print is needed for a mapped refinery comparison. |
| Helsinki and Lublin | [Helsinki municipal orthophotos](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-ortoilmakuvat) and [Maria Curie-Skłodowska University, Lublin 1944](https://www.umcs.pl/en/lublin-ortophotomap-1939-1945-gis-services,21837.htm) | Both have registered imagery at year precision. Event-day or airfield-specific claims need separately dated photographs. |
| Königsberg, 26 August 1944 | [IBCC Digital Archive, RAF target photograph](https://ibccdigitalarchive.lincoln.ac.uk/collections/document/7097) | The exposure predates the 1945 East Prussia dossier. Obtain a 1945 print for the capture. |
| Remagen, 16 March 1945 | [IBCC Digital Archive, bridge reconnaissance](https://ibccdigitalarchive.lincoln.ac.uk/collections/document/2407) | Check reproduction rights and shoreline controls before building a photographic comparison. |
| Berlin, April 1945 | [NARA, Records of Allied Operational and Occupation Headquarters, RG 331](https://www.archives.gov/research/guide-fed-records/groups/331.html) | The finding aid lists 32 aerial photographs of Berlin. Retrieve the print number and match city landmarks for each usable exposure. |
| Eastern Europe, Balkans, North Africa | [NARA, captured German GX aerial photography](https://www.archives.gov/research/cartographic/aerial-photography/rg-373-gx-foreign-aerial-photography) and [US-flown overseas photography](https://www.archives.gov/research/cartographic/aerial-photography/rg-373-dia-foreign-aerial-photography) | Use each degree-square overlay to find the sortie and exposure. A collection’s geographic extent cannot establish that it contains a given place on the day in question. |

### Omaha Beach, sortie 7GR/1744, frame 4018, 6 June 1944

U.S. National Archives photograph 342-FH-3A17190-160563AC records the landing beach on D-Day. The U.S. Army's *Omaha Beachhead*, captioned photograph “A Crowded Beach”, independently locates this scene at the E‑1 draw near Le Ruquet. The original photograph and contemporary image caption establish the subject and capture date. [NARA catalogue](https://catalog.archives.gov/id/204892458) · [Original recto](https://catalog.archives.gov/medialz/partners/stillpix/342-fh/export_WWII_Photos-USAF_3A16841-3A17539_12062/images/342-FH_000671.jpg) · [Reverse](https://catalog.archives.gov/medialz/partners/stillpix/342-fh/export_WWII_Photos-USAF_3A16841-3A17539_12062/images/342-FH_000672.jpg) · [U.S. Army, PDF p. 93](https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/O%20titles%20PDF/CMH_Pub_100-11_plus-maps.pdf#page=93)

The 4 December 2026 registration check compared the visible land strip with 27 IGN 1950–65 orthophoto tiles and 24 IGN photographs from 10 August 1944. Most of the scene consists of sea and beach, and the tracks at the head of the beach changed. The best candidate matches did not provide a defensible set of independent fixed landmarks. The register links the photograph to the identified locality. The map viewer requires independently verified ground controls.
