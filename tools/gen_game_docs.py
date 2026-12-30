#!/usr/bin/env python3
"""Writes docs/games/*.md (and docs/.games.json) from the data below. Maintainer tool.
Usage: python3 tools/gen_game_docs.py   (run tools/howto.mjs first: it writes tools/howto.json,
the captions of the step-by-step clips)."""
import os, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'docs', 'games')
os.makedirs(OUT, exist_ok=True)
STEPS = json.load(open(os.path.join(HERE, 'howto.json')))

LIVES = "The team shares one pool of lives (see [Lives](../guide.md#lives-and-respawning))."

G = [
dict(id='vine-runners', title='Vine Runners', genre='Jungle platformer',
 tag='Run through a 24-screen jungle, swing over tar pits and grab every treasure before the clock runs out.',
 goal='Find and pick up **every treasure** in the jungle before the timer reaches zero. The jungle is 24 screens wide and loops around, so you can run left or right.',
 how=['Run off the edge of the screen to flip to the next one. The whole team moves to the new screen together.',
      'The bar at the bottom is a map of all 24 screens. Lit squares are screens that still hold a treasure.',
      '**Tar pits:** a vine swings above them. Jump into the vine to grab it, ride it across, then press A or down to let go. Several runners can hold on at once: the first hangs at the tip and the others wait their turn higher up, sliding down when the one below lets go.',
      '**Crocodile ponds:** hop across on the crocodile heads, but only while their jaws are shut.',
      '**Rolling logs:** jump them. A log that hits you stops you for a moment and costs 100 points.',
      '**Fires and snakes:** jump over them; touching one costs a life.'],
 controls=[('Run', 'Left / right'), ('Jump', 'A or up'), ('Grab a vine', 'Jump into it'), ('Let go of a vine', 'A or down')],
 score=[('Gold bar', '2,000'), ('Ring', '3,000'), ('Gem', '5,000'), ('Every treasure found', '50 per second left on the clock')],
 winlose='You win when the last treasure is picked up. The game ends when the clock reaches zero or the team runs out of lives. ' + LIVES,
 coop=['The screen flips when any player runs off the edge, and the others come along.',
       'Split up on tricky screens: one player can wait on safe ground while another tries the vine.',
       'A treasure counts for the team, whoever picks it up.'],
 diff=['**Story, Easy:** about 7½ and 6½ minutes on the clock.', '**Normal:** 4 minutes. **Hard / Arcade:** about 3½ minutes.',
       'Higher levels also make logs roll faster and crocodiles snap more often.'],
 tips=['Look at the map bar before you choose a direction: the nearest treasure might be to the left.',
       'On a vine, wait until it swings toward where you want to go, then let go.',
       'Crocodile jaws open and close on a steady beat. Watch one cycle before you jump.'],
 faq=[('I keep falling off the vine.', 'Jump *into* the vine while it swings toward you, not away. You hold on automatically until you press A or down.'),
      ('Which way should I go first?', 'Either. The jungle loops, so running left from the first screen takes you to the last one.')]),

dict(id='firefly-hedge', title='Firefly Hedge', genre='Maze chase',
 tag='Gather every drop of dew in a night-garden hedge maze while spiders hunt your fireflies. After three gardens, the garden fights back.',
 goal='Fly your fireflies along the garden paths and pick up **every drop of dew**. Clear a garden and the next one starts, a little faster. Clear three and **part two** begins, with new gardens and new tricks. Play for the highest score.',
 how=['Fly with the stick or arrows. Your firefly keeps to the middle of the path and flies on until a hedge stops it. It turns at the next opening in the direction you press, so press early. Hold a diagonal to take either way at each opening and fly round corners without stopping; where the path bends only one way, pushing into the hedge takes the bend.',
      'Spiders wait in the **web** in the middle and creep out one by one to hunt you. Every so often they rest in their corners for a few seconds.',
      'Eat a **moonflower** (there is one in each corner) and the spiders turn pale and flee for a few seconds. Catch them for 200, 400, 800 and then 1,600 points. A caught spider curls up and rolls back to the web.',
      'The **side tunnels** lead round to the other edge of the garden. Spiders slow down inside them.',
      'Twice per garden a **berry** appears below the web for a few seconds. Fly over it for a bonus.',
      '**Part two: the garden fights back.** After garden 3 a short story scene plays and the rules change. Your fireflies are a little faster from here on.',
      '**A new garden every time** (part two). Four different hedge mazes take turns, each in its own colour. In the cyan garden the paths at the top and bottom edges lead round to the other side.',
      '**Thorn gates** (part two) block some paths. They take turns: one set opens while the other closes, every 4 seconds. A gate blinks just before it shuts.',
      '**Unpredictable spiders** (part two). Each time a spider leaves the web it picks a new way to hunt, and they never rest in their corners.',
      '**Sticky webs** (part two). Spiders spin webs on the paths as they go. A web slows you to half speed. Moonlight melts every web in the garden.',
      '**The runaway beetle** (part two) replaces the berry: it comes in through a side tunnel, runs away from the nearest firefly and drops a trail of seeds (50 each). Corner it for the bonus before it leaves.',
      '**A story** continues after every second garden of part two: short scenes about the fireflies and the web across the moon. Press A to skip.'],
 controls=[('Fly', 'Stick, arrows or WASD (your zone)'), ('Turn', 'Press the direction before the opening (hold a diagonal to take either way without stopping)'), ('Turn back', 'The opposite direction, any time'), ('Skip a story scene', 'A')],
 score=[('Dew', '10'), ('Seed (part two)', '50'), ('Moonflower', '50'), ('Scared spider', '200, 400, 800, 1,600 (one moonflower in a row)'), ('Berry or beetle', '100 in garden 1, more in later gardens (up to 5,000)'), ('Garden cleared', '1,000 × the garden number')],
 winlose='The gardens keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Dew counts for the team, whoever picks it up. Split up and clear different parts of the garden.',
       'Moonlight scares the spiders for everybody: when one player eats a moonflower, everyone can hunt.',
       'Each spider chases the firefly nearest to it, so one player can lead them away while the others gather dew.'],
 diff=['Higher levels make the spiders faster and send more of them out; on Story and Easy the moonlight also lasts longer.',
       'Each garden is a little faster than the one before, and the moonlight gets shorter.'],
 tips=['Save the moonflowers until the spiders are close: then you can catch several in one go.',
       'The four spiders hunt differently: one heads straight for you, one tries to cut you off, one wanders, and one keeps its distance.',
       'Spiders are slow in the side tunnels: a good escape route.',
       'Part two: a blinking thorn gate is about to shut, so do not plan your escape through it. Spiders are not slowed by their own webs.',
       'Part two: corner the beetle from two sides; it runs from the nearest firefly.'],
 faq=[('My firefly will not turn.', 'You can only turn where there is an opening. Hold the direction a little before you reach it.'),
      ('Where did Firefly Hedge II go?', 'It is part two of this game now: clear three gardens and it begins.'),
      ('Can I skip the story?', 'Yes, press A once the scene has started.'),
      ('Can the computer players join?', 'Yes. They gather dew, run from hunting spiders and chase scared ones.')]),

dict(id='fuel-river', title='Fuel River', genre='Scrolling river shooter',
 tag='Fly a squadron up a winding river, blow up bridges and keep the shared fuel tank topped up.',
 goal='Fly as far up the river as you can. Shoot what is in your way, blow up each **bridge** to reach the next section, and never let the **fuel** run dry.',
 how=['The river scrolls toward you. Touching a riverbank destroys your jet.',
      'Boats, helicopters and jets cross the river. Shoot them or fly around them; a collision costs a life.',
      'Fly over a red **FUEL** depot to refill the tank. Shooting a depot destroys it.',
      'The whole team shares **one fuel tank**. The gauge is at the bottom of the screen. When it is empty, every jet goes down.',
      'Speed is shared and follows the squad\'s average: the more players hold up, the faster everyone goes; holding down slows the squad.'],
 controls=[('Steer', 'Left / right'), ('Speed up / slow down', 'Up / down (the squad\'s average counts)'), ('Fire', 'A')],
 score=[('Boat', '30'), ('Helicopter', '60'), ('Jet', '100'), ('Fuel depot', '80'), ('Bridge', '500')],
 winlose='The river never ends: play for the highest score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Spread across the river so everything gets shot before it reaches you.',
       'Agree on who flies over each depot. Everyone shooting at once can blow up the fuel you need.',
       'Flying fast burns fuel faster.'],
 diff=['Higher levels: faster scrolling, more enemies, fuel burns faster.', 'The river also speeds up a little with every bridge.'],
 tips=['Watch the gauge, not just the enemies. Most runs end in an empty tank.',
       'Where the river splits around an island, choose your side early.',
       'Slow down before narrow sections.'],
 faq=[('Why did everyone crash at once?', 'The shared fuel tank ran empty. Fly over the red FUEL depots.'),
      ('Can I shoot the fuel depots?', 'Yes, for points, but then nobody can refuel there.')]),

dict(id='descent-wave', title='Descent Wave', genre='Fixed shooter',
 tag='Shoot down a marching formation of drones before it lands.',
 goal='Destroy every drone in the formation before any of them reaches the ground, wave after wave.',
 how=['The formation marches side to side and steps down every time it hits the edge of the screen.',
      'The fewer drones are left, the faster the formation moves.',
      'Drones drop bombs aimed near you. Hide under the **bunkers**: they block shots, but crumble as they are hit.',
      'A saucer sometimes crosses the top of the screen. Hit it for a surprise bonus.',
      'Bunkers are rebuilt every three waves.'],
 controls=[('Move', 'Left / right'), ('Fire', 'A')],
 score=[('Bottom-row drone', '10'), ('Middle-row drone', '20'), ('Top-row drone', '30'), ('Saucer', '50, 100, 150 or 300'), ('Wave cleared', '500 × wave number')],
 winlose='Waves keep coming: play for score. The game ends if a drone lands, or when the team runs out of lives. ' + LIVES,
 coop=['Each player has a cannon. Split the formation into columns: one player per side.',
       'Clear the edge columns first: the formation then has further to march before it turns and steps down.'],
 diff=['**Story, Easy:** each cannon can have two shots in the air instead of one.', 'Higher levels: faster march, more bombs, better aim.'],
 tips=['The last few drones move very fast. Stay under them rather than chasing.',
       'A bunker you shoot through yourself gives you a slot to fire from while staying covered.'],
 faq=[('Why can I not fire?', 'Your previous shot is still in the air. On Normal and harder, each cannon has one shot at a time.')]),

dict(id='skyguard', title='Skyguard', genre='Missile defence',
 tag='Protect six towns from falling warheads with well-placed interceptor bursts.',
 goal='Keep at least one of the **six towns** standing. Warheads fall toward them; stop them with interceptors.',
 how=['Move your crosshair and press A. An interceptor flies from a base to the crosshair and bursts there.',
      'The burst destroys any warhead that flies into it, so aim a little **ahead** of the warhead.',
      'Each base has limited ammo per wave. If your base is empty, the nearest base with ammo fires for you.',
      'From wave 3 some warheads split into several.',
      'Every 10,000 points, a destroyed town is rebuilt.'],
 controls=[('Move crosshair', 'Stick or arrows'), ('Fire interceptor', 'A')],
 score=[('Warhead destroyed', '25'), ('End of wave', '100 per standing town + 5 per unused interceptor'), ('Every 10,000 points', 'A bonus town')],
 winlose='Waves keep coming: play for score. The game ends when every town is gone. Here the HUD shows **TOWNS** instead of lives.',
 coop=['Each player has a crosshair and a base. Divide the sky: left, middle, right.',
       'Bases lend each other ammo, so don\'t waste shots: a teammate may need them later in the wave.'],
 diff=['Higher levels: more warheads per wave, falling faster. More players also means more warheads.'],
 tips=['One well-placed burst can catch several warheads.', 'Save some ammo for the end of the wave, when the last warheads are low.'],
 faq=[('My interceptor did nothing.', 'The burst only lasts a moment. Aim where the warhead will be, not where it is.')]),

