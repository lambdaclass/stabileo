import { requestAutosave } from './autosave-service';
import { directAnalysis } from './direct-analysis.svelte';
import { materialCheckState, runMaterialChecks } from './material-check.svelte';
import { runStability } from './steel-demand-basis';
import { steelSheets } from './steel-sheets.svelte';

/** Run the stability analysis of NBR 8800, 4.10, and check again what was read before it, whatever it finds: a structure without equilibrium takes back the verdicts it had. */
export async function runNbrStability(): Promise<void> {
  await runStability();
  if (!directAnalysis.result) return;
  if (materialCheckState.results.size) runMaterialChecks();
  await steelSheets.verify();
  void requestAutosave('design');
}
