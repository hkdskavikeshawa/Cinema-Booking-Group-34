# Shared bug list: Cinema Booking, Group 34

One list for the whole team. Add a row when you find a bug. Give it one owner. Change its status when you fix it. Do not delete rows; mark them Fixed.

The owners below are suggestions from the team plan's roles. Change them to match your split.

| ID | Found by | Area | What happens | Owner | Status | Fixed in |
|---|---|---|---|---|---|---|
| BUG-001 | Contract review, Stage 7 | `docs/contract.md` | The contract listed routes the code does not have: `/bookings/:id/confirm`, `/bookings/:id/cancel`, `/promotions/validate`, and a `?filmId=` filter on screenings. It gave the wrong hold path, and it said DELETE returns 204 when the code returns 200 with the booking. Routes the code does have, such as `/api/checkout/quote` and `/api/holds/release`, were missing. | Member 4 | Fixed | Stage 7, Part 12 (contract edit) |
| BUG-002 | ESLint, Stage 7 | Client | Three `react-hooks/set-state-in-effect` errors in `Checkout.jsx`, `MyBookings.jsx` and `SeatPicker.jsx`. CI never ran a lint step, so nothing caught them. | Member 6 | Fixed | Stage 7, Part 6. Lint now runs in CI. |
| BUG-003 | ESLint, Stage 7 | Server tests | After the move to Jest, the 17 unit test lines that use `test` reported `'test' is not defined`. ESLint did not know Jest's globals. | Member 4 | Fixed | Stage 7, Part 5 (`server/eslint.config.js`) |
| BUG-004 | Compose review, Stage 7 | `docker-compose.yml` | The MongoDB replica set has to be started by hand with `rs.initiate` (Stage 2). Until that is done, the server keeps restarting. | Member 6 | Open | CI runs `rs.initiate` itself. A local Compose stack still needs the manual step. |
| BUG-005 | Browser journeys, Stage 7 | Test data | The app cannot create a staff account, so the browser tests had no way to log in as staff. | Member 3 | Fixed | Stage 7, Part 8 (`server/scripts/make-staff.js`) |
