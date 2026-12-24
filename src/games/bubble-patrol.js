// Bubble Patrol — bath time in the garden: muddy critters waddle in to stomp on the flower bed, and the
// patrol's blasters wash them clean by themselves. Collect soap stars, pick bath toys, wash the giants.
// GPL-3.0-or-later.
import { Game } from '../game.js';
import { mix, shade, foe, playerGap, FOE_GAP } from '../gfx.js';
import { clamp } from '../util.js';

// ================================ the pictures ================================
// Colours: C = colours(P, stage), kept until the theme or garden changes. x, y of anything that stands is its FEET.
//
//  function                                      size (px)      timing / notes
//  drawGarden(g, C, t), GARDENS                  whole field    ground, never moves; GARDENS[s].boxes [x,y,w,h] and .round [x,y,r] are solid
//  drawBed(g, C), drawFlower(g, C, k, {..})      152 x 88       FLOWER_SPOTS[k] = foot of flower k (18 x 20). up:false = trampled; grow 0..1: sprout, bud, bloom
//  drawHero(g, C, {..})                          24 x 22        walk = seconds walked (8 steps/s); dash slide 0.25 s; dizzy 0.6 s; the foot ring is the soap gauge
//  drawFinder(g, C, x, y, color, t)              16 x 12        bouncing arrow over a player, first 2 s of a wave
//  drawCritter(g, C, {..}), CRITTER_R            22-26, hippo 48 x 32, duckling 20   wash 0 muddy, 1 half (hits > 50%), 2 clean; hit = seconds since a bubble hit
//                                                               mole: up 0 = shaking mound (0.6 s warning), 0..1 rising (0.25 s), 1 out; frog: air = height, about 14 px over 0.4 s
//  drawHappy(g, C, kind, x, y, t)                28 x 28, hippo 42   0.8 s of waving, then move it off the nearest side at about 140 px/s, hopping
//  drawBoss(g, C, kind, x, y, {..}), BOSS_PARTS  105 x 84       kind 'elephant' | 'pig'; parts = 5 values 0..1; hit = part to flash; happy at the end for 2 s
//  drawBossGauge(g, C, x, y, parts)              78 x 14
//  drawBubble(g, C, x, y, size, {..}), BUBBLE_R  r 4.5, 7, 10.5   3 calls each; color = rim (versus)
//  drawStar, drawDuckling, drawPuddle, drawGust, drawCan, drawDashWave, drawSplat, drawBlob
//                                                               gust life 0..1 over 0.4 s; can 0.8 s; dash wave k 0..1 over 0.3 s; splat fades over 4 s
//  drawPop(g, C, x, y, k)                        r 20           k 0..1 over 0.35 s, when a critter comes clean
//  drawSuper(g, C, x, y, k, R, color)            r R            k 0..1 over 0.6 s
//  drawChest(g, C, x, y, t, {open, prizes})      40 x 25        shakes 1 s, then open = seconds since; rays r 40 / 56 / 74 for 1 / 3 / 5 prizes
//  drawRescue(g, C, x, y, state, t, a, reach)    20 x 18        RESCUE_SPOTS = [x, y, direction] left, right, top, bottom; 'on' for 1.2 s, t = seconds since it went off
//  drawLevelBar(g, C, fill, level, t, pulse)     320 x 22 at the top (y 24-38)
//  drawCards(g, C, ids, x, y, {..})              168 x 78, centred on x, y; drawCard 50 x 60, drawIcon 40 x 40, ids in UPGRADES
//
// Draw order: garden, puddles and splats, bed, then flowers, critters and sprinklers by foot y, happy ones, stars,
// bubbles, PLAYERS (always last, with their white rim), super ring, gauges, cards.

const S = {
  HERO_Da: ['...cccccc.o.', '..chhcwccco.', '.chccccccwo.', '.wwwwwwwwwo.', '.sddssdds.o.', '.sddssdds.o.', '.kssssssksoo', '..cccccccc..', '.scchhccccs.', '...ll..cc...', '...ll.......'],
  HERO_Db: ['...cccccc.o.', '..chhcwccco.', '.chccccccwo.', '.wwwwwwwwwo.', '.sddssdds.o.', '.sddssdds.o.', '.kssssssksoo', '..cccccccc..', '.scchhccccs.', '...cc..ll...', '.......ll...'],
  HERO_Ds: ['...cccccc.o.', '..chhcwccco.', '.chccccccwo.', '.wwwwwwwwwo.', '.sddssdds.o.', '.sddssdds.o.', '.kssssssksoo', '..cccccccc..', '.scchhccccs.', '...ll..ll...', '...ll..ll...'],
  HERO_Ua: ['.o.cccccc...', '.occwcchhc..', '.occcccccwc.', '.owwwwwwwww.', '.occcccccc..', '..cwcccccc..', '..ccccccwc..', '..cccccccc..', '.scclllccs..', '...ll..cc...', '...ll.......'],
  HERO_Ub: ['.o.cccccc...', '.occwcchhc..', '.occcccccwc.', '.owwwwwwwww.', '.occcccccc..', '..cwcccccc..', '..ccccccwc..', '..cccccccc..', '.scclllccs..', '...cc..ll...', '.......ll...'],
  HERO_Us: ['.o.cccccc...', '.occwcchhc..', '.occcccccwc.', '.owwwwwwwww.', '.occcccccc..', '..cwcccccc..', '..ccccccwc..', '..cccccccc..', '.scclllccs..', '...ll..ll...', '...ll..ll...'],
  HERO_Ra: ['..cccccc.o..', '.chhcwccco..', '.ccccccwco..', '.wwwwwwwwwo.', '.ssssddsddo.', '.ssssddsddo.', '..sskssssoo.', '..cccccccc..', '..cchhcccs..', '...ll..cc...', '...ll.......'],
  HERO_Rb: ['..cccccc.o..', '.chhcwccco..', '.ccccccwco..', '.wwwwwwwwwo.', '.ssssddsddo.', '.ssssddsddo.', '..sskssssoo.', '..cccccccc..', '..cchhcccs..', '...cc..ll...', '.......ll...'],
  HERO_Rs: ['..cccccc.o..', '.chhcwccco..', '.ccccccwco..', '.wwwwwwwwwo.', '.ssssddsddo.', '.ssssddsddo.', '..sskssssoo.', '..cccccccc..', '..cchhcccs..', '...ll..ll...', '...ll..ll...'],
  HERO_X: ['...cccccc.o.', '..chhcwccco.', '.chccccccwo.', '.wwwwwwwwwo.', '.dsdssdsdso.', '.sdsssssdso.', '.dsdssdsdsoo', '..ccsddscc..', 'ss.cchhcc.ss', '...ll..ll...'],
  HERO_SLIDE: ['.........cccc...', '.......wcchhcc..', 'l...ccwccccwcc..', 'llccccwcccccccs.', '.lcccswsddsddsss', 'll.ccswsddsdds..', '....s..sssssk...'],
  PIGLET_a: ['...........A..', '.......A..AA..', '..AAAAAAAAAAA.', 'A.AAAAAeeAeeA.', '.AAAAAAedAedA.', '.AAAAAAApppppA', '.BAAAAAApdpdp.', '.BBBBBBBpppppB', '..BBBBBBBBBB..', '..BB..BB.B....', '..BB..........'],
  PIGLET_b: ['...........A..', '.......A..AA..', '..AAAAAAAAAAA.', 'A.AAAAAeeAeeA.', '.AAAAAAedAedA.', '.AAAAAAApppppA', '.BAAAAAApdpdp.', '.BBBBBBBpppppB', '..BBBBBBBBBB..', '...B..BB.BB...', '.........BB...'],
  HOG_a: ['...p.p.p...', '.p.ApApA.p.', '..AAAAAAA..', 'p.AABBBAA.p', '.AABAAABAA.', 'pAABAedBAAp', '.AABApdBAA.', 'p.AABBBAA.p', '..AAAAAAA..', '.p.ApApA.p.', '...p.p.p...'],
  HOG_b: ['..p..p..p..', '...AAAAA...', 'p.ApAAApA.p', '..AABBAAA..', '.AABAABAAA.', 'pAABdeABAAp', '.AABdpABAA.', '..AABBBAA..', 'p.ApAAApA.p', '...AAAAA...', '..p..p..p..'],
  HIPPO_a: ['.............AA....AA...', '......AAAAAA.Ap....Ap...', '....AAAAAAAAAAAAAAAAAA..', '..AAAAAAAAAAAAAAAAAAAAA.', 'A.AAAAAAAAAAAAeeAAAeeAA.', 'AAAAAAAAAAAAAAedAAAedAA.', '.AAAAAAAAAAAAAedAAAedAA.', '.AAAAAAAAAAAAAAAAAAAAAAA', '.AABBBBBBBBBAAAAdAAAAdAA', '.BBBBBBBBBBBAAAAAAAAAAAA', '..BBBBBBBBBBBBBBBBBBBBBB', '..BBBBBBBBBBBBBeBBBBBeBB', '...BBBBBBBBBBBBBBBBBBBB.', '...BBBBBBBBBBB..........', '...BBBB...BBBB..........', '..........BBBB..........'],
  HIPPO_b: ['.............AA....AA...', '......AAAAAA.Ap....Ap...', '....AAAAAAAAAAAAAAAAAA..', '..AAAAAAAAAAAAAAAAAAAAA.', 'A.AAAAAAAAAAAAeeAAAeeAA.', 'AAAAAAAAAAAAAAedAAAedAA.', '.AAAAAAAAAAAAAedAAAedAA.', '.AAAAAAAAAAAAAAAAAAAAAAA', '.AABBBBBBBBBAAAAdAAAAdAA', '.BBBBBBBBBBBAAAAAAAAAAAA', '..BBBBBBBBBBBBBBBBBBBBBB', '..BBBBBBBBBBBBBeBBBBBeBB', '...BBBBBBBBBBBBBBBBBBBB.', '...BBBBBBBBBBB..........', '...BBBB...BBBB..........', '...BBBB.................'],
  MOUND: ['....BBBB.....', '..BBAABBBB...', '.BAABBBBBAB..', 'BBBBBBABBBBB.', 'BBABBBBBBBBBB'],
  MOLE_a: ['....AAAAA....', '...AAAAAAA...', '..AAedAedAA..', '..AAeeAeeAA..', '..AAAppAAAA..', 'p.AAAppAAAA.p', 'pp.AeeAAAA.pp', 'pABBBBBBBBBAp', '.BBBAABBBBBB.', 'BBABBBBBABBBB'],
  MOLE_b: ['....AAAAA....', '...AAAAAAA...', 'p.AAedAedAA.p', 'ppAAeeAeeAApp', 'pAAAAppAAAAAp', '..AAAppAAAA..', '..AAeeAAAAA..', '..BBBBBBBBB..', '.BBBAABBBBBB.', 'BBABBBBBABBBB'],
  DUCK_a: ['.......AAAA..', '......AAAAAA.', '......AAeeAA.', 'A.....AAedApp', 'AA..AAAAAAppp', 'AAAAAAAAAAA..', '.AABBBAAAAA..', '.BBBBBBBBBB..', '..BBBBBBBB...', '....p..pp....', '...pp........'],
  DUCK_b: ['.......AAAA..', '......AAAAAA.', '......AAeeAA.', 'A.....AAedApp', 'AA..AAAAAAppp', 'AAAAAAAAAAA..', '.AABBBAAAAA..', '.BBBBBBBBBB..', '..BBBBBBBB...', '...pp...p....', '........pp...'],
  FROG_a: ['......AAA.AAA.', '......eee.eee.', '.....Aeed.eedA', '...AAAAAAAAAAA', '..AAAAAAAAAAAA', '.AAAAAAdddddAA', 'BAABAAAAAAAAA.', 'BBAABBBBBBBB..', '.BBBpp.BB.Bpp.'],
  FROG_b: ['........AAA.AAA', '........eee.eee', '.......AeedAeed', '.....AAAAAAAAAA', '....AAAAAAAAAAA', '...AAAAAAdddddA', '..AAAAAABBBBBB.', '.AABBBBB...BB..', 'AAA........BBpp', 'AA.............', '.BBB...........', '..pp...........'],
  HAPPY_piglet: ['..AA.....AA...', '..AAA...AAA...', '....AAAAAA....', '...AAAAAAAA...', '..AAdAAAAdAA..', '..AdAdAAdAdA..', '..AAAppppAAA..', '..kAApdpdAAkA.', '...AAAddAAA.A.', '....AAAAAA.A..', '...AAABBAAA...', '..AAABBBBAA...', '....ABBBBA....', '....AABBAA....'],
  HAPPY_hog: ['...p.p.pp.p...', '.p.pppppppp.p.', '..pppppppppp..', '.ppppAAAApppp.', '..pAdAAAAdAp..', '..AdAdAAdAdA..', '..AAAAddAAAA..', '..kAAdrrdAAkA.', '...AAAAAAAA.A.', '....AAAAAA.A..', '...AAABBAAA...', '..AAABBBBAA...', '....ABBBBA....', '....AABBAA....'],
  HAPPY_hippo: ['..AA.....AA...', '..Ap.....pA...', '....AAAAAA....', '...AAAAAAAA...', '..AAdAAAAdAA..', '..AdAdAAdAdA..', '..AAAAAAAAAA..', '..kAAAAAAAAkA.', '...AddddddA.A.', '....errrre.A..', '...AAABBAAA...', '..AAABBBBAA...', '....ABBBBA....', '....AABBAA....'],
  HAPPY_mole: ['....AAAAAA....', '...AAAAAAAA...', '..AAdAAAAdAA..', '..AdAdAAdAdA..', '..AAAAppAAAA..', '..kAAdppdAAkA.', '...AAAeeAAA.A.', '....AAAAAA.A..', '...AAABBAAA...', '..AAABBBBAA...', '....ABBBBA....', '....AABBAA....'],
  HAPPY_duck: ['......A.A.....', '......AA......', '....AAAAAA....', '...AAAAAAAA...', '..AAdAAAAdAA..', '..AdAdAAdAdA..', '..AAAppppAAA..', '..kAppppppAkA.', '...AAprrpAA.A.', '....AAAAAA.A..', '...AAABBAAA...', '..AAABBBBAA...', '....ABBBBA....', '....AABBAA....'],
  HAPPY_frog: ['..ee......ee..', '..ed......de..', '..AAAAAAAAAA..', '...AAAAAAAA...', '..AAdAAAAdAA..', '..AdAdAAdAdA..', '..AAAAAAAAAA..', '..kdrrrrrrdkA.', '...AddddddA.A.', '....AAAAAA.A..', '...AAABBAAA...', '..AAABBBBAA...', '....ABBBBA....', '....AABBAA....'],
  ELEPHANT_a: ['...................................', '...................................', '...................................', '....................444444.........', '..........222.3333334444444........', '......2222222333333334444444.......', '.....222222233333333334444444......', '....22b22222333cccc3334444444......', '...2bbbbb22233cccccc3344445555.....', '..2bbbbbbb2333cccccc33344455555....', '.222bbbbb22333cccccc33344455555....', '.22222b2222333cccccc33344455555....', '.2222222222333cccccc33344445555....', '2222b222222233cccccc33444445eee....', '222bbb22222233cccccc33444445555....', '222bbb222222333cccc33344ww45555....', 'b22bbb222222233333333444wwwweee555.', '..22b2222222b233333344444wwww55555.', '...22222bbbbbbbbb222.......5555555.', '...1222bbbbbbbbbbb2aaa.....5eee555.', '...11222bbbbbbbbb21aaa.....5555555.', '...111222222b222211aaa......55555..', '...111111a222111111aaa.............', '...111111aaaa111111aaa.............', '...111111aaaa111111aaa.............', '...111111aaaa111111aaa.............', '...wwawawaaaa111111aaa.............', '........aaaaawwawaw................'],
  ELEPHANT_b: ['...................................', '...................................', '...................................', '....................444444.........', '..........222.3333334444444........', '......2222222333333334444444.......', '.....222222233333333334444444......', '....22b22222333cccc3334444444......', '...2bbbbb22233cccccc3344445555.....', '..2bbbbbbb2333cccccc33344455555....', '.222bbbbb22333cccccc33344455555....', '.22222b2222333cccccc33344455555....', '.2222222222333cccccc33344445555....', '2222b222222233cccccc33444445eee....', '222bbb22222233cccccc33444445555....', '222bbb222222333cccc33344ww45555....', 'b22bbb222222233333333444wwwweee555.', '..22b2222222b233333344444wwww55555.', '...22222bbbbbbbbb222.......5555555.', '...1222bbbbbbbbbbb2aaa.....5eee555.', '...11222bbbbbbbbb21aaa.....5555555.', '...111222222b222211aaa......55555..', '...111111a222111111aaa.............', '...111111aaaa111111aaa.............', '...111111aaaa111111aaa.............', '...111111aaaa111111aaa.............', '...111111aaaawwawawaaa.............', '...wwawaw........aaaaa.............'],
  BIGPIG_a: ['...................................', '.............................444...', '............222444...........4f4...', '........22222b24f44.........4444...', '......2222bbbbb44f442444444.4444...', '.....22222bbbbbb44f444444444444....', '....222222222b22244444444444444....', '.2222bbb22222222244444444444444....', '2222bbbbb2222222244444444444444....', '2.2bbbbbbb2222224444444444444444...', '2222bbbbb22222224444444444444444...', '.2222bbb222222224444444555555555...', '..2222222222222244444455555555555..', '..222222222222224444455dd5555dd555.', '..222222222222224444455dd5555dd555.', '..22222222223332444f455dd5555dd555.', '..222223333333333ffff5555555555555.', '...22333333333333fffff5555eee5555..', '...233333333333333ffff455eeeee55...', '....3333ccc33333333f444444444......', '....133ccccc33333333344444411......', '....1133ccc3333333333aa111111......', '....111133333333333aaaa111111......', '....111111aa333...aaaaa111111......', '....111111aaaa....aaaaa111111......', '....ddddddaaaa....aaaaa111111......', '.........aaaaa.........dddddd......'],
  BIGPIG_b: ['...................................', '.............................444...', '............222444...........4f4...', '........22222b24f44.........4444...', '......2222bbbbb44f442444444.4444...', '.....22222bbbbbb44f444444444444....', '....222222222b22244444444444444....', '.2222bbb22222222244444444444444....', '2222bbbbb2222222244444444444444....', '2.2bbbbbbb2222224444444444444444...', '2222bbbbb22222224444444444444444...', '.2222bbb222222224444444555555555...', '..2222222222222244444455555555555..', '..222222222222224444455dd5555dd555.', '..222222222222224444455dd5555dd555.', '..22222222223332444f455dd5555dd555.', '..222223333333333ffff5555555555555.', '...22333333333333fffff5555eee5555..', '...233333333333333ffff455eeeee55...', '....3333ccc33333333f444444444......', '....133ccccc33333333344444411......', '....1133ccc3333333333aa111111......', '....111133333333333aaaa111111......', '....111111aa333...aaaaa111111......', '....111111aaaa....aaaaa111111......', '....111111aaaa....aaaaadddddd......', '....dddddd........aaaaa............'],
  FLOWER_0: ['..pp.pp..', '.pppppp..', 'ppppyyppp', '.pppyyppp', '..ppppppp', '.pp.pp...', '....g....', '.gg.g.gg.', '..ggggg..', '....g....'],
  FLOWER_1: ['pp.pp.pp.', 'pppppppp.', 'pphhhhpp.', 'pphhhhpp.', '.pppppp..', '..pppp...', '...gg....', 'gg.gg.gg.', '.gggggg..', '...gg....'],
  FLOWER_2: ['...ppp...', '.pp.p.pp.', '.pppypp..', '..pyyyp..', '.pppyppp.', '.pp.p.pp.', '...ppp...', '.g..g..g.', '.ggggggg.', '....g....'],
  FLAT: ['..........p.', '.pp...gg.pp.', 'ppygggnnggp.', '.p..gg..gg..'],
  SPROUT: ['.g...g.', 'ggg.ggg', '.ggggg.', '...g...', '...g...'],
  BUD: ['...p...', '..ppp..', '..ppp..', '.ggpgg.', '...g...', 'gg.g.gg', '.ggggg.', '...g...'],
  STAR: ['....w....', '....w....', '...www...', 'wwwwcwwww', '.wwcccww.', '..wwcww..', '..wwwww..', '.www.www.', '.w.....w.'],
  RDUCK: ['...ccc..', '..ccccc.', '..ccdccp', 'c.cccc.p', 'cccccccc', 'chhhccc.', '.ccccc..'],
  CAN: ['.....gggg......', '....g....g.....', '....cccccc....g', 'g...cwcccc...gg', 'gg..cwcccccccg.', '.gg.cwccccccc..', '..ggcwcccc.....', '...gcccccc.....', '....llllll.....'],
  CHEST: ['..nnnnnnnnnnnn..', '.nhhnnnnnnnnnnn.', 'nnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'wwwwwwwccwwwwwww', 'nnnnnnwccwnnnnnn', 'nhnnnnnwwnnnnnnn', 'nhnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'llllllllllllllll'],
  CHEST_OPEN: ['..nnnnnnnnnnnn..', '.nhhnnnnnnnnnnn.', 'nnnnnnnnnnnnnnnn', 'wwwwwwwccwwwwwww', 'llllllllllllllll', 'llcwwllcwwlcwwll', 'lcwwwwcwwwwwwwcl', 'wwwwwwwccwwwwwww', 'nnnnnnwccwnnnnnn', 'nhnnnnnwwnnnnnnn', 'nhnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnn', 'llllllllllllllll'],
  SPRINK: ['.cccccc.', 'cwwccccc', 'cccccccc', '...ss...', '...ss...', '..ssss..', '.ssssss.'],
  PIN_a: ['...pp...', '...ppp..', 'ww.pp...', 'wwwyyppp', 'pppyywww', '...pp.ww', '..ppp...', '...pp...'],
  PIN_b: ['pp....ww', 'ppp..www', '.ppppww.', '..pyyw..', '..wyyp..', '.wwpppp.', 'www..ppp', 'ww....pp'],
  BOTTLE: ['..ww..', '...w..', '.cccc.', 'cwcccc', 'cwcccc', 'cwcccc', '.cccc.'],
  IC_more: ['....................', '....ccc.............', '..ccbbbcc...........', '..cwwbbbc...ccccc...', '.cbwbbbbbc.cbbbbbc..', '.cbbbbbbbccbwwbbbbc.', '.cbbbbbbbccbwbbbbbc.', '..cbbbbbc.cbbbbbbbc.', '..ccbbbcc.cbbbbbbbc.', '....ccc...cbbbbbbbc.', '.....cccc..cbbbbbc..', '....cbbbbc..ccccc...', '...cwwbbbbc.........', '..cbwbbbbbbc...oo...', '..cbbbbbbbbc...oo...', '..cbbbbbbbbc.oooooo.', '..cbbbbbbbbc.oooooo.', '...cbbbbbbc....oo...', '....cbbbbc.....oo...', '.....cccc...........'],
  IC_fast: ['...w...w...w........', '...ww..ww..ww.......', '....ww..ww..ww......', '.....ww..ww..ww.....', '....ww..ww..ww......', '...ww..ww..ww.......', '...w...w...w........', '...bbbb.............', '..bwbbbb............', '..bbbbbb...ccc..ccc.', 'oooooooooooccc.cwbcc', 'owwooooooooccc.cbbbc', 'oooooooooooccc.ccbcc', '.ooooooooo......ccc.', '.nnn.oo.............', '.nnn.......wcc......', '.nnn......cbbbc.cwcc', '.nnn......cbbbc.cbbc', '...........ccc..cbbc', '.................cc.'],
  IC_big: ['...........cc.......', '........cccbbccc....', '.......cbbbbbbbbc...', '......cbbbbbbbbbbc..', '.....cbbwwboobbbbbc.', '....ccbbwboooobbbbcc', '....cbbbboooooobbbbc', '....cbbboooooooobbbc', '....cbbbbbboobbbbbbc', '....cbbbbbboobbbbbbc', '....cbbbbbboobbbbbbc', '....ccbbbbboobbbbbcc', '.....cbbbbbbbbbbbbc.', '......cbbbbbbbbbbc..', '.......cbbbbbbbbc...', '.wccc...cccbbccc....', '.cbbc......cc.......', '.cbbc...............', '.cccc...............', '....................'],
  IC_bounce: ['....................', '............ccccc...', '...........ccbbbcc..', '..........cbbbbbbbc.', 'ww.......ccbwwbbbbcc', 'ww.......cbbwbbbbbbc', '.........cbbbbbbbbbc', '..ww.....cbbbbbbbbbc', '..ww...wwccbbbbbbbcc', '.......ww.cbbbbbbbc.', '...ww......ccbbbcc..', '...ww.ww....ccccc...', '......ww............', '.w..w..w............', '..w...w.............', '...www..............', '....................', 'oooooooooooooooooooo', 'nnnnnnnnnnnnnnnnnnnn', 'nnnnnnnnnnnnnnnnnnnn'],
  IC_duck: ['....................', '........yyyy........', '.......yyyyyy.......', '.......yyydyyoo.....', '.......yyyyyooo.....', '..y....yyyyyy.......', '..yy..yyyyyyyy......', '..yyyyyyyyyyyyy.....', '..yyhhhhhyyyyyy.....', '...yyhhhyyyyyywww...', '..wyyyyyyyyyyy..ww..', '.w..yyyyyyyyy....ww.', '.w................w.', '.w................ww', '.w............w...w.', '.ww...........www.w.', '..ww..........wwww..', '...www........www...', '......wwwwwwwww.....', '....................'],
  IC_sprink: ['....................', '....................', '...ccccc....ccccc...', '..cc...cc..cc...cc..', '.cc..bbbbccbbbb..cc.', '.c..bb..bbbb..bb..c.', '.c..b....bb....b..c.', '.c..b....bb....b..c.', '.c..b..oooooo..b..cc', '......oowooooo......', 'c...b...nnnn...b...c', '.........nn.........', '.........nn.........', '.........nn.........', '........nnnn........', '....cccccccccccc....', '.cccbbbbbbbbbbbbccc.', 'cccbbbbbbbbbbbbbbccc', '.cccbbbbbbbbbbbbccc.', '....cccccccccccc....'],
  IC_fan: ['....................', '.....kkk............', '.....kkkk........c..', '.....kkkk.........c.', '..ww..kk..w.......c.', '.wwwww..www..ccccc..', '.wwwwwooww..........', '....wwoowwwww.......', '...www..wwwww.......', '...w..kk..ww..cccccc', '.....kkkk...........', '.....kkkk...........', '......kkk...........', '......nn............', '......nn...cccccc...', '......nn.........c..', '......nn.........c..', '......nn........c...', '......nn............', '......nn............'],
  IC_magnet: ['....................', '.......oooooooo.....', '.....oooooooooooo...', '.....oooooooooooo...', '....oooooooooooooo..', '...oooooooooooooooo.', '...oooooo....oooooo.', '...ooooo......ooooo.', '...ooooo......ooooo.', '...oooo........oooo.', '...oooo........oooo.', '...oooo........oooo.', '...wwww........wwww.', '...wwww...w....wwww.', '...wwww..www...wwww.', '........wwwww.......', '.........www........', '....c.....w.....c...', '.....c.........c....', '....................'],
  IC_boot: ['....................', '......wwwwwww.......', '......ooooooo.......', '......ohooooo.......', '.wwww.ohooooo.......', '......ohooooo.......', '......ohooooo.......', '......ohooooooo.....', 'wwwww.ooooooooooo...', '......oohoooooooo...', '......ooooooooooo...', '......nnnnnnnnnnn...', '..www.nnn...nnnnn...', '....................', '...c................', '.cwbcc....c.........', '.cbbbc...wbc....wc..', '.cbbbc..cbbbc..cbbc.', '.ccbcc...cbc....cc..', '...c......c.........'],
  IC_wave: ['....................', '........wwww........', '.....wwwwwwwwww.....', '....wwwwwccwwwww..b.', '...wwwccccccccwww...', '..wwccccccccccccww..', '.wwcccccccccccccc...', '.wwcccbccc..ccccww..', '.wccccbcc...wwwcww..', 'wwcbbcbcc.......ww..', 'wccbbcbc............', 'wccbbcbc............', 'wccbbcbc.......b..w.', '.ccbbcbcc...........', '.ccbbcccc...........', 'cccbbccccwwwwwwwwwww', 'cccccccccccccccccccc', 'cccccccccccccccccccc', 'bbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccc'],
  IC_can: ['....................', '.....ooooo..........', '....o.....o.........', '...oooooooo....o....', 'oo.owoooooo...ooo...', 'o.oowooooooo.oo.c.c.', 'o..owooooooooo...c.c', 'oo.owooooooo....c.c.', '.ooowoooooo......c.c', '...nnnnnnnn.........', '..............kk.kk.', '.............kkkkkkk', '..............kkyykk', '.............kkkyykk', '..............kkkkk.', '................g...', '.............gg.g.gg', '..............ggggg.', '................g...', '....................'],
};
// ---------- sprite stamping ----------
// Same row format and map as g.pix. Every sprite is painted once, at one pixel a cell, into a shared sheet and then
// copied from there, so it costs ONE call (Maze Dash keeps its darkness layer the same way). Without a document
// (headless tests) it is painted straight from rectangles. halo adds a second, outer rim (players only).
// Colour maps must be kept objects (see colours, heroMap), never made anew each frame.
const packs = new WeakMap(), SHEET = 512;
let baked = new WeakMap(), sheet = null;
function pack(rows) {
  const h = rows.length, w = rows[0].length, W = w + 4, H = h + 4, N = W * H, count = {}, runs = [];
  const cell = new Array(N).fill(null);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = rows[j][i]; if (c !== '.') { cell[(j + 2) * W + i + 2] = c; count[c] = (count[c] || 0) + 1; } }
  const at = (set, i, j) => i >= 0 && j >= 0 && i < W && j < H && set[j * W + i];
  const grow = (set, round) => set.map((v, k) => { const i = k % W, j = (k - i) / W; return !!(v || at(set, i - 1, j) || at(set, i + 1, j) || at(set, i, j - 1) || at(set, i, j + 1) || (round && (at(set, i - 1, j - 1) || at(set, i + 1, j - 1) || at(set, i - 1, j + 1) || at(set, i + 1, j + 1)))); });
  const body = cell.map((c) => !!c), rim = grow(body), rim2 = grow(rim, true);
  // few rectangles that paint every `must` and stay inside `may` (each may run on underneath what is painted later)
  const cover = (must, may) => {
    const left = must.slice(), out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!left[y * W + x]) continue;
      let a = x, best = null;
      while (a > 0 && may[y * W + a - 1]) a--;
      let b = x; while (b < W - 1 && may[y * W + b + 1]) b++;
      let first = x, last = x; for (let i = x; i <= b; i++) if (left[y * W + i]) last = i;
      for (const [p, q] of [[a, b], [first, last], [first, first]]) {
        if (p > x || q < x) continue;
        let e = y, n = 0;
        for (; e < H; e++) { let ok = true; for (let i = p; i <= q; i++) if (!may[e * W + i]) { ok = false; break; } if (!ok) break; for (let i = p; i <= q; i++) if (left[e * W + i]) n++; }
        if (!best || n > best[4]) best = [p, y, q - p + 1, e - y, n];
      }
      for (let j = best[1]; j < best[1] + best[3]; j++) for (let i = best[0]; i < best[0] + best[2]; i++) left[j * W + i] = false;
      out.push([best[0] - 2, best[1] - 2, best[2], best[3]]);
    }
    return out;
  };
  const done = new Set();
  for (const ch of Object.keys(count).sort((a, b) => count[b] - count[a])) { runs.push([ch, cover(cell.map((c) => c === ch), cell.map((c) => !!c && !done.has(c)))]); done.add(ch); }
  return { w, h, runs, edge: cover(rim.map((v, k) => v && !body[k]), rim), edge2: cover(rim2.map((v, k) => v && !rim[k]), rim2) };
}
function paint(c, k, ox, oy, px, e, map, flip, halo) {
  const put = (list, col) => { c.fillStyle = col; for (const [i, j, w, h] of list) c.fillRect(ox + (flip ? k.w - i - w : i) * px, oy + j * px, w * px + e, h * px + e); };
  if (halo) put(k.edge2, halo);
  if (map.outline) put(k.edge, map.outline);
  for (const [ch, list] of k.runs) if (map[ch]) put(list, map[ch]);
}
function stamp(g, rows, x, y, px, map, { flip = false, foot = true, halo = null } = {}) {
  let k = packs.get(rows);
  if (!k) packs.set(rows, (k = pack(rows)));
  const c = g.ctx, ox = Math.round(x - (k.w * px) / 2), oy = Math.round(foot ? y - k.h * px : y - (k.h * px) / 2);
  if (typeof document === 'undefined') { paint(c, k, ox, oy, px, 0.03, map, flip, halo); return; }
  let m = baked.get(map);
  if (!m) baked.set(map, (m = new Map()));
  let b = m.get(rows);
  if (!b) m.set(rows, (b = [null, null]));
  const w = k.w + 4, h = k.h + 4;
  let s = b[flip ? 1 : 0];
  if (!s) {
    if (sheet && sheet.x + w > SHEET) { sheet.x = 0; sheet.y += sheet.row + 1; sheet.row = 0; }
    if (!sheet || sheet.y + h > SHEET) { const cv = document.createElement('canvas'); cv.width = cv.height = SHEET; sheet = { cv, c: cv.getContext('2d'), x: 0, y: 0, row: 0 }; cv.oncontextrestored = () => { baked = new WeakMap(); sheet = null; }; } // (a phone may drop pictures while the app sleeps: paint them again)
    paint(sheet.c, k, sheet.x + 2, sheet.y + 2, 1, 0, map, flip, halo);
    s = b[flip ? 1 : 0] = [sheet.cv, sheet.x, sheet.y];
    sheet.x += w + 1; sheet.row = Math.max(sheet.row, h);
  }
  c.imageSmoothingEnabled = false;
  c.drawImage(s[0], s[1], s[2], w, h, ox - 2 * px, oy - 2 * px, w * px, h * px);
  c.imageSmoothingEnabled = true;
}

