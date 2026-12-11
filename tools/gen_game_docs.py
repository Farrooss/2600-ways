#!/usr/bin/env python3
"""Writes docs/games/*.md (and docs/.games.json) from the data below. Maintainer tool.
Usage: python3 tools/gen_game_docs.py   (run tools/howto.mjs first: it writes tools/howto.json,
the captions of the step-by-step clips)."""
import os, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'docs', 'games')
os.makedirs(OUT, exist_ok=True)
STEPS = json.load(open(os.path.join(HERE, 'howto.json')))

LIVES = "[shared lives](../guide.md#lives-and-respawning)."

G = [
dict(id='vine-runners', title='Vine Runners', genre='Jungle platformer',
 tag="Run a 24-screen jungle, swing over tar pits and grab every treasure before time runs out.",
 goal="Pick up **every treasure** before the timer hits zero. The jungle is 24 screens wide and loops, so you can go left or right.",
 how=["When you run off the screen edge, the whole team moves to the next screen. Lit squares on the map bar still hold a treasure.",
      "**Tar pits:** several runners can share a vine. The first hangs at the tip, the others higher up, sliding down as the one below lets go.",
      "**Crocodile ponds:** hop across on the heads, only while the jaws are shut.",
      "**Rolling logs:** jump them. A hit stops you briefly and costs 100 points.",
      "**Fires and snakes:** jump them; touching one costs a life."],
 controls=[('Run', 'Left / right'), ('Jump', 'A or up'), ('Grab a vine', 'Jump into it'), ('Let go of a vine', 'A or down')],
 score=[('Gold bar', '2,000'), ('Ring', '3,000'), ('Gem', '5,000'), ('Every treasure found', '50 per second left on the clock')],
 winlose="You win when the last treasure is picked up. The game ends when the clock hits zero or the team runs out of " + LIVES,
 coop=["On tricky screens, one player waits on safe ground while another tries the vine."],
 diff=["**Story, Easy:** about 7½ and 6½ minutes. **Normal:** 4 minutes. **Hard / Arcade:** about 3½ minutes.",
       "Higher levels: logs roll faster and crocodiles snap more often."],
 tips=["Check the map bar first: the nearest treasure may be to the left.",
       "Let go of a vine as it swings toward where you want to go.",
       "Crocodile jaws keep a steady beat. Watch one cycle, then jump."],
 faq=[('I keep falling off the vine.', "Jump *into* it while it swings toward you. You hold on until you press A or down.")]),

dict(id='firefly-hedge', title='Firefly Hedge', genre='Maze chase',
 tag="Gather dew in a night-garden maze while spiders hunt you. After three gardens, the garden fights back.",
 goal="Pick up **every drop of dew** in the garden. Each new garden is a little faster. After three, **part two** begins, with new gardens and tricks. Play for score.",
 how=["Your firefly flies on until a hedge stops it. Hold a diagonal to take either way without stopping; at a one-way bend, pushing into the hedge takes it.",
      "Spiders leave the **web** in the middle one by one. Now and then they rest in their corners for a few seconds.",
      "There is a **moonflower** in each corner. A spider you catch rolls back to the web.",
      "Spiders are slow in the **side tunnels**.",
      "Twice per garden a **berry** appears below the web for a few seconds. Fly over it for a bonus.",
      "From **part two** on, your fireflies are a little faster.",
      "**New gardens** (part two): four mazes take turns, each its own colour. In the cyan one, the top and bottom edges lead round too.",
      "**Thorn gates** (part two) blink just before they shut.",
      "**Unpredictable spiders** (part two): each picks a new way to hunt every time it leaves the web, and they never rest in their corners.",
      "**Sticky webs** (part two) slow you to half speed.",
      "**The runaway beetle** (part two) replaces the berry and enters through a side tunnel."],
 controls=[('Fly', 'Stick, arrows or WASD (your zone)'), ('Turn', 'Press the direction before the opening'), ('Turn back', 'The opposite direction, any time'), ('Skip a story scene', 'A')],
 score=[('Dew', '10'), ('Seed (part two)', '50'), ('Moonflower', '50'), ('Scared spider', '200, 400, 800, 1,600 (one moonflower in a row)'), ('Berry or beetle', '100 in garden 1, more in later gardens (up to 5,000)'), ('Garden cleared', '1,000 × the garden number')],
 winlose="Gardens keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Dew counts for the team: split up and clear different parts.",
       "One moonflower scares the spiders for everyone, so everyone can hunt.",
       "Each spider chases the nearest firefly, so one player can lure them away while the others gather dew."],
 diff=["Higher levels: faster spiders, and more of them. On Story and Easy the moonlight lasts longer.",
       "Each garden is a little faster than the last, with shorter moonlight."],
 tips=["Save moonflowers until spiders are close, to catch several at once.",
       "Each spider hunts its own way: one heads straight for you, one cuts you off, one wanders, one keeps its distance.",
       "Part two: don't plan an escape through a blinking thorn gate. Spiders are not slowed by their own webs.",
       "Part two: corner the beetle from two sides."],
 faq=[('Where did Firefly Hedge II go?', "It is now part two: clear three gardens and it begins.")]),

dict(id='fuel-river', title='Fuel River', genre='Scrolling river shooter',
 tag="Fly a squadron up a winding river, blow up bridges and keep the shared fuel tank full.",
 goal="Fly as far upriver as you can. Shoot what is in your way, blow up each **bridge** to reach the next section, and don't run out of **fuel**.",
 how=["The river scrolls toward you. Touching a bank destroys your jet.",
      "Boats, helicopters and jets cross the river. Shoot or dodge them; a collision costs a life.",
      "The team shares **one fuel tank** (gauge at the bottom). When it is empty, every jet goes down.",
      "Speed is the squad's average: the more players hold up, the faster everyone goes; holding down slows the squad."],
 controls=[('Steer', 'Left / right'), ('Speed up / slow down', "Up / down (the squad's average counts)"), ('Fire', 'A')],
 score=[('Boat', '30'), ('Helicopter', '60'), ('Jet', '100'), ('Fuel depot', '80'), ('Bridge', '500')],
 winlose="The river never ends: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Spread across the river to shoot everything before it reaches you.",
       "Agree who takes each depot, or someone may shoot the fuel you need.",
       "Flying fast burns fuel faster."],
 diff=["Higher levels: faster scrolling, more enemies, faster fuel burn.", "The river speeds up a little with every bridge."],
 tips=["Watch the gauge, not just the enemies: most runs end with an empty tank.",
       "Where the river splits round an island, pick your side early.",
       "Slow down before narrow sections."],
 faq=[]),

