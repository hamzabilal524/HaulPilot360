
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testRoot = fs.mkdtempSync(
  path.join(os.tmpdir(), 'haulpilot-doc-api-')
);

process.env.NODE_ENV = 'test';
process.env.HAULPILOT_TEST_DATA_DIR = testRoot;
process.env.SESSION_SECRET =
  'haulpilot-isolated-api-test-secret-2026-0123456789';
process.env.CRON_SECRET =
  'haulpilot-isolated-cron-test-secret-2026-0123456789';

const [
  { createApp },
  { db, UPLOADS_DIR },
  { signSessionToken },
  { setDocumentStorageFactoryForTests },
  { processPendingDocumentStorageCleanup },
] = await Promise.all([
  import('../server/app.ts'),
  import('../server/db.ts'),
  import('../server/auth.ts'),
  import('../server/routes/operations.ts'),
  import('../server/document-cleanup.ts'),
]);

let activeCloudStorage = null;
setDocumentStorageFactoryForTests(() => activeCloudStorage);

const app = createApp();
const server = app.listen(0);

await new Promise((resolve, reject) => {
  server.once('listening', resolve);
  server.once('error', reject);
});

const address = server.address();
assert.ok(address && typeof address === 'object');

const baseUrl = `http://127.0.0.1:${address.port}`;

function seedCarrier(id) {
  db.prepare(`
    INSERT INTO carriers
      (id, name, email, owner_name, created_at, subscription_status)
    VALUES (?, ?, ?, ?, ?, 'PENDING')
  `).run(
    id,
    `Test Carrier ${id}`,
    `${id}@example.test`,
    'Test Owner',
    new Date().toISOString()
  );
}

function seedUser(id, carrierId, role) {
  db.prepare(`
    INSERT INTO users
      (id, carrier_id, name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, ?, 'test-hash', ?, ?)
  `).run(
    id,
    carrierId,
    `Test ${role}`,
    `${id}@example.test`,
    role,
    new Date().toISOString()
  );
}

seedCarrier('carrier-a');
seedCarrier('carrier-b');

seedUser('owner-a', 'carrier-a', 'OWNER');
seedUser('owner-b', 'carrier-b', 'OWNER');
seedUser('dispatcher-a', 'carrier-a', 'DISPATCHER');
seedUser('super-admin-test', null, 'SUPER_ADMIN');

// Foreign-carrier entities used to verify document ownership isolation.
db.prepare(`
  INSERT INTO drivers
    (id, carrier_id, driver_number, name, status_since, created_at)
  VALUES (?, ?, ?, ?, ?, ?)
`).run('driver-b', 'carrier-b', 'D-B', 'Foreign Driver', 'OFF_DUTY',
  new Date().toISOString());

db.prepare(`
  INSERT INTO trucks
    (id, carrier_id, unit_number, make, model, year, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`).run('truck-b', 'carrier-b', 'T-B', 'Test', 'Truck', 2024,
  new Date().toISOString());

db.prepare(`
  INSERT INTO loads
    (id, carrier_id, load_number, broker_or_shipper, created_date)
  VALUES (?, ?, ?, ?, ?)
`).run('load-b', 'carrier-b', 'L-B', 'Test Broker',
  new Date().toISOString());

const ownerAToken = signSessionToken({
  uid: 'owner-a',
  role: 'OWNER',
  cid: 'carrier-a',
  tv: 1,
});

const ownerBToken = signSessionToken({
  uid: 'owner-b',
  role: 'OWNER',
  cid: 'carrier-b',
  tv: 1,
});

const dispatcherToken = signSessionToken({
  uid: 'dispatcher-a',
  role: 'DISPATCHER',
  cid: 'carrier-a',
  tv: 1,
});

const superAdminToken = signSessionToken({
  uid: 'super-admin-test',
  role: 'SUPER_ADMIN',
  cid: null,
  tv: 1,
});

const pdfBuffer = Buffer.from(
  '%PDF-1.7\nHaulPilot document test fixture\n'
);

let documentId;
let storedFilePath;

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(testRoot, { recursive: true, force: true });
});

