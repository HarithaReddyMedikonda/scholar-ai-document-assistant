# Waypoint Fleet Management Prototype

This assignment artifact describes the runnable VS Code prototype at `frontend/src/components/FleetPrototype.tsx`, available at `/fleet` when the Vite frontend is running. It is not a deployed fleet product or a Retool app. Vehicle, driver, route, schedule, trip, report, and score values are invented examples. There is no GPS, vehicle, identity, dispatch, telematics, Retool, or fleet-service integration.

Research and evaluation status: no interviews, colleague tests, course rubric, operating jurisdiction, or authorized service integration were supplied. Statements about driver needs and work conditions below are **assumptions to validate**, not research findings. Real interviews and usability evaluation are **pending**. No fictional participant results are included.

## 1. Customer Journey Map

The map is a hypothesis for planning research, not a record of observed behavior. Assumed needs and pain points must be checked with drivers, fleet operations, and accessibility stakeholders.

| Stage | Driver goal / action | Likely thought (assumption) | Possible pain point (assumption) | Support / feedback in the prototype | Design opportunity to validate |
|---|---|---|---|---|---|
| Open the app | Check whose session this is and what data can be trusted. | “Is this my shift, and is this real vehicle data?” | A sample, stale value, or wrong driver could be mistaken for live information. | Driver, shift, vehicle, and a persistent Demo data banner appear together. The banner states that no service is connected. | Test whether source, freshness, and demo status are noticed before a driver acts. |
| Check shift and vehicle | Confirm unit, depot, shift window, and readiness before departure. | “Do I have the right vehicle today?” | Misassignment or unclear vehicle identifiers could delay a departure. | Assigned-unit card shows a sample unit, model, plate, depot, and shift. | Validate which identifiers are useful and how vehicle handover is confirmed. |
| Start a trip | Begin a trip only after parking safely and checking the assignment. | “I should not be tapping this while moving.” | A prominent control could invite an unsafe interaction or imply motion detection. | Start is disabled until the driver checks “I’m safely parked”; the screen warns that the app cannot detect motion. Success changes the status to “Trip in progress.” | Test comprehension of the self-confirmation and whether additional organizational safeguards are needed. |
| Monitor an active trip | Check status, start time, elapsed time, sample distance, and freshness. | “Is this current, and what is being recorded?” | Blank, delayed, or confusing values could be treated as accurate telemetry. | Active/inactive label, elapsed clock, demo distance label, freshness note, and data-state banner. | Validate which information is safe and necessary to show during a shift, preferably while parked. |
| End a trip | Finish only after parking and confirm the consequence. | “Will this save the trip, and can I undo it?” | An accidental stop could lose context or produce a misleading record. | Parked confirmation gates End trip. A dialog explains that confirmation adds a demo history entry; cancel keeps the trip active. | Test dialog wording, recovery needs, and how a real system would reconcile trip boundaries. |
| Review reports and history | Select a period, understand metrics, find a past trip. | “What does this score mean? Can I find Tuesday’s route?” | Scores without definitions or search with no reset path can undermine trust. | Week/Month range changes report values; definitions are linked from Reports; History supports search, status filter, and clear action. | Validate terminology, date expectations, useful filters, and whether a score is appropriate at all. |
| Get help and inspect privacy | Learn about data gaps, sources, purpose, access, and retention. | “Who can see location or use a score about me?” | An app may omit important monitoring, privacy, and escalation details. | Help explains metric limits, simulated offline/permission/stale/missing states, and disclosures an operator should provide. | Co-design notices, support routes, and access/retention explanations with drivers and the organization. |
| Account and sign-out | Leave a session without silently disrupting an active trip. | “Will signing out end my trip?” | A hidden consequence or silent stop could create an incomplete record. | During an active trip, a warning says signing out leaves the trip active in this browser session; the user can stay signed in or confirm. | Validate actual sign-out, handover, abandoned-trip recovery, and access-control policy with the operator. |

### Blank interview guide and notes template

**Status: pending. No interview has been conducted or represented here.** Use informed consent and the organization’s approved research process before collecting notes.

