"""Resume data model, explainable ATS score, job-description matching and AI helpers."""
import re

from backend.services import claude_service

STRONG_VERBS = {
    "built", "developed", "designed", "implemented", "created", "engineered", "led", "launched", "optimized", "improved",
    "reduced", "increased", "automated", "deployed", "architected", "integrated", "analyzed", "trained", "migrated",
    "refactored", "delivered", "shipped", "established", "streamlined", "scaled", "debugged", "tested", "managed",
    "collaborated", "researched", "wrote", "configured", "secured", "mentored", "organized", "won", "achieved", "generated",
}
WEAK_STARTS = ("responsible for", "worked on", "helped", "assisted", "involved in", "participated in", "tried to", "duties")
GOAL_KEYWORDS = {
    "ai": ["python", "machine learning", "deep learning", "pytorch", "tensorflow", "scikit-learn", "pandas", "numpy", "sql", "nlp", "llm", "git", "docker", "fastapi"],
    "backend": ["python", "java", "node.js", "sql", "postgresql", "rest", "api", "docker", "redis", "git", "microservices", "aws"],
    "frontend": ["javascript", "typescript", "react", "html", "css", "git", "responsive", "rest", "tailwind", "testing"],
    "full": ["javascript", "typescript", "react", "node.js", "python", "sql", "rest", "api", "docker", "git", "html", "css"],
    "data": ["python", "sql", "pandas", "statistics", "machine learning", "visualization", "excel", "power bi", "tableau", "numpy"],
    "devops": ["linux", "docker", "kubernetes", "aws", "ci/cd", "git", "terraform", "bash", "monitoring", "jenkins"],
    "mobile": ["flutter", "dart", "kotlin", "android", "ios", "swift", "rest", "firebase", "git"],
    "default": ["data structures", "algorithms", "git", "sql", "python", "java", "oop", "problem solving", "api"],
}
TECH_VOCAB = [
    "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust", "sql", "nosql", "html", "css", "react", "angular", "vue", "next.js",
    "node.js", "express", "django", "flask", "fastapi", "spring", "docker", "kubernetes", "aws", "azure", "gcp", "linux", "git", "github", "ci/cd",
    "jenkins", "terraform", "redis", "kafka", "mongodb", "postgresql", "mysql", "rest", "graphql", "microservices", "api", "machine learning",
    "deep learning", "nlp", "llm", "pytorch", "tensorflow", "scikit-learn", "pandas", "numpy", "data structures", "algorithms", "oop",
    "agile", "scrum", "testing", "unit testing", "pytest", "jest", "tailwind", "redux", "firebase", "flutter", "kotlin", "swift", "android", "ios",
    "tableau", "power bi", "excel", "statistics", "data analysis", "data visualization", "etl", "spark", "hadoop", "airflow", "security",
    "authentication", "oauth", "jwt", "system design", "problem solving", "communication", "teamwork", "leadership", "devops", "cloud",
]
STOP = set("the a an and or of to in for with on at by from as is are be this that will you your we our their it its etc using use work working "
           "experience years year strong good team ability skills skill knowledge required preferred plus including such other more must have has "
           "role job candidate responsibilities requirements looking build building develop developer engineer".split())


# ------------------------------------------------------------------ data shape
def _s(v, n=300) -> str:
    return str(v or "").strip()[:n]


def _list(v, n) -> list:
    return v[:n] if isinstance(v, list) else []