test('document API enforces authentication, validation, carrier isolation and deletion', async () => {
  const uploadBody = {
    title: 'Test Permit',
    category: 'PERMIT',
    entityType: 'COMPANY',
    entityId: 'carrier-a',
    documentNumber: 'PERMIT-TEST-001',
    fileBase64: pdfBuffer.toString('base64'),
    fileName: 'permit.pdf',
    mimeType: 'application/pdf',
    verified: true,
  };

  // Unauthenticated upload must be rejected.
  const unauthenticated = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(uploadBody),
  });

  assert.equal(unauthenticated.status, 401);

  // Reject entity IDs belonging to another carrier.
  const foreignEntities = [
    { entityType: 'DRIVER', entityId: 'driver-b' },
    { entityType: 'TRUCK', entityId: 'truck-b' },
    { entityType: 'LOAD', entityId: 'load-b' },
    { entityType: 'COMPANY', entityId: 'carrier-b' },
  ];

  for (const [index, entity] of foreignEntities.entries()) {
    const response = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...uploadBody,
        title: `Foreign Entity Test ${index}`,
        documentNumber: `FOREIGN-${index}`,
        ...entity,
      }),
    });

    assert.equal(response.status, 400);
  }

  const foreignRows = db.prepare(`
    SELECT id FROM documents
    WHERE carrier_id = ? AND document_number LIKE 'FOREIGN-%'
  `).all('carrier-a');

  assert.equal(foreignRows.length, 0);

  // Valid upload.
  const uploadResponse = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ownerAToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(uploadBody),
  });

  assert.equal(uploadResponse.status, 201);

  const uploadResult = await uploadResponse.json();
  assert.ok(uploadResult.id);
  documentId = uploadResult.id;

  const savedDocument = db.prepare(`
    SELECT verified, storage_path
    FROM documents
    WHERE id = ? AND carrier_id = ?
  `).get(documentId, 'carrier-a');

  assert.ok(savedDocument);
  assert.equal(savedDocument.verified, 0);

  storedFilePath = path.resolve(UPLOADS_DIR, savedDocument.storage_path);
  assert.ok(fs.existsSync(storedFilePath));
  assert.ok(
    storedFilePath.startsWith(path.resolve(UPLOADS_DIR) + path.sep)
  );

  // Invalid file signature must be rejected.
  const invalidResponse = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ownerAToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...uploadBody,
      title: 'Invalid File',
      documentNumber: 'INVALID-001',
      fileBase64: Buffer.from('This is not a PDF').toString('base64'),
    }),
  });

  assert.equal(invalidResponse.status, 400);

  const invalidRows = db.prepare(`
    SELECT id FROM documents
    WHERE carrier_id = ? AND document_number = ?
  `).all('carrier-a', 'INVALID-001');

  assert.equal(invalidRows.length, 0);

  // Owner A can download the document.
  const downloadResponse = await fetch(
    `${baseUrl}/api/documents/${documentId}/file`,
    {
      headers: { Authorization: `Bearer ${ownerAToken}` },
    }
  );

  assert.equal(downloadResponse.status, 200);
  assert.equal(
    downloadResponse.headers.get('x-content-type-options'),
    'nosniff'
  );
  assert.equal(
    downloadResponse.headers.get('cache-control'),
    'private, no-store'
  );

  const downloadedBytes = Buffer.from(
    await downloadResponse.arrayBuffer()
  );

  assert.deepEqual(downloadedBytes, pdfBuffer);

  // Owner B cannot access another carrier's document.
  const foreignDownload = await fetch(
    `${baseUrl}/api/documents/${documentId}/file`,
    {
      headers: { Authorization: `Bearer ${ownerBToken}` },
    }
  );

  assert.equal(foreignDownload.status, 404);

  const foreignDelete = await fetch(
    `${baseUrl}/api/documents/${documentId}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerBToken}` },
    }
  );

  assert.equal(foreignDelete.status, 404);

  // Dispatcher cannot delete documents.
  const dispatcherDelete = await fetch(
    `${baseUrl}/api/documents/${documentId}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${dispatcherToken}` },
    }
  );

  assert.equal(dispatcherDelete.status, 403);

  // Owner A can delete their own document.
  const deleteResponse = await fetch(
    `${baseUrl}/api/documents/${documentId}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerAToken}` },
    }
  );

  assert.equal(deleteResponse.status, 200);
  assert.equal(fs.existsSync(storedFilePath), false);

  const deletedRow = db.prepare(`
    SELECT id FROM documents WHERE id = ?
  `).get(documentId);

  assert.equal(deletedRow, undefined);
});


