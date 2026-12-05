// Firefly Hedge II — four gardens, a berry-carrying beetle and sharper spiders. GPL-3.0-or-later.
import { HedgeGame, hedgeBot } from './firefly-hedge.js';

class HedgeTwo extends HedgeGame {
  constructor(s) { super(s, 2); }
}

export default {
  id: 'firefly-hedge-2',
  title: 'Firefly Hedge II',
  genre: 'Maze chase II',
  blurb: 'Back to the night garden, and it has grown: four different hedge mazes, two of them with a pair of side tunnels. A beetle wanders through carrying a berry; catch it before it leaves. The spiders come out sooner and hunt without rest.',
  controls: 'Stick/arrows: fly (you turn at the next opening, so press early).  Catch the beetle for its berry.  Side tunnels lead round to the other edge.',
  turns: true,
  icon: ['bbbbbbbb', 'b.c..c.b', 'b.bb.b.b', 'b..yy.ob', 'b.bb.b.b', 'bc.rrr.b', 'b..r.r.b', 'bbbbbbbb'],
  bot: hedgeBot,
  Game: HedgeTwo,
};
