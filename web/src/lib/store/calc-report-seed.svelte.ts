export interface CalcReportSeed {
  projectName: string;
  engineerName?: string;
  companyName?: string;
  notes: string;
}

let seed = $state<CalcReportSeed | null>(null);

export const calcReportSeed = {
  get value(): CalcReportSeed | null { return seed; },
  set(value: CalcReportSeed): void { seed = value; },
  clear(): void { seed = null; },
};
