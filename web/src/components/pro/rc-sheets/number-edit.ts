export function commitNumber(input: HTMLInputElement, previous: number, commit: (value: number) => void, whole = false) {
  const value = input.valueAsNumber;
  if (!Number.isFinite(value) || input.validity.rangeUnderflow || input.validity.rangeOverflow || (whole && !Number.isInteger(value))) {
    input.value = String(previous);
    return;
  }
  commit(value);
}
