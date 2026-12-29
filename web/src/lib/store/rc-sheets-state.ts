import { canonicalJson, designFingerprint, hashString, unnamedFingerprint } from './design-fingerprint';
import { storedDesignData, withoutOffice } from './design-data';

/** The model's design inputs and the project's design data, bars adopted in the sheets among them. */
export function sheetsStateFingerprint(): string {
  return hashString(`${unnamedFingerprint()}|${canonicalJson(withoutOffice(storedDesignData()))}`);
}

/** As the exports recorded in projects saved before names and the office's data were left out. */
export const wholeStateFingerprint = (): string => hashString(`${designFingerprint()}|${canonicalJson(storedDesignData())}`);
