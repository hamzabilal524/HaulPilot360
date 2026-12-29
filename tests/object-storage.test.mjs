import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import {
  getNeonStorageConfig,
  createNeonObjectStorage,
} from '../server/object-storage.ts';

const validEnv = {
  HAULPILOT_STORAGE_PROVIDER: 'neon',
  HAULPILOT360_AWS_ENDPOINT_URL_S3: 'https://storage.example.com',
  HAULPILOT360_AWS_REGION: 'us-east-1',
  HAULPILOT360_AWS_ACCESS_KEY_ID: 'test-access-key',
  HAULPILOT360_AWS_SECRET_ACCESS_KEY: 'test-secret-key',
  HAULPILOT_AWS_BUCKET_NAME: 'haulpilot-files',
};

const validConfig = {
  endpoint: 'https://storage.example.com',
  region: 'us-east-1',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
  bucket: 'haulpilot-files',
};

function makeFakeClient() {
  const calls = [];
  const client = {
    async send(command) {
      calls.push(command);

      if (command instanceof GetObjectCommand) {
        return {
          Body: {
            transformToByteArray: async () => new Uint8Array([1, 2, 3]),
          },
          ContentType: 'application/pdf',
        };
      }

      return {};
    },
  };

  return { client, calls };
}

test('storage provider defaults to local when unset or explicitly local', () => {
  assert.equal(getNeonStorageConfig({}), null);
  assert.equal(
    getNeonStorageConfig({ HAULPILOT_STORAGE_PROVIDER: 'local' }),
    null
  );
});

test('rejects unsupported storage providers', () => {
  assert.throws(
    () => getNeonStorageConfig({ HAULPILOT_STORAGE_PROVIDER: 's3' }),
    /Unsupported object storage provider/
  );
});

test('requires complete and valid Neon storage configuration', () => {
  assert.throws(
    () => getNeonStorageConfig({ ...validEnv, HAULPILOT_AWS_BUCKET_NAME: '' }),
    /configuration is incomplete or invalid/
  );

  assert.throws(
    () => getNeonStorageConfig({
      ...validEnv,
      HAULPILOT360_AWS_ENDPOINT_URL_S3: 'http://storage.example.com',
    }),
    /configuration is incomplete or invalid/
  );
});

test('returns normalized Neon storage configuration', () => {
  const config = getNeonStorageConfig({
    ...validEnv,
    HAULPILOT_STORAGE_PROVIDER: ' NEON ',
  });

  assert.deepEqual(config, validConfig);
});

test('uploads objects with the configured private bucket and content type', async () => {
  const fake = makeFakeClient();
  const storage = createNeonObjectStorage(validConfig, fake.client);

  await storage.put(
    'carriers/carrier-a/documents/doc-123.pdf',
    Buffer.from('pdf-data'),
    'application/pdf'
  );

  assert.equal(fake.calls.length, 1);
  assert.ok(fake.calls[0] instanceof PutObjectCommand);
  assert.equal(fake.calls[0].input.Bucket, 'haulpilot-files');
  assert.equal(
    fake.calls[0].input.Key,
    'carriers/carrier-a/documents/doc-123.pdf'
  );
  assert.equal(fake.calls[0].input.ContentType, 'application/pdf');
  assert.equal(fake.calls[0].input.Body.toString(), 'pdf-data');
});

test('downloads object bytes and content type', async () => {
  const fake = makeFakeClient();
  const storage = createNeonObjectStorage(validConfig, fake.client);

  const result = await storage.get('carriers/carrier-a/documents/doc-123.pdf');

  assert.equal(fake.calls.length, 1);
  assert.ok(fake.calls[0] instanceof GetObjectCommand);
  assert.equal(fake.calls[0].input.Bucket, 'haulpilot-files');
  assert.deepEqual(result.body, Buffer.from([1, 2, 3]));
  assert.equal(result.contentType, 'application/pdf');
});

test('deletes objects from the configured bucket', async () => {
  const fake = makeFakeClient();
  const storage = createNeonObjectStorage(validConfig, fake.client);

  await storage.delete('carriers/carrier-a/documents/doc-123.pdf');

  assert.equal(fake.calls.length, 1);
  assert.ok(fake.calls[0] instanceof DeleteObjectCommand);
  assert.equal(fake.calls[0].input.Bucket, 'haulpilot-files');
  assert.equal(
    fake.calls[0].input.Key,
    'carriers/carrier-a/documents/doc-123.pdf'
  );
});

test('rejects unsafe object keys and empty upload bodies before sending', async () => {
  const fake = makeFakeClient();
  const storage = createNeonObjectStorage(validConfig, fake.client);

  await assert.rejects(
    storage.put('../outside.pdf', Buffer.from('data'), 'application/pdf'),
    /Invalid object storage key/
  );
  await assert.rejects(
    storage.get('/absolute/path.pdf'),
    /Invalid object storage key/
  );
  await assert.rejects(
    storage.delete('carriers//document.pdf'),
    /Invalid object storage key/
  );
  await assert.rejects(
    storage.put('carriers/empty.pdf', Buffer.alloc(0), 'application/pdf'),
    /upload body is invalid/
  );

  assert.equal(fake.calls.length, 0);
});
