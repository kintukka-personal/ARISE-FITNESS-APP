# Every icon in the game

Written by `scripts/art/inventory.py`; change `scripts/art/icons.json` and run it, not this file. 500 icons.

What the hunter owns, fights, fields, uses or is paid is a picture; what only labels or sorts is flat white (`Sign`).
Pictures are laid in sheets in `src/assets/icons/` by `scripts/art/icons.py` and drawn by `Art` (`src/ui/art.tsx`); plain
signs are outlines in `src/ui/glyphdata.ts`, written by `scripts/art/glyphs.py`. `npm run screens` with `E2E_ICONS=<file>`
lists every icon on every screen it visits, with its size.

| Before | After |
| --- | --- |
| ![The icons before](icons/before.webp) | ![The icons after](icons/after.webp) |

The after sheet shows the labels painted, as they first were; the owner's call since is that a label is flat.

## Whose shapes they are

Most outlines are by the authors of [game-icons.net](https://game-icons.net), under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): Lorc, Delapouite, John Colburn, Felbrigg, John Redman, Carl Olsen,
Sbed, PriorBlue, Willdabeast, Viscious Speed, Lord Berandas, Irongamer, HeavenlyDog, Lucas, Faithtoken, Skoll, Andy Meneely,
Cathelineau, Kier Heyl, Aussiesim, Sparker, Zeromancer, Rihlsul, Quoting, Guard13007, DarkZaitzev, SpencerDub, GeneralAce135,
Zajkonur, Catsu, Starseeker, Pepijn Poolman, Pierre Leducq and Caro Asercion. ARISE changed them: sculpted in relief, coloured,
lit, joined and cut down. The plain signs are [Phosphor](https://phosphoricons.com)'s, under the MIT licence (© 2020-2024
Phosphor Icons). The goods, the plates, the wax, the medals and Ryn were made for ARISE. Settings credits the same two.

## Goods, materials and rewards

**Before:** Flat signs and simple bottles; a Health Potion and a Mana Potion were the same sign in two colours, every alloy the same ingot, XP the letters XP. **Now:** Replaced. Each is a thing of its own, sculpted and lit as the gear is.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `hp` | hp | sculpted: g-hp | blood |
| `mp` | mp | sculpted: g-mp | ice |
| `fatigue` | fatigue | sculpted: g-fatigue | venom |
| `revive` | revive | sculpted: g-revive | gold |
| `flash` | flash | sculpted: g-flash | gold |
| `cord` | cord | sculpted: g-cord | ice |
| `fireflask` | fireflask | sculpted: g-flask | fire |
| `survey` | survey | sculpted: g-survey | cyan |
| `alloy-E` | alloy E | sculpted: g-bar-E | steel |
| `alloy-D` | alloy D | sculpted: g-bar-D | cyan |
| `alloy-C` | alloy C | sculpted: g-bar-C | venom |
| `alloy-B` | alloy B | sculpted: g-bar-B | violet |
| `alloy-A` | alloy A | sculpted: g-bar-A | gold |
| `alloy-S` | alloy S | sculpted: g-bar-S | blood |
| `hide` | hide | sculpted: g-hide | leather |
| `bone` | bone | sculpted: g-bone | bone |
| `core` | core | sculpted: g-core | ice |
| `trophy` | trophy | sculpted: g-trophy | gold |
| `ember` | ember | sculpted: g-ember | fire |
| `shard` | shard | sculpted: g-shard | cyan |
| `shards` | shards | sculpted: g-shards | cyan |
| `xp` | xp | sculpted: g-xp | cyan |
| `blueprint` | blueprint | sculpted: g-blueprint | cyan |
| `essence` | essence | sculpted: g-essence | violet |
| `chest` | chest | sculpted: g-chest | gold |
| `chest-open` | chest open | sculpted: g-chest-open | gold |
| `vault` | vault | sculpted: g-vault | gold |
| `vault-open` | vault open | sculpted: g-vault-open | gold |
| `cache` | cache | sculpted: g-cache | violet |
| `token` | token | sculpted: g-token | gold |
| `stone-weapon` | stone weapon | sculpted: g-stone-w | steel |
| `stone-armour` | stone armour | sculpted: g-stone-a | steel |
| `stone-jewellery` | stone jewellery | sculpted: g-stone-j | steel |

## Creatures

**Before:** 110 creatures shared 46 flat outlines, so a Goblin Scout and a Goblin Warrior were one picture; one not met was that same outline blacked out, or a question mark. **Now:** Replaced. Each has a face of its own in its family’s colour, and one not met is a dark shape with a question burning in it: cyan for one of the pack, gold for a Gatekeeper, red for a boss.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `ENM-001` | Cracked Skeleton | broken-skull | bone |
| `ENM-002` | Graveyard Skeleton | skull-crossed-bones | bone |
| `ENM-003` | Bone Scrapper | bone-gnawer | bone |
| `ENM-004` | Rotting Ghoul | shambling-zombie | rot |
| `ENM-005` | Crypt Crawler | half-body-crawling | rot |
| `ENM-006` | Hollow Wraith | haunting | spectral |
| `ENM-007` | Dire Wolf | wolf-head | fur |
| `ENM-008` | Feral Hound | hound | leather |
| `ENM-009` | Cave Bat | evil-bat | dusk |
| `ENM-010` | Giant Rat | rat | leather |
| `ENM-011` | Razor Boar | boar-tusks | leather |
| `ENM-012` | Spineback Lizard | troglodyte | moss |
| `ENM-013` | Goblin Scavenger | goblin with swap-bag | goblin |
| `ENM-014` | Goblin Knifehand | goblin-head with plain-dagger | goblin |
| `ENM-015` | Goblin Slinger | goblin with slingshot | goblin |
| `ENM-016` | Goblin Trapper | goblin-head with wolf-trap | goblin |
| `ENM-017` | Goblin Sneak | bad-gnome | goblin |
| `ENM-018` | Goblin Torchbearer | goblin with torch | goblin |
| `ENM-019` | Cave Spider | masked-spider | dusk |
| `ENM-020` | Venom Beetle | scarab-beetle | venom |
| `ENM-021` | Tunnel Roach | flying-beetle | leather |
| `ENM-022` | Needle Wasp | wasp-sting | gold |
| `ENM-023` | Carrion Mite | tick | rot |
| `ENM-024` | Glow Moth | butterfly | spectral |
| `ENM-025` | Sewer Slime | slime | moss |
| `ENM-026` | Acid Slime | acid-blob | acid |
| `ENM-027` | Mist Slime | burst-blob | spectral |
| `ENM-028` | Thorn Creeper | curling-vines | moss |
| `ENM-029` | Sporeling | super-mushroom | rose |
| `ENM-030` | Rootling | deku-tree | leather |
| `ENM-031` | Clay Sentinel | golem-head | clay |
| `ENM-032` | Rustbound Drone | mecha-mask | rust |
| `ENM-033` | Bandit Lookout | bandit | leather |
| `ENM-034` | Dungeon Deserter | ninja-head | steel |
| `ENM-035` | Cave Snapper | croc-jaws | moss |
| `ENM-036` | Ember Wisp | fluffy-flame | fire |
| `ENM-037` | Armoured Skeleton | skull-shield | bone |
| `ENM-038` | Bone Archer | death-skull with pocket-bow | bone |
| `ENM-039` | Grave Ghoul | raise-zombie | rot |
| `ENM-040` | Plague Ghoul | poison-gas | acid |
| `ENM-041` | Mourning Wraith | spectre | spectral |
| `ENM-042` | Moonfang Wolf | wolf-howl | fur |
| `ENM-043` | Ironhide Boar | boar | steel |
| `ENM-044` | Cave Bear | bear-head | leather |
| `ENM-045` | Raptor Drake | ninja-velociraptor | moss |
| `ENM-046` | Bloodhorn Stag | deer-head | blood |
| `ENM-047` | Goblin Hexer | goblin-head with cursed-star | goblin |
| `ENM-048` | Goblin Brute | bully-minion | goblin |
| `ENM-049` | Goblin Bombardier | goblin with rolling-bomb | goblin |
| `ENM-050` | Orc Raider | orc-head | orc |
| `ENM-051` | Orc Axeman | orc-head with battered-axe | orc |
| `ENM-052` | Orc Shaman | orc-head with wizard-staff | orc |
| `ENM-053` | Brood Spider | spider-alt | dusk |
| `ENM-054` | Scythe Mantis | praying-mantis | moss |
| `ENM-055` | Armour Beetle | beetle-shell | steel |
| `ENM-056` | Blood Wasp | bee | blood |
| `ENM-057` | Corrosive Slime | gooey-daemon | acid |
| `ENM-058` | Mana Slime | gooey-molecule | ice |
| `ENM-059` | Vine Strangler | thorny-vine | moss |
| `ENM-060` | Fungal Brute | spotted-mushroom | rot |
| `ENM-061` | Stone Watcher | cyclops | clay |
| `ENM-062` | Cult Initiate | cowled | dusk |
| `ENM-063` | Marsh Lurker | fish-monster | moss |
| `ENM-064` | Frost Wisp | frozen-orb | ice |
| `ENM-065` | Skeleton Champion | dread-skull | bone |
| `ENM-066` | Ghoul Ravager | half-dead | rot |
| `ENM-067` | Wraith Stalker | floating-ghost | spectral |
| `ENM-068` | Crypt Revenant | black-knight-helm | steel |
| `ENM-069` | Orc Berserker | orc-head with crossed-axes | orc |
| `ENM-070` | Orc Warcaller | orc-head with hunting-horn | orc |
| `ENM-071` | Orc Beastmaster | orc-head with whip | orc |
| `ENM-072` | Ogre Hound | werewolf | leather |
| `ENM-073` | Thunder Ape | gorilla | dusk |
| `ENM-074` | Basilisk Juvenile | gecko | acid |
| `ENM-075` | Ogre | ogre | clay |
| `ENM-076` | Hill Troll | troll | moss |
| `ENM-077` | Young Minotaur | charging-bull | leather |
| `ENM-078` | Brood Matron | spider-face | dusk |
| `ENM-079` | Chitin Reaper | scorpion | rust |
| `ENM-080` | Rune Golem | rock-golem | ice |
| `ENM-081` | Lesser Demon | imp | demon |
| `ENM-082` | Blood Cultist | warlock-hood | blood |
| `ENM-083` | Elder Treant | evil-tree | leather |
| `ENM-084` | Mire Hydra | hydra | moss |
| `ENM-085` | Death Knight | brutal-helm | steel |
| `ENM-086` | Wraith Reaper | grim-reaper | spectral |
| `ENM-087` | Bone Colossus | animal-skull | bone |
| `ENM-088` | Demon Soldier | imp-laugh | demon |
| `ENM-089` | Demon Hound | anubis | demon |
| `ENM-090` | Abyssal Temptor | female-vampire | rose |
| `ENM-091` | Chimera | lion | gold |
| `ENM-092` | Manticore | griffin-symbol | rust |
| `ENM-093` | Minotaur Warden | minotaur | clay |
| `ENM-094` | Mountain Troll | swallower | steel |
| `ENM-095` | Wyvern | wyvern | fire |
| `ENM-096` | Obsidian Golem | ice-golem | dusk |
| `ENM-097` | Storm Djinn | djinn | ice |
| `ENM-098` | Void Inquisitor | robe | dusk |
| `ENM-099` | Lich | crowned-skull | spectral |
| `ENM-100` | Dread Revenant | overlord-helm | steel |
| `ENM-101` | Drake Lord | dragon-head | fire |
| `ENM-102` | Ancient Wyvern | drakkar-dragon | acid |
| `ENM-103` | Demon General | warlord-helmet | demon |
| `ENM-104` | Abyssal Duke | vampire-dracula | demon |
| `ENM-105` | Titan Berserker | barbarian | clay |
| `ENM-106` | Triune Chimera | double-dragon | gold |
| `ENM-107` | Ancient Dragon | spiked-dragon-head | gold |
| `ENM-108` | Demon Lord | daemon-skull | demon |
| `ENM-109` | Death Sovereign | diablo-skull | spectral |
| `ENM-110` | Eclipse Devourer | fangs-circle | void |
| `CHO-1` | One of the Chosen | third-eye | gold |
| `CHO-2` | One of the Chosen | direwolf | bone |
| `CHO-3` | One of the Chosen | iron-mask | steel |
| `CHO-4` | One of the Chosen | giant-squid | ice |
| `CHO-5` | One of the Chosen | ifrit | fire |
| `CHO-6` | One of the Chosen | alien-stare | void |
| `CHO-7` | One of the Chosen | ceremonial-mask | bone |
| `CHO-8` | One of the Chosen | visored-helm | steel |
| `CHO-9` | One of the Chosen | gargoyle | clay |
| `CHO-10` | One of the Chosen | eclipse-flare | void |
| `CHO-11` | One of the Chosen | old-king | gold |
| `CHO-12` | One of the Chosen | magic-portal | void |
| `unknown` | A creature not met | cowled | cyan |
| `unknown-elite` | A Gatekeeper not met | heavy-helm | gold |
| `unknown-boss` | A boss not met | daemon-skull | blood |

## Hunters

**Before:** Five near-identical busts told apart by a scratch; Ryn was a blue silhouette with two bars for eyes. **Now:** Replaced. A class is a silhouette, a hunter their metal, and Ryn has a face.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `you-STR` | you STR | spartan-helmet | you |
| `you-VIT` | you VIT | crested-helmet | you |
| `you-AGI` | you AGI | ninja-heroic-stance | you |
| `you-INT` | you INT | wizard-face | you |
| `you-PER` | you PER | archer | you |
| `ally-STR-0` | ally STR 0 | spartan-helmet | steel |
| `ally-STR-1` | ally STR 1 | spartan-helmet | bronze |
| `ally-STR-2` | ally STR 2 | spartan-helmet | moss |
| `ally-STR-3` | ally STR 3 | spartan-helmet | rust |
| `ally-STR-4` | ally STR 4 | spartan-helmet | dusk |
| `ally-VIT-0` | ally VIT 0 | crested-helmet | steel |
| `ally-VIT-1` | ally VIT 1 | crested-helmet | bronze |
| `ally-VIT-2` | ally VIT 2 | crested-helmet | moss |
| `ally-VIT-3` | ally VIT 3 | crested-helmet | rust |
| `ally-VIT-4` | ally VIT 4 | crested-helmet | dusk |
| `ally-AGI-0` | ally AGI 0 | ninja-heroic-stance | steel |
| `ally-AGI-1` | ally AGI 1 | ninja-heroic-stance | bronze |
| `ally-AGI-2` | ally AGI 2 | ninja-heroic-stance | moss |
| `ally-AGI-3` | ally AGI 3 | ninja-heroic-stance | rust |
| `ally-AGI-4` | ally AGI 4 | ninja-heroic-stance | dusk |
| `ally-INT-0` | ally INT 0 | wizard-face | steel |
| `ally-INT-1` | ally INT 1 | wizard-face | bronze |
| `ally-INT-2` | ally INT 2 | wizard-face | moss |
| `ally-INT-3` | ally INT 3 | wizard-face | rust |
| `ally-INT-4` | ally INT 4 | wizard-face | dusk |
| `ally-PER-0` | ally PER 0 | archer | steel |
| `ally-PER-1` | ally PER 1 | archer | bronze |
| `ally-PER-2` | ally PER 2 | archer | moss |
| `ally-PER-3` | ally PER 3 | archer | rust |
| `ally-PER-4` | ally PER 4 | archer | dusk |
| `ryn` | Ryn Valcorde | own | silver |

## Skills and orders

**Before:** Thin geometric signs in one colour; Challenge and the fight room shared one. **Now:** Replaced. One picture to a move, coloured by its Path.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `hammer` | Hammerblow | hammer-drop | blood |
| `claws` | Rend | claw-slashes | blood |
| `sunder` | Sundering Arc | crossed-slashes | blood |
| `skullsplit` | Skullsplitter | skull-crack | blood |
| `maw` | Dread Roar | shouting | blood |
| `burst` | Cataclysm | spiky-explosion | blood |
| `titanfall` | Titan's Fall | meteor-impact | blood |
| `buckler` | Shield Blow | shield-impact | rose |
| `charge` | Shoulder Charge | shield-bash | rose |
| `shieldwall` | Shieldwall | shield-echoes | rose |
| `mace` | Iron Retort | shield-reflect | rose |
| `challenge` | Challenge | screaming | rose |
| `advance` | Unyielding Advance | charging-bull | rose |
| `quake` | Earthshaker | quake-stomp | rose |
| `dagger` | Quick Cut | thrown-knife | venom |
| `venom` | Venom Edge | dripping-knife | venom |
| `bladestorm` | Bladestorm | spinning-blades | venom |
| `hamstring` | Hamstring | achilles-heel | venom |
| `smoke` | Smoke Veil | smoke-bomb | venom |
| `afterimage` | Afterimage | two-shadows | venom |
| `cuts` | Thousand Cuts | saber-slash | venom |
| `spark` | Mana Bolt | bolt-spell-cast | ice |
| `frost` | Frost Needle | ice-spear | ice |
| `hex` | Hex | cursed-star | ice |
| `lash` | Flame Lash | flame-tunnel | ice |
| `sprout` | Renewal | healing | ice |
| `mindbreak` | Mindbreak | brainstorm | ice |
| `starfall` | Starfall | burning-meteor | ice |
| `arrow` | Precise Shot | high-shot | gold |
| `pin` | Pinning Shot | arrow-flights | gold |
| `weakpoint` | Weak Point | bullseye | gold |
| `scatter` | Scatter Shot | arrow-cluster | gold |
| `marks` | Hunter's Mark | hunter-eyes | gold |
| `sight` | Killing Sight | target-arrows | gold |
| `axe` | Execution | guillotine | gold |
| `strike` | strike | sword-wound | steel |
| `guard` | guard | vibrating-shield | gold |
| `cover` | cover | surrounded-shield | cyan |
| `forward` | forward | upgrade | cyan |
| `backward` | backward | upgrade | cyan |
| `auto` | auto | clockwork | cyan |
| `allout` | allout | mighty-force | gold |
| `challenge` | Challenge | screaming | rose |
| `foeBlade` | foeBlade | sword-slice | blood |
| `foeMagic` | foeMagic | magic-swirl | violet |
| `bolt` | bolt | power-lightning | gold |

## Passives and blessings

**Before:** None. A passive was a star or a crown, and a blessing wore its Path’s stat, so nine blessings looked alike. **Now:** New: every one has its own. A blessing is painted, a passive flat, but for the few a move borrows.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `pv-bloodthirst` | Bloodthirst | vampire-dracula | blood |
| `pv-rallying-wall` | Rallying Wall | rally-the-troops | rose |
| `pv-flurry` | Flurry | sword-array | venom |
| `pv-not-there` | Not There | invisible | venom |
| `pv-overflow` | Overflow | water-splash | ice |
| `pv-cull` | Cull | reaper-scythe | gold |
| `bn-rend` | Rending Strike | claw-slashes | blood |
| `bn-butcher` | Butcher’s Edge | meat-cleaver | blood |
| `bn-shatter` | Shatter | shattered-glass | blood |
| `bn-sunder` | Sunder | cracked-saber | blood |
| `bn-sweep` | Wide Swing | wind-slap | blood |
| `bn-feast` | Blood Feast | blood | blood |
| `bn-rush` | Bloodrush | running-ninja | blood |
| `bn-brutal` | Brutal Guard | spiked-armor | blood |
| `bn-iron` | Iron Skin | breastplate | rose |
| `bn-last` | Last Bastion | castle | rose |
| `bn-breath` | Second Breath | lungs | rose |
| `bn-aegis` | Aegis | aura | rose |
| `bn-wall` | Shield Wall | dragon-shield | rose |
| `bn-rebuke` | Rebuke | shield-reflect | rose |
| `bn-banner` | Bannerman | flying-flag | rose |
| `bn-warden` | Warden | guards | rose |
| `bn-quick` | Quickdraw | fast-arrow | venom |
| `bn-twin` | Twin Fangs | crossed-sabres | venom |
| `bn-vein` | Open Vein | drop | venom |
| `bn-after` | Afterimage | dodging | venom |
| `bn-riposte` | Riposte | sword-tie | venom |
| `bn-gale` | Gale Step | wind-hole | venom |
| `bn-sidestep` | Sidestep | dodge | venom |
| `bn-hexfire` | Hexfire | fire-ring | ice |
| `bn-linger` | Lingering Dark | moon | ice |
| `bn-wither` | Wither | dead-wood | ice |
| `bn-kindle` | Kindling | match-tip | ice |
| `bn-contagion` | Contagion | virus | ice |
| `bn-siphon` | Siphon | life-tap | ice |
| `bn-doom` | Doom | death-note | ice |
| `bn-ritual` | Ritual Flask | cauldron | ice |
| `bn-spotter` | Spotter | spyglass | gold |
| `bn-deadshot` | Dead Shot | archery-target | gold |
| `bn-read` | Read the Blow | eye-shield | gold |
| `bn-killshot` | Killing Shot | broken-heart | gold |
| `bn-weak` | Weak Point | targeted | gold |
| `bn-expose` | Expose | cracked-mask | gold |
| `bn-overwatch` | Overwatch | watchtower | gold |
| `bn-forewarn` | Forewarned | ringing-bell | gold |
| `bn-harvest` | Red Harvest | grain | blood |
| `bn-unbroken` | Unbreakable | diamond-hard | rose |
| `bn-cuts` | Thousand Cuts | spinning-blades | venom |
| `bn-sun` | Black Sun | eclipse | ice |
| `bn-gaze` | Killing Gaze | evil-eyes | gold |
| `bn-jugg` | Juggernaut | bull | blood |
| `bn-storm` | Bloodstorm | lightning-storm | blood |
| `bn-hemo` | Hemorrhage | bloody-stash | blood |
| `bn-head` | Headhunter | decapitation | blood |
| `bn-grudge` | Grudge | punch | rose |
| `bn-thornward` | Ward of Thorns | thorny-vine | rose |
| `bn-vigil` | Vigil | candle-flame | rose |
| `bn-spell` | Spellblade | magic-axe | venom |
| `bn-snap` | Snapshot | bow-arrow | venom |
| `bn-deep` | Deep Cuts | bloody-sword | venom |
| `bn-eye` | Evil Eye | all-seeing-eye | ice |
| `pv-blood-up` | Blood Up | heart-drop | flat, its line’s |
| `pv-scarred-hide` | Scarred Hide | scar-wound | flat, its line’s |
| `pv-immovable-guard` | Immovable Guard | stone-wall | flat, its line’s |
| `pv-rampage` | Rampage | bull-horns | flat, its line’s |
| `pv-undying-rage` | Undying Rage | burning-skull | flat, its line’s |
| `pv-deep-reserves` | Deep Reserves | health-increase | flat, its line’s |
| `pv-spiked-guard` | Spiked Guard | spiked-shield | flat, its line’s |
| `pv-stone-footing` | Stone Footing | foot-trip | flat, its line’s |
| `pv-last-word` | Last Word | oppression | flat, its line’s |
| `pv-unbroken` | Unbroken | armor-upgrade | flat, its line’s |
| `pv-light-step` | Light Step | feather | flat, its line’s |
| `pv-ambush` | Ambush | hidden | flat, its line’s |
| `pv-hunter-s-read` | Hunter S Read | spy | flat, its line’s |
| `pv-bladework` | Bladework | sword-spin | flat, its line’s |
| `pv-warded-mind` | Warded Mind | psychic-waves | flat, its line’s |
| `pv-lingering-curse` | Lingering Curse | cursed-star | flat, its line’s |
| `pv-field-command` | Field Command | hand-of-god | flat, its line’s |
| `pv-unravel` | Unravel | ragged-wound | flat, its line’s |
| `pv-soul-anchor` | Soul Anchor | anchor | flat, its line’s |
| `pv-killer-instinct` | Killer Instinct | wolf-head | flat, its line’s |
| `pv-patient-eye` | Patient Eye | hourglass | flat, its line’s |
| `pv-true-sight` | True Sight | third-eye | flat, its line’s |
| `pv-deadeye` | Deadeye | headshot | flat, its line’s |
| `pv-lethal-precision` | Lethal Precision | crosshair | flat, its line’s |
| `pv-foresight` | Foresight | crystal-ball | flat, its line’s |

## Habits and statuses

**Before:** Readable shapes, all in the one rose or the one grey. **Now:** Replaced, and flat: a label, told by its shape and coloured only as help or harm.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `hb-shield` | shield | guarded-tower | flat, its line’s |
| `hb-rally` | rally | hunting-horn | flat, its line’s |
| `hb-channel` | channel | magic-swirl | flat, its line’s |
| `hb-enrage` | enrage | enrage | flat, its line’s |
| `hb-mark` | mark | death-zone | flat, its line’s |
| `hb-pickoff` | pickoff | broken-heart | flat, its line’s |
| `hb-aloft` | aloft | feathered-wing | flat, its line’s |
| `hb-virulent` | virulent | gooey-molecule | flat, its line’s |
| `hb-undying` | undying | ankh | flat, its line’s |
| `hb-frenzy` | frenzy | fangs | flat, its line’s |
| `hb-bloodlust` | bloodlust | bloody-sword | flat, its line’s |
| `hb-regrowth` | regrowth | oak-leaf | flat, its line’s |
| `hb-hardened` | hardened | stone-block | flat, its line’s |
| `hb-backlash` | backlash | spiked-shell | flat, its line’s |
| `hb-secondwind` | secondwind | glass-heart | flat, its line’s |
| `hb-windup` | windup | charged-arrow | flat, its line’s |
| `st-Bleeding` | Bleeding | droplets | flat, its line’s |
| `st-Poisoned` | Poisoned | poison-bottle | flat, its line’s |
| `st-Burning` | Burning | small-fire | flat, its line’s |
| `st-Staggered` | Staggered | cracked-shield | flat, its line’s |
| `st-Cursed` | Cursed | cursed-star | flat, its line’s |
| `st-Marked` | Marked | crosshair | flat, its line’s |
| `st-Rooted` | Rooted | tree-roots | flat, its line’s |
| `st-Corroded` | Corroded | acid | flat, its line’s |
| `st-Stunned` | Stunned | knocked-out-stars | flat, its line’s |
| `st-Weakened` | Weakened | shattered-sword | flat, its line’s |
| `st-Chilled` | Chilled | snowflake-1 | flat, its line’s |
| `st-Rallied` | Rallied | hunting-horn | flat, its line’s |
| `st-Veiled` | Veiled | domino-mask | flat, its line’s |
| `st-Guarded` | Guarded | shield | flat, its line’s |
| `st-Emboldened` | Emboldened | muscle-up | flat, its line’s |
| `st-Enraged` | Enraged | angry-eyes | flat, its line’s |
| `st-Broken` | Broken | broken-shield | flat, its line’s |
| `st-Shielded` | Shielded | guarded-tower | flat, its line’s |
| `st-Covered` | Covered | surrounded-shield | flat, its line’s |

## Rooms and what is in them

**Before:** Flat signs at 18 pixels. **Now:** Replaced, and drawn twice as large on the plan.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `gates` | gates | magic-portal | orange |
| `spire` | spire | stone-tower | bone |
| `rift` | rift | vortex | cyan |
| `roomFight` | roomFight | crossed-swords | steel |
| `roomHorde` | roomHorde | minions | venom |
| `roomKeeper` | roomKeeper | heavy-helm | gold |
| `roomBoss` | roomBoss | daemon-skull | blood |
| `roomRest` | roomRest | campfire | fire |
| `roomCache` | roomCache | locked-chest | gold |
| `roomShrine` | roomShrine | crystal-shrine | violet |
| `roomEntrance` | roomEntrance | dungeon-gate | cyan |
| `roomVault` | roomVault | strongbox | gold |
| `landmark` | landmark | ancient-columns | bone |
| `font` | font | water-fountain | cyan |
| `stairsDown` | stairsDown | stairs | steel |
| `stairsUp` | stairsUp | stairs | steel |
| `event` | event | uncertainty | cyan |
| `unknown` | unknown | uncertainty | steel |
| `red` | red | skull-shield | blood |
| `roomTrap` | roomTrap | wolf-trap | blood |
| `trapPlate` | trapPlate | mantrap | blood |
| `trapTripwire` | trapTripwire | tripwire | blood |
| `trapPit` | trapPit | sinking-trap | blood |
| `trapArrows` | trapArrows | striking-arrows | blood |
| `trapCeiling` | trapCeiling | falling-rocks | blood |
| `trapFlood` | trapFlood | wave-crest | ice |
| `trapBlades` | trapBlades | circular-sawblade | blood |
| `trapNet` | trapNet | fishing-net | blood |
| `trapBoulder` | trapBoulder | boulder-dash | blood |
| `trapGlyph` | trapGlyph | pentacle | violet |
| `trapRunes` | trapRunes | rune-stone | violet |
| `trapHaze` | trapHaze | poison-gas | venom |

## Families

**Before:** Hairline drawings that blurred at 16 pixels. **Now:** Replaced by solid ones, flat.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `fam-Undead` | Undead | death-skull | flat, its line’s |
| `fam-Beast` | Beast | paw | flat, its line’s |
| `fam-Goblinoid` | Goblinoid | goblin-head | flat, its line’s |
| `fam-Orc` | Orc | orc-head | flat, its line’s |
| `fam-Plant` | Plant | evil-tree | flat, its line’s |
| `fam-Insectoid` | Insectoid | scarab-beetle | flat, its line’s |
| `fam-Slime` | Slime | slime | flat, its line’s |
| `fam-Construct` | Construct | golem-head | flat, its line’s |
| `fam-Humanoid` | Humanoid | cowled | flat, its line’s |
| `fam-Aquatic` | Aquatic | fish-monster | flat, its line’s |
| `fam-Elemental` | Elemental | fluffy-flame | flat, its line’s |
| `fam-Giantkin` | Giantkin | ogre | flat, its line’s |
| `fam-Demon` | Demon | devil-mask | flat, its line’s |
| `fam-Dragonkin` | Dragonkin | dragon-head | flat, its line’s |
| `fam-Chimera` | Chimera | griffin-symbol | flat, its line’s |
| `fam-Aberration` | Aberration | fangs-circle | flat, its line’s |

## Stats and vitals

**Before:** Flat, one colour. **Now:** Replaced. A stat is painted, in the colour its Path’s skills share; HP, MP and Fatigue are flat beside their bars.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `fist` | STR | fist | blood |
| `heart` | VIT | heart-plus | rose |
| `dash` | AGI | sprint | venom |
| `brain` | INT | brain | ice |
| `eye` | PER | eye-target | gold |
| `hp` | HP | hearts | blood |
| `mp` | MP | water-drop | ice |

## Gear slots

**Before:** Rough outlines. **Now:** Replaced. The gear itself keeps its sculpted pictures.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `Weapon` | Weapon | relic-blade | steel |
| `Off-Hand` | Off-Hand | magic-shield | steel |
| `Head` | Head | visored-helm | steel |
| `Chest` | Chest | chest-armor | steel |
| `Hands` | Hands | gauntlet | steel |
| `Legs` | Legs | leg-armor | steel |
| `Feet` | Feet | metal-boot | steel |
| `Amulet` | Amulet | gem-necklace | steel |
| `Ring` | Ring | diamond-ring | steel |

## Grades, Seals, medals and Feats

**Before:** A line-drawn plate; one wax disc with a small sign; three medals told apart by tint. **Now:** Replaced. Struck steel, pressed wax, milled metal.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `rank-E` | rank E | own: plate, own: frameE, own: runeE | plate, steel, steel |
| `rank-D` | rank D | own: plate, own: frameD, own: runeD | plate, cyan, cyan |
| `rank-C` | rank C | own: plate, own: frameC, own: runeC | plate, venom, venom |
| `rank-B` | rank B | own: plate, own: frameB, own: runeB | plate, violet, violet |
| `rank-A` | rank A | own: plate, own: frameA, own: runeA | plate, gold, gold |
| `rank-S` | rank S | own: plate, own: frameS, own: runeS | plate, blood, blood |
| `rank-N` | rank N | own: plate, own: frameN, own: runeN | plate, white, white |
| `seal-swollen` | seal swollen | own: wax, own: waxring, hearts | wax, wax, waxmark |
| `seal-lightless` | seal lightless | own: wax, own: waxring, campfire | wax, wax, waxmark |
| `seal-shorthanded` | seal shorthanded | own: wax, own: waxring, three-friends | wax, wax, waxmark |
| `seal-wardens` | seal wardens | own: wax, own: waxring, heavy-helm | wax, wax, waxmark |
| `seal-dry` | seal dry | own: wax, own: waxring, round-bottom-flask | wax, wax, waxmark |
| `seal-alone` | seal alone | own: wax, own: waxring, daemon-skull | wax, wax, waxmark |
| `seal-heavier` | seal heavier | own: wax, own: waxring, queen-crown | wax, wax, waxmark |
| `seal-any` | seal any | own: wax, own: waxring, own: key | wax, wax, waxmark |
| `medal-bronze` | medal bronze | own: coin, own: coinring, stopwatch | bronze, bronze, bronze |
| `medal-silver` | medal silver | own: coin, own: coinring, stopwatch | steel, steel, steel |
| `medal-gold` | medal gold | own: coin, own: coinring, stopwatch | gold, gold, gold |
| `feat` | feat | own: star | gold |

## Everything else painted

**Before:** Flat signs. **Now:** Replaced.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `bag` | bag | knapsack | leather |
| `blueprint` | blueprint | armor-blueprint | cyan |
| `bone` | bone | crossed-bones | bone |
| `book` | book | spell-book | cyan |
| `cord` | cord | bolas | leather |
| `core` | core | gems | ice |
| `crossed` | crossed | sword-clash | gold |
| `crown` | crown | queen-crown | gold |
| `ember` | ember | small-fire | fire |
| `engrave` | engrave | rune-stone | violet |
| `fireflask` | fireflask | fire-bottle | fire |
| `flash` | flash | flash-grenade | gold |
| `forge` | forge | anvil-impact | fire |
| `hide` | hide | animal-hide | leather |
| `ingot` | ingot | metal-bar | steel |
| `orders` | orders | rally-the-troops | gold |
| `potion` | potion | heart-bottle | blood |
| `power` | power | crossed-swords | steel |
| `quest` | quest | scroll-unfurled | cyan |
| `satchel` | satchel | knapsack | leather |
| `shadows` | shadows | hooded-figure | violet |
| `shadowsBack` | shadowsBack | backup | violet |
| `shield` | shield | checked-shield | steel |
| `skull` | skull | death-skull | bone |
| `steps` | steps | footsteps | bone |
| `survey` | survey | treasure-map | cyan |
| `timer` | timer | stopwatch | gold |
| `trophy` | trophy | trophy-cup | gold |

## Plain signs

**Before:** Drawn by hand, of uneven weight. **Now:** Replaced by one family. These stay plain on purpose: they stand beside words and take the colour of the line.

| Icon | Stands for | Shape | Colour |
| --- | --- | --- | --- |
| `profile` | profile | user-fill | its line’s |
| `lock` | lock | lock-fill | its line’s |
| `unlock` | unlock | lock-open-fill | its line’s |
| `info` | info | info-fill | its line’s |
| `cog` | cog | gear-six-fill | its line’s |
| `chart` | chart | chart-bar-fill | its line’s |
| `cert` | cert | certificate-fill | its line’s |
| `roster` | roster | users-three-fill | its line’s |
| `help` | help | question-fill | its line’s |
| `close` | close | x-bold | its line’s |
| `plus` | plus | plus-bold | its line’s |
| `minus` | minus | minus-bold | its line’s |
| `check` | check | check-bold | its line’s |
| `swap` | swap | arrows-left-right-bold | its line’s |
| `trash` | trash | trash-fill | its line’s |
| `edit` | edit | pencil-simple-fill | its line’s |
| `star` | star | star-fill | its line’s |
| `ffwd` | ffwd | fast-forward-fill | its line’s |
| `chevron` | chevron | caret-right-bold | its line’s |
| `back` | back | arrow-left-bold | its line’s |
| `exit` | exit | sign-out-bold | its line’s |
| `recall` | recall | arrow-u-up-left-bold | its line’s |
| `grip` | grip | dots-six-vertical-bold | its line’s |
| `warn` | warn | warning-fill | its line’s |
| `grid` | grid | squares-four-fill | its line’s |
| `list` | list | list-bullets-bold | its line’s |
| `up` | up | arrow-fat-lines-up-fill | its line’s |
| `down` | down | arrow-fat-lines-down-fill | its line’s |
| `search` | search | magnifying-glass-bold | its line’s |
| `timer` | timer | timer-fill | its line’s |
| `eye` | eye | eye-fill | its line’s |
| `potion` | potion | flask-fill | its line’s |
| `skull` | skull | skull-fill | its line’s |
