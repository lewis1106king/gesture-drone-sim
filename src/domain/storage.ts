const BEST_KEY = 'gds.best-time.v1';
const MUTE_KEY = 'gds.muted.v1';

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function readBestTime(): number | null {
  const store = storage();
  if (!store) return null;
  const raw = store.getItem(BEST_KEY);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function writeBestTime(ms: number): void {
  if (!Number.isFinite(ms) || ms <= 0) return;
  const store = storage();
  if (!store) return;
  const prev = readBestTime();
  if (prev != null && prev <= ms) return;
  store.setItem(BEST_KEY, String(Math.round(ms)));
}

export function readMuted(): boolean {
  const store = storage();
  if (!store) return false;
  return store.getItem(MUTE_KEY) === '1';
}

export function writeMuted(muted: boolean): void {
  const store = storage();
  if (!store) return;
  store.setItem(MUTE_KEY, muted ? '1' : '0');
}
