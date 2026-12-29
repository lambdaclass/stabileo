import { pt as publicEntries } from 'virtual:public-i18n';
import type { Translations } from '../../types';
import { pt as main } from 'virtual:app-i18n/pt';
import steel from '../steel/pt';

const full: Translations = { ...publicEntries, ...main, ...steel };
export default full;
