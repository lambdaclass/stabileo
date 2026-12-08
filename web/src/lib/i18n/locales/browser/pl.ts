// In a build this public import is empty: ensureLocale loads the public chunk alongside.
import { pl as publicEntries } from 'virtual:public-i18n';
import type { Translations } from '../../types';
import { pl as main } from 'virtual:app-i18n/pl';
import steel from '../steel/pl';

const full: Translations = { ...publicEntries, ...main, ...steel };
export default full;
