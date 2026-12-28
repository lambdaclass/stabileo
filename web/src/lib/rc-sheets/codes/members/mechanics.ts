import { crackedInertia, effectiveInertia } from '../../../codes/cirsoc201/effective-inertia';
import type { DeflectionMechanics } from '../../deflection';

/** The mechanics of a cracked section, the same in every code. */
export const MECHANICS: DeflectionMechanics = { crackedInertia, effectiveInertia };
