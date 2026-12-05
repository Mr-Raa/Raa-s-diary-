import test from 'node:test';
import assert from 'node:assert/strict';
import { isStrictAuthRequired, validateBase64ImagePayload } from '../../server/security';

test('isStrictAuthRequired enforces auth for non-localhost production binds', () => {
  assert.equal(isStrictAuthRequired({ NODE_ENV: 'production', BIND_HOST: '0.0.0.0' }), true);
  assert.equal(isStrictAuthRequired({ NODE_ENV: 'production', BIND_HOST: '127.0.0.1' }), false);
  assert.equal(isStrictAuthRequired({ NODE_ENV: 'development', BIND_HOST: '0.0.0.0' }), false);
  assert.equal(isStrictAuthRequired({ REQUIRE_AUTH: 'true', BIND_HOST: '127.0.0.1' }), true);
});

test('validateBase64ImagePayload accepts valid PNG magic bytes and rejects non-images', () => {
  // 16-byte buffer starting with PNG header
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
  const valid = validateBase64ImagePayload(`data:image/png;base64,${pngBytes.toString('base64')}`);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.mimeType, 'image/png');
  }

  const invalid = validateBase64ImagePayload(Buffer.from('<script>alert(1)</script>').toString('base64'));
  assert.equal(invalid.ok, false);
});