dict(id='descent-wave', title='Descent Wave', genre='Fixed shooter',
 tag="Shoot down a marching formation of drones before it lands.",
 goal="Destroy every drone before one reaches the ground, wave after wave.",
 how=["The formation marches side to side, steps down at each edge, and speeds up as it thins out.",
      "Drones drop bombs aimed near you. **Bunkers** block shots but crumble.",
      "A saucer sometimes crosses the top. Hit it for a surprise bonus.",
      "Bunkers are rebuilt every three waves."],
 controls=[('Move', 'Left / right'), ('Fire', 'A')],
 score=[('Bottom-row drone', '10'), ('Middle-row drone', '20'), ('Top-row drone', '30'), ('Saucer', '50, 100, 150 or 300'), ('Wave cleared', '500 × wave number')],
 winlose="Waves keep coming: play for score. The game ends if a drone lands, or when the team runs out of " + LIVES,
 coop=["Each player has a cannon. Split the formation: one player per side.",
       "Clear the edge columns first: the formation then marches further before it steps down."],
 diff=["**Story, Easy:** two shots in the air per cannon instead of one.", "Higher levels: faster march, more bombs, better aim."],
 tips=["The last drones move very fast. Wait under them instead of chasing.",
       "Shoot a slot through a bunker to fire from cover."],
 faq=[('Why can I not fire?', "Your last shot is still in the air. On Normal and harder, each cannon has one shot at a time.")]),

dict(id='skyguard', title='Skyguard', genre='Missile defence',
 tag="Guard six towns from falling warheads with interceptor bursts.",
 goal="Keep at least one of the **six towns** standing against the falling warheads.",
 how=["A burst destroys warheads that fly into it, so aim a little **ahead**.",
      "Each base has limited ammo per wave. If yours is empty, the nearest base with ammo fires for you.",
      "From wave 3 some warheads split into several.",
      "Every 10,000 points, a destroyed town is rebuilt."],
 controls=[('Move crosshair', 'Stick or arrows'), ('Fire interceptor', 'A')],
 score=[('Warhead destroyed', '25'), ('End of wave', '100 per standing town + 5 per unused interceptor'), ('Every 10,000 points', 'A bonus town')],
 winlose="Waves keep coming: play for score. The game ends when every town is gone. The HUD shows **TOWNS** instead of lives.",
 coop=["Each player has a crosshair and a base. Divide the sky: left, middle, right.",
       "Bases share ammo, so don't waste shots: a teammate may need them later in the wave."],
 diff=["Higher levels: more warheads, falling faster. More players also means more warheads."],
 tips=["One good burst can catch several warheads.", "Save some ammo for the low warheads at the end of the wave."],
 faq=[('My interceptor did nothing.', "The burst is brief. Aim where the warhead will be, not where it is.")]),

dict(id='drift-field', title='Drift Field', genre='Vector space shooter',
 tag="Drift through a wrap-around asteroid belt, splitting rocks into smaller, faster pieces.",
 goal="Clear every rock to move on to the next, bigger field.",
 how=["Your ship keeps drifting after you let go. Rocks split from big to medium to small.",
      "A saucer sometimes flies across and shoots. From field 3 a small, accurate saucer can appear.",
      "**Hyperspace** (B) jumps you to a random spot. Last resort: on Normal and harder it has a small chance of destroying your ship."],
 controls=[('Turn', 'Left / right'), ('Thrust', 'Up'), ('Brake', 'Down'), ('Fire', 'A'), ('Hyperspace', 'B')],
 score=[('Big rock', '20'), ('Medium rock', '50'), ('Small rock', '100'), ('Large saucer', '200'), ('Small saucer', '1,000'), ('Field cleared', '250 × field number')],
 winlose="Fields keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Spread out and cover each other's blind spots.", "Don't split every big rock at once: a screen full of small rocks is hard to survive."],
 diff=["**Story, Easy:** hyperspace is always safe.", "Higher levels: more and faster rocks, and the saucer aims better."],
 tips=["Use the brake: most losses come from drifting into a rock.", "Finish off small pieces before splitting the next big rock."],
 faq=[]),

dict(id='iron-yard', title='Iron Yard', genre='Tank arena',
 tag="Lead a tank platoon against enemy squads in a walled yard where shells bounce.",
 goal="Destroy every tank in each enemy squad. Each squad is bigger than the last.",
 how=["Shells **bounce once** off walls, so you can hit a tank round a corner. So can the enemy.",
      "From squad 5 some enemy tanks are armoured and take two hits.",
      "Every **fifth** enemy tank destroyed gives the team **one extra life**, up to 9 lives.",
      "Enemy shells can hit enemy tanks. You get no points for those, but they count toward the squad and your extra lives."],
 controls=[('Drive forward / back', 'Up / down'), ('Turn', 'Left / right'), ('Fire', 'A')],
 score=[('Enemy tank', '100 × squad number'), ('Squad cleared', '300 × squad number')],
 winlose="Squads keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Advance together: two tanks on one enemy win the duel.", "Use walls as cover while a teammate draws fire."],
 diff=["Higher levels: more enemy tanks, faster, firing more often and aiming better."],
 tips=["Bank a shot off a wall to hit a tank behind cover.", "Keep moving: enemies aim where you are."],
 faq=[('My shell came back and hit me?', "It can: a bounced shell hits any tank, yours included.")]),

dict(id='fuse-catch', title='Fuse Catch', genre='Reflex catcher',
 tag="Catch every lit bomb a grinning bomber drops, faster and faster.",
 goal="Catch every bomb in each wave. Waves get longer and faster.",
 how=["Each player has their own stack of buckets, so more players cover more ground.",
      "If a bomb hits the ground, every falling bomb explodes, the team loses a bucket and play drops back one wave. That wave is half as long, so you climb back quickly.",
      "Clearing a wave earns a bucket (up to 9 in stock).",
      "Every **1,000 points** a lost bucket comes back (never more than you started with).",
      "The HUD shows **BUCKETS**, the team's shared stock. Each player has a stack of 3 while the stock is 3 or more; the rest wait in reserve. Below 3, every stack shrinks to match."],
 controls=[('Move buckets', 'Left / right'), ('Move buckets (touch, playing on your own)', 'Drag with a finger on or just next to your buckets')],
 score=[('Bomb caught', 'The wave number (1 in wave 1, 2 in wave 2...)'), ('Wave cleared', '100 × wave number and a bucket'), ('Every 1,000 points', 'A lost bucket back')],
 winlose="Waves keep coming: play for score. The game ends when the team runs out of buckets.",
 coop=["Split the rooftop: each player covers their own stretch.", "Don't all chase the same bomb."],
 diff=["Bucket stock: Story 6, Easy 5, Normal and Hard 4, Arcade 3, plus 1 per extra player.", "Up to wave 8, each wave the bombs fall faster and come more often. After that the speed holds, but waves keep getting longer.",
       "Higher levels: bombs fall faster and come more often."],
 tips=["Watch the bomber, not the bombs: they fall straight down from it.", "Move in short taps, not long slides."],
 faq=[]),

