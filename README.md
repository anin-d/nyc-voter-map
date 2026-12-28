# Open NYC

Every New York City district, for people with no data background: who votes, how they voted, who lives there, who represents them, what their homes and blocks are like, and where the political money goes. Pick a district type, color the map, click places to see their full profile, compare them side by side, and download the numbers. Search an address to get your districts, representatives and poll site.

Live site: https://opennyc.us

## What's in it

**Voters.** NYS Board of Elections enrollment by election district (ED), party and status, as of November 1, 2026: 5,425,383 registrants in 4,028 EDs.

**Residents.** U.S. Census Bureau American Community Survey 2020–2024 5-year estimates for NYC's 2,327 census tracts: about 65 measures covering eligible voters (CVAP), age, race and ethnicity, 23 origin groups, home languages and limited English, income, poverty, work, housing costs, education and veterans. Every number carries a 90% margin of error and a reliability rating.

**Eligible voters.** The Census Bureau's official citizen voting-age population special tabulation (2020–2024) by block group, split into EDs the same way.

**Election results.** NYC BOE certified results by ED for the November 2024 general, June 2025 primary, November 2025 general, June 2026 primary and November 2026 general (certified December 1, 2026), each on the ED lines in force that day. Ranked-choice rounds for the 2025 primary come from the BOE's cast vote records.

**Representatives.** Council, Assembly, Senate and House members from the official rosters, checked against certified winners and OpenStates; vacancies and mid-term changes are flagged.

**Poll sites.** BOE Election Day and early voting sites for November 3, 2026, by ED, geocoded and distance-checked.

**Homes.** Residential units by ED from PLUTO 26v2, with multi-building complexes split across buildings and NYCHA developments pooled by development.

**Conditions.** 311 requests by category, HPD violations, marshals' evictions and NYPD complaints for each source's latest 12 full months, placed by tax lot or location.

**311 over time.** Requests by month and type since January 2020, counted inside today's lines for every Council, Assembly, Senate, Congressional and community district.

**Bills and hearings.** Council bills with sponsors, history and votes, the Council's calendar, and state bills led by New York City members.

**Committees, titles and term limits.** Every member's committees, chairs, leadership title and next election, refreshed every night. Council term limits are worked out from the Council's own service records.

**One box, one page per place.** Type an address, a name or a question ("lowest turnout in Council 28"). A question opens a ranked list on the map. A place page starts with plain sentences, who represents it and what stands out, with everything else one tap below. Change between two elections and a campaign plan sit under Elections. On a phone the answer comes first and the map opens on tap.

**Money.** NYC Council discretionary funding for fiscal year 2027 by sponsoring district; CFB (2025 city races) and FEC (2025–2026) donations by donor ZIP code.

**Levels.** Election district, community district, City Council, State Assembly, State Senate, Congress, census tract, borough and ZIP code. Every level can be mapped, compared and exported.

## How the numbers fit together

- EDs nest inside every district type, so district voter totals are exact sums of EDs.
- Census tracts don't line up with EDs. Each tract is split using 2020 Census blocks: person counts follow block population, household counts follow block housing units. Districts are sums of their EDs.
- Margins of error add tract margins, scaled by each unit's share, as a root-sum-of-squares (the Census Bureau's approximation). Share margins use the Bureau's ratio formula.
- Reliability: high when the coefficient of variation is under 15%, medium at 15–30% or when a unit gets most of its residents from split tracts, low above 30%. Margins cover survey sampling only, not the error from splitting.

## How it's checked

`pipeline/audit.py` writes [`audit/report.md`](audit/report.md). Highlights from the current build:

- Voter counts match the BOE workbooks cell for cell, re-read with a second parser, and add to each county's published totals.
- ED district assignments match the Census Bureau's 2024 Senate, Assembly and Congress lines and NYC Open Data's council lines; the only differences are five zero-voter slivers.
- Tract sums equal the Bureau's county and citywide estimates exactly.
- For the 102 Senate, Assembly and Congress districts fully inside NYC, our split-tract estimates match the Bureau's own district estimates: population within 2.5% (median 0.1–0.6%), every share tested within about 2 points, and margins of error at 0.95–1.02 times the Bureau's.
- `tests/consistency.test.js` recomputes all 863,850 published values and margins with the browser code and compares them with the Python build: zero differences.
- `tests/lookup.test.js` checks address lookup on simplified boundaries against full-detail boundaries for every populated 2020 block: zero mismatches.
- Election results: every ED total matches the BOE's certified recaps (27,335 Assembly-level and 14,873 county-level comparisons, zero differences); every ballot in a district race sits in the district the BOE assigned it to; the ranked-choice count reproduces 37 of 38 certified final rounds exactly (the 38th was certified by hand count and is left out).
- Eligible voters: block-group sums are within 0.06% of the Bureau's county CVAP tables; district estimates are within 1.5% of the Bureau's own district CVAP tables.
- Homes: every residential unit is placed; ED totals track 2020 Census housing units (median ED within 2%).
- Poll sites: all 1,274 addresses geocoded; every ED more than 1.5 km from its site has no registered voters.
- `pipeline/run_all.sh` rebuilds everything from source files; a clean rebuild reproduces every site and download file exactly.

## Repo layout

