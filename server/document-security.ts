import path from 'node:path';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export type DocumentUploadResult =
  | { ok: true; buffer: Buffer; mimeType: string; extension: string; fileName: string }
  | { ok: false; status: 400 | 413; error: string };

function detectMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

function sanitizeFileName(value: unknown, extension: string): string {
  const raw = typeof value === 'string' ? value : 'document';
  const base = path.basename(raw).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const withoutExtension = base.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9 _.-]/g, '_').trim();
  return `${(withoutExtension || 'document').slice(0, 100)}${extension}`;
}

export function validateDocumentUpload(input: {
  fileBase64: unknown;
  fileName: unknown;
  mimeType: unknown;
}): DocumentUploadResult {
  if (typeof input.fileBase64 !== 'string' || input.fileBase64.length === 0) {
    return { ok: false, status: 400, error: 'Uploaded file is empty or invalid.' };
  }

  const encoded = input.fileBase64;
  const maxEncodedLength = Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4;
  if (encoded.length > maxEncodedLength) {
    return { ok: false, status: 413, error: 'Uploaded file exceeds 10 MB limit.' };
  }

  // Buffer decoding is permissive, so require an exact canonical round trip.
  // This rejects invalid characters, whitespace, bad padding, and non-canonical encodings.
  const buffer = Buffer.from(encoded, 'base64');
  if (buffer.length === 0 || buffer.toString('base64') !== encoded) {
    return { ok: false, status: 400, error: 'Uploaded file encoding is invalid.' };
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    return { ok: false, status: 413, error: 'Uploaded file exceeds 10 MB limit.' };
  }

  const detectedMime = detectMimeType(buffer);
  if (!detectedMime || (input.mimeType !== detectedMime && input.mimeType !== "application/octet-stream")) {
    return { ok: false, status: 400, error: 'File type is unsupported or does not match its content.' };
  }

  const extension = MIME_EXTENSIONS[detectedMime];
  const suppliedExtension = typeof input.fileName === 'string' ? path.extname(input.fileName).toLowerCase() : '';
  const allowedExtensions = detectedMime === 'image/jpeg' ? ['.jpg', '.jpeg'] : [extension];
  if (!allowedExtensions.includes(suppliedExtension)) {
    return { ok: false, status: 400, error: 'File extension does not match its content.' };
  }

  return {
    ok: true,
    buffer,
    mimeType: detectedMime,
    extension,
    fileName: sanitizeFileName(input.fileName, extension),
  };
}

export function resolveDocumentStoragePath(uploadDir: string, storagePath: string): string | null {
  if (!storagePath || path.isAbsolute(storagePath)) return null;
  const root = path.resolve(uploadDir);
  const resolved = path.resolve(root, storagePath);
  const relative = path.relative(root, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return resolved;
}
