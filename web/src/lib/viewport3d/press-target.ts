/** Whether a press landed on the view itself, not on a menu, a panel or a button drawn over it. */
export const onView = (e: Pick<Event, 'target'>, view: EventTarget): boolean =>
  e.target === view || (e.target as Partial<Element> | null)?.tagName?.toUpperCase() === 'CANVAS';