// Call once when the game starts: works out all sprites up front, so that no first wave stutters.
function warm() { for (const k in S) if (!packs.has(S[k])) packs.set(S[k], pack(S[k])); }

// ---------- colours ----------
let kept = null;
function colours(P, stage = 1) {
  const s = (stage - 1) % 4;
  if (kept && kept.P === P && kept.s === s) return kept;
  const dark = P.mode === 'dark';
  const white = dark ? mix(P.fg, '#ffffff', 0.75) : mix(P.bg, '#ffffff', 0.85), black = dark ? mix(P.bg, '#000000', 0.6) : mix(P.fg, '#000000', 0.35);
  const wood = mix(P.orange, '#000000', 0.5), f = foe(P, ['purple', 'pink']);
  // mud: a plum brown, checked in every theme to be no player's colour
  let mud = f, mudLo = shade(f, 0.7);
  for (const t of [0.62, 0.7, 0.8, 0.9]) {
    const a = mix(f, wood, t), m = mix(a, white, dark ? 0.14 : 0.2), lo = shade(m, 0.68);
    if (playerGap(P, m) >= FOE_GAP + 3 && playerGap(P, lo) >= FOE_GAP + 3) { mud = m; mudLo = lo; break; }
  }
  const land = P.land || P.green, green = mix(land, P.green, dark ? 0.12 : 0.35);
  const base = [mix(P.bg, green, dark ? 0.52 : 0.62), mix(P.bg, green, dark ? 0.42 : 0.5), mix(P.bg, green, dark ? 0.46 : 0.56), mix(P.bg, P.dim, dark ? 0.24 : 0.2)][s];
  const water = P.water ? mix(P.water, P.cyan, dark ? 0.3 : 0.12) : mix(P.bg, P.cyan, 0.4);
  const C = {
    P, s, dark, white, black, mud, mudLo, mudHi: mix(mud, white, 0.3), foe: f, wood,
    ground: base, ground2: mix(base, dark ? P.green : white, dark ? 0.09 : 0.18), ground3: mix(base, dark ? '#ffffff' : '#000000', dark ? 0.16 : 0.16), shadow: black + '55',
    hedge: mix(P.bg, green, dark ? 0.9 : 0.95), hedgeHi: mix(mix(P.bg, green, 0.9), dark ? P.green : white, 0.3), hedgeLo: shade(mix(P.bg, green, 0.9), dark ? 0.55 : 0.7),
    path: mix(P.bg, mix(P.orange, P.dim, 0.5), dark ? 0.3 : 0.3), path2: mix(P.bg, mix(P.orange, P.dim, 0.5), dark ? 0.4 : 0.42), pathLo: mix(P.bg, mix(P.orange, P.dim, 0.5), dark ? 0.16 : 0.14),
    brick: mix(P.bg, mix(P.orange, P.red, 0.35), dark ? 0.44 : 0.34), brickHi: mix(P.bg, mix(P.orange, P.red, 0.35), dark ? 0.56 : 0.48), brickLo: mix(P.bg, mix(P.orange, P.red, 0.35), dark ? 0.26 : 0.18),
    stone: mix(P.dim, P.bg, dark ? 0.45 : 0.4), stoneHi: mix(P.dim, white, dark ? 0.25 : 0.6),
    soil: mix(wood, P.bg, dark ? 0.45 : 0.15), soilHi: mix(wood, P.bg, dark ? 0.2 : 0.35), rim: mix(P.orange, white, 0.55), rimLo: mix(P.orange, black, 0.35),
    water, waterHi: mix(water, white, 0.35), waterLo: shade(water, 0.72),
    foam: mix(P.cyan, white, dark ? 0.72 : 0.6), film: mix(P.cyan, white, 0.5) + '66', bub: mix(P.cyan, white, 0.45), bubBig: mix(P.cyan, white, dark ? 0.2 : 0),
    leaf: mix(P.green, P.cyan, 0.25), leafLo: mix(mix(P.green, P.cyan, 0.25), black, 0.4), flat: mix(P.dim, wood, 0.35),
    petals: [mix(P.pink, white, 0.12), P.orange, white], hearts: [P.yellow, white, P.orange],
    panel: dark ? mix(P.bg2, black, 0.35) : mix(black, P.dim, 0.35), panelHi: dark ? mix(P.bg2, white, 0.16) : mix(black, P.dim, 0.7),
  };
  // the same critter muddy, half washed and clean: A washes first, B last
  const d = black, e = white, w = (c, k = 0.4) => mix(c, white, k);
  const clean = { piglet: w(P.pink, 0.5), hog: w(P.orange, 0.62), hippo: w(mix(P.purple, P.cyan, 0.55), 0.35), mole: w(P.dim, 0.35), duck: white, frog: w(mix(P.green, P.cyan, 0.55), 0.3) };
  const accent = { piglet: w(P.pink, 0.15), hog: w(P.orange, 0.12), hippo: w(P.pink, 0.4), mole: w(P.pink, 0.3), duck: P.orange, frog: w(P.orange, 0.2) };
  C.clean = clean; C.accent = accent; C.maps = {};
  for (const k in clean) {
    const mudP = k === 'duck' || k === 'mole' ? accent[k] : k === 'hog' ? mudLo : mix(mud, white, 0.42), A = clean[k];
    C.maps[k] = [
      { outline: d, d, e, A: mud, B: mudLo, p: mudP },
      { outline: d, d, e, A, B: mud, p: accent[k] },
      { outline: d, d, e, A, B: mix(A, white, 0.6), p: accent[k], k: w(P.pink, 0.25), r: w(P.red, 0.25) },
    ];
  }
  C.maps.mole = C.maps.mole.map((m, k) => (k ? { ...m, B: mudLo } : m)); C.happyMole = { ...C.maps.mole[2], B: mix(clean.mole, white, 0.6) };
  C.boss = new Map();
  C.maps.mound = { outline: d, A: mud, B: mudLo };
  C.heroMaps = new Map();
  C.pick = { outline: black, w: C.foam, c: white };
  C.thing = { outline: black, w: white, d: black, c: C.bubBig, b: mix(P.cyan, white, 0.72), o: P.orange, n: mix(wood, white, 0.12), k: mix(P.pink, white, 0.1), y: P.yellow, h: mix(P.orange, white, 0.55), g: C.leaf, s: C.stoneHi, l: mix(wood, black, 0.45), p: mix(P.pink, white, 0.15), r: P.red };
  C.can = { ...C.thing, l: mix(P.cyan, black, 0.45), g: C.stoneHi };
  C.trunk = { ...C.thing, n: mix(wood, P.orange, 0.35), h: mix(P.orange, white, 0.3) };
  C.flower = [0, 1, 2].map((k) => ({ outline: black, p: C.petals[k], h: mix(C.petals[k], k === 2 ? P.pink : white, 0.55), y: C.hearts[k], g: C.leaf }));
  C.flat2 = { p: mix(C.flat, C.petals[0], 0.35), y: C.flat, g: mix(C.leafLo, C.flat, 0.5), n: C.flat };
  kept = C;
  return C;
}
const heroMap = (C, col) => {
  let m = C.heroMaps.get(col);
  if (!m) C.heroMaps.set(col, (m = { outline: C.black, c: col, h: mix(col, C.white, 0.55), l: mix(col, C.black, 0.42), w: C.white, s: mix(C.P.orange, C.white, 0.68), d: C.black, k: mix(C.P.pink, C.white, 0.35), o: C.P.orange, p: C.P.orange }));
  return m;
};

