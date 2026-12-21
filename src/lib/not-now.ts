// "Not now" on Today's next step: hides that step on this device for a week. Shared by web and phone
// (the phone app provides localStorage). Kept free of the DOM so it can be tested.

const storageKey = "rvfit-not-now";
const hideForMs = 7 * 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();

// When storage is blocked, the choice still holds until the app is closed.
let memory: string | null = null;

function read(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(storageKey) ?? memory ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function hiddenKeys(now: number): string[] {
  // The upper limit matters when the device's clock was wrong: a step is never hidden for longer than a week.
  return Object.entries(read()).filter(([, until]) => until > now && until <= now + hideForMs).map(([key]) => key);
}

/** The hidden steps as one string, so useSyncExternalStore can compare two reads. */
export function notNowSnapshot(): string {
  return hiddenKeys(Date.now()).join(" ");
}

export function subscribeNotNow(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notNow(key: string): void {
  const now = Date.now();
  const saved = read();
  const kept = Object.fromEntries(hiddenKeys(now).map((hidden) => [hidden, saved[hidden]]));
  memory = JSON.stringify({ ...kept, [key]: now + hideForMs });
  try {
    globalThis.localStorage?.setItem(storageKey, memory);
  } catch {
    // Storage can be blocked; memory keeps the choice.
  }
  listeners.forEach((listener) => listener());
}