def normalize(data: dict | None) -> dict:
    d = data if isinstance(data, dict) else {}
    p = d.get("personal") if isinstance(d.get("personal"), dict) else {}
    out = {
        "personal": {k: _s(p.get(k), 200) for k in ("name", "email", "phone", "location", "headline", "linkedin", "github", "portfolio")},
        "summary": _s(d.get("summary"), 1200),
        "education": [{"school": _s(e.get("school")), "degree": _s(e.get("degree")), "field": _s(e.get("field")), "start": _s(e.get("start"), 20),
                       "end": _s(e.get("end"), 20), "grade": _s(e.get("grade"), 40)} for e in _list(d.get("education"), 6) if isinstance(e, dict)],
        "experience": [{"company": _s(e.get("company")), "role": _s(e.get("role")), "location": _s(e.get("location"), 80), "start": _s(e.get("start"), 20),
                        "end": _s(e.get("end"), 20), "bullets": [_s(b, 400) for b in _list(e.get("bullets"), 8) if _s(b)]}
                       for e in _list(d.get("experience"), 8) if isinstance(e, dict)],
        "projects": [{"project_id": e.get("project_id") if isinstance(e.get("project_id"), int) else None, "name": _s(e.get("name")), "tech": _s(e.get("tech")),
                      "link": _s(e.get("link")), "bullets": [_s(b, 400) for b in _list(e.get("bullets"), 6) if _s(b)]}
                     for e in _list(d.get("projects"), 8) if isinstance(e, dict)],
        "skills": [{"category": _s(e.get("category"), 60), "items": [_s(i, 40) for i in _list(e.get("items"), 30) if _s(i)]}
                   for e in _list(d.get("skills"), 8) if isinstance(e, dict)],
        "certifications": [{"name": _s(e.get("name")), "issuer": _s(e.get("issuer"), 100), "year": _s(e.get("year"), 10)}
                           for e in _list(d.get("certifications"), 8) if isinstance(e, dict)],
        "achievements": [_s(a, 300) for a in _list(d.get("achievements"), 8) if _s(a)],
    }
    return out


def default_resume(user, profile, github_username: str | None) -> dict:
    return normalize({
        "personal": {"name": user.name, "email": user.email, "github": f"github.com/{github_username}" if github_username else ""},
        "summary": "",
        "skills": [{"category": "Skills", "items": [s.skill for s in profile.skills]}] if profile else [],
    })


def flat_text(r: dict) -> str:
    parts = [r["summary"], r["personal"].get("headline", "")]
    for e in r["experience"]:
        parts += [e["role"], e["company"], *e["bullets"]]
    for e in r["projects"]:
        parts += [e["name"], e["tech"], *e["bullets"]]
    for e in r["skills"]:
        parts += e["items"]
    for e in r["education"]:
        parts += [e["degree"], e["field"], e["school"]]
    parts += [c["name"] for c in r["certifications"]] + r["achievements"]
    return "\n".join(p for p in parts if p).lower()


def _has(text: str, term: str) -> bool:
    return re.search(r"(?<![a-z0-9+#])" + re.escape(term) + r"(?![a-z0-9+#])", text) is not None


# ------------------------------------------------------------------ ATS score
def goal_keywords(goal: str) -> list[str]:
    g = (goal or "").lower()
    for key, words in (("ai", GOAL_KEYWORDS["ai"]), ("machine", GOAL_KEYWORDS["ai"]), ("data sci", GOAL_KEYWORDS["data"]), ("full", GOAL_KEYWORDS["full"]),
                       ("backend", GOAL_KEYWORDS["backend"]), ("frontend", GOAL_KEYWORDS["frontend"]), ("devops", GOAL_KEYWORDS["devops"]),
                       ("cloud", GOAL_KEYWORDS["devops"]), ("mobile", GOAL_KEYWORDS["mobile"])):
        if key in g:
            return words
    return GOAL_KEYWORDS["default"]


def jd_match(text: str, jd: str) -> dict:
    jd_l = jd.lower()
    terms = [t for t in TECH_VOCAB if _has(jd_l, t)]
    freq: dict[str, int] = {}
    for w in re.findall(r"[a-z][a-z0-9+#.\-]{3,}", jd_l):
        if w not in STOP and w not in terms:
            freq[w] = freq.get(w, 0) + 1
    terms += [w for w, c in sorted(freq.items(), key=lambda x: -x[1]) if c >= 2][:10]
    terms = list(dict.fromkeys(terms))[:30]
    matched = [t for t in terms if _has(text, t)]
    missing = [t for t in terms if t not in matched]
    pct = round(len(matched) * 100 / len(terms)) if terms else 0
    return {"percent": pct, "matched": matched, "missing": missing[:15], "total": len(terms)}


