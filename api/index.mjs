var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/sqliteAdapter.ts
import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
function isTursoMode() {
  return Boolean(TURSO_URL);
}
async function getLocalDb() {
  if (!localDbInstance) {
    if (process.env.VERCEL && !isTursoMode()) {
      throw new Error(
        "TURSO_DATABASE_URL is not configured in Vercel Environment Variables. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel Settings -> Environment Variables and Redeploy."
      );
    }
    const { DatabaseSync } = await import("node:sqlite");
    fs.mkdirSync(DATA_DIR, { recursive: true });
    localDbInstance = new DatabaseSync(DB_PATH);
    localDbInstance.exec("PRAGMA journal_mode = WAL;");
    localDbInstance.exec("PRAGMA foreign_keys = ON;");
  }
  return localDbInstance;
}
function getTursoClient() {
  if (!tursoClientInstance) {
    tursoClientInstance = createClient({
      url: TURSO_URL,
      authToken: TURSO_TOKEN || void 0
    });
  }
  return tursoClientInstance;
}
function normalizeLocalParams(params) {
  return params.map((p) => p === void 0 ? null : p);
}
function normalizeTursoParams(params) {
  return params.map((p) => p === void 0 ? null : p);
}
async function dbExec(sql) {
  if (isTursoMode()) {
    await getTursoClient().executeMultiple(sql);
    return;
  }
  const db2 = await getLocalDb();
  db2.exec(sql);
}
async function dbGet(sql, ...params) {
  if (isTursoMode()) {
    const res = await getTursoClient().execute({
      sql,
      args: normalizeTursoParams(params)
    });
    const row = res.rows[0];
    return row ? { ...row } : void 0;
  }
  const db2 = await getLocalDb();
  return db2.prepare(sql).get(...normalizeLocalParams(params));
}
async function dbAll(sql, ...params) {
  if (isTursoMode()) {
    const res = await getTursoClient().execute({
      sql,
      args: normalizeTursoParams(params)
    });
    return res.rows.map((r) => ({ ...r }));
  }
  const db2 = await getLocalDb();
  return db2.prepare(sql).all(...normalizeLocalParams(params));
}
async function dbRun(sql, ...params) {
  if (isTursoMode()) {
    const res = await getTursoClient().execute({
      sql,
      args: normalizeTursoParams(params)
    });
    return { changes: Number(res.rowsAffected ?? 0) };
  }
  const db2 = await getLocalDb();
  const info = db2.prepare(sql).run(...normalizeLocalParams(params));
  return { changes: Number(info.changes ?? 0) };
}
async function dbClose() {
  if (tursoClientInstance) {
    tursoClientInstance.close();
    tursoClientInstance = null;
  }
  if (localDbInstance) {
    localDbInstance.close();
    localDbInstance = null;
  }
}
var TURSO_URL, TURSO_TOKEN, DATA_DIR, DB_PATH, localDbInstance, tursoClientInstance, db;
var init_sqliteAdapter = __esm({
  "server/sqliteAdapter.ts"() {
    TURSO_URL = (process.env.TURSO_DATABASE_URL || "").trim();
    TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || "").trim();
    DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : process.env.VERCEL ? "/tmp/mydayos-data" : path.resolve(process.cwd(), "data");
    DB_PATH = path.join(DATA_DIR, "mydayos.sqlite");
    localDbInstance = null;
    tursoClientInstance = null;
    db = {
      exec: dbExec,
      close: dbClose,
      prepare(sql) {
        return {
          get: (...params) => dbGet(sql, ...params),
          all: (...params) => dbAll(sql, ...params),
          run: (...params) => dbRun(sql, ...params)
        };
      }
    };
  }
});

// src/utils/dateLogic.ts
function getTodayInTimezone(tz = DEFAULT_TIMEZONE, now = /* @__PURE__ */ new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}
function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}
function getDayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function doesRoutineOccurOnDate(routine, targetDate) {
  if (targetDate < routine.date) return false;
  if (routine.endDate && targetDate > routine.endDate) return false;
  if (routine.recurrence === "none") {
    return routine.date === targetDate;
  }
  if (routine.recurrence === "daily") {
    return true;
  }
  if (routine.recurrence === "weekly") {
    return getDayOfWeek(routine.date) === getDayOfWeek(targetDate);
  }
  if (routine.recurrence === "selected_days") {
    const dow = getDayOfWeek(targetDate);
    return Array.isArray(routine.selectedDays) && routine.selectedDays.includes(dow);
  }
  return false;
}
var DEFAULT_TIMEZONE;
var init_dateLogic = __esm({
  "src/utils/dateLogic.ts"() {
    DEFAULT_TIMEZONE = "Asia/Kolkata";
  }
});

