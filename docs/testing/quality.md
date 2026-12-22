# Quality record: Cinema Booking, Group 34

Keep this file up to date. The report (team plan, section 11) quotes its tables.

The numbers in the **Sandbox run** columns come from the first full run of Stage 7 in the sandbox. Run the tests on your own machine, write your numbers in the **Team run** column, and keep the date of each run.

## 1. Coverage target for the business rules (step 31)

**Agreed target:** 90% of lines and 80% of branches in `server/src/rules/`, measured by Jest (`npm test` in `server`).

| Measure | Target | Sandbox run | Team run |
|---|---|---|---|
| Lines in `src/rules/` | 90% | 100% | 100% (2026-12-23) |
| Branches in `src/rules/` | 80% | 81.81% | 81.81% (2026-12-23) |

Not in the target: `src/services/pricing.js` (19.56% of lines in Jest). Its database functions (`buildSnackLines`, `findPromo` and `quoteOrder`) are covered by the integration tests, not by Jest.

## 2. Race tests and test totals (step 31)

| Test | Rounds | Sandbox run | Team run |
|---|---|---|---|
| Two simultaneous holds on one seat: exactly one succeeds | 20 | Passed | Passed (2026-12-23) |
| Two customers buy the last popcorn: only one succeeds | 10 | Passed | Passed (2026-12-23) |
| A promo code with one use left: only one customer can use it | 10 | Passed | Passed (2026-12-23) |

| Suite | Sandbox run | Team run |
|---|---|---|
| Unit tests (`npm test`) | 17 of 17 passed | 17 of 17 passed (2026-12-23) |
| Integration tests (`npm run test:integration`) | 21 of 21 passed | 21 of 21 passed (2026-12-23) |

## 3. Lint and static analysis (step 30)

Order used for fixes: errors first (they stop the CI build), then warnings, then the findings in SonarCloud's dashboard (bugs, vulnerabilities, then code smells). Each owner fixes the findings in their own code.

| Check | Baseline (start of Stage 7) | Final (sandbox run) | Team run |
|---|---|---|---|
| Client ESLint errors | 3 | 0 | 0 (2026-12-23) |
| Client ESLint warnings | 0 | 0 | 0 (2026-12-23) |
| Server ESLint errors | not run (no linter yet) | 0 | 0 (2026-12-23) |
| Server ESLint warnings | not run (no linter yet) | 0 | 0 (2026-12-23) |

SonarCloud: fill these from the dashboard. Only needed if the tutor allows SonarCloud (team plan, section 14).

| Measure | Baseline | Final |
|---|---|---|
| Bugs | | |
| Vulnerabilities | | |
| Security hotspots | | |
| Code smells | | |
| Coverage on the code SonarCloud measures | | |
| Duplicated lines (%) | | |
| Quality gate | | |

## 4. Browser journeys (step 29)

| Journey | Owner | Sandbox run | CI run (GitHub Actions) |
|---|---|---|---|
| A customer books a seat and sees the confirmation | Member 3 | Passed, three times in a row | Local Compose run: Passed 3/3 times (2026-12-23); CI pending push |
| Staff schedule a screening and see it in the list | Member 3 | Passed, three times in a row | Local Compose run: Passed 3/3 times (2026-12-23); CI pending push |

The sandbox also checked that the customer journey fails when the card is declined, so the journey tests the outcome and is not a pass by accident.

## 5. Integration session checklist (step 32)

Run this together on the Docker Compose stack, with two browser windows (for example one normal and one private). Write who checked each line and the result. Add every failure to `docs/testing/bug-list.md`.

| # | Check | Checked by | Result |
|---|---|---|---|
| 1 | Customer A holds seat B2. Customer B sees B2 as held without refreshing the page. | | |
| 2 | Customer A's hold ends when the timer runs out. Seat B2 becomes free for customer B. | | |
| 3 | Customer A applies a promotion code with one use left. Customer B cannot use the same code. | | |
| 4 | Customer A pays with card 4242 4242 4242 4242. A booking reference appears, and B2 shows as booked for customer B. | | |
| 5 | Customer B pays with card 4000 0000 0000 0002. The page says the card was declined, nothing is booked, and the page stays on checkout. | | |
| 6 | The confirmation email arrives in Mailpit (http://localhost:8025) when SMTP_HOST is set to mailpit. | | |
| 7 | Staff open Bookings and find the paid booking by its reference. | | |
| 8 | Staff click Edit on the paid booking and try to change the number of seats. The page refuses. Swapping one seat for another works. | | |
| 9 | Staff delete the paid booking. Its seats become free, and any snacks in it go back into stock. | | |
| 10 | Staff schedule a second screening on the same screen at the same time. The page refuses with "This screen already has a screening at that time". | | |
| 11 | Open the site in a private window with no login. The login page appears, not the staff or booking screens. | | |

## 6. Shared bug list

See `docs/testing/bug-list.md`. It is the one list the whole team uses.
