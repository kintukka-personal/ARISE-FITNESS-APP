/**
 * Who speaks, and what they say.
 *
 * Ryn Valcorde is the Association's instructor: a retired hunter who walks
 * new licences through their first Gates. He does not know the System
 * exists, so nothing he says may reference it. The System speaks in windows.
 */
import { RANK_LADDER, RANK_UP_POINTS } from '@/core/progression';
import type { Save } from '@/core/types';
import { opens } from '@/core/opens';
import { dayKey } from '@/core/util';
import { CONTRACTS_PER_DAY } from './contracts';
import { SLOTS } from './shadows';
import { HOLLOW_THRONE, PRACTICE_GATE } from './special';
import { arrival, change, counter, event, foe, gain, signed, tag, unlock } from '@/ui/system';

/** The hunter holds this rank or a higher one. A rank's window waits for the claim, not the level. */
const holds = (s: Save, key: string) => RANK_LADDER.findIndex((r) => r.key === s.hunter.rank) >= RANK_LADDER.findIndex((r) => r.key === key);
/** What a claimed rank pays, reported once, in the window that pays it. */
const RANK_POINTS = `Ability Points ${gain(signed(RANK_UP_POINTS))}`;

/**
 * The office, before the name: three lines, a tap each. The scan, the grade and the promise that it
 * never moves are all the story asks of it; everything else is taught where it happens.
 */
export const ASSESSMENT = [
  'Sit down. This takes four minutes, and three of them are paperwork.',
  'Your scan came back this morning. It’s faint. Barely over the line, but over it.',
  'E-Rank. The lowest we issue, and it’s fixed for life. I’ve watched people spend a fortune trying to change that.',
];

/** Valcorde asks for the name on the licence, after the assessment. */
export const NAME_PROMPT = 'What name goes on it? Spell it properly. The Association doesn’t do reprints.';

/** Valcorde on the Gates screen: one line, picked by how the hunter is doing. */
export const GATES_LINE = {
  carried: 'You were carried out of the last one, and it shows. Sleep it off, or drink something, before you pick the next.',
  tired: 'You’re running on empty. Your call, but I’d rest before the next one.',
  first: 'Pick something at your own grade, and take a party with you.',
  settled: 'Check your fatigue before every Gate. I still check mine.',
};

/** The handover, after the name: who he is, and that he goes in with them. The Arrival follows it, then the Practice Gate. */
export const HANDOVER = [
  'There. You’re a hunter, on paper. I’m Valcorde. I take every new licence through their first Gate myself. The grey kit on the counter’s yours.',
];

/**
 * What a fight teaches, a line at the moment it matters, each told once. The interface speaks: it names
 * the button and says what it does, and the Guide holds the numbers.
 */
export const FIGHT_COACH = {
  strike: 'Tap Strike, then tap again as the ring closes to hit harder.',
  guard: 'A heavy hit is coming at you. Guard to take less of it.',
  cover: 'A heavy hit is coming at an ally. Cover them to take it yourself.',
  break: 'It is gathering a heavy attack. Hit it until its bar breaks, and the attack is lost.',
  horde: 'A crowd of weak creatures. A skill that reaches several lands on twice as many of them.',
  skill: 'A skill is ready. It hits harder than Strike, then needs a few turns to return.',
} as const;
export type FightMoment = keyof typeof FIGHT_COACH;

/**
 * Valcorde's Association Quests. He hands them over one at a time, and pays for each when the hunter
 * reports back. `{Gate}`, `{creature}`, `{boss}` and `{need}` are filled from the job.
 */