// src/utils/analyticsLogic.ts
function computeDailyProductivityScore(params) {
  const {
    routinesTotal,
    routinesCompleted,
    tasksTotal,
    tasksCompleted,
    focusMinutes,
    habitsDone,
    habitsTotal
  } = params;
  const hasAnyPlanned = routinesTotal > 0 || tasksTotal > 0 || habitsTotal > 0 || focusMinutes > 0;
  if (!hasAnyPlanned) return 0;
  let weightSum = 0;
  let scoreSum = 0;
  if (routinesTotal > 0) {
    weightSum += 0.35;
    scoreSum += 0.35 * (routinesCompleted / routinesTotal);
  }
  if (tasksTotal > 0) {
    weightSum += 0.35;
    scoreSum += 0.35 * (tasksCompleted / tasksTotal);
  }
  if (habitsTotal > 0) {
    weightSum += 0.15;
    scoreSum += 0.15 * (habitsDone / habitsTotal);
  }
  if (focusMinutes > 0 || weightSum > 0) {
    weightSum += 0.15;
    scoreSum += 0.15 * Math.min(1, focusMinutes / 90);
  }
  return Math.round(scoreSum / weightSum * 100);
}
function calculateHabitStreak(habit, todayDate) {
  const completedSet = new Set(
    (habit.entries || []).filter((e) => e.completed).map((e) => e.date)
  );
  let streak = 0;
  let cursor = completedSet.has(todayDate) ? todayDate : addDays(todayDate, -1);
  while (completedSet.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
function buildDateRangeAnalytics(params) {
  const {
    endDate,
    daysCount,
    routines,
    routineOccurrences,
    tasks,
    studySessions,
    workSessions,
    focusSessions,
    habits
  } = params;
  const occMap = /* @__PURE__ */ new Map();
  for (const occ of routineOccurrences) {
    occMap.set(`${occ.routineId}::${occ.date}`, occ.status);
  }
  const points = [];
  for (let offset = daysCount - 1; offset >= 0; offset--) {
    const date = addDays(endDate, -offset);
    const dayRoutines = routines.filter((r) => doesRoutineOccurOnDate(r, date));
    const routinesCompleted = dayRoutines.filter(
      (r) => occMap.get(`${r.id}::${date}`) === "completed"
    ).length;
    const dayTasks = tasks.filter((t) => t.dueDate === date);
    const tasksCompleted = dayTasks.filter((t) => t.status === "Completed").length;
    const studyMinutes = studySessions.filter((s) => s.date === date).reduce((sum, s) => sum + s.durationMinutes, 0);
    const workMinutes = workSessions.filter((w) => w.date === date).reduce((sum, w) => sum + w.durationMinutes, 0);
    const focusMinutes = focusSessions.filter((f) => f.date === date).reduce((sum, f) => sum + f.actualMinutes, 0);
    const habitsDone = habits.filter(
      (h) => h.entries.some((e) => e.date === date && e.completed)
    ).length;
    const score = computeDailyProductivityScore({
      routinesTotal: dayRoutines.length,
      routinesCompleted,
      tasksTotal: dayTasks.length,
      tasksCompleted,
      focusMinutes,
      habitsDone,
      habitsTotal: habits.length
    });
    const [, m, d] = date.split("-");
    points.push({
      date,
      label: `${d}/${m}`,
      score,
      tasksCompleted,
      tasksTotal: dayTasks.length,
      routinesCompleted,
      routinesTotal: dayRoutines.length,
      studyMinutes,
      workMinutes,
      focusMinutes
    });
  }
  return points;
}
var init_analyticsLogic = __esm({
  "src/utils/analyticsLogic.ts"() {
    init_dateLogic();
  }
});

// server/db.ts
import crypto from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
function initDatabase() {
  if (!initDatabasePromise) {
    initDatabasePromise = runInitDatabase().catch((err) => {
      initDatabasePromise = null;
      throw err;
    });
  }
  return initDatabasePromise;
}
async function runInitDatabase() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      user_id TEXT PRIMARY KEY,
      json_data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS routines (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      date TEXT NOT NULL,
      end_date TEXT,
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      recurrence TEXT NOT NULL DEFAULT 'daily',
      selected_days TEXT NOT NULL DEFAULT '[]',
      reminder_minutes INTEGER NOT NULL DEFAULT 10,
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS routine_occurrences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      routine_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL,
      completed_at TEXT,
      skipped_reason TEXT,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, routine_id, date),
      FOREIGN KEY(routine_id) REFERENCES routines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL,
      due_time TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Not Started',
      recurrence TEXT NOT NULL DEFAULT 'none',
      reminder_minutes INTEGER NOT NULL DEFAULT 15,
      notes TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      skipped_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subtasks (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      title TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      category TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#6b9cff',
      location TEXT NOT NULL DEFAULT '',
      recurrence TEXT NOT NULL DEFAULT 'none',
      notes TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'local',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      start_date TEXT NOT NULL,
      target_date TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      priority TEXT NOT NULL DEFAULT 'Medium',
      notes TEXT NOT NULL DEFAULT '',
      reminder_date TEXT,
      completion_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      goal_id TEXT NOT NULL,
      title TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      target_date TEXT,
      FOREIGN KEY(goal_id) REFERENCES goals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      weekly_target INTEGER NOT NULL DEFAULT 7,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS habit_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      habit_id TEXT NOT NULL,
      date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(habit_id, date),
      FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_subjects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      chapters_total INTEGER NOT NULL DEFAULT 10,
      chapters_completed INTEGER NOT NULL DEFAULT 0,
      next_revision_date TEXT NOT NULL DEFAULT '',
      target_hours INTEGER NOT NULL DEFAULT 20,
      notes TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#6b9cff',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      date TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(subject_id) REFERENCES study_subjects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS work_projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      client_or_team TEXT NOT NULL DEFAULT '',
      deadline TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Active',
      progress INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS work_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      date TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(project_id) REFERENCES work_projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      mode TEXT NOT NULL,
      planned_minutes INTEGER NOT NULL,
      actual_minutes INTEGER NOT NULL,
      linked_type TEXT NOT NULL DEFAULT 'none',
      linked_id TEXT NOT NULL DEFAULT '',
      linked_title TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Personal',
      tags TEXT NOT NULL DEFAULT '[]',
      pinned INTEGER NOT NULL DEFAULT 0,
      linked_date TEXT,
      linked_task_id TEXT,
      linked_goal_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT 'Focused',
      reflection TEXT NOT NULL DEFAULT '',
      achievements TEXT NOT NULL DEFAULT '',
      gratitude TEXT NOT NULL DEFAULT '',
      locked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, date)
    );

    CREATE TABLE IF NOT EXISTS daily_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      productivity_score INTEGER NOT NULL DEFAULT 0,
      summary_note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, date)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      date TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      snoozed_until TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      model TEXT,
      thinking_used INTEGER NOT NULL DEFAULT 0,
      image_attached INTEGER NOT NULL DEFAULT 0,
      proposed_actions TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alarms (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      reminder_note TEXT NOT NULL DEFAULT '',
      alarm_type TEXT NOT NULL DEFAULT 'custom',
      time TEXT NOT NULL,
      repeat_mode TEXT NOT NULL DEFAULT 'daily',
      selected_days TEXT NOT NULL DEFAULT '[]',
      interval_minutes INTEGER NOT NULL DEFAULT 60,
      start_time TEXT NOT NULL DEFAULT '08:00',
      end_time TEXT NOT NULL DEFAULT '21:00',
      tone TEXT NOT NULL DEFAULT 'crystal',
      enabled INTEGER NOT NULL DEFAULT 1,
      snooze_minutes INTEGER NOT NULL DEFAULT 5,
      last_triggered_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS diary_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      entry_time TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      activity TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Personal',
      mood TEXT NOT NULL DEFAULT 'Calm',
      energy INTEGER NOT NULL DEFAULT 4,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS water_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      glasses INTEGER NOT NULL DEFAULT 0,
      target_glasses INTEGER NOT NULL DEFAULT 8,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, date),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS water_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      amount_ml INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tracker_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      tracker_key TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      value_number REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT '',
      label TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS custom_trackers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      daily_target REAL NOT NULL DEFAULT 1,
      icon TEXT NOT NULL DEFAULT 'sparkles',
      color TEXT NOT NULL DEFAULT '#5487FF',
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS handwriting_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'mixed',
      generation_status TEXT NOT NULL DEFAULT 'draft',
      is_default INTEGER NOT NULL DEFAULT 0,
      ink_color TEXT NOT NULL DEFAULT '#1b3b72',
      slant_deg REAL NOT NULL DEFAULT -1.5,
      letter_spacing REAL NOT NULL DEFAULT 0,
      line_scale REAL NOT NULL DEFAULT 1.0,
      paper_style TEXT NOT NULL DEFAULT 'classic-ruled',
      page_size TEXT NOT NULL DEFAULT 'a4',
      orientation TEXT NOT NULL DEFAULT 'portrait',
      margin_mm REAL NOT NULL DEFAULT 18,
      font_size REAL NOT NULL DEFAULT 24,
      show_page_numbers INTEGER NOT NULL DEFAULT 1,
      show_date_header INTEGER NOT NULL DEFAULT 1,
      thumb_url TEXT NOT NULL DEFAULT '',
      sample_images_json TEXT NOT NULL DEFAULT '[]',
      glyph_count INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS handwriting_glyphs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      profile_id TEXT NOT NULL,
      char TEXT NOT NULL,
      data_url TEXT NOT NULL,
      aspect REAL NOT NULL DEFAULT 0.72,
      source TEXT NOT NULL DEFAULT 'draw',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, profile_id, char),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(profile_id) REFERENCES handwriting_profiles(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_hw_glyphs_profile_char ON handwriting_glyphs(user_id, profile_id, char);

    CREATE TABLE IF NOT EXISTS ai_memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Personal',
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS export_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      export_type TEXT NOT NULL,
      filename TEXT NOT NULL DEFAULT '',
      format TEXT NOT NULL DEFAULT 'pdf',
      entry_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_verifications (
      doc_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      prepared_by TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      content_sha256 TEXT NOT NULL,
      disclosure TEXT NOT NULL DEFAULT 'Digitally generated in my personal handwriting style',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      revoked_at TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_diary_logs_user_date ON diary_logs(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_water_entries_user_date ON water_entries(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_tracker_entries_user_date ON tracker_entries(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON tasks(user_id, due_date);
    CREATE INDEX IF NOT EXISTS idx_alarms_user_enabled ON alarms(user_id, enabled);
    CREATE INDEX IF NOT EXISTS idx_doc_verifications_user ON document_verifications(user_id, created_at);
  `);
  const ensureColumn = async (table, column, definition) => {
    const cols = await db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) {
      await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };
  await ensureColumn("notes", "archived", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("journal_entries", "title", "TEXT NOT NULL DEFAULT ''");
  await ensureColumn("journal_entries", "entry_type", "TEXT NOT NULL DEFAULT 'text'");
  await ensureColumn("journal_entries", "original_transcript", "TEXT NOT NULL DEFAULT ''");
  await ensureColumn("journal_entries", "edited_text", "TEXT NOT NULL DEFAULT ''");
  await ensureColumn("journal_entries", "handwriting_profile_id", "TEXT NOT NULL DEFAULT ''");
  await ensureColumn("journal_entries", "tags_json", "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn("journal_entries", "archived", "INTEGER NOT NULL DEFAULT 0");
  await ensureDefaultUserAndSeed();
  await ensureStarterAlarmsAndDiary();
  await ensureStarterTrackers();
  await ensureDefaultHandwritingProfile();
  try {
    await db.prepare("UPDATE users SET name = 'Raa' WHERE id = 'u_default' OR email = 'vadhel.madhu@gmail.com'").run();
  } catch {
  }
}
function uid(prefix = "id") {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const hashBuf = Buffer.from(hash, "hex");
  if (derived.length !== hashBuf.length) return false;
  return crypto.timingSafeEqual(derived, hashBuf);
}
async function logActivity(userId, action, entityType, entityId, detail = "") {
  await db.prepare(
    "INSERT INTO activity_logs (id, user_id, action, entity_type, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(uid("log"), userId, action, entityType, entityId, detail, (/* @__PURE__ */ new Date()).toISOString());
}
async function ensureDefaultUserAndSeed() {
  const countRow = await db.prepare("SELECT COUNT(*) as cnt FROM users").get();
  if (countRow.cnt > 0) return;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const today = getTodayInTimezone("Asia/Kolkata");
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const tomorrow = addDays(today, 1);
  const nextWeek = addDays(today, 6);
  const userId = "u_default";
  await db.prepare(
    "INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(userId, "Madhu", "vadhel.madhu@gmail.com", hashPassword("mydayos2026"), "owner", nowIso);
  await db.prepare("INSERT INTO settings (user_id, json_data, updated_at) VALUES (?, ?, ?)").run(
    userId,
    JSON.stringify(DEFAULT_SETTINGS),
    nowIso
  );
  const r1 = uid("rtn");
  const r2 = uid("rtn");
  const r3 = uid("rtn");
  const r4 = uid("rtn");
  const r5 = uid("rtn");
  const insertRoutine = db.prepare(`
    INSERT INTO routines (id, user_id, title, description, start_time, end_time, date, category, priority, recurrence, selected_days, reminder_minutes, notes, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertRoutine.run(r1, userId, "Morning Sunlight & Hydration", "15 min fresh air walk, 500ml water, light stretching", "06:30", "07:00", twoDaysAgo, "Health", "High", "daily", "[]", 10, "Start the day energized without checking phone first.", 1, nowIso, nowIso);
  await insertRoutine.run(r2, userId, "Deep Study Block", "Focused conceptual learning and chapter notes", "08:30", "10:00", twoDaysAgo, "Study", "High", "daily", "[]", 15, "Keep phone in Focus Mode.", 2, nowIso, nowIso);
  await insertRoutine.run(r3, userId, "Core Work Sprint", "Execute highest-leverage daily deliverables", "11:00", "13:00", twoDaysAgo, "Work", "Urgent", "daily", "[]", 10, "Review deliverables before lunch.", 3, nowIso, nowIso);
  await insertRoutine.run(r4, userId, "Evening Mobility & Walk", "30 min outdoor walk to reset energy", "17:45", "18:30", twoDaysAgo, "Exercise", "Medium", "daily", "[]", 10, "", 4, nowIso, nowIso);
  await insertRoutine.run(r5, userId, "Night Review & Tomorrow Plan", "Reflect on wins and prepare tomorrow schedule", "21:30", "22:00", twoDaysAgo, "Personal", "High", "daily", "[]", 15, "Write 3 wins in Daily Journal.", 5, nowIso, nowIso);
  const insertOcc = db.prepare(`
    INSERT INTO routine_occurrences (id, user_id, routine_id, date, status, completed_at, skipped_reason, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertOcc.run(uid("occ"), userId, r1, yesterday, "completed", `${yesterday}T07:02:00.000Z`, null, "Felt refreshed", nowIso);
  await insertOcc.run(uid("occ"), userId, r2, yesterday, "completed", `${yesterday}T10:05:00.000Z`, null, "Finished 2 chapters", nowIso);
  await insertOcc.run(uid("occ"), userId, r3, yesterday, "completed", `${yesterday}T13:00:00.000Z`, null, "", nowIso);
  await insertOcc.run(uid("occ"), userId, r4, yesterday, "skipped", null, "Heavy evening rain outside", "Rescheduled stretching indoors", nowIso);
  await insertOcc.run(uid("occ"), userId, r5, yesterday, "completed", `${yesterday}T22:00:00.000Z`, null, "", nowIso);
  await insertOcc.run(uid("occ"), userId, r1, twoDaysAgo, "completed", `${twoDaysAgo}T07:00:00.000Z`, null, "", nowIso);
  await insertOcc.run(uid("occ"), userId, r2, twoDaysAgo, "completed", `${twoDaysAgo}T10:00:00.000Z`, null, "", nowIso);
  await insertOcc.run(uid("occ"), userId, r3, twoDaysAgo, "completed", `${twoDaysAgo}T13:00:00.000Z`, null, "", nowIso);
  await insertOcc.run(uid("occ"), userId, r1, today, "completed", `${today}T07:05:00.000Z`, null, "", nowIso);
  const t1 = uid("tsk");
  const t2 = uid("tsk");
  const t3 = uid("tsk");
  const t4 = uid("tsk");
  const t5 = uid("tsk");
  const insertTask = db.prepare(`
    INSERT INTO tasks (id, user_id, title, description, due_date, due_time, category, priority, status, recurrence, reminder_minutes, notes, completed_at, skipped_reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertTask.run(t1, userId, "Finalize Weekly Study Roadmap", "Break down chapters and revision slots for the next 7 days", today, "10:30", "Study", "High", "In Progress", "none", 15, "Prioritize weak topics first", null, null, nowIso, nowIso);
  await insertTask.run(t2, userId, "Prepare Project Architecture Brief", "Draft clean milestones and timeline", today, "14:30", "Work", "Urgent", "Not Started", "none", 30, "", null, null, nowIso, nowIso);
  await insertTask.run(t3, userId, "Evening Grocery & Family Check-in", "Pick up fresh fruits and call parents", today, "19:00", "Family", "Medium", "Not Started", "none", 15, "", null, null, nowIso, nowIso);
  await insertTask.run(t4, userId, "System Architecture Notes Review", "Completed yesterday evening review", yesterday, "16:00", "Learning", "High", "Completed", "none", 15, "All key diagrams summarized", `${yesterday}T16:40:00.000Z`, null, nowIso, nowIso);
  await insertTask.run(t5, userId, "Organize Digital Workspace Folders", "Archive old invoices and backup receipts", yesterday, "18:00", "Personal", "Medium", "Not Started", "none", 0, "Carried forward to Recovery Center", null, null, nowIso, nowIso);
  await db.prepare("INSERT INTO subtasks (id, task_id, title, completed) VALUES (?, ?, ?, ?)").run(uid("sub"), t1, "Audit pending chapters", 1);
  await db.prepare("INSERT INTO subtasks (id, task_id, title, completed) VALUES (?, ?, ?, ?)").run(uid("sub"), t1, "Assign revision dates", 0);
  const insertEvent = db.prepare(`
    INSERT INTO calendar_events (id, user_id, title, description, date, start_time, end_time, category, color, location, recurrence, notes, source, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertEvent.run(uid("evt"), userId, "Weekly Planning & Alignment", "Review goals, study hours, and upcoming milestones", today, "16:00", "16:45", "Personal", "#6b9cff", "Home Desk", "weekly", "", "local", nowIso, nowIso);
  await insertEvent.run(uid("evt"), userId, "Skill Lab Practice Session", "Hands-on coding & problem solving", tomorrow, "10:00", "11:30", "Study", "#a78bfa", "Workspace", "none", "", "local", nowIso, nowIso);
  await insertEvent.run(uid("evt"), userId, "Project Milestone Check-in", "Evaluate sprint deliverables", addDays(today, 3), "15:00", "16:00", "Work", "#38bdf8", "Online", "none", "", "local", nowIso, nowIso);
  const g1 = uid("gol");
  const g2 = uid("gol");
  await db.prepare(`
    INSERT INTO goals (id, user_id, title, description, category, start_date, target_date, progress, status, priority, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(g1, userId, "Complete Full-Stack Mastery Track", "Consistent 90-minute daily deep study with weekly mini-projects", "Study", addDays(today, -14), addDays(today, 30), 62, "Active", "High", "Stay consistent 6 days a week.", nowIso, nowIso);
  await db.prepare(`
    INSERT INTO goals (id, user_id, title, description, category, start_date, target_date, progress, status, priority, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(g2, userId, "30-Day Morning Energy & Fitness Consistency", "Morning sunlight, 30m walk, and hydration", "Health", addDays(today, -10), addDays(today, 20), 45, "Active", "Medium", "", nowIso, nowIso);
  await db.prepare("INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)").run(uid("mls"), g1, "Core Fundamentals & Data Structures", 1, addDays(today, -3));
  await db.prepare("INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)").run(uid("mls"), g1, "Database & API Architecture", 1, today);
  await db.prepare("INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)").run(uid("mls"), g1, "Capstone Production Deployment", 0, nextWeek);
  const h1 = uid("hab");
  const h2 = uid("hab");
  const h3 = uid("hab");
  await db.prepare("INSERT INTO habits (id, user_id, title, category, weekly_target, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(h1, userId, "2.5L Hydration", "Health", 7, "Track bottle refills", nowIso, nowIso);
  await db.prepare("INSERT INTO habits (id, user_id, title, category, weekly_target, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(h2, userId, "Zero-Distraction Focus (60m+)", "Work", 6, "", nowIso, nowIso);
  await db.prepare("INSERT INTO habits (id, user_id, title, category, weekly_target, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(h3, userId, "Evening Reading (20 mins)", "Learning", 5, "", nowIso, nowIso);
  const insertHabEntry = db.prepare("INSERT INTO habit_entries (id, user_id, habit_id, date, completed, notes) VALUES (?, ?, ?, ?, ?, ?)");
  await insertHabEntry.run(uid("hbe"), userId, h1, twoDaysAgo, 1, "");
  await insertHabEntry.run(uid("hbe"), userId, h1, yesterday, 1, "");
  await insertHabEntry.run(uid("hbe"), userId, h1, today, 1, "");
  await insertHabEntry.run(uid("hbe"), userId, h2, twoDaysAgo, 1, "");
  await insertHabEntry.run(uid("hbe"), userId, h2, yesterday, 1, "");
  await insertHabEntry.run(uid("hbe"), userId, h3, yesterday, 1, "");
  const s1 = uid("sub");
  const s2 = uid("sub");
  await db.prepare("INSERT INTO study_subjects (id, user_id, name, chapters_total, chapters_completed, next_revision_date, target_hours, notes, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(s1, userId, "System Design & Architecture", 12, 7, tomorrow, 30, "Focus on distributed caching & storage", "#6b9cff", nowIso, nowIso);
  await db.prepare("INSERT INTO study_subjects (id, user_id, name, chapters_total, chapters_completed, next_revision_date, target_hours, notes, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(s2, userId, "Applied AI & Prompt Engineering", 8, 5, addDays(today, 2), 20, "Practice tool-use patterns", "#a78bfa", nowIso, nowIso);
  await db.prepare("INSERT INTO study_sessions (id, user_id, subject_id, date, duration_minutes, topic, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(uid("sts"), userId, s1, yesterday, 75, "Database Indexing & WAL", "Great clarity", nowIso);
  await db.prepare("INSERT INTO study_sessions (id, user_id, subject_id, date, duration_minutes, topic, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(uid("sts"), userId, s2, twoDaysAgo, 60, "Multimodal Reasoning", "", nowIso);
  const w1 = uid("wrk");
  await db.prepare("INSERT INTO work_projects (id, user_id, title, client_or_team, deadline, priority, status, progress, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(w1, userId, "MY DAY OS Personal Productivity Rollout", "Personal Ops", nextWeek, "High", "Active", 68, "Keep daily progress synced.", nowIso, nowIso);
  await db.prepare("INSERT INTO work_sessions (id, user_id, project_id, date, duration_minutes, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(uid("wks"), userId, w1, yesterday, 110, "Completed core planning workflow", nowIso);
  await db.prepare("INSERT INTO focus_sessions (id, user_id, date, mode, planned_minutes, actual_minutes, linked_type, linked_id, linked_title, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(uid("fcs"), userId, yesterday, "pomodoro", 50, 50, "study", s1, "System Design & Architecture", `${yesterday}T08:30:00.000Z`, `${yesterday}T09:20:00.000Z`);
  await db.prepare("INSERT INTO focus_sessions (id, user_id, date, mode, planned_minutes, actual_minutes, linked_type, linked_id, linked_title, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(uid("fcs"), userId, today, "pomodoro", 25, 25, "task", t1, "Finalize Weekly Study Roadmap", `${today}T08:40:00.000Z`, `${today}T09:05:00.000Z`);
  await db.prepare("INSERT INTO notes (id, user_id, title, content, category, tags, pinned, linked_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(uid("not"), userId, "Weekly Clarity Principles", "1. Protect the first 90 minutes for deep study.\n2. Never skip evening review.\n3. Keep tasks date-bound and realistic.", "Personal", JSON.stringify(["clarity", "focus"]), 1, today, nowIso, nowIso);
  await db.prepare("INSERT INTO journal_entries (id, user_id, date, mood, reflection, achievements, gratitude, locked, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(uid("jrn"), userId, yesterday, "Calm & Productive", "Maintained morning energy and finished two deep blocks cleanly. Missed outdoor walk due to rain, compensated with light indoor mobility.", "Completed Database Indexing chapter and Architecture Notes Review.", "Grateful for peaceful focus time and supportive family.", 1, nowIso, nowIso);
  await db.prepare("INSERT INTO notifications (id, user_id, title, message, type, date, read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(uid("ntf"), userId, "Overdue Task in Recovery Center", '"Organize Digital Workspace Folders" from yesterday is ready to reschedule or skip with a reason.', "task", today, 0, nowIso);
  await db.prepare("INSERT INTO notifications (id, user_id, title, message, type, date, read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(uid("ntf"), userId, "Daily Planning Ready", "Your schedule and goals for today are loaded in Asia/Kolkata timezone.", "system", today, 0, nowIso);
}
async function ensureStarterAlarmsAndDiary() {
  const firstUser = await db.prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1").get();
  if (!firstUser) return;
  const userId = firstUser.id;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const today = getTodayInTimezone("Asia/Kolkata");
  const yesterday = addDays(today, -1);
  const alarmCnt = (await db.prepare("SELECT COUNT(*) as c FROM alarms WHERE user_id = ?").get(userId)).c;
  if (alarmCnt === 0) {
    const insertAlarm = db.prepare(`
      INSERT INTO alarms (id, user_id, title, reminder_note, alarm_type, time, repeat_mode, selected_days, interval_minutes, start_time, end_time, tone, enabled, snooze_minutes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    await insertAlarm.run(uid("alm"), userId, "Morning Wake-Up Alarm", "Wake up fresh, stretch for 5 minutes & drink warm water", "wakeup", "06:15", "daily", "[]", 60, "06:15", "06:15", "sunrise", 1, 5, nowIso, nowIso);
    await insertAlarm.run(uid("alm"), userId, "Drink Water (Hydration)", "Drink 1 glass (250ml) of water to stay energized & focused", "water", "08:00", "interval", "[]", 90, "08:00", "21:00", "waterdrop", 1, 10, nowIso, nowIso);
    await insertAlarm.run(uid("alm"), userId, "Deep Study Kickoff", "Open System Design notes & start 60m Focus Mode", "routine", "08:30", "daily", "[]", 60, "08:30", "08:30", "crystal", 1, 5, nowIso, nowIso);
    await insertAlarm.run(uid("alm"), userId, "Night Diary & Tomorrow Plan", "Write what you did today at every hour & plan tomorrow", "custom", "21:45", "daily", "[]", 60, "21:45", "21:45", "crystal", 1, 10, nowIso, nowIso);
  }
  const diaryCnt = (await db.prepare("SELECT COUNT(*) as c FROM diary_logs WHERE user_id = ?").get(userId)).c;
  if (diaryCnt === 0) {
    const insertDiary = db.prepare(`
      INSERT INTO diary_logs (id, user_id, date, entry_time, title, activity, category, mood, energy, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    await insertDiary.run(uid("dlg"), userId, yesterday, "06:30", "Wake Up & Warm Water", "Woke up on time with Morning Wake-Up alarm, drank 500ml water and got sunlight.", "Health", "Energized", 5, nowIso, nowIso);
    await insertDiary.run(uid("dlg"), userId, yesterday, "09:00", "Deep Study Session", "Studied Database Indexing & WAL internals cleanly for 75 minutes.", "Study", "Focused", 4, nowIso, nowIso);
    await insertDiary.run(uid("dlg"), userId, yesterday, "21:30", "Evening Wrap-Up", "Reviewed completed work and noted indoor stretching instead of outdoor walk due to rain.", "Personal", "Calm", 4, nowIso, nowIso);
    await insertDiary.run(uid("dlg"), userId, today, "06:35", "Fresh Morning Start", "Completed sunlight & hydration routine before checking notifications.", "Health", "Energized", 5, nowIso, nowIso);
  }
  const waterRow = await db.prepare("SELECT id FROM water_logs WHERE user_id = ? AND date = ?").get(userId, today);
  if (!waterRow) {
    await db.prepare("INSERT INTO water_logs (id, user_id, date, glasses, target_glasses, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      uid("wat"),
      userId,
      today,
      3,
      10,
      nowIso
    );
  }
}
async function ensureStarterTrackers() {
  const firstUser = await db.prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1").get();
  if (!firstUser) return;
  const userId = firstUser.id;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const today = getTodayInTimezone("Asia/Kolkata");
  const yesterday = addDays(today, -1);
  const waterEntryCnt = (await db.prepare("SELECT COUNT(*) as c FROM water_entries WHERE user_id = ?").get(userId)).c;
  if (waterEntryCnt === 0) {
    const insertWaterEntry = db.prepare(
      "INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    await insertWaterEntry.run(uid("wen"), userId, today, "06:45", 250, "Morning warm water", nowIso);
    await insertWaterEntry.run(uid("wen"), userId, today, "09:30", 250, "Study break", nowIso);
    await insertWaterEntry.run(uid("wen"), userId, today, "12:15", 250, "Before lunch", nowIso);
    await insertWaterEntry.run(uid("wen"), userId, yesterday, "07:00", 500, "Morning hydration", nowIso);
    await insertWaterEntry.run(uid("wen"), userId, yesterday, "13:00", 500, "Midday refill", nowIso);
    await insertWaterEntry.run(uid("wen"), userId, yesterday, "18:30", 500, "Evening walk", nowIso);
  }
  const trackerCnt = (await db.prepare("SELECT COUNT(*) as c FROM tracker_entries WHERE user_id = ?").get(userId)).c;
  if (trackerCnt === 0) {
    const insertTracker = db.prepare(
      "INSERT INTO tracker_entries (id, user_id, tracker_key, date, time, value_number, unit, label, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    await insertTracker.run(uid("trk"), userId, "sleep", today, "06:20", 7.5, "hrs", "Restful Sleep", "Woke up with morning alarm", nowIso);
    await insertTracker.run(uid("trk"), userId, "steps", today, "11:30", 3400, "steps", "Morning + Break Walk", "", nowIso);
    await insertTracker.run(uid("trk"), userId, "exercise", today, "07:10", 25, "min", "Mobility & Sunlight Walk", "", nowIso);
    await insertTracker.run(uid("trk"), userId, "mood", today, "08:00", 4, "/5", "Good", "Clear focus for study block", nowIso);
    await insertTracker.run(uid("trk"), userId, "energy", today, "08:00", 4, "/5", "Good", "Fresh after hydration", nowIso);
    await insertTracker.run(uid("trk"), userId, "sleep", yesterday, "06:30", 7, "hrs", "Steady rest", "", nowIso);
    await insertTracker.run(uid("trk"), userId, "steps", yesterday, "20:00", 6800, "steps", "Full day", "", nowIso);
  }
}
async function ensureDefaultHandwritingProfile() {
  const firstUser = await db.prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1").get();
  if (!firstUser) return;
  const userId = firstUser.id;
  const cnt = (await db.prepare("SELECT COUNT(*) as c FROM handwriting_profiles WHERE user_id = ?").get(userId)).c;
  if (cnt === 0) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    await db.prepare(`
      INSERT INTO handwriting_profiles (
        id, user_id, name, language, generation_status, is_default, ink_color, slant_deg,
        letter_spacing, line_scale, paper_style, page_size, orientation, margin_mm,
        font_size, show_page_numbers, show_date_header, thumb_url, sample_images_json,
        glyph_count, version, created_at, updated_at
      ) VALUES (?, ?, ?, 'mixed', 'draft', 1, '#1b3b72', -1.5, 0, 1.0, 'classic-ruled', 'a4', 'portrait', 18, 24, 1, 1, '', '[]', 0, 1, ?, ?)
    `).run(uid("hwp"), userId, "Raa's Natural Hand", nowIso, nowIso);
  }
}
async function getAuthenticatedUserBySessionToken(token) {
  if (!token) return null;
  const row = await db.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`
  ).get(token, (/* @__PURE__ */ new Date()).toISOString());
  if (!row) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role, createdAt: row.created_at };
}
async function getUserBySessionToken(token) {
  const authed = await getAuthenticatedUserBySessionToken(token);
  if (authed) return authed;
  const fallback = await db.prepare("SELECT id, name, email, role, created_at FROM users ORDER BY created_at ASC LIMIT 1").get();
  return {
    id: fallback.id,
    name: fallback.name,
    email: fallback.email,
    role: fallback.role,
    createdAt: fallback.created_at
  };
}
async function getSettings(userId) {
  const row = await db.prepare("SELECT json_data FROM settings WHERE user_id = ?").get(userId);
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.json_data) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
async function saveSettings(userId, partial) {
  const merged = {
    ...await getSettings(userId),
    ...partial,
    dashboardWidgets: {
      ...(await getSettings(userId)).dashboardWidgets,
      ...partial.dashboardWidgets ?? {}
    }
  };
  await db.prepare(
    "INSERT INTO settings (user_id, json_data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET json_data = excluded.json_data, updated_at = excluded.updated_at"
  ).run(userId, JSON.stringify(merged), (/* @__PURE__ */ new Date()).toISOString());
  return merged;
}
async function getRoutines(userId, date) {
  const rows = await db.prepare("SELECT * FROM routines WHERE user_id = ? ORDER BY sort_order ASC, start_time ASC").all(userId);
  const occMap = /* @__PURE__ */ new Map();
  if (date) {
    const occRows = await db.prepare("SELECT routine_id, status, completed_at, skipped_reason, notes FROM routine_occurrences WHERE user_id = ? AND date = ?").all(userId, date);
    for (const o of occRows) {
      occMap.set(o.routine_id, o);
    }
  }
  return rows.map((r) => {
    const routine = {
      id: String(r.id),
      userId: String(r.user_id),
      title: String(r.title),
      description: String(r.description ?? ""),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      date: String(r.date),
      endDate: r.end_date ? String(r.end_date) : null,
      category: String(r.category),
      priority: String(r.priority),
      recurrence: String(r.recurrence),
      selectedDays: JSON.parse(String(r.selected_days || "[]")),
      reminderMinutes: Number(r.reminder_minutes ?? 10),
      notes: String(r.notes ?? ""),
      sortOrder: Number(r.sort_order ?? 0),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at)
    };
    if (date) {
      const occ = occMap.get(routine.id);
      routine.occurrenceDate = date;
      routine.occurrenceStatus = occ?.status ?? "pending";
      routine.completedAt = occ?.completed_at ?? null;
      routine.skippedReason = occ?.skipped_reason ?? null;
    }
    return routine;
  });
}
async function getAllRoutineOccurrences(userId) {
  const rows = await db.prepare("SELECT routine_id, date, status, completed_at, skipped_reason FROM routine_occurrences WHERE user_id = ?").all(userId);
  return rows.map((r) => ({
    routineId: r.routine_id,
    date: r.date,
    status: r.status,
    completedAt: r.completed_at,
    skippedReason: r.skipped_reason
  }));
}
async function getTasks(userId) {
  const rows = await db.prepare("SELECT * FROM tasks WHERE user_id = ? ORDER BY due_date ASC, due_time ASC, created_at DESC").all(userId);
  const subtaskRows = await db.prepare("SELECT s.* FROM subtasks s JOIN tasks t ON t.id = s.task_id WHERE t.user_id = ?").all(userId);
  const subMap = /* @__PURE__ */ new Map();
  for (const s of subtaskRows) {
    const arr = subMap.get(s.task_id) ?? [];
    arr.push({ id: s.id, taskId: s.task_id, title: s.title, completed: Boolean(s.completed) });
    subMap.set(s.task_id, arr);
  }
  return rows.map((t) => ({
    id: String(t.id),
    userId: String(t.user_id),
    title: String(t.title),
    description: String(t.description ?? ""),
    dueDate: String(t.due_date),
    dueTime: String(t.due_time ?? ""),
    category: String(t.category),
    priority: String(t.priority),
    status: String(t.status),
    recurrence: String(t.recurrence),
    reminderMinutes: Number(t.reminder_minutes ?? 15),
    notes: String(t.notes ?? ""),
    subtasks: subMap.get(String(t.id)) ?? [],
    completedAt: t.completed_at ? String(t.completed_at) : null,
    skippedReason: t.skipped_reason ? String(t.skipped_reason) : null,
    createdAt: String(t.created_at),
    updatedAt: String(t.updated_at)
  }));
}
async function getCalendarEvents(userId) {
  const rows = await db.prepare("SELECT * FROM calendar_events WHERE user_id = ? ORDER BY date ASC, start_time ASC").all(userId);
  return rows.map((e) => ({
    id: String(e.id),
    userId: String(e.user_id),
    title: String(e.title),
    description: String(e.description ?? ""),
    date: String(e.date),
    startTime: String(e.start_time),
    endTime: String(e.end_time),
    category: String(e.category),
    color: String(e.color ?? "#6b9cff"),
    location: String(e.location ?? ""),
    recurrence: String(e.recurrence ?? "none"),
    notes: String(e.notes ?? ""),
    source: String(e.source ?? "local"),
    createdAt: String(e.created_at),
    updatedAt: String(e.updated_at)
  }));
}
async function getGoals(userId) {
  const rows = await db.prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC").all(userId);
  const mRows = await db.prepare("SELECT m.* FROM milestones m JOIN goals g ON g.id = m.goal_id WHERE g.user_id = ?").all(userId);
  const mMap = /* @__PURE__ */ new Map();
  for (const m of mRows) {
    const arr = mMap.get(m.goal_id) ?? [];
    arr.push({
      id: m.id,
      goalId: m.goal_id,
      title: m.title,
      completed: Boolean(m.completed),
      targetDate: m.target_date
    });
    mMap.set(m.goal_id, arr);
  }
  return rows.map((g) => ({
    id: String(g.id),
    userId: String(g.user_id),
    title: String(g.title),
    description: String(g.description ?? ""),
    category: String(g.category),
    startDate: String(g.start_date),
    targetDate: String(g.target_date),
    progress: Number(g.progress ?? 0),
    status: String(g.status),
    priority: String(g.priority),
    notes: String(g.notes ?? ""),
    reminderDate: g.reminder_date ? String(g.reminder_date) : null,
    completionDate: g.completion_date ? String(g.completion_date) : null,
    milestones: mMap.get(String(g.id)) ?? [],
    createdAt: String(g.created_at),
    updatedAt: String(g.updated_at)
  }));
}
async function getHabits(userId) {
  const rows = await db.prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY created_at ASC").all(userId);
  const entryRows = await db.prepare("SELECT * FROM habit_entries WHERE user_id = ? ORDER BY date DESC").all(userId);
  const eMap = /* @__PURE__ */ new Map();
  for (const e of entryRows) {
    const arr = eMap.get(e.habit_id) ?? [];
    arr.push({
      id: e.id,
      habitId: e.habit_id,
      date: e.date,
      completed: Boolean(e.completed),
      notes: e.notes ?? ""
    });
    eMap.set(e.habit_id, arr);
  }
  return rows.map((h) => ({
    id: String(h.id),
    userId: String(h.user_id),
    title: String(h.title),
    category: String(h.category),
    weeklyTarget: Number(h.weekly_target ?? 7),
    notes: String(h.notes ?? ""),
    createdAt: String(h.created_at),
    updatedAt: String(h.updated_at),
    entries: eMap.get(String(h.id)) ?? []
  }));
}
async function getStudySubjects(userId) {
  const rows = await db.prepare("SELECT * FROM study_subjects WHERE user_id = ? ORDER BY created_at ASC").all(userId);
  return rows.map((s) => ({
    id: String(s.id),
    userId: String(s.user_id),
    name: String(s.name),
    chaptersTotal: Number(s.chapters_total),
    chaptersCompleted: Number(s.chapters_completed),
    nextRevisionDate: String(s.next_revision_date ?? ""),
    targetHours: Number(s.target_hours ?? 20),
    notes: String(s.notes ?? ""),
    color: String(s.color ?? "#6b9cff"),
    createdAt: String(s.created_at),
    updatedAt: String(s.updated_at)
  }));
}
async function getStudySessions(userId) {
  const rows = await db.prepare(
    `SELECT ss.*, sub.name as subject_name FROM study_sessions ss LEFT JOIN study_subjects sub ON sub.id = ss.subject_id WHERE ss.user_id = ? ORDER BY ss.date DESC, ss.created_at DESC`
  ).all(userId);
  return rows.map((s) => ({
    id: String(s.id),
    userId: String(s.user_id),
    subjectId: String(s.subject_id),
    subjectName: s.subject_name ? String(s.subject_name) : void 0,
    date: String(s.date),
    durationMinutes: Number(s.duration_minutes),
    topic: String(s.topic ?? ""),
    notes: String(s.notes ?? ""),
    createdAt: String(s.created_at)
  }));
}
async function getWorkProjects(userId) {
  const rows = await db.prepare("SELECT * FROM work_projects WHERE user_id = ? ORDER BY deadline ASC").all(userId);
  return rows.map((w) => ({
    id: String(w.id),
    userId: String(w.user_id),
    title: String(w.title),
    clientOrTeam: String(w.client_or_team ?? ""),
    deadline: String(w.deadline),
    priority: String(w.priority),
    status: String(w.status),
    progress: Number(w.progress ?? 0),
    notes: String(w.notes ?? ""),
    createdAt: String(w.created_at),
    updatedAt: String(w.updated_at)
  }));
}
async function getWorkSessions(userId) {
  const rows = await db.prepare(
    `SELECT ws.*, wp.title as project_title FROM work_sessions ws LEFT JOIN work_projects wp ON wp.id = ws.project_id WHERE ws.user_id = ? ORDER BY ws.date DESC, ws.created_at DESC`
  ).all(userId);
  return rows.map((w) => ({
    id: String(w.id),
    userId: String(w.user_id),
    projectId: String(w.project_id),
    projectTitle: w.project_title ? String(w.project_title) : void 0,
    date: String(w.date),
    durationMinutes: Number(w.duration_minutes),
    summary: String(w.summary ?? ""),
    createdAt: String(w.created_at)
  }));
}
async function getFocusSessions(userId) {
  const rows = await db.prepare("SELECT * FROM focus_sessions WHERE user_id = ? ORDER BY started_at DESC").all(userId);
  return rows.map((f) => ({
    id: String(f.id),
    userId: String(f.user_id),
    date: String(f.date),
    mode: String(f.mode),
    plannedMinutes: Number(f.planned_minutes),
    actualMinutes: Number(f.actual_minutes),
    linkedType: String(f.linked_type),
    linkedId: String(f.linked_id ?? ""),
    linkedTitle: String(f.linked_title ?? ""),
    startedAt: String(f.started_at),
    endedAt: String(f.ended_at)
  }));
}
async function getNotes(userId) {
  const rows = await db.prepare("SELECT * FROM notes WHERE user_id = ? ORDER BY pinned DESC, updated_at DESC").all(userId);
  return rows.map((n) => ({
    id: String(n.id),
    userId: String(n.user_id),
    title: String(n.title),
    content: String(n.content ?? ""),
    category: String(n.category),
    tags: JSON.parse(String(n.tags || "[]")),
    pinned: Boolean(n.pinned),
    archived: Boolean(n.archived),
    linkedDate: n.linked_date ? String(n.linked_date) : null,
    linkedTaskId: n.linked_task_id ? String(n.linked_task_id) : null,
    linkedGoalId: n.linked_goal_id ? String(n.linked_goal_id) : null,
    createdAt: String(n.created_at),
    updatedAt: String(n.updated_at)
  }));
}
async function getJournalEntries(userId) {
  const rows = await db.prepare("SELECT * FROM journal_entries WHERE user_id = ? ORDER BY date DESC, updated_at DESC").all(userId);
  return rows.map((j) => ({
    id: String(j.id),
    userId: String(j.user_id),
    date: String(j.date),
    title: String(j.title ?? ""),
    entryType: j.entry_type ? String(j.entry_type) : "text",
    mood: String(j.mood ?? "Focused"),
    reflection: String(j.reflection ?? ""),
    originalTranscript: String(j.original_transcript ?? ""),
    editedText: String(j.edited_text ?? ""),
    handwritingProfileId: String(j.handwriting_profile_id ?? ""),
    tags: (() => {
      try {
        return JSON.parse(String(j.tags_json || "[]"));
      } catch {
        return [];
      }
    })(),
    archived: Boolean(j.archived),
    achievements: String(j.achievements ?? ""),
    gratitude: String(j.gratitude ?? ""),
    locked: Boolean(j.locked),
    createdAt: String(j.created_at),
    updatedAt: String(j.updated_at)
  }));
}
async function getNotifications(userId) {
  const rows = await db.prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40").all(userId);
  return rows.map((n) => ({
    id: String(n.id),
    userId: String(n.user_id),
    title: String(n.title),
    message: String(n.message),
    type: String(n.type),
    date: String(n.date),
    read: Boolean(n.read),
    snoozedUntil: n.snoozed_until ? String(n.snoozed_until) : null,
    createdAt: String(n.created_at)
  }));
}
async function getAiConversations(userId) {
  const rows = await db.prepare("SELECT * FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC").all(userId);
  return rows.map((c) => ({
    id: String(c.id),
    userId: String(c.user_id),
    title: String(c.title),
    createdAt: String(c.created_at),
    updatedAt: String(c.updated_at)
  }));
}
async function getAiMessages(conversationId) {
  const rows = await db.prepare("SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY created_at ASC").all(conversationId);
  return rows.map((m) => ({
    id: String(m.id),
    conversationId: String(m.conversation_id),
    role: String(m.role),
    content: String(m.content),
    model: m.model ? String(m.model) : void 0,
    thinkingUsed: Boolean(m.thinking_used),
    imageAttached: Boolean(m.image_attached),
    proposedActions: (() => {
      try {
        return m.proposed_actions ? JSON.parse(String(m.proposed_actions)) : void 0;
      } catch {
        return void 0;
      }
    })(),
    createdAt: String(m.created_at)
  }));
}
async function getAlarms(userId) {
  const rows = await db.prepare("SELECT * FROM alarms WHERE user_id = ? ORDER BY enabled DESC, time ASC").all(userId);
  return rows.map((a) => ({
    id: String(a.id),
    userId: String(a.user_id),
    title: String(a.title),
    reminderNote: String(a.reminder_note ?? ""),
    alarmType: String(a.alarm_type ?? "custom"),
    time: String(a.time),
    repeatMode: String(a.repeat_mode ?? "daily"),
    selectedDays: JSON.parse(String(a.selected_days || "[]")),
    intervalMinutes: Number(a.interval_minutes ?? 60),
    startTime: String(a.start_time ?? "08:00"),
    endTime: String(a.end_time ?? "21:00"),
    tone: String(a.tone ?? "crystal"),
    enabled: Boolean(a.enabled),
    snoozeMinutes: Number(a.snooze_minutes ?? 5),
    lastTriggeredAt: a.last_triggered_at ? String(a.last_triggered_at) : null,
    createdAt: String(a.created_at),
    updatedAt: String(a.updated_at)
  }));
}
async function getDiaryLogs(userId, date) {
  const rows = date ? await db.prepare("SELECT * FROM diary_logs WHERE user_id = ? AND date = ? ORDER BY entry_time ASC, created_at ASC").all(userId, date) : await db.prepare("SELECT * FROM diary_logs WHERE user_id = ? ORDER BY date DESC, entry_time ASC").all(userId);
  return rows.map((d) => ({
    id: String(d.id),
    userId: String(d.user_id),
    date: String(d.date),
    entryTime: String(d.entry_time),
    title: String(d.title ?? ""),
    activity: String(d.activity),
    category: String(d.category ?? "Personal"),
    mood: String(d.mood ?? "Calm"),
    energy: Number(d.energy ?? 4),
    createdAt: String(d.created_at),
    updatedAt: String(d.updated_at)
  }));
}
async function getWaterEntries(userId, date) {
  const rows = date ? await db.prepare("SELECT * FROM water_entries WHERE user_id = ? AND date = ? ORDER BY time DESC, created_at DESC").all(userId, date) : await db.prepare("SELECT * FROM water_entries WHERE user_id = ? ORDER BY date DESC, time DESC, created_at DESC").all(userId);
  return rows.map((w) => ({
    id: String(w.id),
    userId: String(w.user_id),
    date: String(w.date),
    time: String(w.time),
    amountMl: Number(w.amount_ml),
    note: String(w.note ?? ""),
    createdAt: String(w.created_at)
  }));
}
async function getWaterIntake(userId, date) {
  const settings = await getSettings(userId);
  const goalMl = Math.max(250, Number(settings.dailyWaterGoalMl ?? 2500));
  const row = await db.prepare("SELECT glasses, target_glasses FROM water_logs WHERE user_id = ? AND date = ?").get(userId, date);
  const entries = await getWaterEntries(userId, date);
  const entriesTotalMl = entries.reduce((sum, e) => sum + Math.max(0, e.amountMl), 0);
  const totalMl = entries.length > 0 ? entriesTotalMl : (row?.glasses ?? 0) * 250;
  const glasses = entries.length > 0 ? Math.round(totalMl / 250 * 10) / 10 : row?.glasses ?? 0;
  const targetGlasses = Math.max(1, Math.round(goalMl / 250));
  return {
    date,
    glasses,
    targetGlasses,
    totalMl,
    goalMl,
    entries
  };
}
async function getTrackerEntries(userId, date) {
  const rows = date ? await db.prepare("SELECT * FROM tracker_entries WHERE user_id = ? AND date = ? ORDER BY time DESC, created_at DESC").all(userId, date) : await db.prepare("SELECT * FROM tracker_entries WHERE user_id = ? ORDER BY date DESC, time DESC, created_at DESC").all(userId);
  return rows.map((t) => ({
    id: String(t.id),
    userId: String(t.user_id),
    trackerKey: String(t.tracker_key),
    date: String(t.date),
    time: String(t.time),
    valueNumber: Number(t.value_number),
    unit: String(t.unit ?? ""),
    label: String(t.label ?? ""),
    notes: String(t.notes ?? ""),
    createdAt: String(t.created_at)
  }));
}
async function getCustomTrackers(userId) {
  const rows = await db.prepare("SELECT * FROM custom_trackers WHERE user_id = ? ORDER BY created_at ASC").all(userId);
  return rows.map((c) => ({
    id: String(c.id),
    userId: String(c.user_id),
    name: String(c.name),
    unit: String(c.unit),
    dailyTarget: Number(c.daily_target ?? 1),
    icon: String(c.icon ?? "sparkles"),
    color: String(c.color ?? "#5487FF"),
    createdAt: String(c.created_at)
  }));
}
async function getDayContext(userId, date, referenceToday) {
  const allRoutines = await getRoutines(userId, date);
  const routines = allRoutines.filter((r) => doesRoutineOccurOnDate(r, date));
  const allTasks = await getTasks(userId);
  const tasks = allTasks.filter((t) => t.dueDate === date);
  const overdueTasks = date === referenceToday ? allTasks.filter(
    (t) => t.dueDate < referenceToday && t.status !== "Completed" && t.status !== "Skipped" && t.status !== "Cancelled"
  ) : [];
  const events = (await getCalendarEvents(userId)).filter((e) => e.date === date);
  const studySessions = (await getStudySessions(userId)).filter((s) => s.date === date);
  const workSessions = (await getWorkSessions(userId)).filter((w) => w.date === date);
  const focusSessions = (await getFocusSessions(userId)).filter((f) => f.date === date);
  const journal = (await getJournalEntries(userId)).find((j) => j.date === date) ?? null;
  const diaryLogs = await getDiaryLogs(userId, date);
  const waterIntake = await getWaterIntake(userId, date);
  const trackerEntries = await getTrackerEntries(userId, date);
  const habits = await getHabits(userId);
  const notes = (await getNotes(userId)).filter((n) => n.linkedDate === date);
  const routinesCompleted = routines.filter((r) => r.occurrenceStatus === "completed").length;
  const tasksCompleted = tasks.filter((t) => t.status === "Completed").length;
  const focusMinutes = focusSessions.reduce((acc, f) => acc + f.actualMinutes, 0);
  const habitsDone = habits.filter((h) => h.entries.some((e) => e.date === date && e.completed)).length;
  const productivityScore = computeDailyProductivityScore({
    routinesTotal: routines.length,
    routinesCompleted,
    tasksTotal: tasks.length,
    tasksCompleted,
    focusMinutes,
    habitsDone,
    habitsTotal: habits.length
  });
  await db.prepare(
    `INSERT INTO daily_records (id, user_id, date, productivity_score, summary_note, updated_at)
     VALUES (?, ?, ?, ?, '', ?)
     ON CONFLICT(user_id, date) DO UPDATE SET productivity_score = excluded.productivity_score, updated_at = excluded.updated_at`
  ).run(uid("day"), userId, date, productivityScore, (/* @__PURE__ */ new Date()).toISOString());
  return {
    date,
    routines,
    tasks,
    overdueTasks,
    events,
    studySessions,
    workSessions,
    focusSessions,
    journal,
    diaryLogs,
    waterIntake,
    trackerEntries,
    habits,
    notes,
    productivityScore
  };
}
async function createSqliteBackupSnapshot() {
  if (isTursoMode()) {
    return `turso-cloud-snapshot-${Date.now()}`;
  }
  await db.exec("PRAGMA wal_checkpoint(FULL);");
  const backupName = `mydayos.backup.${Date.now()}.sqlite`;
  const backupPath = path2.join(DATA_DIR, backupName);
  fs2.copyFileSync(DB_PATH, backupPath);
  try {
    const backups = fs2.readdirSync(DATA_DIR).filter((f) => f.startsWith("mydayos.backup.") && f.endsWith(".sqlite")).sort().reverse();
    for (const stale of backups.slice(10)) {
      fs2.unlinkSync(path2.join(DATA_DIR, stale));
    }
  } catch {
  }
  return backupName;
}
async function getStorageStats(userId) {
  const sizeBytes = !isTursoMode() && fs2.existsSync(DB_PATH) ? fs2.statSync(DB_PATH).size : 0;
  const count = async (table) => (await db.prepare(`SELECT COUNT(*) as c FROM ${table} WHERE user_id = ?`).get(userId)).c;
  return {
    dbPath: isTursoMode() ? "Turso Cloud SQLite (libSQL)" : "data/mydayos.sqlite",
    sizeBytes,
    counts: {
      routines: await count("routines"),
      tasks: await count("tasks"),
      alarms: await count("alarms"),
      events: await count("calendar_events"),
      goals: await count("goals"),
      habits: await count("habits"),
      notes: await count("notes"),
      journals: await count("journal_entries"),
      diaryLogs: await count("diary_logs"),
      waterEntries: await count("water_entries"),
      trackerEntries: await count("tracker_entries"),
      focusSessions: await count("focus_sessions")
    }
  };
}
async function issueDocumentVerification(userId, params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const datePart = now.slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  const docId = `RAA-${datePart}-${randPart}`;
  const contentSha256 = crypto.createHash("sha256").update(params.content || "", "utf8").digest("hex");
  const disclosure = params.disclosure?.trim() || "Digitally generated in my personal handwriting style";
  await db.prepare(
    `INSERT INTO document_verifications
     (doc_id, user_id, prepared_by, title, content_sha256, disclosure, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`
  ).run(docId, userId, params.preparedBy.trim() || "Raa", params.title.trim() || "Handwritten Sheet", contentSha256, disclosure, now);
  return {
    docId,
    preparedBy: params.preparedBy.trim() || "Raa",
    title: params.title.trim() || "Handwritten Sheet",
    contentSha256,
    disclosure,
    status: "active",
    createdAt: now,
    revokedAt: null
  };
}
async function listDocumentVerifications(userId) {
  const rows = await db.prepare(
    `SELECT doc_id as docId, prepared_by as preparedBy, title, content_sha256 as contentSha256,
              disclosure, status, created_at as createdAt, revoked_at as revokedAt
       FROM document_verifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`
  ).all(userId);
  return rows;
}
async function verifyDocumentRecord(docId, contentToCheck) {
  const row = await db.prepare(
    `SELECT doc_id as docId, prepared_by as preparedBy, title, content_sha256 as contentSha256,
              disclosure, status, created_at as createdAt, revoked_at as revokedAt
       FROM document_verifications
       WHERE doc_id = ?`
  ).get(docId.trim());
  if (!row) {
    return { found: false };
  }
  let integrityMatch = null;
  if (typeof contentToCheck === "string" && contentToCheck.length > 0) {
    const checkHash = crypto.createHash("sha256").update(contentToCheck, "utf8").digest("hex");
    integrityMatch = checkHash === row.contentSha256;
  }
  return { found: true, record: row, integrityMatch };
}
async function revokeDocumentVerification(userId, docId) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const res = await db.prepare(
    `UPDATE document_verifications SET status = 'revoked', revoked_at = ? WHERE doc_id = ? AND user_id = ?`
  ).run(now, docId.trim(), userId);
  return res.changes > 0;
}
var DEFAULT_SETTINGS, initDatabasePromise;
var init_db = __esm({
  "server/db.ts"() {
    init_sqliteAdapter();
    init_dateLogic();
    init_analyticsLogic();
    DEFAULT_SETTINGS = {
      theme: "light",
      themePreset: "daylight-white",
      logoStyle: "crest",
      launchSplashStyle: "signature",
      accentColor: "#0a84ff",
      glassOpacity: 0.085,
      glassBlur: 22,
      glassRadius: 22,
      fontSize: 15,
      fontStyle: "vision",
      uiDensity: "comfortable",
      reducedMotion: false,
      language: "gu-en",
      dateFormat: "MMM D, YYYY",
      timeFormat: "12h",
      timezone: "Asia/Kolkata",
      weekStartsOn: 1,
      startupModule: "dashboard",
      aiModel: "gemini-4-hydrogen",
      aiResponseStyle: "practical",
      aiConfirmActions: true,
      notificationsEnabled: true,
      notificationSound: true,
      dailyFocusGoalMinutes: 120,
      dailyWaterGoalMl: 2500,
      waterRemindersEnabled: true,
      waterReminderIntervalMinutes: 90,
      defaultHandwritingProfileId: "",
      defaultPaperStyle: "classic-ruled",
      defaultPageSize: "A4",
      defaultInkColor: "#1b3b72",
      aiShareJournalConsent: false,
      widgetOrder: [
        "progressRing",
        "timeline",
        "routines",
        "tasks",
        "goals",
        "upcomingEvents",
        "studyWork",
        "aiInsights"
      ],
      dashboardWidgets: {
        progressRing: true,
        timeline: true,
        routines: true,
        tasks: true,
        goals: true,
        upcomingEvents: true,
        studyWork: true,
        aiInsights: true
      }
    };
    initDatabasePromise = null;
  }
});

// src/utils/studioValidation.ts
function redactPrivateJournalForAi(consentGranted, diaryLogs, yesterdayJournal) {
  return {
    aiJournalAccessGranted: Boolean(consentGranted),
    diaryLogsCount: diaryLogs.length,
    diaryLogsToday: consentGranted ? diaryLogs : [],
    journalMood: consentGranted ? yesterdayJournal?.mood || "" : "",
    journalReflection: consentGranted ? yesterdayJournal?.reflection || "" : ""
  };
}
function validateBackupPayloadStructure(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, reason: "Backup payload must be a JSON object." };
  }
  const obj = raw;
  const knownKeys = [
    "routines",
    "tasks",
    "calendarEvents",
    "events",
    "goals",
    "habits",
    "notes",
    "journalEntries",
    "journals",
    "diaryLogs",
    "settings"
  ];
  if (!knownKeys.some((k) => k in obj)) {
    return { valid: false, reason: "Backup object contains no recognized MY DAY OS collections." };
  }
  return { valid: true };
}
var init_studioValidation = __esm({
  "src/utils/studioValidation.ts"() {
  }
});

// server/studioDb.ts
async function getHandwritingProfiles(userId) {
  const rows = await db.prepare("SELECT * FROM handwriting_profiles WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC").all(userId);
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    language: String(r.language || "mixed"),
    generationStatus: String(r.generation_status || "draft"),
    inkColor: String(r.ink_color || "#1b3b72"),
    slantDeg: Number(r.slant_deg ?? -1.5),
    letterSpacing: Number(r.letter_spacing ?? 0),
    lineScale: Number(r.line_scale ?? 1),
    paperStyle: String(r.paper_style || "classic-ruled"),
    pageSize: String(r.page_size || "a4"),
    orientation: String(r.orientation || "portrait"),
    marginMm: Number(r.margin_mm ?? 18),
    fontSize: Number(r.font_size ?? 24),
    showPageNumbers: Boolean(r.show_page_numbers ?? 1),
    showDateHeader: Boolean(r.show_date_header ?? 1),
    thumbUrl: String(r.thumb_url || ""),
    sampleImages: (() => {
      try {
        return JSON.parse(String(r.sample_images_json || "[]"));
      } catch {
        return [];
      }
    })(),
    glyphCount: Number(r.glyph_count ?? 0),
    version: Number(r.version ?? 1),
    isDefault: Boolean(r.is_default),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }));
}
async function upsertHandwritingProfile(userId, input) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = input.id ? await db.prepare("SELECT * FROM handwriting_profiles WHERE id = ? AND user_id = ?").get(input.id, userId) : void 0;
  const id = existing ? String(existing.id) : input.id || uid("hwp");
  const existingTotal = (await db.prepare("SELECT COUNT(*) as c FROM handwriting_profiles WHERE user_id = ?").get(userId)).c;
  const isDefault = input.isDefault !== void 0 ? input.isDefault : existing ? Boolean(existing.is_default) : existingTotal === 0;
  if (isDefault) {
    await db.prepare("UPDATE handwriting_profiles SET is_default = 0 WHERE user_id = ?").run(userId);
  }
  const name = (input.name ?? (existing ? String(existing.name) : "Raa's Natural Hand")).trim() || "My Handwriting";
  const language = input.language ?? (existing ? String(existing.language) : "mixed");
  const inkColor = input.inkColor ?? (existing ? String(existing.ink_color) : "#1b3b72");
  const slantDeg = Number(input.slantDeg ?? (existing ? existing.slant_deg : -1.5));
  const letterSpacing = Number(input.letterSpacing ?? (existing ? existing.letter_spacing : 0));
  const lineScale = Number(input.lineScale ?? (existing ? existing.line_scale : 1));
  const paperStyle = input.paperStyle ?? (existing ? String(existing.paper_style) : "classic-ruled");
  const pageSize = input.pageSize ?? (existing ? String(existing.page_size) : "a4");
  const orientation = input.orientation ?? (existing ? String(existing.orientation) : "portrait");
  const marginMm = Number(input.marginMm ?? (existing ? existing.margin_mm : 18));
  const fontSize = Number(input.fontSize ?? (existing ? existing.font_size : 24));
  const showPageNumbers = input.showPageNumbers !== void 0 ? input.showPageNumbers : existing ? Boolean(existing.show_page_numbers) : true;
  const showDateHeader = input.showDateHeader !== void 0 ? input.showDateHeader : existing ? Boolean(existing.show_date_header) : true;
  const thumbUrl = input.thumbUrl ?? (existing ? String(existing.thumb_url) : "");
  const sampleImages = input.sampleImages ?? (existing ? (() => {
    try {
      return JSON.parse(String(existing.sample_images_json || "[]"));
    } catch {
      return [];
    }
  })() : []);
  const glyphCountRow = await db.prepare("SELECT COUNT(DISTINCT char) as c FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ?").get(userId, id);
  const glyphCount = Number(input.glyphCount ?? glyphCountRow?.c ?? (existing ? existing.glyph_count : 0));
  const generationStatus = input.generationStatus ?? (glyphCount > 0 ? "hybrid_active" : sampleImages.length > 0 ? "samples_ready" : "draft");
  const version = Number(input.version ?? (existing ? Number(existing.version || 1) + 1 : 1));
  if (existing) {
    await db.prepare(`
      UPDATE handwriting_profiles
      SET name = ?, language = ?, generation_status = ?, is_default = ?, ink_color = ?,
          slant_deg = ?, letter_spacing = ?, line_scale = ?, paper_style = ?, page_size = ?,
          orientation = ?, margin_mm = ?, font_size = ?, show_page_numbers = ?, show_date_header = ?,
          thumb_url = ?, sample_images_json = ?, glyph_count = ?, version = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(
      name,
      language,
      generationStatus,
      isDefault ? 1 : 0,
      inkColor,
      slantDeg,
      letterSpacing,
      lineScale,
      paperStyle,
      pageSize,
      orientation,
      marginMm,
      fontSize,
      showPageNumbers ? 1 : 0,
      showDateHeader ? 1 : 0,
      thumbUrl,
      JSON.stringify(sampleImages),
      glyphCount,
      version,
      now,
      id,
      userId
    );
  } else {
    await db.prepare(`
      INSERT INTO handwriting_profiles (
        id, user_id, name, language, generation_status, is_default, ink_color, slant_deg,
        letter_spacing, line_scale, paper_style, page_size, orientation, margin_mm,
        font_size, show_page_numbers, show_date_header, thumb_url, sample_images_json,
        glyph_count, version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      userId,
      name,
      language,
      generationStatus,
      isDefault ? 1 : 0,
      inkColor,
      slantDeg,
      letterSpacing,
      lineScale,
      paperStyle,
      pageSize,
      orientation,
      marginMm,
      fontSize,
      showPageNumbers ? 1 : 0,
      showDateHeader ? 1 : 0,
      thumbUrl,
      JSON.stringify(sampleImages),
      glyphCount,
      version,
      now,
      now
    );
  }
  return (await getHandwritingProfiles(userId)).find((p) => p.id === id);
}
async function setDefaultHandwritingProfile(userId, profileId) {
  await db.prepare("UPDATE handwriting_profiles SET is_default = 0 WHERE user_id = ?").run(userId);
  await db.prepare("UPDATE handwriting_profiles SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?").run(
    (/* @__PURE__ */ new Date()).toISOString(),
    profileId,
    userId
  );
  await saveSettings(userId, { defaultHandwritingProfileId: profileId });
  return await getHandwritingProfiles(userId);
}
async function deleteHandwritingProfile(userId, profileId) {
  const existing = await getHandwritingProfiles(userId);
  if (existing.length <= 1) {
    throw new Error("At least one handwriting profile must remain.");
  }
  await db.prepare("DELETE FROM handwriting_glyphs WHERE profile_id = ? AND user_id = ?").run(profileId, userId);
  await db.prepare("DELETE FROM handwriting_profiles WHERE id = ? AND user_id = ?").run(profileId, userId);
  const remaining = await getHandwritingProfiles(userId);
  if (remaining.length > 0 && !remaining.some((p) => p.isDefault)) {
    await setDefaultHandwritingProfile(userId, remaining[0].id);
  }
}
async function getHandwritingGlyphs(userId, profileId) {
  const rows = profileId ? await db.prepare("SELECT * FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ? ORDER BY char ASC").all(userId, profileId) : await db.prepare("SELECT * FROM handwriting_glyphs WHERE user_id = ? ORDER BY updated_at ASC").all(userId);
  return rows.map((g) => ({
    id: String(g.id),
    userId: String(g.user_id),
    profileId: String(g.profile_id),
    char: String(g.char),
    dataUrl: String(g.data_url),
    aspect: Number(g.aspect ?? 0.72),
    source: String(g.source || "draw"),
    updatedAt: String(g.updated_at)
  }));
}
async function upsertHandwritingGlyphs(userId, profileId, glyphs) {
  const profile = await db.prepare("SELECT id FROM handwriting_profiles WHERE id = ? AND user_id = ?").get(profileId, userId);
  if (!profile) {
    throw new Error("Handwriting profile not found.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const findExisting = db.prepare(
    "SELECT id FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ? AND char = ?"
  );
  const updateStmt = db.prepare(
    "UPDATE handwriting_glyphs SET data_url = ?, aspect = ?, source = ?, updated_at = ? WHERE id = ?"
  );
  const insertStmt = db.prepare(`
    INSERT INTO handwriting_glyphs (id, user_id, profile_id, char, data_url, aspect, source, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await db.exec("BEGIN TRANSACTION");
  try {
    for (const g of glyphs) {
      if (!g.char || !g.dataUrl) continue;
      const src = g.source === "photo" ? "photo" : "draw";
      const existing = await findExisting.get(userId, profileId, g.char);
      if (existing) {
        await updateStmt.run(g.dataUrl, Number(g.aspect ?? 0.72), src, now, existing.id);
      } else {
        await insertStmt.run(uid("hwg"), userId, profileId, g.char, g.dataUrl, Number(g.aspect ?? 0.72), src, now);
      }
    }
    const cnt = (await db.prepare("SELECT COUNT(DISTINCT char) as c FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ?").get(userId, profileId)).c;
    await db.prepare(
      "UPDATE handwriting_profiles SET glyph_count = ?, generation_status = CASE WHEN ? > 0 THEN 'hybrid_active' ELSE generation_status END, updated_at = ? WHERE id = ? AND user_id = ?"
    ).run(cnt, cnt, now, profileId, userId);
    await db.exec("COMMIT");
    return { saved: glyphs.length, uniqueChars: cnt };
  } catch (err) {
    await db.exec("ROLLBACK");
    throw err;
  }
}
async function deleteHandwritingGlyph(userId, glyphId) {
  const row = await db.prepare("SELECT profile_id FROM handwriting_glyphs WHERE id = ? AND user_id = ?").get(glyphId, userId);
  await db.prepare("DELETE FROM handwriting_glyphs WHERE id = ? AND user_id = ?").run(glyphId, userId);
  if (row) {
    const cnt = (await db.prepare("SELECT COUNT(DISTINCT char) as c FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ?").get(userId, row.profile_id)).c;
    await db.prepare("UPDATE handwriting_profiles SET glyph_count = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
      cnt,
      (/* @__PURE__ */ new Date()).toISOString(),
      row.profile_id,
      userId
    );
  }
}
async function clearHandwritingGlyphsForProfile(userId, profileId) {
  await db.prepare("DELETE FROM handwriting_glyphs WHERE profile_id = ? AND user_id = ?").run(profileId, userId);
  await db.prepare(
    "UPDATE handwriting_profiles SET glyph_count = 0, generation_status = 'draft', updated_at = ? WHERE id = ? AND user_id = ?"
  ).run((/* @__PURE__ */ new Date()).toISOString(), profileId, userId);
}
async function getAiMemories(userId) {
  const rows = await db.prepare("SELECT * FROM ai_memories WHERE user_id = ? ORDER BY created_at DESC").all(userId);
  return rows.map((m) => ({
    id: String(m.id),
    userId: String(m.user_id),
    content: String(m.content),
    category: String(m.category || "Personal"),
    createdAt: String(m.created_at)
  }));
}
async function addAiMemory(userId, content, category = "Personal") {
  const clean = content.trim();
  if (!clean) {
    throw new Error("Memory text cannot be empty.");
  }
  const id = uid("mem");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare("INSERT INTO ai_memories (id, user_id, content, category, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    userId,
    clean,
    category.trim() || "Personal",
    now
  );
  return { id, userId, content: clean, category: category.trim() || "Personal", createdAt: now };
}
async function deleteAiMemory(userId, memoryId) {
  await db.prepare("DELETE FROM ai_memories WHERE id = ? AND user_id = ?").run(memoryId, userId);
}
async function getExportHistory(userId) {
  const rows = await db.prepare("SELECT * FROM export_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 40").all(userId);
  return rows.map((e) => ({
    id: String(e.id),
    userId: String(e.user_id),
    exportType: String(e.export_type || "journal"),
    filename: String(e.filename || ""),
    format: String(e.format || "pdf"),
    entryCount: Number(e.entry_count ?? 1),
    createdAt: String(e.created_at)
  }));
}
async function logExportHistory(userId, input) {
  const id = uid("exp");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(
    "INSERT INTO export_history (id, user_id, export_type, filename, format, entry_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(
    id,
    userId,
    input.exportType || "journal",
    input.filename || `mydayos-export.${input.format || "pdf"}`,
    input.format || "pdf",
    Number(input.entryCount ?? 1),
    now
  );
  return {
    id,
    userId,
    exportType: input.exportType || "journal",
    filename: input.filename || `mydayos-export.${input.format || "pdf"}`,
    format: input.format || "pdf",
    entryCount: Number(input.entryCount ?? 1),
    createdAt: now
  };
}
async function exportFullUserBackup(userId) {
  return {
    version: "mydayos-backup-v2",
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    settings: await getSettings(userId),
    routines: await getRoutines(userId),
    routineOccurrences: await getAllRoutineOccurrences(userId),
    tasks: await getTasks(userId),
    calendarEvents: await getCalendarEvents(userId),
    goals: await getGoals(userId),
    habits: await getHabits(userId),
    studySubjects: await getStudySubjects(userId),
    studySessions: await getStudySessions(userId),
    workProjects: await getWorkProjects(userId),
    workSessions: await getWorkSessions(userId),
    focusSessions: await getFocusSessions(userId),
    notes: await getNotes(userId),
    journalEntries: await getJournalEntries(userId),
    diaryLogs: await getDiaryLogs(userId),
    alarms: await getAlarms(userId),
    waterEntries: await getWaterEntries(userId),
    trackerEntries: await getTrackerEntries(userId),
    customTrackers: await getCustomTrackers(userId),
    notifications: await getNotifications(userId),
    handwritingProfiles: await getHandwritingProfiles(userId),
    handwritingGlyphs: await getHandwritingGlyphs(userId),
    aiMemories: await getAiMemories(userId),
    exportHistory: await getExportHistory(userId)
  };
}
async function restoreFullUserBackup(userId, rawPayload) {
  const check = validateBackupPayloadStructure(rawPayload);
  if (!check.valid) {
    throw new Error(check.reason || "Invalid backup JSON.");
  }
  const payload = rawPayload;
  const safetySnapshot = await createSqliteBackupSnapshot();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.exec("BEGIN TRANSACTION");
  try {
    await db.prepare("DELETE FROM subtasks WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)").run(userId);
    await db.prepare("DELETE FROM milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)").run(userId);
    const simpleTables = [
      "routine_occurrences",
      "routines",
      "tasks",
      "calendar_events",
      "goals",
      "habit_entries",
      "habits",
      "study_sessions",
      "study_subjects",
      "work_sessions",
      "work_projects",
      "focus_sessions",
      "notes",
      "journal_entries",
      "diary_logs",
      "alarms",
      "water_entries",
      "water_logs",
      "tracker_entries",
      "custom_trackers",
      "notifications",
      "handwriting_glyphs",
      "handwriting_profiles",
      "ai_memories",
      "export_history"
    ];
    for (const tbl of simpleTables) {
      await db.prepare(`DELETE FROM ${tbl} WHERE user_id = ?`).run(userId);
    }
    if (payload.settings && typeof payload.settings === "object") {
      await saveSettings(userId, payload.settings);
    }
    const arr = (key, fallbackKey) => Array.isArray(payload[key]) ? payload[key] : fallbackKey && Array.isArray(payload[fallbackKey]) ? payload[fallbackKey] : [];
    const insRoutine = db.prepare(`
      INSERT INTO routines (id, user_id, title, description, start_time, end_time, date, end_date, category, priority, recurrence, selected_days, reminder_minutes, notes, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of arr("routines")) {
      insRoutine.run(
        String(r.id || uid("rtn")),
        userId,
        String(r.title || "Routine"),
        String(r.description || ""),
        String(r.startTime || "08:00"),
        String(r.endTime || "08:30"),
        String(r.date || now.slice(0, 10)),
        r.endDate ? String(r.endDate) : null,
        String(r.category || "Personal"),
        String(r.priority || "Medium"),
        String(r.recurrence || "daily"),
        JSON.stringify(r.selectedDays || []),
        Number(r.reminderMinutes ?? 10),
        String(r.notes || ""),
        Number(r.sortOrder ?? 0),
        String(r.createdAt || now),
        String(r.updatedAt || now)
      );
    }
    const insOcc = db.prepare(`
      INSERT INTO routine_occurrences (id, user_id, routine_id, date, status, completed_at, skipped_reason, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const o of arr("routineOccurrences")) {
      insOcc.run(
        String(o.id || uid("occ")),
        userId,
        String(o.routineId || ""),
        String(o.date || now.slice(0, 10)),
        String(o.status || "pending"),
        o.completedAt ? String(o.completedAt) : null,
        o.skippedReason ? String(o.skippedReason) : null,
        String(o.notes || ""),
        String(o.updatedAt || now)
      );
    }
    const insTask = db.prepare(`
      INSERT INTO tasks (id, user_id, title, description, due_date, due_time, category, priority, status, recurrence, reminder_minutes, notes, completed_at, skipped_reason, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insSub = db.prepare("INSERT INTO subtasks (id, task_id, title, completed) VALUES (?, ?, ?, ?)");
    for (const t of arr("tasks")) {
      const tid = String(t.id || uid("tsk"));
      insTask.run(
        tid,
        userId,
        String(t.title || "Task"),
        String(t.description || ""),
        String(t.dueDate || now.slice(0, 10)),
        String(t.dueTime || ""),
        String(t.category || "Personal"),
        String(t.priority || "Medium"),
        String(t.status || "Not Started"),
        String(t.recurrence || "none"),
        Number(t.reminderMinutes ?? 0),
        String(t.notes || ""),
        t.completedAt ? String(t.completedAt) : null,
        t.skippedReason ? String(t.skippedReason) : null,
        String(t.createdAt || now),
        String(t.updatedAt || now)
      );
      if (Array.isArray(t.subtasks)) {
        for (const s of t.subtasks) {
          insSub.run(String(s.id || uid("sub")), tid, String(s.title || ""), s.completed ? 1 : 0);
        }
      }
    }
    const insEvent = db.prepare(`
      INSERT INTO calendar_events (id, user_id, title, description, date, start_time, end_time, category, color, location, recurrence, notes, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of arr("calendarEvents", "events")) {
      insEvent.run(
        String(e.id || uid("evt")),
        userId,
        String(e.title || "Event"),
        String(e.description || ""),
        String(e.date || now.slice(0, 10)),
        String(e.startTime || "09:00"),
        String(e.endTime || "10:00"),
        String(e.category || "Personal"),
        String(e.color || "#6b9cff"),
        String(e.location || ""),
        String(e.recurrence || "none"),
        String(e.notes || ""),
        String(e.source || "local"),
        String(e.createdAt || now),
        String(e.updatedAt || now)
      );
    }
    const insGoal = db.prepare(`
      INSERT INTO goals (id, user_id, title, description, category, start_date, target_date, progress, status, priority, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insMls = db.prepare("INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)");
    for (const g of arr("goals")) {
      const gid = String(g.id || uid("gol"));
      insGoal.run(
        gid,
        userId,
        String(g.title || "Goal"),
        String(g.description || ""),
        String(g.category || "Personal"),
        String(g.startDate || now.slice(0, 10)),
        String(g.targetDate || now.slice(0, 10)),
        Number(g.progress ?? 0),
        String(g.status || "Active"),
        String(g.priority || "Medium"),
        String(g.notes || ""),
        String(g.createdAt || now),
        String(g.updatedAt || now)
      );
      if (Array.isArray(g.milestones)) {
        for (const m of g.milestones) {
          insMls.run(String(m.id || uid("mls")), gid, String(m.title || ""), m.completed ? 1 : 0, String(m.targetDate || ""));
        }
      }
    }
    const insHabit = db.prepare(
      "INSERT INTO habits (id, user_id, title, category, weekly_target, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insHbe = db.prepare("INSERT INTO habit_entries (id, user_id, habit_id, date, completed, notes) VALUES (?, ?, ?, ?, ?, ?)");
    for (const h of arr("habits")) {
      const hid = String(h.id || uid("hab"));
      insHabit.run(
        hid,
        userId,
        String(h.title || "Habit"),
        String(h.category || "Health"),
        Number(h.weeklyTarget ?? 5),
        String(h.notes || ""),
        String(h.createdAt || now),
        String(h.updatedAt || now)
      );
      if (Array.isArray(h.entries)) {
        for (const he of h.entries) {
          insHbe.run(
            String(he.id || uid("hbe")),
            userId,
            hid,
            String(he.date || now.slice(0, 10)),
            he.completed ? 1 : 0,
            String(he.notes || "")
          );
        }
      }
    }
    const insSubj = db.prepare(
      "INSERT INTO study_subjects (id, user_id, name, chapters_total, chapters_completed, next_revision_date, target_hours, notes, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const s of arr("studySubjects")) {
      insSubj.run(
        String(s.id || uid("sub")),
        userId,
        String(s.name || "Subject"),
        Number(s.chaptersTotal ?? 10),
        Number(s.chaptersCompleted ?? 0),
        String(s.nextRevisionDate || ""),
        Number(s.targetHours ?? 20),
        String(s.notes || ""),
        String(s.color || "#6b9cff"),
        String(s.createdAt || now),
        String(s.updatedAt || now)
      );
    }
    const insStudySess = db.prepare(
      "INSERT INTO study_sessions (id, user_id, subject_id, date, duration_minutes, topic, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const ss of arr("studySessions")) {
      insStudySess.run(
        String(ss.id || uid("sts")),
        userId,
        String(ss.subjectId || ""),
        String(ss.date || now.slice(0, 10)),
        Number(ss.durationMinutes ?? 30),
        String(ss.topic || ""),
        String(ss.notes || ""),
        String(ss.createdAt || now)
      );
    }
    const insWorkProj = db.prepare(
      "INSERT INTO work_projects (id, user_id, title, client_or_team, deadline, priority, status, progress, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const w of arr("workProjects")) {
      insWorkProj.run(
        String(w.id || uid("wrk")),
        userId,
        String(w.title || "Project"),
        String(w.clientOrTeam || ""),
        String(w.deadline || now.slice(0, 10)),
        String(w.priority || "Medium"),
        String(w.status || "Active"),
        Number(w.progress ?? 0),
        String(w.notes || ""),
        String(w.createdAt || now),
        String(w.updatedAt || now)
      );
    }
    const insWorkSess = db.prepare(
      "INSERT INTO work_sessions (id, user_id, project_id, date, duration_minutes, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    for (const ws of arr("workSessions")) {
      insWorkSess.run(
        String(ws.id || uid("wks")),
        userId,
        String(ws.projectId || ""),
        String(ws.date || now.slice(0, 10)),
        Number(ws.durationMinutes ?? 30),
        String(ws.summary || ""),
        String(ws.createdAt || now)
      );
    }
    const insFocus = db.prepare(
      "INSERT INTO focus_sessions (id, user_id, date, mode, planned_minutes, actual_minutes, linked_type, linked_id, linked_title, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const f of arr("focusSessions")) {
      insFocus.run(
        String(f.id || uid("fcs")),
        userId,
        String(f.date || now.slice(0, 10)),
        String(f.mode || "pomodoro"),
        Number(f.plannedMinutes ?? 25),
        Number(f.actualMinutes ?? 25),
        String(f.linkedType || "none"),
        String(f.linkedId || ""),
        String(f.linkedTitle || ""),
        String(f.startedAt || now),
        String(f.endedAt || now)
      );
    }
    const insNote = db.prepare(
      "INSERT INTO notes (id, user_id, title, content, category, tags, pinned, archived, linked_date, linked_task_id, linked_goal_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const n of arr("notes")) {
      insNote.run(
        String(n.id || uid("not")),
        userId,
        String(n.title || "Note"),
        String(n.content || ""),
        String(n.category || "Personal"),
        JSON.stringify(n.tags || []),
        n.pinned ? 1 : 0,
        n.archived ? 1 : 0,
        n.linkedDate ? String(n.linkedDate) : null,
        n.linkedTaskId ? String(n.linkedTaskId) : null,
        n.linkedGoalId ? String(n.linkedGoalId) : null,
        String(n.createdAt || now),
        String(n.updatedAt || now)
      );
    }
    const insJournal = db.prepare(`
      INSERT INTO journal_entries (id, user_id, date, title, entry_type, mood, reflection, original_transcript, edited_text, handwriting_profile_id, tags_json, archived, achievements, gratitude, locked, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const j of arr("journalEntries", "journals")) {
      insJournal.run(
        String(j.id || uid("jrn")),
        userId,
        String(j.date || now.slice(0, 10)),
        String(j.title || ""),
        String(j.entryType || "text"),
        String(j.mood || "Focused"),
        String(j.reflection || ""),
        String(j.originalTranscript || ""),
        String(j.editedText || ""),
        String(j.handwritingProfileId || ""),
        JSON.stringify(j.tags || []),
        j.archived ? 1 : 0,
        String(j.achievements || ""),
        String(j.gratitude || ""),
        j.locked ? 1 : 0,
        String(j.createdAt || now),
        String(j.updatedAt || now)
      );
    }
    const insDiary = db.prepare(
      "INSERT INTO diary_logs (id, user_id, date, entry_time, title, activity, category, mood, energy, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const d of arr("diaryLogs")) {
      insDiary.run(
        String(d.id || uid("dlg")),
        userId,
        String(d.date || now.slice(0, 10)),
        String(d.entryTime || "09:00"),
        String(d.title || "Entry"),
        String(d.activity || ""),
        String(d.category || "Personal"),
        String(d.mood || "Focused"),
        Number(d.energy ?? 4),
        String(d.createdAt || now),
        String(d.updatedAt || now)
      );
    }
    const insAlarm = db.prepare(
      "INSERT INTO alarms (id, user_id, title, reminder_note, alarm_type, time, repeat_mode, selected_days, interval_minutes, start_time, end_time, tone, enabled, snooze_minutes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const a of arr("alarms")) {
      insAlarm.run(
        String(a.id || uid("alm")),
        userId,
        String(a.title || "Alarm"),
        String(a.reminderNote || ""),
        String(a.alarmType || "custom"),
        String(a.time || "07:00"),
        String(a.repeatMode || "daily"),
        JSON.stringify(a.selectedDays || []),
        Number(a.intervalMinutes ?? 60),
        String(a.startTime || "07:00"),
        String(a.endTime || "22:00"),
        String(a.tone || "crystal"),
        a.enabled === false ? 0 : 1,
        Number(a.snoozeMinutes ?? 5),
        String(a.createdAt || now),
        String(a.updatedAt || now)
      );
    }
    const insWater = db.prepare(
      "INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    for (const we of arr("waterEntries")) {
      insWater.run(
        String(we.id || uid("wen")),
        userId,
        String(we.date || now.slice(0, 10)),
        String(we.time || "08:00"),
        Number(we.amountMl ?? 250),
        String(we.note || ""),
        String(we.createdAt || now)
      );
    }
    const insTrk = db.prepare(
      "INSERT INTO tracker_entries (id, user_id, tracker_key, date, time, value_number, unit, label, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const te of arr("trackerEntries")) {
      await insTrk.run(
        String(te.id || uid("trk")),
        userId,
        String(te.trackerKey || "mood"),
        String(te.date || now.slice(0, 10)),
        String(te.time || "09:00"),
        Number(te.valueNumber ?? 0),
        String(te.unit || ""),
        String(te.label || ""),
        String(te.notes || ""),
        String(te.createdAt || now)
      );
    }
    const insCustomTrk = db.prepare(
      "INSERT INTO custom_trackers (id, user_id, name, unit, daily_target, icon, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const ct of arr("customTrackers")) {
      await insCustomTrk.run(
        String(ct.id || uid("ctk")),
        userId,
        String(ct.name || "Tracker"),
        String(ct.unit || "count"),
        Number(ct.dailyTarget ?? 1),
        String(ct.icon || "sparkles"),
        String(ct.color || "#5487FF"),
        String(ct.createdAt || now)
      );
    }
    const insHwProf = db.prepare(`
      INSERT INTO handwriting_profiles (
        id, user_id, name, language, generation_status, is_default, ink_color, slant_deg,
        letter_spacing, line_scale, paper_style, page_size, orientation, margin_mm,
        font_size, show_page_numbers, show_date_header, thumb_url, sample_images_json,
        glyph_count, version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const hp of arr("handwritingProfiles")) {
      await insHwProf.run(
        String(hp.id || uid("hwp")),
        userId,
        String(hp.name || "My Handwriting"),
        String(hp.language || "mixed"),
        String(hp.generationStatus || "draft"),
        hp.isDefault ? 1 : 0,
        String(hp.inkColor || "#1b3b72"),
        Number(hp.slantDeg ?? -1.5),
        Number(hp.letterSpacing ?? 0),
        Number(hp.lineScale ?? 1),
        String(hp.paperStyle || "classic-ruled"),
        String(hp.pageSize || "a4"),
        String(hp.orientation || "portrait"),
        Number(hp.marginMm ?? 18),
        Number(hp.fontSize ?? 24),
        hp.showPageNumbers === false ? 0 : 1,
        hp.showDateHeader === false ? 0 : 1,
        String(hp.thumbUrl || ""),
        JSON.stringify(hp.sampleImages || []),
        Number(hp.glyphCount ?? 0),
        Number(hp.version ?? 1),
        String(hp.createdAt || now),
        String(hp.updatedAt || now)
      );
    }
    const insHwGlyph = db.prepare(`
      INSERT INTO handwriting_glyphs (id, user_id, profile_id, char, data_url, aspect, source, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const hg of arr("handwritingGlyphs")) {
      await insHwGlyph.run(
        String(hg.id || uid("hwg")),
        userId,
        String(hg.profileId || ""),
        String(hg.char || ""),
        String(hg.dataUrl || ""),
        Number(hg.aspect ?? 0.72),
        hg.source === "photo" ? "photo" : "draw",
        String(hg.updatedAt || now)
      );
    }
    const insMem = db.prepare("INSERT INTO ai_memories (id, user_id, content, category, created_at) VALUES (?, ?, ?, ?, ?)");
    for (const m of arr("aiMemories")) {
      await insMem.run(
        String(m.id || uid("mem")),
        userId,
        String(m.content || m.fact || ""),
        String(m.category || "Personal"),
        String(m.createdAt || now)
      );
    }
    const profCount = (await db.prepare("SELECT COUNT(*) as c FROM handwriting_profiles WHERE user_id = ?").get(userId)).c;
    if (profCount === 0) {
      await upsertHandwritingProfile(userId, { name: "Raa's Natural Hand", isDefault: true });
    }
    await db.exec("COMMIT");
    await logActivity(userId, "restore", "backup", userId, "Restored JSON backup");
    return { ok: true, safetySnapshot };
  } catch (err) {
    await db.exec("ROLLBACK");
    throw err;
  }
}
async function resetUserWorkspace(userId) {
  const safetySnapshot = await createSqliteBackupSnapshot();
  await db.exec("BEGIN TRANSACTION");
  try {
    await db.prepare("DELETE FROM subtasks WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)").run(userId);
    await db.prepare("DELETE FROM milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)").run(userId);
    const tables = [
      "routine_occurrences",
      "routines",
      "tasks",
      "calendar_events",
      "goals",
      "habit_entries",
      "habits",
      "study_sessions",
      "study_subjects",
      "work_sessions",
      "work_projects",
      "focus_sessions",
      "notes",
      "journal_entries",
      "diary_logs",
      "alarms",
      "water_entries",
      "water_logs",
      "tracker_entries",
      "custom_trackers",
      "notifications",
      "handwriting_glyphs",
      "handwriting_profiles",
      "ai_memories",
      "export_history",
      "ai_messages",
      "ai_conversations"
    ];
    for (const tbl of tables) {
      if (tbl === "ai_messages") {
        await db.prepare("DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE user_id = ?)").run(userId);
      } else {
        await db.prepare(`DELETE FROM ${tbl} WHERE user_id = ?`).run(userId);
      }
    }
    await upsertHandwritingProfile(userId, { name: "Raa's Natural Hand", isDefault: true });
    await db.exec("COMMIT");
    await logActivity(userId, "reset", "workspace", userId, "Workspace reset with pre-reset SQLite snapshot");
    return { ok: true, safetySnapshot };
  } catch (err) {
    await db.exec("ROLLBACK");
    throw err;
  }
}
var init_studioDb = __esm({
  "server/studioDb.ts"() {
    init_db();
    init_studioValidation();
  }
});

// server/ai.ts
var ai_exports = {};
__export(ai_exports, {
  generateAiDailySchedule: () => generateAiDailySchedule,
  generateDailyAffirmation: () => generateDailyAffirmation,
  generateQuickDashboardInsight: () => generateQuickDashboardInsight,
  runMyDayAiChat: () => runMyDayAiChat
});
import { GoogleGenAI as GoogleGenAI2, ThinkingLevel, Type } from "@google/genai";
function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  try {
    return new GoogleGenAI2({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  } catch {
    return null;
  }
}
async function buildUserContextSnapshot(userId) {
  const settings = await getSettings(userId);
  const tz = settings.timezone || "Asia/Kolkata";
  const today = getTodayInTimezone(tz);
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const currentLocalTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(/* @__PURE__ */ new Date());
  const todayCtx = await getDayContext(userId, today, today);
  const yesterdayCtx = await getDayContext(userId, yesterday, today);
  const allTasks = await getTasks(userId);
  const upcomingTasks = allTasks.filter((t) => t.dueDate > today && t.status !== "Completed").slice(0, 12);
  const upcomingEvents = (await getCalendarEvents(userId)).filter((e) => e.date >= today).slice(0, 12);
  const goals = (await getGoals(userId)).slice(0, 8);
  const studySubjects = await getStudySubjects(userId);
  const workProjects = await getWorkProjects(userId);
  const recentNotes = (await getNotes(userId)).slice(0, 6);
  const alarms = await getAlarms(userId);
  const habits = await getHabits(userId);
  const routines = await getRoutines(userId, today);
  const weeklyTrend = buildDateRangeAnalytics({
    endDate: today,
    daysCount: 7,
    routines,
    routineOccurrences: await getAllRoutineOccurrences(userId),
    tasks: allTasks,
    studySessions: await getStudySessions(userId),
    workSessions: await getWorkSessions(userId),
    focusSessions: await getFocusSessions(userId),
    habits
  });
  return {
    timezone: tz,
    currentLocalTime,
    languagePreference: settings.language,
    responseStyle: settings.aiResponseStyle,
    today,
    yesterday,
    tomorrow,
    allTasks,
    todaySummary: {
      productivityScore: todayCtx.productivityScore,
      waterIntake: todayCtx.waterIntake,
      routines: todayCtx.routines.map((r) => ({
        id: r.id,
        title: r.title,
        time: `${r.startTime}-${r.endTime}`,
        category: r.category,
        status: r.occurrenceStatus
      })),
      tasks: todayCtx.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        time: t.dueTime || "Anytime",
        priority: t.priority,
        status: t.status,
        category: t.category
      })),
      overdueTasks: todayCtx.overdueTasks.map((t) => ({
        id: t.id,
        title: t.title,
        originalDueDate: t.dueDate,
        priority: t.priority,
        category: t.category
      })),
      events: todayCtx.events.map((e) => ({
        title: e.title,
        time: `${e.startTime}-${e.endTime}`,
        location: e.location
      })),
      ...(() => {
        const redacted = redactPrivateJournalForAi(
          Boolean(settings.aiShareJournalConsent),
          todayCtx.diaryLogs.map((d) => ({
            time: d.entryTime,
            title: d.title,
            activity: d.activity,
            category: d.category,
            mood: d.mood,
            energy: d.energy
          })),
          yesterdayCtx.journal
        );
        return {
          diaryLogsCount: redacted.diaryLogsCount,
          aiJournalAccessGranted: redacted.aiJournalAccessGranted,
          diaryLogsToday: redacted.diaryLogsToday
        };
      })(),
      focusMinutesToday: todayCtx.focusSessions.reduce((s, f) => s + f.actualMinutes, 0),
      healthTrackersToday: (await getTrackerEntries(userId, today)).map((t) => ({
        tracker: t.trackerKey,
        value: `${t.valueNumber} ${t.unit}`,
        label: t.label,
        time: t.time
      }))
    },
    yesterdaySummary: {
      productivityScore: yesterdayCtx.productivityScore,
      waterIntake: yesterdayCtx.waterIntake,
      routinesCompleted: yesterdayCtx.routines.filter((r) => r.occurrenceStatus === "completed").length,
      routinesTotal: yesterdayCtx.routines.length,
      routinesSkipped: yesterdayCtx.routines.filter((r) => r.occurrenceStatus === "skipped").map((r) => ({ title: r.title, reason: r.skippedReason })),
      tasksCompleted: yesterdayCtx.tasks.filter((t) => t.status === "Completed").length,
      tasksTotal: yesterdayCtx.tasks.length,
      studyMinutes: yesterdayCtx.studySessions.reduce((s, x) => s + x.durationMinutes, 0),
      workMinutes: yesterdayCtx.workSessions.reduce((s, x) => s + x.durationMinutes, 0),
      diaryLogsCount: yesterdayCtx.diaryLogs.length,
      journalMood: (await getSettings(userId)).aiShareJournalConsent ? yesterdayCtx.journal?.mood || "" : "",
      journalReflection: (await getSettings(userId)).aiShareJournalConsent ? yesterdayCtx.journal?.reflection || "" : ""
    },
    aiMemories: (await getAiMemories(userId)).map((m) => ({ category: m.category, content: m.content })),
    alarms: alarms.map((a) => ({
      id: a.id,
      title: a.title,
      type: a.alarmType,
      time: a.time,
      repeatMode: a.repeatMode,
      intervalMinutes: a.intervalMinutes,
      enabled: a.enabled
    })),
    habits: habits.map((h) => ({
      id: h.id,
      title: h.title,
      category: h.category,
      weeklyTarget: h.weeklyTarget,
      doneToday: h.entries.some((e) => e.date === today && e.completed),
      streakDays: calculateHabitStreak(h, today)
    })),
    weeklyTrend: weeklyTrend.map((p) => ({
      date: p.date,
      score: p.score,
      tasks: `${p.tasksCompleted}/${p.tasksTotal}`,
      routines: `${p.routinesCompleted}/${p.routinesTotal}`,
      focusMin: p.focusMinutes
    })),
    upcomingTasks: upcomingTasks.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, priority: t.priority })),
    upcomingEvents: upcomingEvents.map((e) => ({ title: e.title, date: e.date, time: `${e.startTime}-${e.endTime}` })),
    goals: goals.map((g) => ({ id: g.id, title: g.title, progress: g.progress, status: g.status, targetDate: g.targetDate })),
    studySubjects: studySubjects.map((s) => ({
      name: s.name,
      chapters: `${s.chaptersCompleted}/${s.chaptersTotal}`,
      nextRevisionDate: s.nextRevisionDate
    })),
    workProjects: workProjects.map((w) => ({
      title: w.title,
      deadline: w.deadline,
      progress: w.progress,
      status: w.status
    })),
    recentNotes: recentNotes.map((n) => ({ title: n.title, category: n.category, content: n.content.slice(0, 180) }))
  };
}
function parseProposedActions(rawText) {
  const match = rawText.match(/<proposed_actions>([\s\S]*?)<\/proposed_actions>/i);
  if (!match) {
    return { cleanText: rawText.trim(), proposedActions: [] };
  }
  const cleanText = rawText.replace(/<proposed_actions>[\s\S]*?<\/proposed_actions>/i, "").trim();
  try {
    const parsed = JSON.parse(match[1].trim());
    if (Array.isArray(parsed)) {
      return { cleanText, proposedActions: parsed };
    }
  } catch {
  }
  return { cleanText, proposedActions: [] };
}
async function runSmartLocalAi(params, snapshot) {
  const msg = (params.message || "").toLowerCase();
  const isHi = msg.includes("\u092A\u094D\u0932\u093E\u0928") || msg.includes("\u0915\u093E\u092E") || msg.includes("\u0921\u093E\u092F\u0930\u0940") || msg.includes("\u092A\u093E\u0928\u0940") || msg.includes("\u0906\u091C") || msg.includes("\u0915\u0948\u0938\u0947") || snapshot.languagePreference === "hi";
  const isGu = !isHi && (msg.includes("\u0AAA\u0ACD\u0AB2\u0ABE\u0AA8") || msg.includes("\u0A95\u0ABE\u0AAE") || msg.includes("\u0AA1\u0ABE\u0AAF\u0AB0\u0AC0") || msg.includes("\u0AAA\u0ABE\u0AA3\u0AC0") || msg.includes("\u0A86\u0A9C") || msg.includes("\u0A95\u0AB0\u0ACB") || msg.includes("\u0A95\u0AC7\u0AAE") || msg.includes("su karyu") || msg.includes("ketla vage") || msg.includes("maro") || snapshot.languagePreference === "gu" || snapshot.languagePreference === "gu-en");
  const actions = [];
  let replyText = "";
  const pendingTasks = snapshot.allTasks.filter((t) => t.status !== "Completed");
  const overdueTasks = pendingTasks.filter((t) => t.dueDate < snapshot.today);
  const todaysTasks = pendingTasks.filter((t) => t.dueDate === snapshot.today);
  if (msg.includes("routine") || msg.includes("\u0AB0\u0AC2\u0A9F\u0ABF\u0AA8") || msg.includes("timetable")) {
    actions.push({
      type: "navigate_module",
      label: "Open Routine & Timetable",
      payload: { module: "routine" }
    });
  } else if (msg.includes("task") || msg.includes("\u0A95\u0ABE\u0AAE") || msg.includes("todo")) {
    actions.push({
      type: "navigate_module",
      label: "Open Tasks List",
      payload: { module: "tasks" }
    });
  } else if (msg.includes("diary") || msg.includes("\u0AA1\u0ABE\u0AAF\u0AB0\u0AC0") || msg.includes("note") || msg.includes("\u0AA8\u0ACB\u0A9F\u0ACD\u0AB8")) {
    actions.push({
      type: "navigate_module",
      label: "Open Diary & Notes",
      payload: { module: "notes" }
    });
  } else if (msg.includes("alarm") || msg.includes("\u0A8F\u0AB2\u0ABE\u0AB0\u0ACD\u0AAE")) {
    actions.push({
      type: "navigate_module",
      label: "Open Alarms",
      payload: { module: "alarms" }
    });
  }
  const isTaskCreateIntent = msg.includes("task") || msg.includes("\u0A9F\u0ABE\u0AB8\u0ACD\u0A95") || msg.includes("\u0A95\u0ABE\u0AAE") || msg.includes("\u0AAC\u0AA8\u0ABE\u0AB5\u0ACB") || msg.includes("\u0A89\u0AAE\u0AC7\u0AB0\u0ACB") || msg.includes("add") || msg.includes("create") || msg.includes("remind") || msg.includes("\u0AAF\u0ABE\u0AA6") || msg.includes("divase") || msg.includes("divas");
  if (isTaskCreateIntent && (msg.includes("\u0A95\u0ABE\u0AAE") || msg.includes("\u0A9F\u0ABE\u0AB8\u0ACD\u0A95") || msg.includes("task") || msg.includes("\u0AAC\u0AA8\u0ABE\u0AB5\u0ACB") || msg.includes("add") || msg.includes("create"))) {
    let targetDate = snapshot.today;
    if (msg.includes("\u0A95\u0ABE\u0AB2\u0AC7") || msg.includes("tomorrow") || msg.includes("aavtikaale")) {
      targetDate = snapshot.tomorrow;
    } else if (msg.includes("\u0AAA\u0AB0\u0AAE") || msg.includes("day after")) {
      targetDate = addDays(snapshot.today, 2);
    } else {
      const dateNumMatch = msg.match(/(\d{1,2})\s*(તારીખ|date|th|st|nd|rd)/i);
      if (dateNumMatch) {
        const dayNum = parseInt(dateNumMatch[1], 10);
        if (dayNum >= 1 && dayNum <= 31) {
          const parts = snapshot.today.split("-");
          targetDate = `${parts[0]}-${parts[1]}-${String(dayNum).padStart(2, "0")}`;
        }
      }
    }
    let targetTime = "";
    const timeMatch = msg.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|વાગે|vage|સવારે|સાંજે|બપોરે|રાત્રે)/i);
    if (timeMatch) {
      let hour = parseInt(timeMatch[1], 10);
      const min = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const mod = (timeMatch[3] || "").toLowerCase();
      if ((mod === "pm" || mod === "\u0AB8\u0ABE\u0A82\u0A9C\u0AC7" || mod === "\u0AAC\u0AAA\u0ACB\u0AB0\u0AC7" || mod === "\u0AB0\u0ABE\u0AA4\u0ACD\u0AB0\u0AC7") && hour < 12) {
        hour += 12;
      } else if ((mod === "am" || mod === "\u0AB8\u0AB5\u0ABE\u0AB0\u0AC7") && hour === 12) {
        hour = 0;
      }
      targetTime = `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
    }
    let cleanTitle = params.message.replace(/mane|maro|mara|aa|divase|kam|karv|anu|che|tak|task|banav|banavo|ni|te|uoto|auto|metic|apo|add|create|please|bhai/gi, " ").replace(/[.,!?;:]/g, " ").replace(/\s+/g, " ").trim();
    if (!cleanTitle || cleanTitle.length < 3) {
      cleanTitle = "Important Scheduled Task";
    } else {
      cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
    }
    let category = "Personal";
    if (msg.includes("study") || msg.includes("\u0AB5\u0ABE\u0A82\u0A9A") || msg.includes("\u0AAD\u0AA3") || msg.includes("book") || msg.includes("exam")) {
      category = "Study";
    } else if (msg.includes("work") || msg.includes("\u0A93\u0AAB\u0ABF\u0AB8") || msg.includes("project") || msg.includes("client")) {
      category = "Work";
    } else if (msg.includes("walk") || msg.includes("gym") || msg.includes("\u0AA6\u0ACB\u0AA1") || msg.includes("\u0A95\u0AB8\u0AB0\u0AA4") || msg.includes("\u0AA6\u0AB5\u0ABE")) {
      category = "Health";
    }
    const priority = msg.includes("urgent") || msg.includes("\u0AA4\u0ABE\u0AA4\u0ACD\u0A95\u0ABE\u0AB2\u0ABF\u0A95") ? "Urgent" : msg.includes("high") || msg.includes("\u0A96\u0ABE\u0AB8") || msg.includes("\u0AAE\u0AB9\u0AA4\u0ACD\u0AB5") ? "High" : "Medium";
    if (isGu) {
      replyText = `### \u2728 \u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7 \u0A9F\u0ABE\u0AB8\u0ACD\u0A95 \u0AA4\u0AC8\u0AAF\u0ABE\u0AB0 \u0A9B\u0AC7 \u0AAD\u0ABE\u0A88!

`;
      replyText += `\u0AAE\u0AC7\u0A82 \u0AA4\u0AAE\u0ABE\u0AB0\u0AC0 \u0AB5\u0ABE\u0AA4 \u0AB8\u0AAE\u0A9C\u0AC0\u0AA8\u0AC7 \u0AA8\u0AC0\u0A9A\u0AC7 \u0AAE\u0AC1\u0A9C\u0AAC\u0AA8\u0AC1\u0A82 \u0A9F\u0ABE\u0AB8\u0ACD\u0A95 \u0AA4\u0AC8\u0AAF\u0ABE\u0AB0 \u0A95\u0AB0\u0AC0 \u0AA6\u0AC0\u0AA7\u0AC1\u0A82 \u0A9B\u0AC7:

`;
      replyText += `- \u{1F4DD} **\u0A9F\u0ABE\u0AB8\u0ACD\u0A95**: **${cleanTitle}**
`;
      replyText += `- \u{1F4C5} **\u0AA4\u0ABE\u0AB0\u0AC0\u0A96**: **${targetDate}** ${targetDate === snapshot.today ? "(\u0A86\u0A9C\u0AC7)" : targetDate === snapshot.tomorrow ? "(\u0A95\u0ABE\u0AB2\u0AC7)" : ""}
`;
      if (targetTime) replyText += `- \u23F0 **\u0AB8\u0AAE\u0AAF**: **${targetTime}**
`;
      replyText += `- \u{1F3F7}\uFE0F **\u0A95\u0AC7\u0A9F\u0AC7\u0A97\u0AB0\u0AC0**: **${category}** (${priority} \u0AAA\u0ACD\u0AB0\u0ABE\u0AAF\u0ACB\u0AB0\u0ABF\u0A9F\u0AC0)

`;
      replyText += `\u0AA8\u0AC0\u0A9A\u0AC7 \u0A86\u0AAA\u0AC7\u0AB2\u0ABE **[+ Add Task]** \u0AAC\u0A9F\u0AA8 \u0AAA\u0AB0 \u0A95\u0ACD\u0AB2\u0ABF\u0A95 \u0A95\u0AB0\u0AA4\u0ABE\u0A82 \u0A9C \u0AA4\u0AC7 \u0AB8\u0AC0\u0AA7\u0AC1\u0A82 \u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0A9F\u0ABE\u0AB8\u0ACD\u0A95 \u0AB2\u0ABF\u0AB8\u0ACD\u0A9F\u0AAE\u0ABE\u0A82 \u0AB8\u0AC7\u0AB5 \u0AA5\u0A88 \u0A9C\u0AB6\u0AC7! \u0AAC\u0AC0\u0A9C\u0AC1\u0A82 \u0A95\u0A82\u0A88 \u0AAA\u0AA3 \u0A95\u0ABE\u0AAE \u0AB9\u0ACB\u0AAF \u0AA4\u0ACB \u0AAE\u0AA8\u0AC7 \u0AB5\u0ABF\u0AA8\u0ABE \u0AB8\u0A82\u0A95\u0ACB\u0A9A\u0AC7 \u0A95\u0AB9\u0ACB! \u{1F60A}`;
    } else {
      replyText = `### \u2728 Task Prepared For You!

`;
      replyText += `I understood your request and have prepared the task with all details:

`;
      replyText += `- \u{1F4DD} **Task**: **${cleanTitle}**
`;
      replyText += `- \u{1F4C5} **Due Date**: **${targetDate}**
`;
      if (targetTime) replyText += `- \u23F0 **Time**: **${targetTime}**
`;
      replyText += `- \u{1F3F7}\uFE0F **Category**: **${category}** (${priority} Priority)

`;
      replyText += `Tap the **[+ Add Task]** button below to save it directly to your schedule!`;
    }
    actions.push({
      type: "create_task",
      label: `Add Task: '${cleanTitle.slice(0, 26)}'`,
      payload: {
        title: cleanTitle,
        dueDate: targetDate,
        dueTime: targetTime,
        category,
        priority
      }
    });
    if (targetTime) {
      actions.push({
        type: "create_alarm",
        label: `Set Reminder Alarm for ${targetTime}`,
        payload: {
          title: cleanTitle,
          time: targetTime,
          alarmType: "task",
          tone: "crystal"
        }
      });
    }
    actions.push({
      type: "navigate_module",
      label: "Open Tasks List",
      payload: { module: "tasks" }
    });
  } else if (msg.includes("plan") || msg.includes("\u0AAA\u0ACD\u0AB2\u0ABE\u0AA8") || msg.includes("schedule") || msg.includes("day") || msg.includes("divas")) {
    if (isGu) {
      replyText = `### \u{1F4CB} \u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0A86\u0A9C\u0AA8\u0ABE \u0AA6\u0ABF\u0AB5\u0AB8\u0AA8\u0ACB \u0AAC\u0AC7\u0AB8\u0ACD\u0A9F \u0AAA\u0ACD\u0AB2\u0ABE\u0AA8 (${snapshot.currentLocalTime})

`;
      replyText += `\u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0AB0\u0AC7\u0A95\u0ACB\u0AB0\u0ACD\u0AA1\u0ACD\u0AB8 \u0AAE\u0AC1\u0A9C\u0AAC: \u0AA4\u0AAE\u0ABE\u0AB0\u0AC0 \u0AAA\u0ABE\u0AB8\u0AC7 \u0A86\u0A9C\u0AC7 **${todaysTasks.length} \u0A86\u0A9C\u0AA8\u0ABE \u0A95\u0ABE\u0AAE\u0ACB** \u0A9B\u0AC7 \u0A85\u0AA8\u0AC7 **${overdueTasks.length} \u0A9C\u0AC2\u0AA8\u0ABE \u0A95\u0ABE\u0AAE\u0ACB** \u0AAC\u0ABE\u0A95\u0AC0 \u0A9B\u0AC7.

`;
      replyText += `**\u0A86\u0A97\u0AB3\u0AA8\u0AC1\u0A82 \u0AB6\u0ABF\u0AA1\u0ACD\u0AAF\u0AC1\u0AB2:**
`;
      replyText += `- **${snapshot.currentLocalTime} \u2014 \u0AAA\u0ACD\u0AB0\u0ABE\u0AAF\u0ACB\u0AB0\u0ABF\u0A9F\u0AC0 \u0AAB\u0ACB\u0A95\u0AB8 \u0AAC\u0ACD\u0AB2\u0ACB\u0A95**: \u0AB8\u0ACC\u0AA5\u0AC0 \u0AAE\u0AB9\u0AA4\u0ACD\u0AB5\u0AA8\u0AC1\u0A82 \u0AAA\u0AC7\u0AA8\u0ACD\u0AA1\u0ABF\u0A82\u0A97 \u0A95\u0ABE\u0AAE \u0AAA\u0AC2\u0AB0\u0AC1\u0A82 \u0A95\u0AB0\u0ACB.
`;
      replyText += `- **\u0AB9\u0ABE\u0A87\u0AA1\u0ACD\u0AB0\u0AC7\u0AB6\u0AA8 & \u0A8F\u0AA8\u0AB0\u0ACD\u0A9C\u0AC0 \u0AB0\u0AC0\u0A9A\u0ABE\u0AB0\u0ACD\u0A9C**: \u0A8F\u0A95 \u0A97\u0ACD\u0AB2\u0ABE\u0AB8 \u0AAA\u0ABE\u0AA3\u0AC0 \u0AAA\u0AC0\u0AB5\u0ACB \u0A85\u0AA8\u0AC7 \u0AEB \u0AAE\u0ABF\u0AA8\u0ABF\u0A9F \u0AB5\u0ACB\u0A95 \u0AB2\u0ACB.
`;
      replyText += `- **\u0AB8\u0ABE\u0A82\u0A9C\u0AC7 \u0AB0\u0ABF\u0AB5\u0ACD\u0AAF\u0AC1 & \u0AA1\u0ABE\u0AAF\u0AB0\u0AC0**: \u0A86\u0A9C\u0AA8\u0ABE \u0AAA\u0AC2\u0AB0\u0ABE \u0AA5\u0AAF\u0AC7\u0AB2\u0ABE \u0A95\u0ABE\u0AAE\u0ACB \u0AA8\u0ACB\u0A82\u0AA7\u0AC0\u0AA8\u0AC7 \u0AA1\u0ABE\u0AAF\u0AB0\u0AC0 \u0AB2\u0A96\u0ACB.

`;
      replyText += `\u0AA8\u0AC0\u0A9A\u0AC7 \u0AE7-\u0A95\u0ACD\u0AB2\u0ABF\u0A95 \u0AAC\u0A9F\u0AA8 \u0A86\u0AAA\u0AC7\u0AB2\u0ABE \u0A9B\u0AC7 \u0A9C\u0AC7\u0AA8\u0ABE\u0AA5\u0AC0 \u0AA4\u0AAE\u0AC7 \u0AB8\u0AC0\u0AA7\u0ABE \u0A9F\u0ABE\u0AB8\u0ACD\u0A95 \u0A85\u0AA8\u0AC7 \u0A8F\u0AB2\u0ABE\u0AB0\u0ACD\u0AAE \u0AB8\u0AC7\u0AB5 \u0A95\u0AB0\u0AC0 \u0AB6\u0A95\u0ACB \u0A9B\u0ACB.`;
    } else {
      replyText = `### \u{1F4CB} Your Optimized Day Plan (${snapshot.currentLocalTime})

`;
      replyText += `Based on your records, you have **${todaysTasks.length} tasks scheduled for today** and **${overdueTasks.length} overdue items** needing attention.

`;
      replyText += `**Action Timeline:**
`;
      replyText += `- **${snapshot.currentLocalTime} \u2014 Deep Focus Block**: Knock out your top priority item.
`;
      replyText += `- **Afternoon Hydration & Break**: Log water and recharge energy.
`;
      replyText += `- **Evening Review**: Complete pending to-dos and record your daily diary story.

`;
      replyText += `Tap the 1-click action buttons below to quickly confirm and save.`;
    }
    if (todaysTasks[0]) {
      actions.push({
        type: "create_alarm",
        label: `Set Focus Alarm: '${todaysTasks[0].title.slice(0, 24)}'`,
        payload: {
          title: `Focus: ${todaysTasks[0].title}`,
          time: snapshot.currentLocalTime,
          alarmType: "task",
          tone: "crystal"
        }
      });
    }
    actions.push({
      type: "log_water",
      label: "Log +250 ml Water Intake",
      payload: { date: snapshot.today, amountMl: 250 }
    });
  } else if (msg.includes("diary") || msg.includes("\u0AA1\u0ABE\u0AAF\u0AB0\u0AC0") || msg.includes("review") || msg.includes("story") || msg.includes("\u0AB2\u0A96\u0ACB") || msg.includes("\u0AB5\u0ABE\u0A97\u0AC7")) {
    if (isGu) {
      replyText = `### \u{1F4D6} \u0A86\u0A9C\u0AA8\u0AC0 \u0AA1\u0ABE\u0AAF\u0AB0\u0AC0 \u0A85\u0AA8\u0AC7 \u0AB0\u0ABF\u0AB5\u0ACD\u0AAF\u0AC1 \u0AB8\u0AAE\u0AB0\u0AC0

`;
      replyText += `\u0A86\u0A9C\u0AC7 \u0AA4\u0ABE\u0AB0\u0AC0\u0A96 **${snapshot.today}** \u0AA8\u0ABE \u0AB0\u0ACB\u0A9C \u0AA4\u0AAE\u0AC7 \u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0A95\u0ABE\u0AAE\u0ACB \u0A85\u0AA8\u0AC7 \u0A86\u0AA6\u0AA4\u0ACB \u0AAA\u0AB0 \u0AB8\u0ABE\u0AB0\u0ACB \u0AAB\u0ACB\u0A95\u0AB8 \u0A9C\u0ABE\u0AB3\u0AB5\u0ACD\u0AAF\u0ACB \u0A9B\u0AC7.

`;
      replyText += `- **\u0AB8\u0AAE\u0AAF**: ${snapshot.currentLocalTime}
`;
      replyText += `- **\u0AB8\u0ACD\u0AA5\u0ABF\u0AA4\u0ABF**: \u0AA6\u0ABF\u0AB5\u0AB8\u0AA8\u0ABE \u0AB0\u0AC2\u0A9F\u0ABF\u0AA8 \u0AB5\u0ACD\u0AAF\u0AB5\u0AB8\u0ACD\u0AA5\u0ABF\u0AA4 \u0A9A\u0ABE\u0AB2\u0AC0 \u0AB0\u0AB9\u0ACD\u0AAF\u0ABE \u0A9B\u0AC7.
`;
      replyText += `- **\u0AB8\u0AC1\u0A9D\u0ABE\u0AB5**: \u0A86\u0A9C\u0AA8\u0ABE \u0AA6\u0ABF\u0AB5\u0AB8\u0AA8\u0ABE \u0AAE\u0AC1\u0A96\u0ACD\u0AAF \u0A85\u0AA8\u0AC1\u0AAD\u0AB5\u0ACB \u0A85\u0AA8\u0AC7 \u0AB8\u0ABF\u0AA6\u0ACD\u0AA7\u0ABF\u0A93 \u0AA1\u0ABE\u0AAF\u0AB0\u0AC0\u0AAE\u0ABE\u0A82 \u0AA8\u0ACB\u0A82\u0AA7\u0AC0 \u0AB2\u0ACB.

`;
      replyText += `\u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7 \u0AE7-\u0A95\u0ACD\u0AB2\u0ABF\u0A95\u0AAE\u0ABE\u0A82 \u0A86\u0A9C\u0AA8\u0AC0 \u0AA1\u0ABE\u0AAF\u0AB0\u0AC0 \u0A8F\u0AA8\u0ACD\u0A9F\u0ACD\u0AB0\u0AC0 \u0AA4\u0AC8\u0AAF\u0ABE\u0AB0 \u0A9B\u0AC7:`;
    } else {
      replyText = `### \u{1F4D6} Daily Review & Journal Brief

`;
      replyText += `Reviewing your progress for **${snapshot.today}** at **${snapshot.currentLocalTime}**:

`;
      replyText += `- **Status**: Consistent progress across active tasks and habits.
`;
      replyText += `- **Reflection**: Maintaining momentum and staying on schedule.

`;
      replyText += `I have prepared a one-click diary reflection for you below:`;
    }
    actions.push({
      type: "log_diary",
      label: `Save Diary Entry (${snapshot.currentLocalTime})`,
      payload: {
        date: snapshot.today,
        entryTime: snapshot.currentLocalTime,
        title: "Daily Progress & Reflection",
        activity: "Focused on daily routines, completed scheduled tasks, and maintained positive habits.",
        category: "Personal",
        mood: "Focused",
        energy: 4
      }
    });
  } else if (msg.includes("water") || msg.includes("\u0AAA\u0ABE\u0AA3\u0AC0") || msg.includes("\u092A\u093E\u0928\u0940") || msg.includes("hydration") || msg.includes("glass")) {
    if (isHi) {
      replyText = `### \u{1F4A7} \u092A\u093E\u0928\u0940 \u092A\u0940\u0928\u0947 \u0915\u093E \u091F\u094D\u0930\u0948\u0915\u0930 \u0914\u0930 \u0905\u0932\u093E\u0930\u094D\u092E

`;
      replyText += `\u0939\u093E\u0907\u0921\u094D\u0930\u0947\u0936\u0928 \u0906\u092A\u0915\u0947 \u0936\u0930\u0940\u0930 \u0914\u0930 \u090F\u0915\u093E\u0917\u094D\u0930\u0924\u093E \u0915\u0947 \u0932\u093F\u090F \u092C\u0939\u0941\u0924 \u091C\u093C\u0930\u0942\u0930\u0940 \u0939\u0948\u0964
`;
      replyText += `\u0905\u092D\u0940 \u090F\u0915 \u0917\u093F\u0932\u093E\u0938 (250 ml) \u092A\u093E\u0928\u0940 \u092A\u093F\u090F\u0902! \u0928\u0940\u091A\u0947 1-\u0915\u094D\u0932\u093F\u0915 \u092E\u0947\u0902 \u0938\u0947\u0935 \u0915\u0930\u0947\u0902\u0964`;
    } else if (isGu) {
      replyText = `### \u{1F4A7} \u0AAA\u0ABE\u0AA3\u0AC0 \u0AAA\u0AC0\u0AB5\u0ABE\u0AA8\u0AC1\u0A82 \u0A9F\u0ACD\u0AB0\u0AC7\u0A95\u0ABF\u0A82\u0A97 \u0A85\u0AA8\u0AC7 \u0A8F\u0AB2\u0ABE\u0AB0\u0ACD\u0AAE

`;
      replyText += `\u0AB9\u0ABE\u0A87\u0AA1\u0ACD\u0AB0\u0AC7\u0AB6\u0AA8 \u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0AB6\u0AB0\u0AC0\u0AB0 \u0A85\u0AA8\u0AC7 \u0AAE\u0A97\u0A9C\u0AA8\u0AC0 \u0A8A\u0AB0\u0ACD\u0A9C\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7 \u0A96\u0AC2\u0AAC \u0A9C \u0A9C\u0AB0\u0AC2\u0AB0\u0AC0 \u0A9B\u0AC7.
`;
      replyText += `\u0AB9\u0AAE\u0AA3\u0ABE\u0A82 \u0A9C \u0A8F\u0A95 \u0AAE\u0ACB\u0A9F\u0ACB \u0A97\u0ACD\u0AB2\u0ABE\u0AB8 (\u0AE8\u0AEB\u0AE6 \u0AAE\u0ABF\u0AB2\u0AC0) \u0AAA\u0ABE\u0AA3\u0AC0 \u0AAA\u0AC0 \u0AB2\u0ACB! \u0AE7-\u0A95\u0ACD\u0AB2\u0ABF\u0A95\u0AAE\u0ABE\u0A82 \u0AA8\u0AC0\u0A9A\u0AC7\u0AA5\u0AC0 \u0AB2\u0ACB\u0A97 \u0A95\u0AB0\u0AC0 \u0AB2\u0ACB.`;
    } else {
      replyText = `### \u{1F4A7} Hydration Tracker & Coach

`;
      replyText += `Staying hydrated is key for sustained focus and energy throughout the day.
`;
      replyText += `Drink a fresh glass of water (250 ml) right now! Tap below to log it.`;
    }
    actions.push({
      type: "log_water",
      label: isHi ? "Log +250 ml \u092A\u093E\u0928\u0940 (+1 \u0917\u093F\u0932\u093E\u0938)" : "Log +250 ml Water (+\u0AE7 \u0A97\u0ACD\u0AB2\u0ABE\u0AB8)",
      payload: { date: snapshot.today, amountMl: 250 }
    });
    actions.push({
      type: "create_alarm",
      label: isHi ? "Set \u092A\u093E\u0928\u0940 \u0905\u0932\u093E\u0930\u094D\u092E (\u0939\u0930 90 \u092E\u093F\u0928\u091F)" : "Set Hydration Alarm (\u0AA6\u0AB0 \u0AEF\u0AE6 \u0AAE\u0ABF\u0AA8\u0ABF\u0A9F\u0AC7)",
      payload: {
        title: isHi ? "\u092A\u093E\u0928\u0940 \u092A\u0940\u0928\u0947 \u0915\u093E \u0938\u092E\u092F (Drink Water)" : "Drink Water (\u0AAA\u0ABE\u0AA3\u0AC0 \u0AAA\u0AC0\u0AB5\u0ABE\u0AA8\u0ACB \u0AB8\u0AAE\u0AAF)",
        time: snapshot.currentLocalTime,
        alarmType: "water",
        repeatMode: "interval",
        intervalMinutes: 90,
        startTime: "08:00",
        endTime: "22:00",
        tone: "waterdrop"
      }
    });
  } else {
    if (isHi) {
      replyText = `### \u{1F31F} AURAA AI \u0905\u0938\u093F\u0938\u094D\u091F\u0947\u0902\u091F \u0924\u0948\u092F\u093E\u0930 \u0939\u0948

`;
      replyText += `\u0928\u092E\u0938\u094D\u0924\u0947! \u092E\u0948\u0902 \u0906\u092A\u0915\u0947 \u0938\u092D\u0940 \u0915\u093E\u0930\u094D\u092F, \u0930\u0942\u091F\u0940\u0928, \u0921\u093E\u092F\u0930\u0940, \u0905\u0932\u093E\u0930\u094D\u092E \u0914\u0930 \u092A\u093E\u0928\u0940 \u0915\u0947 \u0932\u0915\u094D\u0937\u094D\u092F \u0938\u0947 \u0932\u093E\u0907\u0935 \u091C\u0941\u0921\u093C\u093E \u0939\u0942\u0901\u0964

`;
      replyText += `**\u092E\u0948\u0902 \u0906\u092A\u0915\u0940 \u0915\u094D\u092F\u093E \u092E\u0926\u0926 \u0915\u0930 \u0938\u0915\u0924\u093E \u0939\u0942\u0901?**
`;
      replyText += `- *"\u0906\u091C \u0915\u093E \u092A\u094D\u0932\u093E\u0928 \u092C\u0928\u093E\u0913"* \u2014 \u0938\u092E\u092F \u0915\u0947 \u0905\u0928\u0941\u0938\u093E\u0930 \u0936\u0947\u0921\u094D\u092F\u0942\u0932 \u0924\u0948\u092F\u093E\u0930 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F
`;
      replyText += `- *"\u0921\u093E\u092F\u0930\u0940 \u092E\u0947\u0902 \u0932\u093F\u0916\u094B"* \u2014 \u0906\u091C \u0915\u093E \u0938\u093E\u0930\u093E\u0902\u0936 \u0914\u0930 \u090F\u0902\u091F\u094D\u0930\u0940 \u0938\u0947\u0935 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F
`;
      replyText += `- *"\u092A\u093E\u0928\u0940 \u0915\u093E \u0905\u0932\u093E\u0930\u094D\u092E \u0932\u0917\u093E\u0913"* \u2014 \u0939\u0930 \u0915\u0941\u091B \u0938\u092E\u092F \u092E\u0947\u0902 \u0939\u093E\u0907\u0921\u094D\u0930\u0947\u0936\u0928 \u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930 \u0915\u0947 \u0932\u093F\u090F
`;
      replyText += `- *"\u091F\u093E\u0938\u094D\u0915 \u091C\u094B\u0921\u093C\u094B"* \u2014 \u0928\u092F\u093E \u0915\u093E\u092E \u0938\u0947\u0935 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F

`;
      replyText += `\u0906\u092A \u0939\u093F\u0928\u094D\u0926\u0940, \u0917\u0941\u091C\u0930\u093E\u0924\u0940 \u092F\u093E English \u0915\u093F\u0938\u0940 \u092E\u0947\u0902 \u092D\u0940 \u092C\u093E\u0924 \u0915\u0930 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902!`;
    } else if (isGu) {
      replyText = `### \u{1F31F} AURAA AI \u0A86\u0AB8\u0ABF\u0AB8\u0ACD\u0A9F\u0AA8\u0ACD\u0A9F \u0AA4\u0AC8\u0AAF\u0ABE\u0AB0 \u0A9B\u0AC7

`;
      replyText += `\u0AA8\u0AAE\u0AB8\u0ACD\u0AA4\u0AC7! \u0AB9\u0AC1\u0A82 \u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0AA4\u0AAE\u0ABE\u0AAE \u0A9F\u0ABE\u0AB8\u0ACD\u0A95, \u0AB0\u0AC2\u0A9F\u0ABF\u0AA8, \u0AA1\u0ABE\u0AAF\u0AB0\u0AC0, \u0A8F\u0AB2\u0ABE\u0AB0\u0ACD\u0AAE \u0A85\u0AA8\u0AC7 \u0AAA\u0ABE\u0AA3\u0AC0\u0AA8\u0ABE \u0A9F\u0ABE\u0AB0\u0ACD\u0A97\u0AC7\u0A9F \u0AB8\u0ABE\u0AA5\u0AC7 \u0AB2\u0ABE\u0A88\u0AB5 \u0A9C\u0ACB\u0AA1\u0ABE\u0AAF\u0AC7\u0AB2\u0ACB \u0A9B\u0AC1\u0A82.

`;
      replyText += `**\u0AB9\u0AC1\u0A82 \u0AA4\u0AAE\u0ABE\u0AB0\u0AC0 \u0AB6\u0AC1\u0A82 \u0AAE\u0AA6\u0AA6 \u0A95\u0AB0\u0AC0 \u0AB6\u0A95\u0AC1\u0A82?**
`;
      replyText += `- *"\u0A86\u0A9C\u0AA8\u0ACB \u0AAA\u0ACD\u0AB2\u0ABE\u0AA8 \u0AAC\u0AA8\u0ABE\u0AB5\u0ACB"* \u2014 \u0AB8\u0AAE\u0AAF \u0AAE\u0AC1\u0A9C\u0AAC \u0AB6\u0AC7\u0AA1\u0ACD\u0AAF\u0AC1\u0AB2 \u0A97\u0ACB\u0AA0\u0AB5\u0AB5\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7
`;
      replyText += `- *"\u0AA1\u0ABE\u0AAF\u0AB0\u0AC0\u0AAE\u0ABE\u0A82 \u0AB2\u0A96\u0ACB"* \u2014 \u0A86\u0A9C\u0AA8\u0ABE \u0AA6\u0ABF\u0AB5\u0AB8\u0AA8\u0AC0 \u0AB8\u0AAE\u0AB0\u0AC0 \u0A85\u0AA8\u0AC7 \u0A8F\u0AA8\u0ACD\u0A9F\u0ACD\u0AB0\u0AC0 \u0A95\u0AB0\u0AB5\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7
`;
      replyText += `- *"\u0AAA\u0ABE\u0AA3\u0AC0\u0AA8\u0ACB \u0A8F\u0AB2\u0ABE\u0AB0\u0ACD\u0AAE \u0AAE\u0AC1\u0A95\u0ACB"* \u2014 \u0AA6\u0AB0 \u0AA5\u0ACB\u0AA1\u0ABE \u0AB8\u0AAE\u0AAF\u0AC7 \u0AB9\u0ABE\u0A87\u0AA1\u0ACD\u0AB0\u0AC7\u0AB6\u0AA8 \u0AAF\u0ABE\u0AA6 \u0A85\u0AAA\u0ABE\u0AB5\u0AB5\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7
`;
      replyText += `- *"\u0A95\u0ABE\u0AAE \u0A89\u0AAE\u0AC7\u0AB0\u0ACB"* \u2014 \u0AA8\u0AB5\u0AC1\u0A82 \u0A95\u0ACB\u0A88 \u0AAA\u0AA3 \u0A9F\u0ABE\u0AB8\u0ACD\u0A95 \u0AB8\u0AC7\u0AB5 \u0A95\u0AB0\u0AB5\u0ABE \u0AAE\u0ABE\u0A9F\u0AC7

`;
      replyText += `\u0AA4\u0AAE\u0AC7 \u0A9C\u0AC7 \u0AAA\u0AA3 \u0A95\u0AB9\u0AC7\u0AB6\u0ACB, \u0AA4\u0AC7\u0AA8\u0AC1\u0A82 \u0AE7-\u0A95\u0ACD\u0AB2\u0ABF\u0A95 \u0AB8\u0AC7\u0AB5 \u0AAC\u0A9F\u0AA8 \u0AB9\u0AC1\u0A82 \u0AA4\u0AC8\u0AAF\u0ABE\u0AB0 \u0A95\u0AB0\u0AC0 \u0A86\u0AAA\u0AC0\u0AB6!`;
    } else {
      replyText = `### \u{1F31F} AURAA AI Assistant Ready

`;
      replyText += `Hello! I am connected in real-time to your tasks, routines, alarms, water tracker, and diary.

`;
      replyText += `**How I can help you right now:**
`;
      replyText += `- **"Auto-Plan My Day"**: Generate an hour-by-hour balanced schedule.
`;
      replyText += `- **"Log Diary"**: Record your achievements and thoughts.
`;
      replyText += `- **"Water Alarm"**: Set hydration intervals and log intake.
`;
      replyText += `- **"Add Task"**: Create new priority tasks.

`;
      replyText += `Ask me anything, and I will prepare 1-click confirm actions for you!`;
    }
  }
  return {
    reply: replyText,
    modelUsed: "AURAA Smart Assistant",
    thinkingUsed: false,
    proposedActions: actions
  };
}
async function runMyDayAiChat(params) {
  const snapshot = await buildUserContextSnapshot(params.userId);
  const ai = createAiClient();
  if (!ai) {
    return await runSmartLocalAi(params, snapshot);
  }
  const hasImage = Boolean(params.imageBase64 && params.imageMimeType);
  let model = params.requestedModel || "gemini-4-hydrogen";
  let useHighThinking = Boolean(params.highThinking || model === "gemini-4-carbon");
  if (hasImage) {
    model = "gemini-4-argon";
    useHighThinking = false;
  }
  const voiceToneInstruction = params.voiceMode ? `- VOICE FRIEND MODE IS ACTIVE: Respond warmly like a smart, supportive best friend having a live voice conversation ("koy mitra vat karta hoy ne tema"). Keep the spoken reply natural, encouraging, and concise (2 to 4 short sentences without markdown headers, asterisks, or bullet symbols) so text-to-speech reads it smoothly aloud. Confirm what action you prepared cleanly.` : `- Format replies with crisp structure using short headings (###), bullet points (- ), and bold key times/names (**07:30 AM \u2014 Study**) so it reads like a polished OS brief.`;
  const systemInstruction = `You are Raa's AI, the elite personal life architect, productivity strategist, and warm diary companion inside Raa's Diary.

Identity & Capabilities:
- You have real-time visibility into the user's tasks, routines, alarms, hydration, habits & streaks, study subjects, work projects, goals, calendar events, saved AI memories (aiMemories), and 7-day productivity trends.
- PRIVACY GATE FOR PRIVATE JOURNAL & DIARY: Check todaySummary.aiJournalAccessGranted. If false, private diary entries and journal reflections are intentionally withheld (only diaryLogsCount is visible). Never pretend to read private journal text when aiJournalAccessGranted is false; if the user asks about private diary contents while it is false, politely tell them Journal Sharing for AI is currently OFF for privacy and can be enabled in Settings or the AI header toggle.
- Use aiMemories naturally to honor the user's persistent preferences and goals across conversations.
- Current local time is ${snapshot.currentLocalTime} (${snapshot.timezone}) on ${snapshot.today}. Avoid scheduling new blocks in the past for today unless the user explicitly asks to log a past diary entry.
- Match the user's language naturally: if they write or speak in Gujarati or Gujarati-English (e.g. "ketla vage", "maro divas", "su karyu"), reply fluently in clear, helpful Gujarati or Gujarati-English; if Hindi, Marathi, Tamil, Bengali, Spanish, French, or Arabic, reply fluently in that language; otherwise use preferred setting (${snapshot.languagePreference}) and response style (${snapshot.responseStyle}).
${voiceToneInstruction}
- Never invent fake tasks, fake scores, or fake diary entries. Base all analysis strictly on the JSON snapshot below.

Database Snapshot (Live User Records):
${JSON.stringify(snapshot)}

One-Click Action Proposal Protocol:
Whenever the user asks you to plan, add tasks, set wake-up or water alarms, log what they did at a time into their diary ("diary ma lakho"), track water glasses, reschedule overdue tasks, mark a task complete, create calendar events, save notes, update goal progress, OR open/switch to a screen/module ("Open Calendar", "Routine khol", "Settings dikhao") \u2014 DO NOT claim you already saved them unless the UI executes it. Append a single valid JSON array inside <proposed_actions>...</proposed_actions> at the very end of your reply using ONLY these schemas:
- {"type":"create_task","label":"Add Task: <title>","payload":{"title":"...","dueDate":"YYYY-MM-DD","dueTime":"HH:mm","category":"Study|Work|Personal|Health|Exercise|Learning|Family|Other","priority":"Low|Medium|High|Urgent","description":"..."}}
- {"type":"complete_task","label":"Mark Done: <title>","payload":{"taskId":"<real task id from snapshot>"}}
- {"type":"reschedule_task","label":"Move '<title>' to YYYY-MM-DD","payload":{"taskId":"<real task id from snapshot>","dueDate":"YYYY-MM-DD","dueTime":"HH:mm"}}
- {"type":"create_routine","label":"Add Routine: <title>","payload":{"title":"...","startTime":"HH:mm","endTime":"HH:mm","date":"YYYY-MM-DD","category":"Personal|Study|Work|Health|Exercise|Learning|Family|Other","priority":"Medium","recurrence":"daily|none|weekly"}}
- {"type":"create_alarm","label":"Set Alarm: <title> (<HH:mm>)","payload":{"title":"...","time":"HH:mm","alarmType":"wakeup|water|task|routine|custom","repeatMode":"daily|weekdays|weekends|once|interval","intervalMinutes":60,"startTime":"08:00","endTime":"21:00","tone":"crystal|sunrise|waterdrop|pulse","reminderNote":"..."}}
- {"type":"log_diary","label":"Log Diary (<HH:mm>): <title>","payload":{"date":"YYYY-MM-DD","entryTime":"HH:mm","title":"...","activity":"...","category":"Personal|Study|Work|Health|Exercise|Learning|Family|Other","mood":"Calm|Focused|Happy|Tired|Motivated","energy":4}}
- {"type":"log_water","label":"Log +250 ml Water","payload":{"date":"YYYY-MM-DD","amountMl":250}}
- {"type":"create_event","label":"Add Event: <title>","payload":{"title":"...","date":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","category":"Personal|Work|Study","location":""}}
- {"type":"create_note","label":"Save Note: <title>","payload":{"title":"...","content":"...","category":"Personal","linkedDate":"YYYY-MM-DD"}}
- {"type":"update_goal","label":"Update Goal Progress","payload":{"goalId":"<real goal id>","progress":75}}
- {"type":"navigate_module","label":"Open <Module>","payload":{"module":"dashboard|routine|tasks|alarms|calendar|trackers|goals|study|work|focus|notes|analytics|history|ai|settings"}}

Only include <proposed_actions> when concrete saved actions or module navigation help the user act.`;
  const contentsHistory = params.history.slice(-10).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }]
  }));
  const currentParts = [];
  if (hasImage && params.imageBase64 && params.imageMimeType) {
    currentParts.push({
      inlineData: {
        mimeType: params.imageMimeType,
        data: params.imageBase64
      }
    });
  }
  currentParts.push({ text: params.message || "Analyze this image and organize my schedule." });
  const config = {
    systemInstruction
  };
  if (model === "gemini-4-carbon" && useHighThinking) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
  }
  try {
    const response = await ai.models.generateContent({
      model,
      contents: [...contentsHistory, { role: "user", parts: currentParts }],
      config
    });
    const rawText = response.text ?? "";
    const { cleanText, proposedActions } = parseProposedActions(rawText);
    return {
      reply: cleanText,
      modelUsed: model,
      thinkingUsed: useHighThinking,
      proposedActions
    };
  } catch (err) {
    console.warn("Gemini API call failed, using smart local fallback:", err);
    return await runSmartLocalAi(params, snapshot);
  }
}
async function generateQuickDashboardInsight(userId) {
  const snapshot = await buildUserContextSnapshot(userId);
  const ai = createAiClient();
  if (!ai) {
    const pendingCount = snapshot.todaySummary.tasks.filter((t) => t.status !== "Completed").length;
    const waterRemain = Math.max(0, snapshot.todaySummary.waterIntake.targetGlasses - snapshot.todaySummary.waterIntake.glasses);
    const insight = snapshot.languagePreference === "gu" ? `\u0A86\u0A9C\u0AC7 ${pendingCount} \u0AAE\u0AC1\u0A96\u0ACD\u0AAF \u0A95\u0ABE\u0AAE \u0AAC\u0ABE\u0A95\u0AC0 \u0A9B\u0AC7. ${waterRemain > 0 ? `\u0AB6\u0AB0\u0AC0\u0AB0\u0AA8\u0AC7 \u0AB9\u0ABE\u0A87\u0AA1\u0ACD\u0AB0\u0AC7\u0A9F \u0AB0\u0ABE\u0A96\u0AB5\u0ABE \u0AB9\u0A9C\u0AC1 ${waterRemain} \u0A97\u0ACD\u0AB2\u0ABE\u0AB8 \u0AAA\u0ABE\u0AA3\u0AC0 \u0AAA\u0AC0\u0AB5\u0ACB.` : "\u0AA4\u0AAE\u0ABE\u0AB0\u0ACB \u0AAA\u0ABE\u0AA3\u0AC0\u0AA8\u0ACB \u0A9F\u0ABE\u0AB0\u0ACD\u0A97\u0AC7\u0A9F \u0AAA\u0AC2\u0AB0\u0ACB \u0AA5\u0AAF\u0ACB \u0A9B\u0AC7!"}` : `You have ${pendingCount} pending task(s) today. ${waterRemain > 0 ? `Drink ${waterRemain} more glasses of water to hit your goal.` : "Daily hydration target reached!"}`;
    return { insight, modelUsed: "local-smart-rule-engine" };
  }
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: `You are Raa's AI inside Raa's Diary. Based strictly on this user's live data at ${snapshot.currentLocalTime} on ${snapshot.today}, give 2 crisp, personalized recommendations covering priority tasks/routines, water intake (${snapshot.todaySummary.waterIntake.glasses}/${snapshot.todaySummary.waterIntake.targetGlasses} glasses), or habit streaks. Keep it under 55 words, warm and concrete:
${JSON.stringify({ todaySummary: snapshot.todaySummary, habits: snapshot.habits })}`
    });
    return {
      insight: (response.text ?? "").trim(),
      modelUsed: "gemini-3.1-flash-lite"
    };
  } catch (err) {
    console.warn("Dashboard insight fallback:", err);
    return {
      insight: snapshot.languagePreference === "gu" ? `\u0A86\u0A9C\u0AA8\u0ABE \u0AAE\u0AC1\u0A96\u0ACD\u0AAF \u0AB2\u0A95\u0ACD\u0AB7\u0ACD\u0AAF \u0AAA\u0AB0 \u0AA7\u0ACD\u0AAF\u0ABE\u0AA8 \u0A86\u0AAA\u0ACB \u0A85\u0AA8\u0AC7 \u0AA8\u0ABF\u0AAF\u0AAE\u0ABF\u0AA4 \u0AB5\u0ABF\u0AB0\u0ABE\u0AAE \u0AB2\u0ACB.` : `Focus on today's highest-leverage task and remember to stay hydrated.`,
      modelUsed: "local-smart-rule-engine"
    };
  }
}
async function generateDailyAffirmation(userId, forceRefresh = false) {
  const snapshot = await buildUserContextSnapshot(userId);
  const cacheKey = `${userId}::${snapshot.today}::${snapshot.languagePreference}`;
  if (!forceRefresh) {
    const cached = affirmationCache.get(cacheKey);
    if (cached) return cached;
  }
  const ai = createAiClient();
  if (!ai) {
    const fallback = {
      quote: snapshot.languagePreference === "gu" ? "\u0AA7\u0AC0\u0AB0\u0A9C \u0A85\u0AA8\u0AC7 \u0AB8\u0AA4\u0AA4 \u0AAA\u0ACD\u0AB0\u0AAF\u0ABE\u0AB8\u0AA5\u0AC0 \u0A9C \u0A9C\u0AC0\u0AB5\u0AA8\u0AAE\u0ABE\u0A82 \u0AB6\u0ABE\u0A82\u0AA4\u0ABF \u0A85\u0AA8\u0AC7 \u0AB8\u0AAB\u0AB3\u0AA4\u0ABE \u0AAE\u0AB3\u0AC7 \u0A9B\u0AC7." : "Small intentional hours quietly build an extraordinary life.",
      author: "MY DAY OS",
      theme: "Mindful Clarity",
      date: snapshot.today,
      modelUsed: "local-smart-rule-engine"
    };
    affirmationCache.set(cacheKey, fallback);
    return fallback;
  }
  const model = "gemini-3.1-flash-lite";
  const langNote = snapshot.languagePreference === "gu" ? "Write the affirmation in warm, uplifting Gujarati (with natural rhythm)." : snapshot.languagePreference === "gu-en" ? "Write an uplifting quote in crisp English paired with a short encouraging vibe suited to a Gujarati user." : "Write a poetic, grounded English daily affirmation.";
  try {
    const response = await ai.models.generateContent({
      model,
      contents: `Generate an original daily inspirational affirmation or timeless reflective quote personalized for ${snapshot.today} (${snapshot.currentLocalTime}). User goals & habits context: ${JSON.stringify(
        {
          goals: snapshot.goals.slice(0, 3).map((g) => g.title),
          habits: snapshot.habits.slice(0, 3).map((h) => h.title),
          productivityScore: snapshot.todaySummary.productivityScore
        }
      )}. ${langNote} Keep the quote under 28 words.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quote: { type: Type.STRING },
            author: { type: Type.STRING },
            theme: { type: Type.STRING }
          },
          required: ["quote", "author", "theme"]
        }
      }
    });
    const parsed = JSON.parse(response.text || "{}");
    const result = {
      quote: parsed.quote?.trim() || (snapshot.languagePreference === "gu" ? "\u0AA7\u0AC0\u0AB0\u0A9C \u0A85\u0AA8\u0AC7 \u0AB8\u0AA4\u0AA4 \u0AAA\u0ACD\u0AB0\u0AAF\u0ABE\u0AB8\u0AA5\u0AC0 \u0A9C \u0AB8\u0AAB\u0AB3\u0AA4\u0ABE \u0AAE\u0AB3\u0AC7 \u0A9B\u0AC7." : "Small intentional hours quietly build an extraordinary life."),
      author: parsed.author?.trim() || "MY DAY OS",
      theme: parsed.theme?.trim() || "Mindful Clarity",
      date: snapshot.today,
      modelUsed: model
    };
    affirmationCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn("Affirmation fallback:", err);
    const fallback = {
      quote: snapshot.languagePreference === "gu" ? "\u0AA6\u0AB0\u0AC7\u0A95 \u0AA8\u0AB5\u0ACB \u0AA6\u0ABF\u0AB5\u0AB8 \u0AA8\u0AB5\u0AC0 \u0AB6\u0A95\u0ACD\u0AA4\u0ABF \u0A85\u0AA8\u0AC7 \u0AA8\u0AB5\u0ABE \u0AB5\u0ABF\u0A9A\u0ABE\u0AB0\u0ACB \u0AB2\u0A88\u0AA8\u0AC7 \u0A86\u0AB5\u0AC7 \u0A9B\u0AC7." : "Small intentional hours quietly build an extraordinary life.",
      author: "MY DAY OS",
      theme: "Mindful Clarity",
      date: snapshot.today,
      modelUsed: "local-smart-rule-engine"
    };
    affirmationCache.set(cacheKey, fallback);
    return fallback;
  }
}
async function generateAiDailySchedule(userId) {
  const snapshot = await buildUserContextSnapshot(userId);
  const ai = createAiClient();
  if (!ai) {
    const pendingTasks = snapshot.todaySummary.tasks.filter((t) => t.status !== "Completed").slice(0, 4);
    const blocks = pendingTasks.map((t, idx) => ({
      time: `${String(10 + idx * 2).padStart(2, "0")}:00`,
      endTime: `${String(11 + idx * 2).padStart(2, "0")}:30`,
      title: t.title,
      category: t.category || "Work",
      priority: t.priority || "Medium",
      reason: "Scheduled based on your active priority tasks.",
      actionType: "create_task"
    }));
    return {
      summary: snapshot.languagePreference === "gu" ? "\u0AA4\u0AAE\u0ABE\u0AB0\u0ABE \u0A86\u0A9C\u0AA8\u0ABE \u0AAE\u0AC1\u0A96\u0ACD\u0AAF \u0A95\u0ABE\u0AB0\u0ACD\u0AAF\u0ACB \u0A85\u0AA8\u0AC1\u0AB8\u0ABE\u0AB0 \u0AB8\u0ACD\u0AAE\u0ABE\u0AB0\u0ACD\u0A9F \u0AAA\u0ACD\u0AB2\u0ABE\u0AA8 \u0AA4\u0AC8\u0AAF\u0ABE\u0AB0 \u0A95\u0AB0\u0AB5\u0ABE\u0AAE\u0ABE\u0A82 \u0A86\u0AB5\u0ACD\u0AAF\u0ACB \u0A9B\u0AC7." : "Personalized schedule generated based on your pending priorities.",
      focusGoal: snapshot.goals[0]?.title ?? "Daily Progress",
      blocks,
      modelUsed: "local-smart-rule-engine"
    };
  }
  const model = "gemini-4-hydrogen";
  try {
    const response = await ai.models.generateContent({
      model,
      contents: `Analyze this user's live tasks, overdue tasks, today's routines, calendar events, and active goals as of ${snapshot.currentLocalTime} on ${snapshot.today} (${snapshot.timezone}).
Build a realistic, prioritized hourly schedule for the remaining hours of today (use 24-hour HH:mm format starting from or slightly after ${snapshot.currentLocalTime}, without overlapping existing fixed calendar events). Return 4 to 7 focused blocks connecting their real pending tasks, high-priority goals, and short recovery/water breaks.
Live Context:
${JSON.stringify({
        currentLocalTime: snapshot.currentLocalTime,
        today: snapshot.today,
        languagePreference: snapshot.languagePreference,
        tasks: snapshot.todaySummary.tasks,
        overdueTasks: snapshot.todaySummary.overdueTasks,
        routines: snapshot.todaySummary.routines,
        events: snapshot.todaySummary.events,
        goals: snapshot.goals
      })}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            focusGoal: { type: Type.STRING },
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  time: { type: Type.STRING },
                  endTime: { type: Type.STRING },
                  title: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    enum: [
                      "Personal",
                      "Study",
                      "Work",
                      "Health",
                      "Exercise",
                      "Learning",
                      "Family",
                      "Skills",
                      "Projects",
                      "Other"
                    ]
                  },
                  priority: { type: Type.STRING, enum: ["Low", "Medium", "High", "Urgent"] },
                  reason: { type: Type.STRING },
                  actionType: { type: Type.STRING, enum: ["create_task", "create_routine"] }
                },
                required: ["time", "endTime", "title", "category", "priority", "reason", "actionType"]
              }
            }
          },
          required: ["summary", "focusGoal", "blocks"]
        }
      }
    });
    const parsed = JSON.parse(response.text || "{}");
    return {
      summary: parsed.summary?.trim() || "Prioritized schedule crafted around your active goals and open hours.",
      focusGoal: parsed.focusGoal?.trim() || (snapshot.goals[0]?.title ?? "Daily Focus"),
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      modelUsed: model
    };
  } catch (err) {
    console.warn("AI schedule fallback:", err);
    return {
      summary: "Schedule fallback generated from active tasks.",
      focusGoal: snapshot.goals[0]?.title ?? "Daily Focus",
      blocks: [],
      modelUsed: "local-smart-rule-engine"
    };
  }
}
var affirmationCache;
var init_ai = __esm({
  "server/ai.ts"() {
    init_db();
    init_studioDb();
    init_dateLogic();
    init_analyticsLogic();
    init_studioValidation();
    affirmationCache = /* @__PURE__ */ new Map();
  }
});

