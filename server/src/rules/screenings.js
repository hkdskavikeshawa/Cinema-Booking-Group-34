// Minutes between two screenings, so the screen can be cleaned.
export const CLEANING_MINUTES = 15;

// When a screening ends: the film length plus the cleaning break.
export function screeningEnd(startsAt, durationMinutes) {
  return new Date(startsAt.getTime() + (durationMinutes + CLEANING_MINUTES) * 60 * 1000);
}

// Two time ranges clash when each one starts before the other one ends.
export function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}