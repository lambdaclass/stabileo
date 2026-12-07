const WIDE = /[\p{Script=Han}\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]/u;

export const displayWidth = (s: string) => Array.from(s).reduce((w, c) => w + (WIDE.test(c) ? 2 : 1), 0);