const cloudObjects = new Map();
let failCloudDelete = false;

const fakeCloudStorage = {
  async put(key, body, contentType) {
    cloudObjects.set(key, {
      body: Buffer.from(body),
      contentType,
    });
  },

  async get(key) {
    const stored = cloudObjects.get(key);
    if (!stored) throw new Error('Object not found.');
    return stored;
  },

  async delete(key) {
    if (failCloudDelete) {
      throw new Error('Simulated cloud deletion failure.');
    }
    cloudObjects.delete(key);
  },
};

test('document API uploads, downloads and deletes cloud objects with carrier isolation', async () => {
  activeCloudStorage = fakeCloudStorage;

  const response = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ownerAToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Cloud Permit',
      category: 'PERMIT',
      entityType: 'COMPANY',
      entityId: 'carrier-a',
      documentNumber: 'CLOUD-TEST-001',
      fileBase64: pdfBuffer.toString('base64'),
      fileName: 'cloud-permit.pdf',
      mimeType: 'application/pdf',
    }),
  });

  assert.equal(response.status, 201);
  const result = await response.json();

  const row = db.prepare(
    'SELECT storage_path FROM documents WHERE id = ? AND carrier_id = ?'
  ).get(result.id, 'carrier-a');

  assert.ok(row?.storage_path?.startsWith('neon:'));

  const key = row.storage_path.slice(5);
  assert.ok(cloudObjects.has(key));
  assert.ok(key.startsWith('carriers/carrier-a/documents/'));

  const foreignDownload = await fetch(
    `${baseUrl}/api/documents/${result.id}/file`,
    { headers: { Authorization: `Bearer ${ownerBToken}` } }
  );
  assert.equal(foreignDownload.status, 404);

  const download = await fetch(
    `${baseUrl}/api/documents/${result.id}/file`,
    { headers: { Authorization: `Bearer ${ownerAToken}` } }
  );

  assert.equal(download.status, 200);
  assert.deepEqual(
    Buffer.from(await download.arrayBuffer()),
    pdfBuffer
  );

  const deletion = await fetch(
    `${baseUrl}/api/documents/${result.id}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerAToken}` },
    }
  );

  assert.equal(deletion.status, 200);
  assert.equal(cloudObjects.has(key), false);
  assert.equal(
    db.prepare('SELECT id FROM documents WHERE id = ?').get(result.id),
    undefined
  );
});

