/**
 * Formats a countdown in words, as NHS and GOV.UK timeout warnings do:
 * "2 minutes", "1 minute 5 seconds", "45 seconds", "1 second".
 */
export function formatTimeLeft(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;

  const parts: string[] = [];
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  if (remainder > 0 || minutes === 0) parts.push(`${remainder} ${remainder === 1 ? "second" : "seconds"}`);
  return parts.join(" ");
}

/**
 * The time to announce to screen readers. It changes only every `step` seconds, so a live region
 * using it speaks at intervals rather than every second.
 */
export function announcedTimeLeft(totalSeconds: number, step = 30): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  return formatTimeLeft(Math.ceil(seconds / step) * step);
}