dict(id='four-walls', title='Four Walls', genre='Paddle and bricks',
 tag="Guard the arena walls with paddles and break into the brick fortress in the middle.",
 goal="Break the fortress bricks, then hit the **gem** at its heart.",
 how=["Each player guards one wall with a paddle. Unguarded walls bounce the ball back.",
      "Alone, you guard the bottom wall and the fortress sits high up, so the ball takes longer to return. Two players guard left and right. With three or four: P1 bottom, P2 top, P3 left, P4 right.",
      "Paddle edges send the ball off sharply.",
      "The fortress is **hollow**: walls three bricks thick (more on later fortresses), with an empty room round the gem. Get a ball inside and it does the work for you.",
      "**Faint dots** show where every ball is going. When one heads for your paddle, the dots continue in your colour along its bounce: move the paddle to swing the line onto the bricks.",
      "**Crystal bricks** (white diamond) blow up every brick around them and set off nearby crystals.",
      "**Two dots** on a brick: it splits the ball (**MULTI-BALL**; into three on the first two fortresses).",
      "**Capsule** bricks drop a **power-up** toward your wall: **B** two extra balls, **G** guns, **L** laser (shoots through several bricks), **W** wide paddle, **F** fireball (balls smash straight through bricks), **+** an extra life. Guns and laser fire by themselves for a few seconds (time left shown by your paddle).",
      "The first two fortresses are full of crystals, multi-ball bricks and power-ups; later ones have fewer.",
      "When under a third of the bricks are left, the **gem glows**: hit or shoot it and the rest of the fortress falls with it.",
      "You lose a life only when the **last ball in play** gets past a paddle. Losing extra balls costs nothing.",
      "**With 2–4 players** each fortress starts with **one ball**. Another joins about every 15 seconds (sooner on harder difficulties), up to one per player. A lost ball lowers the count by one. New balls wait a moment on the paddle and start a little slower."],
 controls=[('Move paddle', 'Left / right (bottom and top walls), up / down (side walls)'), ('Serve', 'A')],
 score=[('Brick', '10 × ring × fortress number (inner rings are worth more), also for bricks a crystal blows up'), ('Gem', '2,000 (plus the bricks it brings down)'), ('Fortress cleared', '1,000 × fortress number and **one extra life**')],
 winlose="Fortresses keep coming: play for score. The team gets a life for every fortress cleared and every 2,500 points. The game ends when the team runs out of " + LIVES,
 coop=["Call out where the ball is heading: that player needs to know.", "With multi-ball, watch only your own wall.", "Losing the last ball costs a shared life, so put the steadiest player on the weakest wall."],
 diff=["**Story, Easy:** paddles are 30% longer.", "Higher levels and later fortresses: faster ball."],
 tips=["Hit with a paddle edge to steer the ball into a gap.", "Line the bounce dots up with a crystal: one hit clears a whole patch.", ],
 faq=[]),

dict(id='shaft-rescue', title='Shaft Rescue', genre='Cave flyer',
 tag="Fly down a collapsing mine shaft on rotor-packs to rescue a trapped miner.",
 goal="Reach the **miner** at the bottom of each shaft before your rotor power runs out.",
 how=["Never touch the **glowing walls**: they are deadly.",
      "Dynamite has a short fuse, and its blast hurts you too: **get away**.",
      "The team shares one power gauge (POWER in the HUD) that drains over time. If it runs out, every player loses a life and the gauge recharges.",
      "The camera follows the deepest player and pulls stragglers along."],
 controls=[('Move', 'Left / right'), ('Rotor lift', 'Hold up'), ('Laser', 'A'), ('Dynamite', 'B (6 sticks per shaft)')],
 score=[('Critter', '50 (laser) or 75 (dynamite)'), ('Wooden wall blasted', '75'), ('Miner rescued', '1,000 + power left × 1,000 × shaft + 50 per unused stick')],
 winlose="Shafts keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Each player has their own dynamite. Take turns so you don't blow each other up.",
       "One player lasers critters while another handles walls."],
 diff=["Higher levels: more and faster critters, and power drains a little faster."],
 tips=["Lasering a wall is slow but safe. Save dynamite for when power is low.",
       "Fall instead of flying where you can: gravity is free."],
 faq=[]),

dict(id='maze-dash', title='Maze Dash', genre='Maze race',
 tag="Get the whole team through a new maze every round. Co-op has no enemies, just the clock.",
 goal="Get **every player** out through the gap in the right-hand wall before time runs out.",
 how=["Each round is a new maze.",
      "Maze 1 is a warm-up with lots of open space; later mazes have more dead ends.",
      "Co-op has **no hunters and no darkness**: those come only in the Versus races **Hunters** and **Lights out**.",
      "Players who reach the exit wait there safely for the rest.",],
 controls=[('Run', 'Stick or arrows'), ('Drop a wall behind you (only in Versus: Blockers)', 'A')],
 score=[('Gem', '100'), ('Player escapes', '500 + 20 per second left'), ('Maze cleared', '1,000 × maze number')],
 winlose="Mazes keep coming: play for score. When time runs out, every player still inside loses a life and the clock gets 30 more seconds. The game ends when the team runs out of " + LIVES,
 coop=["Split up for gems, then meet at the exit.", "Send a scout ahead and follow their path."],
 diff=["Later mazes have more dead ends.", "**Versus, Hunters:** higher levels bring more hunters, moving faster. **Lights out, Story and Easy:** a bigger circle of light."],
 tips=["Hold the direction before a junction: you turn the moment you reach it.", "Hold a diagonal (say up and right) to take every corner that goes either way without stopping."],
 faq=[]),