export const ASSOC_FIRST = 'One more thing before you go. I hand out Association work, one job at a time. Do it, come back to me, and you get paid.';
export const ASSOC_BRIEF = {
  hunt: [
    'Headquarters counted the {creature} in {Gate} and didn’t like the number. Take {need} off it and come find me.',
    'Got a cull for you: {need} {creature}, out of {Gate}. Count them as you go.',
  ],
  clear: [
    '{Gate} has been open too long, and the Association’s sick of looking at it. Clear it, then report back.',
    'Simple one. Walk into {Gate}, walk out with it closed. I’ll be here.',
  ],
  boss: [
    'Something called {boss} is holding {Gate}. They want it dead, not wounded. Tell me when it’s done.',
    'A survey team came back from {Gate} two short. Whatever {boss} is, put it down.',
  ],
};
export const ASSOC_PAID = {
  paid: [
    'Good work. Headquarters pays its debts, mostly. Here.',
    'That’s that, then. Take this before someone in accounts notices.',
    'Clean job. I put in for a little extra on your behalf.',
  ],
  bare: [
    'Job done. No bonus this time; the budget’s thin. You learn more than you’re paid for anyway.',
    'Nothing extra on this one. Accounts call it training. So do I.',
  ],
  satchel: 'Here, have my old belt. It’ll carry one more flask than that thing you’ve got.',
  survey: 'This came off a survey team’s desk. It’ll show you what’s inside a Gate before you’re in it.',
};

export type WindowKind = 'system' | 'coach' | 'danger' | 'gold' | 'gates' | 'shadow';

/** The story's chapters, as Records groups them. A chapter is named there once its first beat has been heard. */
export const CHAPTERS = ['The Licence', 'A Faulty Scan', 'The One Before', 'Four Parties', 'The Hollow Throne'] as const;

export interface Beat {
  id: string;
  /** Its chapter, from 1 (`CHAPTERS`). */
  chapter: 1 | 2 | 3 | 4 | 5;
  /** What Records calls it. */
  name: string;
  when: (s: Save) => boolean;
  kind: WindowKind;
  title: string;
  /** A speaker not yet named goes by `title` (`???`) until the beat `id` names them, then by `name`. */
  named?: { id: string; name: string };
  lines: string[];
  center?: boolean;
  /** Told straight after the beat `follows` names, in the same sitting: an answer to it. */
  follows?: string;
  /** Told at once, whatever else is waiting: a moment that would be stale a Gate later. */
  now?: boolean;
  /** Something the hunter now has. It needs no window of its own: this line rides in the level-up's or the rank's, where there is one. */
  notice?: string;
  /** News too small for a window: told as a toast, in these words. */
  brief?: string;
}

/** The Hollow Throne cleared, `days` days ago or more. */
const throneFell = (s: Save, days: number) => s.log.some((e) => e.name === `${HOLLOW_THRONE.name}, cleared` && Date.parse(dayKey()) - Date.parse(e.day) >= days * 864e5);

/**
 * Story beats, in order. Each fires once, the first time its condition holds; after a Gate at most one takes
 * a window, and the rest wait for the next (`app/flow.ts`). Every one heard is kept in Records.
 */