// ---------- the bath-time hero ----------
// q: { x, y (feet), color, dir 'd'|'u'|'l'|'r', walk (seconds walked, 0 = standing), aim (angle), shot (seconds since
// the last bubble), dizzy, dash (true while sliding), soap 0..1, sq (squash 0..1), i (seat), t }
function drawHero(g, C, q) {
  const t = q.t || 0, x = Math.round(q.x), y = Math.round(q.y), m = heroMap(C, q.color), c = g.ctx, soap = q.soap || 0;
  // ring at the feet: dark plate, then the soap gauge fills it clockwise in the player's colour; full = it glitters
  c.lineWidth = 4.5; c.strokeStyle = C.black; c.beginPath(); c.ellipse(x, y - 1, 16, 7.5, 0, 0, 7); c.fillStyle = q.color + '55'; c.fill(); c.stroke();
  c.lineWidth = 2.5; c.strokeStyle = mix(q.color, C.black, 0.35); c.stroke();
  c.strokeStyle = soap >= 1 && Math.floor(t * 6) % 2 ? C.white : q.color;
  c.beginPath(); c.ellipse(x, y - 1, 16, 7.5, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (q.soap === undefined ? 1 : Math.min(1, soap))); c.stroke();
  if (soap >= 1) for (let k = 0; k < 3; k++) { const a = t * 3 + k * 2.1; g.rect(x + Math.cos(a) * 17 - 1.5, y - 2.5 + Math.sin(a) * 8, 3, 3, C.white); }
  if (q.dizzy > 0) {
    const wob = Math.sin(t * 14) * 2;
    stamp(g, S.HERO_X, x + wob, y, 2, m, { halo: C.white });
    for (let k = 0; k < 3; k++) { const a = t * 7 + k * 2.1; g.rect(x + Math.cos(a) * 13 - 2.5, y - 29 + Math.sin(a) * 4, 5, 5, C.black); g.rect(x + Math.cos(a) * 13 - 1.5, y - 28 + Math.sin(a) * 4, 3, 3, C.foam); }
    return;
  }
  const left = q.dir === 'l';
  if (q.dash) {
    for (let k = 1; k < 5; k++) { const s = left ? 1 : -1; g.circle(x + s * (10 + k * 7), y - 4 - (k % 2) * 3, 5.5 - k, C.foam); }
    stamp(g, S.HERO_SLIDE, x, y, 2, m, { flip: left, halo: C.white });
    return;
  }
  const f = q.walk ? (Math.floor(q.walk * 8) % 2 ? 'b' : 'a') : 's', d = q.dir === 'u' ? 'U' : q.dir === 'd' || !q.dir ? 'D' : 'R';
  const hop = q.walk && Math.floor(q.walk * 16) % 2 ? 1 : 0, aim = q.aim ?? (left ? Math.PI : q.dir === 'r' ? 0 : q.dir === 'u' ? -Math.PI / 2 : Math.PI / 2);
  const up = Math.sin(aim) < -0.35, hand = Math.abs(Math.cos(aim)) < 0.5 ? (up ? 6 : -6) : 0;
  if (up) blaster(g, C, x + hand, y - 8, aim, q, m);
  if (q.sq) { c.save(); c.translate(x, y); c.scale(1 + q.sq * 0.18, 1 - q.sq * 0.18); stamp(g, S['HERO_' + d + f], 0, 0, 2, m, { flip: left, halo: C.white }); c.restore(); }
  else stamp(g, S['HERO_' + d + f], x, y - hop, 2, m, { flip: left, halo: C.white });
  if (!up) blaster(g, C, x + hand, y - 8, aim, q, m);
}
// A stubby soap blaster that points at whatever is being washed; it kicks back for 0.1 s after each bubble.
function blaster(g, C, x, y, aim, q, m) {
  const kick = q.shot < 0.1 ? 2 : 0, ax = Math.cos(aim), ay = Math.sin(aim) * 0.85, at = (r) => [Math.round(x + ax * r), Math.round(y + ay * r)];
  const [bx, by] = at(9 - kick), [nx, ny] = at(15 - kick);
  g.rect(bx - 5, by - 5, 10, 9, C.black); g.rect(nx - 4, ny - 4, 8, 8, C.black);
  g.rect(bx - 3, by - 3, 6, 5, m.o); g.rect(nx - 2, ny - 2, 4, 4, C.bubBig);
  if (kick) { const [px, py] = at(21); g.circle(px, py, 3, C.foam); }
}
// Small flag over a player's head for the first seconds of a wave (or while standing in a crowd).
function drawFinder(g, C, x, y, color, t) {
  const b = Math.round(Math.abs(Math.sin(t * 4)) * 4), Y = Math.round(y) - 36 - b;
  g.poly([x - 8, Y - 10, x + 8, Y - 10, x, Y + 2], C.black); g.poly([x - 5, Y - 8, x + 5, Y - 8, x, Y - 1], color);
}

// ---------- critters ----------
// q: { x, y (feet), kind, wash 0 muddy | 1 half | 2 clean, t (own clock), flip (true = walks left), hit (seconds since
// the last bubble hit, or undefined), up (mole 0..1 out of the mound), air (frog, height in px), small (duckling) }
const FPS = { piglet: 6, hog: 14, hippo: 3, duck: 7 };
const KEY = { piglet: 'PIGLET', hog: 'HOG', hippo: 'HIPPO', duck: 'DUCK', frog: 'FROG', mole: 'MOLE' };
const CRITTER_R = { piglet: 11, hog: 11, hippo: 20, mole: 11, duck: 10, frog: 11 }; // collision radius, centre at y - R
function drawCritter(g, C, q) {
  const k = q.kind, t = q.t || 0, air = q.air || 0, x = q.x + (q.hit < 0.12 ? (Math.floor(q.hit * 50) % 2 ? 1 : -1) : 0), y = q.y, wash = q.wash || 0, map = C.maps[k][wash];
  const half = k === 'hippo' ? 21 : 10;
  if (k !== 'mole') g.rect(Math.round(x - half), y - 1, half * 2, 4, C.shadow);
  if (k === 'mole') {
    if (!(q.up > 0)) { stamp(g, S.MOUND, x + (Math.floor(t * 12) % 2), y, 2, C.maps.mound); return; }
    if (q.up < 1) { const c = g.ctx, h = 20 * q.up; c.save(); g.clip(x - 20, y - 40, 40, 34); stamp(g, S.MOLE_a, x, y + 10 - h * 0.5, 2, map); c.restore(); stamp(g, S.MOUND, x, y, 2, C.maps.mound); return; }
    stamp(g, Math.floor(t * 5) % 2 ? S.MOLE_a : S.MOLE_b, x, y, 2, map); return;
  }
  const f = k === 'frog' ? (air > 0 ? 'b' : 'a') : Math.floor(t * FPS[k]) % 2 ? 'b' : 'a';
  const waddle = k === 'piglet' || k === 'duck' ? (f === 'a' ? 0 : 1) : 0;
  if (k === 'hog') { const s = q.flip ? 1 : -1; g.rect(x + (s > 0 ? 13 : -25), y - 16, 12, 2, C.mudHi); g.rect(x + (s > 0 ? 14 : -21), y - 8, 7, 2, C.mudHi); }
  stamp(g, S[KEY[k] + '_' + f], x, y - air - waddle, q.small ? 1.5 : 2, map, { flip: q.flip });
  if (wash === 1 && k !== 'hog') { const s = q.flip ? 1 : -1; g.circle(x + s * half * 0.8, y - air - half * 1.35, 3.5, C.foam); g.circle(x + s * half * 0.35, y - air - half * 1.65, 2.5, C.foam); }
}
// Clean and happy: hops up out of the suds, waves from side to side, sparkles. t runs from 0; let it hop off after ~0.8 s.
function drawHappy(g, C, kind, x, y, t) {
  const hop = Math.abs(Math.sin(t * 7)) * 9 * Math.max(0.35, 1 - t * 0.5), big = kind === 'hippo' ? 3 : 2, w = Math.floor(t * 5) % 2 === 1;
  g.rect(x - 9, y - 1, 18, 3, C.shadow);
  stamp(g, S['HAPPY_' + kind], x, y - hop, big, kind === 'mole' ? C.happyMole : C.maps[kind][2], { flip: w });
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.6, on = (t * 3 + k * 0.33) % 1; if (on < 0.6) spark(g, C, x + Math.cos(a) * 18 * (big / 2), y - 16 - Math.sin(a) * 13 * (big / 2) - hop, on < 0.3 ? 2 : 3); }
}
function spark(g, C, x, y, r) { g.rect(x - r - 1, y - 1, r * 2 + 2, 2, C.white); g.rect(x - 1, y - r - 1, 2, r * 2 + 2, C.white); }

// ---------- the giant bosses ----------
// Washed in five parts. parts[i] is 0 (muddy) to 1 (clean): it shows muddy, half washed (from 0.4) and clean (1).
// BOSS_PARTS gives each part's middle and radius in px from the boss's feet when it faces right (flip x when it faces left).
const BOSS_PARTS = {
  elephant: { names: ['legs', 'back', 'ear', 'head', 'trunk'], at: [[-20, -14, 20], [-34, -46, 24], [-3, -53, 18], [16, -58, 18], [39, -38, 18]] },
  pig: { names: ['legs', 'back', 'belly', 'head', 'snout'], at: [[-2, -10, 22], [-28, -52, 24], [-14, -26, 20], [22, -54, 22], [28, -38, 18]] },
};
function bossMap(C, all, parts, hit) {
  let id = (all ? 1 : 0) + (hit + 1) * 2;
  const step = (v) => (v >= 1 ? 2 : v >= 0.4 ? 1 : 0);
  for (const v of parts) id = id * 3 + step(v);
  let m = C.boss.get(id);
  if (m) return m;
  const P = C.P, skin = all ? mix(mix(P.cyan, P.purple, 0.45), C.white, 0.35) : mix(P.pink, C.white, 0.42), skin2 = all ? mix(P.pink, C.white, 0.45) : mix(P.pink, C.white, 0.7);
  C.boss.set(id, (m = { outline: C.black, d: C.black, w: C.white, e: C.mudLo }));
  parts.forEach((v, k) => {
    const n = step(v), own = k === 2 ? skin2 : k === 4 ? (all ? skin : mix(P.pink, C.white, 0.18)) : k === 0 ? mix(skin, C.black, 0.12) : skin;
    let c = n ? own : k % 2 ? C.mud : mix(C.mud, k === 4 ? C.white : C.black, k === 4 ? 0.16 : 0.14);
    if (hit === k) c = mix(c, C.white, 0.6);
    m['12345'[k]] = c; m['abcfe'[k]] = n === 2 ? mix(own, C.white, 0.3) : n ? C.mud : C.mudLo;
  });
  return m;
}
function drawBoss(g, C, kind, x, y, { parts = [0, 0, 0, 0, 0], t = 0, flip = false, walk = true, hit = -1, happy = false } = {}) {
  const P = C.P, f = walk && Math.floor(t * 2.5) % 2 ? 'b' : 'a', px = 3, s = flip ? -1 : 1, all = kind === 'elephant';
  const m = bossMap(C, all, parts, hit);
  g.ctx.fillStyle = C.shadow; g.ctx.beginPath(); g.ctx.ellipse(x, y, 50, 9, 0, 0, 7); g.ctx.fill();
  const bob = walk && Math.floor(t * 5) % 2 ? 1 : 0, Y = y - bob, rows = S[(all ? 'ELEPHANT_' : 'BIGPIG_') + f];
  stamp(g, rows, x, Y, px, m, { flip });
  // eyes: round and cheeky while muddy, closed and smiling once clean
  const eye = (ex, ey) => {
    const X = x + s * ex, E = Y + ey;
    if (happy) { g.rect(X - 6, E, 3, 3, C.black); g.rect(X - 3, E - 3, 6, 3, C.black); g.rect(X + 3, E, 3, 3, C.black); return; }
    g.rect(X - 5, E - 6, 9, 12, C.black); if (t % 3 > 0.12) { g.rect(X - 4, E - 4, 7, 8, C.white); g.rect(X - (s > 0 ? 0 : 4), E - 2, 4, 6, C.black); }
  };
  if (all) { eye(20, -62); g.rect(x + s * 10 - (s > 0 ? 0 : 9), Y - 33, 9, 3, C.black); if (happy) g.circle(x + s * 14, Y - 46, 4, mix(P.pink, C.white, 0.2)); }
  else { eye(12, -57); eye(33, -57); if (!happy) { g.rect(x + s * 12 - 6, Y - 66, 12, 3, C.black); g.rect(x + s * 33 - 6, Y - 66, 12, 3, C.black); } }
  const done = parts.filter((v) => v >= 1).length;
  for (let k = 0; k < (happy ? 6 : done); k++) { const a = k * 1.3 + 0.4, on = (t * 1.5 + k * 0.4) % 1; if (on < 0.5) spark(g, C, x + Math.cos(a) * 48, Y - 44 - Math.sin(a) * 42, on < 0.25 ? 3 : 5); }
}
// Five little drops over the boss: one per part, filled when that part is clean.
function drawBossGauge(g, C, x, y, parts) {
  parts.forEach((v, k) => { const X = x + (k - 2) * 16; g.circle(X, y, 7, C.black); g.circle(X, y, 5, C.mud); if (v > 0) { g.save(); g.clip(X - 6, y + 5 - 10 * v, 12, 10 * v); g.circle(X, y, 5, C.bubBig); g.restore(); } if (v >= 1) g.rect(X - 3, y - 3, 2, 2, C.white); });
}

