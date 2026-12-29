import type { Translations } from '../../types';
import statics from './statics/pl';
import kinematics from './kinematics/pl';
import influence from './influence/pl';
import secondOrder from './second-order/pl';
import plastic from './plastic/pl';
import dynamics from './dynamics/pl';

const course: Translations = { ...statics, ...kinematics, ...influence, ...secondOrder, ...plastic, ...dynamics };
export default course;
