let counter = 0;

/** Kısa, çakışmaz kimlik. MEI'de xml:id olarak da kullanıldığından harfle başlar. */
export function newId(prefix = 'e'): string {
  counter = (counter + 1) % 1_000_000;
  const rnd =
    typeof crypto !== 'undefined' && 'getRandomValues' in crypto
      ? Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('')
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}${rnd}${counter.toString(36)}`;
}
