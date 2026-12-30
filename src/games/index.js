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
import potholeParty from './pothole-party.js';
import leafLeapers from './leaf-leapers.js';
import lawnLoop from './lawn-loop.js';
import jellyJumble from './jelly-jumble.js';
import lanternBay from './lantern-bay.js';
import bubblePatrol from './bubble-patrol.js';
import sundownSlide from './sundown-slide.js';
import highFiveGarden from './high-five-garden.js';

// Every game, in hub order.
export const ALL_GAMES = [
  vineRunners, fireflyHedge, fuelRiver, descentWave, skyguard,
  driftField, ironYard, fuseCatch, fourWalls, shaftRescue,
  mazeDash, floeBuilder, jungleStrike, brickRain, apexGP,
  nightDrive, crossingRush, voltMaze, rinkRally, hiveBreaker,
  squidDive, potholeParty, leafLeapers, lawnLoop,
  jellyJumble, lanternBay, bubblePatrol, sundownSlide,
  highFiveGarden,
];
// Archived games: older games that are no longer updated. They stay playable from the ARCHIVE
// button on the game list, but leave the main list, the title screen and the screensaver. The
// owner's rule (2026-12-22): when there are more than 20 games, the ones they like least go here.
// 2026-12-24: Skyguard and Fuel River (the two shortest games in the simulations) and Vine Runners (one
// fixed run, no computer players) made room for Pothole Party, Leaf Leapers and Lawn Loop.
export const ARCHIVED_IDS = ['shaft-rescue', 'skyguard', 'fuel-river', 'vine-runners'];
export const ARCHIVED = ALL_GAMES.filter((d) => ARCHIVED_IDS.includes(d.id));
export const GAMES = ALL_GAMES.filter((d) => !ARCHIVED_IDS.includes(d.id));