- Participant code (avoid unnecessary identifiers): ____________________
- Role / work context volunteered by participant: ____________________
- Date, interviewer, setting, consent confirmed: ____________________
- Preferred language / accessibility or accommodation offered: ____________________
- What does a typical shift and vehicle handover look like?  
  Notes: ____________________________________________________________
- When and where can you safely use a phone during a shift?  
  Notes: ____________________________________________________________
- What information do you check before starting or ending a trip?  
  Notes: ____________________________________________________________
- What do you do when a vehicle, route, signal, or data value seems wrong or missing?  
  Notes: ____________________________________________________________
- Which terms, metrics, filters, and support channels are familiar or unclear?  
  Notes: ____________________________________________________________
- What information about location, access, retention, or performance review do you expect?  
  Notes: ____________________________________________________________
- Participant’s own priorities / quotes (record only with permission):  
  Notes: ____________________________________________________________
- Follow-up questions, researcher reflections, and assumptions to check:  
  Notes: ____________________________________________________________

## 2. Task Analysis

Each workflow is a prototype hypothesis. Start/end controls require the driver to confirm parked use; a real app must not imply the checkbox detects vehicle motion.

### Start trip
- **Trigger:** Driver is preparing to depart on an assigned shift.
- **Prerequisites:** Correct driver and vehicle are verified; the vehicle is stationary in a safe place; any required real-world checks are complete.
- **Steps:** Open Home or Active trip; review shift and assigned Unit 204 demo information; check “I’m safely parked”; select Start trip.
- **Outcome / expectation:** Status becomes “Trip in progress,” a start time and elapsed timer appear, and the Active trip screen opens. The parked confirmation resets after start.
- **Errors / edge cases:** The control remains disabled if parked use is not confirmed. Wrong assignment, denied permission, offline, stale, and missing-data states are described and never silently substituted with zero. This prototype does not verify assignment, permission, movement, or a connection.

### View trip status
- **Trigger:** Driver needs to confirm whether a trip is active or check details while parked.
- **Prerequisites:** Open the app; park safely before interacting.
- **Steps:** Select Active trip; read the explicit active/inactive label, start time, elapsed time, illustrative distance, and data-freshness note.
- **Outcome / expectation:** The state is unambiguous. If a location-derived sample is unavailable, the UI says “Not available.”
- **Errors / edge cases:** Offline, permission-denied, stale, and missing samples have an explanation and suggested next step. There is no live telemetry, persistent server state, or motion detection.

### Stop trip
- **Trigger:** A trip has ended and the vehicle is safely parked.
- **Prerequisites:** A trip is active; driver is stationary in a safe place; “I’m safely parked” is confirmed again.
- **Steps:** Select End trip; review the confirmation; choose Keep trip active to cancel, or End trip to confirm.
- **Outcome / expectation:** Cancel preserves the active trip. Confirm ends it, resets the parked control, opens History, and prepends an illustrative trip record.
- **Errors / edge cases:** End trip stays disabled before parked confirmation. The modal explains the history record. A real system would need recovery for accidental stops, app closure, handover, and disputed boundaries; the prototype does not persist trips across reloads.

### Review metrics
- **Trigger:** Driver wants a summary for a recent period.
- **Prerequisites:** Select Reports; choose Week or Month.
- **Steps:** Read the visible date range; compare the score/trend and metric cards; select Metric guide to open Help & privacy definitions.
- **Outcome / expectation:** Period selection changes date range and illustrative sample values. Values and scores are marked as demo-only.
- **Errors / edge cases:** Missing or denied samples show “Not available,” not zero; the chart explains when it cannot render. These numbers are not a real driver evaluation or operational measurement.

### Check history
- **Trigger:** Driver wants to locate or review a previous trip.
- **Prerequisites:** Select History; use the search or status filter.
- **Steps:** Search by route, date, trip identifier, or status; optionally select Completed or Needs review; inspect the identifiable row; clear search and filters if no results.
- **Outcome / expectation:** Matching rows update as the query changes; an empty-state message suggests alternatives and offers a clear action.
- **Errors / edge cases:** A query with no results does not look like a loading failure. Seed trips are sample data; ending a trip adds a local demo record for the current page session only.

