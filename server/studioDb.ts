import {
  db,
  uid,
  createSqliteBackupSnapshot,
  getSettings,
  saveSettings,
  getRoutines,
  getAllRoutineOccurrences,
  getTasks,
  getCalendarEvents,
  getGoals,
  getHabits,
  getStudySubjects,
  getStudySessions,
  getWorkProjects,
  getWorkSessions,
  getFocusSessions,
  getNotes,
  getJournalEntries,
  getAlarms,
  getDiaryLogs,
  getWaterEntries,
  getTrackerEntries,
  getCustomTrackers,
  getNotifications,
  logActivity,
} from './db';
import type {
  AiMemoryItem,
  AppSettings,
  ExportHistoryItem,
  HandwritingGlyphDB,
  HandwritingProfileRecord,
} from '../src/types';
import { validateBackupPayloadStructure } from '../src/utils/studioValidation';

export async function getHandwritingProfiles(userId: string):Promise<HandwritingProfileRecord[]> {
  const rows = await db
    .prepare('SELECT * FROM handwriting_profiles WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC')
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    language: (String(r.language || 'mixed') as HandwritingProfileRecord['language']),
    generationStatus: (String(r.generation_status || 'draft') as HandwritingProfileRecord['generationStatus']),
    inkColor: String(r.ink_color || '#1b3b72'),
    slantDeg: Number(r.slant_deg ?? -1.5),
    letterSpacing: Number(r.letter_spacing ?? 0),
    lineScale: Number(r.line_scale ?? 1.0),
    paperStyle: String(r.paper_style || 'classic-ruled'),
    pageSize: (String(r.page_size || 'a4') as HandwritingProfileRecord['pageSize']),
    orientation: (String(r.orientation || 'portrait') as HandwritingProfileRecord['orientation']),
    marginMm: Number(r.margin_mm ?? 18),
    fontSize: Number(r.font_size ?? 24),
    showPageNumbers: Boolean(r.show_page_numbers ?? 1),
    showDateHeader: Boolean(r.show_date_header ?? 1),
    thumbUrl: String(r.thumb_url || ''),
    sampleImages: (() => {
      try {
        return JSON.parse(String(r.sample_images_json || '[]'));
      } catch {
        return [];
      }
    })(),
    glyphCount: Number(r.glyph_count ?? 0),
    version: Number(r.version ?? 1),
    isDefault: Boolean(r.is_default),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function upsertHandwritingProfile(
  userId: string,
  input: Partial<HandwritingProfileRecord> & { id?: string }
):Promise<HandwritingProfileRecord> {
  const now = new Date().toISOString();
  const existing = input.id
    ? (await db
        .prepare('SELECT * FROM handwriting_profiles WHERE id = ? AND user_id = ?')
        .get(input.id, userId) as Record<string, unknown> | undefined)
    : undefined;

  const id = existing ? String(existing.id) : input.id || uid('hwp');
  const existingTotal = (
    await db.prepare('SELECT COUNT(*) as c FROM handwriting_profiles WHERE user_id = ?').get(userId) as { c: number }
  ).c;

  const isDefault =
    input.isDefault !== undefined
      ? input.isDefault
      : existing
      ? Boolean(existing.is_default)
      : existingTotal === 0;

  if (isDefault) {
    await db.prepare('UPDATE handwriting_profiles SET is_default = 0 WHERE user_id = ?').run(userId);
  }

  const name = (input.name ?? (existing ? String(existing.name) : "Raa's Natural Hand")).trim() || 'My Handwriting';
  const language = input.language ?? ((existing ? String(existing.language) : 'mixed') as HandwritingProfileRecord['language']);
  const inkColor = input.inkColor ?? (existing ? String(existing.ink_color) : '#1b3b72');
  const slantDeg = Number(input.slantDeg ?? (existing ? existing.slant_deg : -1.5));
  const letterSpacing = Number(input.letterSpacing ?? (existing ? existing.letter_spacing : 0));
  const lineScale = Number(input.lineScale ?? (existing ? existing.line_scale : 1.0));
  const paperStyle = input.paperStyle ?? (existing ? String(existing.paper_style) : 'classic-ruled');
  const pageSize = input.pageSize ?? ((existing ? String(existing.page_size) : 'a4') as HandwritingProfileRecord['pageSize']);
  const orientation = input.orientation ?? ((existing ? String(existing.orientation) : 'portrait') as HandwritingProfileRecord['orientation']);
  const marginMm = Number(input.marginMm ?? (existing ? existing.margin_mm : 18));
  const fontSize = Number(input.fontSize ?? (existing ? existing.font_size : 24));
  const showPageNumbers = input.showPageNumbers !== undefined ? input.showPageNumbers : existing ? Boolean(existing.show_page_numbers) : true;
  const showDateHeader = input.showDateHeader !== undefined ? input.showDateHeader : existing ? Boolean(existing.show_date_header) : true;
  const thumbUrl = input.thumbUrl ?? (existing ? String(existing.thumb_url) : '');
  const sampleImages =
    input.sampleImages ??
    (existing
      ? (() => {
          try {
            return JSON.parse(String(existing.sample_images_json || '[]'));
          } catch {
            return [];
          }
        })()
      : []);

  const glyphCountRow = await db
    .prepare('SELECT COUNT(DISTINCT char) as c FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ?')
    .get(userId, id) as { c: number } | undefined;
  const glyphCount = Number(input.glyphCount ?? glyphCountRow?.c ?? (existing ? existing.glyph_count : 0));
  const generationStatus: HandwritingProfileRecord['generationStatus'] =
    input.generationStatus ??
    (glyphCount > 0 ? 'hybrid_active' : sampleImages.length > 0 ? 'samples_ready' : 'draft');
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

  return (await getHandwritingProfiles(userId)).find((p) => p.id === id)!;
}

export async function setDefaultHandwritingProfile(userId: string, profileId: string):Promise<HandwritingProfileRecord[]> {
  await db.prepare('UPDATE handwriting_profiles SET is_default = 0 WHERE user_id = ?').run(userId);
  await db.prepare('UPDATE handwriting_profiles SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?').run(
    new Date().toISOString(),
    profileId,
    userId
  );
  await saveSettings(userId, { defaultHandwritingProfileId: profileId });
  return await getHandwritingProfiles(userId);
}

export async function deleteHandwritingProfile(userId: string, profileId: string):Promise<void> {
  const existing = await getHandwritingProfiles(userId);
  if (existing.length <= 1) {
    throw new Error('At least one handwriting profile must remain.');
  }
  await db.prepare('DELETE FROM handwriting_glyphs WHERE profile_id = ? AND user_id = ?').run(profileId, userId);
  await db.prepare('DELETE FROM handwriting_profiles WHERE id = ? AND user_id = ?').run(profileId, userId);
  const remaining = await getHandwritingProfiles(userId);
  if (remaining.length > 0 && !remaining.some((p) => p.isDefault)) {
    await setDefaultHandwritingProfile(userId, remaining[0].id);
  }
}

export async function getHandwritingGlyphs(userId: string, profileId?: string):Promise<HandwritingGlyphDB[]> {
  const rows = profileId
    ? (await db
        .prepare('SELECT * FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ? ORDER BY char ASC')
        .all(userId, profileId) as Array<Record<string, unknown>>)
    : (await db
        .prepare('SELECT * FROM handwriting_glyphs WHERE user_id = ? ORDER BY updated_at ASC')
        .all(userId) as Array<Record<string, unknown>>);

  return rows.map((g) => ({
    id: String(g.id),
    userId: String(g.user_id),
    profileId: String(g.profile_id),
    char: String(g.char),
    dataUrl: String(g.data_url),
    aspect: Number(g.aspect ?? 0.72),
    source: (String(g.source || 'draw') as HandwritingGlyphDB['source']),
    updatedAt: String(g.updated_at),
  }));
}

export async function upsertHandwritingGlyphs(
  userId: string,
  profileId: string,
  glyphs: Array<{
    char: string;
    dataUrl: string;
    aspect?: number;
    source?: 'draw' | 'photo';
  }>
): Promise<{ saved: number; uniqueChars: number }> {
  const profile = await db
    .prepare('SELECT id FROM handwriting_profiles WHERE id = ? AND user_id = ?')
    .get(profileId, userId) as { id: string } | undefined;
  if (!profile) {
    throw new Error('Handwriting profile not found.');
  }

  const now = new Date().toISOString();
  const findExisting = db.prepare(
    'SELECT id FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ? AND char = ?'
  );
  const updateStmt = db.prepare(
    'UPDATE handwriting_glyphs SET data_url = ?, aspect = ?, source = ?, updated_at = ? WHERE id = ?'
  );
  const insertStmt = db.prepare(`
    INSERT INTO handwriting_glyphs (id, user_id, profile_id, char, data_url, aspect, source, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  await db.exec('BEGIN TRANSACTION');
  try {
    for (const g of glyphs) {
      if (!g.char || !g.dataUrl) continue;
      const src: 'draw' | 'photo' = g.source === 'photo' ? 'photo' : 'draw';
      const existing = await findExisting.get(userId, profileId, g.char) as { id: string } | undefined;
      if (existing) {
        await updateStmt.run(g.dataUrl, Number(g.aspect ?? 0.72), src, now, existing.id);
      } else {
        await insertStmt.run(uid('hwg'), userId, profileId, g.char, g.dataUrl, Number(g.aspect ?? 0.72), src, now);
      }
    }

    const cnt = (
      await db
        .prepare('SELECT COUNT(DISTINCT char) as c FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ?')
        .get(userId, profileId) as { c: number }
    ).c;

    await db.prepare(
      "UPDATE handwriting_profiles SET glyph_count = ?, generation_status = CASE WHEN ? > 0 THEN 'hybrid_active' ELSE generation_status END, updated_at = ? WHERE id = ? AND user_id = ?"
    ).run(cnt, cnt, now, profileId, userId);

    await db.exec('COMMIT');
    return { saved: glyphs.length, uniqueChars: cnt };
  } catch (err) {
    await db.exec('ROLLBACK');
    throw err;
  }
}

export async function deleteHandwritingGlyph(userId: string, glyphId: string):Promise<void> {
  const row = await db
    .prepare('SELECT profile_id FROM handwriting_glyphs WHERE id = ? AND user_id = ?')
    .get(glyphId, userId) as { profile_id: string } | undefined;
  await db.prepare('DELETE FROM handwriting_glyphs WHERE id = ? AND user_id = ?').run(glyphId, userId);
  if (row) {
    const cnt = (
      await db
        .prepare('SELECT COUNT(DISTINCT char) as c FROM handwriting_glyphs WHERE user_id = ? AND profile_id = ?')
        .get(userId, row.profile_id) as { c: number }
    ).c;
    await db.prepare('UPDATE handwriting_profiles SET glyph_count = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
      cnt,
      new Date().toISOString(),
      row.profile_id,
      userId
    );
  }
}

export async function clearHandwritingGlyphsForProfile(userId: string, profileId: string):Promise<void> {
  await db.prepare('DELETE FROM handwriting_glyphs WHERE profile_id = ? AND user_id = ?').run(profileId, userId);
  await db.prepare(
    "UPDATE handwriting_profiles SET glyph_count = 0, generation_status = 'draft', updated_at = ? WHERE id = ? AND user_id = ?"
  ).run(new Date().toISOString(), profileId, userId);
}

export async function getAiMemories(userId: string):Promise<AiMemoryItem[]> {
  const rows = await db
    .prepare('SELECT * FROM ai_memories WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((m) => ({
    id: String(m.id),
    userId: String(m.user_id),
    content: String(m.content),
    category: String(m.category || 'Personal'),
    createdAt: String(m.created_at),
  }));
}

export async function addAiMemory(userId: string, content: string, category = 'Personal'):Promise<AiMemoryItem> {
  const clean = content.trim();
  if (!clean) {
    throw new Error('Memory text cannot be empty.');
  }
  const id = uid('mem');
  const now = new Date().toISOString();
  await db.prepare('INSERT INTO ai_memories (id, user_id, content, category, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    userId,
    clean,
    category.trim() || 'Personal',
    now
  );
  return { id, userId, content: clean, category: category.trim() || 'Personal', createdAt: now };
}

export async function deleteAiMemory(userId: string, memoryId: string):Promise<void> {
  await db.prepare('DELETE FROM ai_memories WHERE id = ? AND user_id = ?').run(memoryId, userId);
}

export async function getExportHistory(userId: string):Promise<ExportHistoryItem[]> {
  const rows = await db
    .prepare('SELECT * FROM export_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((e) => ({
    id: String(e.id),
    userId: String(e.user_id),
    exportType: String(e.export_type || 'journal'),
    filename: String(e.filename || ''),
    format: (String(e.format || 'pdf') as ExportHistoryItem['format']),
    entryCount: Number(e.entry_count ?? 1),
    createdAt: String(e.created_at),
  }));
}

export async function logExportHistory(
  userId: string,
  input: {
    exportType: string;
    filename: string;
    format: ExportHistoryItem['format'];
    entryCount?: number;
  }
):Promise<ExportHistoryItem> {
  const id = uid('exp');
  const now = new Date().toISOString();
  await db.prepare(
    'INSERT INTO export_history (id, user_id, export_type, filename, format, entry_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    userId,
    input.exportType || 'journal',
    input.filename || `mydayos-export.${input.format || 'pdf'}`,
    input.format || 'pdf',
    Number(input.entryCount ?? 1),
    now
  );
  return {
    id,
    userId,
    exportType: input.exportType || 'journal',
    filename: input.filename || `mydayos-export.${input.format || 'pdf'}`,
    format: input.format || 'pdf',
    entryCount: Number(input.entryCount ?? 1),
    createdAt: now,
  };
}

export async function exportFullUserBackup(userId: string) {
  return {
    version: 'mydayos-backup-v2',
    exportedAt: new Date().toISOString(),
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
    exportHistory: await getExportHistory(userId),
  };
}

export async function restoreFullUserBackup(userId: string, rawPayload: unknown) {
  const check = validateBackupPayloadStructure(rawPayload);
  if (!check.valid) {
    throw new Error(check.reason || 'Invalid backup JSON.');
  }
  const payload = rawPayload as Record<string, unknown>;

  const safetySnapshot = await createSqliteBackupSnapshot();
  const now = new Date().toISOString();

  await db.exec('BEGIN TRANSACTION');
  try {
    await db.prepare('DELETE FROM subtasks WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
    await db.prepare('DELETE FROM milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)').run(userId);
    const simpleTables = [
      'routine_occurrences',
      'routines',
      'tasks',
      'calendar_events',
      'goals',
      'habit_entries',
      'habits',
      'study_sessions',
      'study_subjects',
      'work_sessions',
      'work_projects',
      'focus_sessions',
      'notes',
      'journal_entries',
      'diary_logs',
      'alarms',
      'water_entries',
      'water_logs',
      'tracker_entries',
      'custom_trackers',
      'notifications',
      'handwriting_glyphs',
      'handwriting_profiles',
      'ai_memories',
      'export_history',
    ];
    for (const tbl of simpleTables) {
      await db.prepare(`DELETE FROM ${tbl} WHERE user_id = ?`).run(userId);
    }

    if (payload.settings && typeof payload.settings === 'object') {
      await saveSettings(userId, payload.settings as Partial<AppSettings>);
    }

    const arr = (key: string, fallbackKey?: string): Array<Record<string, unknown>> =>
      Array.isArray(payload[key])
        ? (payload[key] as Array<Record<string, unknown>>)
        : fallbackKey && Array.isArray(payload[fallbackKey])
        ? (payload[fallbackKey] as Array<Record<string, unknown>>)
        : [];

    const insRoutine = db.prepare(`
      INSERT INTO routines (id, user_id, title, description, start_time, end_time, date, end_date, category, priority, recurrence, selected_days, reminder_minutes, notes, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of arr('routines')) {
      insRoutine.run(
        String(r.id || uid('rtn')),
        userId,
        String(r.title || 'Routine'),
        String(r.description || ''),
        String(r.startTime || '08:00'),
        String(r.endTime || '08:30'),
        String(r.date || now.slice(0, 10)),
        r.endDate ? String(r.endDate) : null,
        String(r.category || 'Personal'),
        String(r.priority || 'Medium'),
        String(r.recurrence || 'daily'),
        JSON.stringify(r.selectedDays || []),
        Number(r.reminderMinutes ?? 10),
        String(r.notes || ''),
        Number(r.sortOrder ?? 0),
        String(r.createdAt || now),
        String(r.updatedAt || now)
      );
    }

    const insOcc = db.prepare(`
      INSERT INTO routine_occurrences (id, user_id, routine_id, date, status, completed_at, skipped_reason, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const o of arr('routineOccurrences')) {
      insOcc.run(
        String(o.id || uid('occ')),
        userId,
        String(o.routineId || ''),
        String(o.date || now.slice(0, 10)),
        String(o.status || 'pending'),
        o.completedAt ? String(o.completedAt) : null,
        o.skippedReason ? String(o.skippedReason) : null,
        String(o.notes || ''),
        String(o.updatedAt || now)
      );
    }

    const insTask = db.prepare(`
      INSERT INTO tasks (id, user_id, title, description, due_date, due_time, category, priority, status, recurrence, reminder_minutes, notes, completed_at, skipped_reason, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insSub = db.prepare('INSERT INTO subtasks (id, task_id, title, completed) VALUES (?, ?, ?, ?)');
    for (const t of arr('tasks')) {
      const tid = String(t.id || uid('tsk'));
      insTask.run(
        tid,
        userId,
        String(t.title || 'Task'),
        String(t.description || ''),
        String(t.dueDate || now.slice(0, 10)),
        String(t.dueTime || ''),
        String(t.category || 'Personal'),
        String(t.priority || 'Medium'),
        String(t.status || 'Not Started'),
        String(t.recurrence || 'none'),
        Number(t.reminderMinutes ?? 0),
        String(t.notes || ''),
        t.completedAt ? String(t.completedAt) : null,
        t.skippedReason ? String(t.skippedReason) : null,
        String(t.createdAt || now),
        String(t.updatedAt || now)
      );
      if (Array.isArray(t.subtasks)) {
        for (const s of t.subtasks as Array<Record<string, unknown>>) {
          insSub.run(String(s.id || uid('sub')), tid, String(s.title || ''), s.completed ? 1 : 0);
        }
      }
    }

    const insEvent = db.prepare(`
      INSERT INTO calendar_events (id, user_id, title, description, date, start_time, end_time, category, color, location, recurrence, notes, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of arr('calendarEvents', 'events')) {
      insEvent.run(
        String(e.id || uid('evt')),
        userId,
        String(e.title || 'Event'),
        String(e.description || ''),
        String(e.date || now.slice(0, 10)),
        String(e.startTime || '09:00'),
        String(e.endTime || '10:00'),
        String(e.category || 'Personal'),
        String(e.color || '#6b9cff'),
        String(e.location || ''),
        String(e.recurrence || 'none'),
        String(e.notes || ''),
        String(e.source || 'local'),
        String(e.createdAt || now),
        String(e.updatedAt || now)
      );
    }

    const insGoal = db.prepare(`
      INSERT INTO goals (id, user_id, title, description, category, start_date, target_date, progress, status, priority, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insMls = db.prepare('INSERT INTO milestones (id, goal_id, title, completed, target_date) VALUES (?, ?, ?, ?, ?)');
    for (const g of arr('goals')) {
      const gid = String(g.id || uid('gol'));
      insGoal.run(
        gid,
        userId,
        String(g.title || 'Goal'),
        String(g.description || ''),
        String(g.category || 'Personal'),
        String(g.startDate || now.slice(0, 10)),
        String(g.targetDate || now.slice(0, 10)),
        Number(g.progress ?? 0),
        String(g.status || 'Active'),
        String(g.priority || 'Medium'),
        String(g.notes || ''),
        String(g.createdAt || now),
        String(g.updatedAt || now)
      );
      if (Array.isArray(g.milestones)) {
        for (const m of g.milestones as Array<Record<string, unknown>>) {
          insMls.run(String(m.id || uid('mls')), gid, String(m.title || ''), m.completed ? 1 : 0, String(m.targetDate || ''));
        }
      }
    }

    const insHabit = db.prepare(
      'INSERT INTO habits (id, user_id, title, category, weekly_target, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const insHbe = db.prepare('INSERT INTO habit_entries (id, user_id, habit_id, date, completed, notes) VALUES (?, ?, ?, ?, ?, ?)');
    for (const h of arr('habits')) {
      const hid = String(h.id || uid('hab'));
      insHabit.run(
        hid,
        userId,
        String(h.title || 'Habit'),
        String(h.category || 'Health'),
        Number(h.weeklyTarget ?? 5),
        String(h.notes || ''),
        String(h.createdAt || now),
        String(h.updatedAt || now)
      );
      if (Array.isArray(h.entries)) {
        for (const he of h.entries as Array<Record<string, unknown>>) {
          insHbe.run(
            String(he.id || uid('hbe')),
            userId,
            hid,
            String(he.date || now.slice(0, 10)),
            he.completed ? 1 : 0,
            String(he.notes || '')
          );
        }
      }
    }

    const insSubj = db.prepare(
      'INSERT INTO study_subjects (id, user_id, name, chapters_total, chapters_completed, next_revision_date, target_hours, notes, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const s of arr('studySubjects')) {
      insSubj.run(
        String(s.id || uid('sub')),
        userId,
        String(s.name || 'Subject'),
        Number(s.chaptersTotal ?? 10),
        Number(s.chaptersCompleted ?? 0),
        String(s.nextRevisionDate || ''),
        Number(s.targetHours ?? 20),
        String(s.notes || ''),
        String(s.color || '#6b9cff'),
        String(s.createdAt || now),
        String(s.updatedAt || now)
      );
    }

    const insStudySess = db.prepare(
      'INSERT INTO study_sessions (id, user_id, subject_id, date, duration_minutes, topic, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const ss of arr('studySessions')) {
      insStudySess.run(
        String(ss.id || uid('sts')),
        userId,
        String(ss.subjectId || ''),
        String(ss.date || now.slice(0, 10)),
        Number(ss.durationMinutes ?? 30),
        String(ss.topic || ''),
        String(ss.notes || ''),
        String(ss.createdAt || now)
      );
    }

    const insWorkProj = db.prepare(
      'INSERT INTO work_projects (id, user_id, title, client_or_team, deadline, priority, status, progress, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const w of arr('workProjects')) {
      insWorkProj.run(
        String(w.id || uid('wrk')),
        userId,
        String(w.title || 'Project'),
        String(w.clientOrTeam || ''),
        String(w.deadline || now.slice(0, 10)),
        String(w.priority || 'Medium'),
        String(w.status || 'Active'),
        Number(w.progress ?? 0),
        String(w.notes || ''),
        String(w.createdAt || now),
        String(w.updatedAt || now)
      );
    }

    const insWorkSess = db.prepare(
      'INSERT INTO work_sessions (id, user_id, project_id, date, duration_minutes, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const ws of arr('workSessions')) {
      insWorkSess.run(
        String(ws.id || uid('wks')),
        userId,
        String(ws.projectId || ''),
        String(ws.date || now.slice(0, 10)),
        Number(ws.durationMinutes ?? 30),
        String(ws.summary || ''),
        String(ws.createdAt || now)
      );
    }

    const insFocus = db.prepare(
      'INSERT INTO focus_sessions (id, user_id, date, mode, planned_minutes, actual_minutes, linked_type, linked_id, linked_title, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const f of arr('focusSessions')) {
      insFocus.run(
        String(f.id || uid('fcs')),
        userId,
        String(f.date || now.slice(0, 10)),
        String(f.mode || 'pomodoro'),
        Number(f.plannedMinutes ?? 25),
        Number(f.actualMinutes ?? 25),
        String(f.linkedType || 'none'),
        String(f.linkedId || ''),
        String(f.linkedTitle || ''),
        String(f.startedAt || now),
        String(f.endedAt || now)
      );
    }

    const insNote = db.prepare(
      'INSERT INTO notes (id, user_id, title, content, category, tags, pinned, archived, linked_date, linked_task_id, linked_goal_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const n of arr('notes')) {
      insNote.run(
        String(n.id || uid('not')),
        userId,
        String(n.title || 'Note'),
        String(n.content || ''),
        String(n.category || 'Personal'),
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
    for (const j of arr('journalEntries', 'journals')) {
      insJournal.run(
        String(j.id || uid('jrn')),
        userId,
        String(j.date || now.slice(0, 10)),
        String(j.title || ''),
        String(j.entryType || 'text'),
        String(j.mood || 'Focused'),
        String(j.reflection || ''),
        String(j.originalTranscript || ''),
        String(j.editedText || ''),
        String(j.handwritingProfileId || ''),
        JSON.stringify(j.tags || []),
        j.archived ? 1 : 0,
        String(j.achievements || ''),
        String(j.gratitude || ''),
        j.locked ? 1 : 0,
        String(j.createdAt || now),
        String(j.updatedAt || now)
      );
    }

    const insDiary = db.prepare(
      'INSERT INTO diary_logs (id, user_id, date, entry_time, title, activity, category, mood, energy, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const d of arr('diaryLogs')) {
      insDiary.run(
        String(d.id || uid('dlg')),
        userId,
        String(d.date || now.slice(0, 10)),
        String(d.entryTime || '09:00'),
        String(d.title || 'Entry'),
        String(d.activity || ''),
        String(d.category || 'Personal'),
        String(d.mood || 'Focused'),
        Number(d.energy ?? 4),
        String(d.createdAt || now),
        String(d.updatedAt || now)
      );
    }

    const insAlarm = db.prepare(
      'INSERT INTO alarms (id, user_id, title, reminder_note, alarm_type, time, repeat_mode, selected_days, interval_minutes, start_time, end_time, tone, enabled, snooze_minutes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const a of arr('alarms')) {
      insAlarm.run(
        String(a.id || uid('alm')),
        userId,
        String(a.title || 'Alarm'),
        String(a.reminderNote || ''),
        String(a.alarmType || 'custom'),
        String(a.time || '07:00'),
        String(a.repeatMode || 'daily'),
        JSON.stringify(a.selectedDays || []),
        Number(a.intervalMinutes ?? 60),
        String(a.startTime || '07:00'),
        String(a.endTime || '22:00'),
        String(a.tone || 'crystal'),
        a.enabled === false ? 0 : 1,
        Number(a.snoozeMinutes ?? 5),
        String(a.createdAt || now),
        String(a.updatedAt || now)
      );
    }

    const insWater = db.prepare(
      'INSERT INTO water_entries (id, user_id, date, time, amount_ml, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const we of arr('waterEntries')) {
      insWater.run(
        String(we.id || uid('wen')),
        userId,
        String(we.date || now.slice(0, 10)),
        String(we.time || '08:00'),
        Number(we.amountMl ?? 250),
        String(we.note || ''),
        String(we.createdAt || now)
      );
    }

    const insTrk = db.prepare(
      'INSERT INTO tracker_entries (id, user_id, tracker_key, date, time, value_number, unit, label, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const te of arr('trackerEntries')) {
      await insTrk.run(
        String(te.id || uid('trk')),
        userId,
        String(te.trackerKey || 'mood'),
        String(te.date || now.slice(0, 10)),
        String(te.time || '09:00'),
        Number(te.valueNumber ?? 0),
        String(te.unit || ''),
        String(te.label || ''),
        String(te.notes || ''),
        String(te.createdAt || now)
      );
    }

    const insCustomTrk = db.prepare(
      'INSERT INTO custom_trackers (id, user_id, name, unit, daily_target, icon, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const ct of arr('customTrackers')) {
      await insCustomTrk.run(
        String(ct.id || uid('ctk')),
        userId,
        String(ct.name || 'Tracker'),
        String(ct.unit || 'count'),
        Number(ct.dailyTarget ?? 1),
        String(ct.icon || 'sparkles'),
        String(ct.color || '#5487FF'),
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
    for (const hp of arr('handwritingProfiles')) {
      await insHwProf.run(
        String(hp.id || uid('hwp')),
        userId,
        String(hp.name || 'My Handwriting'),
        String(hp.language || 'mixed'),
        String(hp.generationStatus || 'draft'),
        hp.isDefault ? 1 : 0,
        String(hp.inkColor || '#1b3b72'),
        Number(hp.slantDeg ?? -1.5),
        Number(hp.letterSpacing ?? 0),
        Number(hp.lineScale ?? 1.0),
        String(hp.paperStyle || 'classic-ruled'),
        String(hp.pageSize || 'a4'),
        String(hp.orientation || 'portrait'),
        Number(hp.marginMm ?? 18),
        Number(hp.fontSize ?? 24),
        hp.showPageNumbers === false ? 0 : 1,
        hp.showDateHeader === false ? 0 : 1,
        String(hp.thumbUrl || ''),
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
    for (const hg of arr('handwritingGlyphs')) {
      await insHwGlyph.run(
        String(hg.id || uid('hwg')),
        userId,
        String(hg.profileId || ''),
        String(hg.char || ''),
        String(hg.dataUrl || ''),
        Number(hg.aspect ?? 0.72),
        hg.source === 'photo' ? 'photo' : 'draw',
        String(hg.updatedAt || now)
      );
    }

    const insMem = db.prepare('INSERT INTO ai_memories (id, user_id, content, category, created_at) VALUES (?, ?, ?, ?, ?)');
    for (const m of arr('aiMemories')) {
      await insMem.run(
        String(m.id || uid('mem')),
        userId,
        String(m.content || m.fact || ''),
        String(m.category || 'Personal'),
        String(m.createdAt || now)
      );
    }

    const profCount = (
      await db.prepare('SELECT COUNT(*) as c FROM handwriting_profiles WHERE user_id = ?').get(userId) as { c: number }
    ).c;
    if (profCount === 0) {
      await upsertHandwritingProfile(userId, { name: "Raa's Natural Hand", isDefault: true });
    }

    await db.exec('COMMIT');
    await logActivity(userId, 'restore', 'backup', userId, 'Restored JSON backup');
    return { ok: true, safetySnapshot };
  } catch (err) {
    await db.exec('ROLLBACK');
    throw err;
  }
}

export async function resetUserWorkspace(userId: string) {
  const safetySnapshot = await createSqliteBackupSnapshot();
  await db.exec('BEGIN TRANSACTION');
  try {
    await db.prepare('DELETE FROM subtasks WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
    await db.prepare('DELETE FROM milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)').run(userId);
    const tables = [
      'routine_occurrences',
      'routines',
      'tasks',
      'calendar_events',
      'goals',
      'habit_entries',
      'habits',
      'study_sessions',
      'study_subjects',
      'work_sessions',
      'work_projects',
      'focus_sessions',
      'notes',
      'journal_entries',
      'diary_logs',
      'alarms',
      'water_entries',
      'water_logs',
      'tracker_entries',
      'custom_trackers',
      'notifications',
      'handwriting_glyphs',
      'handwriting_profiles',
      'ai_memories',
      'export_history',
      'ai_messages',
      'ai_conversations',
    ];
    for (const tbl of tables) {
      if (tbl === 'ai_messages') {
        await db.prepare('DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE user_id = ?)').run(userId);
      } else {
        await db.prepare(`DELETE FROM ${tbl} WHERE user_id = ?`).run(userId);
      }
    }
    await upsertHandwritingProfile(userId, { name: "Raa's Natural Hand", isDefault: true });
    await db.exec('COMMIT');
    await logActivity(userId, 'reset', 'workspace', userId, 'Workspace reset with pre-reset SQLite snapshot');
    return { ok: true, safetySnapshot };
  } catch (err) {
    await db.exec('ROLLBACK');
    throw err;
  }
}
