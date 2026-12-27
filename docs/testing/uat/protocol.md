# UAT Protocol – Cinema Booking System, Group 34

**Version:** 1.0  
**Project:** Cinema Booking System  
**Testing Type:** User Acceptance Testing (UAT)  
**Participants:** 5  
**Status:** Ready for UAT

> Any changes to this protocol after testing begins must be agreed by the team and recorded in Section 12.

## 1. Purpose

The purpose of this UAT is to evaluate whether users who are not developers can successfully use the Cinema Booking System.

The testing will identify:

- Whether users can complete the main booking tasks.
- How long each task takes.
- Where users experience difficulties.
- How many errors occur.
- Whether participants require assistance.
- How participants rate the usability of the system.

The results will help Group 34 identify improvements before final submission.

## 2. Scope

The UAT covers the following areas:

1. Viewing available movies and booking cinema seats.
2. Adding snacks to a booking.
3. Applying a promotional discount code.
4. Using the staff area to view screening information and locate bookings.

### Out of Scope

- Security penetration testing.
- Performance and load testing.
- Real payment transactions.
- Testing real customer information.
- Testing every possible browser and device.

## 3. Participants

Five participants will take part in the UAT. Participants will be identified using codes P1–P5.

| Participant Code | Test Name | Test Email |
|---|---|---|
| P1 | Kasun Perera | kasun.perera.uat@gmail.com |
| P2 | Nimesh Fernando | nimesh.fernando.uat@gmail.com |
| P3 | Chamodi Silva | chamodi.silva.uat@gmail.com |
| P4 | Tharindu Jayasinghe | tharindu.jayasinghe.uat@gmail.com |
| P5 | Dilshan Madushanka | dilshan.madushanka.uat@gmail.com |

**Privacy note:** These details should only be used if they are approved test identities controlled by the team. If they are real personal email addresses, keep them out of the shared project repository and use participant codes in reports.

### Participant Requirements

- Participants must not be developers of the system.
- Participants must be able to use a web browser.
- Participation must be voluntary.
- Participants must complete the consent form before testing.

## 4. Test Environment

**Frontend URL:** http://localhost:5173

**API Health URL:** http://localhost:4000/api/health

**Expected API response:**

`{"ok":true,"db":true}`

### Required Environment

- Computer or laptop.
- Supported web browser.
- Running Cinema Booking System.
- Working backend and database.
- Participant test accounts.
- Staff test account.
- Stopwatch or timer.
- Consent forms.
- Observation sheets.

### Pre-Test Checklist

- [ ] Frontend is accessible.
- [ ] Backend API is running.
- [ ] Database connection is working.
- [ ] Movies are displayed.
- [ ] IMAX screen is available.
- [ ] Screenings are available.
- [ ] Snacks are available.
- [ ] Promotion code AAAA is available.
- [ ] Participant accounts are ready.
- [ ] Staff account is ready.
- [ ] Test payment environment is configured if payment is part of the booking flow.

## 5. Existing Application Test Data

The following data has already been added to the Cinema Booking System and will be used during UAT.

### 5.1 Movies

| Movie Title | Genre | Duration (minutes) | Description |
|---|---|---:|---|
| Toy Story | Animation | 81 | Toys come to life |
| Jurassic Park | Adventure | 127 | Cloned dinosaurs escape |
| The Dark Knight | Crime | 152 | Batman faces the Joker |

### 5.2 Clients

| Participant Code | Test Name | Test Email |
|---|---|---|
| P1 | Kasun Perera | kasun.perera.uat@gmail.com |
| P2 | Nimesh Fernando | nimesh.fernando.uat@gmail.com |
| P3 | Chamodi Silva | chamodi.silva.uat@gmail.com |
| P4 | Tharindu Jayasinghe | tharindu.jayasinghe.uat@gmail.com |
| P5 | Dilshan Madushanka | dilshan.madushanka.uat@gmail.com |

### 5.3 Screen

| Screen Name | Rows | Seats |
|---|---:|---:|
| IMAX | 20 | 200 |

### 5.4 Existing Screenings

| Film | Screen | Date | Start Time | Price |
|---|---|---|---|---:|
| Toy Story | IMAX | 30/12/2026 | 11:07 | 100 |
| Jurassic Park | IMAX | 29/12/2026 | 11:08 | 100 |
| The Dark Knight | IMAX | 28/12/2026 | 11:08 | 100 |

### 5.5 Snacks

| Snack Name | Price | Stock |
|---|---:|---:|
| Popcorn | 50 | 50 |
| Chips | 40 | 30 |
| drinks | 25 | 30 |

### 5.6 Promotion

| Promotion Code | Discount | Usage |
|---|---:|---|
| AAAA | 10% | 0 of 30 |

**Important:** The observer should confirm that the data is still available before starting each session. Stock and promotion usage may change after bookings.

## 6. Test Accounts

Participants will use the test accounts prepared by the team.

A separate staff test account must be available for Task 4.

**Staff test email:** Use the configured staff test account.

**Staff test password:** Use the configured test password.

Do not include personal passwords or confidential login credentials in this document or the project repository.

## 7. UAT Tasks

Each participant must attempt all four tasks.

The observer must avoid giving instructions beyond the task scenario unless assistance is necessary.

### Task 1 – Book Movie Tickets

**Scenario:**

You want to watch Toy Story at the cinema. Find the movie, select its available IMAX screening on 30 December 2026 at 11:07, choose two available seats and complete the booking using the test payment process.

**Success Criteria:**

