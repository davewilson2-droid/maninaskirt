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

The script produces `santa-journey.json`, `santa-places.json` and `data/santa-audit.json`.
The public search catalogue and the route contain the same 2,000 place IDs. The
backend mirrors the search catalogue; it does not cache arrival calculations.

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
Village on Kiritimati at 09:33:45 GMT, followed by London and Banana villages on the
same island. The final terrestrial delivery is at Alofi on 25 December at
11:01:30 GMT. The return to the North Pole completes at 11:21:30 GMT.

The 1,999 inhabited-place deliveries fall between approximately 23:15:50 and
00:23:45 local time in their respective time zones. Neumayer III has a separate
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

## Events and real pauses

There are 96 magical events: 90 observations and six diversions/visits that pause
the model's flight and present-delivery progression for a total of nine minutes.
Arrival times already include those pauses; `scheduledMinute` retains the
underlying unpaused schedule. No arrival occurs inside a pause interval.

| Event | GMT start | Duration |
| --- | --- | --- |
| Last-minute holiday address | 24 Dec 12:30 | 1 min 30 sec |
| Sleepover address change | 24 Dec 16:10 | 1 min |
| International Space Station | 24 Dec 19:30 | 2 min |
| Neumayer III / Atka Bay penguins | 24 Dec 21:19:30 | 2 min |
| Reuniting a lost toy | 24 Dec 23:35 | 1 min 30 sec |
| Helping the Tooth Fairy | 25 Dec 03:50 | 1 min |

Data assertions check unique IDs, strict arrival ordering, every pause interval,
all 2,000 present weights, the 96 events and regional coverage. A deterministic
rebuild check compares the SHA-256 hashes of both public output files. The
generated audit records the actual output counts and timings for this release.
