import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  MAX_DOCUMENT_BYTES,
  resolveDocumentStoragePath,
  validateDocumentUpload,
} from '../server/document-security.ts';

const fixtures = {
  pdf: { bytes: Buffer.from('%PDF-1.7\nfixture'), mime: 'application/pdf', name: 'permit.pdf' },
  png: { bytes: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), mime: 'image/png', name: 'photo.png' },
  jpeg: { bytes: Buffer.from([0xff, 0xd8, 0xff, 0x00]), mime: 'image/jpeg', name: 'photo.jpeg' },
  webp: { bytes: Buffer.from('RIFFxxxxWEBP'), mime: 'image/webp', name: 'photo.webp' },
};

function upload(fixture, overrides = {}) {
  return validateDocumentUpload({
    fileBase64: fixture.bytes.toString('base64'),
    fileName: fixture.name,
    mimeType: fixture.mime,
    ...overrides,
  });
}

for (const [name, fixture] of Object.entries(fixtures)) {
  test(`accepts a valid ${name.toUpperCase()} signature`, () => {
    const result = upload(fixture);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.mimeType, fixture.mime);
      assert.deepEqual(result.buffer, fixture.bytes);
    }
  });
}

test('rejects an empty or missing file', () => {
  assert.equal(validateDocumentUpload({ fileBase64: '', fileName: 'a.pdf', mimeType: 'application/pdf' }).ok, false);
  assert.equal(validateDocumentUpload({ fileBase64: null, fileName: 'a.pdf', mimeType: 'application/pdf' }).ok, false);
});

test('rejects malformed and non-canonical Base64', () => {
  for (const value of ['%%%!', 'a===', 'YQ', 'YR==']) {
    assert.equal(validateDocumentUpload({ fileBase64: value, fileName: 'a.pdf', mimeType: 'application/pdf' }).ok, false);
  }
});

test('rejects unsupported content and MIME mismatch', () => {
  const result = upload(fixtures.pdf, { mimeType: 'image/png' });
  assert.equal(result.ok, false);
});

test('accepts generic browser MIME using detected content type', () => {
  const result = upload(fixtures.pdf, { mimeType: 'application/octet-stream' });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.mimeType, 'application/pdf');
});

test('rejects a filename extension that does not match the file signature', () => {
  const result = upload(fixtures.pdf, { fileName: 'invoice.png' });
  assert.equal(result.ok, false);
});

test('accepts JPEG .jpg and .jpeg extensions', () => {
  assert.equal(upload(fixtures.jpeg, { fileName: 'photo.jpg' }).ok, true);
  assert.equal(upload(fixtures.jpeg, { fileName: 'photo.jpeg' }).ok, true);
});

test('rejects files larger than 10 MiB', () => {
  const bytes = Buffer.alloc(MAX_DOCUMENT_BYTES + 1, 0x41);
  const result = validateDocumentUpload({
    fileBase64: bytes.toString('base64'),
    fileName: 'large.pdf',
    mimeType: 'application/pdf',
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 413);
});

test('normalizes a valid uploaded filename', () => {
  const result = upload(fixtures.pdf, { fileName: '../../unsafe name?.pdf' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.fileName.includes('/'), false);
    assert.equal(result.fileName.includes('?'), false);
    assert.equal(result.fileName.endsWith('.pdf'), true);
  }
});

test('resolves paths inside the upload directory', () => {
  assert.equal(resolveDocumentStoragePath('/srv/uploads', 'carrier_doc.pdf'), path.resolve('/srv/uploads/carrier_doc.pdf'));
});

test('rejects absolute and traversal storage paths', () => {
  assert.equal(resolveDocumentStoragePath('/srv/uploads', '../secret.txt'), null);
  assert.equal(resolveDocumentStoragePath('/srv/uploads', '/etc/passwd'), null);
  assert.equal(resolveDocumentStoragePath('/srv/uploads', ''), null);
});