### Sign out
- **Trigger:** Driver is done with this demo session or is handing the device to someone else.
- **Prerequisites:** Open Account. A real deployment would also require its own authenticated session and device-sharing policy.
- **Steps:** Select Sign out; if a trip is active, read the warning that it remains active; choose Stay signed in or confirm Sign out.
- **Outcome / expectation:** Cancel returns to Account. Confirm signs out of the **demo session only**; an active trip remains active in current browser memory and can be managed after returning to the demo session.
- **Errors / edge cases:** No real account is signed in or modified. A production product must define active-trip ownership, shared-device cleanup, timeouts, and reauthentication rather than inheriting this prototype behavior.

## 3. Work Environment Description

These are design considerations and **unvalidated assumptions**, not findings about a particular fleet.

- **Road safety:** A driver may operate a moving vehicle. Avoid controls that demand attention while moving; do not make phone interaction, route lookup, or trip completion necessary on the road. No claim is made that this prototype detects motion, enforces a driving lockout, or meets any safety standard.
- **Parked use:** The intended interaction point is a safe parked location such as a depot or designated stop. The explicit checkbox is a prototype acknowledgement only; validate operational procedures and any future motion-based lockout separately.
- **Workflow:** A shift may include dispatch, vehicle inspection, handover, repeated stops, breaks, and a return-to-depot process. The sample app assumes one driver, one assigned vehicle, a shift window, and simple trip start/end; validate real trip-boundary rules.
- **Lighting:** Outdoor glare, low-light depots, bright vehicle displays, and night work are plausible conditions. Contrast and text need field evaluation under the actual device brightness and conditions.
- **Gloves / touch:** Drivers may wear work gloves. Controls use generous touch targets, but glove usability and one-handed reach have not been tested.
- **Connectivity:** Depots, rural routes, tunnels, and industrial buildings may have intermittent connectivity. Offline and stale states are local simulations; no synchronization, queue, or cached operational data exists.
- **Devices:** A phone is the assumed primary device, with responsive desktop layout for evaluation. Actual supported OS versions, screen sizes, mounted-device policies, and shared-device practices are unknown.
- **Culture and language:** Driver population, literacy, terminology, and preferred languages are unknown. Labels and examples are English-only; localization and plain-language review are pending.
- **Accessibility:** Keyboard focus, semantic labels, status text, contrast, responsive touch layouts, reduced motion, and non-color status cues are included. Screen-reader, zoom/reflow, contrast, cognitive accessibility, and assistive-technology testing have not been performed.
- **Privacy:** Location, work schedules, routes, vehicle identifiers, performance metrics, and driver identity can be sensitive. This demo fabricates examples and stores only in component memory. A real operator must explain collection, purpose, source, access, use in evaluation, retention, correction/deletion, and contact routes.
- **Regulatory / organizational context:** No jurisdiction, labor agreement, consent model, retention schedule, or organizational policy was provided. This document makes no legal determination; the deploying organization must obtain appropriate privacy, labor, accessibility, and safety review.

## 4. UI Elements and Functions

