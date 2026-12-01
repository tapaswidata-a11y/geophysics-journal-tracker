# GeoPublish Tracker — Geophysics Journals & Calls for Papers

A standalone static web dashboard for tracking **where to publish geophysics, seismology, tectonics, geodesy/TEC, and hazards research**, along with **journals actively requesting papers** (Special Issues, Focus Sections, and Topical Collections).

## Features
- **All Journals Directory** (`data/journals.json`): Searchable & filterable catalog of international and Indian Earth science journals (AGU, EGU, SSA, Elsevier, Springer, Oxford/RAS, Diamond OA *Seismica*, IAS *JESS*, *Current Science*, etc.) with APC/waiver details, indexing, review speed, and research-topic fit chips.
- **Requesting Papers (CFPs & Special Issues)** (`data/calls.json`): Tracks active Focus Sections, Special Issues, and live publisher CFP portals with countdown badges and `.ics` calendar export.
- **$0 APC & Waiver-Friendly Tab**: Quick view of Diamond Open Access ($0 APC) and free-to-publish subscription-track journals.
- **My Submission Pipeline**: Interactive manuscript-to-journal tracker saved in `localStorage` with JSON export/import.
- **Add Custom Journal / CFP**: Add new journals or special issues directly from the UI.

## Local Preview
```bash
cd ~/geophysics-journal-tracker
python3 -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

## Deploy to GitHub Pages
1. Push `~/geophysics-journal-tracker` to a new GitHub repository (`main` branch).
2. In GitHub **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**.
3. `.github/workflows/deploy-pages.yml` will automatically deploy the site on every push to `main`.
