# Gameplay review: all 20 games (2026-12-11)

A critical look at what is fun and what is not in each game, how long a game lasts, and whether it ends
because it is too hard or drags because it is too easy, solo, with computer players and with four players.
Plan only: nothing in the games was changed. For art, see `dev/GRAPHICS-PLAN.md`.

## How this was checked

- **Simulated, not played by people.** Every game was run headlessly from `src/` (v0.6.10 + graphics plan,
  commit 04f8541) about 2,000 times, 5 seeds per setting, capped at 20 minutes. The computer players
  (`bot()` in each game, driven by `src/bots.js`) stood in for people.
- **Three kinds of "person"**: an *average* player (the Normal computer, skill 0.66) played at every
  difficulty, so the difficulty setting is the only thing that changes; a *novice* (the Story computer,
  skill 0.3) on Easy and Normal; and an *idle* player who presses nothing (how forgiving the game is).
- Modes: solo, two and four computers in co-op, a novice with three computers ("you plus bots"), and every
  versus rule set with 2 and 4 computers plus a novice against an expert.
- **Caveat:** a computer player is not a person. Where a result looks like a bot problem rather than a game
  problem, the notes say so. Vine Runners and Shaft Rescue have no computer players, so they were judged
  from the code and an idle run only. Everything here still needs a playtest with people
  (dev/PROGRESS.md says the same).

## The verdicts

Times are the median length of one game in minutes, on **Normal**, for an average player. 20+ = still going
after 20 minutes. Green = fun and working, amber = good but one thing spoils it, red = broken balance.

| # | Game | Verdict | Solo | 4 players | Versus | Main problem |
|---|---|---|---|---|---|---|
| 1 | Vine Runners | amber | 4 (timer) | 4 | - | One 4-minute run, then it is over; little reason to replay |
| 2 | Firefly Hedge | green | 5 | 4.5 | - | None big. Best-tuned game: Story 17, Arcade 1.8 |
| 3 | Fuel River | red | 1.2 | 1.4 | - | Too short. An idle plane dies in under a second; Arcade 30 s |
| 4 | Descent Wave | green | 4 | 1.5 | 2.5 | Fine solo; four ships under one formation die three times faster |
| 5 | Skyguard | red | 1.6 | 4 | - | Over in under 2 minutes even on Story; lost towns barely come back |
| 6 | Drift Field | amber | 1.8 | 1.2 | 1 | Cliff: Story 5.4, Hard 1.1, Arcade 0.4 |
| 7 | Iron Yard | red | 20+ | 20+ | 1 | Co-op never ends: a life every 5 kills outpaces deaths (112 deaths, still alive) |
| 8 | Fuse Catch | amber | 4.4 (novice) | 20+ | - | Game is fine; the computer team-mate never misses, so co-op with it never ends |
| 9 | Four Walls | red | 20+ | 20+ | 1 | Co-op never ends (a life every 2,500 pts); versus is a coin toss, some rounds 10 s |
| 10 | Shaft Rescue | amber | ~8 (idle) | - | - | Not simulated (no bot). Power timer is the only pressure |
| 11 | Maze Dash | amber | 20+ | 20+ | 2 | Versus races are great; co-op has no end and plays the same on every difficulty |
| 12 | Floe Builder | red | 20+ | 20+ | - | Far too easy: a life every 1,000 pts. Idle on Story lasts 14 minutes |
| 13 | Jungle Strike | amber | 2.4 | 20+ | - | Solo cliff (Easy 20+, Normal 2.4); four players almost never die |
| 14 | Brick Rain | amber | 8.5 | 1.7 | 6.4 | Solo and versus excellent; the shared co-op well jams in under 2 minutes |
| 15 | Apex Grand Prix | amber | 20+ | 20+ | 1.1 | Co-op never ends: +14 s per checkpoint always covers the lap |
| 16 | Night Drive | amber | 6.7 (won) | 4 (lost) | 4 | Solo always wins all 5 days, even a novice; 4 players always lose (shared speed) |
| 17 | Crossing Rush | amber | 2.5 | 1.1 | - | The computer can't fill the docks (no better than idle), so "with bots" is weak |
| 18 | Volt Maze | green | 3.2 | 4.9 | - | Good curve (Story 7.7, Arcade 1.9). More players make it easier, which is fine |
| 19 | Rink Rally | green | 6.2 | 4.7 | 1.6 | Fun. Bug: 4-player versus always ends in a DRAW |
| 20 | Hive Breaker | amber | 11 | 1.9 | - | Four players last a sixth as long as one; novice 40 s, expert never dies |

