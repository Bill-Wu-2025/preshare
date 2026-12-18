// builds fake secrets at runtime from parts

const DEFAULT_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fakeKey(prefixParts, length, seed, alphabet = DEFAULT_ALPHABET) {
  const prefix = prefixParts.join("");
  const rand = mulberry32(seed >>> 0);
  let body = "";
  for (let i = 0; i < length; i += 1) {
    body += alphabet[Math.floor(rand() * alphabet.length)];
  }
  return prefix + body;
}

export function pemArmor(parts) {
  return ["-----", parts.join(" "), "-----"].join("");
}
