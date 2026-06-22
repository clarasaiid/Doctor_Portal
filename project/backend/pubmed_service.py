"""Fetch latest diabetes-related articles from PubMed E-utilities."""

from __future__ import annotations

import time
from typing import Any

import requests

_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
_DEFAULT_QUERY = "diabetes mellitus[Title/Abstract]"
_CACHE: dict[str, Any] = {"articles": [], "fetched_at": 0.0}
_CACHE_TTL_SEC = 30 * 60


def _parse_authors(raw: list | None, limit: int = 3) -> list[str]:
    if not raw:
        return []
    names: list[str] = []
    for entry in raw[:limit]:
        if isinstance(entry, dict):
            name = (entry.get("name") or "").strip()
            if name:
                names.append(name)
        elif isinstance(entry, str) and entry.strip():
            names.append(entry.strip())
    return names


def fetch_diabetes_articles(*, limit: int = 8, query: str = _DEFAULT_QUERY) -> list[dict[str, Any]]:
    """Return recent PubMed articles matching the diabetes query."""
    limit = max(1, min(limit, 20))
    now = time.time()
    if _CACHE["articles"] and now - _CACHE["fetched_at"] < _CACHE_TTL_SEC:
        return _CACHE["articles"][:limit]

    search_params = {
        "db": "pubmed",
        "term": query,
        "retmax": limit,
        "sort": "date",
        "retmode": "json",
    }
    search_resp = requests.get(f"{_BASE}/esearch.fcgi", params=search_params, timeout=20)
    search_resp.raise_for_status()
    id_list = search_resp.json().get("esearchresult", {}).get("idlist", [])
    if not id_list:
        _CACHE["articles"] = []
        _CACHE["fetched_at"] = now
        return []

    summary_params = {
        "db": "pubmed",
        "id": ",".join(id_list),
        "retmode": "json",
    }
    summary_resp = requests.get(f"{_BASE}/esummary.fcgi", params=summary_params, timeout=20)
    summary_resp.raise_for_status()
    result = summary_resp.json().get("result", {})

    articles: list[dict[str, Any]] = []
    for pmid in id_list:
        item = result.get(pmid)
        if not isinstance(item, dict):
            continue
        title = (item.get("title") or "Untitled").rstrip(".")
        journal = (item.get("fulljournalname") or item.get("source") or "").strip()
        articles.append(
            {
                "pmid": pmid,
                "title": title,
                "journal": journal,
                "pub_date": (item.get("pubdate") or "").strip(),
                "authors": _parse_authors(item.get("authors")),
                "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            }
        )

    _CACHE["articles"] = articles
    _CACHE["fetched_at"] = now
    return articles[:limit]