- Participant finds Toy Story.
- Participant selects the correct IMAX screening.
- Participant selects two available seats.
- Participant completes the booking.
- The system displays a booking confirmation.

**Maximum Time:** 300 seconds.

### Task 2 – Add Snacks

**Scenario:**

You are making a cinema booking and want to purchase popcorn as well. Add popcorn to your booking.

**Success Criteria:**

- Participant finds the snack selection area.
- Participant selects Popcorn.
- The snack is added successfully.
- The updated total is displayed correctly.

**Maximum Time:** 300 seconds.

### Task 3 – Apply a Promotion Code

**Scenario:**

You have received a promotional discount code. Apply the code AAAA to your booking.

**Success Criteria:**

- Participant finds the promotion code field.
- Participant enters AAAA.
- The system accepts the promotion code.
- The 10% discount is reflected in the booking total.

**Maximum Time:** 300 seconds.

### Task 4 – Staff Screening and Booking Management

**Scenario:**

You are working as a cinema staff member. Log in to the staff area, review the available screenings and locate the booking created during Task 1.

**Existing screenings to verify:**

- Toy Story – IMAX – 30 December 2026 at 11:07.
- Jurassic Park – IMAX – 29 December 2026 at 11:08.
- The Dark Knight – IMAX – 28 December 2026 at 11:08.

**Success Criteria:**

- Participant logs in using the staff test account.
- Participant accesses the staff area.
- Participant can view the screening information.
- Participant can locate the booking created during Task 1.

**Maximum Time:** 300 seconds.

## 8. Testing Procedure

Each participant will complete an individual session.

Expected session duration: approximately 25 minutes.

### Step 1 – Welcome

Welcome the participant and explain the purpose of the testing.

### Step 2 – Consent

Give the participant the consent form. Allow time to read it and ask questions.

Do not start testing until consent is provided.

### Step 3 – Introduction

Explain that:

- The system is being tested, not the participant.
- Participants should try to complete the tasks independently.
- The observer will record task times and errors.
- Assistance will be recorded if provided.
- Participants may stop at any time.

### Step 4 – Task Execution

Ask the participant to complete Tasks 1–4.

For each task:

1. Start the timer when the task begins.
2. Observe the participant.
3. Record errors.
4. Record whether assistance is required.
5. Stop the timer when the task is completed or the maximum time is reached.
6. Record the task outcome.

### Step 5 – SUS Questionnaire

After all tasks, ask the participant to complete the questionnaire in Section 9.

### Step 6 – Closing

Thank the participant and ask for any final comments or suggestions.

## 9. System Usability Scale (SUS)

Participants will rate each statement from 1 to 5.

| Rating | Meaning |
|---:|---|
| 1 | Strongly Disagree |
| 2 | Disagree |
| 3 | Neutral |
| 4 | Agree |
| 5 | Strongly Agree |

### Questionnaire

| No. | Statement | Rating (1–5) |
|---:|---|---|
| 1 | I think that I would like to use this system frequently. | |
| 2 | I found the system unnecessarily complex. | |
| 3 | I thought the system was easy to use. | |
| 4 | I think that I would need the support of a technical person to use this system. | |
| 5 | I found the various functions in this system were well integrated. | |
| 6 | I thought there was too much inconsistency in this system. | |
| 7 | I would imagine that most people would learn to use this system very quickly. | |
| 8 | I found the system very cumbersome to use. | |
| 9 | I felt very confident using the system. | |
| 10 | I needed to learn a lot of things before I could get going with this system. | |

### SUS Calculation

- Odd-numbered questions: subtract 1 from the answer.
- Even-numbered questions: subtract the answer from 5.
- Add all adjusted values.
- Multiply the total by 2.5.

**Formula:**

`SUS Score = Sum of adjusted scores × 2.5`

The final score ranges from 0 to 100.

## 10. Observation and Data Collection

One observation sheet must be completed for each participant.

### Task Outcome Codes

| Code | Meaning |
|---|---|
| C | Completed successfully without help |
| H | Completed with help |
| N | Not completed |

### Observation Sheet

**Date:** 2026/12/25

**Observer:** Hiran

| Task | Time (seconds) | Errors | Help Required (Yes/No) | Outcome (C/H/N) |
|---|---:|---:|---|---|
| Task 1 – Movie booking |1s |NO |NO |C |
| Task 2 – Add popcorn |1s |NO |NO |C |
| Task 3 – Apply AAAA |1s |NO |NO |C |
| Task 4 – Staff area |1s |NO |No |C |

**Additional observations:**

- Problems encountered:
- Error messages:
- Areas where the participant struggled:
- Participant suggestions:

## 11. Data Analysis

After all five sessions, the team will calculate:

- Task completion rate.
- Average task completion time.
- Total errors.
- Number of tasks completed with assistance.
- Number of tasks not completed.
- Average SUS score.
- Common usability issues.

Only actual observations and participant responses must be included in the results.

## 12. Privacy, Ethics and Change Log

### Privacy and Ethics

- Participation is voluntary.
- Participants may withdraw at any time.
- No audio or video recordings will be made.
- Participants will be identified using codes P1–P5.
- No real payment transactions will be made.
- Personal information must not be included in public project documentation.
- Signed consent forms must be stored securely outside the public repository.
- Confirm with the tutor whether additional ethics approval is required.

### Protocol Change Log

| Version | Date | Change Description | Approved By |
|---|---|---|---|
| 1.0 | 25/12/2026 | Initial UAT protocol based on the existing application test data | Group 34 |

---

**End of UAT Protocol – Group 34**