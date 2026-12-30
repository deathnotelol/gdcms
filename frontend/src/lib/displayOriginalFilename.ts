/**
 * Display-only repair for legacy filenames stored after UTF-8 bytes were
 * decoded as Latin-1 by multipart handling. Never changes persisted metadata.
 */
export function displayOriginalFilename(
  value: string | null | undefined,
): string {
  if (!value) {
    return value ?? '';
  }

  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code > 0xff) {
      return value;
    }
    bytes[index] = code;
  }

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (decoded === value || !/[\u1000-\u109f]/.test(decoded)) {
      return value;
    }
    return decoded;
  } catch {
    return value;
  }
}
