// Shannon entropy in bits per character.

export function shannonEntropy(value) {
  const chars = [...String(value ?? "")];
  if (chars.length === 0) return 0;
  const freq = new Map();
  for (const char of chars) freq.set(char, (freq.get(char) ?? 0) + 1);
  let entropy = 0;
  for (const count of freq.values()) {
    const p = count / chars.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}
