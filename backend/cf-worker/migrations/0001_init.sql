-- 資訊課程島 Cloudflare D1 (SQLite) 初始化結構
-- 透過 teacher_id 嚴格隔離多校／多師資料，並以複合主鍵與索引避免全表掃描與重複寫入。

CREATE TABLE IF NOT EXISTS teachers (
  teacher_id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  account TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_sessions (
  token_hash TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_teacher_sessions_expires
  ON teacher_sessions (expires_at);

CREATE TABLE IF NOT EXISTS teacher_configs (
  teacher_id TEXT PRIMARY KEY,
  announcement TEXT NOT NULL DEFAULT '',
  target_island TEXT NOT NULL DEFAULT '',
  task_link_title TEXT NOT NULL DEFAULT '',
  task_link_url TEXT NOT NULL DEFAULT '',
  map_season TEXT NOT NULL DEFAULT 'standard',
  unlock_citadel TEXT NOT NULL DEFAULT 'false',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rosters (
  teacher_id TEXT NOT NULL,
  class_name TEXT NOT NULL,
  seat INTEGER NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (teacher_id, class_name, seat)
);

CREATE TABLE IF NOT EXISTS students (
  teacher_id TEXT NOT NULL,
  student_key TEXT NOT NULL,
  grade TEXT NOT NULL,
  class_name TEXT NOT NULL,
  seat INTEGER NOT NULL,
  name TEXT NOT NULL,
  total_score INTEGER NOT NULL DEFAULT 0,
  crown_count INTEGER NOT NULL DEFAULT 0,
  pin_hash TEXT NOT NULL DEFAULT '',
  student_token TEXT NOT NULL DEFAULT '',
  avatar_json TEXT NOT NULL DEFAULT '',
  progress_json TEXT NOT NULL DEFAULT '[]',
  first_login_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (teacher_id, student_key)
);
CREATE INDEX IF NOT EXISTS idx_students_teacher_lb
  ON students (teacher_id, grade, total_score DESC, crown_count DESC, seat ASC);
CREATE INDEX IF NOT EXISTS idx_students_global_lb
  ON students (grade, total_score DESC, crown_count DESC, seat ASC);
CREATE INDEX IF NOT EXISTS idx_students_teacher_cls_seat
  ON students (teacher_id, class_name, seat);

CREATE TABLE IF NOT EXISTS quiz_history (
  teacher_id TEXT NOT NULL,
  class_name TEXT NOT NULL,
  seat INTEGER NOT NULL,
  eid TEXT NOT NULL,
  event_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (teacher_id, class_name, seat, eid)
);

CREATE TABLE IF NOT EXISTS wrong_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  grade TEXT NOT NULL,
  class_name TEXT NOT NULL,
  seat INTEGER NOT NULL,
  name TEXT NOT NULL,
  unit_id TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  question_key TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wrong_logs_teacher_cls_seat
  ON wrong_logs (teacher_id, class_name, seat);

CREATE TABLE IF NOT EXISTS wrong_attempts (
  teacher_id TEXT NOT NULL,
  student_key TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  PRIMARY KEY (teacher_id, student_key, attempt_id)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id TEXT NOT NULL,
  eid TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  class_name TEXT NOT NULL,
  seat INTEGER NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  island TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  term TEXT NOT NULL,
  score REAL,
  correct INTEGER,
  total INTEGER,
  sec REAL,
  detail_json TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  UNIQUE (teacher_id, eid)
);
