# Startup map coverage

Open [Discover](http://127.0.0.1:8746/#discover), choose India and select Career links or Hiring only. Open a company to review its evidence before applying. The [company directory](http://127.0.0.1:8746/#startups) also includes a searchable source list.

## Snapshot from 20 December 2026

The India view counted 5,173 company locations, 419 with career links and 276 indexed roles. Of these roles, 269 came from employer job boards and seven from employer pages. Seven examples are counted separately. Counts change with job expiry and refreshes.

The directory import supplied 5,144 records across 48 cities before merging existing listings and job feeds. Records are grouped by normalized name and city. A company may appear in multiple cities. The national view groups records by city. Street view uses approximate area pins when the source includes usable coordinates. A directory entry alone does not establish startup status, hiring or a working application link.

Of 74 source links, 24 contributed records. The others remain references, including reports, overlapping directories and pages without usable city data. Some city pages supplied only their first 60 structured records. The import excludes flagged review entries from Mapping HYD. It stores no personal contact lists. The directory supplied 385 career links and 492 unverified job leads. Leads do not count as indexed vacancies.

## Company markers

The snapshot retains 2,949 approximate directory positions across Hyderabad (820), Bengaluru (950), Chennai (1,045) and Pune (134). The merged Hyderabad view contains 831 companies. The 11 city-only records remain accessible through the city list. Counts change as the directory and job feeds change.

Employer-sourced neighbourhoods take precedence over directory locations. The importer excludes review flags, invalid coordinates, selected default centres and points beyond 45 km of the city. It rounds directory coordinates to three decimal places. A pin may represent a whole business district. Verify actual office addresses directly with employers.

Choose a count to search the companies within a cluster. Shared coordinates stay grouped through maximum zoom. A cluster can show an example company's site icon alongside the **total** company count. Radius and viewport company filters use area coordinates when available and city centres otherwise. Job locations and event dates remain separate.

The optional `cache_company_icons.py` build tool requests public directory website domains from Google's favicon service. It accepts bounded square PNGs and stores local city bundles. The browser uses these local bundles or initials. It sends no individual visitor searches to the icon service. Website icons can be outdated or generic. They do not establish identity or endorsement.

## Refresh and verify

From the repository root in PowerShell, run these commands to refresh the 13 public employer boards and check the result. The browser test needs the local app running.

```powershell
python prototype/sync_jobs.py
python prototype/startup_data_check.py
python prototype/jobs_check.py
python -X utf8 prototype/startup_index_check.py
python -X utf8 prototype/company_map_check.py
```

Board listings have a 24-hour freshness window. Reviewed employer pages have a seven-day window. Check the employer's page for changes before applying.

The directory is a separate snapshot. To rebuild from the local HTML archive and city database, run the following command. This does not fetch newer pages. Keep the raw archive private and review source permissions before redistribution.

```powershell
python prototype/import_startups.py research/map-audit "$env:LOCALAPPDATA/Build4Real/india.sqlite"
```
