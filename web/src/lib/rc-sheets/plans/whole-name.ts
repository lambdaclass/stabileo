/** A name where it stands as a word of its own: «C1» in «Column C1 · N1», not in «C10», «C1-2» or «C1.5». */
const JOINS = '[\\p{Script=Latin}\\p{Script=Greek}\\p{Script=Cyrillic}\\p{N}_]';
const wholeName = (name: string) => new RegExp(`(?<!${JOINS}[-–.]?)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![-–.]?${JOINS})`, 'gu');

export function replaceName(text: string, name: string, by: (nth: number) => string): string {
  let nth = 0;
  return name ? text.replace(wholeName(name), () => by(nth++)) : text;
}
