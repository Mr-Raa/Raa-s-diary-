import test from 'node:test';
import assert from 'node:assert/strict';
import { AMBIENT_SOUND_PRESETS, clampAudioVolume } from './ambientAudio';

test('AMBIENT_SOUND_PRESETS exposes valid offline soundscapes', () => {
  assert.equal(AMBIENT_SOUND_PRESETS.length, 4);
  const ids = AMBIENT_SOUND_PRESETS.map((p) => p.id);
  assert.ok(ids.includes('rain'));
  assert.ok(ids.includes('ocean'));
  assert.ok(ids.includes('focus'));
  assert.ok(ids.includes('breeze'));
});

test('clampAudioVolume bounds input safely between 0 and 1', () => {
  assert.equal(clampAudioVolume(-0.4), 0);
  assert.equal(clampAudioVolume(1.9), 1);
  assert.equal(clampAudioVolume(0.4567), 0.46);
  assert.equal(clampAudioVolume(Number.NaN), 0.35);
});