test('document cleanup retries failures and isolates carrier queues', async () => {
  activeCloudStorage = fakeCloudStorage;
  failCloudDelete = false;

  const response = await fetch(`${baseUrl}/api/documents`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ownerAToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Cloud Cleanup Failure Test',
      category: 'PERMIT',
      entityType: 'COMPANY',
      entityId: 'carrier-a',
      documentNumber: 'CLOUD-CLEANUP-001',
      fileBase64: pdfBuffer.toString('base64'),
      fileName: 'cleanup-test.pdf',
      mimeType: 'application/pdf',
    }),
  });

  assert.equal(response.status, 201);
  const result = await response.json();

  const row = db.prepare(
    'SELECT storage_path FROM documents WHERE id = ? AND carrier_id = ?'
  ).get(result.id, 'carrier-a');

  assert.ok(row?.storage_path?.startsWith('neon:'));

  const keyA = row.storage_path.slice(5);
  assert.ok(cloudObjects.has(keyA));

  failCloudDelete = true;

  const deletion = await fetch(
    `${baseUrl}/api/documents/${result.id}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerAToken}` },
    }
  );

  failCloudDelete = false;

  assert.equal(deletion.status, 200);
  assert.equal(
    db.prepare('SELECT id FROM documents WHERE id = ?').get(result.id),
    undefined
  );

  assert.equal(cloudObjects.has(keyA), true);

  const queuedA = db.prepare(`
    SELECT carrier_id, storage_key, status, attempts
    FROM document_storage_cleanup
    WHERE storage_key = ?
  `).get(keyA);

  assert.deepEqual({ ...queuedA }, {
    carrier_id: 'carrier-a',
    storage_key: keyA,
    status: 'PENDING',
    attempts: 1,
  });

  const keyB = 'carriers/carrier-b/documents/isolation-test.pdf';

  await fakeCloudStorage.put(keyB, pdfBuffer, 'application/pdf');

  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO document_storage_cleanup (
      id, carrier_id, storage_key, status, attempts,
      next_attempt_at, lease_until, last_error, created_at, updated_at
    ) VALUES (?, ?, ?, 'PENDING', 0, ?, NULL, '', ?, ?)
  `).run(
    'cleanup-carrier-b-test',
    'carrier-b',
    keyB,
    now,
    now,
    now
  );

  const retryResult = await processPendingDocumentStorageCleanup(
    () => fakeCloudStorage,
    {
      limit: 10,
      now: new Date(Date.now() + 2 * 60 * 1000),
      carrierId: 'carrier-a',
    }
  );

  assert.equal(retryResult.processed, 1);
  assert.equal(retryResult.succeeded, 1);
  assert.equal(retryResult.failed, 0);

  assert.equal(cloudObjects.has(keyA), false);

  assert.equal(
    db.prepare(
      'SELECT id FROM document_storage_cleanup WHERE storage_key = ?'
    ).get(keyA),
    undefined
  );

  assert.equal(cloudObjects.has(keyB), true);

  const queuedB = db.prepare(`
    SELECT carrier_id, storage_key, status, attempts
    FROM document_storage_cleanup
    WHERE storage_key = ?
  `).get(keyB);

  assert.deepEqual({ ...queuedB }, {
    carrier_id: 'carrier-b',
    storage_key: keyB,
    status: 'PENDING',
    attempts: 0,
  });
});


test('document cleanup monitoring is restricted to Super Admin and lists queue summary', async () => {
  const url = `${baseUrl}/api/admin/document-storage-cleanup`;

  const anonymous = await fetch(url);
  assert.equal(anonymous.status, 401);

  const owner = await fetch(url, {
    headers: { Authorization: `Bearer ${ownerAToken}` },
  });
  assert.equal(owner.status, 403);

  const dispatcher = await fetch(url, {
    headers: { Authorization: `Bearer ${dispatcherToken}` },
  });
  assert.equal(dispatcher.status, 403);

  const admin = await fetch(url, {
    headers: { Authorization: `Bearer ${superAdminToken}` },
  });

  assert.equal(admin.status, 200);

  const body = await admin.json();
  assert.ok(body.summary);
  assert.equal(typeof body.summary.PENDING, 'number');
  assert.equal(typeof body.summary.PROCESSING, 'number');
  assert.equal(typeof body.summary.FAILED, 'number');
  assert.ok(Array.isArray(body.items));

  const filtered = await fetch(`${url}?status=INVALID`, {
    headers: { Authorization: `Bearer ${superAdminToken}` },
  });
  assert.equal(filtered.status, 400);
});

test('Super Admin can retry failed cleanup with carrier isolation and audit logging', async () => {
  activeCloudStorage = fakeCloudStorage;
  failCloudDelete = false;

  const keyA = 'carriers/carrier-a/documents/admin-retry-test.pdf';
  const keyB = 'carriers/carrier-b/documents/admin-retry-isolation.pdf';
  const now = new Date().toISOString();

  await fakeCloudStorage.put(keyA, pdfBuffer, 'application/pdf');
  await fakeCloudStorage.put(keyB, pdfBuffer, 'application/pdf');

  db.prepare(`
    INSERT INTO document_storage_cleanup (
      id, carrier_id, storage_key, status, attempts,
      next_attempt_at, lease_until, last_error, created_at, updated_at
    ) VALUES (?, ?, ?, 'FAILED', 10, ?, NULL, ?, ?, ?)
  `).run(
    'admin-cleanup-failed-a',
    'carrier-a',
    keyA,
    now,
    'Previous deletion failed.',
    now,
    now
  );

  db.prepare(`
    INSERT INTO document_storage_cleanup (
      id, carrier_id, storage_key, status, attempts,
      next_attempt_at, lease_until, last_error, created_at, updated_at
    ) VALUES (?, ?, ?, 'PENDING', 0, ?, NULL, '', ?, ?)
  `).run(
    'admin-cleanup-pending-b',
    'carrier-b',
    keyB,
    now,
    now,
    now
  );

  const forbidden = await fetch(
    `${baseUrl}/api/admin/document-storage-cleanup/admin-cleanup-failed-a/retry`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerAToken}` },
    }
  );
  assert.equal(forbidden.status, 403);

  const conflict = await fetch(
    `${baseUrl}/api/admin/document-storage-cleanup/admin-cleanup-pending-b/retry`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    }
  );
  assert.equal(conflict.status, 409);

  const retry = await fetch(
    `${baseUrl}/api/admin/document-storage-cleanup/admin-cleanup-failed-a/retry`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    }
  );

  assert.equal(retry.status, 200);
  const result = await retry.json();
  assert.equal(result.ok, true);
  assert.equal(result.result.processed, 1);
  assert.equal(result.result.succeeded, 1);
  assert.equal(result.result.failed, 0);

  assert.equal(cloudObjects.has(keyA), false);
  assert.equal(cloudObjects.has(keyB), true);

  assert.equal(
    db.prepare('SELECT id FROM document_storage_cleanup WHERE id = ?')
      .get('admin-cleanup-failed-a'),
    undefined
  );

  const untouched = db.prepare(`
    SELECT carrier_id, status, attempts
    FROM document_storage_cleanup
    WHERE id = ?
  `).get('admin-cleanup-pending-b');

  assert.deepEqual({ ...untouched }, {
    carrier_id: 'carrier-b',
    status: 'PENDING',
    attempts: 0,
  });

  const audit = db.prepare(`
    SELECT carrier_id, user_id, action, resource_type, resource_id
    FROM audit_logs
    WHERE action = 'DOCUMENT_STORAGE_CLEANUP_RETRIED'
      AND resource_id = ?
  `).get('admin-cleanup-failed-a');

  assert.ok(audit);
  assert.equal(audit.carrier_id, 'carrier-a');
  assert.equal(audit.user_id, 'super-admin-test');
  assert.equal(audit.resource_type, 'DOCUMENT_STORAGE_CLEANUP');
});



