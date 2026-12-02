const WIDE = /[\p{Script=Han}\u3040-\u30ff\u31f0-\u31ff\u1100-\u115f\u3130-\u318f\uac00-\ud7a3\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]/u;

export const displayWidth = (s: string) => Array.from(s).reduce((w, c) => w + (WIDE.test(c) ? 2 : 1), 0);
