import { t } from '../i18n';
import { makeFrame, upLabel, type AxesChoice } from './frame';

/** «Z hacia arriba, terna derecha». */
export const axesInWords = (c: AxesChoice): string => t('axes.inWords')
  .replace('{up}', upLabel(makeFrame(c)).replace('+', ''))
  .replace('{hand}', t(c.hand === 'right' ? 'axes.right' : 'axes.left'));