dict(id='drift-field', title='Drift Field', genre='Vector space shooter',
 tag='Drift through a wrap-around asteroid belt, splitting rocks into smaller and faster pieces.',
 goal='Clear every rock from the field to move on to the next, bigger field.',
 how=['Your ship turns and thrusts, and keeps drifting after you let go. The screen wraps at every edge.',
      'Big rocks split into medium rocks, medium into small. Small rocks are fast but worth the most.',
      'A saucer sometimes flies across and shoots. From field 3 a small, accurate saucer can appear.',
      '**Hyperspace** (B) jumps you to a random spot. It is a last resort: on Normal and harder it sometimes destroys your ship.'],
 controls=[('Turn', 'Left / right'), ('Thrust', 'Up'), ('Brake', 'Down'), ('Fire', 'A'), ('Hyperspace', 'B')],
 score=[('Big rock', '20'), ('Medium rock', '50'), ('Small rock', '100'), ('Large saucer', '200'), ('Small saucer', '1,000'), ('Field cleared', '250 × field number')],
 winlose='Fields keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Spread out across the field and cover each other\'s blind spots.', 'Don\'t split every big rock at once: a screen full of small rocks is hard to survive.'],
 diff=['**Story, Easy:** hyperspace is always safe.', 'Higher levels: more and faster rocks, and the saucer aims better.'],
 tips=['Use the brake. Most losses come from drifting into a rock.', 'Finish off small pieces before splitting the next big rock.'],
 faq=[('I pressed hyperspace and exploded.', 'On Normal and harder a jump has a small chance of failing. Story and Easy jumps are always safe.')]),

dict(id='iron-yard', title='Iron Yard', genre='Tank arena',
 tag='Lead a tank platoon against enemy squads in a walled yard where shells bounce.',
 goal='Destroy every enemy tank in each squad. Each new squad is bigger.',
 how=['Drive like a tank: up and down move forward and back, left and right turn.',
      'Shells **bounce once** off walls, so you can hit a tank around a corner. So can the enemy.',
      'You can have two shells in the air at a time.',
      'From squad 5 some enemy tanks are armoured and take two hits.',
      'Every **fifth** enemy tank destroyed gives the team **one extra life**, up to 9 lives.',
      'Enemy shells hit enemy tanks too. They try not to shoot each other, but it happens: you get no points for those, but they still count towards the squad and your extra lives.'],
 controls=[('Drive forward / back', 'Up / down'), ('Turn', 'Left / right'), ('Fire', 'A')],
 score=[('Enemy tank', '100 × squad number'), ('Squad cleared', '300 × squad number')],
 winlose='Squads keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Advance together: two tanks aiming at one enemy win the duel.', 'Use the walls as cover while a teammate draws fire.'],
 diff=['Higher levels: more enemy tanks, faster, firing more often and aiming better.'],
 tips=['A bank shot off a wall reaches a tank hiding behind cover.', 'Keep moving: enemies aim at where you are.'],
 faq=[('My shell came back and hit me?', 'Yes, it can: shells bounce once and can hit any tank, including yours. Mind your angles.')]),

dict(id='fuse-catch', title='Fuse Catch', genre='Reflex catcher',
 tag='Catch every lit bomb a grinning bomber drops, faster and faster.',
 goal='Catch every bomb in each wave. Waves get longer and faster.',
 how=['The bomber runs along the rooftop dropping bombs. Slide your buckets under them.',
      'Each player has their own stack of buckets on the field, so more players cover more ground.',
      'If one bomb reaches the ground, all the bombs still falling explode, the team loses a bucket and play drops back one wave. That wave is only half as long, so you climb back quickly.',
      'Clearing a wave earns a bucket (up to 9 in stock).',
      'Every **1,000 points** a lost bucket comes back (never more than you started with).',
      'The HUD shows **BUCKETS**: the team\'s shared stock. Every player has a stack of 3 buckets while the stock is 3 or more; the rest wait in reserve. Below 3, every stack shrinks to match.'],
 controls=[('Move buckets', 'Left / right'), ('Move buckets (touch, playing on your own)', 'Put a finger on your buckets, or just next to them, and drag')],
 score=[('Bomb caught', 'The wave number (1 in wave 1, 2 in wave 2...)'), ('Wave cleared', '100 × wave number and a bucket'), ('Every 1,000 points', 'A lost bucket back')],
 winlose='Waves keep coming: play for score. The game ends when the team runs out of buckets.',
 coop=['Split the rooftop into zones: each player covers their own stretch.', 'Don\'t all chase the same bomb.', 'A computer team-mate leaves the bombs near you to you, but dives in to save one you\'re about to miss.'],
 diff=['Bucket stock: Story 6, Easy 5, Normal and Hard 4, Arcade 3, plus 1 for every extra player.', 'Each wave the bombs fall faster and the bomber drops them more often, up to wave 8. After that the speed stays the same but the waves keep getting longer.',
      'Higher levels: bombs fall faster and the bomber drops them more often.'],
 tips=['Watch the bomber, not the bombs: bombs fall straight down from where he is.', 'Move in short taps, not long slides.'],
 faq=[('Why did the whole wave explode?', 'One bomb was missed. That sets off every bomb still falling.')]),

dict(id='four-walls', title='Four Walls', genre='Paddle and bricks',
 tag='Guard the walls of the arena with paddles and break into the brick fortress in the middle.',
 goal='Break the bricks of the fortress, then hit the **gem** at its heart.',
 how=['Each player guards one wall with a paddle. Walls without a player bounce the ball back on their own.',
      'Alone you guard the bottom wall, and the fortress sits high up so the ball takes longer to come back. Two players guard the left and right walls; with three or four, player 1 has the bottom, player 2 the top, player 3 the left and player 4 the right.',
      'Where the ball hits your paddle sets its angle: the edges send it off sharply.',
      'The fortress is **hollow**: its walls are three bricks thick (more on later fortresses), with an empty room round the gem. Get a ball inside and it does the work for you.',
      '**Faint dots** show where every ball is going. When it is heading for your paddle they go on, in your colour, along the way it will bounce off: move the paddle and watch the line swing, then put it on the bricks.',
      '**Crystal bricks** (a white diamond) blow up every brick round them, and set off other crystals nearby.',
      '**Two dots** on a brick: it splits the ball (**MULTI-BALL**; on the first two fortresses into three).',
      '**A capsule** on a brick: breaking it lets a **power-up** fall toward your wall. Catch it with your paddle: **B** two extra balls, **G** guns, **L** laser (shoots through several bricks), **W** wide paddle, **F** fireball (balls smash straight through bricks), **+** an extra life. Guns and laser fire by themselves for a few seconds; the time left shows next to your paddle.',
      'The first two fortresses are full of crystals, multi-ball bricks and power-ups. Later fortresses have fewer.',
      'When only a few bricks are left (under a third), the **gem glows**: hit it (or shoot it) and the rest of the fortress comes down with it.',
      'A life is lost only when the **last ball in play** gets past a paddle. Extra balls that get away cost nothing.',
      '**With 2–4 players** each fortress starts with **one ball**. Another ball joins about every 15 seconds (sooner on harder difficulties), until there is one per player. A lost ball takes the count back down by one, so the team gets a breather. New balls wait a moment on the paddle and start a little slower.'],
 controls=[('Move paddle', 'Left / right (bottom and top walls), up / down (side walls)'), ('Serve', 'A')],
 score=[('Brick', '10 × ring × fortress number (inner rings are worth more), also for bricks a crystal blows up'), ('Gem', '2,000 (plus the bricks it brings down)'), ('Fortress cleared', '1,000 × fortress number and **one extra life**')],
 winlose='Fortresses keep coming: play for score. Every fortress cleared gives the team a life, and so does every 2,500 points. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Talk about where the ball is heading: the player it\'s coming at needs to know.', 'With multi-ball, each player watches their own wall only.', 'Losing the last ball costs a shared life, so a weak wall hurts everyone: move the steadiest player there.'],
 diff=['**Story, Easy:** paddles are 30% longer.', 'Higher levels and later fortresses: faster ball.'],
 tips=['Hit the ball with a paddle edge to steer it into a gap in the bricks.', 'Line the bounce dots up with a crystal: one hit clears a whole patch.', 'Get a ball into the empty room inside: it bounces round breaking bricks from the inside.', 'Once the gem glows, aim for it: that ends the fortress at once.'],
 faq=[('Nobody guards my side.', 'With fewer than 4 players, the empty walls bounce the ball back by themselves.')]),

dict(id='shaft-rescue', title='Shaft Rescue', genre='Cave flyer',
 tag='Fly down a collapsing mine shaft on rotor-packs to rescue a trapped miner.',
 goal='Reach the **miner** at the bottom of each shaft before your rotor power runs out.',
 how=['Hold up to run your rotor and rise; let go to drop. Left and right fly sideways.',
      'The **glowing walls** are deadly. Never touch them.',
      'Your helmet laser (A) burns critters, and slowly burns through wooden walls.',
      'Dynamite (B) blasts a wooden wall at once. Drop it and **get away**: the blast hurts you too.',
      'The team shares one power gauge (POWER in the HUD) that drains over time. If it runs out, every player loses a life and the gauge recharges.',
      'The camera follows the deepest player; anyone left behind is pulled along.'],
 controls=[('Move', 'Left / right'), ('Rotor lift', 'Hold up'), ('Laser', 'A'), ('Dynamite', 'B (6 sticks per shaft)')],
 score=[('Critter', '50 (laser) or 75 (dynamite)'), ('Wooden wall blasted', '75'), ('Miner rescued', '1,000 + power left × 1,000 × shaft + 50 per unused stick')],
 winlose='Shafts keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Every player has their own dynamite. Take turns, so you don\'t blow each other up.',
       'One player clears critters with the laser while another handles walls.'],
 diff=['Higher levels: more critters, moving faster, and power drains a little faster.'],
 tips=['Lasering a wall is slow but safe. Save dynamite for when power is low.',
       'Fall instead of flying where you can: gravity is free.'],
 faq=[('I blew myself up.', 'Dynamite has a short fuse. Drop it, then fly sideways or up straight away.')]),

dict(id='maze-dash', title='Maze Dash', genre='Maze race',
 tag='Get the whole team through a new maze every round. No enemies in co-op: it is a friendly run against the clock.',
 goal='Get **every player** out through the open gap in the right-hand wall before time runs out.',
 how=['Each round is a freshly generated maze. You start on the left; the exit is on the right.',
      'Maze 1 is a warm-up with lots of open space; later mazes have more dead ends.',
      'Co-op has **no hunters and no darkness**. Hunters only come in the Versus race **Hunters**, and the dark only in **Lights out**.',
      'Players who reach the exit wait there safely until the rest arrive.',
      'Gems in the corridors are optional points.'],
 controls=[('Run', 'Stick or arrows (turns happen at junctions, so you can press early; hold a diagonal to take either way without stopping)'), ('Drop a wall behind you (only in Versus: Blockers)', 'A')],
 score=[('Gem', '100'), ('Player escapes', '500 + 20 per second left'), ('Maze cleared', '1,000 × maze number')],
 winlose='Mazes keep coming: play for score. When the time runs out, every player still in the maze loses a life and the clock gets 30 more seconds. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Split up to grab the gems, then meet at the exit.', 'Send a scout ahead; the others follow the path they found.'],
 diff=['Later mazes have more dead ends.', '**Versus, Hunters:** higher levels bring more hunters, moving faster. **Lights out, Story and Easy:** a bigger circle of light.'],
 tips=['Hold the direction you want before you reach a junction: you turn the moment you get there.', 'Hold a diagonal (say up and right) and you run round every corner that goes either way, without a stop.', 'In the Hunters race, hunters can never enter the left-hand edge of the maze where you start, so you can take a moment there to plan your route before you set off.'],
 faq=[('The round did not end when I escaped.', 'Everyone has to get out. Escaped players wait at the exit.')]),

