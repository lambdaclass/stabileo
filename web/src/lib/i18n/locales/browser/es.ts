import { es as publicEntries } from 'virtual:public-i18n';
import type { Translations } from '../../types';
import { es as main } from 'virtual:app-i18n/es';
import steel from '../steel/es';

const full: Translations = { ...publicEntries, ...main, ...steel };
export default full;
