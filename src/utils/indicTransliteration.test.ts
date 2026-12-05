import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isIndicChar,
  segmentGraphemes,
  transliterateCompletedWordOnSpace,
  transliterateRomanToGujarati,
  transliterateRomanToHindi,
} from './indicTransliteration.ts';

describe('Offline Phonetic Indic Transliteration & Grapheme Segmentation', () => {
  it('converts common Gujarati sentences typed on an English QWERTY keyboard', () => {
    const res = transliterateRomanToGujarati('hu aaje savare 6 vage uthyo ane pani pivu che');
    assert.equal(res, 'હું આજે સવારે 6 વાગે ઉઠ્યો અને પાણી પીવું છે');
  });

  it('transliterates general phonetic Gujarati and Hindi words accurately', () => {
    assert.equal(transliterateRomanToGujarati('namaste bharat'), 'નમસ્તે ભરત');
    assert.equal(transliterateRomanToGujarati('gujarati diary'), 'ગુજરાતી ડાયરી');
    assert.equal(transliterateRomanToHindi('namaste dosto aaj ka din accha hai'), 'नमस्ते दोस्तो आज का दिन अच्छा है');
  });

  it('preserves existing Unicode Gujarati/Hindi text and URLs cleanly', () => {
    const mixed = 'હું આજે https://example.com પર kam કરું છું';
    const out = transliterateRomanToGujarati(mixed);
    assert.ok(out.includes('https://example.com'));
    assert.ok(out.includes('હું આજે'));
    assert.ok(out.includes('કામ'));
  });

  it('transliterates the just-completed Roman word on Space in live phonetic typing mode', () => {
    const afterSpace = transliterateCompletedWordOnSpace('હું aaje', 'હું aaje ', 'gu');
    assert.equal(afterSpace, 'હું આજે ');

    const burstType = transliterateCompletedWordOnSpace('', 'hu aaje savare ', 'gu');
    assert.equal(burstType, 'હું આજે સવારે ');

    const keepPrefix = transliterateCompletedWordOnSpace('English title: ', 'English title: hu savare ', 'gu');
    assert.equal(keepPrefix, 'English title: હું સવારે ');

    const stillTyping = transliterateCompletedWordOnSpace('હું aaj', 'હું aaje', 'gu');
    assert.equal(stillTyping, 'હું aaje');
  });

  it('keeps Indic matras and conjuncts grouped as single grapheme clusters', () => {
    const guSegs = segmentGraphemes('હું શ્રી કિરણ');
    assert.deepEqual(guSegs, ['હું', ' ', 'શ્રી', ' ', 'કિ', 'ર', 'ણ']);

    const hiSegs = segmentGraphemes('मेरा प्रणाम');
    assert.deepEqual(hiSegs, ['मे', 'रा', ' ', 'प्र', 'णा', 'म']);

    assert.equal(isIndicChar('ગુ'), true);
    assert.equal(isIndicChar('A'), false);
  });
});
