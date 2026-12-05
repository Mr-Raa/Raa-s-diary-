import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCanvasLayoutGeometry,
  computeHandwritingCoverage,
  paginateHandwrittenText,
  sanitizePdfFilename,
  wrapHandwritingLines,
} from './handwritingPagination';

test('computeHandwritingCoverage calculates accurate character coverage without inflation', () => {
  const empty = computeHandwritingCoverage([]);
  assert.equal(empty.totalCaptured, 0);
  assert.equal(empty.corePercent, 0);
  assert.equal(empty.hasSignature, false);

  const partial = computeHandwritingCoverage(['A', 'B', 'a', '1', 'અ', '__SIGNATURE__']);
  assert.equal(partial.totalCaptured, 5);
  assert.equal(partial.uppercaseDone, 2);
  assert.equal(partial.lowercaseDone, 1);
  assert.equal(partial.digitsDone, 1);
  assert.equal(partial.gujaratiDone, 1);
  assert.equal(partial.hasSignature, true);
  assert.equal(partial.corePercent, Math.round((4 / 62) * 100));
});

test('paginateHandwrittenText splits long entries cleanly across multiple pages with no clipping', () => {
  const longText = Array.from({ length: 45 }, (_, i) => `Line number ${i + 1} reflecting on daily progress.`).join('\n');
  const pages = paginateHandwrittenText({
    text: longText,
    maxCharsPerLine: 60,
    linesPerPage: 20,
    headerReservedLines: 2,
  });

  assert.equal(pages.length, 3);
  assert.equal(pages[0].length, 18);
  assert.equal(pages[1].length, 20);
  assert.equal(pages[2].length, 7);
});

test('wrapHandwritingLines breaks overly long tokens cleanly and handles Gujarati script', () => {
  const longToken = 'abcdefghijklmnopqrstuvwxyz1234567890';
  const wrapped = wrapHandwritingLines(`${longToken}\nઆજે ખૂબ જ સરસ દિવસ રહ્યો`, 15);
  assert.ok(wrapped.length >= 4);
  assert.ok(wrapped.every((l) => Array.from(l).length <= 15 || l.includes(' ')));
});

test('computeCanvasLayoutGeometry adapts dimensions cleanly for portrait vs landscape', () => {
  const portrait = computeCanvasLayoutGeometry({
    pageSize: 'a4',
    orientation: 'portrait',
    marginMm: 18,
    fontSize: 24,
    lineScale: 1.0,
    showDateHeader: true,
  });
  const landscape = computeCanvasLayoutGeometry({
    pageSize: 'a4',
    orientation: 'landscape',
    marginMm: 18,
    fontSize: 24,
    lineScale: 1.0,
    showDateHeader: true,
  });
  assert.ok(portrait.heightPx > portrait.widthPx);
  assert.ok(landscape.widthPx > landscape.heightPx);
  assert.ok(landscape.maxCharsPerLine > portrait.maxCharsPerLine);
});

test('sanitizePdfFilename creates safe pdf filenames', () => {
  assert.equal(sanitizePdfFilename('  Raa Diary: Nov/27  '), 'Raa-Diary-Nov-27.pdf');
  assert.equal(sanitizePdfFilename('my-book.PDF'), 'my-book.pdf');
  assert.equal(sanitizePdfFilename(''), 'mydayos-journal.pdf');
});
