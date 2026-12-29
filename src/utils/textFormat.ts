import type { ChangeEvent } from 'react';

export function toTitleCase(value: string): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/(^|\s+)(\S)/g, (_, space: string, char: string) => space + char.toUpperCase());
}

export function handleTitleCaseChange(
  e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  setter: (formatted: string) => void,
): void {
  const input = e.target;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const formatted = toTitleCase(input.value);
  setter(formatted);
  requestAnimationFrame(() => {
    if (start !== null && end !== null && document.activeElement === input) {
      input.setSelectionRange(start, end);
    }
  });
}
