# Rejoinary
**An offline timetable that replans the rest of your day after an interruption.** Record the minutes actually worked, keep appointments fixed, and see what no longer fits.

Rejoinary is a private, account-free planner for people balancing individual work and immovable commitments. It runs from an extracted folder. No sign-in, build step, paid API, network connection or always-on service.

![Rejoinary day plan after a 35-minute interruption, with two fixed appointments](docs/agenda.png)

## Start in 30 seconds
1. Extract the entire folder to a **stable location**. Double-click **index.html**. Use a current Chromium-based browser.
2. Choose **Try a sample day → Repair my day**. Set the interruption to **13:15**, delay **35 minutes**, paused task **Finish the client proposal**, and **15 minutes** of real progress. Write “Check the figure in section two.”
3. **Preview**: both appointments stay at 14:30 and 16:15. You can still schedule the proposal, but the 45-minute monthly budget review has no continuous slot. Apply or cancel; **Undo last change** restores the before state.
4. Exit the example and enter your own hours, time estimates and appointments. The example never touches your real plans.

**Coming back tomorrow:** choose **Carry forward → Preview destination** before moving unfinished work. See exactly where it will fit, which existing tasks move or lose their slots, and which work stays in the queue. **Change date or tasks** keeps your selection; **Cancel** leaves both dates alone. In **Can’t fit today**, **Find another day for this work** starts with just the unscheduled tasks selected.

[See a worked carry-forward example and screenshot](docs/carry-forward.md). To repeat school pickups or classes instead of moving them, use **Repeat routine**: it previews up to four weeks and skips already planned dates.

## How the parts fit together
- **Day plan:** use the monthly calendar or **Change date** to choose a day. **Agenda** shows exact time slots, immovable items, gaps and any overflow; edit a task directly on its row. **Task queue** also includes completed work. The time strip is scaled to the actual working window; the orange line is the planning point, not a live timer. Essential work is considered before normal and optional work. Equal priority uses entry order.
- **Day repair:** one checkpoint, actual minutes worked (not assumed), a ready-to-resume note and a before/after diff. Past time is unavailable; unfinished work stays in the queue. On today’s date, Done suggests the current wall-clock time (clamped to your planning window). Confirm or enter the exact planning point; marking a different date done leaves that date’s marker unchanged. Use Planning point to advance explicitly without finishing a task.
- **Daybook:** create, open and remove individual dates. Move unfinished tasks, preserving remaining time and return notes; or repeat selected work as a fresh routine, with clean estimates and **no** copied private notes.
- **Backup:** preview a validated local JSON snapshot before replacing. Carry backups between devices manually. The file is readable, not encrypted. Undo up to twelve local edits during a session.
- **Print:** clean printable view of the selected day's plan.

## What it deliberately does not do
No calendar integrations, tracking of your other apps, phone alarms, AI guesses, cross-device sync, encrypted vault, complex project dependency graphs, promise of demand, or proof of health/attention benefits. A slot is contiguous: the app tells you when something cannot fit rather than silently chopping it up. A person who needs Google/Outlook team scheduling, automatic syncing or project time sheets is better served by an established planner. Times are local wall-clock minutes, not timezone-aware events; no overnight shifts.

Browser storage belongs to the current origin/path and browser profile. Private browsing, clearing site data, moving/renaming the folder, or switching browsers may hide/remove plans. Export before doing so. For a stable HTTP origin with Python installed, run `python -m http.server 8765 --bind 127.0.0.1` **inside this folder** and always use http://127.0.0.1:8765/. File mode and HTTP mode have separate storage; transfer using Backup. Damaged local data is not silently replaced: a warning appears and edits stay in memory. Importing a valid backup offers a clearly marked memory-only option or, when the original bytes were readable, explicit Recover and save. The latter checks the originally observed snapshot is unchanged and verifies the newly written bytes before reporting success. A failed recovery never claims to have saved.

## Proof and engineering
- [Timetable design decisions & workflow references](docs/design.md)
- [Product rationale and alternatives](docs/product.md)
- [Data model, privacy and scheduling](docs/architecture.md)
- [Test results & coverage limits](docs/qa.md)
- [Next milestones](docs/roadmap.md)
- Node 18+: `node --test tests/core.test.js tests/carry.test.js` (no npm install needed).
- Optional browser acceptance: `CHROMIUM=/path/to/chromium python tests/browser.py` on a test machine with Python Playwright already installed. Run the same command with `tests/timetable.py` for the date navigator, ruler, queue and print tests. Use `tests/focus.py` for contrast of actual keyboard focus rings across desktop and narrow layouts. Run `tests/carry_ui.py` for the two-date preview, back/cancel, save, undo and stale-tab checks. Screenshots are in the companion QA bundle.

Development candidate 0.3.0-dev.1. MIT licensed. No telemetry, remote assets or accounts.
