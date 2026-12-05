// Firefly Hedge II — four gardens, a berry-carrying beetle and sharper spiders. GPL-3.0-or-later.
import { HedgeGame, hedgeBot } from './firefly-hedge.js';

class HedgeTwo extends HedgeGame {
  constructor(s) { super(s, 2); }
}

export default {
  id: 'firefly-hedge-2',
  title: 'Firefly Hedge II',
  genre: 'Maze chase II',
  blurb: 'The garden fights back. Every garden is a new maze, with thorn gates that open and close and tunnels that wrap top to bottom. Spiders change how they hunt each time they leave the web and spin sticky webs on the paths. A beetle runs from you, dropping seeds. Between gardens, a story unfolds.',
  controls: 'Stick/arrows: fly (you turn at the next opening, so press early).  Thorn gates open and close.  Webs slow you; moonlight melts them.  A skips a story scene.',
  turns: true,
  icon: ['bbbbbbbb', 'b.c..c.b', 'b.bb.b.b', 'b..yy.ob', 'b.bb.b.b', 'bc.rrr.b', 'b..r.r.b', 'bbbbbbbb'],
  bot: hedgeBot,
  Game: HedgeTwo,
};