def score(resume: dict, goal: str = "", jd: str | None = None) -> dict:
    r = normalize(resume)
    text = flat_text(r)
    checks = []

    def add(name, got, mx, tips):
        checks.append({"name": name, "score": round(got), "max": mx, "tips": tips})

    # contact (10)
    p, tips, got = r["personal"], [], 0
    for key, pts, tip in (("name", 2, "Add your full name."), ("email", 3, "Add a professional email."), ("phone", 2, "Add a phone number."),
                          ("location", 1, "Add your city / country.")):
        got += pts if p.get(key) else 0
        tips += [] if p.get(key) else [tip]
    if p.get("linkedin") or p.get("github"):
        got += 2
    else:
        tips.append("Add your LinkedIn and/or GitHub link.")
    add("Contact details", got, 10, tips)

    # summary (10)
    words = len(r["summary"].split())
    if 25 <= words <= 75:
        add("Summary", 10, 10, [])
    elif words == 0:
        add("Summary", 0, 10, ["Add a 2–3 line summary: who you are, your strongest skills, what you want."])
    else:
        add("Summary", 5, 10, ["Aim for 25–75 words in the summary." if words < 25 else "Shorten the summary to under 75 words."])

    # bullets quality (25)
    bullets = [b for e in r["experience"] + r["projects"] for b in e["bullets"]]
    n = len(bullets)
    if n == 0:
        add("Impact bullets", 0, 25, ["Add 2–4 bullet points per project / experience entry."])
    else:
        starts_strong = sum(1 for b in bullets if b.split()[0].lower().strip("•-*") in STRONG_VERBS) / n
        starts_weak = sum(1 for b in bullets if b.lower().startswith(WEAK_STARTS)) / n
        metrics = sum(1 for b in bullets if re.search(r"\d|%", b)) / n
        good_len = sum(1 for b in bullets if 8 <= len(b.split()) <= 30) / n
        got = min(n, 8) / 8 * 7 + starts_strong * 6 + metrics * 7 + good_len * 5 - starts_weak * 3
        tips = []
        if n < 6: tips.append("Add more bullets (aim for 6+ across projects/experience).")
        if starts_strong < 0.7: tips.append("Start bullets with strong verbs: Built, Designed, Reduced, Deployed…")
        if starts_weak > 0: tips.append("Avoid weak openings like 'Responsible for' / 'Worked on'.")
        if metrics < 0.4: tips.append("Quantify results: numbers, %, users, speed-ups (e.g. 'cut load time by 40%').")
        if good_len < 0.7: tips.append("Keep bullets 8–30 words: one idea each.")
        add("Impact bullets", max(0, got), 25, tips)

    # skills (15)
    items = [i for s in r["skills"] for i in s["items"]]
    wanted = goal_keywords(goal)
    hit = [k for k in wanted if _has(text, k)]
    got = min(len(items), 10) / 10 * 7 + len(hit) / len(wanted) * 8
    tips = []
    if len(items) < 8: tips.append("List at least 8 relevant skills.")
    miss = [k for k in wanted if k not in hit][:5]
    if miss: tips.append("Role keywords missing: " + ", ".join(miss) + " (only add what you really know).")
    add("Skills & keywords", got, 15, tips)

    # education (10)
    ed = [e for e in r["education"] if e["school"] and e["degree"]]
    add("Education", 10 if ed and any(e["end"] for e in ed) else 6 if ed else 0, 10,
        [] if ed and any(e["end"] for e in ed) else ["Add degree, college and graduation year."])

    # projects (15)
    good = [p for p in r["projects"] if p["name"] and p["bullets"]]
    linked = [p for p in good if p["link"] or p["tech"]]
    got = min(len(good), 3) / 3 * 10 + min(len(linked), 2) / 2 * 5
    tips = []
    if len(good) < 2: tips.append("Add at least 2 projects with bullets.")
    if len(linked) < len(good) or not good: tips.append("Give each project a GitHub/live link and its tech stack.")
    add("Projects", got, 15, tips)

    # format / length (15)
    total_words = len(text.split())
    fmt_tips, got = [], 15
    if total_words < 150: got -= 7; fmt_tips.append("Resume looks thin: add more detail (aim 250–600 words).")
    if total_words > 750: got -= 6; fmt_tips.append("Too long: a fresher resume should fit one page (≈ 600 words).")
    if not any(e["start"] for e in r["experience"] + r["education"]): got -= 3; fmt_tips.append("Add dates (month/year) to entries.")
    add("Length & format", max(got, 0), 15, fmt_tips)

    base = sum(c["score"] for c in checks)
    result = {"score": min(100, base), "base_score": min(100, base), "breakdown": checks, "jd": None}
    if jd and jd.strip():
        m = jd_match(text, jd)
        result["jd"] = m
        result["score"] = round(base * 0.75 + m["percent"] * 0.25)
    s = result["score"]
    result["grade"] = "Excellent" if s >= 85 else "Good" if s >= 70 else "Fair" if s >= 50 else "Needs work"
    result["word_count"] = total_words
    return result