dict(id='floe-builder', title='Floe Builder', genre='Arctic hopper',
 tag='Hop across drifting ice to build an igloo before you freeze.',
 goal='Build the igloo on the shore (16 blocks) by landing on ice rows, then walk inside before the temperature drops to zero.',
 how=['Rows of ice floes drift across the water. Jump up or down from row to row. Landing on the very edge of a floe still counts: you are pulled onto it.',
      'If you fall in the water you can **swim** for one second (left / right). The current carries you along the same way as that row\'s ice. Reach a floe in time and you climb out; otherwise you lose a life.',
      'Every **white** row you land on adds a block to the igloo and turns blue. When all rows are blue, they turn white again.',
      'Hold up or down to keep hopping from row to row.',
      'When the igloo is finished, jump back up to the shore and walk into the door. The igloo is then counted: its blocks disappear one by one, each adding to the score, and then every degree left on the thermometer is counted into the score too.',
      'The temperature (TEMP) keeps falling. At zero you freeze and lose a life.',
      'Geese ride the floes and shove you; crabs bite. Fish are a free snack for points.',
      'From level 5 a bear patrols the shore.'],
 controls=[('Jump between rows', 'Up / down'), ('Walk', 'Left / right'), ('Reverse your row', 'A (costs one igloo block)')],
 score=[('Igloo block', '10 × level (from level 5 on: 50)'), ('Fish', '200'), ('Entering the igloo', '1,000'), ('Each block counted at the end', '20 × level (from level 5 on: 100)'), ('Each degree left at the end', '15 × level (from level 5 on: 75)')],
 winlose='Levels keep coming: play for score. The team starts with 3 extra lives and gets **one more life every 1,000 points**, the moment the score passes it (also while the igloo is counted). The game ends when the team runs out of lives. ' + LIVES,
 coop=['The igloo is shared: every player\'s jumps add blocks.', 'Spread over different rows to turn them blue faster.'],
 diff=['**Story, Easy:** the temperature falls 30% slower.', 'Higher levels: faster floes (up to level 8) and more critters.'],
 tips=['Reversing a row (A) can save you from drifting off screen, but it costs a block.', 'Grab fish when they pass on your row: easy points.'],
 faq=[('I fell in. Is that a life gone?', 'Not yet: swim left or right to the nearest floe within a second and you climb out.'), ('The igloo is done, but nothing happens.', 'Jump up to the shore and walk into the igloo\'s door.')]),

dict(id='jungle-strike', title='Jungle Strike', genre='Run-and-gun commando',
 tag='Push north through enemy jungle, free prisoners, raid supply caches and destroy the fort at the end of each stage.',
 goal='Fight your way north through each stage and destroy the **fort gun** at the end.',
 how=['Move in 8 directions; you fire in the direction you move. A shot that would only just miss a soldier or bunker leans toward it: up close it hits, from further away it bends only a little.',
      'Enemy soldiers and gun turrets shoot at you. Bigger **heavy gunners** take three hits and fire rings of slow bullets. Rocks block the way.',
      'Shoot open the bamboo **cages** and wooden **supply caches**. Freeing a prisoner gives you a grenade, and the prisoner runs off to safety. A supply cache gives you two grenades, and sometimes holds a power-up crate too.',
      'Grenades (B) blow up rocks, bunkers and groups of enemies. You start each stage with 3 and can carry up to 9.',
      'The screen scrolls up on its own: quickly while the way is clear, slowly while enemies fill the screen. You can\'t leave the screen, and its bottom edge pushes you along.',
      'Enemies sometimes drop a **power-up** crate (heavy gunners and bunkers more often than soldiers), and now and then one drifts across the screen by itself. Walk into it to take it. **G** upgrades your gun (double, then spread, then rapid spread), **A** gives armor that soaks up one hit (up to 3, shown as a ring and dots over your soldier), and the rare **1UP** is an extra life for the team.',
      'Losing a life takes your gun down one level.'],
 controls=[('Move and aim', 'Stick or arrows (8 directions)'), ('Fire', 'A'), ('Throw grenade', 'B')],
 score=[('Soldier', '100'), ('Heavy gunner', '300'), ('Gun turret', '400'), ('Prisoner freed', '500 + a grenade'), ('Supply cache opened', '300 + two grenades'), ('Power-up you can\'t use (gun or armor full)', '500'), ('Stage cleared', '3,000 × stage')],
 winlose='Stages keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Move up as a line, each player covering a lane.', 'Pass the grenade work to whoever has the most.', 'Let a player without armor or a gun upgrade take the next crate.'],
 diff=['**Story, Easy:** soldiers fire single shots; heavy gunners fire small, slow rings.', '**Normal and up:** soldiers sometimes fire a three-shot spread, heavy gunners add an aimed shot, and the fort adds a ring now and then. Hard and Arcade bunkers fire wider fans.', 'Higher levels: more soldiers and heavy gunners, firing more often and aiming better.'],
 tips=['Save a couple of grenades for the fort, and for heavy gunners: a grenade takes one out at once.', 'Open every cage and cache you pass: the grenades are worth it.', 'Clearing the screen fast keeps the jungle rolling; a crowded screen slows it down.'],
 faq=[('I can\'t get past the rocks.', 'Throw a grenade at them (B).')]),

dict(id='brick-rain', title='Brick Rain', genre='Falling blocks',
 tag='Bricks of four squares rain into the well. Fill whole rows to melt them away. Together, everyone drops their own bricks into one wide well at once.',
 goal='Turn and slide the falling bricks so they fill **whole rows** across the well. A full row melts away and everything above drops down. Do not let the bricks pile up to the top. Play for the highest score.',
 how=['Bricks come in the seven shapes of four squares. Each player always has a brick falling and sees their **next** brick at the side.',
      'Slide a brick left and right, turn it with A or B, and press down to make it fall faster. Up drops it straight down at once.',
      'A brick settles when it lands on the floor or on other bricks (you have half a second to slide it at the last moment).',
      'Fill a whole row and it melts away. Two, three or four rows at once score much more.',
      '**Together, in one well.** With more players the well is wider (6 columns more per player) and everybody drops bricks into it at the same time. Each player\'s bricks appear above their own spot (the small coloured arrow) and are ringed in their colour, with an outline showing where they will land.',
      'Falling bricks do not pass through each other: a brick that lands on a team-mate\'s falling brick waits on it.',
      'Every 10 rows the level goes up and the bricks fall faster.'],
 controls=[('Slide', 'Left / right (hold to keep sliding)'), ('Turn', 'A (one way) or B (the other way)'), ('Fall faster', 'Down'), ('Drop straight down', 'Up')],
 score=[('1 row', '100 × level'), ('2 rows at once', '300 × level'), ('3 rows at once', '500 × level'), ('4 rows at once', '800 × level'), ('Falling faster (down)', '1 per square'), ('Dropping straight down (up)', '2 per square')],
 winlose='The game ends when the bricks pile up to the top and a new brick has no room. On **Story** the well is cleared twice before that (once on **Easy**): the team keeps its score and level.',
 coop=['Talk about who fills which part of the well: you each start above your own spot, but any brick can go anywhere.',
       'Leave the edges between your spots tidy: a row only melts when everybody\'s part of it is full.',
       'Watch your team-mates\' landing outlines so you do not drop a brick into the gap they were aiming for.'],
 diff=['Easier difficulties make the bricks fall more slowly. Each level is faster than the one before.'],
 tips=['Keep the stack flat and leave one column open for a long straight brick: four rows at once score the most.',
       'Look at your next brick before you place this one.',
       'Gaps covered by bricks are hard to open again. Turn a brick before you drop it to avoid them.'],
 faq=[('Why will my brick not move?', 'A team-mate\'s brick is in the way, or the well wall. Falling bricks block each other.'),
      ('Can the computer players join?', 'Yes. In co-op each one works its own part of the well and plans around where its team-mates\' bricks will land.')]),

dict(id='apex-gp', title='Apex Grand Prix', genre='Overhead racer',
 tag='Race flat out along a side-scrolling circuit and beat the clock to every checkpoint.',
 goal='Reach each **checkpoint** before the clock runs out, and finish the race. The team finishes when its **last car** crosses the line.',
 how=['The road scrolls from left to right. Dodge slower traffic.',
      'Hitting a car makes you crash, which costs time.',
      '**Oil slicks** spin you around.',
      'Narrow **bridges** squeeze the road: line up before you get there.',
      'Every checkpoint adds time to the clock. The HUD shows the time left and how far along the race you are.'],
 controls=[('Gas', 'A or right'), ('Brake', 'B or left'), ('Steer', 'Up / down')],
 score=[('Car overtaken', '50'), ('Race finished', '100 per second left + 2,000 × race number')],
 winlose='Races keep coming: play for score. The game ends when the clock runs out. There are no lives here.',
 coop=['Your team is only as fast as its slowest car. Help stragglers by clearing the way, not racing off.',
       'Cars that fall far behind the leader come back next to them.'],
 diff=['**Story, Easy:** each checkpoint adds 20 seconds instead of 14.', 'Higher levels: more traffic and oil.'],
 tips=['Brake a little before bridges: crashing costs far more time.', 'Stay out of traffic lanes when there\'s a gap.'],
 faq=[('Why did the race not end when I crossed the line?', 'Everyone has to finish. The race ends when the last car crosses.')]),

dict(id='night-drive', title='Night Drive', genre='Endurance racer',
 tag='Drive as a convoy from morning, through snow and dusk, into the night.',
 goal='Overtake enough cars before each day ends, for five days. Each day has a **quota** shown as CARS in the HUD.',
 how=['A day lasts 80 seconds (the bar at the top left). It goes from day to snow to dusk to night to fog.',
      '**Snow** makes the road slippery. At **night** you only see tail lights; your own car\'s number plate glows in your colour. In **fog** you only see cars close to you.',
      'Hitting a car slows the whole convoy almost to a stop.',
      'Driving on the shoulder slows you down.',
      'The convoy shares one speed: anyone can accelerate or brake. Each player steers their own car.'],
 controls=[('Gas', 'A or up (anyone)'), ('Brake', 'B or down (anyone)'), ('Steer your car', 'Left / right')],
 score=[('Car overtaken', '20 × day'), ('Day survived', '1,000 × day')],
 winlose='The trip lasts five days (DAY 1/5 at the top). Meet the last day\'s quota and you win. If the quota isn\'t met when a day ends, the game is over. There are no lives here.',
 coop=['Spread across the lanes, but stay out of each other\'s way: cars bump each other sideways.',
       'One crash slows everyone, so call out traffic.'],
 diff=['Quota for day 1: 30 cars on Story, 36 on Normal, 45 on Arcade. It grows by about 10 every day.', 'Higher levels: faster and denser traffic.'],
 tips=['Keep the gas down: speed is what passes cars.', 'Slow down a little in snow and fog rather than crashing.'],
 faq=[('Who controls the speed?', 'Everyone. If anyone holds gas, the convoy speeds up; braking slows it.')]),

dict(id='crossing-rush', title='Crossing Rush', genre='Lane crosser',
 tag='Hop across a busy road and a river, and park in all five docks.',
 goal='Fill all **five docks** at the top of the screen. Then the next, faster level starts.',
 how=['Each press moves you one hop.',
      'Hop into an empty dock. Hopping into a full dock, or onto the bank between docks, costs a life.',
      'The bottom half is a road: don\'t get run over.',
      'The top half is a river: you must stand on logs or rafts. Falling in costs a life.',
      'Some rafts **sink** for a moment; get off before they go under.',
      'Each player has their own countdown clock. If yours runs out, you lose a life.'],
 controls=[('Hop', 'Stick or arrows (one hop per press)')],
 score=[('Each new row reached', '10'), ('Reaching a dock', '200 + 10 per second left on your clock'), ('All docks filled', '1,000 × level')],
 winlose='Levels keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Each dock only takes one player, so aim for different docks.', 'Several players on one log is fine.'],
 diff=['**Story, Easy:** each clock starts at 45 seconds instead of 30.', 'Higher levels: faster traffic and logs, and more traffic with more players.'],
 tips=['On the river, ride a log sideways toward your dock before hopping up.', 'Wait for a gap: timing beats speed.'],
 faq=[('A log carried me off screen.', 'Hop off before the edge: logs don\'t wait for you.')]),