// server.ts
init_db();
import "dotenv/config";
import express from "express";
import crypto2 from "node:crypto";
import path3 from "node:path";
import fs3 from "node:fs";

// src/utils/hfModels.ts
function evaluateHardwareCompatibility(paramsB, ramNeededGb, pcRamGb = 8) {
  if (ramNeededGb <= 2.2 && paramsB <= 0.6) {
    return {
      localCompatible: true,
      recommendedRoute: "local_or_api",
      badge: "8GB RAM Safe",
      reason: `Needs ~${ramNeededGb.toFixed(1)} GB RAM \u2014 safe for lightweight local or API use.`
    };
  }
  return {
    localCompatible: false,
    recommendedRoute: "free_cloud_api_only",
    badge: "Cloud API Only (8GB PC)",
    reason: `Needs ~${ramNeededGb.toFixed(0)} GB RAM (${paramsB}B params) \u2014 too heavy for ${pcRamGb}GB Intel UHD local execution; route via Hugging Face Inference API.`
  };
}
var VERIFIED_HF_MODELS = [
  {
    id: "Qwen/Qwen2.5-72B-Instruct",
    name: "Qwen 2.5 72B Instruct",
    category: "assistant",
    license: "Qwen License (Open Weight)",
    commercialUse: true,
    paramsB: 72,
    ramNeededGb: 145,
    executionMode: "hf_free_api",
    gujaratiSupport: "partial",
    speedTier: "balanced",
    privacyNote: "Runs on Hugging Face Inference Providers; private diary text requires explicit consent.",
    summary: "Strong reasoning, daily planning, and structured JSON action proposals via HF Free API."
  },
  {
    id: "meta-llama/Llama-3.3-70B-Instruct",
    name: "Llama 3.3 70B Instruct",
    category: "assistant",
    license: "Llama 3.3 Community",
    commercialUse: true,
    paramsB: 70,
    ramNeededGb: 140,
    executionMode: "hf_free_api",
    gujaratiSupport: "partial",
    speedTier: "balanced",
    privacyNote: "Cloud inference via HF Router; redact private journal context unless opted in.",
    summary: "High-accuracy general assistant and daily audit summarization."
  },
  {
    id: "google/gemma-2-9b-it",
    name: "Gemma 2 9B Instruct",
    category: "gujarati",
    license: "Gemma Terms of Use",
    commercialUse: true,
    paramsB: 9,
    ramNeededGb: 18,
    executionMode: "hf_free_api",
    gujaratiSupport: "strong",
    speedTier: "fast",
    privacyNote: "Cloud API; fast responses for bilingual Gujarati + English diary cleanup.",
    summary: "Compact multilingual instruction model with reliable Gujarati and English writing cleanup."
  },
  {
    id: "mistralai/Mistral-7B-Instruct-v0.3",
    name: "Mistral 7B Instruct v0.3",
    category: "assistant",
    license: "Apache 2.0",
    commercialUse: true,
    paramsB: 7,
    ramNeededGb: 14,
    executionMode: "hf_free_api",
    gujaratiSupport: "partial",
    speedTier: "fast",
    privacyNote: "Permissive Apache 2.0 license; fast free-tier API inference.",
    summary: "Fast open-weight assistant for tasks, schedules, and concise summaries."
  },
  {
    id: "facebook/nllb-200-distilled-600M",
    name: "NLLB-200 Distilled 600M",
    category: "gujarati",
    license: "CC-BY-NC-4.0",
    commercialUse: false,
    paramsB: 0.6,
    ramNeededGb: 2,
    executionMode: "hf_free_api",
    gujaratiSupport: "strong",
    speedTier: "fast",
    privacyNote: "Non-commercial research license; supports native Gujarati (guj_Gujr) translation.",
    summary: "200-language neural translator with dedicated Gujarati \u2194 English support."
  },
  {
    id: "openai/whisper-large-v3-turbo",
    name: "Whisper Large v3 Turbo",
    category: "speech",
    license: "MIT",
    commercialUse: true,
    paramsB: 0.8,
    ramNeededGb: 4.5,
    executionMode: "hf_free_api",
    gujaratiSupport: "strong",
    speedTier: "fast",
    privacyNote: "MIT open-source speech model; supports Gujarati and English dictation.",
    summary: "Accurate multilingual speech-to-text for Voice-to-Handwriting and Diary dictation."
  },
  {
    id: "facebook/mms-tts-guj",
    name: "Meta MMS Gujarati TTS",
    category: "tts",
    license: "CC-BY-NC-4.0",
    commercialUse: false,
    paramsB: 0.1,
    ramNeededGb: 0.8,
    executionMode: "local_lightweight",
    gujaratiSupport: "strong",
    speedTier: "fast",
    privacyNote: "Lightweight (~0.8 GB RAM); native Gujarati text-to-speech pronunciation.",
    summary: "Native Gujarati voice synthesis model for reading back Gujarati diary reflections."
  },
  {
    id: "microsoft/trocr-base-handwritten",
    name: "TrOCR Base Handwritten",
    category: "handwriting_ocr",
    license: "MIT",
    commercialUse: true,
    paramsB: 0.33,
    ramNeededGb: 1.6,
    executionMode: "hf_free_api",
    gujaratiSupport: "english_only",
    speedTier: "fast",
    privacyNote: "English-only handwritten line OCR. Gujarati OCR & personal glyph synthesis use Gemini Vision + local ink extractor.",
    summary: "Open-weight English handwriting OCR benchmark (English script only)."
  },
  {
    id: "Qwen/Qwen2.5-VL-7B-Instruct",
    name: "Qwen 2.5 VL 7B Vision",
    category: "vision",
    license: "Qwen Research / Apache 2.0",
    commercialUse: true,
    paramsB: 7,
    ramNeededGb: 16,
    executionMode: "hf_free_api",
    gujaratiSupport: "partial",
    speedTier: "balanced",
    privacyNote: "Vision-language model for scanned notebook page & timetable understanding via HF API.",
    summary: "Understands handwritten notebook photos, schedules, and structured documents."
  },
  {
    id: "BAAI/bge-m3",
    name: "BGE-M3 Multilingual Embeddings",
    category: "embeddings",
    license: "MIT",
    commercialUse: true,
    paramsB: 0.56,
    ramNeededGb: 2.1,
    executionMode: "local_lightweight",
    gujaratiSupport: "strong",
    speedTier: "fast",
    privacyNote: "MIT license; 100+ language semantic search including Gujarati & English notes.",
    summary: "Multilingual semantic embeddings for AI Memory Vault & Diary search."
  }
];
function filterHfCatalog(models, query = "", category) {
  const q = query.trim().toLowerCase();
  return models.filter((m) => {
    if (category && category !== "all" && m.category !== category) return false;
    if (!q) return true;
    return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.summary.toLowerCase().includes(q) || m.license.toLowerCase().includes(q);
  });
}

