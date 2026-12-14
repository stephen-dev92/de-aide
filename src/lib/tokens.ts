// Reads a brand token from the stylesheet, so canvas and three.js colours follow src/styles/tokens.css.
export function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
