import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateHardwareCompatibility,
  filterHfCatalog,
  VERIFIED_HF_MODELS,
} from './hfModels';

test('evaluateHardwareCompatibility flags heavy models as Cloud API Only on 8GB RAM PC', () => {
  const heavy = evaluateHardwareCompatibility(72, 145, 8);
  assert.equal(heavy.localCompatible, false);
  assert.equal(heavy.recommendedRoute, 'free_cloud_api_only');
  assert.match(heavy.badge, /8GB PC/i);
});

test('evaluateHardwareCompatibility marks tiny <=0.6B models safe for 8GB RAM', () => {
  const tiny = evaluateHardwareCompatibility(0.1, 0.8, 8);
  assert.equal(tiny.localCompatible, true);
  assert.equal(tiny.recommendedRoute, 'local_or_api');
});

test('filterHfCatalog filters by Gujarati support/query and category accurately', () => {
  const guj = filterHfCatalog(VERIFIED_HF_MODELS, '', 'gujarati');
  assert.ok(guj.length >= 2);
  assert.ok(guj.every((m) => m.category === 'gujarati'));

  const qwen = filterHfCatalog(VERIFIED_HF_MODELS, 'qwen', 'all');
  assert.ok(qwen.some((m) => m.id.includes('Qwen')));
});