dict(id='volt-maze', title='Volt Maze', genre='Maze shooter',
 tag='Shoot through rooms of robots where every wall is electrified, before the grinner arrives.',
 goal='Clear rooms of robots and keep going through the doors for as long as you can.',
 how=['Every wall is **electrified**: touching one costs a life.',
      'Robots wander and shoot at you. They also fry on walls and blow up when they bump into each other.',
      'Hold A to stop and fire in the direction you face.',
      'Each room shows its **goals** above the play area: always **clear the room** of robots, and in every second room also **grab the power cell**.',
      'Destroy the last robot and **ROOM CLEARED** flashes up with a bonus. Grab the glowing cell for another bonus.',
      'Leave through any open door to enter a new room. The door you came in by is sealed. You can leave before the goals are done; you just miss the bonuses.',
      'Every player\'s own score is shown in their colour above the room.',
      'Stay too long in a room and the **grinner** bounces in and chases the nearest player. It cannot be destroyed; a shot only stuns it for a moment. Leave.'],
 controls=[('Move', 'Stick or arrows (8 directions)'), ('Fire', 'Hold A (you stop while firing)')],
 score=[('Robot shot', '50'), ('Robot fried on a wall', '50'), ('Two robots collide', '100'), ('Room cleared (last robot gone)', '10 × robots in the room × room number'), ('Power cell', '100 × room number')],
 winlose='Rooms keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Spread out so the robots split their fire.', 'Agree on which door to take; the room changes when anyone leaves.', 'Points go to whoever earned them: the shooter, the player a robot was chasing when it fried, and the player who finished the room.'],
 diff=['Higher levels: more robots, firing more and aiming better, and the grinner arrives sooner.'],
 tips=['Lure robots into walls and into each other: free points.', 'You don\'t have to clear a room. When the grinner comes, just go.'],
 faq=[('I touched a wall and died.', 'Every wall is electrified. Give them a wide berth.')]),

dict(id='rink-rally', title='Rink Rally', genre='Air hockey',
 tag='Your team against the machine on an air-hockey rink. First to seven wins.',
 goal='Score **7 goals** in the right-hand goal before the machine scores 7 in yours.',
 how=['Your team guards the left half of the rink. Each player has a striker.',
      'The machine plays one skater for each of you.',
      'Hit the puck by moving into it. The faster you move, the harder you hit.',
      'Press A next to the puck for a power shot straight at the goal.',
      'Win a match and the next one is faster.'],
 controls=[('Move striker', 'Stick or arrows (in your half)'), ('Power shot', 'A next to the puck')],
 score=[('Goal', '1,000 × match'), ('Match won', '5,000 × match')],
 winlose='Matches keep coming. The game ends when the machine wins a match. There are no lives here.',
 coop=['One player defends the goal mouth, the others attack.', 'Don\'t crowd the puck: you block each other.'],
 diff=['Higher levels: faster, sharper machine skaters.'],
 tips=['Power shots are strongest from straight in front of the goal.', 'Bank the puck off the side walls to get past defenders.'],
 faq=[('Can I cross the middle line?', 'No, strikers stay in their own half.')]),

dict(id='hive-breaker', title='Hive Breaker', genre='Shield-chewing shooter',
 tag='Chew through a living shield, charge your cannon and blast the hive core.',
 goal='Destroy the **hive core** behind its shield with your cannon, hive after hive.',
 how=['Fly into the shield to chew away cells. Each eaten cell gives the team **1 energy**. Bumping the core directly gives 2.',
      'You can also shoot cells away from a distance: every second cell you shoot gives 1 energy too.',
      'With 5 energy, press B to call the **cannon** to the left edge of the screen. It follows your height. Press B again to fire it across.',
      'The cannon shot destroys the core if it reaches it through a hole in the shield. It flies straight through your team.',
      'The core sometimes spits a **swirl** that flies at you. Hitting it with the cannon in mid-flight is worth a lot.',
      'A **mine** hunts you everywhere except the shimmering **neutral zone**. Inside the zone you are safe, but you can\'t shoot.',
      'Your jet always faces the hive: push left to fly backwards, still shooting at the shield.',
      'The screen wraps from top to bottom.'],
 controls=[('Fly (left = backwards)', 'Stick or arrows (8 directions)'), ('Shoot', 'A'), ('Call cannon (5 energy)', 'B'), ('Fire cannon', 'B again')],
 score=[('Shield cell shot', '10 (+1 energy every second cell)'), ('Shield cell eaten', '50 + 1 energy'), ('Bumping the core', '100 + 2 energy'), ('Core destroyed', '1,000 (2,000 while it spins)'), ('Swirl hit in flight', '6,000')],
 winlose='Hives keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Energy is shared. Anyone can call the cannon, and whoever called it aims it.',
       'The cannon shot never hurts teammates.'],
 diff=['Higher levels: faster swirl and mine.'],
 tips=['Chew a tunnel straight toward the core, then line the cannon up with it.', 'Duck into the neutral zone when the mine gets close.'],
 faq=[('B does nothing.', 'The cannon needs 5 energy (the ENERGY dots in the HUD). Eat or shoot more shield cells.')]),

dict(id='squid-dive', title='Squid Dive', genre='Slide maze',
 tag='Jet down a reef trench, rock to rock, ahead of a slow fishing net. A relaxed one to play together.',
 goal='Get the team down the trench to the **grotto** at the bottom. A slow **fishing net** follows you down. Every trench is new and a little longer; play for the highest score.',
 how=['Press a direction and your squid **jets** that way until it hits rock. It can\'t stop or turn halfway.',
      'Squids **pass through each other**: nobody blocks anybody.',
      'The **net** starts lowering as soon as the trench begins. It lowers faster the deeper the team gets (twice as fast by the grotto), and also hurries when everyone is far ahead.',
      'While the net is on screen the music turns into a fast **time-attack** tune.',
      '**Pearls** slow the net: every 100 pearls the team picks up store one **net hold** (50 on Story, 75 on Easy, 120 on Hard, 150 on Arcade), and so does every **anchor** (one in each of the first four trenches, then two). You can keep three. When the net comes close to the team, a stored hold slows it to a quarter of its speed by itself: for 2½ seconds near the top of the trench, down to 1 second near the grotto. Holds and pearls start again from nothing in each new trench. The panel on the right shows your holds and the pearls toward the next one.',
      '**Shells** (striped nautilus shells) hide in short dead ends: 5 points, against 1 for a pearl. Every **400 points** brings the team an extra life. Every square a jet can reach has a pearl on it.',
      '**Urchins** sit in some shafts (from the second trench on Story and Easy). Their spines come out on a slow, steady beat: jet past while they are in.',
      'Sit still for a moment and an **arrow** in your colour shows the jet that leads on to the grotto (after 1½ seconds on Story, 3 on Normal, 5 on Hard, never on Arcade).',
      'Every trench is checked before you play: wherever you stop, there is always a way on to the grotto.',
      'The gauge on the left shows the trench from the top down to the goal, with the net and every squid. Coral, crabs, starfish and fossils in the rock are only scenery.'],
 controls=[('Jet', 'Stick, arrows or keys of your zone (touch: swipe the way you want to go)')],
 score=[('Pearl', '1'), ('Shell', '5'), ('Anchor', '2 + a net hold'), ('A full set of pearls with three holds stored', '5'), ('Freeing a team-mate', '5'), ('Reaching the grotto', '10 each'), ('Trench cleared', '20 × trench + 5 a squid'), ('Every pearl in the trench', '50 more'), ('Every 400 points', 'An extra life for the team (co-op)')],
 winlose='Trenches keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['A squid stung by an urchin floats up in a **bubble** with a 10-second countdown (14 on Story and Easy). A team-mate who touches the bubble frees it, and no life is lost. If the countdown runs out or the net gets there first, it costs a life.',
       'If the net reaches a squid while a team-mate is still well ahead of it, that squid is **swept along** to the team and loses nothing.',
       'A trench is cleared when every squid still in the game has reached the grotto. Squids that are already there wait safely.'],
 diff=['**Story** and **Easy** are gentle: a slower net and no urchins in the first trench. From **Normal** up the net presses harder, and higher difficulties make it faster still and add more urchins. Each trench is a little longer than the last, and the net is 5% faster in each new trench. When the team gets far ahead, the net hurries to catch up while it is still off screen, then slows back to its own speed before it comes into view.'],
 tips=['Look at where a jet ends before you press: a wrong jet can take you back up toward the net.',
       'Stuck? Wait a moment for the arrow.',
       'Sweep up long rows of pearls early in each trench: the holds they store slow the net later, when it is close.',
       'Dive together: if one of you gets stung, the other is right there to pop the bubble.'],
 faq=[('My squid won\'t move.', 'There is rock right next to you that way. Try another direction.'),
      ('How do I play on a phone?', 'Swipe the way you want to jet. Keep your finger down and swipe again for the next jet.')]),

dict(id='pothole-party', title='Pothole Party', genre='Swallow and grow',
 tag='You are a hungry pothole. Swallow the crumbs, then the cakes, and in the end the whole picnic.',
 goal='Swallow enough of each **place** before the clock runs out: 80% of it on Normal. There are five places (picnic, farm, beach, town and space port), and then they come round again with less time. Play for the highest score.',
 how=['You swallow anything **your size or smaller** that you slide under. Everything has a size from 1 to 5.',
      'Every bite fills the bar under your pothole. When it is full you **grow** a size. The number beside the bar is your size.',
      'Under something too big, it wobbles and a sign shows the size it needs.',
      'A big mouthful slows you down for a moment.',
      'Chicks, crabs, cats and little aliens trot away when you come close.',
      'A **golden star** floats down now and then: it gives 5 more seconds.',
      'Once enough is eaten you get a few seconds to **clean up** the rest for more points.',
      'A **road roller** drives across from the second place on (the third on Story and Easy, the first on Hard and Arcade). An arrow at the edge shows where. It flattens you and costs one size. The very biggest potholes can swallow it.'],
 controls=[('Slide', 'Stick, arrows or keys of your zone')],
 score=[('Things of size 1 to 5', '1, 3, 8, 20, 50'), ('Five or more bites in a row', '1 more each, 2 more from ten'), ('Golden star', '5 + 5 seconds'), ('Place eaten', '20 × place'), ('Every last crumb', '50 + an extra time back'), ('The road roller', '60')],
 winlose='Places keep coming: play for score. When the clock runs out, one **extra time** is used up and the clock gets 12 more seconds (20 on Story and Easy). With none left, the game is over.',
 coop=['**Overlap a team-mate** and your potholes join into one bigger hole. Two of the same size swallow things one size up.',
       'A joined mouthful feeds everyone in it. The rest of the team grows a little from every bite too.',
       'More players means more things to eat and less time.'],
 diff=['Higher difficulties: less time, more to eat for the goal, and more rollers.'],
 tips=['Start with the smallest things and look for places where they lie close together.', 'Big things are worth the most: join up for them as soon as you can.', 'Keep eating without a break: bites in a row are worth more.'],
 faq=[('Why can\'t I swallow this?', 'It is bigger than you. Grow first, or overlap with a team-mate.')]),

