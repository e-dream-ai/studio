/** The most removed clips History keeps; the oldest drop off past this. */
export const HISTORY_LIMIT = 100;

export const HISTORY_MAX_BYTES = 128 * 1024;

const encoder = new TextEncoder();

/** Newest first: keeps entries until the count or the saved size runs out. */
export const capHistory = <Entry>(entries: readonly Entry[]): Entry[] => {
  const kept: Entry[] = [];
  let bytes = 0;
  for (const entry of entries.slice(0, HISTORY_LIMIT)) {
    bytes += encoder.encode(JSON.stringify(entry)).length;
    if (kept.length > 0 && bytes > HISTORY_MAX_BYTES) break;
    kept.push(entry);
  }
  return kept;
};
