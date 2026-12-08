// Node-compatible dictionary for scripts and Playwright test discovery.
import type { Translations } from '../../types';
import main from '../pl';
import steel from '../steel/pl';

const full: Translations = { ...main, ...steel };
export default full;
