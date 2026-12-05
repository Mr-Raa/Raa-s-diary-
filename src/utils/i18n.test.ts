import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultVoiceLang,
  getGreetingText,
  getNavLabel,
  isRtlLanguage,
  SUPPORTED_APP_LANGUAGES,
  t,
  VOICE_LANGUAGES,
} from './i18n.ts';

describe('Multilingual i18n helper', () => {
  it('exposes Gujarati, Hindi, English, and global languages with voice mappings', () => {
    const codes = SUPPORTED_APP_LANGUAGES.map((l) => l.value);
    assert.ok(codes.includes('en'));
    assert.ok(codes.includes('gu'));
    assert.ok(codes.includes('hi'));
    assert.ok(codes.includes('mr'));
    assert.ok(codes.includes('ta'));
    assert.ok(codes.includes('bn'));
    assert.ok(codes.includes('es'));
    assert.ok(codes.includes('fr'));
    assert.ok(codes.includes('ar'));
    assert.ok(VOICE_LANGUAGES.length >= 10);
    assert.equal(getDefaultVoiceLang('gu'), 'gu-IN');
    assert.equal(getDefaultVoiceLang('hi'), 'hi-IN');
    assert.equal(getDefaultVoiceLang('fr'), 'fr-FR');
  });

  it('returns localized navigation labels and greetings without empty fallbacks', () => {
    assert.equal(getNavLabel('notes', 'gu', 'mobile'), 'ડાયરી');
    assert.equal(getNavLabel('alarms', 'gu', 'full'), 'એલાર્મ અને પાણી');
    assert.equal(getNavLabel('notes', 'hi', 'mobile'), 'डायरी');
    assert.equal(getNavLabel('dashboard', 'en', 'mobile'), 'Home');

    assert.equal(getGreetingText(8, 'Raa', 'gu'), 'શુભ સવાર, Raa');
    assert.equal(getGreetingText(14, 'Raa', 'gu'), 'શુભ બપોર, Raa');
    assert.equal(getGreetingText(20, 'Raa', 'hi'), 'शुभ संध्या, Raa');
    assert.equal(getGreetingText(9, 'Raa', 'en'), 'Good Morning, Raa');
  });

  it('handles RTL detection cleanly for Arabic vs LTR languages', () => {
    assert.equal(isRtlLanguage('ar'), true);
    assert.equal(isRtlLanguage('gu'), false);
    assert.equal(isRtlLanguage('en'), false);
    assert.equal(t('gu', 'saveDailyDiary'), 'આજની ડાયરી સેવ કરો');
    assert.equal(t('en', 'saveDailyDiary'), 'Save Daily Diary');
  });
});