// ---------- soap things ----------
// Bubbles: size 0, 1, 2 (radius BUBBLE_R), three calls each. tint: pass the player's colour in versus.
const BUBBLE_R = [4.5, 7, 10.5];
function drawBubble(g, C, x, y, size = 0, { color = null, wob = 0 } = {}) {
  const r = BUBBLE_R[size] + Math.sin(wob * 9) * 0.5, c = g.ctx;
  c.fillStyle = C.film; c.strokeStyle = color || C.bub; c.lineWidth = size === 2 ? 2 : 1.6;
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
  g.rect(x - r * 0.5 - 1, y - r * 0.5 - 1, 2 + size * 0.5, 2 + size * 0.5, C.white);
}
// Soap star drop: bobs and turns shiny; fast = being pulled in by a magnet (leaves a short tail; vx, vy point its way).
function drawStar(g, C, x, y, t, { fast = false, vx = 0, vy = 0 } = {}) {
  if (fast) g.line(x, y, x - vx * 0.05, y - vy * 0.05, C.foam, 2);
  stamp(g, S.STAR, x, y + Math.round(Math.sin(t * 5)), 1.5, C.pick, { foot: false });
}
function drawDuckling(g, C, x, y, color, flip = false) { stamp(g, S.RDUCK, x, y, 2, duckMap(C, color), { flip, foot: false }); }
const duckMap = (C, col) => { const m = heroMap(C, col); return m.duck || (m.duck = { outline: C.black, c: col, h: m.h, d: C.black, p: C.P.orange }); };
// Sprinkler puddle on the ground (under everybody), r = radius, a 0..1 fades it out.
function drawPuddle(g, C, x, y, r, t, a = 1) {
  const c = g.ctx; g.alpha(0.75 * a);
  c.fillStyle = C.water; c.beginPath(); c.ellipse(x, y, r, r * 0.55, 0, 0, 7); c.fill();
  c.strokeStyle = C.waterHi; c.lineWidth = 1.5; for (const k of [0, 0.5]) { const q = (t * 0.8 + k) % 1; c.beginPath(); c.ellipse(x, y, r * q, r * 0.55 * q, 0, 0, 7); c.stroke(); }
  g.alpha(1); stamp(g, S.SPRINK, x, y + 4, 2, C.thing);
  for (let k = 0; k < 6; k++) { const q = (t * 1.6 + k / 6) % 1, d = k % 2 ? 1 : -1, u = r * (0.5 + (k % 3) * 0.2); g.rect(x + d * q * u, y - 8 - Math.sin(q * Math.PI) * 16 + q * 8, 2, 3, C.foam); }
}
// Pinwheel fan that blows a gust: a = direction, life 0..1.
function drawGust(g, C, x, y, a, life, t) {
  const c = g.ctx, dx = Math.cos(a), dy = Math.sin(a);
  g.alpha(1 - life * life);
  c.strokeStyle = C.white; c.lineWidth = 2;
  for (let k = -1; k <= 1; k++) { const o = k * 11, s = 16 + life * 46 + (k ? 0 : 10), X = x + dx * s - dy * o, Y = y + dy * s + dx * o; c.beginPath(); c.moveTo(X - dx * 24, Y - dy * 24); c.lineTo(X, Y); c.arc(X - dy * 5 * (k < 0 ? -1 : 1), Y + dx * 5 * (k < 0 ? -1 : 1), 5, a - (k < 0 ? -1 : 1) * Math.PI / 2, a + (k < 0 ? -1 : 1) * Math.PI * 0.8, k < 0); c.stroke(); }
  g.alpha(1); stamp(g, Math.floor(t * 14) % 2 ? S.PIN_a : S.PIN_b, x, y, 2, C.thing, { foot: false });
}
// A watering can that floats over a flower and pours (about 0.8 s), then the flower grows back.
function drawCan(g, C, x, y, t) {
  stamp(g, S.CAN, x - 14, y - 18 + Math.sin(t * 5) * 1.5, 2, C.can, { foot: false });
  for (let k = 0; k < 5; k++) { const q = (t * 2.2 + k / 5) % 1; g.rect(x + 1 + (k % 3) * 3, y - 18 + q * 18, 2, 4, C.foam); }
}
// The super: a ring of bubbles that runs outwards. k 0..1, R = full radius. It stays see-through so nobody gets lost.
function drawSuper(g, C, x, y, k, R, color) {
  const r = R * (1 - (1 - k) * (1 - k)), a = 1 - k * k, c = g.ctx;
  g.alpha(a * 0.16); g.circle(x, y, r, C.foam); g.alpha(a);
  g.ring(x, y, r, C.foam, 5 * (1 - k) + 1.5); g.ring(x, y, r * 0.86, color, 2.5);
  for (let i = 0; i < 18; i++) { const q = (i / 18) * Math.PI * 2 + k * 0.8; drawBubble(g, C, x + Math.cos(q) * r, y + Math.sin(q) * r, i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0); }
  g.alpha(1);
}
// Dash wave (upgrade): a crescent of water ahead of the slide. a = direction, k 0..1.
function drawDashWave(g, C, x, y, a, k, R = 26) {
  g.alpha(1 - k * k); const c = g.ctx, r = R * (0.5 + k * 0.5);
  c.strokeStyle = C.bubBig; c.lineWidth = 7 * (1 - k) + 2; c.beginPath(); c.arc(x, y, r, a - 1, a + 1); c.stroke();
  c.strokeStyle = C.white; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r + 4, a - 0.8, a + 0.8); c.stroke(); g.alpha(1);
}
// Tidy pop when a critter comes clean: one thin ring and six suds, gone in 0.35 s (k 0..1).
function drawPop(g, C, x, y, k, r = 20) {
  const q = 1 - (1 - k) * (1 - k); g.alpha(1 - k); g.ring(x, y, r * q, C.foam, 3 * (1 - k) + 0.5); g.alpha(1);
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; g.circle(x + Math.cos(a) * r * 1.15 * q, y + Math.sin(a) * r * 1.15 * q, 3.4 * (1 - k), i % 2 ? C.white : C.bubBig); }
}
// Mud splat on the ground: a = how much is left, 1..0.
function drawSplat(g, C, x, y, r, a = 1) {
  g.alpha(0.8 * Math.min(1, a * 2)); const c = g.ctx; c.fillStyle = C.mudLo; c.beginPath(); c.ellipse(x, y, r, r * 0.6, 0, 0, 7); c.fill();
  g.circle(x - r * 1.05, y + r * 0.3, r * 0.25, C.mudLo); g.circle(x + r * 0.95, y - r * 0.45, r * 0.3, C.mudLo); g.rect(x - r * 0.4, y - r * 0.3, r * 0.5, 2, C.mudHi); g.alpha(1);
}
// Mud blob thrown off by the hippo and the bosses.
function drawBlob(g, C, x, y, r) { g.circle(x, y, r + 1.5, C.black); g.circle(x, y, r, C.mud); g.rect(x - r * 0.5, y - r * 0.6, 3, 2, C.mudHi); }
// Prize chest. open = seconds since it opened (or -1), prizes 1, 3 or 5: the more, the brighter it shines.
function drawChest(g, C, x, y, t, { open = -1, prizes = 1, colors = null } = {}) {
  const c = g.ctx, P = C.P;
  if (open < 0) { const j = Math.floor(t * 14) % 2; c.fillStyle = C.shadow; c.beginPath(); c.ellipse(x, y, 22, 6, 0, 0, 7); c.fill(); stamp(g, S.CHEST, x + (t % 1 < 0.3 ? (j ? 1 : -1) : 0), y, 2.5, C.trunk); return; }
  const n = prizes === 5 ? 12 : prizes === 3 ? 8 : 5, R = Math.min(1, open * 4) * (prizes === 5 ? 74 : prizes === 3 ? 56 : 40), hue = [C.bubBig, P.pink, P.orange, C.white];
  g.alpha(0.55); for (let k = 0; k < n; k++) { const a = open * 0.7 + (k / n) * Math.PI * 2, w = Math.PI / n / 1.9; g.poly([x, y - 18, x + Math.cos(a - w) * R, y - 18 + Math.sin(a - w) * R, x + Math.cos(a + w) * R, y - 18 + Math.sin(a + w) * R], prizes === 1 ? C.foam : prizes === 3 ? hue[k % 2 ? 3 : 0] : hue[k % 4]); } g.alpha(1);
  stamp(g, S.CHEST_OPEN, x, y, 2.5, C.trunk);
  for (let k = 0; k < prizes * 2; k++) { const q = (open * 1.3 + k * 0.37) % 1, a = k * 2.4; spark(g, C, x + Math.cos(a) * 30 * q, y - 28 - q * 34 + (k % 3) * 4, 2 + (k % 2)); }
}
// The one-time rescue sprinkler of a side. state 'ready' | 'on' | 'used'; a = where it sprays, k seconds since it went off.
function drawRescue(g, C, x, y, state, t, a = 0, reach = 90) {
  if (state === 'on') {
    const c = g.ctx; c.fillStyle = C.film; c.beginPath(); c.moveTo(x, y - 8); c.arc(x, y - 8, reach * Math.min(1, t * 5), a - 0.75, a + 0.75); c.closePath(); c.fill();
    for (let k = 0; k < 24; k++) { const q = (t * 2 + k * 0.29) % 1, b = a - 0.7 + (k % 8) * 0.2, d = q * reach; g.rect(x + Math.cos(b) * d - 1.5, y - 8 + Math.sin(b) * d - 1.5 - Math.sin(q * Math.PI) * 8, k % 3 ? 3 : 4, k % 3 ? 3 : 4, k % 2 ? C.white : C.bubBig); }
  }
  stamp(g, S.SPRINK, x, y, 2.5, state === 'used' ? (C.used || (C.used = { ...C.thing, c: C.stone, w: C.stone, s: C.stone })) : C.thing);
  if (state === 'ready' && Math.floor(t * 2) % 2) spark(g, C, x + 7, y - 18, 2);
}

// ---------- flower bed ----------
const BED = { x: 244, y: 154, w: 152, h: 88 };
const FLOWER_SPOTS = Array.from({ length: 12 }, (_, k) => [270 + (k % 4) * 32 + (Math.floor(k / 4) % 2) * 6, 181 + Math.floor(k / 4) * 26]);
function drawBed(g, C) {
  const { x, y, w, h } = BED;
  g.rect(x - 2, y + h - 2, w + 4, 6, C.shadow); g.rect(x, y, w, h, C.black); g.rect(x + 2, y + 2, w - 4, h - 4, C.rim); g.rect(x + 2, y + h - 9, w - 4, 7, C.rimLo);
  g.rect(x + 6, y + 6, w - 12, h - 16, C.black); g.rect(x + 8, y + 8, w - 16, h - 18, C.soil);
  for (let k = 0; k < 3; k++) g.rect(x + 12, y + 28 + k * 26, w - 24, 3, C.soilHi);
  for (let k = 1; k < 8; k++) g.rect(x + k * 19, y + h - 9, 2, 7, C.black);
}
// One flower. up false = trampled; grow 0..1 while it comes back; bump = seconds since it was stepped on or grown.
function drawFlower(g, C, k, { up = true, grow = 1, t = 0, bump = 9 } = {}) {
  const [x, y] = FLOWER_SPOTS[k], v = k % 3, m = C.flower[v], sway = Math.round(Math.sin(t * 1.6 + k * 1.3)), hop = bump < 0.3 ? Math.sin(bump * 10.5) * 6 : 0;
  if (!up) { stamp(g, S.FLAT, x, y, 2, C.flat2); return; }
  if (grow < 0.4) { stamp(g, S.SPROUT, x, y, 2, m); return; }
  if (grow < 1) { stamp(g, S.BUD, x + sway, y, 2, m); return; }
  stamp(g, S['FLOWER_' + v], x + sway, y - hop, 2, m);
}

// ---------- the four gardens ----------
// solid: round things [x, y, r] and boxes [x, y, w, h] that critters walk round (players may too). sides: rescue sprinklers.
const GARDENS = [
  { name: 'THE LAWN', round: [[122, 286, 46], [540, 92, 0]], boxes: [] },
  { name: 'HEDGE CORNERS', round: [], boxes: [[84, 84, 92, 20], [84, 104, 20, 44], [464, 84, 92, 20], [536, 104, 20, 44], [84, 290, 92, 20], [84, 246, 20, 44], [464, 290, 92, 20], [536, 246, 20, 44]] },
  { name: 'BRICK PATHS', round: [], boxes: [[120, 96, 64, 22], [456, 96, 64, 22], [120, 284, 64, 22], [456, 284, 64, 22]] },
  { name: 'ROOF GARDEN', round: [[540, 104, 26]], boxes: [[56, 86, 70, 20], [56, 292, 70, 20], [486, 292, 104, 20]] },
];
const RESCUE_SPOTS = [[222, 204, Math.PI], [418, 204, 0], [320, 150, -Math.PI / 2], [320, 266, Math.PI / 2]]; // x, y, direction: left, right, top, bottom
const lists = new WeakMap();
// Everything that never moves, once per theme and garden, as [x, y, w, h, colour].
function groundList(C) {
  if (lists.has(C)) return lists.get(C);
  const L = [], put = (x, y, w, h, c) => L.push([x, y, w, h, c]), s = C.s, G = GARDENS[s], hash = (n) => ((n * 7919 + 104729) % 9973) / 9973;
  const oval = (cx, cy, rx, ry, st, c) => { for (let y = -ry; y < ry; y += st) { const w = Math.round((rx * Math.sqrt(1 - ((y + st / 2) / ry) ** 2)) / 2) * 2; put(cx - w, cy + y, w * 2, st, c); } };
  const free = (x, y) => !(x > BED.x - 14 && x < BED.x + BED.w + 14 && y > BED.y - 14 && y < BED.y + BED.h + 14) && !G.boxes.some(([a, b, w, h]) => x > a - 12 && x < a + w + 12 && y > b - 10 && y < b + h + 14) && !G.round.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 14);
  const hedge = ([x, y, w, h]) => { put(x, y + 4, w + 4, h + 2, C.shadow); put(x - 1, y - 9, w + 2, h + 10, C.black); put(x + 1, y - 7, w - 2, h + 6, C.hedgeLo); put(x + 1, y - 7, w - 2, h - 2, C.hedge); for (let k = 0; k < w * h / 260; k++) put(x + 5 + Math.floor(hash(x + k * 3) * (w - 14)), y - 4 + Math.floor(hash(y + k * 7) * (h - 9)), 5, 2, C.hedgeHi); };
  const planter = ([x, y, w, h], i) => { put(x, y + 5, w + 4, h, C.shadow); put(x - 1, y - 1, w + 2, h + 2, C.black); put(x + 1, y + 1, w - 2, h - 2, C.rimLo); put(x + 1, y + 1, w - 2, 4, C.rim); put(x + 4, y - 7, w - 8, 10, C.black); put(x + 6, y - 6, w - 12, 8, C.hedge); for (let k = 0; k * 14 + 20 < w; k++) { put(x + 9 + k * 14, y - 10 + (k % 2) * 3, 6, 6, C.black); put(x + 10 + k * 14, y - 9 + (k % 2) * 3, 4, 4, C.petals[(k + i) % 3]); } };
  put(0, 22, 640, 338, C.ground);
  if (s === 0) {
    for (let k = 0; k < 8; k++) put(k * 80, 22, 40, 338, C.ground2);
    const [px, py] = G.round[0]; oval(px, py + 4, 54, 36, 6, C.black); oval(px, py + 3, 52, 34, 6, C.stone); oval(px, py + 3, 46, 28, 4, C.waterLo); oval(px, py + 5, 44, 24, 4, C.water);
    put(px - 26, py - 6, 16, 2, C.waterHi); put(px + 6, py + 14, 20, 2, C.waterHi);
    for (const [a, b] of [[-22, 12], [16, -4]]) { put(px + a - 8, py + b - 3, 16, 7, C.leafLo); put(px + a - 6, py + b - 4, 12, 6, C.leaf); } put(px + 14, py - 11, 6, 5, C.petals[0]); put(px + 16, py - 12, 2, 2, C.white);
  } else if (s === 1) {
    put(48, 50, 544, 290, C.path); for (let k = 0; k < 44; k++) { const x = 54 + Math.floor(hash(k) * 528), y = 54 + Math.floor(hash(k + 90) * 280); if (free(x, y)) put(x, y, 4, 2, C.path2); }
    put(48, 50, 544, 3, C.pathLo); put(BED.x - 16, BED.y - 14, BED.w + 32, BED.h + 28, C.ground2);
  } else if (s === 2) {
    const lane = (x, y, w, h) => { put(x - 3, y - 3, w + 6, h + 6, C.brickLo); put(x, y, w, h, C.brick); const down = h > w; for (let k = 0; k * 14 < (down ? h : w); k++) if (down) { put(x, y + k * 14, w, 2, C.brickLo); put(x + 6 + (k % 2) * 16, y + k * 14 + 4, 12, 5, C.brickHi); } else { put(x + k * 14, y, 2, h, C.brickLo); put(x + k * 14 + 4, y + 6 + (k % 2) * 16, 7, 9, C.brickHi); } };
    lane(0, 178, 640, 40); lane(300, 36, 40, 324); put(BED.x - 16, BED.y - 14, BED.w + 32, BED.h + 28, C.brickLo); put(BED.x - 12, BED.y - 10, BED.w + 24, BED.h + 20, C.brickHi);
  } else {
    for (let y = 60; y < 360; y += 40) put(0, y, 640, 2, C.ground3); for (let x = 20; x < 640; x += 40) put(x, 48, 2, 312, C.ground3);
    for (let k = 0; k < 14; k++) put(22 + Math.floor(hash(k * 5) * 15) * 40, 62 + Math.floor(hash(k * 9) * 7) * 40, 38, 38, C.ground2);
    put(0, 22, 640, 26, mix(C.P.bg, C.black, C.dark ? 0.4 : 0)); // the town beyond the wall
    for (let k = 0; k < 20; k++) { const h = 6 + Math.floor(hash(k * 3 + 1) * 5) * 3, x = k * 32; put(x, 44 - h, 30, h, C.stone); if (k % 2) put(x + 6 + (k % 3) * 6, 48 - h, 4, 4, C.hearts[0]); }
    put(0, 42, 640, 12, C.black); put(0, 44, 640, 8, C.brickHi); for (let k = 0; k < 16; k++) put(k * 40, 44, 2, 8, C.brickLo);
    const [tx, ty, r] = G.round[0]; oval(tx + 3, ty + 8, r + 3, 20, 4, C.shadow); oval(tx, ty + 4, r + 2, 20, 4, C.black); put(tx - r, ty - 32, r * 2, 36, C.black); put(tx - r + 2, ty - 30, r * 2 - 4, 40, C.wood); oval(tx, ty - 32, r + 2, 14, 4, C.black); oval(tx, ty - 32, r - 1, 11, 4, C.waterHi); oval(tx, ty - 30, r - 5, 8, 4, C.water); put(tx - r + 1, ty - 14, r * 2 - 2, 4, C.stoneHi); put(tx - r + 4, ty + 4, r * 2 - 8, 4, C.stoneHi); for (const o of [-13, 0, 13]) put(tx + o, ty - 18, 2, 28, C.rimLo);
  }
  if (s !== 3) for (let k = 0; k < 40; k++) { const x = 10 + Math.floor(hash(k * 11 + s) * 620), y = 46 + Math.floor(hash(k * 17 + 5) * 304); if (!free(x, y) || (s === 1 && x > 44 && x < 594 && y > 46 && y < 342) || (s === 2 && ((y > 168 && y < 226) || (x > 290 && x < 350)))) continue; if (k % 4) { put(x, y, 2, 5, C.ground3); put(x + 4, y + 1, 2, 4, C.ground3); } else { put(x, y, 5, 5, C.ground3); put(x + 1, y + 1, 3, 3, k % 8 ? C.white : C.petals[0]); } }
  // the fence along the back
  if (s !== 3) { put(0, 37, 640, 2, C.shadow); put(0, 28, 640, 3, C.stoneHi); for (let x = 4; x < 640; x += 20) { put(x, 23, 10, 15, C.black); put(x + 1, 24, 8, 13, s === 1 ? C.hedge : C.stoneHi); } }
  if (s === 2) G.boxes.forEach(planter); else if (s === 3) G.boxes.forEach(planter); else G.boxes.forEach(hedge);
  lists.set(C, L);
  return L;
}
function drawGarden(g, C, t = 0) {
  const c = g.ctx; let col = null;
  for (const [x, y, w, h, k] of groundList(C)) { if (k !== col) c.fillStyle = col = k; c.fillRect(x, y, w, h); }
  if (C.s === 0) { const [x, y] = GARDENS[0].round[0], k = (t * 0.4) % 1; g.alpha(1 - k); c.strokeStyle = C.waterHi; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x + 8, y + 8, 4 + k * 16, 2 + k * 8, 0, 0, 7); c.stroke(); g.alpha(1); }
}

// ---------- gauges ----------
// The team's level bar, just under the HUD. fill 0..1, pulse = seconds since a star went in.
function drawLevelBar(g, C, fill, level, t, pulse = 9) {
  const x = 176, y = 24, w = 288, on = Math.max(0, Math.min(1, fill)), hot = on > 0.85 && Math.floor(t * 6) % 2, b = pulse < 0.12 ? 1 : 0;
  g.rect(x - 3, y - b, w + 6, 14 + b * 2, C.black); g.rect(x, y + 3, w, 8, C.panelHi);
  g.rect(x, y + 3, Math.round(w * on), 8, hot ? C.white : C.bubBig); g.rect(x, y + 4, Math.round(w * on), 2, C.foam);
  for (let k = 1; k < 8; k++) g.rect(x + (w * k) / 8, y + 3, 1, 8, C.black);
  stamp(g, S.STAR, x - 5, y + 6, 2.2 + b * 0.4, C.pick, { foot: false });
  g.circle(x + w + 5, y + 7, 11, C.black); g.circle(x + w + 5, y + 7, 9, C.bubBig); g.text(String(level), x + w + 5, y + 8, { size: 12, color: C.black, align: 'center', base: 'middle', bold: true });
}