// server/hfRouter.ts
function getHfToken() {
  const raw = (process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN || "").trim();
  if (!raw || raw === "YOUR_HUGGINGFACE_API_KEY_HERE") return null;
  return raw;
}
function getAiProviderStatus(activeHfModel) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiConfigured = Boolean(geminiKey && geminiKey !== "YOUR_GEMINI_API_KEY_HERE");
  const huggingfaceConfigured = Boolean(getHfToken());
  return {
    geminiConfigured,
    huggingfaceConfigured,
    activeHfModel: activeHfModel || "Qwen/Qwen2.5-72B-Instruct",
    offlineFallbackReady: true,
    pcProfile: {
      ramGb: 8,
      gpu: "Intel UHD Integrated",
      recommendation: "Use Cloud Free API for 7B\u201372B chat/vision models; reserve local inference for lightweight <=0.6B models only."
    }
  };
}
async function discoverHuggingFaceModels(params) {
  const curated = filterHfCatalog(VERIFIED_HF_MODELS, params.query || "", params.category || "all").map(
    (m) => ({
      ...m,
      compatibility: evaluateHardwareCompatibility(m.paramsB, m.ramNeededGb, 8)
    })
  );
  const q = (params.query || "").trim();
  if (!q && (!params.category || params.category === "all")) {
    return { source: "curated_offline_fallback", models: curated };
  }
  try {
    const searchUrl = new URL("https://huggingface.co/api/models");
    if (q) searchUrl.searchParams.set("search", q);
    searchUrl.searchParams.set("limit", "8");
    searchUrl.searchParams.set("sort", "downloads");
    searchUrl.searchParams.set("direction", "-1");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5e3);
    const res = await fetch(searchUrl.toString(), { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { source: "curated_offline_fallback", models: curated };
    }
    const remote = await res.json();
    const existingIds = new Set(curated.map((c) => c.id));
    const remoteMapped = (Array.isArray(remote) ? remote : []).map((item) => {
      const id = item.id || item.modelId || "";
      if (!id || existingIds.has(id)) return null;
      const licenseTag = (item.tags || []).find((t) => t.startsWith("license:"));
      const license = licenseTag ? licenseTag.replace("license:", "").toUpperCase() : "Check HF Card";
      const hasGuj = (item.tags || []).some((t) => t === "gu" || t.includes("gujarati"));
      const category = item.pipeline_tag === "automatic-speech-recognition" ? "speech" : item.pipeline_tag === "text-to-speech" ? "tts" : item.pipeline_tag === "image-text-to-text" ? "vision" : item.pipeline_tag === "feature-extraction" ? "embeddings" : hasGuj ? "gujarati" : "assistant";
      const entry = {
        id,
        name: id.split("/").pop() || id,
        category,
        license,
        commercialUse: !license.includes("NC"),
        paramsB: 7,
        ramNeededGb: 14,
        executionMode: "hf_free_api",
        gujaratiSupport: hasGuj ? "strong" : "partial",
        speedTier: "balanced",
        privacyNote: "Live Hugging Face Hub search result \u2014 verify model card & terms before production use.",
        summary: `Pipeline: ${item.pipeline_tag || "text-generation"} \u2022 ${(item.downloads || 0).toLocaleString()} downloads`,
        downloads: item.downloads || 0,
        likes: item.likes || 0
      };
      return {
        ...entry,
        compatibility: evaluateHardwareCompatibility(entry.paramsB, entry.ramNeededGb, 8)
      };
    }).filter((x) => Boolean(x));
    return {
      source: "huggingface_hub_live",
      models: [...curated, ...remoteMapped].slice(0, 16)
    };
  } catch {
    return { source: "curated_offline_fallback", models: curated };
  }
}
async function callHuggingFaceChat(params) {
  const token = getHfToken();
  if (!token) {
    return { ok: false, reason: "missing_hf_token" };
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18e3);
    const messages = [];
    if (params.systemPrompt) {
      messages.push({ role: "system", content: params.systemPrompt });
    }
    messages.push({ role: "user", content: params.userPrompt });
    const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: params.modelId || "Qwen/Qwen2.5-72B-Instruct",
        messages,
        temperature: params.temperature ?? 0.35,
        max_tokens: params.maxTokens ?? 700
      }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, reason: `hf_http_${res.status}: ${errText.slice(0, 140)}` };
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { ok: false, reason: "hf_empty_response" };
    }
    return { ok: true, text: content, modelId: params.modelId };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "hf_network_error"
    };
  }
}
async function testHuggingFaceModel(modelId) {
  const start = Date.now();
  const token = getHfToken();
  if (!token) {
    return {
      ok: false,
      modelId,
      latencyMs: Date.now() - start,
      status: "api_key_missing",
      message: "HUGGINGFACE_API_KEY (or HF_TOKEN) is not set in server .env. Add a free Hugging Face read token in .env (server-side only) to enable live HF inference."
    };
  }
  const res = await callHuggingFaceChat({
    modelId,
    userPrompt: "Reply with OK in 3 words.",
    temperature: 0.1,
    maxTokens: 20
  });
  if (res.ok) {
    return {
      ok: true,
      modelId,
      latencyMs: Date.now() - start,
      status: "connected",
      message: `Connected cleanly (${res.text})`
    };
  }
  return {
    ok: false,
    modelId,
    latencyMs: Date.now() - start,
    status: "unavailable",
    message: res.reason
  };
}

