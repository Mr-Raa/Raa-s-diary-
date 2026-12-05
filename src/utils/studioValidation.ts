export function redactPrivateJournalForAi<T extends { mood?: string; reflection?: string }>(
  consentGranted: boolean,
  diaryLogs: T[],
  yesterdayJournal: { mood?: string; reflection?: string } | null | undefined
) {
  return {
    aiJournalAccessGranted: Boolean(consentGranted),
    diaryLogsCount: diaryLogs.length,
    diaryLogsToday: consentGranted ? diaryLogs : [],
    journalMood: consentGranted ? yesterdayJournal?.mood || '' : '',
    journalReflection: consentGranted ? yesterdayJournal?.reflection || '' : '',
  };
}

export function validateBackupPayloadStructure(raw: unknown): { valid: boolean; reason?: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, reason: 'Backup payload must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const knownKeys = [
    'routines',
    'tasks',
    'calendarEvents',
    'events',
    'goals',
    'habits',
    'notes',
    'journalEntries',
    'journals',
    'diaryLogs',
    'settings',
  ];
  if (!knownKeys.some((k) => k in obj)) {
    return { valid: false, reason: 'Backup object contains no recognized MY DAY OS collections.' };
  }
  return { valid: true };
}
