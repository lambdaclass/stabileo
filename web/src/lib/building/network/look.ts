import { pipeFigure, pipeUnit } from '../format';
import { isRound, type Section, type Service } from './types';

/** One colour for each service, read on either ground. What it is, is said beside it too. */
export const COLOUR: Record<Service, string> = { cold: '#2b83cf', hot: '#dd5b34', gas: '#a9860c', fire: '#d8324f', waste: '#977044', vent: '#7c8f2e', rain: '#1b9691', power: '#9168de', data: '#3f9a4a', supply: '#4b7fe6', return: '#c25cae', exhaust: '#7d8894' };

export const saySection = (s: Section): string => `${isRound(s) ? `Ø ${pipeFigure(s.d)}` : `${pipeFigure(s.w)} × ${pipeFigure(s.h)}`} ${pipeUnit()}`;