dict(id='floe-builder', title='Floe Builder', genre='Arctic hopper',
 tag="Hop across drifting ice to build an igloo before you freeze.",
 goal="Build the 16-block igloo on the shore by landing on ice rows, then walk inside before the temperature hits zero.",
 how=["Landing on the very edge of a floe still counts: you are pulled onto it.",
      "Fall in and you can **swim** for one second (left / right), carried along with that row's ice. Reach a floe in time and you climb out; otherwise you lose a life.",
      "When all rows are blue, they turn white again.",
      "Hold up or down to keep hopping.",
      "Once you walk in, the igloo's blocks count down one by one into the score, then every degree left on the thermometer.",
      "The temperature (TEMP) keeps falling. At zero you freeze and lose a life.",
      "Geese ride the floes and shove you; crabs bite. Fish are free points.",
      "From level 5 a bear patrols the shore."],
 controls=[('Jump between rows', 'Up / down'), ('Walk', 'Left / right'), ('Reverse your row', 'A (costs one igloo block)')],
 score=[('Igloo block', '10 × level (from level 5 on: 50)'), ('Fish', '200'), ('Entering the igloo', '1,000'), ('Each block counted at the end', '20 × level (from level 5 on: 100)'), ('Each degree left at the end', '15 × level (from level 5 on: 75)')],
 winlose="Levels keep coming: play for score. The team starts with 3 extra lives and gets **one more every 1,000 points**, at once, even during the igloo count. The game ends when the team runs out of " + LIVES,
 coop=["The igloo is shared: everyone's jumps add blocks.", "Spread over different rows to turn them blue faster."],
 diff=["**Story, Easy:** the temperature falls 30% slower.", "Higher levels: faster floes (up to level 8) and more critters."],
 tips=["Reversing your row (A) can save you from drifting off screen, but costs a block.", "Grab fish that pass on your row: easy points."],
 faq=[]),

dict(id='jungle-strike', title='Jungle Strike', genre='Run-and-gun commando',
 tag="Push north through enemy jungle, free prisoners, raid supply caches and destroy each stage's fort.",
 goal="Fight north through each stage and destroy the **fort gun** at the end.",
 how=["A shot that would just miss a soldier or bunker bends toward it: up close it hits, further away it bends only a little.",
      "Soldiers and gun turrets shoot at you. **Heavy gunners** take three hits and fire rings of slow bullets. Rocks block the way.",
      "Shoot open bamboo **cages** and wooden **supply caches**. A freed prisoner gives you a grenade and runs off. A cache gives two grenades, and sometimes a power-up crate.",
      "Grenades (B) blow up rocks, bunkers and groups of enemies. You start each stage with 3 and carry up to 9.",
      "The screen scrolls up by itself: fast when the way is clear, slowly when enemies fill it. You can't leave the screen, and its bottom edge pushes you along.",
      "Enemies sometimes drop a **power-up** crate (heavy gunners and bunkers more often than soldiers), and now and then one drifts across. Walk into it: **G** upgrades your gun (double, spread, then rapid spread), **A** is armor that absorbs one hit (up to 3, shown as a ring and dots over your soldier), the rare **1UP** is an extra team life.",
      "Losing a life takes your gun down one level."],
 controls=[('Move and aim', 'Stick or arrows (8 directions)'), ('Fire', 'A'), ('Throw grenade', 'B')],
 score=[('Soldier', '100'), ('Heavy gunner', '300'), ('Gun turret', '400'), ('Prisoner freed', '500 + a grenade'), ('Supply cache opened', '300 + two grenades'), ("Power-up you can't use (gun or armor full)", '500'), ('Stage cleared', '3,000 × stage')],
 winlose="Stages keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Advance in a line, each player covering a lane.", "Let whoever has the most grenades do the grenade work.", "Give the next crate to a player without armor or a gun upgrade."],
 diff=["**Story, Easy:** soldiers fire single shots; heavy gunners fire small, slow rings.", "**Normal and up:** soldiers sometimes fire a three-shot spread, heavy gunners add an aimed shot, and the fort adds a ring now and then. Hard and Arcade bunkers fire wider fans.", "Higher levels: more soldiers and heavy gunners, firing more often and aiming better."],
 tips=["Save a couple of grenades for the fort and heavy gunners: one grenade takes a gunner out at once.", "Open every cage and cache you pass: the grenades are worth it.", "Clear the screen fast to keep the jungle rolling; a crowded screen slows it down."],
 faq=[]),

dict(id='brick-rain', title='Brick Rain', genre='Falling blocks',
 tag="Fill whole rows with falling four-square bricks. Together, everyone drops bricks into one wide well.",
 goal="Turn and slide falling bricks to fill **whole rows**. A full row melts and everything above drops. Don't let the bricks reach the top. Play for score.",
 how=["Bricks come in seven four-square shapes. Each player always has a brick falling and sees their **next** one at the side.",
      "A brick settles when it lands on the floor or other bricks (you have half a second to slide it at the last moment).",
      "**One well together.** Each extra player adds 6 columns, and everyone drops bricks at once. Your bricks appear above your spot (the small coloured arrow), ringed in your colour, with an outline where they will land.",
      "Falling bricks don't pass through each other: a brick that lands on a team-mate's falling brick waits on it.",
      "Every 10 rows the level goes up and bricks fall faster."],
 controls=[('Slide', 'Left / right (hold to keep sliding)'), ('Turn', 'A (one way) or B (the other way)'), ('Fall faster', 'Down'), ('Drop straight down', 'Up')],
 score=[('1 row', '100 × level'), ('2 rows at once', '300 × level'), ('3 rows at once', '500 × level'), ('4 rows at once', '800 × level'), ('Falling faster (down)', '1 per square'), ('Dropping straight down (up)', '2 per square')],
 winlose="The game ends when the bricks reach the top and a new brick has no room. On **Story** the well is cleared twice before that (once on **Easy**), and the team keeps its score and level.",
 coop=["Agree who fills which part: you start above your own spot, but any brick can go anywhere.",
       "Keep the edges between your spots tidy: a row only melts when everyone's part of it is full.",
       "Watch team-mates' landing outlines so you don't fill the gap they were aiming for."],
 diff=["Easier difficulties make bricks fall more slowly. Each level is faster than the last."],
 tips=["Keep the stack flat and leave one column open for a long straight brick: four rows at once score the most.",
       "Check your next brick before placing this one.",
       "Covered gaps are hard to reopen. Turn a brick before dropping it to avoid them."],
 faq=[('Why will my brick not move?', "A team-mate's brick or the well wall is in the way.")]),