export const BEATS: Beat[] = [
  // ---------------------------------------------------------------- 1. The Licence
  {
    id: 'gates_unlocked', chapter: 1, name: 'Gates', when: (s) => s.gates.cleared.includes(PRACTICE_GATE.id), kind: 'gates', title: 'Notification', center: true,
    lines: ['[A Gate has formed in your area.]', unlock('Gates')], notice: unlock('Gates'),
  },
  {
    // Told on the hunter's first visit to the Quests screen (it marks the day's quests seen), not the moment the Practice Gate closes.
    id: 'contracts_issued', chapter: 1, name: 'Daily Quests', when: (s) => opens(s, 'daily') && !!s.contracts.seen, kind: 'system', title: 'Notification', center: true,
    lines: [arrival('Daily Quests', true), counter('Daily Quests completed', 0, CONTRACTS_PER_DAY)], brief: 'Daily Quests have arrived.',
  },
  {
    id: 'forge_open', chapter: 1, name: 'The Forge', when: (s) => opens(s, 'forge'), kind: 'system', title: 'Notification', center: true,
    lines: ['[Blueprints can now be forged.]', unlock('Forge')], notice: unlock('Forge'),
  },
  {
    id: 'lv3', chapter: 1, name: 'Three Gates', when: (s) => s.gates.clears >= 3, kind: 'coach', title: 'Valcorde',
    lines: [
      'Three Gates, and you’re still walking. Good.',
      'Here’s what the Association’s leaflet leaves out. Most of the hunters I’ve lost at your grade went into one more Gate than they had in them. Know when to stop for the day.',
    ],
  },
  {
    id: 'exchange_open', chapter: 1, name: 'The Exchange', when: (s) => opens(s, 'exchange'), kind: 'coach', title: 'Valcorde',
    lines: [
      'You’ll have shards rattling about by now. The Exchange takes them off licensed hunters, so I’ve put your name on the door.',
      'Buy a flask before you buy anything that shines.',
    ],
  },
  {
    id: 'rift_open', chapter: 1, name: 'The Daily Rift', when: (s) => opens(s, 'rift'), kind: 'gates', title: 'Notification', center: true,
    lines: ['[A Rift has formed. It closes at midnight.]', unlock('Daily Rift')], notice: unlock('Daily Rift'),
  },
  {
    id: 'first_defeat', chapter: 1, name: 'Carried Out', when: (s) => s.gates.fails >= 1, kind: 'coach', title: 'Valcorde', now: true,
    lines: [
      'The party couldn’t hold. The ones still standing dragged you out.',
      'You’re on your feet, just. Nobody will stop you going back in like that. I would, if I could.',
      'I’ve been carried out too. More than once.',
    ],
  },
  {
    id: 'seven_unbroken', chapter: 1, name: 'Seven in a Row', when: (s) => s.gates.unbroken >= 7, kind: 'system', title: 'Notification', center: true,
    lines: ['[7 consecutive Gates cleared.]'], brief: '7 consecutive Gates cleared.',
  },
  {
    id: 'first_shadow', chapter: 1, name: 'The First Shadow', when: (s) => s.shadows.army.length >= 1, kind: 'shadow', title: 'Notification', center: true,
    lines: ['[A Shadow has joined your army.]', unlock('Shadows')], brief: 'Access granted: Shadows.',
  },

  // ---------------------------------------------------------------- 2. A Faulty Scan
  {
    id: 'rank_d', chapter: 2, name: 'D-Rank', when: (s) => holds(s, 'D'), kind: 'gold', title: 'Notification', center: true,
    lines: ['Reclassification approved.', `Rank: ${change('E', 'D')}`, RANK_POINTS, unlock('Class')],
  },
  {
    id: 'valcorde_regrade', chapter: 2, name: 'The Second Machine', when: (s) => holds(s, 'D'), follows: 'rank_d', kind: 'coach', title: 'Valcorde',
    lines: [
      'D-Rank. They ran your scan twice, then wheeled in a second machine.',
      'I told you a grade doesn’t move. I’ve said so to every new licence for years, and I believed it.',
      'So I’ve written it up as a faulty first scan. If the desk asks, you were always a D.',
    ],
  },
  {
    id: 'spire_open', chapter: 2, name: 'The Pale Spire', when: (s) => opens(s, 'spire'), kind: 'coach', title: 'Valcorde',
    lines: [
      'You’re ready to hear about the one that never closes.',
      'The Pale Spire. It opened over the old reservoir before I had a licence, and every boss that goes down inside opens another floor above it. I got as far as the thirties, once.',
      'It rearranges itself every Monday. The Association pays at the end of the week for how high you got.',
    ],
  },
  {
    id: 'valcorde_knee', chapter: 2, name: 'Stairs', when: (s) => s.gates.clears >= 12, kind: 'coach', title: 'Valcorde',
    lines: [
      'Give me a minute. Stairs.',
      'The knee? Old work. A Gate ran long. Ask me again when you’ve got a few more behind you.',
    ],
  },
  {
    id: 'monarch_whisper', chapter: 2, name: 'A Window, Not Its Own', when: (s) => s.hunter.level >= 15, kind: 'danger', title: '???', named: { id: 'monarch_named', name: 'The Hollow Monarch' },
    lines: [
      'The window flickers. The text is not in the System’s font.',
      '<em>“You are noisy for a small thing.”</em>',
      '<em>“Ten thousand of you have come up this way. I know the step each of them stopped on.”</em>',
      'The window closes itself.',
    ],
  },
  {
    id: 'seals_open', chapter: 2, name: 'Seals', when: (s) => opens(s, 'seals'), kind: 'gates', title: 'Notification', center: true,
    lines: ['[Gates can now be sealed.]', unlock('Seals')], notice: unlock('Seals'),
  },
  {
    id: 'rank_c', chapter: 2, name: 'C-Rank', when: (s) => holds(s, 'C'), kind: 'gold', title: 'Notification', center: true,
    lines: ['Reclassification approved.', `Rank: ${change('D', 'C')}`, RANK_POINTS],
  },
  {
    id: 'valcorde_grade', chapter: 2, name: 'His Grade', when: (s) => holds(s, 'C'), follows: 'rank_c', kind: 'coach', title: 'Valcorde',
    lines: [
      'C-Rank. That’s mine. A machine read it off me thirty years ago, and I’ve never met anyone who climbed into it.',
      'I’m not going to ask how you’re doing it. Whatever it is, keep it to yourself. People talk.',
    ],
  },
  {
    id: 'engraving_open', chapter: 2, name: 'Engraving', when: (s) => opens(s, 'engraving'), kind: 'system', title: 'Notification', center: true,
    lines: ['[Items can now be engraved.]', unlock('Engraving')], notice: unlock('Engraving'),
  },
  {
    id: 'valcorde_past', chapter: 2, name: 'Hour Six', when: (s) => s.hunter.level >= 25, kind: 'coach', title: 'Valcorde',
    lines: [
      'The knee, then. You’ve earned it.',
      'Twenty years ago I led ten hunters into a Gate posted as D-Rank. It wasn’t. I could’ve waited for the Association to look again. The pay was good and I was sure.',
      'At hour six I was the only one still moving. I carried three of them out.',
      'The healers offered that week, and most years since. I tell them to leave it how it is. It’s why I don’t lead raids anymore.',
    ],
  },
  {
    id: 'par_open', chapter: 2, name: 'Medals', when: (s) => opens(s, 'par'), kind: 'gates', title: 'Notification', center: true,
    lines: ['[Each clear will now be measured against par.]', unlock('Medals')], notice: unlock('Medals'),
  },

  // ---------------------------------------------------------------- 3. The One Before
  {
    id: 'rank_b', chapter: 3, name: 'B-Rank', when: (s) => holds(s, 'B'), kind: 'gold', title: 'Notification', center: true,
    lines: ['Reclassification approved.', `Rank: ${change('C', 'B')}`, RANK_POINTS],
  },
  {
    // The first candidate, told by the Monarch after the B-Rank window (the owner's call: it stood in that window as a
    // System record, and read as a hint that led nowhere). Valcorde gives them a name at Level 47 (`valcorde_dessa`).
    id: 'monarch_candidate', chapter: 3, name: 'The First It Chose', when: (s) => holds(s, 'B'), follows: 'rank_b', kind: 'danger', title: '???', named: { id: 'monarch_named', name: 'The Hollow Monarch' },
    lines: [
      '<em>“You were not the first it chose.”</em>',
      '<em>“There was another before you. The same window, the same word. Player. They read it, and they closed it.”</em>',
      '<em>“They are in here with me now. They do not speak much.”</em>',
      '<em>“You said yes. I want to see what that buys you.”</em>',
    ],
  },
  {
    id: 'red_open', chapter: 3, name: 'Red Gates', when: (s) => opens(s, 'red'), follows: 'rank_b', kind: 'gates', title: 'Notification', center: true,
    lines: ['[Gates can now be entered red.]', unlock('Red Gates')], notice: unlock('Red Gates'),
  },
  {
    id: 'temper_open', chapter: 3, name: 'Tempering', when: (s) => opens(s, 'temper'), kind: 'system', title: 'Notification', center: true,
    lines: ['[Perfect items can now be tempered.]', unlock('Temper')], notice: unlock('Temper'),
  },
  {
    id: 'monarch_named', chapter: 3, name: 'What It Is Made Of', when: (s) => s.hunter.level >= 42, kind: 'danger', title: 'The Hollow Monarch',
    lines: [
      '<em>“Do you know what I am made of?”</em>',
      '<em>“Hunters who stopped. A few at a Gate that frightened them. Most at one that did not.”</em>',
      '<em>“Every one of them is still in here with me.”</em>',
      '<em>“Keep climbing. I would rather eat something that fought.”</em>',
    ],
  },
  {
    id: 'valcorde_dessa', chapter: 3, name: 'Dessa Vorn', when: (s) => s.hunter.level >= 47 && s.story.includes('valcorde_past'), kind: 'coach', title: 'Valcorde',
    lines: [
      'One of the three I carried out was called Dessa Vorn. Nineteen, and already better than me.',
      'All the way to the surface she kept saying she’d been asked something in there, and she’d said no. I put it down to blood loss.',
      'She handed in her licence that week. A year later she walked into a Gate without one. I’ve still got the card.',
    ],
  },

  // ---------------------------------------------------------------- 4. Four Parties
  {
    id: 'rank_a', chapter: 4, name: 'A-Rank', when: (s) => holds(s, 'A'), kind: 'gold', title: 'Notification', center: true,
    lines: [
      'Reclassification approved.',
      `Rank: ${change('B', 'A')}`,
      RANK_POINTS,
      `Shadow slots: ${change(SLOTS.B, SLOTS.A)}`,
      '[A Gate of unprecedented density is forming.]',
      'Required rank: S',
    ],
  },
  {
    id: 'valcorde_a', chapter: 4, name: 'The One They Won’t Post', when: (s) => holds(s, 'A'), follows: 'rank_a', kind: 'coach', title: 'Valcorde',
    lines: [
      'A-Rank. There’s a guild captain downstairs who wants a word, and two more behind him. I said you were out.',
      'You could take the meeting. They’d feed you better than we do.',
      'Headquarters is watching a Gate it won’t post. Four parties so far. I’ve asked for the file.',
    ],
  },
  {
    id: 'monarch_dessa', chapter: 4, name: 'The Quiet One', when: (s) => s.hunter.level >= 56 && s.story.includes('valcorde_dessa'), kind: 'danger', title: 'The Hollow Monarch',
    lines: [
      '<em>“She came back, you know. A year late. She stood at my door and asked for the word again.”</em>',
      '<em>“It was never mine to give. I let her in.”</em>',
      '<em>“She is the quiet one.”</em>',
    ],
  },
  {
    id: 'valcorde_file', chapter: 4, name: 'The File', when: (s) => s.hunter.level >= 63, kind: 'coach', title: 'Valcorde',
    lines: [
      'The file came. Four parties, S-Rank, every one. Nobody walked out.',
      'The last of them got a message back from inside. One line. “It knows our names.”',
      'My job was to read you that and get a signature. You’ve heard it. I won’t pretend I want you in there.',
    ],
  },
  {
    id: 'rank_s', chapter: 4, name: 'S-Rank', when: (s) => holds(s, 'S'), kind: 'gold', title: 'Notification', center: true,
    lines: [
      'Reclassification approved.',
      `Rank: ${change('A', 'S')}`,
      RANK_POINTS,
      unlock('Ascension'),
      `${tag('The Hollow Throne')} has opened. It does not close at midnight.`,
      `You have received a message from ${tag('Ryn Valcorde')}.`,
      '“Do not go in tired. Go in with something left.”',
    ],
  },

  // ---------------------------------------------------------------- 5. The Hollow Throne
  {
    id: 'monarch_end', chapter: 5, name: 'What It Bought', when: (s) => s.gates.cleared.includes(HOLLOW_THRONE.id), kind: 'danger', title: 'The Hollow Monarch', now: true,
    lines: [
      '<em>“So that is what it buys.”</em>',
      '<em>“I was the first who stopped. The rest only came to sit with me.”</em>',
      '<em>“Leave the door open. She has been asking.”</em>',
      'The throne is empty.',
    ],
  },
  {
    // The Association's file on the Throne reads `Parties sent: 4. Parties returned: 0.` This is its last line.
    id: 'monarch_slain', chapter: 5, name: 'Parties Returned', when: (s) => s.gates.cleared.includes(HOLLOW_THRONE.id), follows: 'monarch_end', now: true, kind: 'gold', title: 'Notification', center: true,
    lines: [...event('defeated', foe('The Hollow Monarch')), counter('Parties sent', 5), `Parties returned: ${gain(1)}`],
  },
  {
    id: 'valcorde_dawn', chapter: 5, name: 'Dawn', when: (s) => s.gates.cleared.includes(HOLLOW_THRONE.id), follows: 'monarch_slain', now: true, kind: 'coach', title: 'Valcorde',
    lines: [
      'You were gone all night. Around dawn, people started coming out behind you. Eleven so far, and most of them think it’s still the year they went in.',
      'One asked for me by name. Dessa. She’s still nineteen.',
      'I rang the healers this morning. They’re doing the knee on Thursday.',
    ],
  },
  {
    id: 'valcorde_stairs', chapter: 5, name: 'The Stairs Again', when: (s) => s.story.includes('valcorde_dawn') && throneFell(s, 5), kind: 'coach', title: 'Valcorde',
    lines: [
      'Came up the stairs just now without stopping. The whole desk went quiet, so I went back down and did it again.',
      'Dessa wants her licence back. I’ve told her she’ll have to sit the four minutes like everyone else.',
    ],
  },
  {
    id: 'ascension_open', chapter: 5, name: 'Ascension', when: (s) => s.ascension.unlocked >= 1, kind: 'gold', title: 'Notification', center: true,
    lines: [unlock('Ascension 1'), counter('Ascension levels unlocked', 1)], notice: unlock('Ascension 1'),
  },
  {
    id: 'valcorde_chosen', chapter: 5, name: 'It Let Them Leave', when: (s) => s.ascension.sent.length >= 1, kind: 'coach', title: 'Valcorde',
    lines: [
      'There’s a survey team sitting in my office. Nothing wrong with their Gate on paper, and none of them will go back in.',
      'They say something in the last chamber looked them over and let them leave.',
      'I’ve given them the week off. You, I’m just telling.',
    ],
  },
  {
    // The System's first words to the hunter were `Player`. These are the last it has a rank for.
    id: 'sovereign', chapter: 5, name: 'Sovereign', when: (s) => holds(s, 'N'), kind: 'gold', title: 'Notification', center: true,
    lines: ['Reclassification approved.', `Rank: ${change('S', 'Sovereign')}`, RANK_POINTS, 'Further ranks: none.', 'Players to reach this rank: 1', '[Welcome, Sovereign.]'],
  },
  {
    id: 'valcorde_sovereign', chapter: 5, name: 'An Empty Box', when: (s) => holds(s, 'N'), follows: 'sovereign', kind: 'coach', title: 'Valcorde',
    lines: [
      'The machine wouldn’t print a grade. It left the box empty, so I’ve filed it empty.',
      'I’ve got new licences at nine. One scanned at E this morning, as faint as yours was.',
      'I tell them all the same thing about ranks. Come and stand at the back while I work out what to say instead.',
    ],
  },
];

/** The rank's own window, by the rank claimed. */
export const rankBeat = (key: string) => BEATS.find((b) => b.id === (key === 'N' ? 'sovereign' : `rank_${key.toLowerCase()}`));

/** The opening as Records keeps it: the office, then the System's first window. Neither is a beat; every hunter has heard both. */
export const OPENING: { id: string; name: string; kind: WindowKind; title: string; lines: string[] }[] = [
  { id: 'opening', name: 'Four Minutes', kind: 'coach', title: 'Valcorde', lines: [...ASSESSMENT, NAME_PROMPT, ...HANDOVER] },
  { id: 'player', name: 'Player', kind: 'system', title: 'Notification', lines: ['You have acquired the qualifications to be a <em>Player</em>. Will you accept?', 'Congratulations on becoming a <em>Player</em>.'] },
];