dict(id='leaf-leapers', title='Leaf Leapers', genre='Bounce climber',
 tag='A frog that never stops bouncing climbs a giant beanstalk, ahead of a greedy caterpillar.',
 goal='Bounce from leaf to leaf up the beanstalk to the **cloud garden** at the top. Every stalk is new and a little taller; play for the highest score.',
 how=['Your frog **bounces by itself**. You only steer left and right.',
      'Go off one side of the screen and you come back on the other.',
      '**Dry orange leaves** crumble after one bounce and grow back a moment later. Leaves with a ladybird under them **glide** from side to side.',
      '**Mushrooms** spring you high. A **dandelion** carries you up for a moment.',
      'Land on a **wasp** from above to pop it. Touch it any other way and it knocks you down.',
      'The **caterpillar** eats its way up from below, slowly. Fall off the bottom of the screen and it costs a life.',
      'The gauge on the left shows the way to the cloud, the caterpillar and every frog.',
      'There is always a sound leaf in reach: every stalk is made so that you can climb it.'],
 controls=[('Steer', 'Left and right on the stick, arrows or keys of your zone')],
 score=[('Dew drop', '1'), ('Climbing', '1 for about every two leaves'), ('Leapfrog off a team-mate', '2'), ('Wasp popped', '5'), ('Reaching the cloud', '10 each'), ('Stalk climbed', '15 × stalk + 5 a frog'), ('Every 200 points or so', 'An extra life for the team')],
 winlose='Stalks keep coming: play for score. The game ends when the team runs out of lives. ' + LIVES,
 coop=['Land on a **team-mate\'s head** to be flung much higher.',
       'If the team climbs away from you, a dandelion **floats you back up** and you lose nothing.',
       'Once the first frog is on the cloud, the others have 12 seconds to follow. Then the next stalk begins for everyone.'],
 diff=['**Story** and **Easy**: a slower caterpillar, fewer dry leaves and wasps. Higher difficulties and later stalks: more of both, more gliding leaves, wider gaps.'],
 tips=['Look at the leaf you want next while you are still on the way up.', 'Let go of the stick to drop straight down onto a leaf.', 'The way round the side of the screen is often the shortest.'],
 faq=[('How do I jump?', 'You don\'t have to: your frog bounces every time it lands. Just steer.')]),

dict(id='lawn-loop', title='Lawn Loop', genre='Loop and claim',
 tag='Ride out into the tall grass, loop back to your lawn, and everything inside is mown.',
 goal='Mow enough of each **garden** before sunset: 65% of it on Normal. Each garden has more moles, and ponds from the second one on. Play for the highest score.',
 how=['Drive off the lawn and your mower lays a **track**. Come back to the lawn anywhere, and everything inside the loop is mown at once.',
      'Let go and you stop. On the lawn you are always **safe**.',
      '**Moles** dig about in the tall grass. If one crosses your open track, the track is cut and it costs a life. On Story and Easy you only lose the track.',
      'Close a loop round a mole to **catch** it.',
      'Driving back over your own track does no harm: it only drops that part.',
      'You can\'t drive through **ponds**.',
      '**Presents** in the grass, driven over or looped: a **clock** (10 more seconds), a **bolt** (a faster mower), a **horn** (the moles fall asleep) and garden **gnomes** (points).',
      'The sun along the bottom fence shows how much time is left.'],
 controls=[('Drive', 'Stick, arrows or keys of your zone; let go to stop')],
 score=[('Mowing', '1 for every 6 squares'), ('Big loop, huge loop', '5, 15 more'), ('Mole caught', '15'), ('Garden gnome', '10'), ('Garden finished', '20 × garden + a point for every 3 seconds left')],
 winlose='Gardens keep coming: play for score. A finished garden brings a lost life back. At sunset the team loses a life and gets 25 more seconds. The game ends when the team runs out of lives. ' + LIVES,
 coop=['All lawn belongs to the team: anyone can come home to it anywhere.',
       'Tracks of team-mates don\'t get in each other\'s way.',
       'When a team-mate\'s loop mows the grass round you, you are safe too.'],
 diff=['Higher difficulties: more to mow, less time, and more and faster moles.'],
 tips=['Several small loops are safer than one huge one.', 'Watch which way a mole is heading before you cut across in front of it.', 'Loop along the fence: moles only come at you from one side there.'],
 faq=[('My loop didn\'t close.', 'The track has to come back to mown lawn. The garden fence doesn\'t close a loop.')]),

dict(id='jelly-jumble', title='Jelly Jumble', genre='Drop and merge',
 tag='Drop wobbly jellies into one big glass bowl. Two of a kind pop into a bigger one, and one pop often sets off the next.',
 goal='Do what each **bowl** asks for before it gets too full. The card at the top left shows the task: make a big jelly, wash the stones away, set the jellies in the bubbles free, or set off a long chain. After a few bowls there is a **jelly party** with nothing to do but pop. Play for the highest score.',
 how=['Two jellies of the **same kind** that touch pop into the next bigger kind. There are ten kinds, from tiny **Pip** to **Majesty** with the crown. The card on the right shows them in order.',
      'The dotted line shows where your jelly will fall. If it would land on its twin, the twin lights up.',
      'The little bubble beside your cloud shows your **next** jelly. Press B to swap the two.',
      'A new jelly that pops again right away makes a **chain**: x2, x3 and so on, up to x9.',
      'A **star** makes any jelly it touches one size bigger.',
      'Every pop fills the rainbow tube at the bottom. When it is full, **jelly fever** starts: for 6 seconds or a little more, points count double and twins pull together from further away.',
      'Now and then the shop tips in a **scoop** of small jellies by itself.',
      'From the third bowl on, sleepy **stones** can fall in too. Two pops right beside a stone wash it away (three in the bowls that ask for stones). Two pops beside a **bubble** free the jelly inside, and so does a jelly of the same kind.',
      'If the pile stays above the line at the top, a countdown starts: about 4 seconds, or 6 on Story and Easy. At zero the bowl **spills**: the top layer pops away and it costs a life.',
      'Each bowl has its own shape: round, pointed, with bumps, or with pegs in it.'],
 controls=[('Move your cloud', 'Left and right on the stick, arrows or keys of your zone'), ('Drop the jelly', 'A (tap, or hold to keep dropping)'), ('Swap it for the next one', 'B')],
 score=[('A pop, by the size it makes', '1, 3, 6, 10, 15, 21, 28, 36, 45'), ('Chain', 'Times 2, 3, 4 and so on, up to 9'), ('Dropped right on its twin', '20 more, then 40, 60, 80 and 100 for hits in a row'), ('Two players\' new jellies pop together', '10 more'), ('Jelly fever', 'Pops count double'), ('Stone washed away', '15'), ('Bubble opened', '10'), ('Saved at the last moment', '25'), ('Two Majesties', '120 and a full rainbow tube'), ('Bowl cleared', '50 + 25 × bowl, and a little for every jelly left'), ('Extra life for the team', 'At 20,000 points, then again further on (later with more players)')],
 winlose='Bowls keep coming: play for score. Every spill costs a life, and the game ends when the team runs out of lives. ' + LIVES,
 coop=['Everyone drops into the **same bowl**, and everything in it belongs to the team.',
       'A jelly you have just dropped wears a ring in your colour. If it pops with a team-mate\'s new jelly, you both cheer: 10 more points and a good splash in the rainbow tube.',
       'More players means bigger tasks and bigger scoops.'],
 more='More players also means bigger tasks and bigger scoops, and one extra team life per player.',
 diff=['**Story** and **Easy**: fewer scoops and a longer countdown before a spill. On Story every cleared bowl also gives a life back.', 'Higher difficulties: more scoops and more jellies in them. Later bowls get busier too.'],
 tips=['Keep big jellies together at one side, so they can find each other.', 'Put a small jelly next to the one it will turn into: that is how chains start.', 'Save a star for a big jelly.', 'Don\'t cover a stone or a bubble. You need to pop jellies right beside it.'],
 faq=[('Why did a jelly drop by itself?', 'You held A. Holding it keeps dropping. Tap for one at a time.'),
      ('How do I get the biggest jelly?', 'Two of every kind make one of the next. Match the small ones first and keep the big ones side by side.')]),

dict(id='lantern-bay', title='Lantern Bay', genre='Deep-sea fishing',
 tag='Lower a glowing lantern into the night bay, dodge the fish, then turn round and catch them all.',
 goal='Bring home what each **trip** asks for: a number of coins, a few fish of one kind, or a really big one. The task is at the top of the screen. Every trip goes deeper, up to the sixth. Play for the highest score.',
 how=['**Way down:** dodge the fish. A small fish that bumps you hugs your lantern and comes along, but it costs the team a **heart**. A big one only pushes you away, and costs a heart too. When the line is all out, or the hearts are gone, everything turns round.',
      '**Way up:** now touch every fish you can. Swing your **net** to scoop up the ones near you.',
      '**In the air:** the whole catch flies out of the water. It pays its coins, and pays **again** if you catch it in your basket.',
      'Swim close past a fish on the way down without touching it for a **close shave**: 1 to 5 coins.',
      '**Big fish** pull back. Stay on one until its ring is full, about a second. Two lanterns together are twice as quick.',
      'Spiky **urchins** and stinging **jellyfish** make you dizzy for a moment. On the way up you also drop your last small fish (not on Story and Easy). They come from the second trip on (on Hard and Arcade from the first).',
      '**Golden** fish pay three times as much. Old boots, teapots and treasure chests never hurt you, so grab them on the way down too.',
      'A sleeping **whale** lies in some trips. Swim up to it and see what happens.',
      'After each trip everyone picks one of **three prizes** by swimming onto it: a longer line, one more heart, a bigger net, a magnet, a faster dash, a brighter lamp or a lucky star. You have 6 seconds.',
      'New kinds go into your **fish log**. There are 20 things to find.'],
 controls=[('Steer', 'Stick, arrows or keys of your zone'), ('Dash under water', 'A'), ('Swing the net (way up)', 'B'), ('Hop with your basket (in the air part)', 'A')],
 score=[('Pearl', '1'), ('Close shave', '1 to 5, more for several in a row'), ('Small fish', '1 to 12, the deeper the more'), ('Big fish', '20, 30 or 50'), ('Golden fish', 'Three times as much'), ('Boot, rubber ring, teapot, message, treasure', '1, 4, 5, 6, 25'), ('Caught in the basket', 'The same again, 1 more in a hop'), ('Five fish in a row', '5, then 10, then 15'), ('First of its kind', '3'), ('Each heart left at the bottom', '3'), ('Deeper than ever before', '10'), ('Big fish pulled in together', '10'), ('Trip done', '10 × trip')],
 winlose='Trips keep coming, and after the sixth the tasks grow quickly (not on Story): play for score. The team starts with **2 lives** on Normal (5 on Story, 3 on Easy, 2 on Hard, 1 on Arcade), however many play. Missing the task costs one, and bringing home twice what was asked gives a lost one back. Miss a task with no lives left and the game is over. Hearts are not lives: they come back on every trip.',
 coop=['Everything you catch counts for the **team\'s task**.',
       'The hearts are shared: 3 of them, 4 with two or three players and 5 with four (and 2 more on Story and Easy).',
       'Hold on to a **big fish together**: it goes twice as fast and pays 10 more.',
       'Everyone picks their own prize. A longer line, one more heart and a lucky star help the whole team.'],
 more='More players also means bigger tasks, more fish and more hearts. The number of lives stays the same.',
 diff=['**Story** and **Easy**: smaller tasks, two more hearts, and small fish move out of your way on the way down.', 'Higher difficulties: a faster line, more spiky things and more coins to bring home.'],
 tips=['On the way down, look at the bottom of the screen: that is where the next fish come from.', 'A fish that hugs you still counts as caught. One bump for a good fish can be worth it.', 'Wait for three fish or more before you swing the net.', 'In the air, go for the big ones first. They pay the most.'],
 faq=[('Why did we turn round so early?', 'The hearts ran out. Every bump on the way down costs one.'),
      ('The task says a fish. Where is it?', 'The light calls a few of them out on the way up, so there is always one to find.'),
      ('My lantern fell asleep.', 'It nods off when you don\'t touch the controls for some seconds, so that nobody has to wait for you. Move or press a button to wake it.')]),