dict(id='apex-gp', title='Apex Grand Prix', genre='Overhead racer',
 tag="Race a side-scrolling circuit and beat the clock to every checkpoint.",
 goal="Reach each **checkpoint** before the clock runs out, and finish the race. The team finishes when its **last car** crosses the line.",
 how=["The road scrolls from left to right. Dodge slower traffic.",
      "Hitting a car makes you crash, which costs time.",
      "**Oil slicks** spin you round.",
      "Narrow **bridges** squeeze the road: line up early.",
      "The HUD shows time left and how far along the race you are."],
 controls=[('Gas', 'A or right'), ('Brake', 'B or left'), ('Steer', 'Up / down')],
 score=[('Car overtaken', '50'), ('Race finished', '100 per second left + 2,000 × race number')],
 winlose="Races keep coming: play for score. The game ends when the clock runs out. There are no lives.",
 coop=["The team is only as fast as its slowest car. Clear the way for stragglers instead of racing off.",
       "Cars that fall far behind come back next to the leader."],
 diff=["**Story, Easy:** each checkpoint adds 20 seconds instead of 14.", "Higher levels: more traffic and oil."],
 tips=["Brake a little before bridges: a crash costs far more time.", "Keep out of traffic lanes when there's a gap."],
 faq=[]),

dict(id='night-drive', title='Night Drive', genre='Endurance racer',
 tag="Drive as a convoy from morning, through snow and dusk, into the night.",
 goal="Overtake enough cars each day, for five days. The day's **quota** shows as CARS in the HUD.",
 how=["A day lasts 80 seconds (bar at top left) and runs from day to snow to dusk to night to fog.",
      "**Snow** makes the road slippery. At **night** you see only tail lights; your own number plate glows in your colour. In **fog** you see only nearby cars.",
      "Hitting a car slows the whole convoy almost to a stop.",
      "Driving on the shoulder slows you down.",
      "The convoy shares one speed: anyone can accelerate or brake. Each player steers their own car."],
 controls=[('Gas', 'A or up (anyone)'), ('Brake', 'B or down (anyone)'), ('Steer your car', 'Left / right')],
 score=[('Car overtaken', '20 × day'), ('Day survived', '1,000 × day')],
 winlose="The trip lasts five days (DAY 1/5 at the top). Meet the last day's quota to win. Miss any day's quota and the game is over. There are no lives.",
 coop=["Spread across the lanes but keep apart: cars bump each other sideways.",
       "One crash slows everyone, so call out traffic."],
 diff=["Quota for day 1: 30 cars on Story, 36 on Normal, 45 on Arcade. It grows by about 10 every day.", "Higher levels: faster and denser traffic."],
 tips=["Keep the gas down: speed is what passes cars.", "Ease off a little in snow and fog rather than crash."],
 faq=[]),

dict(id='crossing-rush', title='Crossing Rush', genre='Lane crosser',
 tag="Hop across a busy road and a river, and park in all five docks.",
 goal="Fill all **five docks** at the top to start the next, faster level.",
 how=["Hop into an empty dock. A full dock, or the bank between docks, costs a life.",
      "The bottom half is a road, the top half a river: stay on logs or rafts. Getting run over or falling in costs a life.",
      "Some rafts **sink** for a moment; get off before they go under.",
      "Each player has their own countdown clock. If yours runs out, you lose a life."],
 controls=[('Hop', 'Stick or arrows (one hop per press)')],
 score=[('Each new row reached', '10'), ('Reaching a dock', '200 + 10 per second left on your clock'), ('All docks filled', '1,000 × level')],
 winlose="Levels keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Each dock takes only one player, so aim for different docks.", "Several players can share a log."],
 diff=["**Story, Easy:** each clock starts at 45 seconds instead of 30.", "Higher levels: faster traffic and logs. More players: more traffic."],
 tips=["On the river, ride a log sideways toward your dock before hopping up.", "Wait for a gap: timing beats speed."],
 faq=[('A log carried me off screen.', "Hop off before the edge: logs don't wait for you.")]),

dict(id='volt-maze', title='Volt Maze', genre='Maze shooter',
 tag="Shoot through rooms of robots where every wall is electrified, before the grinner arrives.",
 goal="Clear rooms of robots and keep going through the doors as long as you can.",
 how=["Robots wander and shoot. They also fry on walls and blow up when they collide.",
      "Each room shows its **goals** above the play area: always **clear the room** of robots, and every second room also **grab the power cell**.",
      "Destroy the last robot and **ROOM CLEARED** flashes up with a bonus. The glowing cell gives another bonus.",
      "The door you came in by is sealed. You can leave before the goals are done; you just miss the bonuses.",
      "Each player's score shows in their colour above the room.",
      "Stay too long and the **grinner** bounces in and chases the nearest player. It can't be destroyed; a shot only stuns it briefly. Leave."],
 controls=[('Move', 'Stick or arrows (8 directions)'), ('Fire', 'Hold A (you stop while firing)')],
 score=[('Robot shot', '50'), ('Robot fried on a wall', '50'), ('Two robots collide', '100'), ('Room cleared (last robot gone)', '10 × robots in the room × room number'), ('Power cell', '100 × room number')],
 winlose="Rooms keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Spread out so the robots split their fire.", "Agree on a door: the room changes when anyone leaves.", "Points go to whoever earned them: the shooter, the player a robot was chasing when it fried, and the player who finished the room."],
 diff=["Higher levels: more robots, firing more and aiming better, and the grinner arrives sooner."],
 tips=["Lure robots into walls and each other: free points.", "You don't have to clear a room. When the grinner comes, go."],
 faq=[('I touched a wall and died.', "Every wall is **electrified**: touching one costs a life.")]),

dict(id='rink-rally', title='Rink Rally', genre='Air hockey',
 tag="Your team against the machine on an air-hockey rink. First to seven wins.",
 goal="Score **7 goals** in the right-hand goal before the machine scores 7 in yours.",
 how=["Your team guards the left half. Each player has a striker.",
      "The machine plays one skater per player.",
      "The faster you move into the puck, the harder the hit. A power shot (A) goes straight at the goal.",
      "Each match you win makes the next one faster."],
 controls=[('Move striker', 'Stick or arrows (in your half)'), ('Power shot', 'A next to the puck')],
 score=[('Goal', '1,000 × match'), ('Match won', '5,000 × match')],
 winlose="Matches keep coming. The game ends when the machine wins a match. There are no lives.",
 coop=["One player guards the goal mouth, the others attack.", "Don't crowd the puck: you block each other."],
 diff=["Higher levels: faster, sharper machine skaters."],
 tips=["Power shots are strongest from straight in front of the goal.", "Bank the puck off the side walls to get past defenders."],
 faq=[('Can I cross the middle line?', "No, strikers stay in their own half.")]),