Score: 4 green, 11 amber, 5 red. No game is unfun at heart; most problems are numbers.

## What goes wrong across games

1. **Six co-op games never end for a decent player** (Iron Yard, Four Walls, Floe Builder, Apex GP, Maze Dash,
   and Fuse Catch with a computer). Extra lives or time come in faster than they go out, so there is no
   danger and no finish. Score climbs forever (Four Walls: 3.3 million points in 20 minutes).
2. **Four players often have a shorter game than one.** Team lives are `diff.lives + n - 1`: one player gets
   4 lives on Normal, four players share 7 (under 2 each), while enemies scale up by `crowd`. Worst: Hive
   Breaker (11 min solo vs 1.9), Brick Rain (8.5 vs 1.7), Descent Wave (4 vs 1.5), Night Drive (wins solo,
   loses with 4). The opposite also happens: Jungle Strike is 2.4 minutes solo but never ends with four.
3. **Difficulty cliffs.** Several games are over in about a minute on Normal and in seconds on Arcade
   (Fuel River, Drift Field, Skyguard, Jungle Strike solo). A first game that ends in 70 seconds feels unfair.
4. **Difficulty barely changes some games.** Maze Dash, Apex GP, Floe Builder and Four Walls last about the
   same on Story and Arcade; the setting does little there.
5. **Computer players are uneven.** Superhuman in Fuse Catch and Four Walls (they never miss); weak in
   Crossing Rush and Skyguard (barely better than pressing nothing). Playing "with bots" feels very
   different from game to game.
6. **No safe start.** Players start with no blink-shield (only a respawn gets one), so in Fuel River an
   idle plane dies in the first second, and in Drift Field and Descent Wave within a few seconds.
7. **Versus is mostly healthy:** 1 to 6 minutes, close scores, and skill wins (an expert beat a novice in
   every game, except Four Walls, where the novice won 2 of 5). Two things to check: Iron Yard (P1 won 14 of
   20 duels and none of 12 four-player games) and Drift Field (P2 won 10 of 12) may favour a start spot.

## Game by game

**1. Vine Runners.** Working: clear goal, a timer that makes you hurry. Not working: the game is one run of
24 random screens (4 minutes, 6 on Story) and then it is over, win or lose. Suggest: a best-time table per
seed, and a "next jungle" that is a bit harder after a win.

**2. Firefly Hedge.** The best balanced game: a smooth curve from 17 minutes on Story to under 2 on Arcade,
and four players last about as long as one. Suggest: keep it as the model for the others.

**3. Fuel River.** Fun idea, too punishing. Average player: 1.2 minutes on Normal, 30 seconds on Arcade; it
dies in the first second if it doesn't steer. Suggest: a 2-second shield at the start of every life; a
wide, straight first stretch; fuel drains a bit slower on Story and Easy.

**4. Descent Wave.** Solid solo (4 minutes on Normal, 10 on Story) and a close versus. With four ships the
game lasts 1.5 minutes. Suggest: give each extra player more of their own lives; spread starts wider.

**5. Skyguard.** Over in 1.6 minutes on Normal and 2 on Story; pressing nothing lasts 43 seconds, so skill
adds little. Lost towns come back only every 10,000 points, and a solo game usually ends under 4,000.
Suggest: rebuild one town every 3 waves; more ammo solo (one player gets only 2 bases); slower waves 1 and 2.

**6. Drift Field.** Classic feel, quick versus. Too steep: 5.4 minutes on Story, 1.1 on Hard, 26 seconds on
Arcade. Suggest: a short shield after each respawn that also pushes rocks away; flatten Hard and Arcade.

**7. Iron Yard.** Duels are good (about 1 minute, first to 10). Co-op has no stakes: the team earns a life
every 5 kills and never runs out (112 deaths in 20 minutes, still playing). Suggest: a life every 10 kills
with a cap of 5, or a set number of squads that ends in a win.

**8. Fuse Catch.** A great reflex game for a person: a novice lasts about 4 minutes on Normal. But the
computer team-mate never misses, so co-op with one never ends. Suggest: computer players miss now and then,
more on easy difficulties; the bomb speed cap after wave 8 may be too low for experts.