dict(id='bubble-patrol', title='Bubble Patrol', genre='Garden bath time',
 tag='Muddy critters want to stomp on the flowers. Give them all a bath!',
 goal='Keep the **flower bed** in the middle safe. Wash every muddy critter that comes along, through six **waves** in each garden. In the sixth a muddy **giant** arrives: wash all five parts of it and the garden is saved. Play for the highest score.',
 how=['Your **bubble blaster** aims and sprays by itself at the nearest muddy critter. You only run to where you are needed.',
      'Clean critters leave **soap stars**. Collect them to fill the bar at the top. When it is full, everyone picks one of three **cards**.',
      'Cards are bath toys: more bubbles, faster bubbles, bigger bubbles, bouncy bubbles, rubber ducks, a sprinkler, a fan, a star magnet, quick boots, a bigger splash when you slide, and new flowers. Each can be picked up to three times.',
      'The ring at your feet fills as you wash. When it is full, press B for a **big bubble burst** all round you.',
      '**Slide** with A to splash mud off whatever is in your way. Nothing can bump you while you slide.',
      'Walk into a muddy critter and you tumble and sit dizzy for a moment. You never lose a life that way.',
      'Critters stomp the **twelve flowers** flat one by one. In the first gardens a few grow back after each wave.',
      'Each side of the bed has a small **sprinkler** that goes off by itself when the first critter gets there, once in each garden.',
      'After every wave a **chest** opens with a present for everybody.',
      'Piglets waddle, hogs roll, ducklings walk in a row, frogs leap, hippos need a lot of soap, and moles can\'t be washed until they pop out of the ground.'],
 controls=[('Run', 'Stick, arrows or keys of your zone'), ('Slide', 'A'), ('Big bubble burst', 'B, when the ring at your feet is full'), ('Pick a card', 'Left or right, then A')],
 score=[('Piglet, hog, duckling, frog', '1'), ('Mole', '2'), ('Hippo', '5'), ('Wave done', '3 + 2 × garden'), ('Part of the giant', '5 × garden'), ('Giant clean', '20 × garden'), ('Each flower still standing at the end', '2 × garden, up to 10'), ('20, 50, 100 or 200 clean in a row', 'The same number of points, once each')],
 winlose='There are four gardens, and then they come round again, busier each time: play for score. The team starts with **2 lives** on Normal (5 on Story, 3 on Easy, 2 on Hard, 1 on Arcade), however many play. When **all twelve flowers** are flat, one life is used up, a big wave of water washes the garden and the bed grows back. If that happens with no lives left, the game is over. Finish a garden with 10 flowers standing (6 on Story) and you get a lost life back.',
 coop=['Spread out: one of you on each side of the flower bed.',
       'Soap stars fill **one bar for the whole team**, and everyone then picks a card of their own.',
       'Presents from a chest are for everybody.'],
 more='More players also means more critters with thicker mud. The number of lives stays the same.',
 diff=['**Story** and **Easy**: fewer and slower critters, and a shorter tumble. On Story all the flowers grow back after every wave.', 'Higher difficulties: more critters, quicker feet and quicker stomping.'],
 tips=['Look for the splashes of mud at the edge: the next critters come from there.', 'Wash the ones in the flower bed first.', 'Keep moving. If you stand still for some seconds you doze off, and the blaster only dribbles.', 'Save the big burst for a crowd.'],
 faq=[('How do I shoot?', 'You don\'t have to. The blaster sprays by itself when something muddy is close enough.'),
      ('B does nothing.', 'The ring at your feet has to be full, and there must be something muddy near you.')]),

dict(id='sundown-slide', title='Sundown Slide', genre='Hill glider',
 tag='Roll down the hills, fly off the tops and race the sun to the next nest.',
 goal='Fluffy little gliders chase the sunset from **island** to island. Reach the **nest** at the end of each island before it gets dark. Play for the highest score.',
 how=['**Hold A on the way down** to get heavy and fast. **Let go on the way up** to fly off the top.',
      'Land on a slope that leads down while you hold A and you make a **perfect slide**: a star, more speed and a little more sunlight.',
      'Perfect slides fill the **rainbow**. When it is full you get 6 seconds of rainbow time (more if you keep sliding well): you are fast, coins count double and rocks can\'t stop you.',
      'The **sun** at the top is your clock. Reaching a nest gives back a good bit of it, and every coin a tiny bit.',
      'When it gets dark everyone curls up and sleeps for a moment. That costs one life, and then a new, shorter day begins right where you are.',
      'Press B in the air for a **somersault**. Finish it before you land, or you stumble.',
      '**Clouds** are soft to bounce on, **balloons** pop, **rings** of wind push you on and **flowers** fling you up high.',
      '**Puddles** (from the second island) slow you down. Sleepy **rocks** (from the third) stop you with a bonk. Hop over them with B.',
      'Each island ends with a ramp over the sea. Fall short and you skip across the water like a flat stone.',
      'There are six kinds of island: a meadow, sweets, mushrooms, snow, autumn hills and lavender, where you float like a feather. Then they come round again.'],
 controls=[('Dive', 'Hold A (or hold down)'), ('Fly', 'Let go'), ('Somersault in the air, hop on the ground', 'B'), ('A gentle push', 'Left / right')],
 score=[('Coin', '1 (2 in rainbow time)'), ('Perfect slide', '2, then 3, 4 and 5 for slides in a row'), ('Nearly perfect slide', '1'), ('Somersault', '2, then 4 and 6 for more in one flight'), ('Balloon, cloud, ring', '2, 3, 3'), ('Flower', '1'), ('Rock in rainbow time', '3'), ('First to the nest', '5 + 5 × island'), ('Everyone else at the nest', '3 each'), ('All together at the nest', '5'), ('Extra life for the team', 'At 300 points, then again further on (later with more players)')],
 winlose='Islands keep coming, and the sun sinks a little faster on each new one (not on Story): play for score. Every night costs a life, and the game ends when night falls and there are no lives left. ' + LIVES,
 coop=['There is **one sun** and **one rainbow** for the whole team. Everybody\'s perfect slides fill it, and everybody gets it.',
       'If you fall behind, the wind pushes you. If you drop off the screen, a friendly **bird** carries you back to the others.',
       'Fly close behind a team-mate for a little extra speed.',
       'After every island each of you gets a **silly prize** for what you did most.'],
 more='More players also means that the rainbow needs more perfect slides, and one extra team life per player.',
 diff=['**Story** and **Easy**: a slower sun, and perfect slides and somersaults are easier. On Story the sun sinks no faster on later islands.', 'Higher difficulties: a faster sun, and more puddles and rocks.'],
 tips=['Watch the ground, not your glider: press A when the hill under you starts to go down.', 'A small label shows when to hold A and when to let go, until you have the knack.', 'Let go near the bottom of the valley, not halfway up the next hill.', 'Somersault only when you are high up.'],
 faq=[('I am so slow.', 'You are probably holding A up the hill as well. Hold it only on the way down.'),
      ('What if I can\'t do it yet?', 'You always keep rolling, even without a button, and your team-mates and the bird bring you along.')]),
dict(id='high-five-garden', title='High Five Garden', genre='Two-hand flower slapper',
 tag='Two sticks, two hands: high five the flying flowers before they get away.',
 goal='You have **two gloves, one for each hand**. Flowers with funny faces fly up out of the garden: high five as many as you can. Play for the highest score.',
 how=['The **left stick** moves your left glove and the **right stick** your right glove, both at the same time. Touch a flower and it pops.',
      'Pop flowers quickly one after another for a **combo**: from the third on, each one pays a bonus that keeps growing.',
      'The **sun bar** at the bottom belongs to the whole team. Flowers that get away and burrs take some of it, and every flower you pop gives a little back.',
      'Keep your hands off the dark, spiky **burrs** (from the second garden). They cost a good bit of sun and end your combo. A glove that you hold **still** is safe from them.',
      'A **cloud** with a ring of lights brings a flower shower. A **snail** with a ring of lights (from the second garden) makes everything fly slowly for a while.',
      'A **big bloom** (from the third garden) wants two hands at the same time: both of yours, or one of yours and one of a friend\'s. It takes every flower on the screen with it.',
      'Slap a fluffy **puff** and its seeds fly off, ready to be slapped too.',
      'When the time is up the **flower party** begins: a few seconds of flowers everywhere, with no burrs and nothing to lose.',
      'There are five gardens to see, by day and by night. From the sixth on each brings a twist, such as giants, little ones or everything upside down.'],
 controls=[('Left hand', 'Left stick or D-pad'), ('Right hand', 'Right stick, or the four face buttons'), ('Alone at the keyboard', 'WASD and the arrow keys'), ('Two at the keyboard', 'WASD and IJKL, arrows and numpad'), ('Touch', 'One finger for each hand'), ('One stick only', 'Both hands fly together; hold A to spread them')],
 score=[('Daisy, seed', '1'), ('Poppy, whirl, puff', '2'), ('Star flower, snail, cloud', '3'), ('Big bloom', '15'), ('Combo', '+10 for the third flower in a row, then 5 more each time, up to +50'), ('High five with a team-mate', '10')],
 winlose='Gardens keep coming, each a little brisker than the last: play for score. The game ends when the sun bar is empty. After every garden you get some sun back.',
 coop=['There is **one sun bar** and **one combo** for the whole team, so everybody\'s flowers count for everybody.',
       'Touch a team-mate\'s glove with yours for a **high five**: 10 points, a bit of sun, and the flowers around you pop.',
       'A big bloom can be opened by two friends, one hand each.'],
 more='More players also means more flowers, and each one that gets away costs less.',
 diff=['**Story** and **Easy**: slower and fewer flowers, bigger reach, more time for a combo, and mistakes cost less.', 'Higher difficulties: faster and more flowers, more burrs, and mistakes cost more.'],
 tips=['Give each hand its own half of the screen.', 'Is a burr coming at a hand? Let go of that stick.', 'Go for flowers that fly in a row: one sweep is a combo.', 'Save the big bloom until the screen is full.'],
 faq=[('My second glove follows the first.', 'That happens when you don\'t steer it for a few seconds. Move its stick and it is yours again.'),
      ('My gloves went pale and flowers fly past them.', 'They dozed off, because nobody was steering. Move a stick.')]),
]

# Archived games: older games that are no longer updated. They stay in the game (under ARCHIVE in
# the game list) and get pages, but come last and are marked archived. Keep in step with src/games/index.js.
ARCHIVED = {'shaft-rescue', 'skyguard', 'fuel-river', 'vine-runners'}
G = [g for g in G if g['id'] not in ARCHIVED] + [g for g in G if g['id'] in ARCHIVED]
ACTIVE = [g for g in G if g['id'] not in ARCHIVED]