| Screen / element | Input or output and function |
|---|---|
| Shared header and navigation | Waypoint prototype identity, visible DEMO DATA cue, sample shift context, driver avatar, desktop side navigation, and five-item mobile navigation. Account is available in the desktop side navigation and header avatar. Active navigation is indicated by text, selected background, and `aria-current`. |
| Home: shift and vehicle card | Output: sample driver, depot, shift, assigned vehicle, sample plate, and readiness. These are all invented and not an assignment from an operator. |
| Home: trip card | Output: inactive or active state and a trip summary. Input: parked-use checkbox and Start trip / End trip. The action stays disabled until the checkbox is selected; the checkbox is a self-attestation, not a safety sensor. |
| Shared data banner | Output: persistent sample-data disclaimer, or explanatory Offline, Permission needed, Stale sample, or Sample unavailable state. Each state includes a suggested next step and explicit simulated freshness. State selection is available in Help & privacy; no actual OS permission, network, or service check is performed. |
| Active Trip | Output: active/inactive state, local start time, elapsed timer, illustrative distance, vehicle, and simulated freshness. Input: parked-use checkbox, Start trip, and End trip. The end dialog explains the record consequence; cancel preserves the active state. |
| Reports | Input: Week/Month segmented selection. Output: matching visible range, sample driving score/trend, chart, distance, trip count, duration, and invented efficiency index. Selecting Metric guide opens Help & privacy without a server or route reload. |
| History | Input: labeled search and status filter. Output: sample route, date/time, ID, distance/duration, and status; empty state offers “Clear search and filters.” Missing distance is “Not available.” A confirmed session trip is inserted at the top as “Illustrative local demo loop.” |
| Help & privacy | Output: plain-language definitions and demo limitations. A data-condition selector previews sample, offline, permission-denied, stale, and missing states and their next-step messages. Privacy checklist explains what a real operator should disclose. No support service or legal advice is represented. |
| Account / sign-out | Output: invented demo profile and assignment. Sign-out confirmation warns that an active trip remains active in current browser memory; cancel stays signed in. Confirm affects only the demo session, not a real account. |
| Accessibility and responsive behavior | Semantic headings/labels, keyboard focus rings, touch-friendly controls, aria-current/pressed/live status where appropriate, visible text status in addition to color, mobile bottom navigation, and reduced-motion handling. No formal accessibility audit has been conducted. |

**Missing / unavailable data:** Never infer zero from an absent value. Location-derived distance and report measures show “Not available” for simulated permission denial/missing data; a missing chart has an explanatory message rather than an empty graph. A real app needs a source, timestamp, retry path, and data-quality policy for every metric.

**Offline / permission / stale states:** These are intentionally selectable demo conditions. The banner identifies each condition and tells the user a reasonable next step. This prototype does not request device permissions, verify connectivity, fetch data, retry, or sync.

## 5. Main Screen Sketches

Low-fidelity layouts below correspond to the actual prototype screens and interactions. Labels marked “sample” in the sketch refer to values visibly marked demo in the app.

### Home

```text
┌─────────────────────────────────────────────────────────────┐
│ WAYPOINT.   DEMO DATA                 SHIFT 06:00–14:00  MC │
├───────────────┬─────────────────────────────────────────────┤
│ Maya Chen     │ [i] Demo data · no fleet service connected  │
│ Home          │                                             │
│ Active trip   │ SUNDAY, NOVEMBER 29 · SAMPLE SHIFT          │
│ Reports       │ Your shift, at a glance          DEMO SHIFT │
│ History       │ Check your demo assignment before setting off.│
│ Help          │ ┌────────────────────┐ ┌──────────────────┐ │
│ Account       │ │ VEHICLE · DEMO     │ │ TRIP STATUS      │ │
│               │ │ Unit 204 · sample  │ │ No active trip   │ │
│               │ │ Shift / depot     │ │ Start trip       │ │
│               │ │                   │ │ □ I’m parked     │ │
│               │ └────────────────────┘ └──────────────────┘ │
│               │ Driving snapshot: distance / trips / score  │
│               │ Demo sample values + freshness note         │
└───────────────┴─────────────────────────────────────────────┘
```

### Active Trip

```text
┌─────────────────────────────────────────────────────────────┐
│ ACTIVE TRIP · UNIT 204                       IN PROGRESS    │
│ ┌─────────────────────────────────────────────────────────┐ │
│ │ TRIP IN PROGRESS                     SIMULATED           │ │
│ │ TIME ELAPSED                                             │ │
│ │ 12m 08s                                                  │ │
│ │ Started 06:14     Distance sample 18.4 km     Unit 204  │ │
│ │ 18.4 km is illustrative, not live GPS or odometer data.  │ │
│ │ [End trip]                                               │ │
│ └─────────────────────────────────────────────────────────┘ │
│ □ I’m safely parked                     Required to end    │
│ [Shield] Please use this app only while safely parked.      │
│ Data freshness: simulated       Connection: no live service │
│ Mobile: fixed Home / Trip / Reports / History / Help nav    │
└─────────────────────────────────────────────────────────────┘
```

### Reports / History

