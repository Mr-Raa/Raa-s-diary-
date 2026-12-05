import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeExportDimensions,
  computeGridCells,
  computeRevealStep,
  detectInkLineBandsAndBoxes,
  deterministicCharJitter,
  findInkTrimBounds,
  formatVoiceTranscriptSmart,
  HANDWRITING_GUIDE_CHARS,
  normalizeBox2dToPixels,
  parseInkColorRgb,
  SIGNATURE_GLYPH_KEY,
  wrapHandwrittenText,
} from './handwritingEngine';

test('computeExportDimensions returns valid layouts for A4, Story 9:16, and Polaroid', () => {
  const a4 = computeExportDimensions('a4');
  assert.equal(a4.width, 960);
  assert.equal(a4.height, 1280);

  const story = computeExportDimensions('story');
  assert.equal(story.width, 1080);
  assert.equal(story.height, 1920);
  assert.ok(story.height > story.width);

  const polaroid = computeExportDimensions('polaroid');
  assert.equal(polaroid.width, 900);
  assert.equal(polaroid.height, 1080);
});

test('findInkTrimBounds extracts exact cropped ink bounds from RGBA pixels', () => {
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Place ink pixels at (3,4) and (7,6)
  rgba[(4 * w + 3) * 4 + 3] = 220;
  rgba[(6 * w + 7) * 4 + 3] = 255;

  const bounds = findInkTrimBounds(rgba, w, h, 20);
  assert.ok(bounds);
  assert.equal(bounds.minX, 1); // 3 - 2 pad
  assert.equal(bounds.minY, 2); // 4 - 2 pad
  assert.equal(bounds.maxX, 9); // 7 + 2 pad
  assert.equal(bounds.maxY, 8); // 6 + 2 pad

  const empty = new Uint8ClampedArray(w * h * 4);
  assert.equal(findInkTrimBounds(empty, w, h, 20), null);
});

test('computeGridCells slices 16 distinct non-overlapping cells matching 4x4 sheet', () => {
  const cells = computeGridCells(800, 800, 4, 4, 0.15);
  assert.equal(cells.length, HANDWRITING_GUIDE_CHARS.length);
  assert.equal(cells[0].x, 30);
  assert.equal(cells[0].w, 140);
  assert.ok(cells[15].x > cells[0].x);
  assert.ok(cells[15].y > cells[0].y);
});

test('formatVoiceTranscriptSmart cleans casing, standalone i, and end punctuation', () => {
  const input = 'today i woke up early  .   i felt clear and focused\nnext sprint starts soon';
  const formatted = formatVoiceTranscriptSmart(input);
  assert.equal(
    formatted,
    'Today I woke up early. I felt clear and focused.\n\nNext sprint starts soon.'
  );
  assert.equal(formatVoiceTranscriptSmart('   '), '');
});

test('deterministicCharJitter and parseInkColorRgb return bounded deterministic outputs', () => {
  const j1 = deterministicCharJitter(7, -4);
  const j2 = deterministicCharJitter(7, -4);
  assert.deepEqual(j1, j2);
  assert.ok(j1.scale >= 0.96 && j1.scale <= 1.04);

  assert.deepEqual(parseInkColorRgb('rgb(18, 45, 110)'), [18, 45, 110]);
  assert.deepEqual(parseInkColorRgb('#0a84ff'), [10, 132, 255]);
});

test('wrapHandwrittenText preserves paragraphs and wraps within char budget', () => {
  const lines = wrapHandwrittenText('Short line\n\nThis is a longer diary sentence to wrap', 16);
  assert.equal(lines[0], 'Short line');
  assert.equal(lines[1], '');
  assert.ok(lines.length >= 4);
});

test('computeRevealStep advances progressive stroke reveal cleanly and defines signature key', () => {
  assert.equal(SIGNATURE_GLYPH_KEY, '__SIGNATURE__');
  assert.equal(computeRevealStep(0, 10, 3), 3);
  assert.equal(computeRevealStep(9, 10, 3), 10);
  assert.equal(computeRevealStep(0, 0, 3), 0);
});

test('normalizeBox2dToPixels clamps Gemini 0..1000 boxes safely', () => {
  const rect = normalizeBox2dToPixels([100, 200, 300, 400], 1000, 500, 4);
  assert.ok(rect);
  assert.equal(rect.x, 196);
  assert.equal(rect.y, 46);
  assert.equal(rect.w, 208);
  assert.equal(rect.h, 108);
  assert.equal(normalizeBox2dToPixels([500, 500, 500, 600], 1000, 500), null);
});

test('detectInkLineBandsAndBoxes isolates separated ink blobs across horizontal lines', () => {
  const w = 100;
  const h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 255;
    rgba[i + 1] = 255;
    rgba[i + 2] = 255;
    rgba[i + 3] = 255;
  }
  const paintBlock = (x1: number, y1: number, x2: number, y2: number) => {
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) {
        const idx = (y * w + x) * 4;
        rgba[idx] = 20;
        rgba[idx + 1] = 30;
        rgba[idx + 2] = 60;
      }
    }
  };
  paintBlock(10, 10, 20, 24);
  paintBlock(36, 10, 48, 24);
  const boxes = detectInkLineBandsAndBoxes(rgba, w, h, 10);
  assert.equal(boxes.length, 2);
  assert.ok(boxes[0].x < boxes[1].x);
});