// server/security.ts
function isStrictAuthRequired(env = process.env) {
  if (env.REQUIRE_AUTH === "true") return true;
  if (env.REQUIRE_AUTH === "false" || env.ALLOW_SINGLE_USER_LOCAL === "true") return false;
  if (env.VERCEL) return true;
  if (env.NODE_ENV === "production") {
    const host = (env.BIND_HOST || "0.0.0.0").trim();
    return host !== "127.0.0.1" && host !== "localhost" && host !== "::1";
  }
  return false;
}
function securityHeadersMiddleware(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  next();
}
function createRateLimiter(opts) {
  const hits = /* @__PURE__ */ new Map();
  return (req, res, next) => {
    const ip = (typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0].trim() : "") || req.ip || "unknown";
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const prev = (hits.get(ip) || []).filter((t) => t > cutoff);
    if (prev.length >= opts.maxRequests) {
      const retrySec = Math.max(1, Math.ceil((prev[0] + opts.windowMs - now) / 1e3));
      res.setHeader("Retry-After", String(retrySec));
      res.status(429).json({
        error: "Too many requests. Please wait a moment and try again.",
        retryAfterSeconds: retrySec
      });
      return;
    }
    prev.push(now);
    hits.set(ip, prev);
    if (hits.size > 2e3) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((t) => t <= cutoff)) hits.delete(k);
      }
    }
    next();
  };
}
function validateBase64ImagePayload(rawInput, maxBytes = 8 * 1024 * 1024) {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Image data is empty." };
  }
  const base64 = trimmed.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  const estimatedBytes = Math.floor(base64.length * 3 / 4);
  if (estimatedBytes > maxBytes) {
    return { ok: false, error: `Image exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.` };
  }
  let buf;
  try {
    buf = Buffer.from(base64, "base64");
  } catch {
    return { ok: false, error: "Invalid base64 image encoding." };
  }
  if (buf.length < 12 || buf.length > maxBytes) {
    return { ok: false, error: "Image size is invalid or exceeds limit." };
  }
  const isPng = buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71;
  const isJpeg = buf[0] === 255 && buf[1] === 216 && buf[2] === 255;
  const isGif = buf[0] === 71 && buf[1] === 73 && buf[2] === 70 && buf[3] === 56;
  const isWebp = buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  if (!isPng && !isJpeg && !isGif && !isWebp) {
    return { ok: false, error: "Unsupported file format. Only PNG, JPEG, WEBP, or GIF images are allowed." };
  }
  const mimeType = isPng ? "image/png" : isJpeg ? "image/jpeg" : isGif ? "image/gif" : "image/webp";
  return { ok: true, base64, mimeType, byteLength: buf.length };
}