```text
REPORTS                                      [Week] [Month]
Nov 23 – Nov 29, 2026 · Date range · demo data
┌────────────────────────┬────────────────────────────────────┐
│ DRIVING SCORE · DEMO   │ Daily distance sample · illustrative│
│ 88 / 100  +4 pts       │  ▃  ▅  ▃  ▇  ▅  █  ▄                │
└────────────────────────┴────────────────────────────────────┘
Distance · Trips · Time · Efficiency index (demo values)
What do these metrics mean? → Metric guide

HISTORY
[ Search trips, routes or dates                ] [Filter: All]
● North depot → Riverside       42.6 km  [✓ Complete]
  Nov 28, 2026 · 07:12 · DEMO-241
● North depot → Lakeside        36.1 km  [! Review]
  Nov 26, 2026 · 08:04 · DEMO-239
If empty: “No matching trips” + [Clear search and filters]
```

On the actual app, Reports and History are separate screens within the same responsive shell; the sketch groups them to show their report controls and identifiable searchable rows together.

## 6. Retool Prototype Build Guide

**Retool status:** Retool was not available or authorized in this task. No Retool app was created, tested, published, or shared. The runnable implementation is a React/Vite VS Code prototype. The steps below describe how to recreate **one main Home screen** in an authorized Retool workspace; they are not evidence of a Retool build.

1. Create a new Retool app in the organization-approved workspace. Use one main page named “Driver Home”; do not connect to a real fleet source for this sample.
2. Add a header with a text brand “Waypoint”, a `DEMO DATA` badge, sample shift context, and a driver profile label. Add a persistent alert/banner: “Illustrative samples only · no vehicle or fleet-service connection.”
3. Use a two-column container on desktop that stacks on narrow screens. Add a vehicle card with sample Unit 204, a mock vehicle label, sample depot, shift times, and a visible “Sample” cue. Add a trip-status card with inactive/active state, start time, and elapsed-time display.
4. Create a local JavaScript mock object (not an API resource) with fabricated values, for example `{ driver: "Maya Chen", vehicle: "Unit 204", distanceKm: 167, trips: 8 }`. Label the object and all displayed values as demo data; do not use plausible production identifiers or real driver data.
5. Add a checkbox “I’m safely parked” and a Start trip button. Disable Start unless the checkbox is true. On click, set local temporary state `tripActive = true` and `tripStartedAt = new Date()`, then show “Trip in progress.” Reset the checkbox after the start action. Include persistent text: “Only use trip controls while safely parked. This demo does not detect vehicle motion.”
6. When active, show a separate End trip button, gated by the same parked checkbox. Open a confirmation modal with “Keep trip active” and “End trip.” Cancel leaves `tripActive` true; confirm sets it false and shows a notice that a sample history record would be added. If building a single screen only, show the confirmation/notice on that page rather than implying other working pages exist.
7. Include an explicit sample-data status select (Demo sample / Offline / Permission denied / Stale / Missing). Update the banner and sample fields locally. For permission-denied or missing values, show “Not available,” never `0`. The control simulates a condition; do not request an actual device permission or claim real connectivity.
8. Add a small snapshot section using only the labeled mock object. Use Retool’s responsive containers and accessible labels. Prefer an explicit text status (for example “Needs review”) rather than relying on color alone. Validate button disabled states, cancellation, confirmation, and missing-value handling with a colleague before any real integration.

Use the Retool organization’s current component/action names and approved access controls. Do not connect real employee, location, vehicle, or performance data without authorization, privacy review, clear disclosure, and an approved data source.

## 7. Evaluation Report

**Status: pending.** No colleague test was run and no findings, participant, grade, or rubric are claimed. Complete this section only after an approved evaluation. Record observed behavior separately from interpretation and recommendations.

### Colleague test script

**Preparation:** Obtain consent to observe; explain that this is a VS Code demo with invented values and no tracking. Ask the colleague to use a phone-sized viewport if available. Do not ask them to interact while driving. Avoid collecting personal or employment-sensitive information.

**Opening prompt:** “Please use this prototype as if you were checking your shift while safely parked. Think aloud if comfortable. There are no wrong answers; I’m evaluating the interface.”

