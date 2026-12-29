/** How many of a stress map's members were read over the bounding rectangle of their section, and how many not at all. */
export interface SectionReading { bounds?: number; unread?: number }

/** What the legend shows of a member colour map. */
export interface ColourScale extends SectionReading { max: number; unit: string; source: string }

export const sectionReading = ({ bounds, unread }: SectionReading): SectionReading => ({ ...(bounds ? { bounds } : {}), ...(unread ? { unread } : {}) });