// ---------- upgrade cards ----------
const UPGRADES = ['more', 'fast', 'big', 'bounce', 'duck', 'sprink', 'fan', 'magnet', 'boot', 'wave', 'can'];
const CARD_W = 50, CARD_H = 60;
function drawIcon(g, C, id, x, y, px = 2, color = null) {
  let m = C.thing;
  if (id === 'duck' && color) { const h = heroMap(C, color); m = h.icon || (h.icon = { ...C.thing, y: color, h: h.h }); }
  stamp(g, S['IC_' + id], x, y, px, m, { foot: false });
}
// One card, centred on x, y. have = level owned now (0..2): that many pips are lit and the next one blinks.
function drawCard(g, C, id, x, y, { have = 0, sel = false, color = C.white, t = 0, taken = false, dim = false, px = 2 } = {}) {
  const k = px / 2, w = CARD_W * k, h = CARD_H * k, up = sel ? 4 + Math.round(Math.sin(t * 7)) : 0, X = Math.round(x - w / 2), Y = Math.round(y - h / 2) - up;
  g.rect(X + 2, Y + h + up - 2, w - 4, 5, C.shadow);
  if (sel) { g.rect(X - 5, Y - 3, w + 10, h + 6, C.black); g.rect(X - 3, Y - 5, w + 6, h + 10, C.black); g.rect(X - 3, Y - 3, w + 6, h + 6, taken && Math.floor(t * 12) % 2 ? C.white : color); }
  g.rect(X, Y, w, h, C.black); g.rect(X + 2, Y + 2, w - 4, h - 4, sel ? C.panelHi : C.panel); g.rect(X + 2, Y + h - 14 * k, w - 4, 14 * k - 2, C.black);
  drawIcon(g, C, id, X + w / 2, Y + 24 * k, px, color);
  for (let i = 0; i < 3; i++) { const cx = X + w / 2 + (i - 1) * 13 * k, cy = Y + h - 7.5 * k, on = i < have || (i === have && (taken || Math.floor(t * 4) % 2 === 0)); g.rect(cx - 5 * k, cy - 3 * k, 10 * k, 6 * k, on ? C.bubBig : C.stone); if (on) g.rect(cx - 4 * k, cy - 2 * k, 3 * k, 2 * k, C.white); }
  if (dim) { g.alpha(0.55); g.rect(X, Y, w, h, C.black); g.alpha(1); }
}
// Three cards for one player, centred on x, y (156 x 60 px). pick = index under the stick, left = seconds share 1..0.
function drawCards(g, C, ids, x, y, { have = [0, 0, 0], pick = 0, color, t = 0, left = 1, taken = false } = {}) {
  ids.forEach((id, k) => k !== pick && drawCard(g, C, id, x + (k - 1) * 56, y, { have: have[k], color, t, dim: taken }));
  drawCard(g, C, ids[pick], x + (pick - 1) * 56, y, { have: have[pick], sel: true, color, t, taken });
  if (!taken) { g.rect(x - 41, y + 36, 82, 7, C.black); g.rect(x - 39, y + 38, Math.round(78 * left), 3, color); }
}

// ================================ the game ================================

const CX = 320, CY = 198; // middle of the flower bed
const REACH = 140; // how far the blaster looks for a dirty critter
const DOZE = 4; // a player who stands still this long nods off, and the blaster only dribbles
const PICK_T = 6; // seconds to choose a card
const WAVES = 6; // waves in a garden, the last one with the boss
const CAP = 60; // critters on screen at once
// hits to wash, walking speed, soap stars dropped, points
const KIND = {
  piglet: { hp: 3, v: 30, stars: 1, pts: 1 }, hog: { hp: 2.4, v: 88, stars: 1, pts: 1 }, hippo: { hp: 26, v: 15, stars: 6, pts: 5 },
  mole: { hp: 4, v: 48, stars: 2, pts: 2 }, duck: { hp: 1.6, v: 34, stars: 1, pts: 1 }, frog: { hp: 3, v: 108, stars: 1, pts: 1 },
};
const COST = { piglet: 1, hog: 1, hippo: 5, mole: 1.6, duck: 0.8, frog: 1.2 };
// which critters come in each wave: the first is the wave's own, the rest fill up. In the first garden every wave brings a new one.
const MENU = [
  [['piglet'], ['duck', 'piglet'], ['hog', 'piglet'], ['frog', 'piglet', 'duck'], ['hippo', 'piglet', 'mole'], ['piglet', 'hog']],
  [['mole', 'piglet'], ['duck', 'frog'], ['hog', 'piglet', 'mole'], ['hippo', 'duck'], ['frog', 'hog', 'hippo'], ['duck', 'mole']],
];
const NAMES = { more: 'MORE', fast: 'FASTER', big: 'BIGGER', bounce: 'BOUNCY', duck: 'DUCKS', sprink: 'SPRINKLER', fan: 'FAN', magnet: 'MAGNET', boot: 'BOOTS', wave: 'SPLASH', can: 'NEW FLOWERS' };
// what each level of an upgrade is worth
const RATE = [0.24, 0.19, 0.15, 0.12], SOAP = [0.54, 0.79, 1.06, 1.35], PULL = [38, 64, 96, 140], LEGS = [120, 140, 160, 180], SLIDE = [1.2, 1, 0.8, 0.6];
const DUCKS = [0, 1, 2, 4], POOL = [0, 28, 36, 44], POOLHIT = [0, 3, 5, 8], CANT = [0, 24, 18, 13], FANT = [0, 2.6, 2, 1.5];
const START = [[205, 214], [435, 214], [320, 292], [320, 126]];
// a pentatonic ladder for streaks: always sounds like a little tune going up
const pitch = (n) => { n = Math.min(9, Math.max(0, n)); return 0.75 * (n >= 5 ? 2 : 1) * [1, 1.125, 1.25, 1.5, 1.667][n % 5]; };
const bedGap = (x, y) => Math.hypot(Math.max(BED.x - x, 0, x - BED.x - BED.w), Math.max(BED.y - y, 0, y - BED.y - BED.h));

// Where along the way from a to b (0..1) does it go into box o? 2 = never.
function meets(o, ax, ay, bx, by) {
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[ax, bx - ax, o.x0, o.x1], [ay, by - ay, o.y0, o.y1]]) {
    if (Math.abs(d) < 1e-6) { if (a <= lo || a >= hi) return 2; continue; }
    const u = (lo - a) / d, v = (hi - a) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-3 ? t0 : 2;
}

// Solid things, grown by about half a critter: boxes to find a way round, ponds pushed out as ovals.
const ROUTE = GARDENS.map((G) => {
  const list = G.boxes.map(([x, y, w, h]) => ({ x0: x - 11, y0: y - 11, x1: x + w + 11, y1: y + h + 8 }));
  for (const [x, y, r] of G.round) if (r) list.push({ x0: x - r - 16, y0: y - r * 0.72 - 8, x1: x + r + 16, y1: y + r * 0.72 + 12, oval: [x, y + 3, r + 15, r * 0.72 + 9] });
  const within = (b, x, y) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;
  // the corners to walk by (and the bed), and the shortest walk between any two of them: greedy steps from one
  // corner to the next turn round for ever behind two hedges that make an L
  const at = list.flatMap((b) => [[b.x0 - 3, b.y0 - 3], [b.x1 + 3, b.y0 - 3], [b.x0 - 3, b.y1 + 3], [b.x1 + 3, b.y1 + 3]]).filter(([x, y]) => y > 46 && y < 356 && x > 6 && x < 634 && !list.some((o) => within(o, x, y)));
  at.push([CX, CY]);
  const far = at.map((a) => at.map((b) => (list.some((o) => meets(o, a[0], a[1], b[0], b[1]) < 1) ? 1e6 : Math.hypot(a[0] - b[0], a[1] - b[1]))));
  at.forEach((_, k) => far.forEach((A) => A.forEach((v, j) => { A[j] = Math.min(v, A[k] + far[k][j]); })));
  return { list, at, far };
});

class BubblePatrol extends Game {
  constructor(s) {
    super(s);
    warm();
    this.levelLabel = this.versus ? '' : 'GARDEN';
    if (this.versus) { this.showLives = false; for (const p of this.players) p.lives = Infinity; this.time = 120; this.plot = this.r.int(0, 3); }
    // a life is a whole bed of twelve flowers, so there are fewer of them than in other games
    this.lives = this.maxLives = Math.ceil(this.diff.lives / 2);
    this.feats = 0; this.xp = 0; this.xpLevel = 1; this.need = 4; this.pulse = 9; this.cool = 0; this.cards = null;
    for (const p of this.players) {
      p.up = {}; for (const u of UPGRADES) p.up[u] = 0;
      Object.assign(p, { soap: 0, dizzy: 0, dash: 0, dashT: 0, dashN: 0, shotT: 0.3, shot: 9, sprT: 2, fanT: 1.5, canT: 6, duckT: 0, streak: 0, streakT: 0, vx: 0, vy: 0, kx: 0, ky: 0, walk: 0, dir: 'd', find: 2.4, spin: p.i * 1.5 });
      p.q = { color: p.color, i: p.i };
    }
    this.newGarden(1);
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score; }
  standings() { return this.resultFrom([...this.players].sort((a, b) => b.score - a.score), (p) => p.score, (p) => p.score + ' pts'); }

  newGarden(level) {
    this.level = level;
    this.stage = this.versus ? this.plot + 1 : level;
    this.route = ROUTE[(this.stage - 1) % 4]; this.solid = this.route.list;
    this.flowers = FLOWER_SPOTS.map(([x, y], k) => ({ z: 'f', k, x, y, up: true, grow: 1, bump: 9, claim: 0 }));
    this.rescue = RESCUE_SPOTS.map(([x, y, a]) => ({ z: 'r', x, y, a, state: 'ready', t: 0 }));
    this.crit = []; this.stars = []; this.bubs = []; this.blobs = []; this.splats = []; this.pools = []; this.gusts = []; this.pops = []; this.happy = []; this.supers = []; this.cans = []; this.warns = []; this.gifts = [];
    this.boss = null; this.chest = null; this.wave = 0; this.phase = 'ready'; this.pt = level === 1 ? 1.1 : 1; this.fade = level === 1 ? 0 : 0.6; this.plan = []; this.clock = 0;
    this.order = [];
    this.players.forEach((p) => { const [x, y] = this.n === 1 ? [236, 262] : START[p.i]; if (level === 1) { p.x = x; p.y = y; } this.keepOut(p); p.find = 2.4; p.kx = p.ky = 0; p.dash = 0; });
    if (!this.versus) this.say('GARDEN ' + level + ': ' + GARDENS[(level - 1) % 4].name, 1.6); else this.say('WASH THE MOST!', 1.6);
  }
  nth() { return (this.level - 1) * WAVES + this.wave; } // waves since the start of the game
  // How much one player washes per second, about; the bosses are built to match it.
  power(p) { const u = p.up; return ((1 + u.more) / RATE[u.fast]) * SOAP[u.big] * (1 + 0.35 * u.bounce) * this.suds() + DUCKS[u.duck] * 3 + POOLHIT[u.sprink]; }
  suds() { return 1.04 ** (this.xpLevel - 1); } // soap gets a little stronger with every team level

  // ---------- waves ----------
  nextWave() {
    this.wave++;
    // (each new garden is a step harder than one more wave would be; Story and Easy climb more slowly)
    const r = this.r, W = 1 + (this.nth() - 1 + (this.level - 1) * 2) * (this.diff.assist ? this.diff.speed - 0.15 : 1), last = this.versus ? WAVES - 1 : WAVES, boss = this.wave % last === 0;
    const menu = MENU[this.level === 1 && this.wave <= last ? 0 : 1][boss ? WAVES - 1 : (this.wave - 1) % last];
    let left = (12 + 6.5 * (W - 1)) * this.diff.density ** 0.75 * (1 + 0.7 * (this.n - 1)) * (boss ? 0.55 : 1);
    // Mud gets thicker more slowly than the patrol gets stronger, so later gardens pop faster and faster;
    // what makes them harder is numbers, quicker feet and quicker stomping.
    this.toughness = (1 + 0.3 * (W - 1) + 0.03 * (W - 1) ** 2) * 1.05 ** Math.max(0, W - 9) * (1 + (this.versus ? 0.15 : 0.6 * Math.min(1, (W - 1) / 9)) * (this.n - 1)) * this.diff.density ** 0.35;
    const ev = []; let stars = 0, side = r.int(0, 3);
    let big = Math.round(1.5 + W / 4 + 0.7 * (this.n - 1)); // only a few hippos in one wave
    for (let k = 0; left > 0.5 && k < 60; k++) {
      let kind = k % 2 === 0 ? menu[0] : r.pick(menu);
      if (kind === 'hippo' && big-- <= 0) kind = menu[1] || 'piglet';
      let n = kind === 'hippo' ? 1 : kind === 'duck' ? r.int(5, 7) : kind === 'mole' ? r.int(1, 3) : r.int(3, 5) + Math.min(5, Math.floor(W / 3)) + (this.n > 2 ? 1 : 0);
      n = Math.max(1, Math.min(n, Math.ceil(left / COST[kind])));
      left -= n * COST[kind]; stars += n * KIND[kind].stars;
      // the very first groups come from one or two sides, later ones from all round
      side = W === 1 ? (k % 2 ? 1 : 0) : (side + r.int(1, 3)) % 4;
      ev.push({ kind, n, side });
    }
    const span = boss ? 16 : Math.min(11, 5 + ev.length * 0.9);
    ev.forEach((e, k) => { e.t = 0.9 + (span * k) / Math.max(1, ev.length) + r() * 0.6; });
    // the very first ones are on the lawn already, a few steps from the players: the fun starts at once
    if (W === 1) for (let k = 0; k < Math.min(2, this.n, ev.length); k++) { ev[k].t = 0; ev[k].at = [k ? 540 : 100, 206]; }
    this.plan = ev; this.waveStars = stars; this.waveN = ev.reduce((a, e) => a + e.n, 0);
    this.clock = 0; this.phase = 'wave'; this.pt = 0;
    if (this.xpLevel === 1) this.need = this.n > 1 ? 4 : 3; else this.need = Math.max(this.need, 8, Math.round(stars * 0.85));
    for (const p of this.players) p.find = Math.max(p.find, 1.6);
    if (boss) this.addBoss(); else if (this.wave > 1) { this.sfx('tick'); }
  }
  spot(side) {
    const r = this.r;
    return side === 0 ? [-14, r.range(74, 340)] : side === 1 ? [654, r.range(74, 340)] : side === 2 ? [r.range(50, 590), 42] : [r.range(50, 590), 374];
  }
  spawnGroup(e) {
    const r = this.r, [x, y] = e.at, K = KIND[e.kind];
    let lead = null;
    if (e.kind === 'mole') { // moles dig in from under the garden
      for (let k = 0; k < e.n; k++) for (let t = 0; t < 30; t++) {
        const a = r() * 6.28, mx = CX + Math.cos(a) * r.range(150, 260), my = CY + Math.sin(a) * r.range(95, 140);
        if (mx < 24 || mx > 616 || my < 66 || my > 346 || this.solid.some((b) => mx > b.x0 && mx < b.x1 && my > b.y0 && my < b.y1) || this.players.some((p) => Math.hypot(p.x - mx, p.y - my) < 60)) continue;
        this.addCritter('mole', mx, my); break;
      }
      return;
    }
    const out = [[-1, 0], [1, 0], [0, -1], [0, 1]][e.side], line = e.kind === 'duck';
    for (let k = 0; k < e.n; k++) {
      const back = line ? k * 15 : r() * 26 + (k % 2) * 8, across = line ? 0 : (k - (e.n - 1) / 2) * (e.kind === 'hog' ? 24 : 19) + r() * 6;
      const top = e.side === 2; // over the fence at the back they climb one after the other
      const c = this.addCritter(e.kind, x + out[0] * back + (out[0] ? 0 : across), y + (top ? 4 : out[1] * back + (out[1] ? 0 : across)));
      if (top) { c.wait = 0.05 + back / KIND[e.kind].v; c.up = 0; c.climb = true; }
      if (line) { c.lead = lead; c.small = !!lead; lead = c; }
      c.t = r() * 2; if (K.v > 80 && !top) c.wait = k * 0.25;
    }
  }
  addCritter(kind, x, y) {
    const hp = KIND[kind].hp * (kind === 'duck' ? Math.sqrt(this.toughness) : this.toughness);
    const c = { z: 'c', kind, x, y, r: CRITTER_R[kind], hp, max: hp, wash: 0, t: 0, hit: 9, flip: x > CX, up: kind === 'mole' ? 0 : 1, air: 0, vx: 0, vy: 0, kx: 0, ky: 0, f: null, stomp: 0, wait: kind === 'mole' ? 0.9 : 0, wt: 0, wx: x, wy: y, mode: 0, sway: this.r() * 6.28, dug: 0, lead: null, small: false, pushed: -9 };
    this.crit.push(c);
    return c;
  }
  addBoss() {
    const s = this.r.sign(), all = this.stage % 2 === 1, kind = all ? 'elephant' : 'pig';
    const team = this.players.reduce((a, p) => a + this.power(p), 0), hp = clamp(team * 2.5, 16, 60 * this.level * (1 + 0.5 * (this.n - 1))) * (0.7 + 0.3 * this.diff.density) * (1 + 0.12 * (this.level - 1));
    const B = { z: 'b', kind, x: CX + s * 380, y: 214, flip: s > 0, parts: [0, 0, 0, 0, 0], t: 0, hit: -1, hitT: 0, stomp: 0, blob: 2.5, clean: 0, s };
    B.tg = BOSS_PARTS[kind].at.map(([, , r], k) => ({ part: k, r, x: 0, y: 0, hp, max: hp, B }));
    this.boss = B; this.placeParts(B);
    this.say(all ? 'A BIG MUDDY ELEPHANT!' : 'A BIG MUDDY PIG!', 1.6); this.sfx('warn'); this.shake = 0.2;
  }
  placeParts(B) { const at = BOSS_PARTS[B.kind].at; B.tg.forEach((o, k) => { o.x = B.x + (B.flip ? -1 : 1) * at[k][0]; o.y = B.y + at[k][1] + o.r; }); }

  // ---------- getting about ----------
  // Next point to walk to from (x, y) toward (gx, gy), round hedges and ponds.
  way(x, y, gx, gy) {
    const hit = (bx, by) => this.solid.some((o) => meets(o, x, y, bx, by) < 1);
    if (!hit(gx, gy)) return [gx, gy];
    const { at, far } = this.route; let to = 0, d = 1e9, best = null, bd = 1e5;
    at.forEach((q, k) => { const e = Math.hypot(q[0] - gx, q[1] - gy); if (e < d) { d = e; to = k; } });
    at.forEach((q, k) => { const d1 = Math.hypot(q[0] - x, q[1] - y), e = d1 + far[k][to]; if (d1 > 3 && e < bd && !hit(q[0], q[1])) { bd = e; best = q; } });
    return best || [gx, gy];
  }
  keepOut(o) {
    for (const b of this.solid) {
      if (o.x <= b.x0 || o.x >= b.x1 || o.y <= b.y0 || o.y >= b.y1) continue;
      if (b.oval) { const [x, y, rx, ry] = b.oval, dx = (o.x - x) / rx, dy = (o.y - y) / ry, d = Math.hypot(dx, dy) || 0.01; if (d < 1) { o.x = x + (dx / d) * rx; o.y = y + (dy / d) * ry; } continue; }
      const l = o.x - b.x0, r = b.x1 - o.x, u = o.y - b.y0, d = b.y1 - o.y, m = Math.min(l, r, u, d);
      if (m === l) o.x = b.x0; else if (m === r) o.x = b.x1; else if (m === u) o.y = b.y0; else o.y = b.y1;
    }
  }