1. On Home, identify the assigned vehicle, depot, shift, and whether the data is live or sample.
2. Start a trip. If the control is disabled, explain what you think is required and proceed only as a parked-use scenario.
3. Open Active trip and describe the status, start time, elapsed time, distance source, and freshness.
4. Select End trip, then cancel. Explain what you expect the trip status to be.
5. End the trip and find the newly added item in History. Search for a route or an ID that does not exist, then clear the search.
6. Open Reports, switch Week to Month, and describe the date range and what the driving score and efficiency index mean.
7. Open Help & privacy. Preview Offline, Permission denied, Stale, and Missing states. Explain what you would try next and whether any displayed value looks like zero.
8. Start another demo trip. Open Account and choose Sign out. Describe what you think happens to the active trip; cancel the dialog.
9. Ask: “What would you want the fleet operator to explain before using a real version?” Do not treat answers as legal advice or representative research.

**Observer guidance:** Do not coach unless the participant is blocked; note exact labels they use, first action, hesitation, errors, requests for help, unsafe-use concern, and completion outcome. Ask a neutral follow-up (“What made you choose that?”). Debrief and remind them all data is invented.

### Blank usability-test record

- Session code (no unnecessary identity): ____________________
- Date / facilitator / device / viewport: ____________________
- Consent and demo limitations explained: ____________________
- Accessibility needs / language preference offered: ____________________
- Participant role/context (volunteered): ____________________

| Task | Completed? | Time / hesitation | Errors / recovery | Help needed? | Direct quote / observation |
|---|---|---|---|---|---|
| Identify shift, vehicle, and data source | ____ | ____ | ____ | ____ | ____ |
| Start trip | ____ | ____ | ____ | ____ | ____ |
| Explain active trip data | ____ | ____ | ____ | ____ | ____ |
| Cancel and confirm end trip | ____ | ____ | ____ | ____ | ____ |
| Search, no-results state, clear history | ____ | ____ | ____ | ____ | ____ |
| Compare Week and Month reports | ____ | ____ | ____ | ____ | ____ |
| Interpret simulated data states | ____ | ____ | ____ | ____ | ____ |
| Understand active-trip sign-out warning | ____ | ____ | ____ | ____ | ____ |

- Most understandable element: ____________________
- Most confusing element / label: ____________________
- Safety concern or distraction risk: ____________________
- Missing help/privacy information: ____________________
- Satisfaction (participant-defined scale and reason): ____________________
- Researcher interpretation (separate from observed facts): ____________________
- Follow-up / severity / owner: ____________________

### Blank evaluation report template

**Evaluation date and method:** ____________________  
**Participants / context (de-identified):** ____________________  
**Prototype version / device / viewport:** ____________________  
**Limitations and consent process:** ____________________

| Evaluation dimension | Evidence observed (quote/task/behavior) | Rating / impact | Proposed change | Retest needed |
|---|---|---|---|---|
| Consistency and standards | ____ | ____ | ____ | ____ |
| Feedback and visibility of system status | ____ | ____ | ____ | ____ |
| Recognition / minimizing memory load | ____ | ____ | ____ | ____ |
| Learnability and task completion | ____ | ____ | ____ | ____ |
| Satisfaction and confidence | ____ | ____ | ____ | ____ |
| Help facilities and metric explanations | ____ | ____ | ____ | ____ |
| Error handling, cancel, and recovery | ____ | ____ | ____ | ____ |
| Menu / command / control labeling | ____ | ____ | ____ | ____ |
| Safe parked-use comprehension | ____ | ____ | ____ | ____ |
| Data freshness, permissions, and missing values | ____ | ____ | ____ | ____ |
| Privacy transparency and sign-out consequences | ____ | ____ | ____ | ____ |
| Keyboard, screen-reader, contrast, touch, and zoom | ____ | ____ | ____ | ____ |

- Findings supported by evidence: ____________________
- Unvalidated assumptions remaining: ____________________
- Highest-priority issue and rationale: ____________________
- Changes made / deferred and why: ____________________
- Retest plan and success criteria: ____________________
- Real interviews completed? **Pending / update only when conducted:** ____________________
- Usability evaluation completed? **Pending / update only when conducted:** ____________________

Do not fill this template with invented participants, results, legal conclusions, Retool deployment claims, or service integrations. Report only what was actually observed and tested.
