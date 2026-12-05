import test from 'node:test';
import assert from 'node:assert/strict';
import { redactPrivateJournalForAi, validateBackupPayloadStructure } from './studioValidation';
import { assistJournalText, assistNoteContent } from '../../server/studioAi';

test('redactPrivateJournalForAi withholds private reflections unless explicit consent is true', () => {
  const sampleLogs = [{ mood: 'Calm', reflection: 'Secret family conversation' }];
  const sampleYesterday = { mood: 'Happy', reflection: 'Private personal thought' };

  const blocked = redactPrivateJournalForAi(false, sampleLogs, sampleYesterday);
  assert.equal(blocked.aiJournalAccessGranted, false);
  assert.equal(blocked.diaryLogsCount, 1);
  assert.deepEqual(blocked.diaryLogsToday, []);
  assert.equal(blocked.journalReflection, '');
  assert.equal(blocked.journalMood, '');

  const allowed = redactPrivateJournalForAi(true, sampleLogs, sampleYesterday);
  assert.equal(allowed.aiJournalAccessGranted, true);
  assert.equal(allowed.diaryLogsToday.length, 1);
  assert.equal(allowed.journalReflection, 'Private personal thought');
});

test('validateBackupPayloadStructure rejects arbitrary or empty JSON safely', () => {
  assert.equal(validateBackupPayloadStructure(null).valid, false);
  assert.equal(validateBackupPayloadStructure([]).valid, false);
  assert.equal(validateBackupPayloadStructure({ hello: 'world' }).valid, false);
  assert.equal(validateBackupPayloadStructure({ tasks: [], notes: [] }).valid, true);
});

test('assistJournalText preserves Gujarati & English meaning in offline cleanup fallback', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  try {
    const cleaned = await assistJournalText({
      text: '  આજે સવારે વહેલા ઉઠીને   અભ્યાસ કર્યો\ni felt calm  ',
      action: 'cleanup_preserve_meaning',
      languageHint: 'gu-IN',
    });
    assert.ok(cleaned.result.includes('આજે સવારે વહેલા ઉઠીને અભ્યાસ કર્યો'));
    assert.ok(cleaned.result.includes('I felt calm.'));
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('assistNoteContent extracts action items cleanly offline', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  try {
    const out = await assistNoteContent({
      title: 'Study Checklist',
      content: '- Finish SQLite WAL review\n- Export multi-page PDF diary',
      action: 'action_items',
    });
    assert.equal(out.tasks?.length, 2);
    assert.equal(out.tasks?.[0], 'Finish SQLite WAL review');
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
