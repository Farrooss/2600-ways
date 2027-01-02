// The game list, in hub order. GPL-3.0-or-later.
import vineRunners from './vine-runners.js';
import fireflyHedge from './firefly-hedge.js';
import fuelRiver from './fuel-river.js';
import descentWave from './descent-wave.js';
import skyguard from './skyguard.js';
import driftField from './drift-field.js';
import ironYard from './iron-yard.js';
import fuseCatch from './fuse-catch.js';
import fourWalls from './four-walls.js';
import shaftRescue from './shaft-rescue.js';
import mazeDash from './maze-dash.js';
import floeBuilder from './floe-builder.js';
import jungleStrike from './jungle-strike.js';
import brickRain from './brick-rain.js';
import apexGP from './apex-gp.js';
import nightDrive from './night-drive.js';
import crossingRush from './crossing-rush.js';
import voltMaze from './volt-maze.js';
import rinkRally from './rink-rally.js';
import hiveBreaker from './hive-breaker.js';
import squidDive from './squid-dive.js';

// Every game, in hub order.
export const ALL_GAMES = [
  vineRunners, fireflyHedge, fuelRiver, descentWave, skyguard,
  driftField, ironYard, fuseCatch, fourWalls, shaftRescue,
  mazeDash, floeBuilder, jungleStrike, brickRain, apexGP,
  nightDrive, crossingRush, voltMaze, rinkRally, hiveBreaker,
  squidDive,
];
// Archived games: older games that are no longer updated. They stay playable from the ARCHIVE
// button on the game list, but leave the main list, the title screen and the screensaver. The
// owner's rule (2027-01-02): the main list always shows exactly 20 games; extra games go here, the least
// tested, played and worked-on first (the order is in dev/BUILDING.md "Archive").
export const ARCHIVED_IDS = ['shaft-rescue'];
export const ARCHIVED = ALL_GAMES.filter((d) => ARCHIVED_IDS.includes(d.id));
export const GAMES = ALL_GAMES.filter((d) => !ARCHIVED_IDS.includes(d.id));
