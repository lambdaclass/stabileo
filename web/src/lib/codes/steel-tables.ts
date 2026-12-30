/** Codes that print their combinations apart for steel and for concrete: a steel structure takes steel's. */
export const STEEL_TABLE: Readonly<Record<string, { concrete: string; steel: string }>> = {
  'is456-basis': { concrete: 'is456', steel: 'is800' }, 'nbr8681-basis': { concrete: 'nbr6118', steel: 'nbr8800' }, 'e060-basis': { concrete: 'e060', steel: 'e090' },
};