# Competitive modes. Versus = everyone at once; turns = one full solo game each, best score wins.
VERSUS = {
 'high-five-garden': ('Flower rush', [
   'Three gardens, one sky, and everyone plays for themselves. Whoever slaps a flower gets its points, plus a small bonus for a combo.',
   'A burr costs you **10 points**. There is no sun bar, and flowers that get away cost nothing.',
   'Fallen well behind? Your gloves grow until you have caught up a bit.',
   'The last flower party counts **double**. Most points wins.']),
 'squid-dive': ('Trench race', [
   'Everyone dives the same trench at once, with the net behind you. No pearls: it is a pure race.',
   'First into the grotto scores **3**, second **2**, third **1**. After the first squid gets there, the others have 15 seconds.',
   'An urchin sting or the net only sends you back to a stop ahead of the net, so you lose time, not the race.',
   'Three trenches. Most points wins.']),
 'pothole-party': ('Biggest eater', [
   'Three places, **45 seconds** each. Everyone eats for themselves; swallowed things are replaced from above.',
   'Bigger things score more. A pothole can **swallow a smaller rival**: that scores 6 plus 4 for each size of the one it ate, and the rival comes back one size smaller.',
   'Potholes don\'t join up in versus. The road roller comes by here too.',
   'Most points after three places wins.']),
 'leaf-leapers': ('Stalk race', [
   'Everyone climbs the same beanstalk at once. First on the cloud scores **3**, second **2**, third **1**; the others then have 10 seconds.',
   'Land on a rival\'s head to fly up and push them down.',
   'A fall only costs time: a dandelion brings you back lower down the screen.',
   'Three stalks, and the last one counts **double**. Most points wins.']),
 'lawn-loop': ('Turf battle', [
   'Everyone starts with a small lawn of their own in a corner. **90 seconds**; the scores show how much of the garden each player has mown.',
   'A loop round a rival\'s lawn takes it over.',
   'Drive over a rival\'s **open track** to cut them off: they lose the track and are out for a moment. Moles cut tracks too.',
   'The biggest lawn at the end wins.']),
 'jelly-jumble': ('Jelly rush', [
   'One bowl for everybody, a random shape, and **90 seconds** on the clock.',
   'A pop scores for whoever dropped the jelly that made it. Chains and jellies dropped right on their twin score more, as in co-op.',
   'Everyone\'s pops fill the same rainbow tube, and **jelly fever** doubles the points for everyone.',
   'If the bowl spills, the top layer is gone. It costs nobody a life.',
   'Fallen well behind? You get kinder jellies and more stars.',
   'The last **15 seconds** count double. Most points wins.']),
 'lantern-bay': ('Big catch', [
   'Three trips, and everyone fishes for themselves. There is no task: every coin counts.',
   'Everyone has **3 hearts of their own** on the way down. Each one you still have at the bottom pays 3 coins. A bump costs a heart, but the trip goes on.',
   'A big fish is **shared** by everyone who held on to it.',
   'Your catch pays you when it flies out of the water. The second payment goes to **whoever catches it in their basket**, so rivals can snap it up.',
   'You still pick a prize between trips, and it helps only you. Most coins after three trips wins.']),
 'bubble-patrol': ('Clean-up contest', [
   'Everyone washes the same garden for **2 minutes**. Whoever washes the **last bit of mud** off a critter gets the points.',
   'Piglets, hogs, ducklings and frogs score 1, a mole 2, and a hippo or a part of the giant 5.',
   'Everyone picks cards here too, and nobody loses a life when the flowers are flat.',
   'Fallen well behind? The ring for your big bubble burst fills about twice as fast.',
   'The last **25 seconds** count double. Most points wins.']),
 'sundown-slide': ('Race to bed', [
   'A race over **four islands** to the last nest. There is no night to worry about.',
   'First to each nest scores **40**, then 25, 15 and 10. The last nest counts **double**.',
   'A somersault scores 1, and so do every 8 coins.',
   'Everyone fills a **rainbow of their own**. Clouds, balloons and rings help to fill it.',
   'Whoever is behind gets a push from the wind, or a ride on the bird to the very front. Most points wins.']),
 'iron-yard': ('Tank duel', [
   'No enemy squads: it is you against each other, in a random yard. Each player starts in a corner.',
   'Every hit on a rival scores **1**. You always come back after being hit, with 2 seconds of safety.',
   'Two minutes on the clock (top right). Most hits at the bell wins; **10 hits** ends it early.']),
 'four-walls': ('Last wall standing', [
   'Two players face each other on the left and right walls. With three or four, P1 guards the bottom wall, P2 the top, P3 the left and P4 the right. Unguarded walls are solid.',
   'Each wall has **5 shields** (7 on Story and Easy). A ball that gets past your paddle breaks one, whoever hit it last.',
   'At zero shields you are out, and your wall turns solid. An extra ball joins about every 20 seconds.',
   'The last player with shields wins. Bricks and the gem still score points, but they don\'t decide the winner.',
   'Crystals, multi-ball bricks and power-ups work in versus too (no extra lives). A power-up falls toward whoever broke its brick.']),
 'maze-dash': ('Maze race', [
   'A friendly race: **no hunters**. Everyone starts on the same square, the one furthest from the exit, and races for it. There are no gems in a race.',
   'Each race has **60 seconds** on the clock (top right). First out scores **3**, second **2**, third **1**. The race ends when only one player is still in the maze, or when time runs out.',
   'Every race is a new maze. Nobody loses lives: the race is only about who gets out first.',
   'Five races; most points wins.']),
 'rink-rally': ('Left against right', [
   '**P1 and P3 play on the left**, attacking the right goal. **P2 and P4 play on the right**, attacking the left goal.',
   'With three players the machine joins P2 on the right, so it is two against two.',
   'Everyone can use the power shot (A next to the puck). First team to **7 goals** wins.']),
 'descent-wave': ('Score battle', [
   'Everyone shoots at the same formation. Each drone counts for the player who hit it.',
   'Each player has **their own lives** (the ♥ number next to your score). Run out and you are out.',
   'Highest score wins. The game ends when the drones land, or when only one player is left and is ahead. A last survivor who is behind keeps playing until they take the lead or lose their last life.']),
 'brick-rain': ('A well each, side by side', [
   'The screen splits into **a well for each player**, side by side. Everybody gets the same kind of start and plays at the same time.',
   'Each well has its own level: clear 10 rows and your bricks fall faster.',
   '**Send junk rows.** Clear 2, 3 or 4 rows at once to send 1, 2 or 4 grey junk rows to the opponent in the lead. Junk rises from the bottom of their well with one gap per row (the meter left of each well shows what is coming). Clearing rows first cancels junk on its way to you.',
   'When your bricks reach the top you are **out** and your well greys over.',
   'Highest score wins. A last player who is behind keeps playing until they take the lead or top out.']),
 'drift-field': ('Score battle with friendly fire', [
   'Everyone shoots the same rocks. Each rock counts for the player who broke it.',
   'Your shots also hit rival ships: hitting a rival scores **300** and costs them a life.',
   'Each player has **their own lives**. Highest score wins, with the same last-survivor rule as Descent Wave.']),
}
# Extra versus rule sets a game offers (shown as separate choices: "Versus: <name>"); keep in step with def.variants.
VARIANTS = {
 'maze-dash': [
  ('hunters', 'Hunters', [
    'The same five-maze race, with **hunters** walking fixed rounds: some always take the right-hand turn, the others the left-hand turn.',
    'A hunter that touches you **stuns** you where you stand: you stand still for a moment, then start slowly and are back to full speed after 5 seconds. The hunter carries on its round.',
    'Hunters never come into the left-hand edge of the maze where you start. This is the only race with hunters.',
    'Scoring is the same as the Maze race: 60 seconds a race, 3, 2 and 1 points for the first three out, five races, most points wins.']),
  ('dark', 'Lights out', [
    'The same five-maze race, but **in the dark from the first maze**: you only see the area around each player.',
    'Every 5 seconds the whole maze **flashes into view** for a moment. Use it to plan your route.',
    'No hunters: just you, your rivals, the dark and its own creepy tune. The exit stays marked.',
    'Scoring is the same as the Maze race: 60 seconds a race, 3, 2 and 1 points for the first three out, five races, most points wins.']),
  ('blockers', 'Blockers', [
    'The race, with one more button: **A drops a wall on the square behind you**, to cut off whoever is following.',
    'Each player has **3 walls per maze** (the ■ marks next to your points). A wall stands for **8 seconds**, then disappears. It looks exactly like the maze\'s own walls, so nobody can tell a dropped wall from a real one until it blinks just before it goes.',
    'No hunters. You can\'t drop a wall on top of another player, so drop it once you have a little lead.',
    'Scoring is the same as the Maze race: 60 seconds a race, 3, 2 and 1 points for the first three out, five races, most points wins.']),
  ('catch', 'Catch', [
    'No hunters. Instead, **runaway sparks** flee from whoever is closest. There is one more spark than there are players. Each spark you catch scores **1**.',
    'Each maze has **80 seconds** on the clock (top right), which also counts the sparks still loose.',
    'The exit is **locked** until every spark has been caught. Then the race is on: first out scores 3, second 2, third 1.',
    'Sparks are slower than you, but they head for the far corners: corner them in dead ends. Five mazes; most points wins.']),
 ],
}
# Split screen (mode 'versus:split', a view per player); keep in step with the games' variants.
SPLIT = {
 'apex-gp': [
   'The screen splits into **one view per player**: two players one above the other, three or four in four corners. Each view follows its own car.',
   'One long race. Everyone starts on the line with **their own clock**; each checkpoint you pass adds time to yours.',
   'If your clock runs out, you are out of the race. Cars don\'t bump each other: rivals show as see-through cars.',
   '**First to the flag wins**; the others are placed in the order they finish. Anyone who ran out of time is ranked by how far they got.'],
 'night-drive': [
   'The screen splits into **one view per player**: two players one above the other, three or four in four corners. It is **one race on one road**: each view is the race seen from that player\'s car, with the same traffic and the same bends.',
   'There is no convoy: your gas and brake are your own. Rivals show up as cars in their own colour; at night, like every car, they show only tail lights and a number plate in their colour. Run into the back of a rival and you slow down.',
   'The race lasts **three days**. At the end of each day, anyone who passed fewer cars than the quota is out.',
   '**Highest score wins** (20 points a car, times the day, plus 1000 times the day for each quota met).'],
}
# How each game's computer players play (games missing here have none). Keep in step with each game's bot().
BOTS = {
 'firefly-hedge': 'It flies to the nearest dew it can reach safely, keeps clear of hunting spiders, heads for a moonflower when a spider gets close, and chases scared spiders while the moonlight lasts.',
 'brick-rain': 'It tries every way to turn and place its brick and picks the one that leaves the stack lowest and flattest with the fewest covered gaps. In co-op it works its own part of the well and leaves room for where team-mates\' bricks are headed.',
 'fuel-river': 'It keeps to the middle of the channel, picks a side round islands, shoots ships and helicopters lined up ahead, and flies over fuel depots when the tank runs low (it never shoots them).',
 'descent-wave': 'It dodges falling bombs, leads its shots at the lowest invaders and the saucer, and keeps some room from its team-mates.',
 'skyguard': 'It picks the missile closest to the ground and puts the crosshair where its shot will meet it, skipping missiles a blast already covers.',
 'drift-field': 'It turns away from rocks on a collision course, brakes before it gets too fast, and shoots the nearest rock or saucer (in versus, rivals too).',
 'iron-yard': 'It finds its way round walls to the nearest enemy, turns and fires once it has a clear line, drives out of the way of incoming shells, and backs out when it gets stuck.',
 'fuse-catch': 'It catches the lowest bomb it can reach in time, and otherwise shadows the bomber. Bombs falling near a person are left to them: it steps out from under them and lets you make the catch.',
 'four-walls': 'It works out where the next ball will cross its wall, bounces off the side walls included, meets it with the part of the paddle that sends it at the nearest brick (or the gem once it glows), and lets a ball go only when it can\'t reach it in time. When no ball needs it, it fetches falling power-ups.',
 'maze-dash': 'It takes the shortest way to the exit (a gem nearby in co-op, the nearest spark in Catch), keeps its distance from hunters in the Hunters race, and in Blockers drops a wall on a rival right behind it.',
 'floe-builder': 'It hops to the nearest row of white floes, waits on the shore for a floe to come, keeps clear of the bear and the crabs, and walks into the igloo once it is built.',
 'jungle-strike': 'It grabs power-ups near it, shoots the nearest soldier, cage, supply cache or bunker, throws grenades at bunkers, rocks and the fort, and otherwise holds its own lane low on the screen. Before every move it checks the bullets and soldiers around it and steps to the safest spot if it would be hit.',
 'apex-gp': 'It keeps the gas down and picks the line through the next stretch with the fewest cars and oil slicks, inside the bridge rails.',
 'night-drive': 'It moves to the clearest part of the road ahead, steers against the bends, and lifts off the gas only when a car ahead can\'t be dodged.',
 'crossing-rush': 'It hops forward when the square ahead stays safe for a moment, slides toward an empty dock, and steps aside or back when its square is about to be hit.',
 'volt-maze': 'It sidesteps robot shots, fires at robots lined up with it, picks up the power cell, stuns the grinner when it comes close, and leaves by the safest door when the room is clear or time is short.',
 'rink-rally': 'The team-mate nearest the puck gets behind it, lined up with the goal, and shoots; the other guards the goal.',
 'squid-dive': 'It works out the fewest jets to the grotto, waits at a stop until the urchins on its way have their spines in (unless the net is close), and in co-op swims to a team-mate\'s bubble first.',
 'pothole-party': 'It heads for the best mouthful nearby that no team-mate is closer to, steers clear of the roller, and joins the others at a big thing when nothing is small enough. In versus it chases smaller rivals and keeps away from bigger ones.',
 'leaf-leapers': 'It works out which leaves it can still reach on the way down, picks the highest sound one with no wasp in the way and nobody else on it, and steers to where that leaf will be.',
 'lawn-loop': 'It weighs a few dozen loops by how much grass they close in, how long they take and how near the moles are, drives the best one, and heads straight home when a mole gets close to its track.',
 'jelly-jumble': 'It weighs up a few dozen places for its jelly and the next one, likes to drop on a twin or beside a jelly one size bigger, swaps when the next one fits better, and keeps mostly to its own part of the bowl.',
 'lantern-bay': 'On the way down it looks for the clearest path between the fish and picks up pearls. On the way up it goes for the best fish nearby that nobody else is after, helps with a big one, and swings the net when two or more are close. In the air it stands under the next catch that no one is nearer to.',
 'bubble-patrol': 'It runs to the side of the flower bed with the most mud, leaves room for team-mates, picks up stars on the way, slides through crowds and saves the big burst for when it is worth it.',
 'high-five-garden': 'Each glove picks the flower that is worth the most for the way it has to go, meets it where it will be, and leaves alone what somebody else is about to slap. On lower difficulties it minds one hand at a time.',
 'sundown-slide': 'It rolls heavy down every slope, dives when it would land on the next one, hops over rocks and puddles, and tries a somersault when there is time. On lower difficulties it often lets go too late.',
 'hive-breaker': 'It never touches the hive: it waits a little way off and shoots open the core\'s row, glides away from the mine and the swirl, and fires the cannon when the row lines up with where the core will be.',
}
# Extra detail for a game's co-op section (shown before its co-op tips).
COOP_DETAIL = {
 'maze-dash': [
  'Everyone starts on the left, each on their own row; the exit is a gap in the right-hand wall.',
  'The team shares **one score** and **one pool of lives**: the difficulty\'s lives plus one for each extra player.',
  'A maze is cleared when **every player** is out. Players who are out wait safely at the exit; the next maze starts when the last one gets there.',
  'Each maze has **60 seconds, plus 10 for each player**. When the time runs out, every player still inside loses a life and the clock gets 30 more seconds.',
  'Co-op is a friendly run: **no hunters and no darkness** in any maze. For those, pick the Versus races **Hunters** or **Lights out**.',
 ],
}
TURNS = {'high-five-garden', 'fuel-river', 'skyguard', 'fuse-catch', 'floe-builder', 'crossing-rush', 'volt-maze', 'hive-breaker', 'firefly-hedge', 'brick-rain', 'squid-dive', 'pothole-party', 'leaf-leapers', 'lawn-loop',
         'jelly-jumble', 'lantern-bay', 'bubble-patrol', 'sundown-slide'}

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
    if g['id'] in ARCHIVED:
        L.append(f"> **Archived game.** {g['title']} is an older game that is no longer updated. It is still there to play: "
                 "choose **ARCHIVE** at the top of the game list.\n")
        L.append(f"**{g['genre']}** · Archived · 1–4 players · " + " · ".join(modes_of(g)) + "\n")
    else:
        L.append(f"**{g['genre']}** · Game {n + 1} of {len(ACTIVE)} · 1–4 players · " + " · ".join(modes_of(g)) + "\n")
    L.append(f"> {g['tag']}\n")
    L.append("## The goal\n")
    L.append(g['goal'] + "\n")
    steps = STEPS.get(g['id'], [])
    if steps: L.append("## How to play, step by step\n")
    else: print(f"note: no steps for {g['id']} in tools/howto.json yet, run tools/howto.mjs {g['id']}, then this script again")
    for k, cap in enumerate(steps):
        L.append(f"**{k + 1}. {cap}**\n")
        L.append(f"<img src=\"../media/howto/{g['id']}-{k + 1}.gif\" alt=\"Step {k + 1}: {cap.split('.')[0]}\" width=\"400\">\n")
    L.append("## The rules in detail\n")
    L += [f"- {x}" for x in g['how']]
    L.append("")
    L.append("## Controls\n")
    L.append("| Action | Control |\n|---|---|")
    L += [f"| {a} | {c} |" for a, c in g['controls']]
    L.append("| Pause | Esc · Start / Select on a gamepad · top-right corner on touch |")
    L.append("| Main menu (touch) | Tap the arrow in the top-left corner, then tap it again (or choose *Main menu*) |")
    L.append("\nKeyboard players use their own zone (WASD, arrows, IJKL or numpad). See the [controls guide](../controls.md).\n")
    L.append("## Scoring\n")
    L.append("| What | Points |\n|---|---|")
    L += [f"| {a} | {c} |" for a, c in g['score']]
    L.append("")
    L.append("## Winning and losing\n")
    L.append(g['winlose'] + "\n")
    L.append("## Modes: co-op and competitive\n")
    if len(modes_of(g)) > 1:
        L.append("With two or more players, choosing this game asks **how you want to play**. The choice is remembered for next time. "
                 "See [Game modes](../guide.md#game-modes).\n")
    L.append("### Co-op (1–4 players)\n")
    L += media(f"coop/{g['id']}", f"{g['title']} in co-op")
    L.append("Everyone is on one team, with one score and one pool of lives.\n")
    L += [f"- {x}" for x in COOP_DETAIL.get(g['id'], [])]
    L += [f"- {x}" for x in g['coop']]
    L.append("")
    if g['id'] in VERSUS:
        name, rules = VERSUS[g['id']]
        if g['id'] in VARIANTS:
            L.append(f"There are {len(VARIANTS[g['id']]) + 1} kinds of versus game, each a separate choice when you pick the game: "
                     + ", ".join([f"**{name}**"] + [f"**{v[1]}**" for v in VARIANTS[g['id']]]) + ".\n")
            L.append(f"<img src=\"../media/modes-{g['id']}.png\" alt=\"Choosing a kind of versus game in {g['title']}\" width=\"480\">\n")
        L.append(f"### Versus (2–4 players): {name}\n")
        L += media(f"versus/{g['id']}", f"{g['title']} in versus mode")
        L += [f"- {x}" for x in rules]
        L.append("- The top bar shows how each player is doing, in their own colour. At the end you see who won and the full standings.")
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
        L.append("- The top bar shows how each player is doing, in their own colour. With three players the fourth corner shows the standings. At the end you see who won and the full standings.")
        L.append("")
    if g['id'] in TURNS:
        L.append("### Take turns (2–4 players)\n")
        L.append("For a contest the classic way: **each player plays a full one-player game, one after another**. "
                 "Between turns the screen shows whose turn is next and the scores so far: hand over the controls and press A. "
                 "When everyone has played, the highest score wins. Every turn is a normal one-player game with one-player lives, so it's fair, "
                 "and a good turn can set a new best score.\n")
    if g['id'] not in VERSUS and g['id'] not in SPLIT and g['id'] not in TURNS:
        L.append(f"{g['title']} is co-op only: there's no competitive mode.\n")
    L.append("### Computer players\n")
    if g['id'] in BOTS:
        L.append("Short of players? Add **computer players** when joining (press right) or with the **Computer** setting. "
                 + ("They play as team-mates in co-op and as rivals in " + ("versus" if g['id'] in VERSUS else "split screen" if g['id'] in SPLIT else "take turns") + ", " if g['id'] in VERSUS or g['id'] in TURNS or g['id'] in SPLIT else "They play as your team-mates, ")
                 + "and the difficulty sets how sharp they are. See [Computer players](../guide.md#computer-players).\n")
        L.append("- " + BOTS[g['id']] + "\n")
    else:
        L.append(f"{g['title']} has no computer players: it is for people only. Computer players you have added sit this game out. "
                 "See [Computer players](../guide.md#computer-players).\n")
    L.append("## Difficulty\n")
    L += [f"- {x}" for x in g['diff']]
    L.append("- " + g.get('more', "More players also means more enemies (about a third more per extra player) and one extra team life per player."))
    L.append("")
    L.append("## Tips\n")
    L += [f"- {x}" for x in g['tips']]
    L.append("")
    L.append("## FAQ\n")
    for q, a in g['faq']:
        L.append(f"**{q}**  \n{a}\n")
    L.append("**Where is my best score?**  \nOn the game's info panel in the game list, one for each difficulty.\n")
    nav = []
    if prev_: nav.append(f"← [{prev_['title']}]({prev_['id']}.md)")
    nav.append("[All games](README.md)")
    if next_: nav.append(f"[{next_['title']}]({next_['id']}.md) →")
    L.append("---\n\n" + " · ".join(nav) + "\n")
    open(os.path.join(OUT, g['id'] + '.md'), 'w').write("\n".join(L))

