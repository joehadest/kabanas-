type OverlayListener = (openCount: number) => void;

let openCount = 0;
let previousBodyOverflow = '';
const listeners = new Set<OverlayListener>();

function syncBodyScroll() {
  if (typeof document === 'undefined') return;
  if (openCount > 0) {
    document.documentElement.dataset.overlayOpen = String(openCount);
    if (openCount === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
  } else {
    delete document.documentElement.dataset.overlayOpen;
    document.body.style.overflow = previousBodyOverflow;
    previousBodyOverflow = '';
  }
}

function notify() {
  syncBodyScroll();
  listeners.forEach((listener) => listener(openCount));
}

/** Registra um overlay/modal aberto. Retorna release para cleanup. */
export function acquireOverlayLock() {
  openCount += 1;
  notify();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openCount = Math.max(0, openCount - 1);
    notify();
  };
}

export function isOverlayLocked() {
  return openCount > 0;
}

export function subscribeOverlayLock(listener: OverlayListener) {
  listeners.add(listener);
  listener(openCount);
  return () => {
    listeners.delete(listener);
  };
}

const escapeStack: Array<() => void> = [];
let escapeListenerAttached = false;

function handleGlobalEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || escapeStack.length === 0) return;
  const top = escapeStack[escapeStack.length - 1];
  top?.();
}

/** Garante que pressionar Escape feche apenas o modal/dialog no topo da pilha. */
export function registerEscapeHandler(handler: () => void) {
  if (typeof document === 'undefined') return () => {};
  escapeStack.push(handler);
  if (!escapeListenerAttached) {
    document.addEventListener('keydown', handleGlobalEscape);
    escapeListenerAttached = true;
  }
  return () => {
    const idx = escapeStack.lastIndexOf(handler);
    if (idx !== -1) escapeStack.splice(idx, 1);
    if (escapeStack.length === 0 && escapeListenerAttached) {
      document.removeEventListener('keydown', handleGlobalEscape);
      escapeListenerAttached = false;
    }
  };
}