**9. Four Walls.** Co-op never ends: a life every 2,500 points while points pour in. Versus is too short and
random (rounds of 10 to 90 seconds; a novice beat an expert 2 of 5 times). Suggest: lives only from the
gem and the extra-life brick; 8 shields in versus instead of 5. The CI bot test failure in
dev/PROGRESS.md points the same way.

**10. Shaft Rescue.** Not simulated (no computer player). From the code: power drains in about 95 seconds a
life, so pace is set by the timer, and each shaft is longer than the last. Needs a playtest.

**11. Maze Dash.** Versus is the star: races of about 2 minutes with close scores across all five rule
sets. Co-op never ends and plays the same on every difficulty (31 to 34 mazes in 20 minutes either way).
Suggest: co-op ends after a set number of mazes, and harder settings bring faster or more hunters.

**12. Floe Builder.** No tension: 3 extra lives at the start plus one every 1,000 points means nobody runs
out; a player who presses nothing lasts 14 minutes on Story. Suggest: a life every 5,000 points with a cap.

**13. Jungle Strike.** Lots of good content, broken by player count. Solo: 20+ minutes on Easy but 2.4 on
Normal and 1.3 on Arcade. Four players: 20 minutes with 3 deaths. Also, at the fort no enemies come and
there is no clock, so a player hiding behind a tree can stall for good (the computer sat there 15+ minutes in 2 of 25 solo runs).
Suggest: enemy fire scales with player count; a softer solo Normal; fort waves or a timer.

**14. Brick Rain.** Solo (8.5 minutes, gentle curve) and versus (6 minutes, close) are excellent. Co-op in
one shared well jams in 1.7 minutes with four. Suggest: each player gets their own lane of the well, or
co-op gravity is slower (already an open idea in dev/PROGRESS.md).

**15. Apex Grand Prix.** Versus split screen is good but short (about 1 minute). Co-op never ends: each
checkpoint adds 14 seconds, always enough. Suggest: the bonus shrinks each lap, or the race has a finish.

**16. Night Drive.** Solo wins all five days at every difficulty, even for a novice. Four players share one
speed: any brake or bump slows everyone, so they fail on day 2 or 3. Suggest: the quota rises with
difficulty; in co-op, a bump slows only that car, or the team pools its passes.

**17. Crossing Rush.** Works for people, but the computer can't fill the docks (no better than pressing
nothing), which drags its team down. Solo is 2.5 minutes on Normal. Suggest: a better computer player
first, then judge the timer.

**18. Volt Maze.** Good: 3 minutes on Normal, room goals give a rhythm, four players last a bit longer.
Suggest: nothing urgent.

**19. Rink Rally.** Fun matches of about 6 minutes on Normal. Bugs: with four players in versus, team-mates
share a score, so the result is always DRAW (`standings()` checks for a draw before naming the team).
After a goal the puck waits on your side and nothing happens until you touch it. Suggest: fix the
team result; a short serve timer.

**20. Hive Breaker.** Solo is good (11 minutes on Normal, 20+ on Story). Four players last 1.9 minutes,
a sixth as long. The skill gap is huge: a novice lasts 40 seconds, an expert never dies. Suggest: the
mine and swirl hunt one player at a time; scale them less with player count.

## Plan, in order

1. **Fix what is broken:** Rink Rally 4-player DRAW; a start shield for every life (Fuel River first);
   Jungle Strike fort stall.
2. **Give endless co-op games an end:** Iron Yard, Four Walls, Floe Builder, Apex GP, Maze Dash. Fewer free
   lives, caps, or a finish line.
3. **Make four players fair:** rethink team lives (for example `diff.lives` each, shared); then Hive
   Breaker, Brick Rain, Descent Wave, Night Drive; and the reverse for Jungle Strike.
4. **Smooth the cliffs:** Fuel River, Skyguard, Drift Field, Jungle Strike solo. Target for an average
   player: about 5 to 10 minutes on Normal, 15+ on Story, 2+ on Arcade.
5. **Even out the computer players:** stronger in Crossing Rush and Skyguard, fallible in Fuse Catch and
   Four Walls; check the possible start-spot advantage in Iron Yard and Drift Field.
6. **Playtest with people**, 1 and 4 players, Story and Arcade, then retune.

To re-check after changes: run each game headlessly (import `GAMES` from `src/games/index.js`, build a
`Game` with `DIFFICULTIES[d]`, drive players with `makeBot(def, skillIndex, seed)`, step at 1/60 s) and
compare the minutes above.
