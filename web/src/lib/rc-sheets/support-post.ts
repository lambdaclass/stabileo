import type { SupportPost } from './beam-row';

/** A column's longitudinal bar the beam's bars stop inside of, m. */
export const COLUMN_BAR = 0.016;

/** A post's side across a beam it holds over `extent` m of its axis. */
export const postAcross = (post: SupportPost, extent: number): number => (Math.abs(post.b - extent) < Math.abs(post.h - extent) ? post.h : post.b);
