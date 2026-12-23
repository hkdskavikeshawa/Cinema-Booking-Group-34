# Cinema Booking: API and Socket Contract (v1)

Everyone builds to this file. To change anything, open a pull request, then tell the team in the group chat.

## Conventions
- All requests and responses are JSON.
- Logged-in requests send the header `Authorization: Bearer <token>`.
- Errors look like `{ "error": "message" }`.
- Status codes: 400 bad input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict (for example, seat already taken).
- IDs are MongoDB `_id` strings.
- Dates use ISO 8601, for example `2026-12-20T18:30:00Z`.
- Roles: `customer` and `staff`.

## Collections (owner builds and seeds each one)
| Collection | Owner | Main fields |
|---|---|---|
| films | Member 1 | title, synopsis, durationMin, rating, genres, posterUrl, releaseDate, status |
| screens | Member 2 | name, screenNumber, rows (label, seats with id and type) |
| screenings | Member 3 | filmId, screenId, startsAt, endsAt, priceTier |
| bookings | Member 4 | customerId, screeningId, seats, status, reference, total, snackIds, promoCode |
| seat_holds | Member 4 | screeningId, seat, bookingId, expiresAt |
| users | Member 5 | name, email, passwordHash, role |
| snacks | Member 5 | name, category, price, stock |
| promotions | Member 6 | code, type, value, validFrom, validTo, maxUses, uses |

## Endpoints
Unless a row says otherwise, each entity has full CRUD at `/api/<collection>`: GET list (public), GET one (public), POST create (staff), PUT update (staff), DELETE (staff, returns 204).

**Auth (Member 5)**
- POST `/api/auth/register` (public): body `name, email, password`. Returns 201 with `token` and `user`.
- POST `/api/auth/login` (public): body `email, password`. Returns 200 with `token` and `user`.

**Films, screens, screenings, snacks (Members 1, 2, 3, 5)**
- Full CRUD as above.

**Bookings and holds (Member 4)**
- GET `/api/holds/:screeningId` (customer): returns the seat map. Each seat is `free`, `held`, `booked` or `yours`, and `myExpiresAt` says when your holds end.
- POST `/api/holds` (customer): body `screeningId, seats`, for example `["B7", "B8"]`. Returns 201 with the hold. Returns 409 with the error `seat taken` if any seat is already held.
- POST `/api/holds/release` (customer): body `screeningId, seats`. Releases only your own holds. Returns 200 with `released`.
- POST `/api/checkout/quote` (customer): body `screeningId, seats, snacks, promoCode`. Returns the price breakdown and the `total`. Nothing is saved.
- GET `/api/bookings/mine` (customer). Returns the customer's bookings.
- GET `/api/bookings` (staff): every booking.
- POST `/api/bookings/staff` (staff): body `customerEmail, customerName, phone, screeningId, seats`. Books seats for a walk-in or a customer, with payment provider `counter`. Returns 201 with the booking.
- PUT `/api/bookings/:id` (staff): body `seats`. Changes the seats of a booking. Returns 409 if the booking was paid online and its total would change.
- DELETE `/api/bookings/:id` (staff). Returns 200 with the deleted booking. A sandbox payment is refunded.

**Promotions (Member 6)**
- Full CRUD as above. Customers use a promotion code through `POST /api/checkout/quote`, not through a separate route.

## Socket events (Member 2 owns the server side)
- Client sends `join-screening` with `{ screeningId }`, and `leave-screening` with `{ screeningId }`.
- Server sends `hello` with `{ message }` on connect, as a test.
- Server sends to room `screening:<screeningId>`:
  - `seat-held` with `{ screeningId, seats, expiresAt }`
  - `seat-released` with `{ screeningId, seats }`
  - `seat-booked` with `{ screeningId, seats }`

## Hold rules (Member 4)
- A hold lasts 5 minutes.
- A customer can hold at most the maximum number of seats set below.
- Two people cannot hold the same seat. The second request gets 409.
- Expired holds are released automatically and ignored in every query.
- Only unexpired holds can be confirmed.

## Decisions (fill in during the meeting)
- Maximum seats per booking: ____ (suggested: 6)
- Rating list: ____ (suggested: U, PG, 12A, 15, 18)
- One promotion per booking: yes / no
- Socket.IO accepted by the tutor, or native ws required: ____
