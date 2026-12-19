import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

test('GET /api/health returns service status and geminiConfigured flag', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.service, 'tadkatrack');
  assert.equal(typeof data.geminiConfigured, 'boolean');
});

test('POST /api/extract/sales rejects empty payload with 400', async () => {
  const res = await fetch(`${BASE_URL}/api/extract/sales`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.error);
});

test('POST /api/extract/sales rejects oversized text payload with 400', async () => {
  const res = await fetch(`${BASE_URL}/api/extract/sales`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'a'.repeat(2000) }),
  });
  assert.equal(res.status, 400);
});

test('POST /api/extract/bill rejects missing image and non-image MIME types with 400', async () => {
  const resMissing = await fetch(`${BASE_URL}/api/extract/bill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mimeType: 'image/png' }),
  });
  assert.equal(resMissing.status, 400);

  const resBadMime = await fetch(`${BASE_URL}/api/extract/bill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: 'AAAA', mimeType: 'application/pdf' }),
  });
  assert.equal(resBadMime.status, 400);
});

test('POST /api/brief/summarize rejects missing brief body with 400', async () => {
  const res = await fetch(`${BASE_URL}/api/brief/summarize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language: 'english' }),
  });
  assert.equal(res.status, 400);
});
