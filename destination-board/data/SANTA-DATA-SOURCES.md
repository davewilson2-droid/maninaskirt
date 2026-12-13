# Christmas 2026 geography and journey model

This is a fictional festive journey through real places. The named locations,
coordinates and time zones are geographic data. Santa's schedule, presents,
diversions and live-style messages are the Destination Board story.

## Frozen data and reproduction

`santa-geography.json` is the frozen input selection. It contains the original
GeoNames IDs, useful aliases, country population weights, source archive hashes,
the time-zone audit and the 2026 Christmas UTC offsets. To regenerate the public
files without making any network requests:

```sh
python scripts/build-santa-route.py
```

The script produces `santa-journey.json` and `data/santa-audit.json`, and verifies
the unchanged `santa-places.json` catalogue. The public search catalogue and the
route contain the same 2,000 place IDs. A story-only rebuild must not change the
catalogue; the backend mirrors that catalogue and does not cache arrivals.

`santa-original-events.json` preserves all 55 earlier stories, their original
location labels and signed delay values from commit `aac6666be15e68c5a18e8e0f34b437b7d2ce13c1`.
These are additions to the earlier story collection, not replacements. Rebuilds
match the stories to the same real places, preferring exact names before aliases
(in particular, New Delhi rather than the separate Delhi record).

To make a new geographic selection, download the four bulk archives listed below
and run:

```sh
python -m pip install numpy timezonefinder==9.2.0 tzdata==2026.6
python scripts/build-santa-route.py --select-from /path/to/downloads
```

The bulk download does not use the application's GeoNames web-service credits.
Daily source archives can change. Use the committed snapshot to reproduce this
release exactly, and compare archive SHA-256 hashes before reselecting.

## Sources and attribution

- **GeoNames**: <https://www.geonames.org/>. Gazetteer data is licensed under
  [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).
  Bulk files retrieved on 13 December 2026: `cities500.zip`, `countryInfo.txt`,
  `admin1CodesASCII.txt` and `AQ.zip` from
  <https://download.geonames.org/export/dump/>. Format and licence:
  <https://download.geonames.org/export/dump/readme.txt>.