dict(id='hive-breaker', title='Hive Breaker', genre='Shield-chewing shooter',
 tag="Chew through a living shield, charge your cannon and blast the hive core.",
 goal="Destroy the **hive core** behind its shield with your cannon, hive after hive.",
 how=["Fly into the shield to chew away cells. Each eaten cell gives the team **1 energy**; bumping the core gives 2.",
      "Shooting cells scores points but gives no energy.",
      "With 5 energy (the ENERGY dots in the HUD), B calls the **cannon** to the left edge, where it follows your height.",
      "The shot destroys the core if it gets through a hole in the shield. It also hits anyone in its path, so dodge!",
      "The core sometimes spits a **swirl** that flies at you. Hitting it with the cannon in flight is worth a lot.",
      "A **mine** hunts you everywhere outside the **neutral zone**."],
 controls=[('Fly', 'Stick or arrows (8 directions)'), ('Shoot', 'A'), ('Call cannon (5 energy)', 'B'), ('Fire cannon', 'B again')],
 score=[('Shield cell shot', '10'), ('Shield cell eaten', '50 + 1 energy'), ('Bumping the core', '100 + 2 energy'), ('Core destroyed', '1,000 (2,000 while it spins)'), ('Swirl hit in flight', '6,000')],
 winlose="Hives keep coming: play for score. The game ends when the team runs out of " + LIVES,
 coop=["Energy is shared. Anyone can call the cannon; whoever called it aims it.",
       "Call out before firing: on Normal and harder the shot hits teammates too."],
 diff=["**Story, Easy:** the cannon shot never hurts teammates.", "Higher levels: faster swirl and mine."],
 tips=["Chew a tunnel straight to the core, then line the cannon up with it.", "Duck into the neutral zone when the mine gets close."],
 faq=[]),
]

# Competitive modes. Versus = everyone at once; turns = one full solo game each, best score wins.
VERSUS = {
 'iron-yard': ('Tank duel', [
   "No enemy squads: just you against each other in a random yard, each starting in a corner.",
   "Each hit on a rival scores **1**. You always come back after a hit, with 2 seconds of safety.",
   "Two minutes on the clock (top right). Most hits at the bell wins; **10 hits** ends it early."]),
 'four-walls': ('Last wall standing', [
   "Two players face each other on the left and right walls. With three or four: P1 bottom, P2 top, P3 left, P4 right. Unguarded walls are solid.",
   "Each wall has **5 shields** (7 on Story and Easy). A ball that gets past your paddle breaks one, whoever hit it last.",
   "At zero shields you are out and your wall turns solid. An extra ball joins about every 20 seconds.",
   "The last player with shields wins. Bricks and the gem still score, but don't decide the winner.",
   "Crystals, multi-ball bricks and power-ups work too (no extra lives). A power-up falls toward whoever broke its brick."]),
 'maze-dash': ('Maze race', [
   "A friendly race: **no hunters** and no gems. Everyone starts on the square furthest from the exit and races for it.",
   "Each race has **60 seconds** (top right). First out scores **3**, second **2**, third **1**. The race ends when only one player is still inside, or time runs out.",
   "Every race is a new maze. Nobody loses lives.",
   "Five races; most points wins."]),
 'rink-rally': ('Left against right', [
   "**P1 and P3 play on the left**, attacking the right goal. **P2 and P4 play on the right**, attacking the left goal.",
   "With three players the machine joins P2 on the right, making it two against two.",
   "Everyone has the power shot (A next to the puck). First team to **7 goals** wins."]),
 'descent-wave': ('Score battle', [
   "Everyone shoots the same formation. Each drone counts for whoever hit it.",
   "Each player has **their own lives** (the ♥ number by your score). Run out and you are out.",
   "Highest score wins. The game ends when the drones land, or when only one player is left and is ahead. A last survivor who is behind plays on until they lead or lose their last life."]),
 'brick-rain': ('A well each, side by side', [
   "The screen splits into **a well per player**, side by side. Everyone gets the same start and plays at once.",
   "Each well has its own level: clear 10 rows and your bricks fall faster.",
   "**Junk rows.** Clearing 2, 3 or 4 rows at once sends 1, 2 or 4 grey junk rows to the opponent in the lead. Junk rises from the bottom with one gap per row (the meter left of each well shows what is coming). Clearing rows first cancels incoming junk.",
   "When your bricks reach the top you are **out** and your well greys over.",
   "Highest score wins. A last player who is behind plays on until they lead or top out."]),
 'drift-field': ('Score battle with friendly fire', [
   "Everyone shoots the same rocks; each counts for whoever broke it.",
   "Your shots also hit rivals: a hit scores **300** and costs them a life.",
   "Each player has **their own lives**. Highest score wins, with the same last-survivor rule as Descent Wave."]),
}
# Extra versus rule sets a game offers (shown as separate choices: "Versus: <name>"); keep in step with def.variants.
MAZE_SCORING = "Scoring as in the Maze race: 60 seconds a race, 3, 2 and 1 points for the first three out, five races, most points wins."
VARIANTS = {
 'maze-dash': [
  ('hunters', 'Hunters', [
    "The five-maze race, with **hunters** walking fixed rounds: some always take right-hand turns, the others left-hand turns.",
    "A hunter that touches you **stuns** you: you freeze for a moment, then start slowly, back to full speed after 5 seconds. The hunter walks on.",
    "Hunters never enter the left-hand edge where you start. This is the only race with hunters.",
    MAZE_SCORING]),
  ('dark', 'Lights out', [
    "The five-maze race **in the dark from the first maze**: you see only the area around each player.",
    "Every 5 seconds the whole maze **flashes into view** for a moment. Use it to plan your route.",
    "No hunters, but its own creepy tune. The exit stays marked.",
    MAZE_SCORING]),
  ('blockers', 'Blockers', [
    "The race, plus **A drops a wall on the square behind you** to cut off whoever follows.",
    "Each player has **3 walls per maze** (the ■ marks by your points). A wall stands for **8 seconds** and looks like the maze's own walls until it blinks just before it goes.",
    "No hunters. You can't drop a wall on another player, so drop it once you have a small lead.",
    MAZE_SCORING]),
  ('catch', 'Catch', [
    "No hunters. Instead, **runaway sparks** flee from whoever is closest, one more spark than there are players. Each catch scores **1**.",
    "Each maze has **80 seconds** on the clock (top right), which also counts the sparks still loose.",
    "The exit stays **locked** until every spark is caught. Then race out: first scores 3, second 2, third 1.",
    "Sparks are slower than you but head for the far corners: trap them in dead ends. Five mazes; most points wins."]),
 ],
}
# Split screen (mode 'versus:split', a view per player); keep in step with the games' variants.
SPLIT = {
 'apex-gp': [
   "The screen splits into **one view per player** (two stacked, three or four in corners), each following its own car.",
   "One long race. Everyone has **their own clock**; each checkpoint adds time to yours.",
   "If your clock runs out, you are out. Cars don't bump: rivals show as see-through cars.",
   "**First to the flag wins**; the rest are placed in finishing order. Anyone who ran out of time is ranked by how far they got."],
 'night-drive': [
   "The screen splits into **one view per player** (two stacked, three or four in corners): **one race on one road**, with the same traffic and bends, seen from each car.",
   "No convoy: your gas and brake are your own. Rivals are cars in their colour (at night, only tail lights and a number plate in their colour). Hitting a rival from behind slows you down.",
   "The race lasts **three days**. At the end of each day, anyone who passed fewer cars than the quota is out.",
   "**Highest score wins** (20 points a car, times the day, plus 1000 times the day for each quota met)."],
}
# How each game's computer players play (games missing here have none). Keep in step with each game's bot().
BOTS = {
 'firefly-hedge': "It flies to the nearest dew it can reach safely, avoids hunting spiders, heads for a moonflower when a spider gets close, and chases scared spiders.",
 'brick-rain': "It tries every turn and position and picks the lowest, flattest stack with the fewest covered gaps. In co-op it keeps to its own part of the well and leaves room for team-mates' bricks.",
 'fuel-river': "It keeps mid-channel, picks a side at islands, shoots ships and helicopters ahead, and flies over depots when fuel is low (never shooting them).",
 'descent-wave': "It dodges bombs, leads its shots at the lowest drones and the saucer, and keeps clear of team-mates.",
 'skyguard': "It aims at the missile closest to the ground, where its shot will meet it, skipping missiles a blast already covers.",
 'drift-field': "It turns away from rocks on a collision course, brakes before it gets too fast, and shoots the nearest rock or saucer (in versus, rivals too).",
 'iron-yard': "It steers round walls to the nearest enemy, fires once it has a clear line, dodges incoming shells, and backs out when stuck.",
 'fuse-catch': "It catches the lowest bomb it can reach, or else shadows the bomber. It leaves bombs falling near a person to them, but saves one they are about to miss.",
 'four-walls': "It meets each ball where it will cross its wall (side-wall bounces included), sending it at the nearest brick or the glowing gem, and lets a ball go only when it can't reach it. With no ball to play, it fetches power-ups.",
 'maze-dash': "It takes the shortest way to the exit (via a nearby gem in co-op, to the nearest spark in Catch), avoids hunters in the Hunters race, and in Blockers drops a wall on a rival right behind it.",
 'floe-builder': "It hops to the nearest white row, waits on the shore for a floe, keeps clear of the bear and crabs, and walks into the finished igloo.",
 'jungle-strike': "It grabs nearby power-ups, shoots the nearest soldier, cage, supply cache or bunker, throws grenades at bunkers, rocks and the fort, and holds its lane low on the screen. Before every move it steps to the safest spot if it would be hit.",
 'apex-gp': "It keeps the gas down and takes the line with the fewest cars and oil slicks, inside the bridge rails.",
 'night-drive': "It moves to the clearest part of the road, steers against the bends, and lifts off the gas only when it can't dodge a car ahead.",
 'crossing-rush': "It hops forward when the square ahead stays safe, slides toward an empty dock, and steps aside or back when about to be hit.",
 'volt-maze': "It dodges robot shots, fires at robots in line with it, grabs the power cell, stuns the grinner when it comes close, and leaves by the safest door when the room is clear or time is short.",
 'rink-rally': "The team-mate nearest the puck gets behind it, lined up with the goal, and shoots; the other guards the goal.",
 'hive-breaker': "It chews the shield round the core's row, flees the mine and swirl, calls the cannon at 5 energy and fires when the channel lines up with where the core will be.",
}
# Extra detail for a game's co-op section (shown before its co-op tips).
COOP_DETAIL = {
 'maze-dash': [
  "Everyone starts on the left, each on their own row.",
  "Team lives: the difficulty's lives plus one for each extra player.",
  "The next maze starts when **every player** is out.",
  "Each maze has **60 seconds, plus 10 for each player**.",
 ],
}
TURNS = {'fuel-river', 'skyguard', 'fuse-catch', 'floe-builder', 'crossing-rush', 'volt-maze', 'hive-breaker', 'firefly-hedge', 'brick-rain'}