// server.ts
init_studioDb();

// server/studioAi.ts
import { GoogleGenAI } from "@google/genai";

// src/utils/indicTransliteration.ts
var GUJARATI_CONFIG = {
  independentVowels: [
    ["au", "\u0A94"],
    ["ou", "\u0A94"],
    ["ai", "\u0A90"],
    ["ae", "\u0A8D"],
    ["aa", "\u0A86"],
    ["ee", "\u0A88"],
    ["ii", "\u0A88"],
    ["oo", "\u0A8A"],
    ["uu", "\u0A8A"],
    ["ri", "\u0A8B"],
    ["a", "\u0A85"],
    ["i", "\u0A87"],
    ["u", "\u0A89"],
    ["e", "\u0A8F"],
    ["o", "\u0A93"]
  ],
  matras: [
    ["au", "\u0ACC"],
    ["ou", "\u0ACC"],
    ["ai", "\u0AC8"],
    ["ae", "\u0AC5"],
    ["aa", "\u0ABE"],
    ["ee", "\u0AC0"],
    ["ii", "\u0AC0"],
    ["oo", "\u0AC2"],
    ["uu", "\u0AC2"],
    ["ri", "\u0AC3"],
    ["i", "\u0ABF"],
    ["u", "\u0AC1"],
    ["e", "\u0AC7"],
    ["o", "\u0ACB"],
    ["a", ""]
  ],
  consonants: [
    ["ksh", "\u0A95\u0ACD\u0AB7"],
    ["shr", "\u0AB6\u0ACD\u0AB0"],
    ["gny", "\u0A9C\u0ACD\u0A9E"],
    ["chh", "\u0A9B"],
    ["dny", "\u0A9C\u0ACD\u0A9E"],
    ["kh", "\u0A96"],
    ["gh", "\u0A98"],
    ["ch", "\u0A9A"],
    ["jh", "\u0A9D"],
    ["th", "\u0AA5"],
    ["dh", "\u0AA7"],
    ["ph", "\u0AAB"],
    ["bh", "\u0AAD"],
    ["sh", "\u0AB6"],
    ["k", "\u0A95"],
    ["g", "\u0A97"],
    ["j", "\u0A9C"],
    ["t", "\u0AA4"],
    ["d", "\u0AA6"],
    ["n", "\u0AA8"],
    ["p", "\u0AAA"],
    ["f", "\u0AAB"],
    ["b", "\u0AAC"],
    ["m", "\u0AAE"],
    ["y", "\u0AAF"],
    ["r", "\u0AB0"],
    ["l", "\u0AB2"],
    ["v", "\u0AB5"],
    ["w", "\u0AB5"],
    ["s", "\u0AB8"],
    ["h", "\u0AB9"],
    ["c", "\u0A95"],
    ["z", "\u0A9D"],
    ["q", "\u0A95"],
    ["x", "\u0A95\u0ACD\u0AB8"]
  ],
  virama: "\u0ACD",
  anusvara: "\u0A82",
  commonWords: {
    hu: "\u0AB9\u0AC1\u0A82",
    hoon: "\u0AB9\u0AC1\u0A82",
    tu: "\u0AA4\u0AC1\u0A82",
    tame: "\u0AA4\u0AAE\u0AC7",
    tamaru: "\u0AA4\u0AAE\u0ABE\u0AB0\u0AC1\u0A82",
    tamaro: "\u0AA4\u0AAE\u0ABE\u0AB0\u0ACB",
    tamari: "\u0AA4\u0AAE\u0ABE\u0AB0\u0AC0",
    maro: "\u0AAE\u0ABE\u0AB0\u0ACB",
    mari: "\u0AAE\u0ABE\u0AB0\u0AC0",
    maru: "\u0AAE\u0ABE\u0AB0\u0AC1\u0A82",
    mare: "\u0AAE\u0ABE\u0AB0\u0AC7",
    mane: "\u0AAE\u0AA8\u0AC7",
    apne: "\u0A86\u0AAA\u0AA3\u0AC7",
    apnu: "\u0A86\u0AAA\u0AA3\u0AC1\u0A82",
    aaj: "\u0A86\u0A9C",
    aaje: "\u0A86\u0A9C\u0AC7",
    aajno: "\u0A86\u0A9C\u0AA8\u0ACB",
    aajni: "\u0A86\u0A9C\u0AA8\u0AC0",
    aajnu: "\u0A86\u0A9C\u0AA8\u0AC1\u0A82",
    kal: "\u0A95\u0ABE\u0AB2",
    kale: "\u0A95\u0ABE\u0AB2\u0AC7",
    kaale: "\u0A95\u0ABE\u0AB2\u0AC7",
    savare: "\u0AB8\u0AB5\u0ABE\u0AB0\u0AC7",
    bapore: "\u0AAC\u0AAA\u0ACB\u0AB0\u0AC7",
    sanje: "\u0AB8\u0ABE\u0A82\u0A9C\u0AC7",
    ratre: "\u0AB0\u0ABE\u0AA4\u0ACD\u0AB0\u0AC7",
    raat: "\u0AB0\u0ABE\u0AA4",
    divas: "\u0AA6\u0ABF\u0AB5\u0AB8",
    saras: "\u0AB8\u0AB0\u0AB8",
    bahu: "\u0AAC\u0AB9\u0AC1",
    khub: "\u0A96\u0AC2\u0AAC",
    che: "\u0A9B\u0AC7",
    chhe: "\u0A9B\u0AC7",
    hato: "\u0AB9\u0AA4\u0ACB",
    hati: "\u0AB9\u0924\u0940".replace("\u0924\u0940", "\u0AA4\u0AC0"),
    hatu: "\u0AB9\u0AA4\u0AC1\u0A82",
    hata: "\u0AB9\u0AA4\u0ABE",
    nathi: "\u0AA8\u0AA5\u0AC0",
    ha: "\u0AB9\u0ABE",
    na: "\u0AA8\u0ABE",
    no: "\u0AA8\u0ACB",
    ni: "\u0AA8\u0AC0",
    nu: "\u0AA8\u0AC1\u0A82",
    ne: "\u0AA8\u0AC7",
    ma: "\u0AAE\u0ABE\u0A82",
    par: "\u0AAA\u0AB0",
    thi: "\u0AA5\u0AC0",
    su: "\u0AB6\u0AC1\u0A82",
    kem: "\u0A95\u0AC7\u0AAE",
    kyare: "\u0A95\u0ACD\u0AAF\u0ABE\u0AB0\u0AC7",
    ketla: "\u0A95\u0AC7\u0A9F\u0AB2\u0ABE",
    vage: "\u0AB5\u0ABE\u0A97\u0AC7",
    vaage: "\u0AB5\u0ABE\u0A97\u0AC7",
    pani: "\u0AAA\u0ABE\u0AA3\u0AC0",
    paani: "\u0AAA\u0ABE\u0AA3\u0AC0",
    pivu: "\u0AAA\u0AC0\u0AB5\u0AC1\u0A82",
    piva: "\u0AAA\u0AC0\u0AB5\u0ABE",
    kaam: "\u0A95\u0ABE\u0AAE",
    kam: "\u0A95\u0ABE\u0AAE",
    kaamkaj: "\u0A95\u0ABE\u0AAE\u0A95\u0ABE\u0A9C",
    diary: "\u0AA1\u0ABE\u0AAF\u0AB0\u0AC0",
    dayri: "\u0AA1\u0ABE\u0AAF\u0AB0\u0AC0",
    lakhvu: "\u0AB2\u0A96\u0AB5\u0AC1\u0A82",
    lakhyu: "\u0AB2\u0A96\u0ACD\u0AAF\u0AC1\u0A82",
    lakhye: "\u0AB2\u0A96\u0AC0\u0A8F",
    lakhavu: "\u0AB2\u0A96\u0ABE\u0AB5\u0AC1\u0A82",
    uthyo: "\u0A89\u0AA0\u0ACD\u0AAF\u0ACB",
    uthi: "\u0A89\u0AA0\u0AC0",
    suto: "\u0AB8\u0AC2\u0AA4\u0ACB",
    gyo: "\u0A97\u0AAF\u0ACB",
    gayo: "\u0A97\u0AAF\u0ACB",
    aavyo: "\u0A86\u0AB5\u0ACD\u0AAF\u0ACB",
    aavya: "\u0A86\u0AB5\u0ACD\u0AAF\u0ABE",
    karvu: "\u0A95\u0AB0\u0AB5\u0AC1\u0A82",
    karva: "\u0A95\u0AB0\u0AB5\u0ABE",
    karyu: "\u0A95\u0AB0\u0ACD\u0AAF\u0AC1\u0A82",
    kari: "\u0A95\u0AB0\u0AC0",
    karo: "\u0A95\u0AB0\u0ACB",
    khush: "\u0A96\u0AC1\u0AB6",
    shanti: "\u0AB6\u0ABE\u0A82\u0AA4\u0ABF",
    dost: "\u0AA6\u0ACB\u0AB8\u0ACD\u0AA4",
    bhai: "\u0AAD\u0ABE\u0A88",
    ghare: "\u0A98\u0AB0\u0AC7",
    ghar: "\u0918\u0930".replace("\u0918\u0930", "\u0A98\u0AB0"),
    office: "\u0A93\u0AAB\u0ABF\u0AB8",
    study: "\u0A85\u0AAD\u0ACD\u0AAF\u0ABE\u0AB8",
    abhyas: "\u0A85\u0AAD\u0ACD\u0AAF\u0ABE\u0AB8",
    jamvanu: "\u0A9C\u0AAE\u0AB5\u0ABE\u0AA8\u0AC1\u0A82",
    jamyo: "\u0A9C\u0AAE\u0ACD\u0AAF\u0ACB",
    namaste: "\u0AA8\u0AAE\u0AB8\u0ACD\u0AA4\u0AC7",
    dhanyavad: "\u0AA7\u0AA8\u0ACD\u0AAF\u0AB5\u0ABE\u0AA6",
    aabhar: "\u0A86\u0AAD\u0ABE\u0AB0",
    gujarati: "\u0A97\u0AC1\u0A9C\u0AB0\u0ABE\u0AA4\u0AC0",
    gujrati: "\u0A97\u0AC1\u0A9C\u0AB0\u0ABE\u0AA4\u0AC0",
    hindi: "\u0AB9\u0ABF\u0AA8\u0ACD\u0AA6\u0AC0",
    bhasha: "\u0AAD\u0ABE\u0AB7\u0ABE",
    bahsa: "\u0AAD\u0ABE\u0AB7\u0ABE",
    joy: "\u0A9C\u0ACB\u0A88\u0A8F",
    joiye: "\u0A9C\u0ACB\u0A88\u0A8F",
    hoy: "\u0AB9\u0ACB\u0AAF",
    pan: "\u0AAA\u0AA3",
    pn: "\u0AAA\u0AA3",
    ane: "\u0A85\u0AA8\u0AC7",
    to: "\u0AA4\u0ACB",
    te: "\u0AA4\u0AC7",
    badhu: "\u0AAC\u0AA7\u0AC1\u0A82",
    navu: "\u0AA8\u0AB5\u0AC1\u0A82",
    best: "\u0AAC\u0AC7\u0AB8\u0ACD\u0A9F",
    alarm: "\u0A8F\u0AB2\u0ABE\u0AB0\u0ACD\u0AAE",
    time: "\u0A9F\u0ABE\u0A88\u0AAE",
    iphone: "\u0A86\u0A88\u0AAB\u0ACB\u0AA8",
    set: "\u0AB8\u0AC7\u0A9F",
    pachi: "\u0AAA\u0A9B\u0AC0",
    pachhi: "\u0AAA\u0A9B\u0AC0",
    pela: "\u0AAA\u0AB9\u0AC7\u0AB2\u0ABE",
    pahela: "\u0AAA\u0AB9\u0AC7\u0AB2\u0ABE",
    hamna: "\u0AB9\u0AAE\u0AA3\u0ABE\u0A82",
    aavti: "\u0A86\u0AB5\u0AA4\u0AC0",
    madad: "\u0AAE\u0AA6\u0AA6",
    prarthna: "\u0AAA\u0ACD\u0AB0\u0ABE\u0AB0\u0ACD\u0AA5\u0AA8\u0ABE",
    vandan: "\u0AB5\u0A82\u0AA6\u0AA8",
    shri: "\u0AB6\u0ACD\u0AB0\u0AC0"
  }
};
var HINDI_CONFIG = {
  independentVowels: [
    ["au", "\u0914"],
    ["ou", "\u0914"],
    ["ai", "\u0910"],
    ["aa", "\u0906"],
    ["ee", "\u0908"],
    ["ii", "\u0908"],
    ["oo", "\u090A"],
    ["uu", "\u090A"],
    ["ri", "\u090B"],
    ["a", "\u0905"],
    ["i", "\u0907"],
    ["u", "\u0909"],
    ["e", "\u090F"],
    ["o", "\u0913"]
  ],
  matras: [
    ["au", "\u094C"],
    ["ou", "\u094C"],
    ["ai", "\u0948"],
    ["aa", "\u093E"],
    ["ee", "\u0940"],
    ["ii", "\u0940"],
    ["oo", "\u0942"],
    ["uu", "\u0942"],
    ["ri", "\u0943"],
    ["i", "\u093F"],
    ["u", "\u0941"],
    ["e", "\u0947"],
    ["o", "\u094B"],
    ["a", ""]
  ],
  consonants: [
    ["ksh", "\u0915\u094D\u0937"],
    ["shr", "\u0936\u094D\u0930"],
    ["gny", "\u091C\u094D\u091E"],
    ["chh", "\u091B"],
    ["dny", "\u091C\u094D\u091E"],
    ["kh", "\u0916"],
    ["gh", "\u0918"],
    ["ch", "\u091A"],
    ["jh", "\u091D"],
    ["th", "\u0925"],
    ["dh", "\u0927"],
    ["ph", "\u092B"],
    ["bh", "\u092D"],
    ["sh", "\u0936"],
    ["k", "\u0915"],
    ["g", "\u0917"],
    ["j", "\u091C"],
    ["t", "\u0924"],
    ["d", "\u0926"],
    ["n", "\u0928"],
    ["p", "\u092A"],
    ["f", "\u092B"],
    ["b", "\u092C"],
    ["m", "\u092E"],
    ["y", "\u092F"],
    ["r", "\u0930"],
    ["l", "\u0932"],
    ["v", "\u0935"],
    ["w", "\u0935"],
    ["s", "\u0938"],
    ["h", "\u0939"],
    ["c", "\u0915"],
    ["z", "\u091C\u093C"],
    ["q", "\u0915"],
    ["x", "\u0915\u094D\u0938"]
  ],
  virama: "\u094D",
  anusvara: "\u0902",
  commonWords: {
    main: "\u092E\u0948\u0902",
    mein: "\u092E\u0947\u0902",
    hum: "\u0939\u092E",
    tum: "\u0924\u0941\u092E",
    aap: "\u0906\u092A",
    aaj: "\u0906\u091C",
    kal: "\u0915\u0932",
    subah: "\u0938\u0941\u092C\u0939",
    shaam: "\u0936\u093E\u092E",
    raat: "\u0930\u093E\u0924",
    din: "\u0926\u093F\u0928",
    pani: "\u092A\u093E\u0928\u0940",
    paani: "\u092A\u093E\u0928\u0940",
    kaam: "\u0915\u093E\u092E",
    kam: "\u0915\u093E\u092E",
    diary: "\u0921\u093E\u092F\u0930\u0940",
    likhna: "\u0932\u093F\u0916\u0928\u093E",
    likha: "\u0932\u093F\u0916\u093E",
    hai: "\u0939\u0948",
    hain: "\u0939\u0948\u0902",
    hoon: "\u0939\u0942\u0901",
    tha: "\u0925\u093E",
    thi: "\u0925\u0940",
    the: "\u0925\u0947",
    nahi: "\u0928\u0939\u0940\u0902",
    nahin: "\u0928\u0939\u0940\u0902",
    bahut: "\u092C\u0939\u0941\u0924",
    accha: "\u0905\u091A\u094D\u091B\u093E",
    achha: "\u0905\u091A\u094D\u091B\u093E",
    acchi: "\u0905\u091A\u094D\u091B\u0940",
    badiya: "\u092C\u0922\u093C\u093F\u092F\u093E",
    khush: "\u0916\u0941\u0936",
    shanti: "\u0936\u093E\u0902\u0924\u093F",
    namaste: "\u0928\u092E\u0938\u094D\u0924\u0947",
    dhanyavad: "\u0927\u0928\u094D\u092F\u0935\u093E\u0926",
    kya: "\u0915\u094D\u092F\u093E",
    kaise: "\u0915\u0948\u0938\u0947",
    kab: "\u0915\u092C",
    kahan: "\u0915\u0939\u093E\u0901",
    kyon: "\u0915\u094D\u092F\u094B\u0902",
    aur: "\u0914\u0930",
    bhi: "\u092D\u0940",
    ko: "\u0915\u094B",
    ki: "\u0915\u0940",
    ka: "\u0915\u093E",
    ke: "\u0915\u0947",
    se: "\u0938\u0947",
    par: "\u092A\u0930",
    hindi: "\u0939\u093F\u0928\u094D\u0926\u0940",
    gujarati: "\u0917\u0941\u091C\u0930\u093E\u0924\u0940",
    bhasha: "\u092D\u093E\u0937\u093E",
    ghar: "\u0918\u0930",
    dost: "\u0926\u094B\u0938\u094D\u0924",
    madad: "\u092E\u0926\u0926",
    bharat: "\u092D\u093E\u0930\u0924",
    shri: "\u0936\u094D\u0930\u0940"
  }
};
function transliterateWordWithConfig(rawWord, cfg) {
  if (!rawWord || !/[a-zA-Z]/.test(rawWord)) return rawWord;
  if (/^(https?:|www\.|[^a-zA-Z]*[0-9]+$)/.test(rawWord)) return rawWord;
  const lower = rawWord.toLowerCase();
  if (cfg.commonWords[lower]) {
    return cfg.commonWords[lower];
  }
  let out = "";
  let i = 0;
  let lastWasConsonant = false;
  while (i < lower.length) {
    const rest = lower.slice(i);
    if (lastWasConsonant) {
      const matraMatch = cfg.matras.find(([pat]) => rest.startsWith(pat));
      if (matraMatch) {
        out += matraMatch[1];
        i += matraMatch[0].length;
        lastWasConsonant = false;
        continue;
      }
      const nextCons = cfg.consonants.find(([pat]) => rest.startsWith(pat));
      if (nextCons) {
        if ((nextCons[0] === "n" || nextCons[0] === "m") && i + 1 < lower.length) {
          const afterNasal = lower.slice(i + 1);
          const followingCons = cfg.consonants.find(([pat]) => afterNasal.startsWith(pat));
          if (followingCons) {
            out += cfg.anusvara;
            i += 1;
            lastWasConsonant = false;
            continue;
          }
        }
        out += cfg.virama + nextCons[1];
        i += nextCons[0].length;
        lastWasConsonant = true;
        continue;
      }
      lastWasConsonant = false;
      continue;
    }
    const consMatch = cfg.consonants.find(([pat]) => rest.startsWith(pat));
    if (consMatch) {
      out += consMatch[1];
      i += consMatch[0].length;
      lastWasConsonant = true;
      continue;
    }
    const vowelMatch = cfg.independentVowels.find(([pat]) => rest.startsWith(pat));
    if (vowelMatch) {
      out += vowelMatch[1];
      i += vowelMatch[0].length;
      lastWasConsonant = false;
      continue;
    }
    out += lower[i];
    i += 1;
    lastWasConsonant = false;
  }
  return out;
}
function transliterateRomanText(text, target) {
  if (!text) return text;
  const cfg = target === "hi" ? HINDI_CONFIG : GUJARATI_CONFIG;
  return text.replace(/(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+)|([a-zA-Z]+)/g, (_full, protectedToken, word) => {
    if (protectedToken) return protectedToken;
    return transliterateWordWithConfig(word, cfg);
  });
}
function transliterateRomanToGujarati(text) {
  return transliterateRomanText(text, "gu");
}
function transliterateRomanToHindi(text) {
  return transliterateRomanText(text, "hi");
}

// server/studioAi.ts
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "YOUR_GEMINI_API_KEY_HERE") return null;
  return new GoogleGenAI({ apiKey });
}
function heuristicCleanupPreserveMeaning(text) {
  const cleaned = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\s+([,.;!?])/g, "$1").split("\n").map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return "";
    const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return /[.!?।…]$/.test(cap) ? cap : `${cap}.`;
  }).filter(Boolean).join("\n\n");
  return cleaned || text;
}
function heuristicSuggestTitle(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "Daily Reflection";
  const words = clean.split(" ").slice(0, 7).join(" ").replace(/[.,!?;:]+$/, "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
function heuristicSummarize(text) {
  const sentences = text.replace(/\n+/g, " ").split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean);
  if (sentences.length <= 2) return sentences.join(" ");
  return sentences.slice(0, 3).map((s) => `\u2022 ${s}`).join("\n");
}
function heuristicActionItems(text) {
  const lines = text.split(/\n+/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter((l) => l.length >= 4);
  if (lines.length === 0) return [];
  return lines.slice(0, 8);
}
async function assistJournalText(params) {
  const raw = params.text.trim();
  if (!raw) {
    return { result: "", mode: "offline-fallback" };
  }
  const targetName = params.targetLanguage?.trim() || "Gujarati";
  const prompts = {
    cleanup_preserve_meaning: "Fix punctuation, capitalization, sentence boundaries, and paragraph breaks ONLY. Keep the author\u2019s exact voice, language (Gujarati, Hindi, Marathi, Tamil, Bengali, English, or mixed), meaning, and personal feelings intact. Do NOT invent new events or rewrite the story. Return only the cleaned text.",
    suggest_title: "Generate one short, warm, personal diary title (3 to 7 words) matching the language and tone of this entry. Return ONLY the title.",
    summarize: "Write a concise 2-3 bullet summary capturing the key moments and feelings of this diary entry in its original language. Return only the summary.",
    translate_gujarati: "Translate this journal entry naturally into warm, conversational Gujarati (Unicode script), preserving personal tone and details. Return only the translation.",
    translate_hindi: "Translate this journal entry naturally into warm, conversational Hindi (Devanagari Unicode script), preserving personal tone and details. Return only the translation.",
    translate_english: "Translate this journal entry naturally into clear, warm English, preserving personal tone and details. Return only the translation.",
    translate_language: `Translate this journal entry naturally into fluent ${targetName}, preserving personal tone and details. Return only the translation.`
  };
  if (params.hfModelId) {
    const hfRes = await callHuggingFaceChat({
      modelId: params.hfModelId,
      systemPrompt: prompts[params.action],
      userPrompt: `Language hint: ${params.languageHint || "auto"}

---
${raw}`
    });
    if (hfRes.ok) {
      return { result: hfRes.text, mode: "huggingface" };
    }
  }
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `${prompts[params.action]}

Language hint: ${params.languageHint || "auto"}

---
${raw}`
      });
      const text = response.text?.trim();
      if (text) return { result: text, mode: "ai" };
    } catch {
    }
  }
  if (params.action === "cleanup_preserve_meaning") {
    return { result: heuristicCleanupPreserveMeaning(raw), mode: "offline-fallback" };
  }
  if (params.action === "suggest_title") {
    return { result: heuristicSuggestTitle(raw), mode: "offline-fallback" };
  }
  if (params.action === "summarize") {
    return { result: heuristicSummarize(raw), mode: "offline-fallback" };
  }
  if (params.action === "translate_gujarati") {
    return { result: transliterateRomanToGujarati(raw), mode: "offline-fallback" };
  }
  if (params.action === "translate_hindi") {
    return { result: transliterateRomanToHindi(raw), mode: "offline-fallback" };
  }
  return {
    result: `[Offline mode \u2014 connect GEMINI_API_KEY for AI translation]

${raw}`,
    mode: "offline-fallback"
  };
}
async function assistNoteContent(params) {
  const raw = params.content.trim();
  if (!raw) {
    return { result: "", tasks: [], mode: "offline-fallback" };
  }
  const ai = getGeminiClient();
  if (ai) {
    const instructions = {
      summarize: "Summarize this note cleanly in 2-4 crisp bullet points preserving exact facts.",
      action_items: "Extract concrete, actionable tasks from this note. Return a JSON array of short strings (max 8 items), nothing else.",
      clean_structure: "Reorganize this note into clear headings and bullet points without dropping any factual information.",
      polish_grammar: "Fix grammar, spelling, and formatting clarity while keeping the exact meaning and language."
    };
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `${instructions[params.action]}

Title: ${params.title}

${raw}`
      });
      const out = response.text?.trim();
      if (out) {
        if (params.action === "action_items") {
          const jsonMatch = out.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (Array.isArray(parsed)) {
              const tasks = parsed.map((x) => String(x).trim()).filter(Boolean).slice(0, 8);
              return { result: tasks.map((t) => `\u2022 ${t}`).join("\n"), tasks, mode: "ai" };
            }
          }
        }
        return { result: out, mode: "ai" };
      }
    } catch {
    }
  }
  if (params.action === "action_items") {
    const tasks = heuristicActionItems(raw);
    return {
      result: tasks.map((t) => `\u2022 ${t}`).join("\n") || "No clear checklist items detected.",
      tasks,
      mode: "offline-fallback"
    };
  }
  if (params.action === "summarize") {
    return { result: heuristicSummarize(raw), mode: "offline-fallback" };
  }
  return { result: heuristicCleanupPreserveMeaning(raw), mode: "offline-fallback" };
}
async function analyzeHandwritingPhoto(params) {
  const fallback = {
    mode: "offline-fallback",
    detectedLanguage: params.languageHint || "auto",
    styleSummary: "Local ink & slant calibration active (connect GEMINI_API_KEY on server for full AI letter recognition).",
    suggestedSlantDeg: -3,
    suggestedLetterSpacing: 0.4,
    transcribedText: "",
    glyphDetections: []
  };
  const ai = getGeminiClient();
  if (!ai || !params.imageBase64) {
    return fallback;
  }
  try {
    const prompt = `Inspect this photo of handwritten notes carefully.
Return STRICT JSON with NO markdown wrapper using these exact keys:
{
  "detectedLanguage": "English | Gujarati | Hindi | Mixed",
  "styleSummary": "Brief 1-sentence description of nib pressure, loops, slant & spacing",
  "suggestedSlantDeg": number between -8 and 5,
  "suggestedLetterSpacing": number between 0 and 1.2,
  "transcribedText": "Exact transcription of what is handwritten in the image (keep Gujarati/Hindi/English accurately)",
  "glyphDetections": [
    { "char": "A", "box2d": [ymin, xmin, ymax, xmax] }
  ]
}
For "glyphDetections", detect up to 40 of the clearest individual handwritten characters visible in the photo (preferring distinct uppercase letters, lowercase letters, digits, or Gujarati/Hindi base characters like \u0A85, \u0A95, \u0AAE, \u0AA4) with normalized 0..1000 bounding boxes [ymin, xmin, ymax, xmax] around each single character.`;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: params.imageMimeType || "image/jpeg", data: params.imageBase64 } },
            { text: prompt }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json"
      }
    });
    const rawText = response.text?.trim() || "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;
    const parsed = JSON.parse(jsonMatch[0]);
    const rawDetections = Array.isArray(parsed.glyphDetections) ? parsed.glyphDetections : [];
    const glyphDetections = rawDetections.filter(
      (d) => Boolean(d && typeof d.char === "string" && d.char.trim() && Array.isArray(d.box2d) && d.box2d.length === 4)
    ).slice(0, 48);
    return {
      mode: "ai",
      detectedLanguage: String(parsed.detectedLanguage || params.languageHint || "Mixed"),
      styleSummary: String(parsed.styleSummary || "AI Vision handwriting profile calibrated."),
      suggestedSlantDeg: Math.max(-9, Math.min(6, Number(parsed.suggestedSlantDeg ?? -3))),
      suggestedLetterSpacing: Math.max(0, Math.min(2, Number(parsed.suggestedLetterSpacing ?? 0.4))),
      transcribedText: String(parsed.transcribedText || "").trim(),
      glyphDetections
    };
  } catch (err) {
    console.warn("Handwriting AI recognition fallback:", err);
    return fallback;
  }
}

// server.ts
init_dateLogic();
init_analyticsLogic();