- **Time-zone boundary validation**: timezonefinder 9.2.0, using
  [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder)
  and OpenStreetMap contributors' data. Boundary-derived timezone corrections
  are attributable to those projects and supplied under the
  [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  No boundary polygon files are bundled with the website. The frozen input,
  documented corrections and reproducible builder are supplied here.
- **Time-zone rules**: [IANA 2026f](https://www.iana.org/time-zones/releases/2026f),
  via Python `tzdata==2026.6`. The output includes a 598-entry timezone-to-offset
  map, frozen for 24–25 December 2026. This avoids incorrect arrivals on browsers
  whose system timezone database predates the 2026 changes in Canada, Morocco
  or Cuba. These offsets are specific to this Christmas journey and must not be
  reused as a year-round timezone database.
- **Antarctica**: Neumayer III coordinate is GeoNames ID 13513206. The nearby
  Atka Bay penguin observatory is described by the
  [Alfred Wegener Institute](https://www.awi.de/NM_WebCam/). Neumayer's use of UTC
  is documented on page 16 of the
  [Antarctic Treaty inspection report](https://documents.ats.aq/ATCM41/att/ATCM41_att023_e.pdf).
  Penguins illustrate the neighbouring coastal colony; the route does not put
  penguins at an inland South Pole base.

## Selection and coverage

The selection includes national capitals in the source gazetteer, the previous
board's resolved places, first-level regional coverage in large countries,
inhabited timezone regions and additional places chosen for geographic spread.
Population and area influence how many stops each country receives. Farthest-point
sampling adds rural and remote places as well as cities.

There are 2,000 unique GeoNames places and 247 country/territory codes, including
Antarctica. That count includes dependencies and other separately coded regions;
it is **not** a claim that there are 247 sovereign countries. The data covers all
50 US states plus Washington, DC, all eight Australian states/mainland territories,
and all 13 Canadian provinces/territories. The counts are 135 US stops, 85 Australian
stops, 90 Canadian stops, 100 Russian stops, 115 Chinese stops, 115 Indian stops and
65 UK stops. Narberth, Tenby, Lowestoft and Rovaniemi are retained.

All 2,000 selected coordinates were checked against timezone polygons. Known
gazetteer errors were corrected for Windsor Park, New Zealand, and Ust-Nera, Russia.
Chinese places use official Beijing time consistently, including Xinjiang, where
some datasets also represent local UTC+6 time. Liuli retains Tanzania's timezone;
its approximate gazetteer coordinate lies close to the Lake Malawi boundary.
Sarupathar's faulty longitude record and an unsuitable Hoang Sa administrative
island record were excluded rather than silently moving the points. Exact details
are stored in `timezoneAudit` in the frozen input file.

This is representative geographic coverage. Two thousand stops cannot enumerate
every settlement, street or household. External town search is used to estimate a
window near the relevant part of the route.

## Times, distance and presents

Departure is 24 December 2026 at 09:00 UTC/GMT. The first delivery is at Tabwakea
Village on Kiritimati at about 09:33:16 GMT, followed by London and Banana villages on
the same island. The final terrestrial delivery is at Alofi on 25 December at
about 11:01:40 GMT. The return to the North Pole completes at 11:21:30 GMT.

The 1,999 inhabited-place deliveries fall between approximately 23:14 and
00:28 local time in their respective time zones. Neumayer III has a separate
coastal detour. Within time-zone bands the builder reduces avoidable zigzags,
and the Antarctic endpoints are explicitly constrained to Toliara, Madagascar →
Neumayer III → Cape Town. This is a magical journey, not an aviation flight plan.

Country population values in the GeoNames snapshot are proportionally scaled to
the board's rounded world-population estimate of 8.3 billion presents. Within each
country, representative places receive a softened population weight. The total
of `presentWeight` is exactly 8,300,000,000. These are modelled regional deliveries,
not exact census counts or a count of children. Antarctica has zero additional
population weight to avoid counting station crews twice.

The ISS visit is a timed scene/event, not a false fixed orbital coordinate.
Surface-route distance is the accumulated great-circle estimate through the
terrestrial coordinates. It does not invent ISS telemetry or an orbital distance.

## Original stories, new additions and real timing effects

There are exactly 96 magical events: all 55 original stories, six added
diversions/visits, and 35 additional observations placed in quieter gaps. The
original collection contains 25 delay stories, 11 early-running stories and
19 observations. Every original message and its location label are retained
verbatim, including the weather, wildlife, snacks, Lapland bells, Welsh train
and Pembrokeshire rooftop magic.

The 25 original pauses last 48 minutes in total; the six additions contribute
another nine minutes. All 31 pauses genuinely stop route, distance and delivery
progress. They cannot overlap, and no destination arrives inside a pause. Each
original pause begins when Santa reaches that story's named place.

Each early-running story produces a finite boost on the approach to its named
place. The boost spans twice its original gain in nominal route minutes, with
travel at twice the surrounding cruise rate. A boost can be interrupted by a
pause, then resume. The route clock remains continuous, without skipped places,
backward counters or instantaneous jumps. The original negative `delay` field
is preserved as story metadata; actual early/delayed status is derived from the
real arrival compared with the planned reference, not from a hard-coded label.

The six added visits retain their fixed UTC times:

| Event | GMT start | Duration |
| --- | --- | --- |
| Last-minute holiday address | 24 Dec 12:30 | 1 min 30 sec |
| Sleepover address change | 24 Dec 16:10 | 1 min |
| International Space Station | 24 Dec 19:30 | 2 min |
| Neumayer III / Atka Bay penguins | 24 Dec 21:19:30 | 2 min |
| Reuniting a lost toy | 24 Dec 23:35 | 1 min 30 sec |
| Helping the Tooth Fairy | 25 Dec 03:50 | 1 min |

### Shared clock contract

- `nominalMinute` identifies a destination along the underlying route clock.
- `minute` is the actual arrival after pauses and boosts.
- `scheduledMinute` is the planned reference from the published 2,000-place
  timetable before the original stories were restored. Signed differences from
  this reference produce genuine EARLY and DELAYED phases.
- `timingSegments` continuously maps real elapsed minutes to nominal minutes:
  `{start, end, from, to, rate, kind, eventId?}`. A hold has rate zero; a boost
  has twice its block's `cruiseRate`; ordinary segments use that cruise rate.
- `returnNominalMinute` supplies the home coordinate on the same nominal clock.

The builder allocates ordinary cruise between the fixed visits, accounting for
each pause and boost. Cruise varies between approximately 0.995 and 1.051 nominal
minutes per actual minute. This preserves the accepted ISS, Antarctic and return
times while giving the earlier stories real effects. A boost that is recovering
lateness is described as making up time; it is only called running early when
the actual timetable is early. The generated audit records the resulting counts
and largest signed differences.

Data assertions check unique IDs, strict arrival ordering, every pause interval,
all 2,000 present weights, all 55 source-story identities, the 96 events, continuous
timing segments, genuine early/delayed phases and regional coverage. A deterministic
rebuild check compares the output SHA-256 hashes; the search catalogue must remain
byte-identical to the backend's copy.