  // ---------- play ----------
  update(dt) {
    this.pulse += dt;
    if (this.fade > 0) this.fade -= dt;
    if (this.over) return;
    if (this.cards) { this.choose(dt); return; } // the garden holds still while cards are out
    if (this.cool > 0) this.cool -= dt;
    this.script(dt);
    this.targets();
    for (const p of this.players) this.play(p, dt);
    this.moveBubbles(dt);
    this.moveCritters(dt);
    if (this.boss) this.moveBoss(this.boss, dt);
    this.garden(dt);
    this.moveStars(dt);
    this.effects(dt);
    if (this.crit.some((c) => c.gone)) this.crit = this.crit.filter((c) => !c.gone);
    if (!this.versus && this.phase === 'wave' && !this.flowers.some((f) => f.up)) this.flood();
    else if (this.versus && !this.flowers.some((f) => f.up)) this.flood();
    if (this.xp >= this.need && this.cool <= 0 && !this.over && this.phase !== 'party' && !(this.versus && this.time < 2)) this.levelUp(); // (no cards in a contest's last moments)
    if (this.versus) {
      this.time -= dt; const t = Math.max(0, Math.ceil(this.time));
      this.extra = 'TIME ' + t; this.musicRate = this.time < 25 ? 1.2 : 1;
      if (t !== this.tickAt) { this.tickAt = t; if (t === 25) { this.say('DOUBLE POINTS!', 1.2); this.sfx('power'); } if (t <= 5 && t > 0) this.sfx('tick'); }
      if (this.time <= 0) this.end(true);
    } else { this.extra = this.boss ? 'BIG BATH!' : 'WAVE ' + Math.max(1, this.wave) + '/' + WAVES; this.musicRate = this.boss && !this.boss.clean ? 1.15 : 1 + 0.015 * this.wave; }
  }
  // The order of things: wave, little rest with a chest, next wave ... boss, party, next garden.
  script(dt) {
    this.pt += dt;
    if (this.phase === 'ready') { if (this.pt > 1.1) this.nextWave(); return; }
    if (this.phase === 'wave') {
      this.clock += dt;
      for (const e of this.plan) if (!e.at && e.t - 0.9 < this.clock) { e.at = this.spot(e.side); if (e.kind !== 'mole') this.warns.push({ x: clamp(e.at[0], 12, 628), y: clamp(e.at[1], 56, 352), t: 1.3 }); }
      while (this.plan.length && this.plan[0].t < this.clock && this.crit.length < CAP - 6) this.spawnGroup(this.plan.shift());
      if (this.boss) return; // the boss wave ends with a clean boss
      if ((!this.plan.length && this.crit.length <= Math.max(2, this.waveN * 0.12)) || this.clock > 24) this.rest();
      return;
    }
    if (this.phase === 'rest') { if (this.pt > 2.3 + (this.chest ? this.chest.prizes * 0.12 : 0)) this.nextWave(); return; }
    // party: the boss is clean. Count the flowers, open the big chest, on to the next garden
    const n = Math.floor((this.pt - 0.7) / 0.11);
    if (n >= 0 && n < 12 && n > this.counted) {
      this.counted = n; const f = this.flowers[n];
      if (f.up) { f.bump = 0; this.good = (this.good || 0) + 1; if (!this.versus) this.add(2 * Math.min(5, this.level)); this.sfx('pick', pitch(this.good - 1)); this.burst(f.x, f.y - 12, this.C().petals[f.k % 3], 5, 60); }
    }
    if (this.pt > 2 && !this.boss.paid) { this.boss.paid = true; if (this.good === 12) this.say('EVERY FLOWER SAVED!', 1.4); this.dropChest(5); }
    if (this.pt > 6.3) {
      if (this.versus) { this.boss = null; this.chest = null; this.good = 0; this.regrow(12); this.nextWave(); return; }
      if (this.good >= (this.diff.speed < 0.7 ? 6 : 10) && this.lives < this.maxLives) { this.lives++; this.sfx('extra'); }
      this.good = 0; this.newGarden(this.level + 1);
    }
  }
  rest() {
    this.phase = 'rest'; this.pt = 0;
    for (const s of this.stars) s.fly = true;
    if (!this.versus) this.add(3 + 2 * this.level);
    this.regrow(this.diff.speed < 0.7 ? 12 : this.diff.assist ? 3 : Math.max(0, 4 - this.level - (this.n > 2 ? 1 : 0)));
    const r = this.r();
    this.dropChest(this.wave === 1 ? 1 : this.wave === 2 && this.level === 1 ? 3 : r < 0.62 ? 1 : r < 0.92 ? 3 : 5);
  }
  dropChest(prizes) {
    // beside the bed, where the fewest players are
    const at = [[196, 142], [444, 142], [196, 262], [444, 262]].sort((a, b) => this.crowdAt(a) - this.crowdAt(b))[0];
    this.chest = { z: 'h', x: at[0], y: at[1], t: 0, open: -1, prizes, out: 0 };
  }
  crowdAt([x, y]) { return this.players.reduce((a, p) => a + Math.max(0, 90 - Math.hypot(p.x - x, p.y - y)), 0); }
  regrow(n) { for (const f of this.flowers) if (!f.up && n-- > 0) this.revive(f); }
  revive(f) { f.up = true; f.grow = 0; f.bump = 0; }
  // Every flower is flat: one life, a big wash over the whole garden, and the bed grows back.
  flood() {
    if (!this.versus) { if (this.lives > 0) this.lives--; else { this.end(false); return; } }
    this.say('THE FLOWERS GROW BACK!', 1.6); this.sfx('splash'); this.sfx('lose'); this.shake = 0.3;
    this.supers.push({ x: CX, y: CY, k: 0, R: 430, p: null, color: this.pal.fg, hit: 1e6, slow: 1.8, done: new Set() });
    for (const f of this.flowers) { this.revive(f); f.grow = -f.k * 0.12; }
    // whatever was still held back by the full garden comes in one group after the other, not all in the same moment
    this.plan.forEach((e, k) => { e.t = Math.max(e.t, this.clock + k * 0.7) + 1.5; e.at = null; });
    if (this.boss && !this.boss.clean) this.boss.back = 2.2;
  }

  // Everything that can be washed right now, so bubbles, ducks and puddles look at one list.
  targets() {
    const T = this.dirty || (this.dirty = []); T.length = 0;
    for (const c of this.crit) if (!c.gone && c.up > 0 && c.x > -8 && c.x < 648 && c.y < 368) T.push(c);
    if (this.boss && !this.boss.clean) for (const o of this.boss.tg) if (o.hp > 0) T.push(o);
  }
  play(p, dt) {
    const i = p.input, u = p.up;
    if (p.find > 0) p.find -= dt;
    p.shot += dt; p.dashT -= dt; if (p.streakT > 0 && (p.streakT -= dt) <= 0) p.streak = 0;
    let wx = i.x || 0, wy = i.y || 0; const l = Math.hypot(wx, wy); if (l > 1) { wx /= l; wy /= l; }
    p.rest = l > 0.2 ? 0 : (p.rest || 0) + dt;
    if (p.dizzy > 0) { p.dizzy -= dt; wx = wy = 0; }
    if (i.ap && p.dashT <= 0 && !(p.dizzy > 0)) {
      let d = l > 0.3 ? Math.atan2(wy, wx) : { l: Math.PI, r: 0, u: -Math.PI / 2, d: Math.PI / 2 }[p.dir], bd = 125;
      // a slide bends to the nearest mud that lies roughly that way, so a clumsy one hits as well
      const d0 = d; for (const o of this.dirty) { const dx = o.x - p.x, dy = o.y - p.y, e = Math.hypot(dx, dy), q = Math.atan2(dy, dx); if (e < bd && e > 12 && Math.cos(q - d0) > 0.75) { bd = e; d = q; } }
      p.dash = 0.25; p.da = d; p.dashT = SLIDE[u.boot]; p.dashN++; this.sfx('hop', 1); p.dir = Math.cos(d) < -0.05 ? 'l' : 'r';
    }
    if (i.bp && p.soap >= 1 && !(p.dizzy > 0)) { if (this.nearest(p.x, p.y, 150)) this.burstSoap(p); else this.sfx('blip', 0.6); } // (never wasted on an empty lawn)
    const muddy = this.splats.some((q) => q.a > 0.25 && Math.hypot(p.x - q.x, (p.y - q.y) * 1.6) < q.r), v = LEGS[u.boot] * (muddy ? 0.62 : 1);
    if (p.dash > 0) { p.dash -= dt; p.vx = Math.cos(p.da) * 410; p.vy = Math.sin(p.da) * 410; if (p.dash <= 0) { p.vx *= 0.3; p.vy *= 0.3; } this.slide(p); }
    else { const k = Math.min(1, dt * 14); p.vx += (wx * v - p.vx) * k; p.vy += (wy * v - p.vy) * k; }
    p.x = clamp(p.x + (p.vx + p.kx) * dt, 14, 626); p.y = clamp(p.y + (p.vy + p.ky) * dt, this.stage % 4 === 0 ? 76 : 66, 352);
    p.kx *= 1 - Math.min(1, dt * 7); p.ky *= 1 - Math.min(1, dt * 7);
    this.keepOut(p);
    const go = Math.hypot(p.vx, p.vy) > 24 && !(p.dizzy > 0);
    p.walk = go ? p.walk + dt : 0;
    if (go && !(p.dash > 0) && l > 0.3) p.dir = Math.abs(wx) > Math.abs(wy) * 0.9 ? (wx < 0 ? 'l' : 'r') : wy < 0 ? 'u' : 'd';
    // the blaster finds the nearest muddy thing by itself
    p.shotT -= dt;
    if (p.shotT <= 0 && !(p.dizzy > 0)) this.spray(p);
    if (u.duck) this.ducks(p, dt);
    if (u.sprink && (p.sprT -= dt) <= 0) { const o = this.nearest(p.x, p.y, 130); if (o) { p.sprT = 6.2; this.pools.push({ x: p.x, y: p.y, r: POOL[u.sprink], t: 0, life: 5, tick: 0, hit: POOLHIT[u.sprink], p }); this.sfx('splash'); } else p.sprT = 0.3; }
    if (u.fan && (p.fanT -= dt) <= 0) { const o = this.nearest(p.x, p.y, 105); if (o) { p.fanT = FANT[u.fan]; this.blow(p, Math.atan2(o.y - o.r - p.y + 8, o.x - p.x)); } else p.fanT = 0.2; }
    if (u.can && !(p.rest > DOZE)) { const f = this.flowers.find((q) => !q.up); if (f && (p.canT -= dt) <= 0) { p.canT = CANT[u.can] * (0.5 + 0.5 * this.n); this.cans.push({ f, x: f.x, y: f.y, t: 0 }); this.revive(f); f.grow = -0.4; this.sfx('extra'); } }
    // bumping into a muddy critter: a little tumble, nothing worse
    if (!(p.inv > 0) && !(p.dizzy > 0) && !(p.dash > 0)) for (const o of this.dirty) {
      const dx = p.x - o.x, dy = p.y - o.y, rr = o.B ? o.r * 0.8 : o.kind === 'hippo' ? 25 : 15;
      if (o.gone || o.air > 6 || dx * dx + dy * dy * 1.7 > rr * rr) continue;
      this.tumble(p, dx, dy); break;
    }
  }
  tumble(p, dx, dy) {
    const d = Math.hypot(dx, dy) || 1;
    p.dizzy = this.diff.assist ? 0.4 : 0.6; p.inv = p.dizzy + 1.5; p.kx = (dx / d) * 250; p.ky = (dy / d) * 200; p.vx = p.vy = 0; p.streak = 0;
    this.sfx('bounce', 0.5); this.shake = Math.max(this.shake, 0.08);
  }
  nearest(x, y, reach, skip = null) {
    let b = null, bd = reach * reach;
    for (const o of this.dirty) { if (o.gone || o === skip || !(o.hp > 0)) continue; const dx = o.x - x, dy = o.y - o.r - y + 8, d = dx * dx + dy * dy; if (d < bd) { bd = d; b = o; } }
    return b;
  }
  spray(p) {
    const n = 1 + p.up.more, got = p.aims || (p.aims = []); got.length = 0;
    // the n nearest, each its own bubble; spare bubbles fan out round the same ones
    for (let k = 0; k < n; k++) {
      let b = null, bd = REACH * REACH;
      for (const o of this.dirty) { if (o.gone || !(o.hp > 0) || got.includes(o)) continue; const dx = o.x - p.x, dy = o.y - o.r - p.y + 8, d = dx * dx + dy * dy; if (d < bd) { bd = d; b = o; } }
      if (!b) break;
      got.push(b);
    }
    if (!got.length) { p.shotT = 0.06; p.aim = undefined; return; }
    p.shotT = RATE[p.up.fast] * (p.rest > DOZE ? 5 : 1); p.shot = 0;
    p.aim = Math.atan2(got[0].y - got[0].r - p.y + 8, got[0].x - p.x);
    if (!p.walk) p.dir = Math.abs(Math.cos(p.aim)) > 0.6 ? (Math.cos(p.aim) < 0 ? 'l' : 'r') : Math.sin(p.aim) < 0 ? 'u' : 'd';
    for (let k = 0; k < n && this.bubs.length < 130; k++) {
      const o = got[k % got.length], turn = Math.floor(k / got.length), a = Math.atan2(o.y - o.r - p.y + 8, o.x - p.x) + (turn ? (turn % 2 ? 1 : -1) * 0.3 * Math.ceil(turn / 2) : 0);
      this.bubs.push({ x: p.x + Math.cos(a) * 15, y: p.y - 8 + Math.sin(a) * 13, a, v: 265, life: 0.72, hit: SOAP[p.up.big] * this.suds(), size: Math.min(2, p.up.big), p, o: turn ? null : o, hop: p.up.bounce, t: this.t, last: null });
    }
    if (!p.bot && this.t - (this.shotAt || -1) > 0.12) { this.shotAt = this.t; this.sfx('bounce', 1.9 + 0.2 * (p.shotN = ((p.shotN || 0) + 1) % 3)); }
  }
  moveBubbles(dt) {
    for (const b of this.bubs) {
      b.life -= dt;
      // bubbles drift a little toward what they were blown at
      if (b.o && !b.o.gone && b.o.hp > 0) { let d = Math.atan2(b.o.y - b.o.r - b.y, b.o.x - b.x) - b.a; d = Math.atan2(Math.sin(d), Math.cos(d)); b.a += clamp(d, -4 * dt, 4 * dt); }
      b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt;
      if (b.life <= 0 || b.x < -10 || b.x > 650 || b.y < 30 || b.y > 366) { b.dead = true; continue; }
      const r = BUBBLE_R[b.size];
      for (const o of this.dirty) {
        if (o.gone || o === b.last || !(o.hp > 0)) continue;
        const dx = o.x - b.x, dy = o.y - o.r - (o.air || 0) - b.y, rr = o.r + r;
        if (dx * dx + dy * dy > rr * rr) continue;
        this.scrub(o, b.hit, b.p, Math.cos(b.a) * 26, Math.sin(b.a) * 26);
        if (b.p.up.big > 2) { if (this.pops.length < 10) this.pops.push({ x: b.x, y: b.y, k: 0.2, r: 17 }); for (const q of this.dirty) if (q !== o && !q.gone && q.hp > 0 && Math.hypot(q.x - b.x, q.y - q.r - b.y) < 30 + q.r * 0.5) this.scrub(q, b.hit * 0.5, b.p); }
        const nx = b.hop > 0 ? this.nearest(b.x, b.y + 8, 120, o) : null;
        if (nx) { b.hop--; b.last = o; b.o = nx; b.life = 0.55; b.a = Math.atan2(nx.y - nx.r - b.y, nx.x - b.x); } else b.dead = true;
        break;
      }
    }
    if (this.bubs.some((b) => b.dead)) this.bubs = this.bubs.filter((b) => !b.dead);
  }
  // Some mud comes off critter (or boss part) o. kx, ky: a little push.
  scrub(o, hit, p, kx = 0, ky = 0) {
    if (o.gone || !(o.hp > 0)) return;
    o.hp -= hit;
    if (o.B) { this.scrubBoss(o, p); return; }
    // a push and a hold-up now and then, however fast the bubbles come, or a stream would pin a crowd for ever
    if (o.t - o.pushed > 0.2) { o.pushed = o.t; o.stomp = Math.max(0, o.stomp - 0.1); if (o.kind !== 'hippo') { o.kx += kx; o.ky += ky; } }
    o.hit = 0;
    if (o.hp <= o.max * 0.5 && !o.wash) { o.wash = 1; if (o.kind === 'hippo') for (let k = 0; k < 3; k++) this.fling(o.x, o.y - 16, o.x + this.r.range(-70, 70), clamp(o.y + this.r.range(-45, 45), 70, 350)); }
    if (o.hp <= 0) this.wash(o, p);
  }
  wash(c, p) {
    if (c.gone) return;
    c.gone = true;
    const K = KIND[c.kind];
    if (this.t - (this.popAt || -9) > 0.6) this.run = 0;
    this.popAt = this.t; this.run = (this.run || 0) + 1;
    const big = [20, 50, 100, 200][this.feats];
    if (this.run >= big) { this.feats++; this.say(big + ' CLEAN IN A ROW!', 1.4); this.sfx('win'); if (!this.versus) this.add(big); } // a few times in a game
    if (this.t - (this.popS || -9) > 0.05) { this.popS = this.t; this.sfx('bounce', 1 + 0.08 * Math.min(12, this.run)); }
    if (this.pops.length < 24) this.pops.push({ x: c.x, y: c.y - c.r, k: 0, r: c.kind === 'hippo' ? 34 : 20 });
    if (this.happy.length < 14 || c.kind === 'hippo') this.happy.push({ kind: c.kind, x: c.x, y: clamp(c.y, 66, 354), t: 0 });
    if (p) { p.soap = Math.min(1, p.soap + (c.kind === 'hippo' ? 0.16 : 0.036) * this.lift(p)); if (this.versus) p.score += K.pts * this.twice(); else this.add(K.pts, p); }
    for (let k = 0; k < K.stars; k++) this.dropStar(c.x, c.y - 8, K.stars > 1 ? 70 : 26);
    if (c.f) { c.f.claim--; c.f = null; }
  }
  dropStar(x, y, sp) {
    if (this.stars.length > 84) { this.stars[this.r.int(0, 83)].n++; return; }
    const a = this.r() * 6.28; this.stars.push({ x: clamp(x, 10, 630), y: clamp(y, 56, 350), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: this.r() * 3, n: 1, to: null, fly: this.phase !== 'wave' });
  }
  // Contest: double points at the end, and whoever is well behind the leader fills the soap gauge twice as fast.
  twice() { return this.time < 25 ? 2 : 1; }
  lift(p) { return this.versus && p.score < 0.8 * Math.max(...this.players.map((q) => q.score)) ? 2.2 : 1; }
  scrubBoss(o, p) {
    const B = o.B; B.hit = o.part; B.hitT = 0.07;
    B.parts[o.part] = clamp(1 - o.hp / o.max, 0, 1);
    if (o.hp > 0) return;
    B.parts[o.part] = 1;
    const n = B.parts.filter((v) => v >= 1).length;
    this.sfx('coin'); this.sfx('bounce', pitch(n + 2)); this.pops.push({ x: o.x, y: o.y - o.r, k: 0, r: 44 }); this.shake = 0.1;
    for (let k = 0; k < 5; k++) this.dropStar(o.x, clamp(o.y, 70, 340), 110);
    for (const q of this.players) q.soap = Math.min(1, q.soap + 0.15);
    if (p) { if (this.versus) p.score += 5 * this.twice(); else this.add(5 * this.level, p); }
    if (n === 5) {
      B.clean = 0.01; this.phase = 'party'; this.pt = 0; this.counted = -1; this.good = 0; this.plan = [];
      this.sfx('win'); this.say('SQUEAKY CLEAN!', 1.8); this.supers.push({ x: B.x, y: B.y - 40, k: 0, R: 430, p: null, color: this.pal.fg, hit: 1e6, slow: 1.4, done: new Set() });
      if (!this.versus) this.add(20 * this.level);
      for (const s of this.stars) s.fly = true;
    }
  }
  slide(p) {
    const w = p.up.wave, R = 24 + w * 10, id = p.dashN * 4 + p.i;
    for (const o of this.dirty) {
      if (o.gone || o.slid === id || !(o.hp > 0)) continue;
      const dx = o.x - p.x, dy = o.y - o.r - p.y + 8;
      if (Math.hypot(dx, dy) > R + o.r * 0.6) continue;
      o.slid = id; this.scrub(o, (3 + 4.5 * w) * this.suds() * (o.B ? 0.6 : 1), p, Math.cos(p.da) * 130 - dy, Math.sin(p.da) * 130 + dx);
    }
  }
  burstSoap(p) {
    p.soap = 0; this.supers.push({ x: p.x, y: p.y - 8, k: 0, R: 130, p, color: p.color, hit: 14 * this.suds() * (1 + 0.15 * this.nth()), slow: 0.6, done: new Set() });
    this.sfx('power'); this.sfx('splash'); this.shake = 0.12;
  }
  ducks(p, dt) {
    const n = DUCKS[p.up.duck]; p.spin += dt * 2.9; p.duckT -= dt;
    if (p.duckT > 0) return;
    p.duckT = 0.16;
    for (let k = 0; k < n; k++) {
      const a = p.spin + (k / n) * 6.283, x = p.x + Math.cos(a) * 40, y = p.y - 8 + Math.sin(a) * 34;
      for (const o of this.dirty) if (!o.gone && o.hp > 0 && Math.hypot(o.x - x, o.y - o.r - y) < o.r + 9) this.scrub(o, 1.1 * this.suds(), p, Math.cos(a) * 60, Math.sin(a) * 60);
    }
  }
  blow(p, a) {
    const L = p.up.fan; this.gusts.push({ x: p.x + Math.cos(a) * 14, y: p.y - 10 + Math.sin(a) * 12, a, t: 0 });
    for (const o of this.dirty) {
      const dx = o.x - p.x, dy = o.y - o.r - p.y + 8, d = Math.hypot(dx, dy); let e = Math.atan2(dy, dx) - a; e = Math.atan2(Math.sin(e), Math.cos(e));
      if (d > 95 + 14 * L || Math.abs(e) > 0.75) continue;
      const f = (o.kind === 'hippo' ? 60 : 210) + 50 * L; this.scrub(o, (1 + L) * this.suds(), p, Math.cos(a) * f, Math.sin(a) * f);
    }
  }

