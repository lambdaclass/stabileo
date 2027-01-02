/** Why a joint could not be resolved, said with the member and the moment it was left open for. */
import { t, tp } from '../i18n';
import { fmtQ, toQ, unitQ } from './display-units.svelte';

/** A moment too small for its decimals is said with two figures, never as zero. */
const momentSaid = (v: number): string => `${Math.abs(toQ(v, 'moment')) < 0.05 ? +toQ(v, 'moment').toPrecision(2) : fmtQ(v, 'moment')} ${unitQ('moment')}`;

export const jointReason = (key: string, moment?: { member: number; value: number }): string =>
  (moment ? tp(key, { bar: `E${moment.member}`, m: momentSaid(moment.value) }) : t(key));