```
site/        the website (static, no build step); Netlify publishes this folder
  core.js    census math shared by the site and the tests
  data/      map and data files the site loads
  downloads/ SQLite database and CSV bundle
pipeline/    Python scripts that build every dataset, plus the audit
tests/       Node tests that hold the site's math to the build's
audit/       latest audit report and detail tables
```

## Rebuilding the data

Source files are not in git. Put them under `raw/`:

- `raw/enrollment/*ed_nov26*.xlsx`: BOE enrollment by ED, one workbook per county
- `raw/ED_user.geojson`: NYC Open Data Election Districts
- `raw/tracts2020.geojson`: DCP 2020 census tracts
- `raw/acs/`: ACS 2024 5-year table-based summary file extracts (NYC tracts, plus `ref/` county, city and district rows)
- `raw/census/`: TIGER 2020 blocks for New York, TIGER 2024 SLDU, SLDL and CD119
- `raw/od_council.geojson`: NYC Open Data council districts (audit only)
- `raw/cvap/`: Census CVAP special tabulation 2020–2024 (block groups, county and district files)
- `raw/results/`: BOE ED-level results for each election, 2025 primary cast vote records and RCV reports; `raw/ed_vintages/`: DCP ED releases 24a to 26d
- `raw/reps/`, `raw/polls/`: official rosters and BOE poll site lists (downloaded by hand; see each script's docstring)
- `raw/pluto/`, `raw/footprints/`, `raw/nycha/`: PLUTO 26v2, building footprints, NYCHA developments and Data Book
- `raw/discretionary/`, `raw/cfb/`, `raw/fec/`, `raw/zip/`: Council funding disclosure, CFB and FEC contributions, MODZCTA areas

Then `npm install` and `bash pipeline/run_all.sh`. Python needs pandas, geopandas, pyogrio, shapely and openpyxl.

### A new voter roll

`pipeline/roll_update.py` swaps a new State Board roll into the site and the downloads without rebuilding anything else. Run it
with `--check` first: it rebuilds the published tables from the roll already on the site and must report 0 differences. Then run
`pipeline/audit_roll.py`, which compares the result with the State Board's separate legislative district tables. Keep the old
roll as `site/data/roll_<date>.json` when an election on the site was measured against it.

### Bills and votes update themselves

`.github/workflows/lawmakers.yml` runs `pipeline/laws_sync.py` every night. It asks the City Council's Legistar API and the State
Senate's Open Legislation API (which covers both houses) and puts the answers on the `live-data` branch. The site reads them at
`/live/laws/`, so no deploy is needed. It needs two secrets, `LEGISTAR_TOKEN` and `OPENLEG_KEY`, kept in the GitHub environment named `LEGISTAR_TOKEN`.
`bash tests/laws_test.sh <copy of jehiah/nyc_legislation>` tests the job against a stand-in, with made-up state bills.

### Committees, titles and term limits

`pipeline/roles_sync.py` runs in the same nightly job and writes `roles.json`. Council committees, titles and terms come from Legistar office
records, Assembly committees from nyassembly.gov, Senate committees from Open Legislation and House committees from congress-legislators.
A chamber that fails or comes back short keeps its last list. Titles no API carries, and city officials' term limits, are in
`pipeline/ref/leadership.json` with their sources and are updated by hand. `pipeline/audit_roles.py` compares the result with Open States and the House Clerk.
`site/data/roles.json` is the copy the page falls back to.

### Neighborhood conditions update themselves

`pipeline/conditions_build.py` needs no downloads. It asks NYC Open Data's API how current each source is, takes the
latest 12 complete months of 311 requests, HPD violations, residential evictions and NYPD complaints, and places each
record in an election district (by tax lot where the record has one, otherwise by its coordinates). Every monthly pull
must add up to the API's own count, and a run that finds under 60% of the last run's records stops without writing.

`.github/workflows/conditions.yml` runs it every Monday on the default branch and commits `site/data/conditions.json`
when it changes. Add a `SOCRATA_APP_TOKEN` repository secret to raise the API's rate limit (optional). The lookup files
in `pipeline/ref/` only need rebuilding (`pipeline/conditions_ref.py`) when the ED lines or PLUTO change.

It also runs `pipeline/trends_build.py`, which counts 311 requests by month inside each district's outline. The city's own
council district tags on records from before 2023 follow the old lines, so they are not used. `pipeline/audit_trends.py` checks the result.

### Community districts, voting history, social links, photos

- `pipeline/boards_build.py`: community district shapes and shares (run after `neighborhoods_build.py`); `audit_boards.py` checks it
- `pipeline/history_build.js`: how each district voted at the top of the ballot; `audit_history.py` checks it
- `pipeline/social_build.py`: official social media links. A photo saved as `site/photos/cc-28.jpg` shows on that member's card after this runs
- `pipeline/voters_build.js`: the smaller copy of the voter roll that the page downloads

### Tests

`.github/workflows/test.yml` opens the real pages in a browser on every push and compares them with the data files.
`tests/tools_check.py` and `tests/simple_check.py` work out every expected number separately in Python: lists, ranks, plans, term limits and committees.

## Run the site locally

`npm run serve`, then open http://localhost:8000.

## License

Code: MIT. Data: public records from the sources above.
