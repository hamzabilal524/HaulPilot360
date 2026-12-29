import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';

export interface NeonStorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export interface StoredObject {
  body: Buffer;
  contentType?: string;
}

export function getNeonStorageConfig(
  env: NodeJS.ProcessEnv = process.env
): NeonStorageConfig | null {
  const provider = env.HAULPILOT_STORAGE_PROVIDER?.trim().toLowerCase();

  if (!provider || provider === 'local') {
    return null;
  }

  if (provider !== 'neon') {
    throw new Error('Unsupported object storage provider.');
  }

  const endpoint = env.HAULPILOT360_AWS_ENDPOINT_URL_S3?.trim() || '';
  const region = env.HAULPILOT360_AWS_REGION?.trim() || '';
  const accessKeyId = env.HAULPILOT360_AWS_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = env.HAULPILOT360_AWS_SECRET_ACCESS_KEY?.trim() || '';
  const bucket = env.HAULPILOT_AWS_BUCKET_NAME?.trim() || '';

  let parsedEndpoint: URL;

  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    throw new Error('Neon object storage endpoint is invalid.');
  }

  if (
    parsedEndpoint.protocol !== 'https:' ||
    !parsedEndpoint.hostname ||
    !region ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucket ||
    !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)
  ) {
    throw new Error('Neon object storage configuration is incomplete or invalid.');
  }

  return {
    endpoint: parsedEndpoint.origin,
    region,
    accessKeyId,
    secretAccessKey,
    bucket,
  };
}

function validateObjectKey(key: string): void {
  if (
    typeof key !== 'string' ||
    !key ||
    key.length > 900 ||
    key.startsWith('/') ||
    key.includes('\\') ||
    key.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    throw new Error('Invalid object storage key.');
  }
}

export function createNeonObjectStorage(
  config: NeonStorageConfig,
  client?: S3Client
) {
  const s3 = client ?? new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  return {
    async put(key: string, body: Buffer, contentType: string): Promise<void> {
      validateObjectKey(key);

      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw new Error('Object storage upload body is invalid.');
      }

      await s3.send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }));
    },

    async get(key: string): Promise<StoredObject> {
      validateObjectKey(key);

      const result = await s3.send(new GetObjectCommand({
        Bucket: config.bucket,
        Key: key,
      }));

      if (!result.Body || typeof result.Body.transformToByteArray !== 'function') {
        throw new Error('Object storage returned an invalid response.');
      }

      const bytes = await result.Body.transformToByteArray();

      return {
        body: Buffer.from(bytes),
        contentType: result.ContentType,
      };
    },

    async delete(key: string): Promise<void> {
      validateObjectKey(key);

      await s3.send(new DeleteObjectCommand({
        Bucket: config.bucket,
        Key: key,
      }));
    },
  };
}
