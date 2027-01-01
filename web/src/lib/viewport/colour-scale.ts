/**
 * How many of a stress map's members were read over the bounding rectangle of their section, how many not at all, and
 * how many, of variable section, show the largest of the points read along them.
 */
export interface SectionReading { bounds?: number; unread?: number; sampled?: number }

/** What the legend shows of a member colour map. */
export interface ColourScale extends SectionReading { max: number; unit: string; source: string }

export const sectionReading = ({ bounds, unread, sampled }: SectionReading): SectionReading => ({ ...(bounds ? { bounds } : {}), ...(unread ? { unread } : {}), ...(sampled ? { sampled } : {}) });