  // ---------- critters ----------
  moveCritters(dt) {
    const L = this.crit, fast = this.diff.speed * (1 + 0.08 * Math.min(24, this.nth() - 1));
    for (const c of L) if (!c.gone) this.walk(c, dt, fast);
    // they keep a little room, so a crowd stays a crowd and not one blob
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.gone || !(a.up > 0)) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (b.gone || !(b.up > 0)) continue;
        const dx = b.x - a.x, dy = (b.y - a.y) * 1.3, m = (a.r + b.r) * (a.small || b.small ? 0.62 : 0.92);
        if (dx > m || dx < -m || dy > m || dy < -m) continue;
        const d = Math.hypot(dx, dy) || 0.1; if (d >= m) continue;
        const f = ((m - d) / d) * Math.min(1, dt * 7), wa = b.r / (a.r + b.r); // the big one hardly moves
        a.x -= dx * f * wa; a.y -= dy * f * wa; b.x += dx * f * (1 - wa); b.y += dy * f * (1 - wa);
      }
      this.keepOut(a);
    }
  }
  // The flower this critter is after: near, still up, and not already mobbed.
  choice(c) {
    let b = null, bd = 1e9;
    if (c.f) c.f.claim--;
    for (const f of this.flowers) if (f.up && f.claim < 2) { const d = Math.hypot(f.x - c.x, f.y - c.y) + f.claim * 38; if (d < bd) { bd = d; b = f; } }
    c.f = b; if (b) b.claim++; c.stomp = 0; c.off = this.r.range(-6, 6);
  }
  walk(c, dt, fast) {
    const K = KIND[c.kind];
    c.t += dt; c.hit += dt;
    c.x = clamp(c.x + c.kx * dt, -90, 730); c.y = clamp(c.y + c.ky * dt, 46, 450); const fade = 1 - Math.min(1, dt * 5); c.kx *= fade; c.ky *= fade;
    if (c.climb) { if ((c.wait -= dt) > 0) return; c.climb = false; c.up = 1; c.wait = 0; }
    if (!c.f || !c.f.up) this.choice(c);
    // no flower free for it: it trots round the bed until there is one, so the bed never vanishes under a heap
    const idle = !c.f; if (idle) { const a = Math.atan2(c.y - CY, (c.x - CX) * 0.65) + (c.sway > 3.14 ? 0.5 : -0.5); c.gx = CX + Math.cos(a) * 118; c.gy = CY + 4 + Math.sin(a) * 78; }
    if (c.wait > 0) { c.wait -= dt; if (c.kind === 'mole' && c.up > 0 && c.wait <= 0) c.mode = 2; if (c.kind === 'hog') { c.vx *= 0.92; c.vy *= 0.92; c.x += c.vx * dt; c.y += c.vy * dt; } if (c.kind !== 'mole') return; }
    let gx = idle ? c.gx : c.f.x + c.off, gy = idle ? c.gy : c.f.y + 1;
    // ducklings waddle after the one in front
    if (c.lead) { while (c.lead && c.lead.gone) c.lead = c.lead.lead; if (!c.lead) c.small = false; }
    const gap = Math.hypot(gx - c.x, gy - c.y), slow = this.pools.some((q) => Math.hypot(q.x - c.x, (q.y - c.y) * 1.7) < q.r) ? 0.55 : 1;
    if (c.kind === 'mole') { this.tunnel(c, dt, fast, gx, gy, gap, idle); return; }
    if (!idle && gap < 7 && !(c.air > 0)) { this.trample(c, dt); return; }
    c.stomp = 0;
    let v = K.v * fast * slow; if (K.v < 50 && (c.x < 60 || c.x > 580 || c.y < 90 || c.y > 334)) v *= 1.9; // (they trot in, so nobody waits for them)
    if (c.lead && bedGap(c.x, c.y) > 6) { const d = Math.hypot(c.lead.x - c.x, c.lead.y - c.y); gx = c.lead.x; gy = c.lead.y; v = d < 15 ? 0 : v * (d > 22 ? 1.45 : 1.05); c.wx = gx; c.wy = gy; }
    else if ((c.wt -= dt) <= 0) { c.wt = 0.22 + this.r() * 0.1; const w = this.way(c.x, c.y, gx, gy); c.wx = w[0]; c.wy = w[1]; }
    let a = Math.atan2(c.wy - c.y, c.wx - c.x);
    if (c.kind === 'duck' && !c.lead && bedGap(c.x, c.y) > 40) a += Math.sin(c.t * 1.7 + c.sway) * 0.75;
    if (c.kind === 'piglet' && gap > 40) a += Math.sin(c.t * 1.1 + c.sway) * 0.3;
    if (c.kind === 'hog') { // rolls straight for a second, then stops to look
      if (c.mode <= 0) { c.mode = 0.95; c.head = a; } c.mode -= dt; a = c.head;
      if (gap < 34) { a = Math.atan2(gy - c.y, gx - c.x); c.head = a; v *= 0.6; } else if (c.mode <= 0) c.wait = 0.45 + this.r() * 0.3;
    }
    if (c.kind === 'frog') { // sits, then leaps
      if (c.air > 0 || c.mode > 0) { c.mode -= dt; c.air = c.mode > 0 ? Math.sin((1 - c.mode / 0.4) * Math.PI) * 14 : 0; a = c.head; if (c.mode <= 0) { c.air = 0; c.wait = 0.35 + this.r() * 0.35; } }
      else { c.mode = 0.4; c.head = a + (this.r() - 0.5) * (gap > 60 ? 0.9 : 0); c.jump = Math.min(1, gap / (v * 0.4)); }
      v *= c.jump || 1;
    }
    const k = Math.min(1, dt * (c.kind === 'hog' || c.kind === 'frog' ? 18 : 6));
    c.vx += (Math.cos(a) * v - c.vx) * k; c.vy += (Math.sin(a) * v - c.vy) * k;
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (Math.abs(c.vx) > 7) c.flip = c.vx < 0;
    this.nudge(c);
  }
  // Reaching the bed sets off that side's sprinkler, once in each garden.
  nudge(c) {
    if (bedGap(c.x, c.y) > 9 || c.x < 0) return;
    const dx = (c.x - CX) / 76, dy = (c.y - CY) / 44, s = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : dy < 0 ? 2 : 3, q = this.rescue[s];
    if (q.state !== 'ready') return;
    q.state = 'on'; q.t = 0; this.sfx('splash'); this.sfx('power');
    for (const o of this.crit) { if (o.gone || !(o.up > 0)) continue; const x = o.x - q.x, y = o.y - q.y, d = Math.hypot(x, y); if (o === c || (d < 98 && x * Math.cos(q.a) + y * Math.sin(q.a) > d * 0.55)) { if (o.kind === 'hippo') this.scrub(o, o.max * 0.6, null); else this.wash(o, null); } }
  }
  trample(c, dt) {
    c.vx = c.vy = 0; c.stomp += dt; c.f.bump = (c.t * 1.6) % 0.3;
    if (c.stomp < Math.max(this.diff.speed < 0.7 ? 0.8 : 0.2, 1.74 - 0.092 * this.nth()) / (1 + 0.2 * (this.n - 1)) / Math.sqrt(this.diff.speed)) return;
    this.flatten(c.f); c.stomp = 0; c.wait = 0.4;
  }
  flatten(f) {
    if (!f.up) return;
    f.up = false; f.bump = 9; f.claim = 0; for (const c of this.crit) if (c.f === f) c.f = null;
    this.sfx('hit', 0.6); this.burst(f.x, f.y - 8, this.C().petals[f.k % 3], 6, 50);
    const left = this.flowers.filter((q) => q.up).length; if (left === 3) { this.sfx('warn'); }
  }
  // Mole: tunnels as a moving mound (nothing reaches it), shakes, pops up, looks round, digs on.
  tunnel(c, dt, fast, gx, gy, gap, idle) {
    if (c.mode === 0) { // digging or shaking
      if (c.wait > 0) return;
      if (gap > 6 && c.dug < 74) { const w = this.way(c.x, c.y, gx, gy), a = Math.atan2(w[1] - c.y, w[0] - c.x), v = KIND.mole.v * fast * dt; c.x += Math.cos(a) * Math.min(v, gap); c.y += Math.sin(a) * Math.min(v, gap); c.dug += v; if (c.dug >= 74 || gap - v <= 6) c.warn = 0.6; return; }
      if ((c.warn = (c.warn ?? 0.6) - dt) <= 0) { c.mode = 1; this.nudge(c); }
      return;
    }
    if (c.mode === 1) { // up it comes
      c.up = Math.min(1, c.up + dt * 4);
      if (c.up < 1) return;
      if (gap < 9 && !idle) { this.trample(c, dt); return; }
      c.sit = (c.sit || 0) + dt; if (c.sit > 1.9 / fast) { c.sit = 0; c.mode = 2; }
      return;
    }
    c.up = Math.max(0, c.up - dt * 4); if (c.up <= 0) { c.mode = 0; c.dug = 0; c.warn = 0.6; }
  }
  moveBoss(B, dt) {
    B.t += dt; if (B.hitT > 0 && (B.hitT -= dt) <= 0) B.hit = -1;
    if (B.clean) {
      // clean at last: it hops for joy and blows water all over itself
      const n = Math.floor(B.clean / 0.5); B.clean += dt; if (B.clean < 2.4 && Math.floor(B.clean / 0.5) > n) { this.sfx('bounce', 0.6); this.sfx('splash'); this.shake = 0.08; for (let k = 0; k < 3; k++) this.burst(B.x + (B.flip ? -1 : 1) * (56 - k * 30), B.y - 70 - (k % 2) * 22, k % 2 ? this.C().white : this.C().bubBig, 7, 120); }
      if (B.clean > 2.2) { B.x += B.s * 95 * dt; B.flip = B.s < 0; } this.placeParts(B); return; }
    const reach = BED.w / 2 + 44, far = Math.abs(B.x - CX) - reach;
    if (B.back > 0) { B.back -= dt; B.x += B.s * 60 * dt; }
    else if (far > 0) B.x -= B.s * Math.min(far, (far > 150 ? 46 : 15) * this.diff.speed * dt);
    else { B.stomp += dt; if (B.stomp > 2.6 / this.diff.speed) { B.stomp = 0; const f = this.flowers.filter((q) => q.up).sort((a, b) => Math.abs(a.x - B.x) - Math.abs(b.x - B.x))[0]; if (f) { this.flatten(f); this.shake = 0.18; this.sfx('smallboom'); } } }
    B.walk = far > 0 || B.back > 0 || B.stomp % 0.6 > 0.3;
    this.placeParts(B);
    if ((B.blob -= dt) <= 0) { B.blob = 2.6 / this.diff.speed; const p = this.r.pick(this.players); if (B.x > 20 && B.x < 620) this.fling(B.tg[4].x, B.tg[4].y - 20, p.x + this.r.range(-26, 26), p.y + this.r.range(-20, 20)); }
  }
  // A lump of mud through the air; its landing place shows first.
  fling(x, y, tx, ty) { if (this.blobs.length < 12) this.blobs.push({ x0: x, y0: y, tx: clamp(tx, 14, 626), ty: clamp(ty, 66, 350), k: 0, x, y }); }

  // ---------- flowers, stars, effects ----------
  garden(dt) {
    for (const f of this.flowers) { f.bump += dt; if (f.up && f.grow < 1) { const w = f.grow; f.grow = Math.min(1, f.grow + dt * 0.7); if (f.grow >= 1 || (w < 0.4 && f.grow >= 0.4)) f.bump = 0; } }
    for (const q of this.rescue) if (q.state === 'on' && (q.t += dt) > 1.2) q.state = 'used';
    const h = this.chest;
    if (!h) return;
    h.t += dt;
    if (h.open < 0) { if (h.t > 0.35 && !h.thud) { h.thud = true; this.sfx('smallboom'); this.shake = 0.1; } if (h.t > 1.25) { h.open = 0; this.sfx(h.prizes > 1 ? 'win' : 'coin'); } return; }
    h.open += dt;
    if (h.out < h.prizes && h.open > 0.1 + h.out * 0.16) {
      const ids = UPGRADES.filter((u) => this.players.some((p) => p.up[u] < 3)), extra = h.out % 2 === 1 || !ids.length || (h.prizes === 1 && this.wave % 2 === 0);
      const id = extra ? this.r.pick(['bloom', 'soap']) : this.r.pick(ids);
      this.gifts.push({ id, k: h.out, n: h.prizes, x: h.x, y: h.y - 20, t: 0 }); this.sfx('pick', pitch(h.out * 2)); h.out++;
    }
    if (h.open > 1.7 + h.prizes * 0.16 && !this.gifts.length) this.chest = null;
  }
  gift(q) {
    if (q.id === 'bloom') this.regrow(2);
    else if (q.id === 'soap') for (const p of this.players) p.soap = 1;
    else for (const p of this.players) { if (p.up[q.id] < 3) p.up[q.id]++; else p.soap = 1; }
    for (const p of this.players) { p.glow = 0.5; this.burst(p.x, p.y - 12, p.color, 6, 70); }
    this.sfx('power');
  }
  moveStars(dt) {
    for (const s of this.stars) {
      s.t += dt;
      if (!s.to) {
        s.x = clamp(s.x + s.vx * dt, 8, 632); s.y = clamp(s.y + s.vy * dt, 54, 352); s.vx *= 0.93; s.vy *= 0.93;
        if (s.t < 0.25 && !s.fly) continue;
        let bd = 1e9;
        for (const p of this.players) { const d = Math.hypot(p.x - s.x, p.y - 8 - s.y); if (d < bd && (s.fly || d < PULL[p.up.magnet])) { bd = d; s.to = p; } }
        if (s.to) { s.v = 60; }
        continue;
      }
      const p = s.to, dx = p.x - s.x, dy = p.y - 8 - s.y, d = Math.hypot(dx, dy) || 1;
      s.v = Math.min(620, s.v + 900 * dt); s.vx = (dx / d) * s.v; s.vy = (dy / d) * s.v;
      if (d < 9 + s.v * dt) { s.gone = true; this.gain(p, s.n); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    if (this.stars.some((s) => s.gone)) this.stars = this.stars.filter((s) => !s.gone);
  }
  gain(p, n) {
    this.xp += n; this.pulse = 0; p.soap = Math.min(1, p.soap + 0.006 * n);
    if (this.t - (this.starAt || -9) > 0.045) { this.starAt = this.t; this.sfx('pick', pitch(p.streak)); p.streak++; }
    p.streakT = 1.1;
  }
  effects(dt) {
    for (const q of this.pools) {
      q.t += dt; q.tick -= dt;
      if (q.tick <= 0) { q.tick = 0.25; for (const o of this.dirty) if (!o.gone && o.hp > 0 && !o.B && Math.hypot(o.x - q.x, (o.y - q.y) * 1.7) < q.r + 6) this.scrub(o, q.hit * 0.25 * this.suds(), q.p); }
    }
    for (const q of this.gusts) q.t += dt;
    for (const q of this.pops) q.k += dt / 0.35;
    for (const q of this.cans) q.t += dt;
    for (const q of this.warns) q.t -= dt;
    for (const q of this.splats) q.a -= dt / 4;
    for (const q of this.supers) {
      q.k += dt / q.slow; const r = q.R * (1 - (1 - Math.min(1, q.k)) ** 2);
      for (const o of this.dirty) if (!o.gone && o.hp > 0 && !q.done.has(o) && Math.hypot(o.x - q.x, o.y - o.r - q.y) < r + 8) { if (o.B && !q.p) continue; q.done.add(o); const d = Math.hypot(o.x - q.x, o.y - q.y) || 1; this.scrub(o, o.B ? q.hit * 0.5 : q.hit, q.p, ((o.x - q.x) / d) * 150, ((o.y - q.y) / d) * 150); }
    }
    for (const q of this.blobs) {
      q.k += dt / 0.95; q.x = q.x0 + (q.tx - q.x0) * q.k; q.y = q.y0 + (q.ty - q.y0) * q.k - Math.sin(q.k * Math.PI) * 46;
      if (q.k < 1) continue;
      this.splats.push({ x: q.tx, y: q.ty, r: 15, a: 1 }); this.sfx('splash');
      for (const p of this.players) if (!(p.inv > 0) && !(p.dash > 0) && Math.hypot(p.x - q.tx, (p.y - q.ty) * 1.4) < 17) this.tumble(p, p.x - q.tx, p.y - q.ty);
    }
    for (const q of this.happy) { q.t += dt; if (q.t > 0.8) q.x += (q.x < CX ? -1 : 1) * 140 * dt; }
    for (const q of this.gifts) { q.t += dt; if (q.t > 1.25) { this.gift(q); q.gone = true; } }
    for (const p of this.players) if (p.glow > 0) p.glow -= dt;
    this.pools = keep(this.pools, (q) => q.t < q.life); this.gusts = keep(this.gusts, (q) => q.t < 0.4); this.pops = keep(this.pops, (q) => q.k < 1); this.cans = keep(this.cans, (q) => q.t < 0.8);
    this.warns = keep(this.warns, (q) => q.t > 0); this.splats = keep(this.splats, (q) => q.a > 0); this.supers = keep(this.supers, (q) => q.k < 1); this.blobs = keep(this.blobs, (q) => q.k < 1);
    this.happy = keep(this.happy, (q) => q.x > -24 && q.x < 664); this.gifts = keep(this.gifts, (q) => !q.gone);
  }

  // ---------- the cards ----------
  levelUp() {
    this.xp -= this.need; this.xpLevel++; this.cool = 9;
    this.need = Math.max(Math.round(this.need * 1.12), 8, Math.round((this.waveStars || 8) * 0.85));
    this.sfx('power');
    const open = this.players.some((p) => UPGRADES.some((u) => p.up[u] < 3));
    if (!open) { // nothing left to learn: a soap party
      this.say('SOAP PARTY!', 1.2); this.sfx('win'); if (!this.versus) this.add(10 * this.level);
      for (const p of this.players) this.supers.push({ x: p.x, y: p.y - 8, k: 0, R: 260, p, color: p.color, hit: 60 * this.suds(), slow: 0.9, done: new Set() });
      return;
    }
    // each player's cards come up in the corner nearest to them, and no two sets touch
    const at = this.cardSpots();
    for (const p of this.players) {
      const list = UPGRADES.filter((u) => p.up[u] < 3), ids = [];
      if (this.xpLevel <= 3) { const strong = ['more', 'fast', 'duck', 'big'].filter((u) => list.includes(u)); if (strong.length) ids.push(this.r.pick(strong)); }
      while (ids.length < 3) { const rest = list.filter((u) => !ids.includes(u)); if (!rest.length) { ids.push('can'); continue; } ids.push(this.r.pick(rest)); }
      const j = this.r.int(0, 2); [ids[0], ids[j]] = [ids[j], ids[0]];
      p.card = { ids, have: ids.map((u) => p.up[u]), pick: 1, taken: false, hush: 0, x: at[p.i][0], y: at[p.i][1] };
    }
    this.cards = { t: PICK_T, age: 0, done: 0 };
  }
  cardSpots() {
    if (this.n === 1) { const p = this.players[0]; return [[clamp(p.x, 92, 548), p.y > 184 ? p.y - 94 : p.y + 52]]; }
    // each set may shift about in its half or quarter of the screen, to where it hides no hero
    const free = (x, y, y0, y1) => {
      let b = null, bd = 1e9; y = clamp(y, y0, y1);
      for (let X = x < CX ? 92 : 412, k = 0; k < 9; k++, X += 17) for (let Y = y0; Y <= y1; Y += 11) {
        const d = Math.hypot(X - x, Y - y) + 1000 * this.players.filter((p) => Math.abs(p.x - X) < 98 && p.y > Y - 42 && p.y < Y + 92).length;
        if (d < bd) { bd = d; b = [X, Y]; }
      }
      return b;
    };
    const side = [...this.players].sort((a, b) => a.x - b.x);
    const spots = this.n === 2 ? [free(150, side[0].y - 30, 84, 294), free(490, side[1].y - 30, 84, 294)] : [free(150, 92, 82, 126), free(490, 92, 82, 126), free(150, 268, 226, 294), free(490, 268, 226, 294)];
    let best = null, bd = 1e9;
    const go = (i, used, d) => { if (d >= bd) return; if (i === this.n) { bd = d; best = [...used]; return; } spots.forEach((s, k) => { if (used.includes(k)) return; used.push(k); go(i + 1, used, d + Math.hypot(this.players[i].x - s[0], this.players[i].y - s[1])); used.pop(); }); };
    go(0, [], 0);
    return best.map((k) => spots[k]);
  }
  choose(dt) {
    const K = this.cards; K.age += dt; K.t -= dt;
    for (const p of this.players) {
      const c = p.card, i = p.input;
      // somebody who was just pressing A to slide has to let go for a moment first, or the card would pick itself
      const calm = (c.hush > 0.25 && K.age > 0.7) || K.age > 1.8; c.hush = i.a ? 0 : c.hush + dt;
      if (c.taken || K.age < 0.3) continue;
      const d = i.leftP ? -1 : i.rightP ? 1 : 0;
      if (d) { c.pick = (c.pick + d + 3) % 3; if (!p.bot) this.sfx('blip', 1); }
      if ((i.ap && calm) || K.t <= 0) { c.taken = true; const u = c.ids[c.pick]; if (p.up[u] < 3) p.up[u]++; else this.regrow(4); this.sfx('coin'); p.glow = 0.5; }
    }
    if (this.players.every((p) => p.card.taken) && (K.done += dt) > 0.45) { this.cards = null; for (const p of this.players) { p.find = 1.6; p.inv = Math.max(p.inv, 0.6); p.dashT = Math.max(p.dashT, 0.15); } }
  }

  // ---------- drawing ----------
  C() { return colours(this.pal, this.stage); }
  draw(g) {
    const C = this.C(), t = this.t, still = this.cards;
    drawGarden(g, C, t);
    for (const q of this.pools) drawPuddle(g, C, q.x, q.y, q.r, q.t, Math.min(1, q.t * 5, (q.life - q.t) * 2));
    for (const q of this.splats) drawSplat(g, C, q.x, q.y, q.r, q.a);
    for (const q of this.warns) drawSplat(g, C, q.x, q.y, 9 + 3 * Math.sin(t * 12), Math.min(1, q.t * 2));
    for (const q of this.blobs) { g.alpha(0.5); g.ring(q.tx, q.ty, 14 * (1 - q.k) + 6, C.mudHi, 2); g.alpha(1); }
    drawBed(g, C);
    // everything that stands, from back to front
    const O = this.order; O.length = 0;
    for (const f of this.flowers) O.push(f); for (const c of this.crit) O.push(c); for (const q of this.rescue) O.push(q);
    if (this.boss && this.boss.x > -70 && this.boss.x < 710) O.push(this.boss); if (this.chest) O.push(this.chest);
    O.sort((a, b) => a.y - b.y);
    for (const o of O) {
      if (o.z === 'f') { FD.t = t; FD.up = o.up; FD.grow = Math.max(0, o.grow); FD.bump = o.bump; drawFlower(g, C, o.k, FD); }
      else if (o.z === 'c') { if (!o.climb) drawCritter(g, C, o); }
      else if (o.z === 'r') drawRescue(g, C, o.x, o.y, o.state, o.state === 'on' ? o.t : t, o.a, 98);
      else if (o.z === 'b') drawBoss(g, C, o.kind, o.x, o.y - (o.clean && o.clean < 2.5 ? Math.abs(Math.sin(o.clean * 6.283)) * 16 : 0), { parts: o.parts, t: o.t, flip: o.flip, walk: o.clean ? o.clean > 2.2 : o.walk, hit: o.hit, happy: !!o.clean });
      else { const fall = Math.max(0, 1 - o.t / 0.35); drawChest(g, C, o.x, o.y - fall * fall * 150, o.t, { open: o.open, prizes: o.prizes }); }
    }
    for (const q of this.happy) drawHappy(g, C, q.kind, q.x, q.y, q.t);
    for (const s of this.stars) { SD.fast = !!s.to; SD.vx = s.vx; SD.vy = s.vy; drawStar(g, C, s.x, s.y, s.t, SD); }
    for (const b of this.bubs) { BD.color = this.versus ? b.p.color : null; BD.wob = t - b.t; drawBubble(g, C, b.x, b.y, b.size, BD); }
    for (const q of this.pops) drawPop(g, C, q.x, q.y, q.k, q.r);
    for (const q of this.blobs) drawBlob(g, C, q.x, q.y, 6);
    for (const q of this.gusts) drawGust(g, C, q.x, q.y, q.a, q.t / 0.4, t);
    for (const q of this.cans) drawCan(g, C, q.x, q.y, q.t);
    if (still) { g.alpha(0.42); g.rect(0, this.TOP, 640, 338, C.black); g.alpha(1); }
    for (const p of [...this.players].sort((a, b) => a.y - b.y)) this.drawPlayer(g, C, p, t);
    for (const q of this.supers) drawSuper(g, C, q.x, q.y, Math.min(1, q.k), q.R, q.color);
    if (this.boss && !this.boss.clean) drawBossGauge(g, C, clamp(this.boss.x, 50, 590), this.boss.y - 98, this.boss.parts);
    for (const q of this.gifts) this.drawGift(g, C, q);
    drawLevelBar(g, C, this.xp / this.need, this.xpLevel, t, this.pulse);
    if (still) for (const p of this.players) {
      const c = p.card, k = Math.min(1, still.age / 0.18), y = c.y + (1 - k) * 20;
      drawCards(g, C, c.ids, c.x, y, { have: c.have, pick: c.pick, color: p.color, t, left: Math.max(0, still.t / PICK_T), taken: c.taken });
      if (!c.taken) { const s = NAMES[c.ids[c.pick]], w = s.length * 6.1 + 10; g.rect(c.x - w / 2, y + 44, w, 13, C.black); g.text(s, c.x, y + 46, { size: 10, color: C.white, align: 'center', bold: true }); }
    }
    const foam = this.phase === 'party' && !this.versus ? (this.pt - 5.8) * 2 : this.fade * 1.7; // a wash of foam between two gardens
    if (foam > 0) { g.alpha(Math.min(1, foam)); g.rect(0, this.TOP, 640, 338, C.foam); g.alpha(1); }
  }
  drawPlayer(g, C, p, t) {
    const q = p.q, n = DUCKS[p.up.duck], still = this.cards;
    if (n && !still) for (let k = 0; k < n; k++) { const a = p.spin + (k / n) * 6.283; drawDuckling(g, C, p.x + Math.cos(a) * 40, p.y - 8 + Math.sin(a) * 34, p.color, Math.sin(a) > 0); }
    if (p.dash > 0 && p.up.wave) drawDashWave(g, C, p.x + Math.cos(p.da) * 8, p.y - 8 + Math.sin(p.da) * 8, p.da, 1 - p.dash / 0.25, 22 + p.up.wave * 12);
    if (p.dizzy > 0 || !this.hidden(p) || still || p.find > 0) {
      q.x = p.x; q.y = p.y; q.dir = p.dir; q.walk = still ? 0 : p.walk; q.aim = p.shot < 0.6 ? p.aim : undefined; q.shot = p.shot; q.dizzy = p.dizzy; q.dash = p.dash > 0; q.soap = p.soap; q.t = t; q.sq = p.glow > 0 ? Math.abs(Math.sin(p.glow * 14)) : 0;
      drawHero(g, C, q);
    }
    if (still) return;
    if (p.rest > DOZE) for (let k = 0; k < 2; k++) { const u = (t * 0.7 + k * 0.5) % 1; g.text('z', p.x + 12 + u * 8, p.y - 28 - u * 16, { size: 10 + k * 3, color: C.white, bold: true }); }
    else if (p.find > 0 || (this.crit.length > 24 && (p.soap < 1 || p.bot))) drawFinder(g, C, p.x, p.y, p.color, t);
    else if (p.soap >= 1 && !p.bot) { const y = p.y - 38 + Math.sin(t * 6) * 2; g.circle(p.x, y, 8.5, C.black); g.circle(p.x, y, 7, Math.floor(t * 5) % 2 ? C.white : C.foam); g.text('B', p.x, y + 0.5, { size: 11, color: C.black, align: 'center', base: 'middle', bold: true }); }
  }
  // Chest prizes hang over the chest for a moment, then drop to the players.
  drawGift(g, C, q) {
    const u = Math.min(1, q.t * 5), x = clamp(q.x, 120, 520) + (q.k - (q.n - 1) / 2) * 46, y = q.y - 48 * u - (q.k % 2) * 8 + 14 * (1 - u);
    const put = (a, b, px) => { if (q.id === 'bloom') stamp(g, S.FLOWER_0, a, b, px * 2, C.flower[0], { foot: false }); else if (q.id === 'soap') stamp(g, S.BOTTLE, a, b, px * 2 - (px > 1 ? 0.5 : 0), C.thing, { foot: false }); else drawIcon(g, C, q.id, a, b, px); };
    if (q.t < 0.9) { g.circle(x, y, 23 * u, C.black); g.circle(x, y, 21 * u, C.panelHi); put(x, y, u < 1 ? 1 : 2); return; }
    const k = (q.t - 0.9) / 0.35;
    if (q.id === 'bloom') { put(x + (CX - x) * k, y + (CY - y) * k, 1); return; }
    for (const p of this.players) put(x + (p.x - x) * k, y + (p.y - 10 - y) * k, 1);
  }
}
const FD = { up: true, grow: 1, t: 0, bump: 9 }, SD = { fast: false, vx: 0, vy: 0 }, BD = { color: null, wob: 0 }; // reused every frame
const keep = (list, ok) => { for (const q of list) if (!ok(q)) return list.filter(ok); return list; };

// ---------- computer players ----------

// Good places to stand: two rings round the bed.
const POSTS = [];
for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; POSTS.push([CX + Math.cos(a) * 128, CY + Math.sin(a) * 88 + 6]); if (k % 2) POSTS.push([CX + Math.cos(a) * 215, CY + Math.sin(a) * 122 + 8]); }
const LIKES = { more: 10, fast: 9, big: 9, duck: 8, bounce: 7, sprink: 6, wave: 4, magnet: 3, boot: 4, fan: 4, can: 4 };

