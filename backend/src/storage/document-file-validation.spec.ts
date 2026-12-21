import { BadRequestException } from '@nestjs/common';

import {
  sanitizeOriginalFilename,
  validateUploadedFile,
} from './document-file-validation';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

/** Reproduce Busboy's Latin-1 decoding of raw UTF-8 multipart bytes. */
function asMultipartFilename(filename: string): string {
  return Buffer.from(filename, 'utf8').toString('latin1');
}

function file(overrides: Partial<Parameters<typeof validateUploadedFile>[0]> = {}) {
  return {
    originalname: 'sample.pdf',
    mimetype: 'application/pdf',
    size: PDF.length,
    buffer: PDF,
    ...overrides,
  } as Parameters<typeof validateUploadedFile>[0];
}

describe('document file validation', () => {
  it('accepts a supported PDF with matching extension and content', () => {
    const result = validateUploadedFile(file(), 1024);
    expect(result.extension).toBe('pdf');
    expect(result.mimeType).toBe('application/pdf');
    expect(result.previewable).toBe(true);
  });

  it('rejects unsupported extensions', () => {
    expect(() =>
      validateUploadedFile(
        file({ originalname: 'payload.exe', mimetype: 'application/octet-stream' }),
        1024,
      ),
    ).toThrow(BadRequestException);
  });

  it('rejects a declared MIME type that contradicts the extension', () => {
    expect(() =>
      validateUploadedFile(file({ mimetype: 'image/png' }), 1024),
    ).toThrow(/MIME type/);
  });

  it('rejects content that does not match the declared format', () => {
    expect(() =>
      validateUploadedFile(
        file({ originalname: 'sample.png', mimetype: 'image/png' }),
        1024,
      ),
    ).toThrow(/content does not match/);
  });

  it('enforces the configured file size limit', () => {
    expect(() => validateUploadedFile(file(), PDF.length - 1)).toThrow(/exceeds/);
  });

  it('normalises unsafe multipart filenames to display-only values', () => {
    expect(sanitizeOriginalFilename('..\\..\\evil.pdf')).toBe('evil.pdf');
    expect(() => sanitizeOriginalFilename('../')).toThrow(BadRequestException);
  });

  it('preserves Burmese multipart filenames', () => {
    const filename = 'နောက်ဆုံး_စာရွက်စာတမ်း.pdf';
    expect(sanitizeOriginalFilename(asMultipartFilename(filename))).toBe(filename);
  });

  it('preserves general Unicode multipart filenames', () => {
    const filename = '報告書-ドキュメント-文件.pdf';
    expect(sanitizeOriginalFilename(asMultipartFilename(filename))).toBe(filename);
  });

  it('leaves ASCII multipart filenames unchanged', () => {
    expect(sanitizeOriginalFilename(asMultipartFilename('final-report.pdf'))).toBe(
      'final-report.pdf',
    );
  });

  it('strips unsafe path separators after Unicode repair', () => {
    const filename = 'မူရင်းစာရွက်.pdf';
    expect(
      sanitizeOriginalFilename(
        asMultipartFilename(`..\\..\\sensitive\\${filename}`),
      ),
    ).toBe(filename);
  });

  it('does not rewrite genuine Latin-1 filenames', () => {
    expect(sanitizeOriginalFilename('café.pdf')).toBe('café.pdf');
  });

  it('stores a repaired Unicode name while keeping extension validation', () => {
    const filename = 'မူရင်းစာရွက်.pdf';
    const result = validateUploadedFile(
      file({ originalname: asMultipartFilename(filename) }),
      1024,
    );

    expect(result.originalFilename).toBe(filename);
    expect(result.extension).toBe('pdf');
    expect(result.mimeType).toBe('application/pdf');
  });

  it('accepts a text file only when it contains valid UTF-8 text', () => {
    const text = Buffer.from('မှတ်တမ်းစာသား', 'utf8');
    const result = validateUploadedFile(
      {
        originalname: 'notes.txt',
        mimetype: 'text/plain',
        size: text.length,
        buffer: text,
      },
      1024,
    );
    expect(result.extension).toBe('txt');
    expect(result.previewable).toBe(true);
  });
});
