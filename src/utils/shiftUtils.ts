const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export type ShiftLabel = 'Shift Pagi' | 'Shift Sore' | 'Shift Malam';

export function getActiveShiftLabel(date: Date = new Date()): ShiftLabel {
  const hours = date.getHours();
  if (hours >= 6 && hours < 14) {
    return 'Shift Pagi';
  }
  if (hours >= 14 && hours < 21) {
    return 'Shift Sore';
  }
  return 'Shift Malam';
}

export function formatIndonesianShortDate(date: Date = new Date()): string {
  const day = date.getDate();
  const month = SHORT_MONTHS_ID[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatCountdownMmSs(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatTimeHm(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '--:--';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