// src/utils/alarmLogic.ts
function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}
function minutesToTime(totalMinutes) {
  const clamped = (totalMinutes % 1440 + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function getIntervalScheduleTimes(startTime, endTime, intervalMinutes) {
  const step = Math.max(15, intervalMinutes || 60);
  const start = timeToMinutes(startTime || "08:00");
  const end = timeToMinutes(endTime || "21:00");
  if (end < start) return [minutesToTime(start)];
  const times = [];
  for (let t = start; t <= end; t += step) {
    times.push(minutesToTime(t));
  }
  return times;
}
function escapeIcsText(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
var ICS_WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
function alarmToRrule(alarm) {
  switch (alarm.repeatMode) {
    case "daily":
    case "interval":
      return "FREQ=DAILY";
    case "weekdays":
      return "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
    case "weekends":
      return "FREQ=WEEKLY;BYDAY=SA,SU";
    case "selected_days": {
      const days = [...new Set(alarm.selectedDays)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b).map((d) => ICS_WEEKDAYS[d]);
      return days.length > 0 ? `FREQ=WEEKLY;BYDAY=${days.join(",")}` : "FREQ=DAILY";
    }
    case "once":
    default:
      return null;
  }
}
function buildAlarmIcsCalendar(alarms, todayDate, timezone = "Asia/Kolkata") {
  const safeTz = timezone?.trim() || "Asia/Kolkata";
  const ymd = (todayDate || "2026-01-01").replace(/-/g, "").slice(0, 8);
  const dtStamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MY DAY OS//Raa's Diary iPhone Alarms//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:MY DAY OS Alarms & Water`,
    `X-WR-TIMEZONE:${safeTz}`
  ];
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const slots = alarm.repeatMode === "interval" ? getIntervalScheduleTimes(alarm.startTime, alarm.endTime, alarm.intervalMinutes) : [alarm.time];
    const rrule = alarmToRrule(alarm);
    const prefix = alarm.alarmType === "water" ? "\u{1F4A7} " : alarm.alarmType === "wakeup" ? "\u2600\uFE0F " : "\u23F0 ";
    const summary = escapeIcsText(`${prefix}${alarm.title}`);
    const description = escapeIcsText(
      alarm.reminderNote || (alarm.alarmType === "water" ? "Drink 1 glass (250ml) of water." : "MY DAY OS Reminder")
    );
    slots.forEach((slotTime, idx) => {
      const startMin = timeToMinutes(slotTime);
      const startHhMm = minutesToTime(startMin).replace(":", "");
      const endHhMm = minutesToTime(startMin + 5).replace(":", "");
      const cleanId = `${alarm.id}_${idx}`.replace(/[^a-zA-Z0-9_-]/g, "");
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:mydayos-alarm-${cleanId}@raasdiary`);
      lines.push(`DTSTAMP:${dtStamp}`);
      lines.push(`DTSTART;TZID=${safeTz}:${ymd}T${startHhMm}00`);
      lines.push(`DTEND;TZID=${safeTz}:${ymd}T${endHhMm}00`);
      if (rrule) lines.push(`RRULE:${rrule}`);
      lines.push(`SUMMARY:${summary}`);
      lines.push(`DESCRIPTION:${description}`);
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:${summary}`);
      lines.push("TRIGGER:PT0S");
      lines.push("END:VALARM");
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:AUDIO");
      lines.push("TRIGGER:PT0S");
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
    });
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

// src/utils/affirmationLogic.ts
var CURATED_AFFIRMATIONS = [
  {
    id: "af-1",
    quote: "Small intentional hours quietly build an extraordinary life.",
    author: "Raa's Diary",
    theme: "Mindful Clarity",
    category: "focus",
    source: "curated"
  },
  {
    id: "af-2",
    quote: "Discipline is choosing between what you want now and what you want most.",
    author: "Abraham Lincoln",
    theme: "Deep Focus",
    category: "focus",
    source: "curated"
  },
  {
    id: "af-3",
    quote: "You do not have to see the whole staircase\u2014just take the first focused step.",
    author: "Martin Luther King Jr.",
    theme: "Momentum",
    category: "focus",
    source: "curated"
  },
  {
    id: "af-4",
    quote: "Protect your morning energy and the entire day aligns around your purpose.",
    author: "Raa's Diary",
    theme: "Morning Clarity",
    category: "energy",
    source: "curated"
  },
  {
    id: "af-5",
    quote: "Breathe gently. Peace of mind is the highest form of personal wealth.",
    author: "Mindful Living",
    theme: "Inner Calm",
    category: "calm",
    source: "curated"
  },
  {
    id: "af-6",
    quote: "Consistency beats intensity every single time\u2014show up even for 15 minutes today.",
    author: "Raa's Diary",
    theme: "Daily Mastery",
    category: "focus",
    source: "curated"
  },
  {
    id: "af-7",
    quote: "Your calm mind is the ultimate weapon against every challenge.",
    author: "Bryant McGill",
    theme: "Serenity",
    category: "calm",
    source: "curated"
  },
  {
    id: "af-8",
    quote: "Energy flows where your attention goes\u2014invest yours in what truly matters.",
    author: "Tony Robbins",
    theme: "Vital Energy",
    category: "energy",
    source: "curated"
  },
  {
    id: "af-9",
    quote: "Every single glass of water, completed block, and honest note is a vote for your best self.",
    author: "Raa's Diary",
    theme: "Self-Respect",
    category: "energy",
    source: "curated"
  },
  {
    id: "af-10",
    quote: "Slow down when needed, never quit\u2014progress is still progress even at a gentle pace.",
    author: "Daily Wisdom",
    theme: "Resilience",
    category: "calm",
    source: "curated"
  },
  {
    id: "af-11",
    quote: "What you do today can improve all of your tomorrows.",
    author: "Ralph Marston",
    theme: "Growth",
    category: "focus",
    source: "curated"
  },
  {
    id: "af-12",
    quote: "Action cures anxiety. Pick one tiny task and finish it cleanly right now.",
    author: "Raa's Diary",
    theme: "Clarity in Action",
    category: "energy",
    source: "curated"
  },
  {
    id: "af-13",
    quote: "\u0AA6\u0AB0\u0AB0\u0ACB\u0A9C\u0AA8\u0ABE \u0AA8\u0ABE\u0AA8\u0ABE \u0A85\u0AA8\u0AC7 \u0AB8\u0ABE\u0A9A\u0ABE \u0AAA\u0ACD\u0AB0\u0AAF\u0ABE\u0AB8\u0ACB \u0A9C \u0A8F\u0A95 \u0AA6\u0ABF\u0AB5\u0AB8 \u0AAE\u0ACB\u0A9F\u0AC0 \u0AB8\u0AAB\u0AB3\u0AA4\u0ABE \u0AAC\u0AA8\u0ABE\u0AB5\u0AC7 \u0A9B\u0AC7.",
    author: "Raa's Diary",
    theme: "\u0AB8\u0AAB\u0AB3\u0AA4\u0ABE \u0A85\u0AA8\u0AC7 \u0AA7\u0AC0\u0AB0\u0A9C",
    category: "gujarati",
    source: "curated"
  },
  {
    id: "af-14",
    quote: "\u0AAE\u0AA8 \u0AB6\u0ABE\u0A82\u0AA4 \u0AB0\u0ABE\u0A96\u0ACB, \u0AB8\u0AAE\u0AAF\u0AA8\u0AC1\u0A82 \u0AB8\u0AA8\u0ACD\u0AAE\u0ABE\u0AA8 \u0A95\u0AB0\u0ACB \u2014 \u0AA4\u0AAE\u0ABE\u0AB0\u0ACB \u0AA6\u0AB0\u0AC7\u0A95 \u0AA6\u0ABF\u0AB5\u0AB8 \u0AB6\u0ACD\u0AB0\u0AC7\u0AB7\u0ACD\u0AA0 \u0AAC\u0AA8\u0AB6\u0AC7.",
    author: "\u0AA6\u0AC8\u0AA8\u0ABF\u0A95 \u0AAA\u0ACD\u0AB0\u0AC7\u0AB0\u0AA3\u0ABE",
    theme: "\u0AAE\u0AA8\u0AA8\u0AC0 \u0AB6\u0ABE\u0A82\u0AA4\u0ABF",
    category: "gujarati",
    source: "curated"
  },
  {
    id: "af-15",
    quote: "\u0A86\u0A9C\u0AA8\u0AC1\u0A82 \u0A8F\u0A95 \u0AAA\u0AC2\u0AB0\u0ACD\u0AA3 \u0A95\u0AB0\u0AC7\u0AB2\u0AC1\u0A82 \u0A95\u0ABE\u0AAE \u0A86\u0AB5\u0AA4\u0AC0\u0A95\u0ABE\u0AB2\u0AA8\u0ABE \u0A86\u0AA4\u0ACD\u0AAE\u0AB5\u0ABF\u0AB6\u0ACD\u0AB5\u0ABE\u0AB8\u0AA8\u0ACB \u0AAA\u0ABE\u0AAF\u0ACB \u0A9B\u0AC7.",
    author: "Raa's Diary",
    theme: "\u0A86\u0AA4\u0ACD\u0AAE\u0AB5\u0ABF\u0AB6\u0ACD\u0AB5\u0ABE\u0AB8",
    category: "gujarati",
    source: "curated"
  },
  {
    id: "af-16",
    quote: "\u0AB8\u0AAB\u0AB3\u0AA4\u0ABE \u0A95\u0ACB\u0A88 \u0A9C\u0ABE\u0AA6\u0AC1 \u0AA8\u0AA5\u0AC0, \u0AA4\u0AC7 \u0AB0\u0ACB\u0A9C\u0AA8\u0AC0 \u0AB8\u0ABE\u0AB0\u0AC0 \u0A9F\u0AC7\u0AB5\u0ACB \u0A85\u0AA8\u0AC7 \u0AA8\u0ABF\u0AAF\u0AAE\u0ABF\u0AA4\u0AA4\u0ABE\u0AA8\u0AC1\u0A82 \u0AAA\u0AB0\u0ABF\u0AA3\u0ABE\u0AAE \u0A9B\u0AC7.",
    author: "\u0A9C\u0AC0\u0AB5\u0AA8 \u0AB8\u0AC2\u0AA4\u0ACD\u0AB0",
    theme: "\u0AA8\u0ABF\u0AAF\u0AAE\u0ABF\u0AA4\u0AA4\u0ABE",
    category: "gujarati",
    source: "curated"
  },
  {
    id: "af-17",
    quote: "\u0AA4\u0AAE\u0AC7 \u0A9C\u0AC7\u0A9F\u0AB2\u0AC1\u0A82 \u0AAA\u0ACB\u0AA4\u0ABE\u0AA8\u0ABE \u0AB8\u0AAE\u0AAF\u0AA8\u0AC7 \u0AB8\u0ABE\u0A9A\u0AB5\u0AB6\u0ACB, \u0A8F\u0A9F\u0AB2\u0AC1\u0A82 \u0A9C \u0A9C\u0AC0\u0AB5\u0AA8 \u0AA4\u0AAE\u0AA8\u0AC7 \u0A86\u0A97\u0AB3 \u0AB5\u0AA7\u0ABE\u0AB0\u0AB6\u0AC7.",
    author: "Raa's Diary",
    theme: "\u0AB8\u0AAE\u0AAF\u0AA8\u0AC1\u0A82 \u0AAE\u0AC2\u0AB2\u0ACD\u0AAF",
    category: "gujarati",
    source: "curated"
  },
  {
    id: "af-18",
    quote: "Be proud of how far you have come, and have faith in how far you can go.",
    author: "Mindful Clarity",
    theme: "Gratitude",
    category: "calm",
    source: "curated"
  }
];
function filterAffirmationsByCategory(category, collection = CURATED_AFFIRMATIONS) {
  if (category === "all") return collection;
  const filtered = collection.filter((q) => q.category === category);
  return filtered.length > 0 ? filtered : collection;
}
function pickRandomAffirmation(category = "all", excludeId, randomFn = Math.random, collection = CURATED_AFFIRMATIONS) {
  const pool = filterAffirmationsByCategory(category, collection);
  const candidates = excludeId && pool.length > 1 ? pool.filter((q) => q.id !== excludeId) : pool;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * candidates.length);
  return candidates[idx] ?? pool[0];
}
function normalizeExternalQuotePayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  const quoteText = typeof obj.quote === "string" ? obj.quote.trim() : typeof obj.q === "string" ? obj.q.trim() : typeof obj.content === "string" ? obj.content.trim() : "";
  if (!quoteText || quoteText.length < 8) return null;
  const authorText = typeof obj.author === "string" && obj.author.trim() ? obj.author.trim() : typeof obj.a === "string" && obj.a.trim() ? obj.a.trim() : "Positive Wisdom";
  const themeText = typeof obj.theme === "string" && obj.theme.trim() ? obj.theme.trim() : "Daily Inspiration";
  return {
    id: `ext-${Date.now()}-${Math.abs(quoteText.length * 17)}`,
    quote: quoteText,
    author: authorText,
    theme: themeText,
    category: "focus",
    source: "external"
  };
}

