export function allocate(total: number, caps: number[]): number[] {
  const safeCaps = caps.map((cap) => Math.max(0, Math.floor(cap)));
  const out = safeCaps.map(() => 0);
  const capSum = safeCaps.reduce((sum, cap) => sum + cap, 0);
  const target = Math.min(Math.max(0, Math.floor(total)), capSum);
  if (target === 0) return out;

  const raw = safeCaps.map((cap) => (target * cap) / capSum);
  for (let index = 0; index < out.length; index += 1) {
    out[index] = Math.min(safeCaps[index], Math.floor(raw[index]));
  }
  let used = out.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (const item of order) {
    if (used >= target) break;
    if (out[item.index] < safeCaps[item.index]) {
      out[item.index] += 1;
      used += 1;
    }
  }
  return out;
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pickOne<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}