def modes_of(g):
    m = ['Co-op']
    if g['id'] in VERSUS: m.append('Versus' + (f" ({len(VARIANTS[g['id']]) + 1} kinds)" if g['id'] in VARIANTS else ''))
    if g['id'] in TURNS: m.append('Take turns')
    if g['id'] in SPLIT: m.append('Split screen')
    return m

# A mode's clip, with a screenshot beside it when docs/media/<name>.png exists.
def media(name, alt):
    out = [f"<img src=\"../media/{name}.gif\" alt=\"{alt}\" width=\"400\">"]
    if os.path.exists(os.path.join(OUT, '..', 'media', name + '.png')):
        out[0] += f" <img src=\"../media/{name}.png\" alt=\"{alt}: screenshot\" width=\"400\">"
    if not os.path.exists(os.path.join(OUT, '..', 'media', name + '.gif')):
        return []
    return [out[0] + "\n"]

order = [g['id'] for g in G]
for n, g in enumerate(G):
    prev_ = G[n - 1] if n else None
    next_ = G[n + 1] if n + 1 < len(G) else None
    L = []
    L.append(f"# {g['title']}\n")
    L.append(f"<p align=\"center\"><img src=\"../media/games/{g['id']}.gif\" alt=\"{g['title']} being played by four players\" width=\"640\"></p>\n")
    L.append(f"**{g['genre']}** · Game {n + 1} of 20 · 1–4 players · " + " · ".join(modes_of(g)) + "\n")
    L.append(f"> {g['tag']}\n")
    L.append("## The goal\n")
    L.append(g['goal'] + "\n")
    L.append("## How to play, step by step\n")
    for k, cap in enumerate(STEPS[g['id']]):
        L.append(f"**{k + 1}. {cap}**\n")
        L.append(f"<img src=\"../media/howto/{g['id']}-{k + 1}.gif\" alt=\"Step {k + 1}: {cap.split('.')[0]}\" width=\"400\">\n")
    L.append("## The rules in detail\n")
    L += [f"- {x}" for x in g['how']]
    L.append("")
    L.append("## Controls\n")
    L.append("| Action | Control |\n|---|---|")
    L += [f"| {a} | {c} |" for a, c in g['controls']]
    L.append("| Pause | Esc · Start / Select on a gamepad · top-right corner on touch |")
    L.append("| Main menu (touch) | Top-left arrow twice, or once and then *Main menu* |")
    L.append("\nKeyboard zones: WASD, arrows, IJKL or numpad. See the [controls guide](../controls.md).\n")
    L.append("## Scoring\n")
    L.append("| What | Points |\n|---|---|")
    L += [f"| {a} | {c} |" for a, c in g['score']]
    L.append("")
    L.append("## Winning and losing\n")
    L.append(g['winlose'] + "\n")
    L.append("## Modes: co-op and competitive\n")
    if len(modes_of(g)) > 1:
        L.append("With two or more players, you choose **how to play** (remembered for next time). "
                 "See [Game modes](../guide.md#game-modes).\n")
    L.append("### Co-op (1–4 players)\n")
    L += media(f"coop/{g['id']}", f"{g['title']} in co-op")
    L.append("One team, sharing the score and lives.\n")
    L += [f"- {x}" for x in COOP_DETAIL.get(g['id'], [])]
    L += [f"- {x}" for x in g['coop']]
    L.append("")
    if g['id'] in VERSUS:
        name, rules = VERSUS[g['id']]
        if g['id'] in VARIANTS:
            L.append(f"Pick from {len(VARIANTS[g['id']]) + 1} versus games: "
                     + ", ".join([f"**{name}**"] + [f"**{v[1]}**" for v in VARIANTS[g['id']]]) + ".\n")
            L.append(f"<img src=\"../media/modes-{g['id']}.png\" alt=\"Choosing a kind of versus game in {g['title']}\" width=\"480\">\n")
        L.append(f"### Versus (2–4 players): {name}\n")
        L += media(f"versus/{g['id']}", f"{g['title']} in versus mode")
        L += [f"- {x}" for x in rules]
        L.append("- The top bar shows each player's progress in their colour; the end screen shows the standings.")
        L.append("")
        for vid, vname, vrules in VARIANTS.get(g['id'], []):
            L.append(f"### Versus: {vname} (2–4 players)\n")
            L += media(f"versus/{g['id']}-{vid}", f"{g['title']}, versus: {vname}")
            L += [f"- {x}" for x in vrules]
            L.append("")
    elif g['id'] in SPLIT:
        L.append("### Split screen (2–4 players)\n")
        L.append(f"<img src=\"../media/versus/{g['id']}-split.gif\" alt=\"{g['title']} in split screen\" width=\"400\">\n")
        L += [f"- {x}" for x in SPLIT[g['id']]]
        L.append("- The top bar shows each player's progress in their colour; with three players the fourth corner shows the standings. The end screen shows the final standings.")
        L.append("")
    if g['id'] in TURNS:
        L.append("### Take turns (2–4 players)\n")
        L.append("**Each player plays a full one-player game in turn**, with one-player lives. "
                 "Between turns the screen shows who is next and the scores: hand over the controls and press A. "
                 "Highest score wins, and any turn can set a new best score.\n")
    if g['id'] not in VERSUS and g['id'] not in SPLIT and g['id'] not in TURNS:
        L.append(f"{g['title']} is co-op only.\n")
    L.append("### Computer players\n")
    if g['id'] in BOTS:
        L.append("Add **computer players** when joining (press right) or with the **Computer** setting: "
                 + ("team-mates in co-op, rivals in " + ("versus" if g['id'] in VERSUS else "split screen" if g['id'] in SPLIT else "take turns") + ". " if g['id'] in VERSUS or g['id'] in TURNS or g['id'] in SPLIT else "your team-mates. ")
                 + "Difficulty sets how sharp they are. See [Computer players](../guide.md#computer-players).\n")
        L.append("- " + BOTS[g['id']] + "\n")
    else:
        L.append(f"{g['title']} has no computer players; any you added sit this game out. "
                 "See [Computer players](../guide.md#computer-players).\n")
    L.append("## Difficulty\n")
    L += [f"- {x}" for x in g['diff']]
    L.append("- Each extra player adds about a third more enemies and one team life.")
    L.append("")
    L.append("## Tips\n")
    L += [f"- {x}" for x in g['tips']]
    L.append("")
    L.append("## FAQ\n")
    for q, a in g['faq']:
        L.append(f"**{q}**  \n{a}\n")
    L.append("**Where is my best score?**  \nOn the game's info panel in the game list, one per difficulty.\n")
    nav = []
    if prev_: nav.append(f"← [{prev_['title']}]({prev_['id']}.md)")
    nav.append("[All games](README.md)")
    if next_: nav.append(f"[{next_['title']}]({next_['id']}.md) →")
    L.append("---\n\n" + " · ".join(nav) + "\n")
    open(os.path.join(OUT, g['id'] + '.md'), 'w').write("\n".join(L))

