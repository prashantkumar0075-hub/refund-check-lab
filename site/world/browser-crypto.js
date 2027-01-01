// Lets the page run the world files unchanged. The world only asks for random tokens and a way to compare two ledgers.
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const randomBytes = n => ({ toString: () => hex(crypto.getRandomValues(new Uint8Array(n))) });
export const randomInt = (a, b) => { const [lo, hi] = b === undefined ? [0, a] : [a, b]; return lo + crypto.getRandomValues(new Uint32Array(1))[0] % (hi - lo); };
export const createHash = () => { let s = ''; return { update(x) { s += x; return this; }, digest: () => s }; };
