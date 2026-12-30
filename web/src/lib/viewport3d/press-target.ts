/** Whether a press landed on the view itself or its own canvas, not on a menu, a panel, a button or another canvas drawn over it. */
export const onView = (e: Pick<Event, 'target'>, view: EventTarget, canvas: EventTarget | undefined): boolean =>
  e.target !== null && (e.target === view || e.target === canvas);