# Index page with a picture grid.
I = ["# The games\n", "Twenty games for 1 to 4 people. Every game can be played together in **co-op**; seventeen also have a "
     "**competitive** mode: **Versus** (everyone at once), **Take turns** (one full game each, best score wins) "
     "or **Split screen** (a view for each player, in the driving games). "
     "Click a game for its guide and a step-by-step *How to play*.\n",
     "| Mode | Games |\n|---|---|",
     "| Co-op (1–4 players) | All 20 |",
     "| Versus (2–4 players, at the same time) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in G if g['id'] in VERSUS) + " |",
     "| Take turns (2–4 players, one after another) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in G if g['id'] in TURNS) + " |",
     "| Split screen (2–4 players, a view each) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in G if g['id'] in SPLIT) + " |",
     "| With computer players (team-mates or rivals) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in G if g['id'] in BOTS) + " |",
     ""]
rows = [G[i:i + 2] for i in range(0, len(G), 2)]
I.append("<table>")
for r in rows:
    I.append("<tr>")
    for g in r:
        n = order.index(g['id']) + 1
        I.append(f"<td width=\"50%\" valign=\"top\"><a href=\"{g['id']}.md\"><img src=\"../media/games/{g['id']}.png\" alt=\"{g['title']}\"></a><br><b>{n}. <a href=\"{g['id']}.md\">{g['title']}</a></b> · <i>{g['genre']}</i><br>{g['tag']}<br><sub>Modes: {' · '.join(modes_of(g))}{' · computer players' if g['id'] in BOTS else ''}</sub></td>")
    I.append("</tr>")
I.append("</table>\n")
I.append("Back to the [main page](../../README.md) · [How to play](../guide.md) · [Controls](../controls.md) · [FAQ](../faq.md)\n")
open(os.path.join(OUT, 'README.md'), 'w').write("\n".join(I))

# Machine-readable list for the main README.
import json
json.dump([{**{k: g[k] for k in ('id', 'title', 'genre', 'tag')}, 'modes': modes_of(g)} for g in G], open(os.path.join(OUT, '..', '.games.json'), 'w'))
print('wrote', len(G), 'game pages')
