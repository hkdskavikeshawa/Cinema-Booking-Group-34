// The moves allowed between booking states. Anything not listed is refused.
const ALLOWED = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  cancelled: [],
};

export function canMove(from, to) {
  return (ALLOWED[from] ?? []).includes(to);
}