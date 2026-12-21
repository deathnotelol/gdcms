import { BadRequestException } from '@nestjs/common';

export interface UploadedDocumentFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface AllowedFormat {
  extension: string;
  mimeTypes: string[];
  matchesContent(buffer: Buffer): boolean;
}

function hasSignature(buffer: Buffer, signature: number[] | string): boolean {
  const bytes =
    typeof signature === 'string' ? Buffer.from(signature, 'binary') : Buffer.from(signature);
  if (buffer.length < bytes.length) return false;
  return buffer.subarray(0, bytes.length).equals(bytes);
}

function isZip(buffer: Buffer): boolean {
  return hasSignature(buffer, [0x50, 0x4b, 0x03, 0x04]);
}

function isOle(buffer: Buffer): boolean {
  return hasSignature(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
}

function isUtf8Text(buffer: Buffer): boolean {
  if (buffer.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return true;
  } catch {
    return false;
  }
}

const ZIP_FORMATS: AllowedFormat[] = [
  {
    extension: 'docx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    matchesContent: (buffer) =>
      isZip(buffer) && buffer.includes(Buffer.from('word/', 'utf8')),
  },
  {
    extension: 'xlsx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    matchesContent: (buffer) =>
      isZip(buffer) && buffer.includes(Buffer.from('xl/', 'utf8')),
  },
  {
    extension: 'pptx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
    matchesContent: (buffer) =>
      isZip(buffer) && buffer.includes(Buffer.from('ppt/', 'utf8')),
  },
];

export const ALLOWED_DOCUMENT_FORMATS: AllowedFormat[] = [
  {
    extension: 'pdf',
    mimeTypes: ['application/pdf'],
    matchesContent: (buffer) => hasSignature(buffer, '%PDF-'),
  },
  {
    extension: 'doc',
    mimeTypes: ['application/msword'],
    matchesContent: isOle,
  },
  {
    extension: 'xls',
    mimeTypes: ['application/vnd.ms-excel'],
    matchesContent: isOle,
  },
  {
    extension: 'ppt',
    mimeTypes: ['application/vnd.ms-powerpoint'],
    matchesContent: isOle,
  },
  ...ZIP_FORMATS,
  {
    extension: 'txt',
    mimeTypes: ['text/plain'],
    matchesContent: isUtf8Text,
  },
  {
    extension: 'jpg',
    mimeTypes: ['image/jpeg'],
    matchesContent: (buffer) => hasSignature(buffer, [0xff, 0xd8, 0xff]),
  },
  {
    extension: 'jpeg',
    mimeTypes: ['image/jpeg'],
    matchesContent: (buffer) => hasSignature(buffer, [0xff, 0xd8, 0xff]),
  },
  {
    extension: 'png',
    mimeTypes: ['image/png'],
    matchesContent: (buffer) => hasSignature(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    extension: 'tiff',
    mimeTypes: ['image/tiff'],
    matchesContent: (buffer) =>
      hasSignature(buffer, [0x49, 0x49, 0x2a, 0x00]) ||
      hasSignature(buffer, [0x4d, 0x4d, 0x00, 0x2a]),
  },
];

export const ALLOWED_EXTENSIONS = ALLOWED_DOCUMENT_FORMATS.map(
  (format) => format.extension,
);

export interface ValidatedUpload {
  originalFilename: string;
  extension: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
  previewable: boolean;
}

const PREVIEWABLE_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'image/jpeg',
  'image/png',
]);

/**
 * Busboy (used by Multer) decodes ordinary multipart filename parameters as
 * Latin-1, while browsers send raw UTF-8 bytes. Repair only the unambiguous
 * round-trip case: every code point is Latin-1-representable and the original
 * bytes decode as canonical UTF-8. Genuine Latin-1 names and already-correct
 * Unicode names are left untouched.
 */
function repairMultipartFilename(value: string): string {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) > 0xff) {
      return value;
    }
  }

  const originalBytes = Buffer.from(value, 'latin1');
  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(originalBytes);
  } catch {
    return value;
  }

  if (
    decoded === value ||
    !Buffer.from(decoded, 'utf8').equals(originalBytes)
  ) {
    return value;
  }

  return decoded;
}

/** Normalise an untrusted multipart filename into display-only metadata. */
export function sanitizeOriginalFilename(value: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException('A valid original filename is required.');
  }

  const decodedValue = repairMultipartFilename(value);
  const withoutPaths = decodedValue
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();

  if (!withoutPaths || withoutPaths === '.' || withoutPaths === '..') {
    throw new BadRequestException('Unsafe filenames are not accepted.');
  }

  if (withoutPaths.length > 255) {
    throw new BadRequestException('The original filename is too long.');
  }

  return withoutPaths;
}

export function validateUploadedFile(
  file: UploadedDocumentFile | undefined,
  maxFileBytes: number,
): ValidatedUpload {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('A document file is required.');
  }

  const originalFilename = sanitizeOriginalFilename(file.originalname);
  const extension = originalFilename.includes('.')
    ? originalFilename.slice(originalFilename.lastIndexOf('.') + 1).toLowerCase()
    : '';

  const format = ALLOWED_DOCUMENT_FORMATS.find(
    (candidate) => candidate.extension === extension,
  );

  if (!format) {
    throw new BadRequestException(
      `Unsupported document extension. Allowed extensions: ${ALLOWED_EXTENSIONS.join(', ')}.`,
    );
  }

  const declaredMime = typeof file.mimetype === 'string'
    ? file.mimetype.split(';')[0].trim().toLowerCase()
    : '';

  if (!format.mimeTypes.includes(declaredMime)) {
    throw new BadRequestException(
      `The declared MIME type does not match the .${extension} document format.`,
    );
  }

  if (file.buffer.length === 0) {
    throw new BadRequestException('Empty document files are not accepted.');
  }

  if (file.buffer.length > maxFileBytes) {
    throw new BadRequestException(
      `The document file exceeds the configured ${maxFileBytes}-byte limit.`,
    );
  }

  if (!format.matchesContent(file.buffer)) {
    throw new BadRequestException(
      'The uploaded file content does not match its declared document format.',
    );
  }

  return {
    originalFilename,
    extension,
    mimeType: declaredMime,
    size: file.buffer.length,
    buffer: file.buffer,
    previewable: PREVIEWABLE_MIME_TYPES.has(declaredMime),
  };
}