# Index page with a picture grid.
COMP = sum(1 for g in ACTIVE if modes_of(g)[1:])
I = ["# The games\n", f"{len(ACTIVE)} games for 1 to 4 people. Every game can be played together in **co-op**; {COMP} also have a "
     "**competitive** mode: **Versus** (everyone at once), **Take turns** (one full game each, best score wins) "
     "or **Split screen** (a view for each player, in the driving games). "
     "Click a game for its full guide, with a step-by-step *How to play*.\n",
     "| Mode | Games |\n|---|---|",
     f"| Co-op (1–4 players) | All {len(ACTIVE)} |",
     "| Versus (2–4 players, at the same time) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in ACTIVE if g['id'] in VERSUS) + " |",
     "| Take turns (2–4 players, one after another) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in ACTIVE if g['id'] in TURNS) + " |",
     "| Split screen (2–4 players, a view each) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in ACTIVE if g['id'] in SPLIT) + " |",
     "| With computer players (team-mates or rivals) | " + ", ".join(f"[{g['title']}]({g['id']}.md)" for g in ACTIVE if g['id'] in BOTS) + " |",
     ""]
rows = [ACTIVE[i:i + 2] for i in range(0, len(ACTIVE), 2)]
I.append("<table>")
for r in rows:
    I.append("<tr>")
    for g in r:
        n = order.index(g['id']) + 1
        I.append(f"<td width=\"50%\" valign=\"top\"><a href=\"{g['id']}.md\"><img src=\"../media/games/{g['id']}.png\" alt=\"{g['title']}\"></a><br><b>{n}. <a href=\"{g['id']}.md\">{g['title']}</a></b> · <i>{g['genre']}</i><br>{g['tag']}<br><sub>Modes: {' · '.join(modes_of(g))}{' · computer players' if g['id'] in BOTS else ''}</sub></td>")
    I.append("</tr>")
I.append("</table>\n")
ARCH = [g for g in G if g['id'] in ARCHIVED]
if ARCH:
    I.append("## Archived games\n")
    I.append("Older games that are no longer updated. They are still in the game: choose **ARCHIVE** at the top of the game list.\n")
    I.append("<table>")
    for r in [ARCH[i:i + 2] for i in range(0, len(ARCH), 2)]:
        I.append("<tr>")
        for g in r:
            I.append(f"<td width=\"50%\" valign=\"top\"><a href=\"{g['id']}.md\"><img src=\"../media/games/{g['id']}.png\" alt=\"{g['title']}\"></a><br><b><a href=\"{g['id']}.md\">{g['title']}</a></b> · <i>{g['genre']}</i> · archived<br>{g['tag']}<br><sub>Modes: {' · '.join(modes_of(g))}{' · computer players' if g['id'] in BOTS else ''}</sub></td>")
        I.append("</tr>")
    I.append("</table>\n")
I.append("Back to the [main page](../../README.md) · [How to play](../guide.md) · [Controls](../controls.md) · [FAQ](../faq.md)\n")
open(os.path.join(OUT, 'README.md'), 'w').write("\n".join(I))

# Machine-readable list for the main README.
import json
json.dump([{**{k: g[k] for k in ('id', 'title', 'genre', 'tag')}, 'modes': modes_of(g), **({'archived': True} if g['id'] in ARCHIVED else {})} for g in G], open(os.path.join(OUT, '..', '.games.json'), 'w'))
print('wrote', len(G), 'game pages')
