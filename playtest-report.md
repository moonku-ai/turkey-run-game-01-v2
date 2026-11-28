# Playtest report — Turkey Trot 2 (turkey-run-game-01 v2)

Date: 28 Nov 2026, ~07:50 WIB. Build: repo `moonku-ai/turkey-run-game-01-v2`
(tests + fixes in this session; game written from scratch by builder 27 Nov).

## Automated tests — 11/11 pass

`node --test tests/simulation.test.mjs`

- determinism: same seed + same inputs = identical snapshots
- autopilot finishes stage 1 in under 4 minutes
- **autopilot can escape all four stages** — escaped at t=80s, score 2944
- farmer chases when the turkey enters the vision cone
- hiding in a haystack keeps the turkey unseen and drops the alarm
- oven heat burns a life when the turkey lingers by the oven
- gobble scares the dog away
- corn decoy distracts the farmer (dog ignores it)
- near-miss blade pass pays +25 without costing a life
- screenshot poses build without throwing and land on the right screens
- stage count is four

## Browser playtest (Playwright, Chromium, 1280x720)

- Title screen loads, Enter starts the game, HUD/minimap/alarm render.
- ArrowRight 1s: turkey moves 215px (walk speed 215) — correct.
- Shift+ArrowUp dash 0.7s: stamina 140 → 116 (drain 34/s) — correct.
- Q gobble fires (cooldown 6s; dog-scare verified by unit test).
- E at the haystack (385,375): hidden = true; E again: hidden = false.
- 240 sim-seconds of idle stepping: no console errors, no page errors;
  an idle turkey at spawn is not insta-caught (farmer patrol stays away).
- 4 screenshots (1280x720 JPEG, 51–76 KiB each, ≤256 KiB): title, live
  chase in the Barn, Kitchen chase with both hunters, escape screen.

## Balance check

- Autopilot escape in 80s with lives to spare proves the game is
  completable; it still loses lives along the way (stage 0: 1 death,
  stage 1: 2–3, stage 2: 2, stage 3: 0 in the final run) — challenging
  but fair, not a cakewalk and not a wall.
- Stage 3 (Dining Room) was a kill box in the first build: every hide
  spot sat within ~150px of a patrol leg and the pie was unreachable
  inside the table walls. Fixed by moving the farmer patrol east
  (x=300 → 420, west strip is now the safe pocket), moving the hay to
  (150,600) and the pumpkin to (90,90), and moving the pie out of the
  table to (900,340). Autopilot then cleared stage 3 with 0 deaths.
- Knife dodge, hide, gobble, decoy, oven burn, near-miss, caught and
  escaped are all exercised by tests and/or the browser playtest.
- SFX: 7 earshot sounds, all `clean` (gobble, pickup, alarm, whoosh,
  win, caught, stage).

## Known cosmetic issues (not blockers)

- In the Kitchen screenshot the centre toast text overlaps the stage
  title pill for a moment.
- The minimap legend ("PETA — …") is partly hidden behind the minimap
  at the bottom-right corner.
- The escape screenshot's dimmed HUD behind the modal still says
  "Farmyard — Stage 1" (the pose builds the end screen from a fresh
  game); the modal itself shows the correct final score and time.

## Verdict

Gate: PASS. The game is complete, completable, and plays as designed.
Submit v2 — it is strictly stronger than v1 (4 stages vs 3, 3 hunters
vs 1, gobble/decoy/combo/alarm/gravy mechanics, real SFX, autopilot
escape proven in 80s vs v1's judge score 627.225, rank 677/4.864).
