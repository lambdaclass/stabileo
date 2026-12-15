import { i18n } from '../i18n';
import { decimalFor, makeFmt } from '../rc-sheets/format';

/** A number for the steel sheets' text, with the reader's decimal separator. */
export const num = (v: number, digits = 2): string => makeFmt(decimalFor(i18n.locale))(v, digits);
