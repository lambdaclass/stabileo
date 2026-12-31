import { beforeEach, describe, expect, it } from 'vitest';
import { regulationsForCountry } from '../../codes/country-defaults';
import { REGULATIONS_SCHEMA_VERSION, bindRole } from '../../codes/roles';
import { historyStore, modelStore, uiStore } from '../../store';
import { deserializeProject, serializeProject } from '../../store/file';
import { adoptAll, liveAdopted, rcSheetsData, setAdopted, setSheetCode, sheetCode } from '../../store/rc-sheets.svelte';
import { currentRcNotices } from '../../store/rc-sheets-notices';
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheetCode } from '../../store/steel-sheet-code';

const bars = (n: number) => ({ kind: 'beam', n }) as never;
const ADOPTED = { B1: bars(1), B2: bars(2) };

/** A project on Eurocode loads whose sheets were adopted under EC2, with NBR 6118 applied for the concrete in its regulations. */
function eurocodeLoadsBrazilianConcrete(): void {
  const roles = regulationsForCountry('EU');
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles };
  adoptAll([{ key: 'B1', proposed: ADOPTED.B1 }]);
  setAdopted('B2', ADOPTED.B2);
  expect(rcSheetsData().adoptedCode).toBe('en1992-1-1');
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: { ...roles, concrete: { ...bindRole('concrete', 'nbr6118-2023'), state: 'applied', appliedAtRevision: 1 } } };
}
const stored = () => { const f = JSON.parse(serializeProject()); return { regulations: f.snapshot.regulations, designData: f.snapshot.designData }; };

beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; });

describe('the code of each material in a saved project', () => {
  it('opening it changes the code in force and not what the file says', () => {
    eurocodeLoadsBrazilianConcrete();
    const before = stored(), file = serializeProject();
    modelStore.clear();
    expect(deserializeProject(file)).toBe(true);
    expect(sheetCode()).toBe('nbr6118-2023');
    expect(steelSheetCode()).toBe('en1993-1-1');
    expect(stored()).toEqual(before);
  });

  it('bars adopted under the former code stop holding and stay in the project; those set by hand hold', () => {
    eurocodeLoadsBrazilianConcrete();
    expect(Object.keys(liveAdopted(rcSheetsData(), sheetCode()))).toEqual(['B2']);
    expect(rcSheetsData().adopted).toEqual(ADOPTED);
    setSheetCode('en1992-1-1');
    expect(sheetCode()).toBe('en1992-1-1');
    expect(liveAdopted(rcSheetsData(), sheetCode())).toEqual(ADOPTED);
  });

  it('undo and redo carry the code in force with the choice', () => {
    eurocodeLoadsBrazilianConcrete();
    historyStore.pushState();
    setSheetCode('is456-2000');
    expect(sheetCode()).toBe('is456-2000');
    historyStore.undo();
    expect(sheetCode()).toBe('nbr6118-2023');
    expect(rcSheetsData().adopted).toEqual(ADOPTED);
    historyStore.redo();
    expect(sheetCode()).toBe('is456-2000');
  });

  it('applying another concrete code in the regulations reaches the sheets, and undo takes it back', () => {
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: regulationsForCountry('EU') };
    expect(sheetCode()).toBe('en1992-1-1');
    historyStore.pushState();
    regulationsStore.requestChange('concrete', 'nbr6118-2023');
    regulationsStore.applyPending('designRegulation');
    expect(sheetCode()).toBe('nbr6118-2023');
    historyStore.undo();
    expect(sheetCode()).toBe('en1992-1-1');
  });

  it.each([['none at all', undefined], ['no roles', {}]])('a project with regulations %s reads the codes it always had, and none is chosen for it', (_name, roles) => {
    modelStore.model.regulations = roles ? { version: REGULATIONS_SCHEMA_VERSION, roles: roles as never } : undefined;
    const file = serializeProject();
    modelStore.clear();
    expect(deserializeProject(file)).toBe(true);
    expect([sheetCode(), steelSheetCode()]).toEqual(['cirsoc201-2025', 'cirsoc301-2018']);
    expect(modelStore.model.designData?.rcSheets?.code).toBeUndefined();
  });

  it('a code the regulations state and nobody chose is said on the sheets, and settled without changing a result', () => {
    const roles = regulationsForCountry('EU');
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: { ...roles, concrete: bindRole('concrete', 'cirsoc') } };
    const said = () => currentRcNotices(null).find((n) => n.id === 'codeUnsettled');
    expect(sheetCode()).toBe('en1992-1-1');
    expect(said()!.text).toContain('CIRSOC 201-2025');
    expect(said()!.text).toContain('EN 1992-1-1:2004');
    said()!.action!.run();
    expect(sheetCode()).toBe('en1992-1-1');
    expect(said()).toBeUndefined();
    expect(regulationsStore.roles.concrete.adapterId).toBe('eurocode');
  });

  it.each(['AR', 'US', 'EU', 'ES', 'BR', 'IN'])('a new project in %s has no code to settle', (country) => {
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: regulationsForCountry(country) };
    expect(currentRcNotices(null).map((n) => n.id)).not.toContain('codeUnsettled');
  });
});
