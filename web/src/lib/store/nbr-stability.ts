import { directAnalysis } from './direct-analysis.svelte';
import { materialCheckState, runMaterialChecks } from './material-check.svelte';
import { steelSheets } from './steel-sheets.svelte';

/** Run the stability analysis of NBR 8800, 4.10, and check again what was read before it, whatever it finds: a structure without equilibrium takes back the verdicts it had. */
export async function runNbrStability(): Promise<void> {
  directAnalysis.settings.method = 'nbr8800';
  await directAnalysis.run();
  if (!directAnalysis.result) return;
  if (materialCheckState.results.size) runMaterialChecks();
  await steelSheets.verify();
}
