import { adminApi, type Institution, type InstitutionInput } from '../lib/api/admin';
import { adminAuth } from './admin-auth.svelte';
import { createListStore } from './list-store.svelte';

const list = createListStore<Institution>((p) => adminApi.listInstitutions(p));

let options = $state<{ id: string; name: string }[]>([]);

async function refreshOptions(): Promise<void> {
  try {
    options = await adminAuth.call(() => adminApi.institutionOptions());
  } catch {
    options = [];
  }
}

const withOptions = Object.defineProperty(list, 'options', { get: () => options, enumerable: true }) as typeof list & {
  readonly options: { id: string; name: string }[];
};

export const adminInstitutions = Object.assign(withOptions, {
  refreshOptions,

  async save(id: string | null, input: InstitutionInput): Promise<Institution> {
    const saved = await adminAuth.call(() => (id ? adminApi.updateInstitution(id, input) : adminApi.createInstitution(input)));
    await Promise.all([list.load(), refreshOptions()]);
    return saved;
  },

  async remove(id: string): Promise<void> {
    await adminAuth.call(() => adminApi.removeInstitution(id));
    await Promise.all([list.load(), refreshOptions()]);
  },

  resetAll(): void {
    list.reset();
    options = [];
  },
});

export function parseDomains(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((d) => d.trim().replace(/^@/, '').toLowerCase()).filter(Boolean))];
}
