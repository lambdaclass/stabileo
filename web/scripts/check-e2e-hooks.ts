import { checkE2eHooks } from './e2e-hook-bundle.ts';

if (!process.argv[2]) throw new Error('Usage: check-e2e-hooks.ts <build directory>');
checkE2eHooks(process.argv[2]);
