// The two languages of the interface. The English text stands in the code and is the key into vi.js.
// The host writes the chosen language into <html lang>; node, in the tests, has no page and reads English.

/** Runs inside pages as well, so it uses nothing from outside itself; page.rs has a copy, and wires.test.mjs compares the two. */
export const speak = vi => (text, ...a) => (vi?.[text] ?? text.replace(/#[a-z]+$/, '')).replace(/\{(\d)(?:\|([^{}|]*)\|([^{}|]*))?\}/g, (_, i, one, many) => one === undefined ? a[i] : +a[i] === 1 ? one : many);

export const LANG = globalThis.document?.documentElement.lang === 'vi' ? 'vi' : 'en';
export const VI = LANG === 'vi' ? (await import('./vi.js')).default : null;
/** The text in the user's language. {0} is the first value, {0|tab|tabs} picks a word by it, #word at the end tells two meanings apart. */
export const tr = speak(VI);
/** How dates and numbers are written. */
export const LOCALE = LANG === 'vi' ? 'vi-VN' : 'en-GB';
