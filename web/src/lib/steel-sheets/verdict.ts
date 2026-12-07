export type MemberVerdict = 'ok' | 'fail' | 'incomplete' | 'skipped';

export const VERDICT_RANK: Record<MemberVerdict, number> = { fail: 3, incomplete: 2, skipped: 1, ok: 0 };