# ------------------------------------------------------------------ AI helpers
SYSTEM = ("You are a precise resume coach for students and early-career developers writing ATS-friendly resumes. "
          "Never invent employers, numbers or technologies the user did not provide; if no metric is given, write the bullet without one "
          "and suggest where a real number could go in square brackets like [X%]. Respond with ONLY valid JSON.")


def ai_summary(goal: str, level: str, skills: list[str], projects: list[str], jd: str | None) -> str:
    if claude_service.is_configured():
        try:
            data = claude_service.call_claude_json(SYSTEM, f"""Write a 2-3 sentence resume summary (35-60 words, no first-person pronouns, no clichés).
Goal: {goal}. Level: {level}. Skills: {skills[:15]}. Projects: {projects[:4]}. Target job description (optional): {(jd or '')[:1200]}
Return JSON: {{"summary": "..."}}""", max_tokens=400)
            return str(data["summary"]).strip()
        except Exception:
            pass
    sk = ", ".join(skills[:5]) or "software development"
    pr = f" Built projects including {', '.join(projects[:2])}." if projects else ""
    return f"{level or 'Motivated'} {goal or 'software'} candidate skilled in {sk}.{pr} Seeking an internship to apply problem-solving and engineering fundamentals to real products."


def ai_bullet(text: str, goal: str, jd: str | None) -> list[str]:
    if claude_service.is_configured():
        try:
            data = claude_service.call_claude_json(SYSTEM, f"""Rewrite this resume bullet in 3 stronger variants (start with a strong verb, 12-25 words, ATS-friendly, factual).
Bullet: {text}\nTarget role: {goal}\nJob description (optional): {(jd or '')[:800]}
Return JSON: {{"bullets": ["...", "...", "..."]}}""", max_tokens=500)
            return [str(b).strip() for b in data["bullets"]][:3]
        except Exception:
            pass
    t = re.sub(r"^(responsible for|worked on|helped( to)?|assisted (with|in))\s+", "", text.strip(), flags=re.I)
    return [f"Built {t[0].lower() + t[1:]} [add a result, e.g. reduced X by Y%]" if t else text]


def ai_project_bullets(project: dict, goal: str) -> list[str]:
    if claude_service.is_configured():
        try:
            data = claude_service.call_claude_json(SYSTEM, f"""Write 3-4 resume bullets for this project (strong verbs, 12-25 words each, mention the tech, factual).
Project: {project}\nTarget role: {goal}
Return JSON: {{"bullets": ["..."]}}""", max_tokens=600)
            return [str(b).strip() for b in data["bullets"]][:4]
        except Exception:
            pass
    tech = ", ".join(project.get("tech_stack") or []) or "modern tools"
    desc = (project.get("description") or "").strip().rstrip(".")
    out = [f"Built {project['title']}" + (f" ({desc})" if desc else "") + f" using {tech}."]
    out += [str(h) for h in (project.get("highlights") or [])][:3]
    out.append("Deployed and documented the project on GitHub with a clear README and setup guide.")
    return out[:4]