const def = {
  id: 'bubble-patrol',
  title: 'Bubble Patrol',
  genre: 'Garden bath time',
  blurb: 'Muddy critters waddle in to stomp on the flower bed. Your bubble blaster sprays by itself: run to where it is needed, wash them clean, scoop up the soap stars and pick stronger and stronger bath toys.',
  controls: 'Stick/arrows: run; the blaster aims and sprays by itself.  A: slide through critters.  B: big bubble burst when the ring at your feet is full.  Cards: stick and A.',
  versus: 'Everyone washes the same garden for 2 minutes. Whoever washes the last bit of mud off a critter gets it: 1 for most, 2 for a mole, 5 for a hippo or a part of the giant. Double points in the last 25 seconds. Most points wins.',
  versusShort: 'Wash the most critters in 2 minutes.',
  versusName: 'Clean-up contest',
  turns: true,
  icon: ['..XXX...', '.X...X..', 'X.o...X.', 'X.....X.', '.X...XXX', '..XXXX.X', '...X...X', '....XXX.'],
  // Bot: every half second or so it weighs the posts round the bed by the mud near each one (more if it is close
  // to the flowers), how far it is and where team-mates are going, and runs to the best. On the way it swoops for
  // stars and keeps out of the critters' way.
  bot(g, p, m, s) {
    if (g.cards) {
      const c = p.card, K = g.cards;
      if (m.deck !== c) { m.deck = c; m.wants = 0; let bv = -1; c.ids.forEach((u, k) => { const v = LIKES[u] + m.rnd() * (1 + 12 * (1 - s)); if (v > bv) { bv = v; m.wants = k; } }); m.at = 0.6 + m.rnd() * 0.5 + p.i * 0.12; }
      if (c.taken || K.age < m.at) return {};
      m.at = K.age + 0.22;
      return c.pick === m.wants ? { a: true, tap: true } : { x: m.wants < c.pick ? -1 : 1, tap: true };
    }
    if (p.dizzy > 0) return {};
    const dirt = g.dirty || [], mates = g.players.filter((q) => q !== p);
    let near = 0, close = 0, inBed = 0;
    for (const o of dirt) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < 118) near += o.B ? 2 : 1; if (d < 58) close++; if (bedGap(o.x, o.y) < 4) inBed++; }
    if (!(g.t < m.until) || m.tx == null) {
      m.until = g.t + 0.45 + (1 - s) * 0.7 + m.rnd() * 0.3;
      const home = [Math.PI, 0, Math.PI / 2, -Math.PI / 2][p.i];
      let best = null, bv = -1e9;
      for (const [x, y] of POSTS) {
        let v = 0;
        for (const o of dirt) { const d = Math.hypot(o.x - x, o.y - y); if (d > 135) continue; const b = bedGap(o.x, o.y); v += (o.B ? 1.6 : o.kind === 'hippo' ? 2.2 : 1) * (g.versus ? 1.4 : 1 + 1.8 * Math.max(0, 1 - b / 130) + (b < 3 ? 2 : 0)) * (1 - d / 200); if (d < 34) v -= 1.2 + 1.5 * s; }
        for (const q of g.stars) if (!q.to && Math.abs(q.x - x) < 60 && Math.abs(q.y - y) < 60) v += 0.4;
        for (const w of g.warns) if (Math.hypot(w.x - x, w.y - y) < 190) v += (g.versus ? 5 : 1.6) * s;
        // each one has a side of its own; nobody crowds a team-mate
        for (const q of mates) { const [qx, qy] = q.plan || [q.x, q.y], d = Math.min(Math.hypot(qx - x, qy - y), Math.hypot(q.x - x, q.y - y)); if (d < 170) v -= (g.versus ? 6 - 4 * s : 8) * (1 - d / 170) * (1 + v * 0.08); }
        v += (g.n > 1 && !g.versus ? 2 : 0) * Math.cos(Math.atan2(y - CY, x - CX) - home);
        v -= Math.hypot(x - p.x, y - p.y) * 0.012; if (m.tx === x && m.ty === y) v += 1;
        v += (m.rnd() - 0.5) * 9 * (1 - s) ** 2;
        if (v > bv) { bv = v; best = [x, y]; }
      }
      m.tx = best[0]; m.ty = best[1]; p.plan = best;
    }
    let gx = m.tx, gy = m.ty, there = Math.hypot(gx - p.x, gy - p.y);
    // stars: swoop for one that is near and has no critter on it
    let star = null, sd = there < 40 || !dirt.length ? 150 : 60 + 50 * s;
    for (const q of g.stars) if (!q.to) { let d = Math.hypot(q.x - p.x, q.y - 4 - p.y); if (m.star === q) d -= 30; if (d >= sd || mates.some((o) => Math.hypot(q.x - o.x, q.y - o.y) < Math.min(80, d + 14)) || dirt.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 26)) continue; sd = d; star = q; }
    m.star = star;
    if (star) { gx = star.x; gy = star.y + 6; there = 99; }
    // nothing to do at the post: walk a slow round there
    if (there < 16) { const a = g.t * 0.8 + p.i * 1.6; gx = m.tx + Math.cos(a) * 34; gy = m.ty + Math.sin(a) * 26; }
    const w = g.way(p.x, p.y, gx, gy), d = Math.hypot(w[0] - p.x, w[1] - p.y) || 1;
    let x = ((w[0] - p.x) / d) * Math.min(1, d / 14), y = ((w[1] - p.y) / d) * Math.min(1, d / 14);
    // keep an arm's length from mud and from team-mates
    const shy = 30 + 26 * s;
    if (!(p.inv > 0.3)) for (const o of dirt) { const ex = p.x - o.x, ey = p.y - o.y, e = Math.hypot(ex, ey) || 1, far = o.B ? 62 + o.r : shy + (o.r > 12 ? 14 : 0); if (e < far) { const f = (0.5 + 1.3 * s) * (1 - e / far); x += (ex / e) * f * 1.6; y += (ey / e) * f * 1.6; } }
    for (const o of mates) { const ex = p.x - o.x, ey = p.y - o.y, e = Math.hypot(ex, ey) || 1; if (e < 46) { const f = 1.3 * (1 - e / 46); x += (ex / e) * f + (p.i > o.i ? 0.05 : -0.05); y += (ey / e) * f; } }
    // steer smoothly
    const soft = 1 - Math.exp(-(g.t - (m.at2 || 0)) / (0.4 - 0.1 * s)); m.at2 = g.t; m.x = (m.x || 0) + (x - (m.x || 0)) * soft; m.y = (m.y || 0) + (y - (m.y || 0)) * soft;
    const len = Math.hypot(m.x, m.y), k = (len > 1 ? 1 / len : len > 0.18 ? 1 : 0) * Math.min(1, 0.55 + 0.6 * s); // (a clumsy one also dawdles)
    // slide through a crowd, or across the garden to help; burst when it is worth it
    m.full = p.soap >= 1 ? (m.full || g.t) : 0;
    const b = p.soap >= 1 && m.rnd() < 0.25 + 0.6 * s && (near >= (g.versus ? 4 : 6) || (near >= 3 && inBed >= 2) || (near >= 2 && g.t - m.full > 9));
    const a = p.dashT <= 0 && m.rnd() < 0.04 + 0.45 * s * s && (close >= (g.versus ? 2 : 3) || (there > 150 && inBed > 0 && !star));
    return { x: m.x * k, y: m.y * k, a, b };
  },
  Game: BubblePatrol,
};
BubblePatrol.bot = def.bot; // (the how-to clips drive players with it)
export default def;
