export class ToolRefusal extends Error {
  constructor(message: string, readonly hint?: string) { super(message); }
}