// server.ts
var aiModulePromise = null;
function loadAi() {
  if (!aiModulePromise) {
    aiModulePromise = Promise.resolve().then(() => (init_ai(), ai_exports));
  }
  return aiModulePromise;
}
var app = express();
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: "15mb" }));
var authLimiter = createRateLimiter({ windowMs: 5 * 60 * 1e3, maxRequests: 25 });
var aiLimiter = createRateLimiter({ windowMs: 60 * 1e3, maxRequests: 45 });
var verifyLimiter = createRateLimiter({ windowMs: 60 * 1e3, maxRequests: 60 });
app.use("/api/auth", authLimiter);
app.use("/api/ai", aiLimiter);
app.use("/api/documents/verify", verifyLimiter);
function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const result = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}
var STRICT_AUTH_PATHS_OPEN = /* @__PURE__ */ new Set([
  "/api/health",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
  "/api/auth/session"
]);
app.use("/api", async (req, res, next) => {
  try {
    await initDatabase();
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Database initialization failed."
    });
  }
  if (!isStrictAuthRequired()) return next();
  const fullPath = `/api${req.path}`;
  if (STRICT_AUTH_PATHS_OPEN.has(fullPath) || fullPath.startsWith("/api/documents/verify/")) {
    return next();
  }
  const cookies = parseCookies(req);
  const authed = await getAuthenticatedUserBySessionToken(cookies.myday_session);
  if (!authed) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  next();
});
async function getCurrentUser(req) {
  const cookies = parseCookies(req);
  if (isStrictAuthRequired()) {
    const authed = await getAuthenticatedUserBySessionToken(cookies.myday_session);
    if (authed) return authed;
  }
  return await getUserBySessionToken(cookies.myday_session);
}
function setSessionCookie(res, token, req) {
  const isHttps = Boolean(req?.secure || req?.headers["x-forwarded-proto"] === "https");
  const secureFlag = isHttps ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `myday_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax${secureFlag}; Max-Age=${60 * 60 * 24 * 30}`
  );
}
app.get("/api/health", async (_req, res) => {
  res.json({ ok: true, timezone: "Asia/Kolkata" });
});
app.get("/manifest.webmanifest", async (_req, res) => {
  res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.json({
    id: "/",
    name: "Raa's Diary \u2014 Personal Life OS",
    short_name: "Raa's Diary",
    description: "Raa's Diary: Smart Alarms, Time-Stamped Daily Diary, Master Brain, Pomodoro Focus, Routines, Tasks & AURAA AI.",
    theme_color: "#0b0e16",
    background_color: "#0b0e16",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    categories: ["productivity", "lifestyle", "utilities"],
    start_url: "/",
    scope: "/",
    shortcuts: [
      {
        name: "Quick Add Task",
        short_name: "Tasks",
        description: "Open today's tasks in Raa's Diary",
        url: "/?module=tasks",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }]
      },
      {
        name: "Water Tracker",
        short_name: "Water",
        description: "Log water intake quickly",
        url: "/?module=trackers",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }]
      },
      {
        name: "AURAA AI & Master Brain",
        short_name: "AURAA AI",
        description: "Ask AURAA AI in Gujarati, Hindi or English",
        url: "/?module=ai",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }]
      }
    ],
    icons: [
      {
        src: "/pwa-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any"
      },
      {
        src: "/pwa-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any"
      },
      {
        src: "/pwa-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      }
    ]
  });
});
app.get("/api/affirmations/random", async (req, res) => {
  const rawCategory = typeof req.query.category === "string" ? req.query.category.toLowerCase() : "all";
  const validCategories = ["all", "focus", "calm", "energy", "gujarati"];
  const category = validCategories.includes(rawCategory) ? rawCategory : "all";
  const excludeId = typeof req.query.exclude === "string" ? req.query.exclude : void 0;
  if (category === "all" || category === "focus" || category === "calm" || category === "energy") {
    try {
      const response = await fetch("https://dummyjson.com/quotes/random", {
        signal: AbortSignal.timeout(2500),
        headers: { Accept: "application/json" }
      });
      if (response.ok) {
        const json = await response.json();
        const normalized = normalizeExternalQuotePayload(json);
        if (normalized && normalized.id !== excludeId) {
          return res.json(normalized);
        }
      }
    } catch {
    }
  }
  return res.json(pickRandomAffirmation(category, excludeId));
});
app.get("/api/auth/session", async (req, res) => {
  if (isStrictAuthRequired()) {
    const cookies = parseCookies(req);
    const authed = await getAuthenticatedUserBySessionToken(cookies.myday_session);
    return res.json({ user: authed, authRequired: !authed });
  }
  const user = await getCurrentUser(req);
  res.json({ user, authRequired: false });
});
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      return res.status(400).json({ error: "Name, valid email, and password (min 6 chars) are required." });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    const userId = uid("usr");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    await db.prepare(
      "INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(userId, name.trim(), normalizedEmail, hashPassword(password), "owner", now);
    await db.prepare("INSERT INTO settings (user_id, json_data, updated_at) VALUES (?, ?, ?)").run(
      userId,
      JSON.stringify(DEFAULT_SETTINGS),
      now
    );
    const token = crypto2.randomBytes(24).toString("hex");
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString();
    await db.prepare("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
      token,
      userId,
      now,
      expires
    );
    setSessionCookie(res, token);
    res.json({ user: { id: userId, name: name.trim(), email: normalizedEmail, role: "owner", createdAt: now } });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to register" });
  }
});
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }
    const row = await db.prepare("SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const token = crypto2.randomBytes(24).toString("hex");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString();
    await db.prepare("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
      token,
      row.id,
      now,
      expires
    );
    setSessionCookie(res, token);
    res.json({
      user: { id: row.id, name: row.name, email: row.email, role: row.role, createdAt: row.created_at }
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Login failed" });
  }
});
app.post("/api/auth/logout", async (req, res) => {
  const cookies = parseCookies(req);
  if (cookies.myday_session) {
    await db.prepare("DELETE FROM sessions WHERE token = ?").run(cookies.myday_session);
  }
  res.setHeader("Set-Cookie", "myday_session=; HttpOnly; Path=/; Max-Age=0");
  res.json({ ok: true });
});
app.post("/api/auth/change-password", async (req, res) => {
  try {
    const user = await getCurrentUser(req);
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current password and new password are required." });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    }
    const row = await db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id);
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return res.status(401).json({ error: "Incorrect current password." });
    }
    const newHash = hashPassword(newPassword);
    await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, user.id);
    res.json({ ok: true, message: "Password updated successfully." });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to change password." });
  }
});
app.get("/api/bootstrap", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const today = getTodayInTimezone(settings.timezone || "Asia/Kolkata");
  const requestedDate = typeof req.query.date === "string" && req.query.date ? req.query.date : today;
  res.json({
    user,
    today,
    settings,
    dayContext: await getDayContext(user.id, requestedDate, today),
    routines: await getRoutines(user.id, requestedDate),
    routineOccurrences: await getAllRoutineOccurrences(user.id),
    tasks: await getTasks(user.id),
    alarms: await getAlarms(user.id),
    diaryLogs: await getDiaryLogs(user.id),
    waterIntake: await getWaterIntake(user.id, requestedDate),
    waterEntries: await getWaterEntries(user.id),
    trackerEntries: await getTrackerEntries(user.id),
    customTrackers: await getCustomTrackers(user.id),
    events: await getCalendarEvents(user.id),
    goals: await getGoals(user.id),
    habits: await getHabits(user.id),
    studySubjects: await getStudySubjects(user.id),
    studySessions: await getStudySessions(user.id),
    workProjects: await getWorkProjects(user.id),
    workSessions: await getWorkSessions(user.id),
    focusSessions: await getFocusSessions(user.id),
    notes: await getNotes(user.id),
    journals: await getJournalEntries(user.id),
    notifications: await getNotifications(user.id),
    aiConversations: await getAiConversations(user.id),
    handwritingProfiles: await getHandwritingProfiles(user.id),
    handwritingGlyphs: await getHandwritingGlyphs(user.id),
    aiMemories: await getAiMemories(user.id),
    exportHistory: await getExportHistory(user.id),
    storageStats: await getStorageStats(user.id)
  });
});
app.get("/api/day-context", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const today = getTodayInTimezone(settings.timezone || "Asia/Kolkata");
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date : today;
  res.json(await getDayContext(user.id, date, today));
});
app.post("/api/routines", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim() || !b.startTime || !b.endTime || !b.date) {
    return res.status(400).json({ error: "Title, date, start time, and end time are required." });
  }
  const id = uid("rtn");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const maxOrder = (await db.prepare("SELECT COALESCE(MAX(sort_order), 0) as m FROM routines WHERE user_id = ?").get(user.id)).m;
  await db.prepare(`
    INSERT INTO routines (id, user_id, title, description, start_time, end_time, date, end_date, category, priority, recurrence, selected_days, reminder_minutes, notes, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.title.trim(),
    b.description || "",
    b.startTime,
    b.endTime,
    b.date,
    b.endDate || null,
    b.category || "Personal",
    b.priority || "Medium",
    b.recurrence || "daily",
    JSON.stringify(b.selectedDays || []),
    Number(b.reminderMinutes ?? 10),
    b.notes || "",
    maxOrder + 1,
    now,
    now
  );
  await logActivity(user.id, "create", "routine", id, b.title.trim());
  res.json({ id });
});
app.put("/api/routines/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    UPDATE routines SET title = ?, description = ?, start_time = ?, end_time = ?, date = ?, end_date = ?, category = ?, priority = ?, recurrence = ?, selected_days = ?, reminder_minutes = ?, notes = ?, sort_order = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.title?.trim(),
    b.description || "",
    b.startTime,
    b.endTime,
    b.date,
    b.endDate || null,
    b.category || "Personal",
    b.priority || "Medium",
    b.recurrence || "daily",
    JSON.stringify(b.selectedDays || []),
    Number(b.reminderMinutes ?? 10),
    b.notes || "",
    Number(b.sortOrder ?? 0),
    now,
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.post("/api/routines/reorder", async (req, res) => {
  const user = await getCurrentUser(req);
  const { orderedIds } = req.body;
  if (!Array.isArray(orderedIds)) return res.status(400).json({ error: "orderedIds array required" });
  const stmt = db.prepare("UPDATE routines SET sort_order = ? WHERE id = ? AND user_id = ?");
  for (let idx = 0; idx < orderedIds.length; idx++) {
    await stmt.run(idx + 1, orderedIds[idx], user.id);
  }
  res.json({ ok: true });
});
app.post("/api/routines/:id/occurrence", async (req, res) => {
  const user = await getCurrentUser(req);
  const { date, status, skippedReason, notes } = req.body;
  if (!date || !status) return res.status(400).json({ error: "date and status required" });
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const completedAt = status === "completed" ? now : null;
  await db.prepare(`
    INSERT INTO routine_occurrences (id, user_id, routine_id, date, status, completed_at, skipped_reason, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, routine_id, date) DO UPDATE SET
      status = excluded.status,
      completed_at = excluded.completed_at,
      skipped_reason = excluded.skipped_reason,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(uid("occ"), user.id, req.params.id, date, status, completedAt, skippedReason || null, notes || "", now);
  await logActivity(user.id, `occurrence_${status}`, "routine", req.params.id, date);
  res.json({ ok: true });
});
app.delete("/api/routines/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM routines WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/tasks", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim() || !b.dueDate) {
    return res.status(400).json({ error: "Task title and due date are required." });
  }
  const id = uid("tsk");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const completedAt = b.status === "Completed" ? now : null;
  await db.prepare(`
    INSERT INTO tasks (id, user_id, title, description, due_date, due_time, category, priority, status, recurrence, reminder_minutes, notes, completed_at, skipped_reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.title.trim(),
    b.description || "",
    b.dueDate,
    b.dueTime || "",
    b.category || "Personal",
    b.priority || "Medium",
    b.status || "Not Started",
    b.recurrence || "none",
    Number(b.reminderMinutes ?? 15),
    b.notes || "",
    completedAt,
    b.skippedReason || null,
    now,
    now
  );
  if (Array.isArray(b.subtasks)) {
    const subStmt = db.prepare("INSERT INTO subtasks (id, task_id, title, completed) VALUES (?, ?, ?, ?)");
    for (const st of b.subtasks) {
      if (st.title?.trim()) await subStmt.run(uid("sub"), id, st.title.trim(), st.completed ? 1 : 0);
    }
  }
  await logActivity(user.id, "create", "task", id, b.title.trim());
  res.json({ id });
});
app.put("/api/tasks/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  const existing = await db.prepare("SELECT status, completed_at FROM tasks WHERE id = ? AND user_id = ?").get(req.params.id, user.id);
  if (!existing) return res.status(404).json({ error: "Task not found" });
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const nextStatus = b.status ?? existing.status;
  const completedAt = nextStatus === "Completed" ? existing.completed_at || now : null;
  await db.prepare(`
    UPDATE tasks SET title = ?, description = ?, due_date = ?, due_time = ?, category = ?, priority = ?, status = ?, recurrence = ?, reminder_minutes = ?, notes = ?, completed_at = ?, skipped_reason = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.title?.trim(),
    b.description || "",
    b.dueDate,
    b.dueTime || "",
    b.category || "Personal",
    b.priority || "Medium",
    nextStatus,
    b.recurrence || "none",
    Number(b.reminderMinutes ?? 15),
    b.notes || "",
    completedAt,
    b.skippedReason || null,
    now,
    req.params.id,
    user.id
  );
  if (Array.isArray(b.subtasks)) {
    await db.prepare("DELETE FROM subtasks WHERE task_id = ?").run(req.params.id);
    const subStmt = db.prepare("INSERT INTO subtasks (id, task_id, title, completed) VALUES (?, ?, ?, ?)");
    for (const st of b.subtasks) {
      if (st.title?.trim()) await subStmt.run(st.id || uid("sub"), req.params.id, st.title.trim(), st.completed ? 1 : 0);
    }
  }
  res.json({ ok: true, completedAt });
});
app.delete("/api/tasks/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/events", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim() || !b.date || !b.startTime || !b.endTime) {
    return res.status(400).json({ error: "Title, date, start time, and end time are required." });
  }
  const id = uid("evt");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO calendar_events (id, user_id, title, description, date, start_time, end_time, category, color, location, recurrence, notes, source, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.title.trim(),
    b.description || "",
    b.date,
    b.startTime,
    b.endTime,
    b.category || "Personal",
    b.color || "#6b9cff",
    b.location || "",
    b.recurrence || "none",
    b.notes || "",
    b.source || "local",
    now,
    now
  );
  res.json({ id });
});
app.put("/api/events/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    UPDATE calendar_events SET title = ?, description = ?, date = ?, start_time = ?, end_time = ?, category = ?, color = ?, location = ?, recurrence = ?, notes = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.title?.trim(),
    b.description || "",
    b.date,
    b.startTime,
    b.endTime,
    b.category || "Personal",
    b.color || "#6b9cff",
    b.location || "",
    b.recurrence || "none",
    b.notes || "",
    now,
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.delete("/api/events/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM calendar_events WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.get("/api/calendar/export.ics", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const tz = settings.timezone || "Asia/Kolkata";
  const events = await getCalendarEvents(user.id);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Raa's Diary//Personal Life OS//EN",
    `X-WR-TIMEZONE:${tz}`
  ];
  for (const e of events) {
    const dt = e.date.replace(/-/g, "");
    const st = e.startTime.replace(":", "") + "00";
    const et = e.endTime.replace(":", "") + "00";
    const summary = e.title.replace(/[\r\n]+/g, " ");
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${e.id}@raasdiary`);
    lines.push(`DTSTART;TZID=${tz}:${dt}T${st}`);
    lines.push(`DTEND;TZID=${tz}:${dt}T${et}`);
    lines.push(`SUMMARY:${summary}`);
    if (e.description) lines.push(`DESCRIPTION:${e.description.replace(/[\r\n]+/g, " ")}`);
    if (e.location) lines.push(`LOCATION:${e.location.replace(/[\r\n]+/g, " ")}`);
    lines.push("BEGIN:VALARM");
    lines.push("ACTION:DISPLAY");
    lines.push(`DESCRIPTION:${summary}`);
    lines.push("TRIGGER:-PT10M");
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="raas-diary-calendar.ics"');
  res.send(lines.join("\r\n"));
});
app.get("/api/alarms/export.ics", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const tz = settings.timezone || "Asia/Kolkata";
  const today = getTodayInTimezone(tz);
  const alarms = await getAlarms(user.id);
  const ics = buildAlarmIcsCalendar(alarms, today, tz);
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="mydayos-iphone-alarms.ics"');
  res.send(ics);
});
app.post("/api/goals", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim() || !b.targetDate) {
    return res.status(400).json({ error: "Goal title and target date are required." });
  }
  const id = uid("gol");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO goals (id, user_id, title, description, category, start_date, target_date, progress, status, priority, notes, reminder_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.title.trim(),
    b.description || "",
    b.category || "Personal",
    b.startDate || getTodayInTimezone("Asia/Kolkata"),
    b.targetDate,
    Number(b.progress ?? 0),
    b.status || "Active",
    b.priority || "Medium",
    b.notes || "",
    b.reminderDate || null,
    now,
    now
  );
  if (Array.isArray(b.milestones)) {
    const stmt = db.prepare("INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)");
    for (const m of b.milestones) {
      if (m.title?.trim()) await stmt.run(uid("mls"), id, m.title.trim(), m.completed ? 1 : 0, m.targetDate || null);
    }
  }
  res.json({ id });
});
app.put("/api/goals/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const completionDate = b.status === "Completed" ? b.completionDate || getTodayInTimezone("Asia/Kolkata") : null;
  await db.prepare(`
    UPDATE goals SET title = ?, description = ?, category = ?, start_date = ?, target_date = ?, progress = ?, status = ?, priority = ?, notes = ?, reminder_date = ?, completion_date = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.title?.trim(),
    b.description || "",
    b.category || "Personal",
    b.startDate,
    b.targetDate,
    Number(b.progress ?? 0),
    b.status || "Active",
    b.priority || "Medium",
    b.notes || "",
    b.reminderDate || null,
    completionDate,
    now,
    req.params.id,
    user.id
  );
  if (Array.isArray(b.milestones)) {
    await db.prepare("DELETE FROM milestones WHERE goal_id = ?").run(req.params.id);
    const stmt = db.prepare("INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)");
    for (const m of b.milestones) {
      if (m.title?.trim()) await stmt.run(m.id || uid("mls"), req.params.id, m.title.trim(), m.completed ? 1 : 0, m.targetDate || null);
    }
  }
  res.json({ ok: true });
});
app.delete("/api/goals/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM goals WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/habits", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim()) return res.status(400).json({ error: "Habit title is required." });
  const id = uid("hab");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare("INSERT INTO habits (id, user_id, title, category, weekly_target, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
    id,
    user.id,
    b.title.trim(),
    b.category || "Health",
    Number(b.weeklyTarget ?? 7),
    b.notes || "",
    now,
    now
  );
  res.json({ id });
});
app.post("/api/habits/:id/toggle", async (req, res) => {
  const user = await getCurrentUser(req);
  const { date, completed, notes } = req.body;
  if (!date) return res.status(400).json({ error: "Date required" });
  await db.prepare(`
    INSERT INTO habit_entries (id, user_id, habit_id, date, completed, notes)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(habit_id, date) DO UPDATE SET completed = excluded.completed, notes = excluded.notes
  `).run(uid("hbe"), user.id, req.params.id, date, completed ? 1 : 0, notes || "");
  res.json({ ok: true });
});
app.delete("/api/habits/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM habits WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/study/subjects", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.name?.trim()) return res.status(400).json({ error: "Subject name is required." });
  const id = uid("sub");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO study_subjects (id, user_id, name, chapters_total, chapters_completed, next_revision_date, target_hours, notes, color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.name.trim(),
    Number(b.chaptersTotal ?? 10),
    Number(b.chaptersCompleted ?? 0),
    b.nextRevisionDate || "",
    Number(b.targetHours ?? 20),
    b.notes || "",
    b.color || "#6b9cff",
    now,
    now
  );
  res.json({ id });
});
app.put("/api/study/subjects/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  await db.prepare(`
    UPDATE study_subjects SET name = ?, chapters_total = ?, chapters_completed = ?, next_revision_date = ?, target_hours = ?, notes = ?, color = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.name?.trim(),
    Number(b.chaptersTotal ?? 10),
    Number(b.chaptersCompleted ?? 0),
    b.nextRevisionDate || "",
    Number(b.targetHours ?? 20),
    b.notes || "",
    b.color || "#6b9cff",
    (/* @__PURE__ */ new Date()).toISOString(),
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.delete("/api/study/subjects/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM study_subjects WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/study/sessions", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.subjectId || !b.date || !b.durationMinutes) {
    return res.status(400).json({ error: "Subject, date, and duration are required." });
  }
  const id = uid("sts");
  await db.prepare(
    "INSERT INTO study_sessions (id, user_id, subject_id, date, duration_minutes, topic, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(id, user.id, b.subjectId, b.date, Number(b.durationMinutes), b.topic || "", b.notes || "", (/* @__PURE__ */ new Date()).toISOString());
  res.json({ id });
});
app.post("/api/work/projects", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim() || !b.deadline) return res.status(400).json({ error: "Project title and deadline are required." });
  const id = uid("wrk");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO work_projects (id, user_id, title, client_or_team, deadline, priority, status, progress, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, user.id, b.title.trim(), b.clientOrTeam || "", b.deadline, b.priority || "Medium", b.status || "Active", Number(b.progress ?? 0), b.notes || "", now, now);
  res.json({ id });
});
app.put("/api/work/projects/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  await db.prepare(`
    UPDATE work_projects SET title = ?, client_or_team = ?, deadline = ?, priority = ?, status = ?, progress = ?, notes = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(b.title?.trim(), b.clientOrTeam || "", b.deadline, b.priority || "Medium", b.status || "Active", Number(b.progress ?? 0), b.notes || "", (/* @__PURE__ */ new Date()).toISOString(), req.params.id, user.id);
  res.json({ ok: true });
});
app.delete("/api/work/projects/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM work_projects WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/work/sessions", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.projectId || !b.date || !b.durationMinutes) {
    return res.status(400).json({ error: "Project, date, and duration are required." });
  }
  const id = uid("wks");
  await db.prepare(
    "INSERT INTO work_sessions (id, user_id, project_id, date, duration_minutes, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, user.id, b.projectId, b.date, Number(b.durationMinutes), b.summary || "", (/* @__PURE__ */ new Date()).toISOString());
  res.json({ id });
});
app.post("/api/focus/sessions", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  const id = uid("fcs");
  await db.prepare(`
    INSERT INTO focus_sessions (id, user_id, date, mode, planned_minutes, actual_minutes, linked_type, linked_id, linked_title, started_at, ended_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.date || getTodayInTimezone("Asia/Kolkata"),
    b.mode || "pomodoro",
    Number(b.plannedMinutes ?? 25),
    Number(b.actualMinutes ?? 25),
    b.linkedType || "none",
    b.linkedId || "",
    b.linkedTitle || "",
    b.startedAt || (/* @__PURE__ */ new Date()).toISOString(),
    b.endedAt || (/* @__PURE__ */ new Date()).toISOString()
  );
  res.json({ id });
});
app.post("/api/notes", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim()) return res.status(400).json({ error: "Note title is required." });
  const id = uid("not");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO notes (id, user_id, title, content, category, tags, pinned, archived, linked_date, linked_task_id, linked_goal_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.title.trim(),
    b.content || "",
    b.category || "Personal",
    JSON.stringify(b.tags || []),
    b.pinned ? 1 : 0,
    b.archived ? 1 : 0,
    b.linkedDate || null,
    b.linkedTaskId || null,
    b.linkedGoalId || null,
    now,
    now
  );
  res.json({ id });
});
app.put("/api/notes/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  await db.prepare(`
    UPDATE notes SET title = ?, content = ?, category = ?, tags = ?, pinned = ?, archived = ?, linked_date = ?, linked_task_id = ?, linked_goal_id = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.title?.trim(),
    b.content || "",
    b.category || "Personal",
    JSON.stringify(b.tags || []),
    b.pinned ? 1 : 0,
    b.archived ? 1 : 0,
    b.linkedDate || null,
    b.linkedTaskId || null,
    b.linkedGoalId || null,
    (/* @__PURE__ */ new Date()).toISOString(),
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.delete("/api/notes/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM notes WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/journals", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.date) return res.status(400).json({ error: "Journal date is required." });
  const today = getTodayInTimezone((await getSettings(user.id)).timezone || "Asia/Kolkata");
  const existing = await db.prepare("SELECT locked FROM journal_entries WHERE user_id = ? AND date = ?").get(user.id, b.date);
  if (existing?.locked && b.date < today && !b.explicitHistoricalEdit) {
    return res.status(403).json({
      error: "Historical journal record is protected. Confirm explicit edit unlock to modify past days."
    });
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO journal_entries (
      id, user_id, date, title, entry_type, mood, reflection, original_transcript,
      edited_text, handwriting_profile_id, tags_json, archived, achievements, gratitude, locked, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET
      title = excluded.title,
      entry_type = excluded.entry_type,
      mood = excluded.mood,
      reflection = excluded.reflection,
      original_transcript = excluded.original_transcript,
      edited_text = excluded.edited_text,
      handwriting_profile_id = excluded.handwriting_profile_id,
      tags_json = excluded.tags_json,
      archived = excluded.archived,
      achievements = excluded.achievements,
      gratitude = excluded.gratitude,
      locked = excluded.locked,
      updated_at = excluded.updated_at
  `).run(
    uid("jrn"),
    user.id,
    b.date,
    b.title || "",
    b.entryType || "text",
    b.mood || "Focused",
    b.reflection || "",
    b.originalTranscript || "",
    b.editedText || "",
    b.handwritingProfileId || "",
    JSON.stringify(Array.isArray(b.tags) ? b.tags : []),
    b.archived ? 1 : 0,
    b.achievements || "",
    b.gratitude || "",
    b.date < today ? 1 : 0,
    now,
    now
  );
  await logActivity(user.id, "save_journal", "journal", b.date, b.explicitHistoricalEdit ? "explicit_historical_edit" : "daily");
  res.json({ ok: true });
});
app.delete("/api/journals/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM journal_entries WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  await logActivity(user.id, "delete_journal", "journal", req.params.id, "");
  res.json({ ok: true });
});
app.post("/api/alarms", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.title?.trim() || !b.time) {
    return res.status(400).json({ error: "Alarm title and time are required." });
  }
  const id = uid("alm");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO alarms (id, user_id, title, reminder_note, alarm_type, time, repeat_mode, selected_days, interval_minutes, start_time, end_time, tone, enabled, snooze_minutes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.title.trim(),
    b.reminderNote || "",
    b.alarmType || "custom",
    b.time,
    b.repeatMode || "daily",
    JSON.stringify(b.selectedDays || []),
    Number(b.intervalMinutes ?? 60),
    b.startTime || b.time,
    b.endTime || "21:00",
    b.tone || "crystal",
    b.enabled === false ? 0 : 1,
    Number(b.snoozeMinutes ?? 5),
    now,
    now
  );
  await logActivity(user.id, "create", "alarm", id, b.title.trim());
  res.json({ id });
});
app.put("/api/alarms/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    UPDATE alarms SET title = ?, reminder_note = ?, alarm_type = ?, time = ?, repeat_mode = ?, selected_days = ?, interval_minutes = ?, start_time = ?, end_time = ?, tone = ?, enabled = ?, snooze_minutes = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.title?.trim(),
    b.reminderNote || "",
    b.alarmType || "custom",
    b.time,
    b.repeatMode || "daily",
    JSON.stringify(b.selectedDays || []),
    Number(b.intervalMinutes ?? 60),
    b.startTime || b.time,
    b.endTime || "21:00",
    b.tone || "crystal",
    b.enabled === false ? 0 : 1,
    Number(b.snoozeMinutes ?? 5),
    now,
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.post("/api/alarms/:id/toggle", async (req, res) => {
  const user = await getCurrentUser(req);
  const enabled = req.body.enabled ? 1 : 0;
  await db.prepare("UPDATE alarms SET enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
    enabled,
    (/* @__PURE__ */ new Date()).toISOString(),
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.post("/api/alarms/:id/triggered", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("UPDATE alarms SET last_triggered_at = ? WHERE id = ? AND user_id = ?").run(
    (/* @__PURE__ */ new Date()).toISOString(),
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.delete("/api/alarms/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM alarms WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/diary-logs", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.date || !b.entryTime || !b.activity?.trim()) {
    return res.status(400).json({ error: "Date, time, and activity note are required." });
  }
  const id = uid("dlg");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(`
    INSERT INTO diary_logs (id, user_id, date, entry_time, title, activity, category, mood, energy, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user.id,
    b.date,
    b.entryTime,
    b.title?.trim() || "",
    b.activity.trim(),
    b.category || "Personal",
    b.mood || "Calm",
    Number(b.energy ?? 4),
    now,
    now
  );
  await logActivity(user.id, "create", "diary_log", id, `${b.date} ${b.entryTime}`);
  res.json({ id });
});
app.put("/api/diary-logs/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  await db.prepare(`
    UPDATE diary_logs SET date = ?, entry_time = ?, title = ?, activity = ?, category = ?, mood = ?, energy = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    b.date,
    b.entryTime,
    b.title?.trim() || "",
    b.activity?.trim() || "",
    b.category || "Personal",
    b.mood || "Calm",
    Number(b.energy ?? 4),
    (/* @__PURE__ */ new Date()).toISOString(),
    req.params.id,
    user.id
  );
  res.json({ ok: true });
});
app.delete("/api/diary-logs/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM diary_logs WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/water", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const tz = settings.timezone || "Asia/Kolkata";
  const today = getTodayInTimezone(tz);
  const date = typeof req.body.date === "string" && req.body.date ? req.body.date : today;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const timeHHmm = typeof req.body.time === "string" && req.body.time ? req.body.time : new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(/* @__PURE__ */ new Date());
  const existingEntries = await getWaterEntries(user.id, date);
  if (existingEntries.length === 0) {
    const legacyLog = await db.prepare("SELECT glasses FROM water_logs WHERE user_id = ? AND date = ?").get(user.id, date);
    if (legacyLog && legacyLog.glasses > 0) {
      await db.prepare(
        "INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(uid("wen"), user.id, date, "08:00", Math.round(legacyLog.glasses * 250), "Earlier today", now);
    }
  }
  if (typeof req.body.amountMl === "number" && req.body.amountMl > 0) {
    const id = uid("wen");
    const amountMl = Math.min(5e3, Math.round(req.body.amountMl));
    await db.prepare(
      "INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, user.id, date, timeHHmm, amountMl, String(req.body.note || ""), now);
    await logActivity(user.id, "log_water", "water_entry", id, `${amountMl}ml on ${date}`);
  } else if (typeof req.body.delta === "number" && req.body.delta > 0) {
    const id = uid("wen");
    const amountMl = Math.round(req.body.delta * 250);
    await db.prepare(
      "INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, user.id, date, timeHHmm, amountMl, "1 glass (250ml)", now);
  } else if (typeof req.body.delta === "number" && req.body.delta < 0) {
    let remainingToRemove = Math.max(1, Math.round(Math.abs(req.body.delta) * 250));
    const latestRows = await db.prepare("SELECT id, amount_ml FROM water_entries WHERE user_id = ? AND date = ? ORDER BY created_at DESC, rowid DESC").all(user.id, date);
    for (const row of latestRows) {
      if (remainingToRemove <= 0) break;
      if (row.amount_ml > remainingToRemove) {
        await db.prepare("UPDATE water_entries SET amount_ml = ? WHERE id = ? AND user_id = ?").run(
          row.amount_ml - remainingToRemove,
          row.id,
          user.id
        );
        remainingToRemove = 0;
      } else {
        await db.prepare("DELETE FROM water_entries WHERE id = ? AND user_id = ?").run(row.id, user.id);
        remainingToRemove -= row.amount_ml;
      }
    }
    await logActivity(user.id, "undo_water", "water_entry", date, `Removed ${Math.abs(req.body.delta)} glass on ${date}`);
  }
  if (typeof req.body.goalMl === "number" && req.body.goalMl >= 250) {
    await saveSettings(user.id, { dailyWaterGoalMl: Math.round(req.body.goalMl) });
  }
  const updated = await getWaterIntake(user.id, date);
  await db.prepare(`
    INSERT INTO water_logs (id, user_id, date, glasses, target_glasses, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET
      glasses = excluded.glasses,
      target_glasses = excluded.target_glasses,
      updated_at = excluded.updated_at
  `).run(uid("wat"), user.id, date, Math.round(updated.glasses), updated.targetGlasses, now);
  res.json(updated);
});
app.put("/api/water/entries/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  const amountMl = Math.max(10, Math.min(5e3, Number(req.body.amountMl ?? 250)));
  const note = String(req.body.note ?? "");
  const time = typeof req.body.time === "string" && req.body.time ? req.body.time : void 0;
  if (time) {
    await db.prepare("UPDATE water_entries SET amount_ml = ?, note = ?, time = ? WHERE id = ? AND user_id = ?").run(
      amountMl,
      note,
      time,
      req.params.id,
      user.id
    );
  } else {
    await db.prepare("UPDATE water_entries SET amount_ml = ?, note = ? WHERE id = ? AND user_id = ?").run(
      amountMl,
      note,
      req.params.id,
      user.id
    );
  }
  res.json({ ok: true });
});
app.delete("/api/water/entries/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM water_entries WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/trackers/entries", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const tz = settings.timezone || "Asia/Kolkata";
  const today = getTodayInTimezone(tz);
  const b = req.body;
  if (!b.trackerKey || typeof b.valueNumber !== "number") {
    return res.status(400).json({ error: "trackerKey and valueNumber are required." });
  }
  const date = typeof b.date === "string" && b.date ? b.date : today;
  const time = typeof b.time === "string" && b.time ? b.time : new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(/* @__PURE__ */ new Date());
  const id = uid("trk");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(
    "INSERT INTO tracker_entries (id, user_id, tracker_key, date, time, value_number, unit, label, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(
    id,
    user.id,
    String(b.trackerKey),
    date,
    time,
    Number(b.valueNumber),
    String(b.unit || ""),
    String(b.label || ""),
    String(b.notes || ""),
    now
  );
  await logActivity(user.id, "log_tracker", String(b.trackerKey), id, `${b.valueNumber} ${b.unit || ""}`);
  res.json({ id });
});
app.delete("/api/trackers/entries/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM tracker_entries WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/custom-trackers", async (req, res) => {
  const user = await getCurrentUser(req);
  const b = req.body;
  if (!b.name?.trim() || !b.unit?.trim()) {
    return res.status(400).json({ error: "Tracker name and unit are required." });
  }
  const id = uid("ctk");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(
    "INSERT INTO custom_trackers (id, user_id, name, unit, daily_target, icon, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(
    id,
    user.id,
    b.name.trim(),
    b.unit.trim(),
    Math.max(1, Number(b.dailyTarget ?? 1)),
    String(b.icon || "sparkles"),
    String(b.color || "#5487FF"),
    now
  );
  await logActivity(user.id, "create", "custom_tracker", id, b.name.trim());
  res.json({ id });
});
app.delete("/api/custom-trackers/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM custom_trackers WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  await db.prepare("DELETE FROM tracker_entries WHERE tracker_key = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/notifications/:id/read", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/notifications/mark-all-read", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(user.id);
  res.json({ ok: true });
});
app.get("/api/analytics", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const today = getTodayInTimezone(settings.timezone || "Asia/Kolkata");
  const days = Math.min(90, Math.max(7, Number(req.query.days ?? 14)));
  const points = buildDateRangeAnalytics({
    endDate: today,
    daysCount: days,
    routines: await getRoutines(user.id),
    routineOccurrences: await getAllRoutineOccurrences(user.id),
    tasks: await getTasks(user.id),
    studySessions: await getStudySessions(user.id),
    workSessions: await getWorkSessions(user.id),
    focusSessions: await getFocusSessions(user.id),
    habits: await getHabits(user.id)
  });
  res.json({ days, endDate: today, points });
});
app.put("/api/settings", async (req, res) => {
  const user = await getCurrentUser(req);
  const updated = await saveSettings(user.id, req.body);
  res.json(updated);
});
app.post("/api/ai/conversations", async (req, res) => {
  const user = await getCurrentUser(req);
  const id = uid("aic");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare("INSERT INTO ai_conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    user.id,
    req.body.title?.trim() || "New Raa's AI Session",
    now,
    now
  );
  res.json({ id });
});
app.get("/api/ai/conversations/:id/messages", async (req, res) => {
  res.json(await getAiMessages(req.params.id));
});
app.delete("/api/ai/conversations/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await db.prepare("DELETE FROM ai_conversations WHERE id = ? AND user_id = ?").run(req.params.id, user.id);
  res.json({ ok: true });
});
app.post("/api/ai/chat", async (req, res) => {
  const user = await getCurrentUser(req);
  const { conversationId, message, requestedModel, highThinking, voiceMode, imageBase64, imageMimeType } = req.body;
  if (!message?.trim() && !imageBase64) {
    return res.status(400).json({ error: "Message or image is required." });
  }
  let convId = conversationId;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  if (!convId) {
    convId = uid("aic");
    await db.prepare("INSERT INTO ai_conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(
      convId,
      user.id,
      (message || "Image Schedule Analysis").slice(0, 46),
      now,
      now
    );
  }
  const prevMessages = (await getAiMessages(convId)).map((m) => ({ role: m.role, content: m.content }));
  const userMsgId = uid("aim");
  await db.prepare(
    "INSERT INTO ai_messages (id, conversation_id, role, content, image_attached, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(userMsgId, convId, "user", message || "[Attached Image]", imageBase64 ? 1 : 0, now);
  try {
    const { runMyDayAiChat: runMyDayAiChat2 } = await loadAi();
    const result = await runMyDayAiChat2({
      userId: user.id,
      history: prevMessages,
      message: message || "",
      requestedModel,
      highThinking,
      voiceMode,
      imageBase64,
      imageMimeType
    });
    const assistantMsgId = uid("aim");
    const respNow = (/* @__PURE__ */ new Date()).toISOString();
    await db.prepare(
      "INSERT INTO ai_messages (id, conversation_id, role, content, model, thinking_used, proposed_actions, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      assistantMsgId,
      convId,
      "assistant",
      result.reply,
      result.modelUsed,
      result.thinkingUsed ? 1 : 0,
      result.proposedActions.length ? JSON.stringify(result.proposedActions) : null,
      respNow
    );
    await db.prepare("UPDATE ai_conversations SET updated_at = ? WHERE id = ?").run(respNow, convId);
    res.json({
      conversationId: convId,
      assistantMessage: {
        id: assistantMsgId,
        conversationId: convId,
        role: "assistant",
        content: result.reply,
        model: result.modelUsed,
        thinkingUsed: result.thinkingUsed,
        proposedActions: result.proposedActions,
        createdAt: respNow
      }
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "AI request failed.";
    res.status(500).json({ error: errMsg, conversationId: convId });
  }
});
app.get("/api/ai/quick-insight", async (req, res) => {
  const user = await getCurrentUser(req);
  try {
    const { generateQuickDashboardInsight: generateQuickDashboardInsight2 } = await loadAi();
    const data = await generateQuickDashboardInsight2(user.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Could not fetch AI insight." });
  }
});
app.get("/api/ai/affirmation", async (req, res) => {
  const user = await getCurrentUser(req);
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  try {
    const { generateDailyAffirmation: generateDailyAffirmation2 } = await loadAi();
    const data = await generateDailyAffirmation2(user.id, forceRefresh);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Could not fetch daily affirmation." });
  }
});
app.post("/api/ai/daily-planner", async (req, res) => {
  const user = await getCurrentUser(req);
  try {
    const { generateAiDailySchedule: generateAiDailySchedule2 } = await loadAi();
    const data = await generateAiDailySchedule2(user.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Could not generate daily plan." });
  }
});
app.post("/api/ai/apply-action", async (req, res) => {
  const user = await getCurrentUser(req);
  const { action, messageId, actionIndex } = req.body;
  if (!action?.type || !action.payload) {
    return res.status(400).json({ error: "Invalid proposed action payload." });
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const today = getTodayInTimezone((await getSettings(user.id)).timezone || "Asia/Kolkata");
  const p = action.payload;
  try {
    let createdType;
    let createdId;
    if (action.type === "create_task") {
      const id = uid("tsk");
      createdType = "task";
      createdId = id;
      await db.prepare(`
        INSERT INTO tasks (id, user_id, title, description, due_date, due_time, category, priority, status, recurrence, reminder_minutes, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Not Started', 'none', 15, '', ?, ?)
      `).run(
        id,
        user.id,
        String(p.title || "New Task"),
        String(p.description || ""),
        String(p.dueDate || today),
        String(p.dueTime || ""),
        String(p.category || "Personal"),
        String(p.priority || "Medium"),
        now,
        now
      );
    } else if (action.type === "create_routine") {
      const id = uid("rtn");
      createdType = "routine";
      createdId = id;
      await db.prepare(`
        INSERT INTO routines (id, user_id, title, description, start_time, end_time, date, category, priority, recurrence, selected_days, reminder_minutes, notes, sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 10, '', 99, ?, ?)
      `).run(
        id,
        user.id,
        String(p.title || "New Routine"),
        String(p.description || ""),
        String(p.startTime || "08:00"),
        String(p.endTime || "08:30"),
        String(p.date || today),
        String(p.category || "Personal"),
        String(p.priority || "Medium"),
        String(p.recurrence || "daily"),
        now,
        now
      );
    } else if (action.type === "reschedule_task") {
      const result = await db.prepare("UPDATE tasks SET due_date = ?, due_time = COALESCE(?, due_time), updated_at = ? WHERE id = ? AND user_id = ?").run(String(p.dueDate || today), p.dueTime ? String(p.dueTime) : null, now, String(p.taskId || ""), user.id);
      if (result.changes === 0) {
        return res.status(404).json({ error: "Target task was not found in database." });
      }
    } else if (action.type === "create_event") {
      const id = uid("evt");
      createdType = "event";
      createdId = id;
      await db.prepare(`
        INSERT INTO calendar_events (id, user_id, title, description, date, start_time, end_time, category, color, location, recurrence, notes, source, created_at, updated_at)
        VALUES (?, ?, ?, '', ?, ?, ?, ?, '#6b9cff', ?, 'none', '', 'local', ?, ?)
      `).run(
        id,
        user.id,
        String(p.title || "New Event"),
        String(p.date || today),
        String(p.startTime || "10:00"),
        String(p.endTime || "11:00"),
        String(p.category || "Personal"),
        String(p.location || ""),
        now,
        now
      );
    } else if (action.type === "create_note") {
      const id = uid("not");
      createdType = "note";
      createdId = id;
      await db.prepare(`
        INSERT INTO notes (id, user_id, title, content, category, tags, pinned, linked_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, '[]', 0, ?, ?, ?)
      `).run(id, user.id, String(p.title || "AI Note"), String(p.content || ""), String(p.category || "Personal"), p.linkedDate ? String(p.linkedDate) : today, now, now);
    } else if (action.type === "update_goal") {
      await db.prepare("UPDATE goals SET progress = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
        Number(p.progress ?? 0),
        now,
        String(p.goalId || ""),
        user.id
      );
    } else if (action.type === "complete_task") {
      const result = await db.prepare("UPDATE tasks SET status = 'Completed', completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(now, now, String(p.taskId || ""), user.id);
      if (result.changes === 0) {
        return res.status(404).json({ error: "Target task was not found in database." });
      }
    } else if (action.type === "create_alarm") {
      const id = uid("alm");
      createdType = "alarm";
      createdId = id;
      await db.prepare(`
        INSERT INTO alarms (id, user_id, title, reminder_note, alarm_type, time, repeat_mode, selected_days, interval_minutes, start_time, end_time, tone, enabled, snooze_minutes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, 1, 5, ?, ?)
      `).run(
        id,
        user.id,
        String(p.title || "Raa's Reminder"),
        String(p.reminderNote || ""),
        String(p.alarmType || "custom"),
        String(p.time || "08:00"),
        String(p.repeatMode || "daily"),
        Number(p.intervalMinutes ?? 60),
        String(p.startTime || p.time || "08:00"),
        String(p.endTime || "21:00"),
        String(p.tone || "crystal"),
        now,
        now
      );
    } else if (action.type === "log_diary") {
      const id = uid("dlg");
      createdType = "diary_log";
      createdId = id;
      await db.prepare(`
        INSERT INTO diary_logs (id, user_id, date, entry_time, title, activity, category, mood, energy, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        user.id,
        String(p.date || today),
        String(p.entryTime || "12:00"),
        String(p.title || ""),
        String(p.activity || p.title || "Logged activity"),
        String(p.category || "Personal"),
        String(p.mood || "Calm"),
        Number(p.energy ?? 4),
        now,
        now
      );
    } else if (action.type === "log_water") {
      const targetDate = String(p.date || today);
      const settings = await getSettings(user.id);
      const tz = settings.timezone || "Asia/Kolkata";
      const timeHHmm = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(/* @__PURE__ */ new Date());
      const amountMl = typeof p.amountMl === "number" && p.amountMl > 0 ? Math.round(p.amountMl) : Math.max(1, Number(p.delta ?? 1)) * 250;
      const wid = uid("wen");
      createdType = "water_entry";
      createdId = wid;
      await db.prepare(
        "INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(wid, user.id, targetDate, timeHHmm, amountMl, "Logged via AI", now);
    } else if (action.type === "navigate_module") {
      const targetMod = String(p.module || "dashboard");
      await logActivity(user.id, "ai_confirmed_action", action.type, messageId || "direct", targetMod);
      return res.json({ ok: true, navigateTo: targetMod });
    }
    if (messageId && typeof actionIndex === "number") {
      const row = await db.prepare("SELECT proposed_actions FROM ai_messages WHERE id = ?").get(messageId);
      if (row?.proposed_actions) {
        const arr = JSON.parse(row.proposed_actions);
        if (arr[actionIndex]) {
          arr[actionIndex].applied = true;
          if (createdType && createdId) {
            arr[actionIndex].payload = { ...arr[actionIndex].payload, createdType, createdId };
          }
          await db.prepare("UPDATE ai_messages SET proposed_actions = ? WHERE id = ?").run(JSON.stringify(arr), messageId);
        }
      }
    }
    await logActivity(user.id, "ai_confirmed_action", action.type, messageId || "direct", JSON.stringify(p));
    res.json({ ok: true, createdType, createdId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database update failed." });
  }
});
app.post("/api/ai/undo-action", async (req, res) => {
  const user = await getCurrentUser(req);
  const { createdType, createdId, messageId, actionIndex } = req.body;
  if (!createdType || !createdId) {
    return res.status(400).json({ error: "createdType and createdId are required to undo." });
  }
  const tableMap = {
    task: "tasks",
    routine: "routines",
    event: "calendar_events",
    note: "notes",
    alarm: "alarms",
    diary_log: "diary_logs",
    water_entry: "water_entries"
  };
  const table = tableMap[createdType];
  if (!table) {
    return res.status(400).json({ error: "Unsupported undo entity type." });
  }
  await db.prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).run(createdId, user.id);
  if (messageId && typeof actionIndex === "number") {
    const row = await db.prepare("SELECT proposed_actions FROM ai_messages WHERE id = ?").get(messageId);
    if (row?.proposed_actions) {
      const arr = JSON.parse(row.proposed_actions);
      if (arr[actionIndex]) {
        arr[actionIndex].applied = false;
        await db.prepare("UPDATE ai_messages SET proposed_actions = ? WHERE id = ?").run(JSON.stringify(arr), messageId);
      }
    }
  }
  await logActivity(user.id, "ai_undo_action", createdType, createdId, "");
  res.json({ ok: true });
});
app.get("/api/handwriting/profiles", async (req, res) => {
  const user = await getCurrentUser(req);
  res.json({ profiles: await getHandwritingProfiles(user.id) });
});
app.post("/api/handwriting/profiles", async (req, res) => {
  const user = await getCurrentUser(req);
  try {
    const profile = await upsertHandwritingProfile(user.id, req.body || {});
    await logActivity(user.id, "save_handwriting_profile", "handwriting_profile", profile.id, profile.name);
    res.json({ profile, profiles: await getHandwritingProfiles(user.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
app.put("/api/handwriting/profiles/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  try {
    const profile = await upsertHandwritingProfile(user.id, { ...req.body || {}, id: req.params.id });
    res.json({ profile, profiles: await getHandwritingProfiles(user.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
app.post("/api/handwriting/profiles/:id/default", async (req, res) => {
  const user = await getCurrentUser(req);
  const profiles = await setDefaultHandwritingProfile(user.id, req.params.id);
  res.json({ profiles });
});
app.delete("/api/handwriting/profiles/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  try {
    await deleteHandwritingProfile(user.id, req.params.id);
    res.json({ ok: true, profiles: await getHandwritingProfiles(user.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
app.get("/api/handwriting/glyphs", async (req, res) => {
  const user = await getCurrentUser(req);
  const profileId = typeof req.query.profileId === "string" ? req.query.profileId : void 0;
  res.json({ glyphs: await getHandwritingGlyphs(user.id, profileId) });
});
app.post("/api/handwriting/glyphs", async (req, res) => {
  const user = await getCurrentUser(req);
  const { profileId, glyphs } = req.body;
  if (!profileId || !Array.isArray(glyphs)) {
    return res.status(400).json({ error: "profileId and glyphs array are required." });
  }
  try {
    const result = await upsertHandwritingGlyphs(
      user.id,
      profileId,
      glyphs
    );
    res.json({ ok: true, ...result, glyphs: await getHandwritingGlyphs(user.id, profileId) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
app.delete("/api/handwriting/glyphs/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await deleteHandwritingGlyph(user.id, req.params.id);
  res.json({ ok: true });
});
app.delete("/api/handwriting/profiles/:id/glyphs", async (req, res) => {
  const user = await getCurrentUser(req);
  await clearHandwritingGlyphsForProfile(user.id, req.params.id);
  res.json({ ok: true, profiles: await getHandwritingProfiles(user.id) });
});
app.get("/api/ai/memories", async (req, res) => {
  const user = await getCurrentUser(req);
  res.json({ memories: await getAiMemories(user.id) });
});
app.post("/api/ai/memories", async (req, res) => {
  const user = await getCurrentUser(req);
  const { content, fact, category } = req.body;
  try {
    const memory = await addAiMemory(user.id, content || fact || "", category);
    res.json({ memory, memories: await getAiMemories(user.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
app.delete("/api/ai/memories/:id", async (req, res) => {
  const user = await getCurrentUser(req);
  await deleteAiMemory(user.id, req.params.id);
  res.json({ ok: true, memories: await getAiMemories(user.id) });
});
app.get("/api/ai/hf/models", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const query = typeof req.query.q === "string" ? req.query.q : "";
  const category = typeof req.query.category === "string" ? req.query.category : "all";
  const discovered = await discoverHuggingFaceModels({ query, category });
  res.json({
    status: getAiProviderStatus(settings.hfModelId),
    ...discovered
  });
});
app.post("/api/ai/hf/test", async (req, res) => {
  await getCurrentUser(req);
  const { modelId } = req.body;
  if (!modelId?.trim()) {
    return res.status(400).json({ error: "modelId is required" });
  }
  const result = await testHuggingFaceModel(modelId.trim());
  res.json(result);
});
app.get("/api/documents/verifications", async (req, res) => {
  const user = await getCurrentUser(req);
  res.json({ verifications: await listDocumentVerifications(user.id) });
});
app.post("/api/documents/verifications", async (req, res) => {
  const user = await getCurrentUser(req);
  const { preparedBy, title, content, disclosure } = req.body;
  const record = await issueDocumentVerification(user.id, {
    preparedBy: preparedBy || user.name || "Raa",
    title: title || "Personal Handwritten Document",
    content: content || "",
    disclosure
  });
  res.json({ record, verifications: await listDocumentVerifications(user.id) });
});
app.get("/api/documents/verify/:docId", async (req, res) => {
  const docId = req.params.docId || "";
  const content = typeof req.query.content === "string" ? req.query.content : void 0;
  const out = await verifyDocumentRecord(docId, content);
  if (!out.found) {
    return res.status(404).json({ found: false, error: "Document ID not found or never registered." });
  }
  res.json(out);
});
app.post("/api/documents/:docId/revoke", async (req, res) => {
  const user = await getCurrentUser(req);
  const docId = req.params.docId || "";
  const revoked = await revokeDocumentVerification(user.id, docId);
  if (!revoked) {
    return res.status(404).json({ ok: false, error: "Document ID not found for this user." });
  }
  res.json({ ok: true, verifications: await listDocumentVerifications(user.id) });
});
app.post("/api/ai/journal-assist", async (req, res) => {
  const user = await getCurrentUser(req);
  const settings = await getSettings(user.id);
  const { text, action, languageHint, targetLanguage } = req.body;
  const out = await assistJournalText({
    text: text || "",
    action: action || "cleanup_preserve_meaning",
    languageHint,
    targetLanguage,
    hfModelId: settings.hfModelId
  });
  res.json(out);
});
app.post("/api/ai/note-assist", async (req, res) => {
  await getCurrentUser(req);
  const { title, content, action } = req.body;
  const out = await assistNoteContent({ title: title || "", content: content || "", action: action || "summarize" });
  res.json(out);
});
app.post("/api/handwriting/recognize-photo", async (req, res) => {
  await getCurrentUser(req);
  const { imageBase64, imageMimeType, languageHint } = req.body;
  const check = validateBase64ImagePayload(imageBase64 || "");
  if (!check.ok) {
    return res.status(400).json({ error: check.error });
  }
  const out = await analyzeHandwritingPhoto({
    imageBase64: check.base64,
    imageMimeType: imageMimeType || check.mimeType,
    languageHint
  });
  res.json(out);
});
app.get("/api/exports", async (req, res) => {
  const user = await getCurrentUser(req);
  res.json({ exports: await getExportHistory(user.id) });
});
app.post("/api/exports", async (req, res) => {
  const user = await getCurrentUser(req);
  const { exportType, filename, format, entryCount } = req.body;
  const item = await logExportHistory(user.id, {
    exportType: exportType || "journal",
    filename: filename || `mydayos-export.${format || "pdf"}`,
    format: format || "pdf",
    entryCount
  });
  res.json({ item, exports: await getExportHistory(user.id) });
});
app.get("/api/backup/export", async (req, res) => {
  const user = await getCurrentUser(req);
  const full = await exportFullUserBackup(user.id);
  const payload = {
    app: "Raa's Diary \u2014 MY DAY OS",
    user: { id: user.id, name: user.name, email: user.email },
    ...full
  };
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="mydayos-backup-${getTodayInTimezone("Asia/Kolkata")}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});
app.post("/api/backup/restore", async (req, res) => {
  const user = await getCurrentUser(req);
  try {
    const result = await restoreFullUserBackup(user.id, req.body?.backup ?? req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
app.post("/api/workspace/reset", async (req, res) => {
  const user = await getCurrentUser(req);
  const { confirmText } = req.body;
  if (confirmText !== "RESET MY DATA") {
    return res.status(400).json({ error: "Type RESET MY DATA to confirm workspace reset." });
  }
  const result = await resetUserWorkspace(user.id);
  res.json(result);
});
app.post("/api/backup/snapshot", async (req, res) => {
  const user = await getCurrentUser(req);
  const filename = await createSqliteBackupSnapshot();
  await logActivity(user.id, "snapshot_backup", "database", filename, "");
  res.json({ ok: true, filename });
});
function startServer() {
  const PORT = Number(process.env.PORT) || 3e3;
  let viteInstance = null;
  if (process.env.NODE_ENV !== "production") {
    const vitePromise = import("vite").then(
      ({ createServer: createViteServer }) => createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        appType: "spa",
        plugins: [
          {
            name: "disable-hmr-websocket-client",
            enforce: "post",
            transform(code, id) {
              const normalizedId = id.replace(/\\/g, "/");
              if (normalizedId.endsWith("/vite/dist/client/client.mjs") || normalizedId.endsWith("/vite/dist/client/bundledDevClient.mjs")) {
                const startMarker = "const transport = normalizeModuleRunnerTransport(";
                const endMarker = "let willUnload = false;";
                const startIdx = code.indexOf(startMarker);
                const endIdx = code.indexOf(endMarker);
                if (startIdx !== -1 && endIdx > startIdx) {
                  return code.slice(0, startIdx) + `const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });
` + code.slice(endIdx);
                }
              }
            }
          }
        ]
      })
    ).then((vite) => {
      viteInstance = vite;
      return vite;
    }).catch((err) => {
      console.error("Failed to initialize Vite dev middleware:", err);
      throw err;
    });
    app.use(async (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        return next();
      }
      try {
        const vite = viteInstance ?? await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = process.env.MYDAYOS_DIST_DIR ? path3.resolve(process.env.MYDAYOS_DIST_DIR) : path3.resolve(process.cwd(), "dist");
    if (fs3.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            const base = path3.basename(filePath);
            if (base === "index.html" || base === "sw.js" || base === "registerSW.js" || base === "manifest.webmanifest") {
              res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
            }
          }
        })
      );
      app.get("*", async (req, res) => {
        if (req.path.startsWith("/assets/") || req.path.startsWith("/api/") || /\.[a-z0-9]+$/i.test(req.path)) {
          return res.status(404).end();
        }
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        res.sendFile(path3.join(distPath, "index.html"));
      });
    }
  }
  const bindHost = process.env.BIND_HOST || "0.0.0.0";
  const httpServer = app.listen(PORT, bindHost, () => {
    console.log(`Raa's Diary server running on http://${bindHost}:${PORT}`);
  });
  httpServer.on("error", (err) => {
    console.error("HTTP server failed to bind port:", err);
    process.exit(1);
  });
  const shutdown = async () => {
    try {
      if (viteInstance) await viteInstance.close();
    } catch {
    }
    try {
      await db.close();
    } catch {
    }
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}
if (!process.env.VERCEL) {
  initDatabase().then(() => startServer()).catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
}

// server/vercelHandler.ts
init_db();
async function handler(req, res) {
  try {
    await initDatabase();
    return app(req, res);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Serverless startup failed."
    });
  }
}
export {
  handler as default
};
