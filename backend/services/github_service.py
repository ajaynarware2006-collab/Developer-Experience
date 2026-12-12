"""GitHub data for the dashboard: repos, last commit, 'committed today', streaks, languages."""
from collections import Counter
from datetime import date, datetime, timedelta, timezone

import requests

from backend.services.timeutil import iso, today_in, utcnow

API = "https://api.github.com"
GRAPHQL = "https://api.github.com/graphql"


def _headers(token: str) -> dict:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


def get_github_user(token: str) -> dict:
    r = requests.get(f"{API}/user", headers=_headers(token), timeout=15)
    r.raise_for_status()
    return r.json()


def _graphql(token: str, query: str, variables: dict) -> dict:
    r = requests.post(GRAPHQL, headers={"Authorization": f"Bearer {token}"},
                      json={"query": query, "variables": variables}, timeout=20)
    r.raise_for_status()
    data = r.json()
    if data.get("errors"):
        raise RuntimeError(data["errors"][0].get("message", "GitHub GraphQL error"))
    return data["data"]


CAL_QUERY = """
query($login: String!) {
  user(login: $login) {
    repositories(ownerAffiliations: OWNER) { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
  }
}"""


def _repos(token: str, limit: int = 300) -> list[dict]:
    repos, page = [], 1
    while len(repos) < limit:
        r = requests.get(f"{API}/user/repos", headers=_headers(token), timeout=15,
                         params={"per_page": 100, "page": page, "affiliation": "owner", "sort": "pushed"})
        r.raise_for_status()
        batch = r.json()
        repos.extend(batch)
        if len(batch) < 100:
            break
        page += 1
    return repos


def _last_commit(token: str, username: str) -> dict | None:
    r = requests.get(f"{API}/search/commits", headers=_headers(token), timeout=15,
                     params={"q": f"author:{username}", "sort": "committer-date", "order": "desc", "per_page": 1})
    if r.status_code != 200:
        return None
    items = r.json().get("items", [])
    if not items:
        return None
    c = items[0]
    return {
        "at": c.get("commit", {}).get("author", {}).get("date"),
        "repo": c.get("repository", {}).get("full_name"),
        "message": (c.get("commit", {}).get("message") or "").split("\n")[0][:140],
        "url": c.get("html_url"),
    }


def streaks(days: list[dict], today: date) -> tuple[int, int]:
    """(current, longest). Current streak is still alive if you committed yesterday but not yet today."""
    counts = {d["date"]: d["count"] for d in days}
    longest = run = 0
    if days:
        cursor = date.fromisoformat(days[0]["date"])
        last = date.fromisoformat(days[-1]["date"])
        while cursor <= last:
            if counts.get(cursor.isoformat(), 0) > 0:
                run += 1
                longest = max(longest, run)
            else:
                run = 0
            cursor += timedelta(days=1)
    current = 0
    cursor = today if counts.get(today.isoformat(), 0) > 0 else today - timedelta(days=1)
    while counts.get(cursor.isoformat(), 0) > 0:
        current += 1
        cursor -= timedelta(days=1)
    return current, longest


def get_github_overview(token: str, tz_name: str) -> dict:
    warnings: list[str] = []
    user = get_github_user(token)
    username = user["login"]
    today = today_in(tz_name)

    owned_repos, total_commits, total_contrib, days = None, 0, 0, []
    try:
        data = _graphql(token, CAL_QUERY, {"login": username})["user"]
        owned_repos = data["repositories"]["totalCount"]
        coll = data["contributionsCollection"]
        total_commits = coll["totalCommitContributions"]
        cal = coll["contributionCalendar"]
        total_contrib = cal["totalContributions"]
        days = [{"date": d["date"], "count": d["contributionCount"]}
                for w in cal["weeks"] for d in w["contributionDays"]]
    except Exception as error:  # keep going with partial data
        warnings.append(f"Contribution calendar unavailable: {error}")

    repos = []
    try:
        repos = _repos(token)
    except Exception as error:
        warnings.append(f"Repository list unavailable: {error}")

    last_commit = None
    try:
        last_commit = _last_commit(token, username)
    except Exception as error:
        warnings.append(f"Last commit unavailable: {error}")

    counts = {d["date"]: d["count"] for d in days}
    today_count = counts.get(today.isoformat(), 0)
    current, longest = streaks(days, today)
    last_active = max((d["date"] for d in days if d["count"] > 0), default=None)
    last_30 = sum(c for d, c in counts.items() if date.fromisoformat(d) > today - timedelta(days=30))
    active_30 = sum(1 for d, c in counts.items() if c > 0 and date.fromisoformat(d) > today - timedelta(days=30))

    langs = Counter(r["language"] for r in repos if r.get("language") and not r.get("fork"))
    total_lang = sum(langs.values()) or 1
    languages = [{"name": n, "count": c, "percent": round(c * 100 / total_lang)} for n, c in langs.most_common(6)]
    own = [r for r in repos if not r.get("fork")]
    top_repos = sorted(own, key=lambda r: (r.get("stargazers_count", 0), r.get("pushed_at") or ""), reverse=True)[:6]

    return {
        "connected": True,
        "username": username,
        "name": user.get("name"),
        "avatar_url": user.get("avatar_url"),
        "profile_url": user.get("html_url"),
        "bio": user.get("bio"),
        "followers": user.get("followers", 0),
        "following": user.get("following", 0),
        "public_repos": user.get("public_repos", 0),
        "repository_count": owned_repos if owned_repos is not None else len(repos),
        "private_repos": sum(1 for r in repos if r.get("private")),
        "total_stars": sum(r.get("stargazers_count", 0) for r in own),
        "total_commits": total_commits,
        "total_contributions": total_contrib,
        "last_commit": last_commit,
        "last_commit_at": (last_commit or {}).get("at"),
        "last_active_date": last_active,
        "committed_today": today_count > 0,
        "today_count": today_count,
        "current_streak": current,
        "longest_streak": longest,
        "contributions_30d": last_30,
        "active_days_30d": active_30,
        "languages": languages,
        "top_repos": [{
            "name": r["name"], "description": r.get("description"), "language": r.get("language"),
            "stars": r.get("stargazers_count", 0), "forks": r.get("forks_count", 0),
            "pushed_at": r.get("pushed_at"), "url": r.get("html_url"), "private": r.get("private", False),
        } for r in top_repos],
        "calendar": days[-140:],
        "checked_date": today.isoformat(),
        "synced_at": iso(utcnow()),
        "warnings": warnings,
    }