test('cron cleanup requires its secret and safely processes due cloud cleanup jobs', async () => {
  activeCloudStorage = null;
  const queueId = 'cron-scheduler-test-job';
  const storageKey = 'carriers/carrier-a/documents/cron-scheduler-test.pdf';
  const past = new Date(Date.now() - 60_000).toISOString();

  db.prepare(`
    INSERT INTO document_storage_cleanup (
      id, carrier_id, storage_key, status, attempts,
      next_attempt_at, lease_until, last_error, created_at, updated_at
    ) VALUES (?, ?, ?, 'PENDING', 0, ?, NULL, '', ?, ?)
  `).run(queueId, 'carrier-a', storageKey, past, past, past);

  const url = `${baseUrl}/api/cron/document-storage-cleanup`;
  const unauthorized = await fetch(url);
  assert.equal(unauthorized.status, 401);

  const wrongSecret = await fetch(url, {
    headers: { Authorization: 'Bearer definitely-the-wrong-cron-secret' },
  });
  assert.equal(wrongSecret.status, 401);

  const unavailable = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  assert.equal(unavailable.status, 503);
  const untouched = db.prepare(
    'SELECT status, attempts FROM document_storage_cleanup WHERE id = ?'
  ).get(queueId);
  assert.equal(untouched.status, 'PENDING');
  assert.equal(untouched.attempts, 0);

  activeCloudStorage = fakeCloudStorage;
  await fakeCloudStorage.put(storageKey, pdfBuffer, 'application/pdf');

  const successful = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  assert.equal(successful.status, 200);
  const payload = await successful.json();
  assert.equal(payload.ok, true);
  assert.ok(payload.result.processed >= 1 && payload.result.processed <= 10);
  assert.ok(payload.result.succeeded >= 1);
  assert.equal(
    db.prepare('SELECT id FROM document_storage_cleanup WHERE id = ?').get(queueId),
    undefined
  );
  assert.equal(cloudObjects.has(storageKey), false);

  const configuredSecret = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  const unconfigured = await fetch(url);
  process.env.CRON_SECRET = configuredSecret;
  assert.equal(unconfigured.status, 503);
});
