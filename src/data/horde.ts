/**
 * Fodder and hordes (docs/DESIGN.md, "Hordes"): from the plans of `labyrinth7`, a Gate's fights are filled out with weak
 * creatures of lower grades beside the ones it always held, and a room or two is nothing else. One falls to about one
 * decent hit and strikes once a round, lightly; left standing, together, they add up. They have no habits, no
 * wind-ups and no special drops, and what a run pays by the creature (parts, a Shadow's XP, Familiarity, who can be
 * extracted) passes them by; they count as creatures defeated wherever a tally asks. Numbers here are rules; the
 * screens quote them.
 */
import type { Rank } from '@/core/types';

export const FODDER = {
  /** The most creatures a fight ever holds, everyone counted. */
  cap: 12,
  /** One's HP and one's hit, as shares of what the Gate's usual creature has; and its other stats beside that creature's. */
  hp: 0.12, atk: 0.4, body: 0.75,
  /** What one counts for against how many a skill, a throw or a blow reaches, where it reaches more than one. */
  place: 0.5,
  /** How many creatures an ordinary fight holds in all, from the foot of the first floor to the head of the last. */
  room: { E: [2, 3], D: [4, 5], C: [5, 7], B: [6, 9], A: [8, 11], S: [8, 12] } as Record<Rank, readonly [number, number]>,
  /** How many stand with a Gatekeeper or a boss, besides the one that always does. */
  guard: { E: 0, D: 0, C: 2, B: 2, A: 3, S: 4 } as Record<Rank, number>,
  /** The grades they come from. E-Rank has none below it: its own, at the same shares. */
  from: { E: ['E'], D: ['E'], C: ['D', 'E'], B: ['D'], A: ['D'], S: ['C', 'D'] } as Record<Rank, readonly Rank[]>,
  /** What a blessing or an engraving that heals as a foe is defeated gives for one, as a share. */
  mend: 0.25,
} as const;

export const HORDE = {
  /** How many a horde holds, its leader one of them. */
  size: { E: [4, 4], D: [6, 7], C: [8, 8], B: [9, 10], A: [10, 12], S: [10, 12] } as Record<Rank, readonly [number, number]>,
  /** From this grade, one waits on the road to the boss. Below it, a horde is only ever off the road. */
  road: 'D' as Rank,
  /** How often a Gate holds another off the road, and how often where one of `kin` lives there; and up a tower, how often a floor's fight is one. */
  more: 0.35, swarm: 0.8, tower: 0.15,
  /** The families that come in hordes. */
  kin: ['Goblinoid', 'Undead', 'Insectoid', 'Beast'] as readonly string[],
  /** One's HP and one's hit in a horde, beside fodder in any other fight: nothing else there is dangerous, so they are, the more so where a hunter has skills that reach a crowd. */
  hp: 2, atk: { E: 1, D: 1.6, C: 2.1, B: 2.1, A: 2.1, S: 2.1 } as Record<Rank, number>,
  /** How often a horde has a leader of the grade above it, and what it has beside the rest: HP, and its hit. */
  leader: { odds: 0.5, hp: 3, atk: 1.6 },
} as const;

/** Who comes with a family where it has too few weak creatures of its own. */
export const FODDER_NEAR: Record<string, readonly string[]> = {
  Undead: ['Beast'], Beast: ['Insectoid'], Goblinoid: ['Beast'], Orc: ['Goblinoid'], Insectoid: ['Beast'],
  Slime: ['Aquatic', 'Plant'], Plant: ['Insectoid'], Construct: ['Elemental', 'Goblinoid'], Elemental: ['Slime', 'Construct'],
  Humanoid: ['Undead'], Aquatic: ['Slime', 'Beast'], Giantkin: ['Goblinoid', 'Orc'], Demon: ['Humanoid', 'Undead'],
  Dragonkin: ['Beast'], Chimera: ['Beast'], Aberration: ['Undead'],
};

/** What a horde is called, by its family. */
export const HORDE_NAME: Record<string, string> = {
  Undead: 'Undead Horde', Beast: 'Beast Horde', Goblinoid: 'Goblin Horde', Orc: 'Orc Horde', Insectoid: 'Insect Swarm',
  Slime: 'Slime Swarm', Plant: 'Creeping Growth', Construct: 'Construct Horde', Elemental: 'Wisp Swarm', Humanoid: 'Cultist Mob',
  Aquatic: 'Marsh Horde', Giantkin: 'Giant Horde', Demon: 'Demon Horde', Dragonkin: 'Drake Horde', Chimera: 'Beast Horde', Aberration: 'Undead Horde',
};
