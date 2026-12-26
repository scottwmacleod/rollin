const STORAGE_ANSWERS_WITHIN_MS = 3000;

export async function orElse<T>(read: Promise<T>, fallback: T): Promise<T> {
  try {
    return await read;
  } catch {
    return fallback;
  }
}

export async function readTwice<T, F>(read: () => Promise<T>, fallback: F): Promise<F | T> {
  try {
    return await read();
  } catch {
    return orElse<F | T>(read(), fallback);
  }
}

export async function ifSlow<T>(work: Promise<T>, tell: () => void): Promise<T> {
  const timer = setTimeout(tell, STORAGE_ANSWERS_WITHIN_MS);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
  }
}

export async function quietly(write: Promise<void>, onFailure?: () => void): Promise<void> {
  try {
    await write;
  } catch {
    onFailure?.();
  }
}

export interface LateTask {
  soon: () => void;
  now: () => void;
  drop: () => void;
}

export function afterPaint(run: () => void): LateTask {
  let stopWaiting: (() => void) | null = null;
  const drop = () => {
    stopWaiting?.();
    stopWaiting = null;
  };
  const now = () => {
    if (stopWaiting === null) return;
    drop();
    run();
  };
  const soon = () => {
    if (stopWaiting !== null) return;
    if (!("document" in globalThis) || document.visibilityState === "hidden") {
      run();
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(now, 0);
    });
    addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", now);
    stopWaiting = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", now);
    };
  };
  return { soon, now, drop };
}
