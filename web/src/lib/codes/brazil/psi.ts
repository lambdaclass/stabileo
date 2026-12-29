import type { PsiGroup } from './nbr-loads';

export type Psi = readonly [number, number, number];

/** NBR 6118:2023 Tabela 11.2 and NBR 8800:2024 Tabela 2, the same values. */
export const PSI: Readonly<Record<PsiGroup | 'wind' | 'thermal', Psi>> = {
  restricted: [0.5, 0.4, 0.3], public: [0.7, 0.6, 0.4], storage: [0.8, 0.7, 0.6], wind: [0.6, 0.3, 0], thermal: [0.6, 0.5, 0.3],
};
