"""LeetCode data through LeetCode's public (unofficial) GraphQL endpoint. No login/password needed."""
import json
from datetime import date, datetime, timedelta, timezone

import requests

from backend.services.timeutil import get_tz, iso, today_in, utcnow

URL = "https://leetcode.com/graphql"
HEADERS = {
    "Content-Type": "application/json",
    "Referer": "https://leetcode.com",
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
}

Q_PROFILE = """
query userProfile($username: String!) {
  matchedUser(username: $username) {
    username
    profile { realName ranking userAvatar }
    submitStatsGlobal { acSubmissionNum { difficulty count } }
    userCalendar { streak totalActiveDays submissionCalendar }
  }
  allQuestionsCount { difficulty count }
}"""
Q_RECENT = """
query recent($username: String!) {
  recentAcSubmissionList(username: $username, limit: 30) { title titleSlug timestamp }
}"""
Q_TAGS = """
query tags($username: String!) {
  matchedUser(username: $username) {
    tagProblemCounts {
      advanced { tagName tagSlug problemsSolved }
      intermediate { tagName tagSlug problemsSolved }
      fundamental { tagName tagSlug problemsSolved }
    }
  }
}"""
Q_DAILY = """
query { activeDailyCodingChallengeQuestion { date link question { title titleSlug difficulty questionFrontendId acRate topicTags { name } } } }"""


def _gql(query: str, variables: dict | None = None) -> dict:
    r = requests.post(URL, headers=HEADERS, json={"query": query, "variables": variables or {}}, timeout=20)
    r.raise_for_status()
    data = r.json()
    if data.get("errors") and not data.get("data"):
        raise RuntimeError(data["errors"][0].get("message", "LeetCode error"))
    return data.get("data") or {}


def get_daily_challenge() -> dict | None:
    try:
        d = _gql(Q_DAILY)["activeDailyCodingChallengeQuestion"]
        q = d["question"]
        return {
            "date": d.get("date"),
            "title": q["title"],
            "slug": q["titleSlug"],
            "difficulty": q["difficulty"],
            "number": q.get("questionFrontendId"),
            "acceptance": round(q.get("acRate") or 0, 1),
            "topics": [t["name"] for t in q.get("topicTags", [])],
            "url": "https://leetcode.com" + d["link"],
        }
    except Exception:
        return None


def get_leetcode_overview(username: str, tz_name: str) -> dict:
    warnings: list[str] = []
    data = _gql(Q_PROFILE, {"username": username})
    user = data.get("matchedUser")
    if not user:
        raise ValueError(f'LeetCode user "{username}" was not found.')

    solved = {x["difficulty"]: x["count"] for x in user["submitStatsGlobal"]["acSubmissionNum"]}
    totals = {x["difficulty"]: x["count"] for x in data.get("allQuestionsCount", [])}
    cal = user.get("userCalendar") or {}
    try:
        raw_cal = json.loads(cal.get("submissionCalendar") or "{}")
    except json.JSONDecodeError:
        raw_cal = {}
    calendar = sorted(
        ({"date": datetime.fromtimestamp(int(ts), tz=timezone.utc).date().isoformat(), "count": int(c)}
         for ts, c in raw_cal.items()), key=lambda x: x["date"])

    tz = get_tz(tz_name)
    today = today_in(tz_name)
    recent: list[dict] = []
    try:
        for s in _gql(Q_RECENT, {"username": username}).get("recentAcSubmissionList") or []:
            at = datetime.fromtimestamp(int(s["timestamp"]), tz=timezone.utc)
            recent.append({"title": s["title"], "slug": s["titleSlug"], "at": at.isoformat().replace("+00:00", "Z"),
                           "local_date": at.astimezone(tz).date().isoformat(), "url": f"https://leetcode.com/problems/{s['titleSlug']}/"})
    except Exception as error:
        warnings.append(f"Recent submissions unavailable: {error}")

    solved_today_titles = sorted({s["title"] for s in recent if s["local_date"] == today.isoformat()})
    last_solved_at = recent[0]["at"] if recent else None

    topics: list[dict] = []
    try:
        tags = _gql(Q_TAGS, {"username": username})["matchedUser"]["tagProblemCounts"]
        for level in ("fundamental", "intermediate", "advanced"):
            for t in tags.get(level) or []:
                topics.append({"name": t["tagName"], "slug": t["tagSlug"], "solved": t["problemsSolved"], "level": level})
    except Exception as error:
        warnings.append(f"Topic stats unavailable: {error}")
    topics.sort(key=lambda t: -t["solved"])
    core = {"Array", "String", "Hash Table", "Two Pointers", "Binary Search", "Sliding Window", "Stack", "Linked List",
            "Tree", "Binary Tree", "Graph", "Dynamic Programming", "Greedy", "Backtracking", "Heap (Priority Queue)",
            "Recursion", "Sorting", "Depth-First Search", "Breadth-First Search", "Binary Search Tree", "Trie"}
    have = {t["name"]: t["solved"] for t in topics}
    focus = sorted(((n, have.get(n, 0)) for n in core), key=lambda x: x[1])[:5]

    daily = get_daily_challenge()
    daily_done = bool(daily and any(s["slug"] == daily["slug"] and s["local_date"] == today.isoformat() for s in recent))

    cal_counts = {c["date"]: c["count"] for c in calendar}
    recent_30 = sum(c for d, c in cal_counts.items() if date.fromisoformat(d) > today - timedelta(days=30))

    return {
        "connected": True,
        "username": user["username"],
        "real_name": (user.get("profile") or {}).get("realName"),
        "avatar_url": (user.get("profile") or {}).get("userAvatar"),
        "ranking": (user.get("profile") or {}).get("ranking"),
        "profile_url": f"https://leetcode.com/u/{user['username']}/",
        "solved": {"all": solved.get("All", 0), "easy": solved.get("Easy", 0),
                   "medium": solved.get("Medium", 0), "hard": solved.get("Hard", 0)},
        "totals": {"all": totals.get("All", 0), "easy": totals.get("Easy", 0),
                   "medium": totals.get("Medium", 0), "hard": totals.get("Hard", 0)},
        "streak": cal.get("streak", 0),
        "active_days": cal.get("totalActiveDays", 0),
        "submissions_30d": recent_30,
        "solved_today": bool(solved_today_titles),
        "solved_today_titles": solved_today_titles,
        "last_solved_at": last_solved_at,
        "recent": recent[:8],
        "daily_challenge": daily,
        "daily_challenge_done": daily_done,
        "topics": topics[:12],
        "focus_topics": [{"name": n, "solved": c} for n, c in focus],
        "calendar": calendar[-140:],
        "checked_date": today.isoformat(),
        "synced_at": iso(utcnow()),
        "warnings": warnings,
    }
