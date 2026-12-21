/**
 * Reference-counted background scroll lock for Modal/Drawer overlays.
 *
 * A single overlay can simply hide body scrolling and restore the previous
 * inline value when it closes. Nested overlays need stronger coordination:
 * each one holds a lock, but only the last release may restore the value that
 * was present before the first overlay opened. Otherwise ConfirmDialog can
 * restore `hidden` after its parent Modal has restored the original value and
 * leave the whole application unscrollable.
 */

let activeLocks: symbol[] = [];
let overflowBeforeFirstLock: string | null = null;

export function acquireScrollLock(): symbol {
  const token = Symbol('gdcms-scroll-lock');

  if (typeof document === 'undefined') {
    return token;
  }

  if (activeLocks.length === 0) {
    overflowBeforeFirstLock = document.body.style.overflow;
  }
  activeLocks.push(token);
  document.body.style.overflow = 'hidden';
  return token;
}

export function releaseScrollLock(token: symbol): void {
  const index = activeLocks.indexOf(token);
  if (index === -1 || typeof document === 'undefined') {
    return;
  }

  activeLocks.splice(index, 1);
  if (activeLocks.length === 0) {
    const previousOverflow = overflowBeforeFirstLock ?? '';
    overflowBeforeFirstLock = null;
    document.body.style.overflow = previousOverflow;
  }
}

/** Test/telemetry helper; not used by rendering. */
export function activeScrollLockCount(): number {
  return activeLocks.length;
}
