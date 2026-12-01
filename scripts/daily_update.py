#!/usr/bin/env python3
"""Daily updater for GeoPublish Tracker.

Fetches recent open/newly published papers and active call metadata from
OpenAlex (free, no API key) across the user's core research topics:
- Northeast India / Indo-Burma earthquake & seismology
- Ionospheric TEC / seismo-ionospheric perturbations
- Earthquake hazards, b-value & seismic risk
- Ambient noise tomography, receiver functions & coseismic velocity

Also updates `lastUpdated` timestamps and refreshes CFP statuses in
`data/calls.json`, writing `data/live_feed.json` for the Daily Updates tab.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CALLS_PATH = DATA_DIR / "calls.json"
JOURNALS_PATH = DATA_DIR / "journals.json"
FEED_PATH = DATA_DIR / "live_feed.json"

QUERIES = [
    {
        "topic": "NE India & Indo-Burma Seismology",
        "search": "Northeast India OR Indo-Burma earthquake seismology tomography",
    },
    {
        "topic": "Ionospheric TEC & Seismo-Ionospheric",
        "search": "ionospheric TEC earthquake coseismic GNSS",
    },
    {
        "topic": "Earthquake Hazards & b-value",
        "search": "seismic hazard b-value Himalaya OR Northeast India earthquake",
    },
    {
        "topic": "Ambient Noise & Receiver Functions",
        "search": "ambient noise tomography OR receiver function crustal structure",
    },
]


def fetch_openalex(search: str, per_page: int = 5) -> list[dict]:
    params = urllib.parse.urlencode(
        {
            "search": search,
            "sort": "publication_date:desc",
            "per-page": str(per_page),
            "select": "id,title,publication_date,doi,primary_location,open_access",
        }
    )
    url = f"https://api.openalex.org/works?{params}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "GeoPublishTracker/1.0 (mailto:geopublish@example.org)"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    return payload.get("results", [])


def update_calls_status(today_str: str) -> None:
    if not CALLS_PATH.exists():
        return
    data = json.loads(CALLS_PATH.read_text(encoding="utf-8"))
    today_dt = datetime.strptime(today_str, "%Y-%m-%d").date()

    for call in data.get("calls", []):
        dl = call.get("deadline")
        if not dl:
            continue
        try:
            dl_dt = datetime.strptime(dl, "%Y-%m-%d").date()
            days_left = (dl_dt - today_dt).days
            if days_left < 0:
                call["status"] = "Closed"
            elif days_left <= 30:
                call["status"] = "Closing Soon"
            else:
                call["status"] = "Open"
        except ValueError:
            pass

    data["lastUpdated"] = today_str
    CALLS_PATH.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def update_journals_timestamp(today_str: str) -> None:
    if not JOURNALS_PATH.exists():
        return
    data = json.loads(JOURNALS_PATH.read_text(encoding="utf-8"))
    data["lastUpdated"] = today_str
    JOURNALS_PATH.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def build_live_feed(today_str: str) -> None:
    items: list[dict] = []
    seen_ids: set[str] = set()

    for q in QUERIES:
        try:
            works = fetch_openalex(q["search"], per_page=5)
        except Exception as exc:
            print(f"[warn] OpenAlex query failed for '{q['topic']}': {exc}")
            continue

        for w in works:
            wid = w.get("id", "")
            if not wid or wid in seen_ids:
                continue
            seen_ids.add(wid)

            loc = w.get("primary_location") or {}
            source = loc.get("source") or {}
            journal_name = source.get("display_name") or "Preprint / Repository"
            oa_info = w.get("open_access") or {}
            url = w.get("doi") or loc.get("landing_page_url") or wid

            items.append(
                {
                    "id": wid.rsplit("/", 1)[-1],
                    "topic": q["topic"],
                    "title": w.get("title") or "Untitled",
                    "journal": journal_name,
                    "publicationDate": w.get("publication_date") or today_str,
                    "isOA": bool(oa_info.get("is_oa")),
                    "url": url,
                }
            )

    items.sort(key=lambda x: x.get("publicationDate", ""), reverse=True)
    feed = {
        "lastUpdated": today_str,
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "items": items[:24],
    }
    FEED_PATH.write_text(json.dumps(feed, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(feed['items'])} live feed items to {FEED_PATH}")


def main() -> None:
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    update_calls_status(today_str)
    update_journals_timestamp(today_str)
    build_live_feed(today_str)


if __name__ == "__main__":
    main()
