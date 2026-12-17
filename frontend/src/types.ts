export interface User {
  id: number; name: string; email: string; email_verified: boolean;
  github_username?: string | null; github_avatar_url?: string | null; google_avatar_url?: string | null;
}
export interface Profile {
  career_goal: string; experience_level: string; experience: string; target: string; timeline: string; daily_time: string; skills: string[];
}
export interface TaskItem { key: string; title: string; type: 'learn' | 'practice' | 'build' | 'revise'; minutes: number; search_query: string; done: boolean }
export interface RoadmapSummary {
  id: number; status: 'generating' | 'ready' | 'failed'; source: string; title: string; summary: string;
  total_weeks: number; weeks_done: number; start_date: string; error?: string | null;
  stats: { total: number; completed: number; percent: number };
  streak: { current: number; longest: number; done_today: boolean };
  today: { week: number; day: number; date: string; finished: boolean; focus: string | null; tasks: TaskItem[] };
}
export interface Topic { title: string; type: TaskItem['type']; minutes: number; search_query: string }
export interface Day { day: number; focus: string; topics: Topic[] }
export interface Week { week: number; title: string; goal: string; outcomes: string[]; project: { title: string; description: string } | null; days: Day[]; fallback?: boolean }
export interface RoadmapFull extends RoadmapSummary { weeks: Week[]; completed_keys: string[] }
export interface CalDay { date: string; count: number }
export interface GitHubData {
  connected: boolean; error?: string; stale?: boolean; username?: string; name?: string; avatar_url?: string; profile_url?: string; bio?: string;
  followers?: number; following?: number; public_repos?: number; repository_count?: number; private_repos?: number; total_stars?: number;
  total_commits?: number; total_contributions?: number; last_commit?: { at: string; repo: string; message: string; url: string } | null;
  last_commit_at?: string | null; last_active_date?: string | null; committed_today?: boolean; today_count?: number;
  current_streak?: number; longest_streak?: number; contributions_30d?: number; active_days_30d?: number;
  languages?: { name: string; count: number; percent: number }[];
  top_repos?: { name: string; description: string | null; language: string | null; stars: number; forks: number; pushed_at: string; url: string; private: boolean }[];
  calendar?: CalDay[]; warnings?: string[]; synced_at?: string;
}
export interface LeetCodeData {
  connected: boolean; error?: string; stale?: boolean; username?: string; real_name?: string; avatar_url?: string; ranking?: number; profile_url?: string;
  solved?: { all: number; easy: number; medium: number; hard: number }; totals?: { all: number; easy: number; medium: number; hard: number };
  streak?: number; active_days?: number; submissions_30d?: number; solved_today?: boolean; solved_today_titles?: string[]; last_solved_at?: string | null;
  recent?: { title: string; url: string; at: string }[];
  daily_challenge?: { title: string; difficulty: string; url: string; number?: string; topics: string[]; acceptance: number } | null; daily_challenge_done?: boolean;
  focus_topics?: { name: string; solved: number }[]; topics?: { name: string; solved: number }[]; calendar?: CalDay[]; warnings?: string[];
}
export interface LinkedInData {
  connected: boolean; url?: string | null; source?: string; connections?: number; new_connections_30d?: number; posts?: number; posts_90d?: number; reactions?: number; comments?: number;
  skills?: string[]; headline?: string; positions?: { title: string; company: string }[]; top_companies?: { name: string; count: number }[];
  last_activity_at?: string | null; days_since_activity?: number | null; inactive_week?: boolean; profile_strength?: number; strength_tips?: string[];
}
export interface Overview {
  user: User; profile: Profile | null; roadmap: RoadmapSummary | null; github: GitHubData; github_calendar: CalDay[];
  leetcode: LeetCodeData; leetcode_calendar: CalDay[]; linkedin: LinkedInData; notifications_unread: number;
  settings: { timezone: string; reminder_hour: number };
}
export interface Notice { id: number; kind: string; title: string; message: string; link: string | null; read: boolean; created_at: string }

export interface ProjectFile { id: number; filename: string; content_type: string; size: number; created_at: string }
export interface Project {
  id: number; title: string; description: string; tech_stack: string[]; repo_url: string | null; live_url: string | null;
  highlights: string[]; status: 'idea' | 'in_progress' | 'completed'; source: string; files: ProjectFile[]; updated_at: string;
}
export interface ProjectIdea { title: string; pitch: string; why: string; difficulty: string; days: number; tech_stack: string[]; features: string[]; resume_bullets: string[] }
export interface ResumeData {
  personal: { name: string; email: string; phone: string; location: string; headline: string; linkedin: string; github: string; portfolio: string };
  summary: string;
  education: { school: string; degree: string; field: string; start: string; end: string; grade: string }[];
  experience: { company: string; role: string; location: string; start: string; end: string; bullets: string[] }[];
  projects: { project_id: number | null; name: string; tech: string; link: string; bullets: string[] }[];
  skills: { category: string; items: string[] }[];
  certifications: { name: string; issuer: string; year: string }[];
  achievements: string[];
}
export interface Ats {
  score: number; base_score: number; grade: string; word_count: number;
  breakdown: { name: string; score: number; max: number; tips: string[] }[];
  jd: { percent: number; matched: string[]; missing: string[]; total: number } | null;
}
export interface ChatMsg { role: 'user' | 'assistant'; content: string }
