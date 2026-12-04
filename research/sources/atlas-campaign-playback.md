# Campaign playback

The Explorer plays the dated entries in the selected campaign or operation. Each frame links to its record and evidence. The [coverage table](../exports/playback-coverage.csv) lists every available sequence, its date range and how many entries have a recorded location.

The campaign chronology uses the same dates, approximate localities and sources as the 42 Campaign Explorer dossiers. Its 214 entries include 12 explicitly marked period-context anchors across Normandy (8), the Channel offensive (1), the Balkans (2) and Crimea–Kuban (1). A date attached to one of these anchors places a broader development in the chronology. It does not establish a mission on that day. Entries on the same day remain separately selectable.

Five Normandy operations and four Battle of Britain raid days use the existing [Normandy](../transcriptions/normandy-v86-operations.json) and [Britain](../transcriptions/britain-v87-operations.json) snapshot records. Together these contain 20 dated maps. Four have a single snapshot. Cobra has snapshots for 24, 25, 27 and 31 July 1944. The player advances directly between the documented dates. An operation's original map legend continues to identify approximate localities and distinguish planned and reported ground movement.

Detailed dossier timelines remain separate sequences within the relevant campaign. This preserves the difference between two perspectives on the same event, a report covering several places, and successive events in a convoy or ground operation. A record without a supported position can be read in sequence with its source. Its map has no event marker. Counts across sequences may include multiple accounts of one event.

The map fits the recorded locations when a sequence opens. It maintains that extent as the reader moves through time. A newly appearing locality is briefly highlighted, unless the device requests reduced motion. Readers can move one moment at a time, choose any dated entry directly, or pause playback.

## January–July 1944 archive

The [1944 mission timeline](../../operations-1944.html#archive-playback) plays its own filtered register, independent of the campaign book. All 2,103 records retain their force, category, reporting dates and source. The 213 distinct start dates include raids and support operations alongside command returns, so this record count is not a count of missions flown. The [archive coverage export](../exports/playback-archive-coverage.json) gives the breakdown by record category.

The [town register](../transcriptions/operations-1944-places.json) was extracted from [GeoNames cities15000](https://download.geonames.org/export/dump/cities15000.zip) on 4 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each entry retains its GeoNames feature ID, country and reviewed source labels. Points are rounded to the nearest 0.1° and identify the vicinity of a named town. The coastline comes from Natural Earth. Markers do not identify target sites, approach paths or individual aircraft.

Playback recognizes whole registered locality strings, or the complete printed name of an entry classified as a raid. It does not derive points from unit names, command titles, dates or a general regional label. For example, a named Berlin raid has a town marker. A Reich command-wide loss return retains its wider reporting scope. The same record can cite both mapped and unlocated places. The full card preserves its original location text. Two 459th Bomb Group loss reports on 9 June give a latitude and longitude directly. These positions use the coordinates printed in the reports, with no town substituted.
