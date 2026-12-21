type ScrollLockModule = typeof import('../../frontend/src/components/ui/scroll-lock');

function installDocument(initialOverflow = ''): { style: { overflow: string } } {
  const body = { style: { overflow: initialOverflow } };
  Object.defineProperty(globalThis, 'document', {
    value: { body },
    configurable: true,
    writable: true,
  });
  return body;
}

function loadFreshModule(): ScrollLockModule {
  jest.resetModules();
  return require('../../frontend/src/components/ui/scroll-lock') as ScrollLockModule;
}

describe('shared modal scroll lock', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'document');
  });

  it('locks the body and restores the exact previous inline overflow', () => {
    const body = installDocument('auto');
    const lock = loadFreshModule();

    const token = lock.acquireScrollLock();
    expect(body.style.overflow).toBe('hidden');
    expect(lock.activeScrollLockCount()).toBe(1);

    lock.releaseScrollLock(token);
    expect(body.style.overflow).toBe('auto');
    expect(lock.activeScrollLockCount()).toBe(0);
  });

  it('keeps the lock while a nested ConfirmDialog is still open', () => {
    const body = installDocument('');
    const lock = loadFreshModule();

    const parentToken = lock.acquireScrollLock();
    const confirmToken = lock.acquireScrollLock();

    lock.releaseScrollLock(parentToken);
    expect(body.style.overflow).toBe('hidden');

    lock.releaseScrollLock(confirmToken);
    expect(body.style.overflow).toBe('');
    expect(lock.activeScrollLockCount()).toBe(0);
  });

  it('supports repeated open/close cycles without stale locks', () => {
    const body = installDocument('');
    const lock = loadFreshModule();

    for (let cycle = 0; cycle < 3; cycle += 1) {
      const token = lock.acquireScrollLock();
      expect(body.style.overflow).toBe('hidden');
      lock.releaseScrollLock(token);
      expect(body.style.overflow).toBe('');
    }

    expect(lock.activeScrollLockCount()).toBe(0);
  });

  it('ignores an unknown or repeated release token', () => {
    const body = installDocument('scroll');
    const lock = loadFreshModule();

    const token = lock.acquireScrollLock();
    lock.releaseScrollLock(Symbol('unknown'));
    lock.releaseScrollLock(token);
    lock.releaseScrollLock(token);

    expect(body.style.overflow).toBe('scroll');
    expect(lock.activeScrollLockCount()).toBe(0);
  });
});
