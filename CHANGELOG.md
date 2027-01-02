# Changelog

## 1.47.1

### Fixed

- **The Mook Pack's guns come loaded.** 168 of its 228 ranged weapons were empty, over half on mooks with no ammo at all to put in
  them. Every one now has rounds in it, the ammo they came from fitted, and spares:
  - a mook's own special ammo where it has some (the spares its stat block prints stay whole), else Basic of the gun's
    kind with two magazines spare. Guns whose card refuses Basic get what it asks for;
  - shotguns load Slugs, with Shells aboard where the stat block prints a Shell's damage. Launchers get Armor-Piercing
    and one reload;
  - drones carry what their Item Compendium entry gives them, from a Griffin's 60 Armor-Piercing to a Moth's acid paintballs;
  - a grenade that's the GM's choice is an Armor-Piercing one until you load your pick.

  Mooks already in your world stay as they are: drag in a fresh one.
- **Full Borg: switching bodies goes by the rules.** Going back into a body used before costs no Humanity and caps it at the
  maximum they had in it, where it charged the whole package again. See Full Borg's changelog.
- **The README** is right about tile actions, deeds and rivals, who renames a journal entry, who edits relationships,
  Lifestyle requests, a Headquarters' *New month*, and the known limits.

## 1.47.0

### Added

- **Today's forecast.** Each in-game morning a calendar with weather posts a card with the day's weather: sky, temperature, and any
  strange weather until the next morning. It goes out when the clock passes the calendar's **morning report** hour, 06:00 unless you
  change it. A calendar that doesn't follow the clock posts when its date changes.
- **Time skips share a card.** When several days go by at once (a time skip, downtime, a macro), one card lists them, with today marked. It
  lists the last 14 days and sums up those before them in a line.
- **Who forecast cards are for,** per calendar: everyone (a public card) or the calendar's players (a whisper).
- **Post today's forecast** from the calendar's forecast strip. API: `postTodayForecast()`, `postWeatherSpan()`.

### Changed

- **Forecast cards are public by default,** on calendars you already have too. They were whispered to the calendar's players when it had
  any. Pick *This calendar's players* in a calendar's Weather window to keep that.
- **The weekly forecast's card** goes out with the morning report, just before today's, not at midnight. A skip over several forecast
  days still posts only the latest, without the days already gone by.
- *Keep weather planned five weeks ahead* also fills in the days a long skip jumps over (up to the 120 days Neon Hub keeps); they stayed blank.

## 1.46.7

### Fixed

- **Hub buttons answer on any canvas layer.** They used to light up and click only while the Token layer was selected, so a
  player with Measured Templates (or any other tool) picked got nothing. They now work on every layer, on hub scenes and
  home screens, whether or not the scene is the active one. A GM on the Tiles layer still selects tiles, to edit the hub.

## 1.46.6

### Fixed

Found live testing every module on a GM and a player client.

- **Neon Journal no longer lists Sequencer's storage journal** ("sequencerDatabase"): other modules' plumbing entries stay out of the list.

## 1.46.5

### Fixed

Found running the player checks live with two clients.

- **Neon Journal rows show their page count** when another module has a Handlebars helper called `sub` (Night City Messenger does); they showed "NaN".

## 1.46.4

### Fixed

Every window, button and request was gone over as a player at an online table uses it.

- **Only a Headquarters' crew spends for it.** With "players see every HQ" on, anyone could ask to spend another crew's HQ IP and split
  the bill across their wallets. The GM's prompt now says what a request costs in eurobucks and who pays, and the log names the player
  who asked. A player taken off the crew no longer keeps the open window, and gets or loses the Headquarters button at once.
- **A Headquarters' linked scene or character** opens only for players it's shared with. A hidden NET Architecture could be viewed.
- **An entry shown to players** in the Neon Journal keeps the pages with a permission of their own hidden. Showing one page shows that
  page. When the journal is closed, the entry is shut again.
- **A character who changes hands** brings their journal: the new owner is offered it, and the GM's client gives them access.
- **Lifestyle requests** take items on sale, not one off a character's sheet with its own price or loan terms. The GM sees the cost.
- **The Neon Clock** moves a day at most at a player's request.
- **No GM online:** hub buttons that can't run, and votes on a time skip or downtime, now say so. A vehicle's upgrades and the weapon
  taken off its mount are still counted when its owner changes them.
- **With Street Cred shared across the crew,** Style Check no longer shows another character's eurobucks, and Recognize and Facedown
  are only on your own character. A rival's log no longer names a hidden faction. A player's mutual relationship no longer overwrites
  how another player's character feels.
- **A player who owns one character but has none assigned** gets that character in companion windows, living screens and Role buttons.
- Only the GM can open windows on other people's screens, post the forecast or mount a free weapon from the module's API.
- With an assistant GM online, calendars are moved to characters once, and two GMs answering the same mount menu give one weapon.

## 1.46.3

### Fixed

The weapons, armor, cyberware, attachments and ammunition of the 2070 Item Compendium were checked against their cards, and now do
in Cyberpunk RED what the cards say. So do the copies on the Mook Pack, the vehicles and Full Borg's bodies.

- **Melee weapons halve armor.** 56 melee weapons and 17 cyberweapons ignored none of it. The Cynosure Crowbar and the Hypurr-Hammer
  still don't halve it: their cards say so. The Aka-Ashi, EMG-70, Mono-Paw and Mono-Wakizashi ignore armor under the SP on their cards.
- **Shotgun Shells deal shell damage.** A shell deals 3d6, whatever the gun's slugs deal. The guns whose cards give their shells other
  dice use those: 5d6 for the Ba Xing Chong; 4d6 for the Mauler, Zhuo, Hydra, Order, Sovereign and nine more. A Shotgun Rechamber adds
  its 1d6. A mook's shotgun deals the shell damage its stat block prints.
- **Dice that drop their lowest drop it.** 17 weapons, such as the Kolac (7d6, drop the lowest 2), rolled all their dice and kept them.
- **5s that count as 6s for a Critical Injury do**, on 13 weapons and on Explosive Ammunition. Explosive Ammunition and the five
  weapons that take −2 to every attack now take it on the roll.
- **Armor has its class's upgrade slots**, not 3 each: 53 pieces changed. Four pieces have the Armor Penalty on their card.
- **Armor that is one suit is one item:** the Bodyweight Suit, Tactical Smart Armor, Bunker Gear, Lotos Netsuit and Hydrosubsidium
  Diving Suit cover body and head. Eleven helmets the book doesn't sell are gone.
- **Variants match their cards:** quality, magazine, Autofire, range table and what they load, on weapons such as the Amstaff, Mauler,
  Chesapeake, Foxhound, Chupacabra and Rocket-Slinger.
- **Ammunition:** the Laser Grenade deals 4d6, the Ouchie and Mega Ouchie ModBalls 2d6 and 3d6, and several rounds ablate what
  their text says. Harpoon, Hypo and Improved Smart arrows are sold one at a time, at the price on the card. The ModBall Construction
  Kit is gear. The Supercharger costs 1,000eb; it had no price.
- The AudioVox, the Banshee Microphone and the Electric Guitar add to the right Play Instrument Skill, and the Techscanner for an arm
  adds its +2 to the Tech Skills.

**Copies already in a world keep their old numbers.** To refresh one, delete it from the sheet, drag in a fresh copy from the
compendium, and load it and fit its attachments again. For a mook or a vehicle, drag in a fresh one. Shotguns already on a sheet are
the exception: their shells deal the right damage without it.

### Added

- **Battery Pack**, ammunition for the Microwaver and the Shrieker, which load nothing else now: 8 shots for 50eb. Mooks and vehicles
  with either gun carry one, loaded. A spent pack recharges in an hour: set its amount back to 8.

### Changed

- **The Mook Pack has no painted art any more.** All 174 mooks, drones and Team Members have Foundry's default portrait and
  token. Their names, sizes, stats and gear are unchanged, and so is the art of the vehicles, power armor and cyberpets.
- **Mooks already in a world lose their picture.** The image files are gone from the module, so a mook you imported or hired
  before, and its tokens on your scenes, show a broken image: pick another picture for it, or drag in a fresh one.

### For developers

- `tools/gen/data/mook_art.json` gives a mook its own portrait and token, from `assets/art/mooks-own/`; the README's "The Mook
  Pack's own art" says how. It's empty for now. `tools/gen/mook_art.py` applies it without rebuilding the pack from the book.
- `tools/gen/mook_prompts.py` and the mooks' art briefs are gone.
- `tools/gen/as_written.py` holds the corrections to the items: the generators apply it, and on its own it fixes the packs as they are.
- `scripts/items/as-written.js` reads two weapon flags Cyberpunk RED has no field for: `shellDamage` ("4d6") and `attackPenalty` (−2).
- A test checks that every file under `assets/` that the packs, scripts, templates and styles name exists.

## 1.46.2

An audit of Neon Hub and Full Borg against Foundry 13.351, Cyberpunk RED 0.93.3 and Monk's Active Tile Triggers 13.06 before the
first live table. Checked with unit tests and against those versions' own code.

### Fixed

- **Opening a window for the first time no longer throws an error.** Headquarters, Lifestyle settings, Street Cred, Role Perks, Style
  Check, Downtime, the journal editors and Full Borg's Go Metal asked Foundry to bring a window forward before it was drawn. A new
  Headquarters now opens on its Setup tab, as it should.
- **"Activate the scene" on a hub button or a Start button works when a player clicks it.** Only that player was taken there, and
  the scene stayed inactive. Hub pages already built need one rebuild, and a Start button needs its setup saved again.
- **Shotguns that only load shells deal damage.** The Techtronika ST-53 Grom, Dezerter and Guts deal 4d6, the Arasaka JKE-8 Musashi
  and DAS-16 Blazar 3d6; all five had 0, and took slugs. Chaos starts at 3d6 and 20 rounds, as its card says, and the ModBall Gun
  loads ModBalls. Guns that only fire Autofire still show no damage of their own: their cards give none. Copies already in a world
  keep their old numbers: drag in fresh ones.
- **Three therapies and Immunoblockers** no longer log a validation error when the Lifestyle (2070s) compendium reads them. Their
  usage was one the system refuses; it read them as "toggled", which is what they now say.
- **A player can't sign a request as the GM.** The module took the sender's name from the message itself; it now takes it from
  Foundry's server.
- A screamsheet with a very long headline reaches Night City Messenger's inboxes: its subject is cut to what it accepts.

### For developers

- `npm run check` flags a listener that could cancel one of Foundry's stoppable hooks by accident, and an item usage the system
  refuses. Three listeners on `canvasReady` were tidied for it; none of them was stopping anything.

## 1.46.1

A wider choice for an empty weapon mount, and the Nokota Condor fixed. Checked with unit tests; untested at a live table.

- **A Vehicle Heavy Weapon Mount comes with any Heavy Weapons gun.** The menu for an empty mount now also lists every gun
  fired with the Heavy Weapons Skill (32 more, under "Other Heavy Weapons"), after the ones whose cards name the mount. The
  Iconics are left out: they are one of a kind. It is still free, once a mount.
- **Nokota Condor** is a rocket launcher that takes rockets. It was set up as a sniper rifle taking rifle rounds; it keeps
  the Sniper Rifle range table its card gives it. A Condor already in a world keeps its old setup: drag in a fresh one.

## 1.46.0

Weapon mounts come with their weapon: mounted already where the vehicle names it, picked from a menu where it doesn't. Checked with
unit tests; untested at a live table.

### Added

- **A menu for an empty Vehicle Heavy Weapon Mount.** The mount comes with one heavy weapon free, so the GM picks it: it's mounted,
  loaded, with a magazine's worth aboard, and nobody pays. It lists the weapons whose card says they can come with a mount (the
  Mk. 31 HMG, EMG-70 Railgun and M-156E Laramie first) and the ones made for a vehicle mount, like the Twin-Linked Autocannons. It
  used to list every two-handed gun, and no vehicle-only ones.
- **It opens when the GM opens the vehicle's sheet, and now when a mount is fitted in play**, by anyone. It asks once for each
  mount: leaving it empty or closing the menu is an answer. **Pick the mount's free weapon**, in the sheet's header menu, opens it
  again. Once that weapon has been taken off the vehicle, the next one isn't free.
- The mount can still hold any two-handed ranged weapon: put one that isn't on the list on a seat yourself.

### Changed

- **Ten more vehicles come with the weapons they name**, loaded, with a magazine's worth more aboard: Arasaka Kujira Supercarrier (two
  VMAT Multi-Launchers, two Twin-Linked Autocannons), Barghest Combat-Zep (twelve VMATs), Dayton Sky Queen (two EMG-70 Railguns),
  MaxTac Surveyor (M-179E Achilles and Basilisk-Stinger Launcher, with their attachments), Militech Basilisk (Military) (MIL-40L
  Autocannon), Militech Behemoth MT-3 (Mk. 31 HMG), Militech Mayhem (Mk. 31 HMG with Upsized Power), Militech Missile Carrier (two
  VMATs), NCPD Riot Walker (Modern Assault Weapon) and Zetatech Surveyor (Basilisk-Stinger Launcher). They're on the Gunner's seat,
  else the co-pilot's, else the driver's.
- With no Gunner's seat, and no passenger who can fire, a picked weapon goes on the driver's seat, where it can be fired.
- A Dual Weapon Mount counts as the second of two mounts, not two more.
- Without a vehicle sheet module, the GM isn't asked about mounts.

### Fixed

- **United Armaments Modern Assault Weapon (MAW)** is a grenade launcher and takes grenades. It was set up as an SMG.
- A VMAT Multi-Launcher is only ever loaded with Improved Smart Rockets, as its card says.

Copies already in a world keep their old fit. An old copy of a vehicle above with an empty mount gets the new menu the next time the
GM opens it, with the weapons its model names listed first (without their attachments). If its mount was left empty on purpose
before, use the header menu. Or drag in a fresh one. As before, don't add upgrades to an old copy, by hand or with
`api.items.refitRides()`.

## 1.45.4

Mini-Swarm Launchers on the vehicles that list one, and the Rayfield Wygar at SP 16. Checked with unit tests; untested at a live
table.

### Changed

- **Six vehicles come with their Mini-Swarm Launcher mounted**: Archer Quartz 'Sidewinder', Mahir Supron 'Barghest', Mahir Supron
  'Trailbruiser', Militech Basilisk (Militech-Internal), Militech Hellhound and Thorton Galena 'Locust'. It's on the Gunner's
  seat, loaded with 8 Armor-Piercing rockets, with 8 more aboard, so the GM is no longer asked what goes on the mount. Vehicles
  whose mount is still empty, like the Thorton Colby "Vaquero", ask as before.
- **The Militech-internal Basilisk also has its Twin-Linked Autocannons** on its other mount: 250 Basic rifle rounds loaded, 250
  more aboard. It has no Gunner's seat, so both guns are on the driver's.
- **Rayfield Wygar: SP 16**, not 15: Armored Chassis 13, its "+1 SP" Tech Upgrade and Bulwark Armor 2.

A mounted gun is fired from the seat it's on. To let someone else fire through the Remote Weapon System, the GM moves the gun to
their seat. A launcher's shot spends 2 rockets: take the second off by hand.

Copies already in a world keep their old fit; drag in a fresh one for the new. Don't add upgrades to an old copy, by hand or with
`api.items.refitRides()`: if it's missing some that 1.45.3 fitted, its numbers already count them, and they would be added twice.

## 1.45.3

Vehicles come with every upgrade their description lists. Checked with unit tests; untested at a live table.

### Fixed

- **Mahir Supron 'Trailbruiser'** was missing everything after its Bulwark Armor: a full stop in its text, where a comma
  belonged, cut the list short. It now has its Combat Plow, Communications Center, CrystalDome, Heavy Chassis, Improved Engine,
  Onboard Machine Gun (loaded, on the driver's seat), Reinforced Tires, Sealed Environment, Security Upgrade (Advanced) and
  Vehicle Heavy Weapon Mount with a Remote Weapon System. The mount is empty, as on the other vehicles with a Mini-Swarm
  Launcher: the GM is asked what goes on it.
- **Thorton Colby "Vaquero"** had nothing fitted. It now has its AV-4 Engine Upgrade, Heavy Chassis, Seating Upgrade and an
  empty Vehicle Heavy Weapon Mount.
- **Ural Kombinat AM-773** has its Heavy Chassis. Its SDP stays 200, which already counted it.
- **Seven more with something missing:** the Quadra Turbo-R "Raijin" has its two Onboard Machine Guns, the Dayton M405 AdZep its
  Communications Center, the Garbage Aerozep its Titanic Hull (and its text a missing full stop), the Rayfield Galatine and Wygar
  their Hardwired Locks, and the Militech Missile Carrier and Arasaka Kujira Supercarrier a Remote Weapon System for each mount.

No vehicle's SDP, SP, MOVE or seats changed: the printed numbers already count these upgrades.

Copies already in a world keep their old fit; drag in a fresh one for the new. Don't add the missing upgrades to an old copy, by
hand or with `api.items.refitRides()`: its numbers already count them, and a Heavy Chassis would add its 20 SDP again.

## 1.45.2

Vehicle fixes from the rebuilt Item Compendium. Checked with unit tests; untested at a live table.

### Fixed

- **Six armored vehicles show their SP 13**: Chevillon Thrax 388 Jefferson, Brennan Apollo Barghest, Mizutani Shion 'Coyote',
  Quadra Type-66 Avenger, Quadra Type-66 Reaver and Yaiba ASM-R250 Muramasa. They listed an Armored Chassis with no SP. Each
  now comes with its armor on, and its description says so.
- **The Militech-internal Basilisk carries a Mini-Swarm Launcher**, not a "Multi-Swarm Launcher".
- **One name for the 2045 core book.** Seventeen Lifestyle (2045) items gave their source as "Core"; they now say "Cyberpunk
  RED", as the system's own items do.

Copies already in a world keep their old text (Neon Hub had already given those six vehicles their SP 13 once the GM loaded the
world); drag in a fresh one for the new.

### Checked

- **Cyberpunk RED 0.93.3 and Night City Messenger 2.6.4** were read through for changes that touch Neon Hub. Nothing needed
  changing.

## 1.45.1

Chapter numbers only; nothing plays differently.

- **The Skill Chip cites Chapter 16.** *Style Over All* is now Chapter 15 of the rebuilt Core Rules, so Getting Better
  (*Training*) moved to Chapter 16.

## 1.45.0

The 2070s vehicles and ACPAs move to **Neon Vehicles**. Checked with unit tests; untested at a live table. Back up a world
before updating it.

### New

- **Vehicles and ACPAs open on Neon Vehicles' sheet**, with their seats, glass, mounted guns and fitted upgrades in place: a
  fresh one needs no conversion. All 197 carry the older vehicle sheet's data as well, and keep their ids.
- **A ride opens on the sheet that's there.** Dragged into a world with only the older vehicle sheet module, it opens on that one.

### Changed

- **Mounted upgrades** still set a vehicle's SDP, SP, MOVE, seats and glass, whichever of the two modules has the vehicle.
  Neon Hub is the only one that applies these numbers. If Neon Vehicles refuses a change of seats (someone's sitting where a
  seat would go), the GM is told why.
- **A gun for a weapon mount** goes to the gunner's seat, else to the last seat that can fire and doesn't drive.
- A gun of a vehicle whose seats were rebuilt goes to the first seat that can fire, not just the first.
- An ACPA's cyberware counts as installed with either module. On Neon Vehicles' sheet, only a vehicle of the suit kind is a suit.

## 1.44.0

Style Check works beside **Night City: Style Over All**. Checked with unit tests; untested at a live table.

### New

- **One modifier for one outfit.** With Style Over All active, Style Check shows its modifier for fitting into a district
  (the Core Rules' +1) in place of Neon Hub's +2 to −2, and the disguise button opens its Wardrobe, where passing as someone
  is an Acting roll. The score, the reasons, Street Cred, Standing, Heat and shopping stay as they were. The setting
  *Style Check: whose rules for clothes* keeps Neon Hub's own instead. Without Style Over All, nothing changes.
- **One district for the scene.** Set in either module, the scene's district is set in both.
- **The Fashion (2070s) compendium** carries what Style Over All reads: each piece's slot, two colors and faction. Pieces
  already on characters don't; add them again from the compendium.

### Fixed

- **Gloves don't take your hat off.** Gloves, scarves, ties, belts, patches and respirators are saved as hats for their
  price. Buying one in Style Check replaces a piece in the same place, the shopping list doesn't take one for a hat, and
  the Look tab lists them as accessories.

## 1.43.0

For **Foundry V13** and **Cyberpunk RED - CORE 0.93** (checked against the 0.93.2 source). Foundry V12 worlds stay on
1.42.0. Checked with unit tests; untested at a live table. Back up a world before updating it.

### Changed

- **Requires** Foundry V13, Cyberpunk RED 0.93.0 or later and Monk's Active Tile Triggers 13.06 or later. Optional modules:
  Night City Messenger 2.6.0, SmallTime 1.25.3, or later.
- **Sheets.** Neon Hub's buttons (Lifestyle, Street Cred, Role Perks, Style Check) are in the header menu of Cyberpunk RED's
  new sheets, and what it adds inside them works there: Manage Upgrades on chrome, a mook's rides, modular guns, and
  the question about an empty weapon mount.
- **Compendiums** are in Cyberpunk RED 0.93's format: the book an item comes from, magazines, and the DV and screamsheet tables.
- **Icons.** 0.93 moved some art to its separate DLC module. The bicycles and their upgrades, cyberchairs, Ion Cuffs, Timewarp
  and street drugs use art from the core system or Neon Hub's own, so the DLC module isn't needed.
- **Simple Calendar Reborn**, the V13 fork, gives Lifestyle its month name as Simple Calendar did.
- MMuton's vehicle sheet is no longer recommended: it has no V13 version. The vehicles keep their seats and mounts.

### New

- **What can't cause Critical Injuries, doesn't.** Cyberpunk RED 0.93 lets an item say so. It is set on rubber rounds, ammo that
  deals no damage or only poisons, the Crisp-ER, Draw-N-Quarter, Fisher Kitty, Thundercat, Stun Batons, Flamethrowers, the
  Air Pistol, Microwavers, Shriekers, the Arc-Thrower Cyberarm, net launchers, and the Flamethrower, Stun Gun, Microwaver,
  Shrieker and NET Launcher Underbarrels.
- **Worlds are brought up to date once**, on the first load after the system's own migration: those icons, and that crit rule on
  copies still at the system's default. `api.items.fixV13()` runs it again.

### Fixed

- **Chrome guns and underbarrels spend ammunition.** Cyberpunk RED 0.93.2 only takes rounds from items of type weapon, so
  a Popup Shotgun or a Shotgun Underbarrel would never have run dry.
- With a mook's sheet open, armor made for its chrome isn't treated as something dropped on the sheet.

## 1.42.0

An audit of the whole module, the rulebooks' latest changes, and a compendium of animated screens. Checked with
unit tests and rendered previews; untested at a live table.

### New: Screens

- **A compendium of animated scenes**, *Neon Hub: Screens*. Each is a painted scene with effects Neon Hub draws
  live on every player's own screen: rain, drifting haze, AVs crossing the sky, signs that stutter, steam, embers,
  glints on water, stars, and the Moon. Nothing is sent or saved while one plays.
- **Ad Astra: Title Screen.** The campaign's logo over the Night City skyline, a glow breathing behind it, and a
  **Start** button. Start is a Monk's Active Tile Triggers tile: the first time a GM opens the imported scene,
  Neon Hub asks which scene it leads to (hub pages are listed first) and whether it takes the player who
  clicked, everyone, or activates the scene. Right-click the scene and choose **Set up screen** to change it.
- **Ten living spaces**, one for each way to live in the 2070s: On the Street, In a Vehicle, Aboard a Ship, Cube
  Hotel, Megabuilding Pod, Studio Apartment, Two-Bedroom Apartment, Conapt, Luxury Penthouse and North Oak
  Estate. Each comes twice: bare in **Living Spaces** (the painting and its effects, for a scene played
  there), and with the home menu in **Home Hubs**.
- **The Moon follows the calendar.** On every screen it shows tonight's phase by a Neon Hub calendar (one you
  pick, or each player's own) and turns when the date moves.
- **Every effect is a tile**: move it, resize it, fade it, hide it or delete it on the Tiles layer.
  `api.screens.addEffect(type, options)` puts one on any scene of your own.
- **Animate screens**, a setting each player has, switches the motion off on a slow machine.
- **The home menu.** Each scene in Home Hubs is the hub for its home: along the bottom, a button for each Neon At
  Home window (Loadout, Cyberdeck, Vehicle Bay, Weaponbench, Maintenance, Downtime, Biomonitor, Deep Dive, Perk
  Tree, Spend IP, Patchwork), each a Monk's Active Tile Triggers tile that opens the window for whoever clicked
  and lights up under the pointer. **Leave** is the way out: *Set up screen* links it, and one answer can link
  every living screen in the world. **Cyberdeck** and **Deep Dive** sit in their own row and show only for a
  player whose character has the Netrunner Role (and for the GM). Without Neon At Home the buttons are hidden
  until it's switched on.
- **Go home.** Each home hub is the home of that name in Lifestyle. **Go home**, under Housing in the
  Lifestyle window, and the new **Neon Hub: Go Home** macro open the imported scene of the housing on a
  character's sheet (their household's, else the housing switched on), each player their own. Housing is matched
  by name in both eras; homebrew and renamed homes go by where they are, else by rent. A GM who hasn't imported
  the scene yet is offered it. `api.screens.goHome(actor)`, `api.screens.homeOf(actor)`.

### Rulebook updates

- **Whose turf (Style Check).** Each district's turf holders are the city book's Turf rows: the Mox share
  Little China and Japantown (Jig-Jig Street), the Animals share Wellsprings and West Wind Estate (the Scavs
  don't hold it), the Valentinos hold the Glen and are pushing into Arroyo, and Corporate Plaza, Downtown and
  North Oak are nobody's turf. Where two rivals share a district, wearing either's colors is your own turf
  with a warning. Kabuki's G4 stand behind the Mox, as booster crews do.
- **Nomad families can be joined.** The book counts a family as a gang (the Aldecaldos are on the Ganger's
  backup table): at +1 they take you in, membership is the Ganger's earned Role, and they send Backup by Rank.
- **Lazarus is "other law"**, like MaxTac: a faction to stand well or badly with, not one that hires you. A
  world where somebody already works for Lazarus keeps it as it was.
- Existing worlds take the two faction changes once, on the GM's next load.
- **Screamsheet tables.** Four lines no longer contradict the city book: the CitiNet advert is Night Corp's,
  Trauma Team's plans are Silver and Executive, and the room for rent is a cube hotel berth at 500eb.

- **Street drugs.** Smokestack gives +1 COOL (it was +2). Wake-Up is one dose against DV9 and lets you ignore a
  Rough Night. Stardust is 500eb, gives +2 COOL and +2 to Charismatic Impact only, and its Secondary Effect is
  DV17 with −1 to both.
- **Headquarters.** The Evidence Wall is for Gangers and Medias (Gangers rise to +3 with the Upgrade, Medias stay
  at +2 and gain the Credibility Rank); the Lockup's Upgrade gives Gangers the Interrogation bonus. In a game that
  still has Lawmen they count as Gangers. The Server Room's text is the 2070 one: a NET Architecture, with the
  20,000eb spent on it and on home defenses. The Studio Upgrade no longer mentions Legendary projects. HQ IP is
  earned from HQ Gigs, and the Award button says so.
- **Street Cred.** Inner Circle rumors are checked at DV −2; the NCPD Asset band lists the four beat cops' numbers.
- **Style Check.** The Badlands' Security Code is 3.
- **Worldbook.** The NET entry gains **Patchwork**, and dates the Linkup from 2048. David Martinez is from a
  megabuilding in Santo Domingo; Fury's years start in 2047.
- **Lifestyle (2070s).** Cryobank Storage names its cloning corps and says cloned parts cost no Humanity;
  BrainBuster Videos downloads by Holophone. A blackout stops phones, not Agents.
- **Weather.** A world whose Lifestyle era is the 2070s has Radioactive Windstorms and Blood Rain off: from the
  start, once when an existing world first loads this version, and whenever the era is switched to the 2070s.
  Tick them back in the Weather window if your game has them. Days already planned keep their weather; plan
  again to reroll them.
- **Sources.** The 2070s packs cite the 2070 books only: Lifestyle items say *Core Rules (2070)* (its templates
  stay *Homebrew*), fashion and street goods *Item Compendium (2070)*, and the three therapies cite Core Rules
  Chapter 08. 57 Worldbook entries drop their older-book page numbers and keep their *Night City 2070* chapters;
  the 14 Edgerunners-crew entries, which the 2070 books don't cover, no longer show a source line.
- **Items.** Long Distance Link has the book's new wording. Quickhacks are marked as quickhacks, so one no longer
  fits the slot a Memory Boost adds for a Booster Program. Eight netrunner mooks carry the re-marked programs.
- The weather rules no longer cite the 2045 core book's pages.

### Fixes from the audit

- **Text you typed showing as markup in tooltips.** Calendar markers, notes and weather labels, HQ crew names, a
  gig's "paid to" and Street Cred boards are escaped in their tooltips.
- **Requests answered late.** When a player asks the GM to pay rent or change a lifestyle and the GM answers after
  the player's wait has run out, the request is dropped and the GM is told, instead of going through after the
  player was told it failed. A waiting confirmation no longer holds up other players' requests.
- **Headquarters.** Rent can't be paid twice for the same month. A rent request is checked: the player must be
  crew, and a single payer must be their own character. *New Month* is hidden when the HQ follows a calendar. The
  window no longer redraws under a field you're typing in.
- **Lifestyle.** Only the GM removes, switches off or changes the amount of a loan; a loan request shows its
  amount. Maximum Humanity is recalculated when a lifestyle item that changes it is added or removed.
- **Making art can't empty a wallet past zero.** A performance's cost is only known once it's rolled: without
  debt allowed, the show is held to the best tier the roll reached that the performer can pay for, and a missed
  performance costs the materials again only as far as the money goes. The chat card says when it was held.
- **A household's split rent adds up to the rent.** Shares were each rounded up, so three people on 2,500eb paid
  2,502eb between them; now the odd eurobucks go to the first on the list, one each. A deleted character no
  longer counts as an inhabitant with a share, or as the payer (the first one left pays).
- **The weekly forecast card goes out once a week.** Winding the date back over the forecast day and forward
  again posted it a second time.
- **Names in notifications.** Every toast goes through one helper that shows a name as written on Foundry v12,
  where the message is inserted as HTML (v13 escapes it itself). An item called `<b>Blade</b>` shows as that.
- **Calendar.** Winding the date back and forward again doesn't bill the same rent day twice. A note you're
  writing survives the calendar redrawing. "Moves with the world clock" is only offered when a clock is running.
  The Neon Clock's slider no longer jumps under your pointer, and quick steps are applied in order.
- **Downtime.** Downtime events are only accepted from a GM.
- **Journal.** Saving a gig or a screamsheet no longer undoes what changed while the editor was open: status,
  objectives ticked, rewards paid, stories added, the published state. Players who can't open an entry see its
  name and status in lists, not its details.
- **Street Cred.** Hidden factions no longer show to players through rivals, the log, cards or relationships, and
  a player can't edit a hidden relationship. In Role Perks, the Loyalty deed picked for each Team Member stays put.
  The Street Cred, Role Perks and Style Check buttons only appear on sheets those windows work for.
- **Style Check.** A hidden faction isn't named to players; a shop that passes as a deleted faction falls back to
  its district.
- **Chrome with fixed options on a mook.** Dropping Oracle Cybereyes, XtremSight or the like on an open mook sheet
  no longer pops an install prompt for each built-in option, or loses them.
- **ACPA cyberware.** Installing a suit's cyberware on the vehicle sheet now installs it for Cyberpunk RED too
  (its effects and weapons), and taking it out takes it out. It did nothing before.
- **An upgrade deleted by a macro or another module** while still in a weapon comes out of the weapon's list and
  gives its slots back.
- **Maximum Humanity below zero** (a great deal of chrome on very low EMP) is set to 0 instead of failing to
  update.
- Weapon and Rebuild names are escaped on the pop-up mount and Modular Weapon dialogs' buttons.
- **Hub pages.** Turning an ordinary scene into a hub page switches off token vision and fog, so players see it.
  In the editor, changing a button's action clears "own character", and clicking a button straight after typing
  in a field no longer loses the click.

## 1.41.6

- **The Armored Trench Coat is armor.** Body armor at SP11 with no armor penalty, like Light Armorjack, that hides one
  weapon that isn't concealable; that weapon takes no carry slots, and drawing it doesn't take the coat off. 500eb.
  It's now an armor item on the body, so equipping it gives you the SP. The old SP4, the −2 REF, DEX and MOVE and the
  Action to take the coat off are gone. An Armored Trench Coat already in a world is the old gear item, so replace it
  from the compendium. Its description now warns that it won't get past a weapon scanner, and that a long coat can
  stand out in a crowd.
- **New: Armored Trench Coat Upgrade.** A Tech Upgrade for the Armored Trench Coat: it hides one more weapon that
  isn't concealable, two in all.
- The plain **Trench Coat** (100eb, hides one weapon, no SP) is unchanged.
- Every 2070 item after the new one moved one place in the compendium's sort order.

## 1.41.5

- **Eight helmet enhancements** (Armor & Shields > Armor Enhancements): Flash Visor, Sound Baffles, Filter Mask, Night
  Visor, Tac-Comm Suite, Helmet Lamp, Shock Liner and Combat Faceplate. A Combat Faceplate's −2 to Persuasion,
  Conversation and Human Perception applies while it's fitted; the rest is on the item for the table to read.
- **Armor Upgrades are Armor Enhancements.** One folder for all of them. Each says which piece it's for
  (`armorWhere`: body, head or both) and which armor classes (`armorClasses`), which Neon At Home 1.24.6's bench keeps
  to (Item Compendium, Chapter 03).

## 1.41.4

- **Corgo's gear replaces five Armor & Carrying pieces.** Out of the Item Compendium: the **Weapon Sling** (the Magnetic
  Back Holster carries a long gun for nothing), **Improved Flexibility, Mobility and Reflexes** (Combat Weave and
  Ultralight Rebuild cut armor penalties) and the **Lightweight Frame** (Freedom Style throws a shield). Copies already
  in a world keep their rules: the armor penalty still goes by an Improved upgrade's name.
- **The Combat Weave line.** Combat Weave now names its three cuts, Flexibility (DEX), Mobility (MOVE) and Reflexes
  (REF), and has two tiers above it. An **Improved Combat Weave** (3 slots; Medium or Heavy Armorjack, or Flak) clears
  its STAT's armor penalty. A **Servo Combat Weave** (4 slots, so a suit holds two; Metalgear, with a Neuro-port worn) takes 3 off it,
  never better than −1. One weave to a STAT, the best counting; the upper tiers go in the body armor and cover the
  helmet (Item Compendium, Chapter 03).

## 1.41.3

- **Shield upgrades know they're shield upgrades.** Every armor upgrade in the Item Compendium says what it's for
  (`flags.cpr-neon-hub.upgradeFor`: `shield` or `armor`), and a Shield Attachment or Enhancement barred from Popup
  Shields is marked `noPopup`. Fitting a shield upgrade into worn armor, or a worn-armor upgrade into a shield, gets a
  notice; Neon At Home 1.24.4's bench refuses it. Every shield in the pack has 4 upgrade slots, as before (Item
  Compendium, Chapter 03).

## 1.41.2

- **The rest of the Cutiemas line.** The Hello Cutie Pwr-Up Fisher Kitty, Janus Hex, Gun-Gun Friend-Friend, My Friend
  The Ocelot and Hypurr-Hammer are in the Item Compendium as 2070 models, with Heavy Scent Balls. Their special rules
  are on the item; the proprietary ammunition isn't enforced (the guns load their class's ordinary rounds).
- **Everyday Items.** R. Talsorian's *Everyday Items* DLC is in the Item Compendium, in its 2070 form (Gear &
  Goods > Everyday Items): 27 pieces of small gear, from Chops and a Gun Cleaning Kit to the Militech Armor Patch Kit
  and Petrochem SpeedFill, and the Dinghy as a vehicle in the Vehicle Catalog.
- **Magnetic Back Holster**: its entry now says the weapon holstered on it takes no carry slots (Item Compendium,
  Chapter 07). Neon At Home 1.24.3 counts it that way on the Loadout.

## 1.41.1

Rulings from the Item Compendium's full-entry pass, from the book's rebuilt pages. With Neon Combat Manager 1.84.1 and
Neon At Home 1.24.2.

- **Relic Biochip (2.0)**: its entry now gives the chip's chance, a 1d100 that wakes it on 10 or less when its
  bearer would die (Neon At Home 1.24.2 rolls it).
- **One Militech Stalker.** Its Poor Quality and Excellent Quality versions are out of the Item Compendium: the
  Ironfake and Darkhound variant rules cover them. Copies already in a world stay as they are.
- **Armor upgrades carry their slot cost** from the book's new Slots column (Armor & Carrying 2.0): Improved
  Flexibility, Mobility and Reflexes, Deployable Armor and a Neuro-port take 3; a Deployable Shield and a Lightweight
  Frame 2; War Paint and a Frame Mount none.
- **The Item Compendium is regenerated.** The street Laced drug is gone; Burrowing Ammunition is 40eb per 10 and comes
  as Shotgun Shells too, High Precision is 100eb per 10 with no Shotgun Shells; Improved EMP grenades and rockets are
  500eb each. The **Kerenzikov** is Speedware by itself, and its **Kerenzikov Boost System** now only adds +2
  Initiative, as an effect of its own while it's fitted. Text follows the rulings for the bayonets and underbarrels
  (any ranged weapon but a bow), the Sawn Off, Hardpoint Bracing (Metalgear's −3 becomes −2; the effect already took 1
  off), Data Tunnelling (4d6), the MicroWaldo's two slots, the Militiatech Tycoon (3d6 charged), Hypercritical (+5
  Bonus Damage, 15 with Power's), the Kagami Neo-Kabuto (Smart or Improved Smart), Drive Link, Hyperfocus and the
  Autopilot Terminal (a VI drives). The Rayfield Wygar comes with an Autopilot Terminal and a Communications Center,
  the Mahir Supron FS3-T does 125 mph and the Arasaka Kujira has SP 19. Mooks and rides carrying these pieces have the
  new copies.
- **Four Street Goods are gone**: All-Purpose Soundproofing, the PressureTech Shower Head, the SmartOven and the
  Virtual Barbeque were the same pieces as the Houseware in Lifestyle (2070s), which stand.
- **A Sawn Off never makes a weapon with Upsized Power concealable** (Item Compendium, Chapter 02), whether the Upsized
  Power is fitted beside it or among the weapon's own mods. Fitted to one, it says so and changes nothing.

## 1.41.0

Corpochrome (Item Compendium, Cyberware): brand-name models of standard chrome, each with one Upgrade Expertise option
built in. With Neon Combat Manager 1.84.0 and Neon At Home 1.24.1. Untested at a live table.

- **The fourteen models are in the item pack**, in a Corpochrome folder under Cyberware. Each is built as its base
  piece is (its kind, its slots, its effects, the gun or weapon mount it is, and every rule Neon Hub keeps for that
  piece), then takes the book's own name, price, Humanity Loss and slots, and the differences it lists: a Militech
  Bi-Launcher holds 2 grenades, an Arasaka Neural Bridge gives the Cybersuite's deck a second Hardware-only slot, a
  Kiroshi Allsight has 4 Cybereye option slots, a Moore Tech Liskamm-C 2 slots an arm. Its description says which
  piece it is and which option is built in; that option is not its Tech Upgrade.
- **What comes fitted goes in when it lands on a sheet**, as built-in options always have. Free, at no Humanity Loss
  and no slot: the Superchrome® Coverings of the Jinguji Superarm and Superlegs, and the base piece's own (the
  Liskamm-C's Gorilla Arm and Reinforced Cyberlimb Upgrade, the Infiniti's Jump Booster, the Superlegs' Talon Foot).
  Fitted with its own slots and Humanity Loss, which Cyberpunk RED adds to the piece's when it's installed: the
  Arasaka Kohama MZ's Reinforced Cyberlimb Upgrade (1 slot, HL 3), the Arasaka Yonaguni XC's Amplified Hearing, Level
  Damper and Radar Detector (all 3 slots, HL 10 in all), the Biodyne WR-098 Infiniti's Reinforced Cyberlimb Upgrade
  (1 slot; HL 6, one for each leg), and the Militech Cannonade's Popup Shotgun (3 slots, HL 3). The Zetatech
  Superarmor's Para Bellum goes in its Enhancement slot: SP12.
- **"Counts as".** Each model is marked with the piece it counts as (`flags["cpr-neon-hub"].countsAs`), and
  `api.items.countsAs(item)` answers it (the item's own name for anything else). Where Neon Hub knows chrome by name
  (armor chrome and how it mends, popup weapon mounts, built-in options, deck slots), a copy goes by its base piece.
- A built-in option entry can now be `{ name, type?, size?, humanityLoss? }`: a piece fitted as the compendium's own
  is, with its slots and Humanity Loss, or the entry's; `type: "itemUpgrade"` for an Enhancement. A plain name is
  still a free option.

## 1.40.1

- **Portraits for the company Drones.** The Stealth, Auditor, Combat and Support Drones (an Exec's Team Members) have
  their own portraits and round map tokens in place of the default mook icon.

## 1.40.0

For other modules. Little changes at the table.

- **Hooks for Street Cred.** `cpr-neon-hub.standingChanged` (actor, { faction, from, to, band, reason, date }) and
  `cpr-neon-hub.heatChanged` (actor, { from, to, band, reason, date }) are called on every client for each change, with
  the band either side, so a listener no longer has to compare the whole record after `credChanged`.
- **Hooks for gigs.** `cpr-neon-hub.gigChanged` (entry, { from, to, gig }) when a gig is found, taken, completed, failed
  or reopened, however it was moved (the Journal, the API, another module), and `cpr-neon-hub.gigPaid` (entry, gig).
- **Patchwork** (Neon At Home 1.24.0) is one of the windows a hub button can open.

## 1.39.0

- **An Exec's signing bonus is handed out.** At Teamwork 1 the four Neo-Militarism pieces (jacket, top, bottoms,
  footwear) come from the Fashion pack, worn, free and marked as the corp's; only those go back if the character is
  fired. A piece the character already owns in that style isn't issued, shows as their own, and is never taken back.
- **The Fashion pack is held to the book's price grid** by a test: every style and piece, once, at the book's price.
- **Cyberchairs.** The Mercurius and Spider Cyberchairs are in the item pack: base MOVE 5 while used. The Turbo Magnum
  Mobility Chair is also a Mercurius, and has the same effect.

## 1.38.0

The Role and Deep Diving revisions to the rulebook, in the module. With Neon At Home 1.22.0 and Neon Combat Manager
1.79.0. Untested at a live table.

- **Ganger and Exec are tracked here, not on the sheet.** Joining a gang or corp in Street Cred makes the character
  a Ganger or an Exec, and the Role's Rank **is** the Standing with that faction: it rises and falls with it. A
  faction can be joined at **+1** (it was +4) and membership ends at 0 or below. Nothing is written to a Role item
  any more. A character who still carries an Exec or Ganger Role item from before is named in a one-time GM notice,
  and the new window has a button to remove it.
- **Role Perks, a new window.** Opened from the Actors tab, the sheet header, or the chip on the Street Cred
  membership badge. It shows the Role, faction and Rank, the whole perk ladder from 1 to 10 (held, next, lost), and:
  - **Exec:** the corp's housing and Trauma Team cover are added as corporate perks, free, and taken back alone when
    the Rank drops; what the character pays for is never touched. The **Team Member** roster: hire by job (the STAT
    row and Loyalty are rolled in chat and the actor is made), a company **Drone** from Rank 4, Loyalty gains and
    losses, the Loyalty Save, and HR's 200eb replacement. The HQ Workstation picks its Team Member from it.
  - **Ganger:** who answers at the Rank, and **Call Backup**: 1d10 at or under the Rank, then 1d6 Rounds, in chat.
  - A card names every perk gained or lost when the Rank changes.
- **Rocker.** The Rockerboy is the Rocker wherever it's shown; the system's "Rockerboy" Role item still counts.
- **Deep Dive Suite**, a new HQ Improvement on the Server Room, in three tiers: a plumbed Ice Bath (Range 1, 2 hours),
  bays for two chairs (+1 Range, half again their safe time), an Immersion Cradle.
- **Medbay and Server Room Upgrades** now add an Expertise to Maker work done there: a Medtech's Medical Tech Skill
  on drugs and cryo gear and Surgery Skill on cyberware; a Netrunner's Interface.
- **Item pack:** 13 Netrunning Chairs with their Range, safe time, slots and decks; Long Distance Link (two grades),
  Biolock, Biomon Support, Hyperfocus, Satellite Uplink; the Ice Bath is 10eb. Gone: the generic Netrunning Chair and
  the drug lab (kits, Lab Tower, tool upgrades, recipes, ingredients).
- **Mook Pack regenerated** against the current items, plus four **company Drones** and five **Team Member** jobs.
  About twenty mooks had chrome bonuses added on top of their printed numbers (BODY from Grafted Muscle, MOVE from
  Leeroys); every mook's played STATs, HP, SP and Skill Bases now equal its stat block, and a test keeps it so.
  Mooks with a Pain Editor ignore the Seriously Wounded penalty.
- **Full Borg regenerated.** Bodies get their fixed options once, launchers are weapons, and three bodies' SP follow
  their entries (Kratos and Phoenix 14, Newman 8). Para Bellum also adds its +1 SP to Heavy Subdermal Plating.

## 1.37.0

- **Skin armor mends itself by the day.** When a day passes on the calendar a character lives by (or at world-time
  midnight without calendars), their skin armor regains SP once per piece: Skin Weave, Subdermal Armor and Heavy
  Subdermal Plating 1 for a day of natural healing; Dragoon Plating 1 a day; Nano-Plating 1 at the end of a day it
  lost none. Chitin adds 1 to each; a Universal Booster adds 1 to Skin Weave and Subdermal Armor. The GM gets a
  whispered card of what was restored.
- **What counts as a day of natural healing** is a new world setting: every calendar day unless Mortally Wounded
  (the default), or only days of Rest in Neon At Home's downtime.

## 1.36.0

The six entries 1.35.0 left out. With Neon Combat Manager 1.77.0 and Neon At Home 1.20.0. Untested at a live table.

- **The Popup Grenade Launcher and Projectile Launch System are weapons** the sheet can load and fire. The Projectile
  Launch System becomes a rocket launcher while a rocket is loaded. **Launch Capacity Override** raises either one's
  magazine to 5.
- **A Memory Boost and a Cogito Lattice give the deck a slot.** Cyberpunk RED lets a Program sit inside cyberware but
  never runs it from there, so the Memory Boost no longer holds the Program itself: with a Cybersuite installed, each
  Memory Boost adds one slot to the deck for a Booster, and a Cogito Lattice adds one for Hardware (not with a
  Bodyweight Suit). The slot goes when the chrome does. A notice says so when the slot holds something else.
- **Popup weapon mounts hold a weapon.** Cyberpunk RED can't install a weapon into anything, so the mount is linked
  to a carried weapon: fitting a Popup Melee or Ranged Weapon mount (arm or leg) asks which one. The weapon becomes
  concealable, can't be set to Owned while it's in the mount, and is let go when the mount comes out. Melee mounts
  take one-handed Light to Heavy weapons (Very Heavy with a Knee Mounting); ranged mounts take one-handed guns.
- **RangeGuard and ThermaSkin** are rules on skin armor: 1 less ablation from ranged hits, and fire halved below SP12
  or no catching fire from SP12 (Neon Combat Manager tells which hits are ranged or fire).

## 1.35.0

The Item Compendium's upgrades and chrome do what their entries say. With Neon Combat Manager 1.76.0 this automates
most of the 232 entries an audit found were left to the table. Untested at a live table so far. A GM's first load
updates the copies already in your world; three are left alone because changing them under installed chrome is
unsafe: re-drag **Cockatrice Optics**, the **Arc-Thrower Cyberarm** and **Mantis Blades** from the compendium.

- **An upgrade's effects are on while it is fitted.** They shipped switched off and had to be ticked by hand. They now
  apply while the upgrade is fitted and its host is worn or installed, and stop when it comes out. The upgrade sheet's
  usage list gains "Installed". Tick-box (situational) bonuses stay tick-boxes.
- **Numbers on the sheet:** SP and shield HP from armor and shield upgrades (a shield's HP rises when fitted), slots
  from Compatibility Rail, Flared Magwell, Modular Rails, Expanded Housing, ICE-Silo and Kiroshi Premier.
- **New effects** on some twenty pieces of chrome and enhancements (Pain Editor, MicroWaldo, Chitin, Stabber, Opti-Zoom,
  Kairos 6-M, Epimorphic Skeleton, Feedback Circuit and others).
- **Magazines by weapon class.** Extended, Drum, Belt Box and Backpack magazines and the Expanded Battery add what the
  Capacity Chart gives for the weapon they're fitted to; one per weapon; weapons with no row are refused. A Kinetic
  Recycler halves the magazine.
- **Attachments that rebuild the weapon** change its sheet and put it back when removed: Reinforced String, the Shotgun
  and Sniper Rifle Rechambers, Rapid Fire, Sawn Off, Chainsaw Grip, Folding Structure (concealable while folded),
  Melee Range Modification (asks which), Rebuild Reduction.
- **Armor penalties per STAT:** Ultralight Rebuild, Improved Flexibility, Mobility and Reflexes, Combat Weave (asks
  which STAT), Superheavy Plates. A Neuro-port helmet gives the Neural Link its slots while worn.
- **Chrome arrives with its fixed options** installed at no Humanity Loss: Hausstock-W Arms, Cockatrice Optics, Oracle
  Cybereyes, XtremSight, Skydrivers, Romanova Cyberlegs, N-Tech Barrage and Neo-Soviet Cyberarms.
- **Penalties that stop at a threshold** (BODY, a Full Body Conversion, a Skill Base): Dense Marrow, Heavy Subdermal
  Plating, Needle Leg, N-Tech Barrage, Neo-Soviet Cyberarm.
- **Skin armor is armor.** Skin Weave, Subdermal Armor, Heavy Subdermal Plating, Nano-Plating, Sycust Fleshweave and
  Dragoon Plating gave no SP. While installed each now has an armor item of its own, so the system soaks and ablates
  with it (highest SP counts, all ablate together). Para Bellum, SkinProtect and Rara Avis change it.
- **Underbarrels and popup guns are weapons** the sheet can load and fire: nine underbarrels, the Popup Shotgun and
  Popup Net Launcher; a Net Slug is in the pack.
- **Options are asked for** when fitting Burst Mod Internals, Weapon Tuning, Bladesmith, Modified Plating, Nanoweave
  Rebuild, Monoblade Rebuild and Racing/Offroad Tires. Burst Mod Internals spends its rounds; a Heavy Barrel spends
  double on Autofire while switched on.
- **Holders:** a Chipware Link holds a chip; Custom-Fitted Magrails lets a Magrail Kit take larger attachments on an
  Exotic.
- **A notice, not a refusal,** when a second Enhancement goes into one piece of chrome or a non-scope into a
  Compatibility Rail.
- **Fixes:** Stalwart Shell never reduced ablation; the Arc-Thrower couldn't be loaded, had 4 slots and half its
  Humanity Loss; shields have 4 upgrade slots; Mantis Blades count as two Borgware; Turbocharged doubles the engine
  bonus.

## 1.34.0

- **A Variable Scope Mount holds scopes.** Its entry says it adds 3 slots for scopes only, and it added none. It now
  has 3 slots of its own: open the mount's sheet (or its installed-items control) and fit scopes and sights into it,
  and they don't use the weapon's slots. Anything that isn't a scope or sight is kept out, with a message. Neon Combat
  Manager already reads a scope fitted inside a mount for the Scope action.
- **A Magrail Kit and a Smart Scope work the same way.** The kit has 2 slots for 1-slot attachments that don't change
  capacity; the Smart Scope holds 2 Cybereye Options.
- Copies of all three already in your world (on sheets, on unlinked tokens, in the Items sidebar) are given their slots
  the first time a GM loads it. `api.items.fixHolders()` runs it again.

## 1.33.0

- **The Militech Stalker comes with a Sniping Scope.** All three qualities have one built in: it takes no slot (the
  rifle's 2 slots are still its Rebuild's), it's on the card in the Item Compendium book, and each rifle's entry lists
  it under *Built-in*. With Neon Combat Manager 1.74.0 that is what gives the Stalker its Scope action, out to 800 m.

## 1.32.1

- **A weapon on a mount comes loaded.** A weapon the GM picks for a Vehicle Heavy Weapon Mount is filled as it's
  mounted, and a magazine's worth of rounds for it goes aboard the vehicle if it has none of that kind: Basic
  Ammunition, or Armor-Piercing for a launcher (rockets and grenades have no Basic grade). The one model that names its
  mount's gun, the Kaukaz Grodno E-80 with its BMG-570, ships with it loaded. A gun already on a mount in your world is
  loaded the next time a GM loads it.
- A weapon that only takes rounds of its own (its card says so) is still given the ordinary kind: swap them on the sheet.

## 1.32.0

- **Onboard guns come loaded.** An Onboard Machine Gun has its 30 rounds in it and another 30 aboard; an Onboard Rocket
  Pod has its 3 rockets in the drum. The rockets are **Armor-Piercing**: by the Item Compendium, rockets and grenades
  have no Basic grade, and Armor-Piercing is their basic one (100eb each). Onboard guns on vehicles already in your
  world are loaded the next time a GM loads it, and a pod that had no rockets gets them.
- **An empty weapon mount asks for its weapon.** When the GM opens the sheet of a vehicle with a Vehicle Heavy Weapon
  Mount and nothing on it, a dialog asks which weapon goes on each empty mount: every two-handed ranged weapon in the
  Item Compendium, with a name filter, the three a mount can come with (the Mk. 31 HMG, the EMG-70 Railgun, the M-156E
  Laramie) listed first. The pick is put on the vehicle, mounted on the gunner's seat (a passenger's when there's no
  gunner) and ready to fire from there. *Leave it empty* is remembered until the vehicle's mounts change.
  `api.items.rideMounts.prompt(actor)` asks again.

## 1.31.0

- **More vehicle upgrades apply themselves.**
  - **Titanic Hull** adds its SDP by the vehicle's rooms (+100 for 1 to 4, +180 for 5 to 8, +250 for 9 to 12, +380 for
    13 or more). The room count is the one its entry gives, else its Housing Capacity installs.
  - **Stalwart Shell:** while it's mounted, every ablation of the vehicle's own armor is 1 less.
- **Onboard guns are guns.** An Onboard Machine Gun is now an Assault Rifle on the driver's seat (Autofire and
  Suppressive Fire, 30 rounds) and an Onboard Rocket Pod a Rocket Launcher with a drum of 3, one per install, fired
  from MMuton's sheet or the Action HUD with the driver's own Skill. Each machine gun comes with 30 rifle rounds
  aboard to load. 32 models have them; vehicles already in your world get theirs the next time a GM loads it.
- **A suit's cyberware works when the sheet installs it.** On an ACPA (or anything else on the vehicle sheet that
  isn't a 2070 vehicle), cyberware installed from the sheet's Upgrades tab is now installed for Cyberpunk RED too, so
  its effects apply and a built-in weapon is live; uninstalling it switches them off.
- Used from the Action HUD, with Neon Combat Manager 1.73.0: NOS, ramming and a Combat Plow, Deployable Spike
  Strips, the locks of a Security Upgrade, and a suit's weapons for its pilot.

## 1.30.1

- **A vehicle's mounted upgrades change its numbers for you.** Mounting or unmounting an upgrade on MMuton's vehicle
  sheet (or adding or deleting one) now sets the vehicle's own stats:
  - **SDP:** Heavy Chassis +20 each, Reinforced Frame +5. The SDP it has left moves with the maximum.
  - **SP:** Armored Chassis 13, Light Armored Chassis 10, Cycle Armor 7 (the highest counts), Bulwark Armor +2 each.
  - **MOVE:** Improved Engine by the vehicle's full SDP (+10 up to 50 SDP, +5 up to 100, +2 above); each Bulwark Armor
    past the first costs 5, never under 8.
  - **Seats:** Seating Upgrade +2 each, Extended Seat +1, added to the last seat that isn't the driver's.
  - **Glass:** Bulletproof Glass makes every seat's window Thin (15 HP), a second install Thick (30 HP); damage a window
    has taken is kept.
- **A vehicle's SP is its own.** It comes from its chassis and armor upgrades, and is kept on the vehicle's armor item
  (where Cyberpunk RED reads SP when damage is applied): made when the vehicle gains an SP, set to 0 when it loses it.
  Nine models that list an Armored Chassis but were printed with no SP (the Thrax 388 Jefferson, the Type-66 Avenger
  and Reaver, the Muramasa...) get their SP13 the first time a GM loads the world. ACPAs are left as they are.
- A model's printed stats come out the same with its listed upgrades on: the vehicle's numbers with nothing mounted are
  worked back from what it had when first seen and kept on it. `api.items.rideEffects.preview(actor)` shows them;
  `sync(actor)` applies them by hand.
- **Fixed: Bulletproof Glass read "The trike's windows become Thin Cover with 7 HP".** The bicycle chapter's upgrade of
  the same name had taken the entry. Bulletproof Glass is the general upgrade again (15 HP, 30 with two), the trike's
  is *Bulletproof Glass (Bicycle)*, and vehicles already in your world have theirs corrected the next time a GM loads it.
- Not automated, because nothing on the sheet holds them: Titanic Hull's SDP by rooms, Stalwart Shell's lighter
  ablation, and the upgrades that are things to use (NOS, Combat Plow, weapon mounts, Security).

## 1.30.0

- **The Neon Clock**, Neon Hub's own on-screen clock for the world clock, styled like the calendar. It takes the place of
  SmallTime's window by default; SmallTime keeps running underneath, so its darkness link, moon and settings still work.
  - It shows the time (12 or 24 hours, as SmallTime is set), night, dawn, day or dusk, today's weather, and the date
    and Moon of the calendar that moves with the clock.
  - The GM, Assistants and, if SmallTime allows them, Trusted Players can drag along its bar of the day to set the
    time, and get SmallTime's step buttons; the GM also gets Skip time.
  - **−** folds it to a small bar with just the time, and clicking the bar opens it again. **×** hides it. The new
    clock button in Token Controls, SmallTime's own button and Shift+S hotkey, and the new **Neon Hub: Clock** macro
    bring it back. Drag it anywhere; each user's clock remembers where it was, and whether it was folded or hidden.
  - Players see it when SmallTime shows them its clock in that scene.
  - **Neon Clock** setting (world): in place of SmallTime's window (the default), alongside it, or off.
  - Without SmallTime it runs on Foundry's world time by itself, and calendars that move with the clock now change
    day at midnight without SmallTime too (only while the Neon Clock is on).
- The calendar's time strip shows the time without SmallTime too (with the Neon Clock on), and its clock button shows
  or hides the Neon Clock when that's in use.

## 1.29.0

- **The Militech Stalker**, a homebrew modular sniper rifle (Item Compendium, Sniper Rifles): an Exotic Sniper Rifle on
  the Sniper Rifle range table, 5d6, a 5-round magazine and 2 slots, in **Poor** (500eb), **Standard** (1,000eb) and
  **Excellent** (5,000eb) quality. It has no type of its own, and is sold in pieces with no Rebuild.
  - **In pieces** it is concealable and can't be equipped: trying says to put it together first.
  - **Put it together** (1 minute) from the new button on its row of the sheet's Gear tab. You are asked which of the
    Rebuilds you carry to fit, and it is installed in the rifle through Cyberpunk RED's own install, filling its 2
    slots. With no Rebuild carried you are told so and it stays in pieces.
  - **Break it down** (1 minute) from the same button: the Rebuild is taken out and is back in your gear, the rifle
    leaves your hands and is concealable again. Putting it together with a different Rebuild changes its type.
  - `api.items.modular.state / assemble / disassemble / toggle` do the same from a macro or another module.
- **Power, Smart and Tech Rebuilds are items** (Attachments & Mods / Rebuilds): 1,000eb, 2 slots, to carry and fit.
  Until now a gun's type was only a mark on the gun, so there was nothing to buy or install.
- The pack's other 1,933 files change only in their sort order, as they do whenever the book gains an entry.

## 1.28.0

- **Vehicles come with their upgrades fitted.** A 2070 vehicle's sheet opened as a bare stock model: the upgrades its
  entry lists (a Combat Cab's Armored Chassis, Sasquatch's three NOS tanks) were only written in its description, and the
  Upgrades tab was empty. 168 vehicles in *Vehicles, ACPAs & Cyberpets (2070s)* now carry each listed upgrade as an item,
  mounted on MMuton's Upgrades tab, one item per install (three NOS tanks are three items), with a named grade kept
  (Security Upgrade (Advanced)) and a Tech Upgrade or fitting that is an upgrade itself mounted too (Turbocharged,
  Stalwart Shell, Hardwired Locks). The model's SDP, SP and seats already counted them, so nothing is added twice.
- **The Core Rules' vehicle upgrades are in the Item Compendium.** It only had the upgrades the Item Compendium book
  adds, so NOS, Armored Chassis, Heavy Chassis, Combat Plow, Communications Center, Seating and Smuggling Upgrades and
  the rest (25 in all, from Core Rules Chapter 11) had no item. They are under *Vehicles & Upgrades / Vehicle Upgrades*,
  priced by Moto (1,000eb at Moto 1, 5,000eb above).
- **Vehicles already in your world are refitted once.** The first time a GM loads the world after updating, every 2070
  vehicle in the sidebar or on a scene gets the upgrades its model lists and it doesn't have yet (matched to its model by
  where it was imported from, then by name). Upgrades you added yourself stay. `api.items.refitRides()` runs it again.
- Not done: the guns that come on a mount (an Onboard Machine Gun's rifle, a Rocket Pod's launcher) are still only
  mounted where the entry names the weapon; and the vehicle *items* for character sheets still list upgrades in their
  description, as Cyberpunk RED can't ship an item with other items installed in it.

## 1.27.2

- **The Superheavy Guard's portrait is redrawn.** It showed two people, a guard in a cap with an armored figure
  behind her. It is now the one guard the block describes, in black armor over the contractors' slate-grey uniform, with a
  sealed navy helmet and a machine gun, and its round token is rebuilt from it.

## 1.27.1

- **Fixed: mook tokens spilled over their ring.** The 132 mooks without a top-down token stood on the map as their
  cut-out portrait inside Foundry's token ring. That ring is drawn behind the picture, smaller than the token, and
  crops nothing, so shoulders and guns hung over it. Each now has a round token of its own: the portrait framed on
  the head and shoulders, cropped to a disc, inside a ring drawn in the look of Foundry's own (a dark steel band with two lit magenta lines). The eight
  cyberpets get the same in cyan. The portraits on the sheets are unchanged.
  A mook already imported into a world, or a token already on a scene, keeps its old picture: import it again from
  the compendium, or set the token's image to the file of the same name in `assets/art/ring/` and switch its
  Dynamic Ring off.

## 1.27.0

- **The Journal's gigs can be kept by other modules.** Two additions to the API (`api.journal`): `saveGig(entry,
  data)` changes a gig's record (the fields given, over what it has), and `showToPlayers(entry, on)` does what the
  eye button does. Neon Combat Manager 1.57.0 uses them to file the gigs on its city map under Gigs and keep the two
  in step.

## 1.26.4

- **Cloaks only fall to watchers at Alert.** Optical Camo, FBC Chameleon Coating and the Militech M97 Ghostsuit now
  all say the same thing: you're hidden from all sight, Low Light / Infrared / UV included, and only watchers at
  **Alert** or higher may try a DV17 Perception Check to spot you, which they must beat. Against Optical Camo they're
  also at −4. Optical Camo keeps its free Stealth Checks, its targeting contest and its 10-minute recharge; the other
  two still switch on after a minute still and drop if you move more than 2 m/yds in a Round. The Chameleon Coating
  text is updated in the Full Borg bodies that carry it (Fūma, Arachne, Nemesis), and Optical Camo in Sandayu Oda's.
- **Thermal Damping** hides you from thermal sensors and heat-seeking gear, since Optical Camo already hides you
  from infrared eyes. Its 5-minute recharge is unchanged.

## 1.26.3

- **Fixed: Excellent Quality weapons were Standard.** 132 weapons whose class reads "EQ" (Fang, Bald Eagle, the Tsunami
  Arms line, most Iconics) are now Excellent Quality with their +1 to attacks, and their icons show it.
- **Fixed: eight machine guns had no Skill.** The guns that only fire Autofire and Suppressive Fire (Wild Dog, the
  Mk. 31 HMG, the M2067 Defender, the L-Star and the rest) attack with Autofire; they had "N/A".
- **Melee weapons look like what they are.** A knife has a knife's icon, a katana a sword's, and so on for batons,
  hammers, axes, machetes and crowbars, in place of one icon per weight class (Fang had a baseball bat on a mook and a
  sword in the compendium).
- **Chrome that is a weapon attacks from the sheet.** Mantis Blade, Higurashi 20-13 Mantis Blades, Gorilla Arm, Wolvers,
  Monowire, Rippers, Scratchers, Big Knucks, Slice 'N Dice, Cybersnake, ChainRipp, Combat Jaw, Combat Tail, Talon Foot,
  Vampyres, Medtool Cyberfinger and Hello Cutie Mono-Paw are cyberware weapons, so once installed they are in the Fight
  tab with their class's damage and ROF.
- **Mook Pack rebuilt on the current Item Compendium.** The mooks' items had fallen behind the compendium. Now:
  - a weapon the compendium carries is that item under its own name, with its icon, rules text and flags (Kurt
    Hansen's Fang, Bald Eagle and Wild Dog are the Iconics); one it doesn't carry keeps the block's name on its class's
    generic item, with an icon to match;
  - the named bosses' weapons attack with a real Skill at the printed base (they pointed at "Melee Weapon Base 15");
  - Martial Arts are the compendium's forms, attacking with the mook's own Martial Arts Skill;
  - Mantis Blades and Gorilla Arms attack from the installed chrome, in place of a second, stand-in weapon;
  - armor is the compendium's head piece and body piece under their own names (*Kevlar® (Head)*, *Kevlar® (Body)*), and
    16 mooks no longer wear the same helmet or vest twice;
  - doses carried in an Airhypo or Autoinjector, Concealment Sleeves, Businesswear and ammo listed without a caliber
    are on the sheet as items.
- **New in the Item Compendium, from what the mooks carry.** Each is also a new entry in the Item Compendium PDF:
  - *Ion Cuffs* (500eb) and the drug *Timewarp* (100eb a dose, +3 Initiative for a minute), from Interface RED 4;
  - *Smart Ears* (1,000eb), from Interface RED 5;
  - *Standard Bodysculpting* and *Exotic Bodysculpting* (1,000eb, 14 Humanity Loss) as Fashionware, from the core
    rulebook's surgery table;
  - *Nobunaga Rifle Ammunition* (500eb for 10), the Armor-Piercing rounds the Arasaka Nobunaga's own entry names;
  - *Dog Tags* (10eb), our own;
  - the 14 **base vehicle classes** (Roadbike, Compact Groundcar, AV-4 and the rest) as vehicle items in a new
    *Base Classes* folder, on the numbers in the book's Vehicle Classes table. They are items for a character sheet;
    a class has no painted ride of its own.
- **No mook is left with "no catalog item" in its notes.**
  - A *Neuroport Cyberdeck Port* is the 2070 book's **Cybersuite**, installed in the Neuroport.
  - **The seven netrunners carry a named deck loaded with quickhacks.** Their blocks say only "Cyberdeck", so each
    has a deck from the Item Compendium at the block's price, its slots filled with quickhacks that suit the faction:
    Arasaka's runs an Arasaka Shadow Mk.5, NetWatch's Officer a Microtech Warrior and its Special Agent the NetWatch
    Netdriver Mk.1, the Scavengers' Spider a Microtech Hydra, the Tyger Claws' Jonin a Kirama Advanced Deck, and the
    Voodoo Boys a Microtech Scout and, for the Manbo, a Raven Mk.3 Viral. The block's Programs for a NET Architecture
    stay in the notes, as the deck's slots are full.
  - A Trauma Team *Cryobag* is the **Cryopump**, which is what the core rulebook's Trauma Team carries.
  - A maker's own model of a standard piece (the *Arasaka Corpochrome Cyberarm*) is the standard piece under that
    name, with its options fitted.
  - **A mook's ride is on its sheet.** Cyberpunk RED's mook sheet doesn't list vehicle items, so Neon Hub now adds
    any a mook owns to the end of its Special Gear list (click one to open it). The Mook Pack's riders carry theirs
    as a model from Neon Hub's vehicles: the nomads' Roadbike with a Smuggling Upgrade is the Brennan Apollo
    "Harriet", and the Trauma Team Pilot has the Trauma Team Atlus. The notes name it too.
  - What the block leaves to the GM (a drug, a piece of chrome, magazines for a gun the GM picks) is listed as the
    GM's choice.

## 1.26.2

- **Fixed: the Militech 'Apogee' OS wouldn't go into a Sandevistan.** It's in the Item Compendium's Iconics chapter, and it had come in as a piece of Internal Body cyberware instead of an Operating System. Neither CPR's upgrade list nor Neon Hub's drop could see it. It's now an upgrade for chrome like every other OS: size 0, 25,000eb, still counting as Borgware, with its +6 Initiative and +2 Aimed Shots as an effect to switch on. It has the Operating System icon. An Apogee already on a sheet is the old item: delete it and take the new one from the compendium.
- **Full Borg: the bodies' chrome takes upgrades too.** The 25 bodies' chrome now has "installed items" switched on like the Item Compendium's (1.25.0), and their Operating Systems carry the "counts as Borgware" flag. A body installed with Go Metal from now on has it; one installed earlier gets it from Neon Hub's world fix-up.

## 1.26.1

- **Drop an Operating System straight onto chrome.** Drag an OS or Enhancement from the Item Compendium (or the Items sidebar, or another sheet) onto a piece of chrome's row in the Cyberware tab, and it goes on the sheet and into that piece. Cyberpunk RED has no way to drop an upgrade onto chrome, so before this the upgrade had to be put on the sheet first.
- **Manage Upgrades shows on every piece of chrome that takes upgrades**, not only when an upgrade is already on the sheet. With none to fit, it says how to add one instead of opening an empty list. "0 Option Slots" on a Sandevistan is right: Operating Systems and Enhancements take no slots.

## 1.26.0

- **Fixed: a Sandevistan still wouldn't take its Operating System.** 1.25.0 only fixed half of it. Two things in Cyberpunk RED 0.92.4 still stood in the way:
  - **No button on the Cyberware tab.** CPR's chrome rows check for spare upgrades by the wrong field: an upgrade's kind (always "upgrade") where they mean what it fits ("cyberware"). So "Manage Upgrades" never showed on any installed chrome. Clicking the chrome only opens it read-only, without that control either. Neon Hub now adds **Manage Upgrades** to those rows when an upgrade could go in, or one is already in. It opens CPR's own picker.
  - **CPR's own chrome stayed closed.** The fix-up only touched chrome carrying Neon Hub's mark. CPR's own Sandevistan, Kerenzikov, Berserk and the rest ship with "installed items" off too, and so do copies made before the mark or brought in without it. Chrome is now also recognised by its name in the Item Compendium (2070s). The world fix-up runs once more for it, and dropped copies are opened as they arrive.
  - The upgrade's own install button in the Gear tab works too, now that the chrome is open.
- **Weapon Rebuilds and Install Weapon Animations.** *Open a Neon module window* (hub buttons and
  the MATT action) opens Neon Combat Manager's two new windows, as its macros do: Weapon Rebuilds
  (a Power gun's ricochet, a Tech gun's charge) for the selected token's character or your own,
  and, for the GM, Install Weapon Animations (Neon Arsenal's animations into Automated Animations).

## 1.25.0

- **Chrome takes its upgrades without editing the item.** Every piece of 2070 cyberware has one
  Enhancement slot (Core Rules Ch09), which is also where an Operating System goes, but the Item
  Compendium's chrome shipped with Cyberpunk RED's "installed items" switch off: a Sandevistan
  had to be edited before its Operating System would install. All 291 pieces now ship with it on
  (Cyberfingers excepted: they have no Enhancement slot), and limbs and other foundational pieces
  accept upgrades beside their options.
- **Chrome already in your world is fixed once.** The first time a GM opens the world after
  updating, every 2070 piece of chrome on character sheets, on unlinked tokens and in the Items
  sidebar gets the switch turned on, and an older copy dropped on a sheet later is fixed as it
  lands. To run it again: `game.modules.get("cpr-neon-hub").api.items.fixChromeSlots()`.
- **Counts as Borgware.** The Operating Systems and Enhancements whose entry says their piece
  counts as Borgware for Maximum Humanity (Falcon OS, Baldur OS, Endo-Lace Bracing, Firewall Port,
  Painducer; and the Apogee itself) carry `flags.cpr-neon-hub.countsAsBorgware`. Neon At Home
  1.14.0 reads it for the 2070 Maximum Humanity: −4 for that piece in place of −2.
- **Burst guns spend their bursts.** A weapon whose card says *Single Shot fires a 3-round
  burst* (the Yukimura, the Masamune, the Kenshin: thirty weapons in all) now spends that many
  rounds on a Single Shot or Aimed Shot. One that *won't fire with fewer* is refused by Cyberpunk
  RED's own ammo check; one that *empties the magazine* fires what's left. A card that says
  *Autofire uses 6 rounds instead of 10* (or 3 shells) is spent at that count, before the
  attachments' own changes, and *An Aimed Shot fires 2 rounds* spends 2 on an Aimed Shot. All
  are read from the card's text, so weapons already on sheets count without being replaced.

## 1.24.0

- **Art redrawn to the 2077 setting.** Every aerodyne, aerozep and ground vehicle has new sheet art
  and a new top-down token, described from the game's own models: aerodynes with their thrusters
  set into the hull (no rotors or pods), aerozeps as long slab-sided hulls on lift fans, the Kujira
  as a twin-hull carrier with stepped decks, and each car, truck and bike line by its in-game shape
  and colors. The looks are in `tools/gen/ride_prompts.py`.
- **Boats, submersibles and ACPAs redrawn too.** The eight Hydrosubsidium, Arasaka and Zetatech
  boats are angular offshore-powerboat wedges in the game's car styling, and each has its own
  picture (the Bimac jetski and the Anguilla yacht had each other's). The six ACPAs are man-sized
  hydraulic exoskeletons under bolted plate rather than giant robots, with tokens seen from straight
  overhead. Token sizes follow the new art: Bimac 1 square (was 5), Viper 3 (was 5), Dumbo 3
  (was 2), Anguilla 5 (was 1).
- **Mook portraits redrawn and cut out.** All 136 portraits follow the factions' in-game looks and
  have a transparent background, so they sit cleanly in a token ring and in overlays that show the
  portrait on its own. The looks are in `tools/gen/data/mook_text.json`.
- **Named mooks stand on the map as top-down tokens:** Kurt Hansen, Melissa Rory, Sandayu Oda and
  Sasquatch. Any mook with a token in `assets/art/tokens/` uses it instead of the ring portrait.
- **New vehicles** (an actor and an item each), liveries on their base model's numbers:
  *Militech Manticore "MaxTac"*, *Militech Manticore "Herakles" (MaxTac)*, *Villefort Columbus
  V340-F NCPD "Tactical"* (8 seats), *Chevillon Centurion 1000 "REO Meatwagon"* (an old box
  ambulance), *Chevillon Thrax 388 Jefferson "Combat Cab"* and *Chevillon Emperor 620 Ragnar
  "Combat Cab"*. And one Iconic: *Quadra Turbo-R “Bigfoot” (Sasquatch’s Cab)*, a supercar in a cab's
  paint (MOVE 80, NOS ×3).
- **New mooks, Neon Hub's own stat blocks** built to the ranges of Corgo's (their sheets say so):
  **REO Meatwagon** (Paramedic, Driver, Senior Medtech, Hired Gun) and **Combat Cab** (Battledriver,
  Shotgun Rider, Veteran Battledriver, and the boss **Sasquatch**: Moto 10, Drive Land Vehicle 20).
- The two Surveyors' tokens are 3 squares like the other aerodynes (they were 1).

## 1.23.0

- **Range Table Modifications change the table.** The book's one *Range Table Modification* entry is
  now fifteen upgrades, one per option, in *Attachments & Mods › Range Table Modifications*: Snub
  Barrel and Long Barrel (Pistol), Short Barrel (SMG), Short Barrel and Choke (Shotgun), Carbine,
  Battle and Marksman Barrel (Assault Rifle), Scout Barrel and Long Barrel (Sniper Rifle), Short and
  Long Limbs (Bow), and Short, Standard and Long Tube (Launcher). Installing one sets the weapon's
  own range table (a Snub Barrel puts a pistol on DV Snubnose Pistol), and taking it out, or
  deleting it, puts the old table back. CPR's attack, Diwako's DV display and Neon Combat Manager
  follow, since they all read that table.
- **They have to fit, one at a time.** One for another kind of weapon, a second one, one with a
  Conversion Kit in, or one in the Magnum Opus Howitzer is refused with a warning. Exotic Weapons
  take the ones for the table they fire on.
- The book's single entry keeps its id and changes nothing; installing it says to pick the option.
  Older copies named after their option (the ACPAs' "Range Table Modification (Scout Barrel)") work
  by name. The ACPAs' guns carry the option's own upgrade now.
- `api.items.rangeMods.check(weapon, upgrade)`, which Neon At Home's Weaponbench (1.13.1) asks first.
- **Autofire works on the new tables.** Cyberpunk RED's Autofire switch looks for "*table*
  (Autofire)", and DV Tables (2070s) now has one for every table an autofire gun sits on: Snubnose,
  Pistol and Long Barrel Pistol, Subcompact SMG, the three shotguns, and Carbine, Battle and
  Marksman Rifle. Each copies its family's Autofire table: pistols and shotguns Machine Pistol, the
  Subcompact SMG SMG, and the rifles Assault Rifle, so a Carbine Barrel keeps an assault rifle on
  Assault Rifle. Before, Autofire on these measured on the single-shot table or on none. They show in
  CPR's DV table list next to their table but aren't for giving a weapon. Neon Combat Manager still
  uses the Autofire table a gun's card names.
- **Autofire attachments change the gun.** Pistol Autosear, SMG Cyclic Internals, the Shotgun
  Automatic Control Group, the Constant Recoil System, Upsized Power, the Binary Trigger and the ETE set the gun's Autofire rating
  and Suppressive Fire when they go in, and the Autofire table it fires on (a flag Neon Combat
  Manager 1.23.1 reads), and put the gun's own back when they come out or are deleted. A Pistol
  Autosear gives a pistol Autofire (Machine Pistol 3) and Suppressive Fire; a Constant Recoil System
  puts an assault rifle on Machine Gun 3; a Binary Trigger or an ETE takes Autofire and Suppressive
  Fire away. One that doesn't fit, a second one, or one the gun has built in is refused with a
  warning, and the Weaponbench asks first.
- **Rounds per burst follow the attachments.** Cyberpunk RED spends 10 on every Autofire and
  Suppressive Fire attack; now the Shotgun Automatic Control Group's slug bursts spend 4, the Gatling
  Barrel doubles, the Efficient Autosear makes 10 into 6, the Superior Autosear halves 20 or more,
  and the Burst Governor takes 5 off (to 5). CPR's ammo check and the rounds it takes out use the new
  count. The IronWind, the Mk. 31 HMG and the Huge-Man-Gun spend their cards' 20.
- **The control group's shell attack.** With shells loaded, its Autofire is the book's shell attack:
  the Autofire Skill for 4 shells, dodged at −3 (Neon Combat Manager 1.23.1 rolls the shells' damage
  and puts the −3 on the Evade).
- **New: Burst Governor**, the Street Stock Tech Upgrade, as an upgrade to install in the gun
  (*Invented Tech › Street Stock*, 1,000eb).
- **SMG Cyclic Internals is two items**, *(SMG 4)* and *(Machine Pistol 4)*; the book's entry keeps
  its id as the SMG 4 one. The BigSuit's Happy Dancer carries the Machine Pistol 4 one, as the book
  says, and the GunMart HomeSafe its control group's Machine Pistol 3.

## 1.22.3

- **Fixed: a wrong (Basic) on 2070s ammo in the Load Ammo dialog.** Ammo of a kind Cyberpunk RED has no type for (Explosive, Burrowing, Serrated, Harpoon and Hypo arrows, the Laser, Sonic and Recon grenades, HVAP and Combo Casings rounds, the ModBalls and the rest) was typed Basic, and the dialog adds the type to the name: *Arrow (Explosive) (Basic)*. They're the system's *Special* now, as its own odd ammo is (*Grenade (Arachnid)*). The type only labels the ammo; damage and ablation don't change.

## 1.22.2

- **Fixed: the Dayton M405 AdZep's token is 5×5**, like the other airships (it was 2×2).

## 1.22.1

- **Fixed: bows and arrows load the way Cyberpunk RED's do.** A bow holds one arrow, nocked as part of the Attack action (no Reload Action): load a stack of arrows and reload after each shot.
  - The generic **Bows / Crossbows** and the Nomad Laser-Bow held no arrows at all; every bow now holds one, with the Archery rule in its description. The crossbows whose entries give them a cassette, cylinder or magazine (Wasp, Hachi, Orion, WIP Crossbow, Hush, Xiezi, Twin Fang) keep it, with its Reload Action.
  - Arrows are named the system's way (*Arrow (Poison)*) in *Ammo & Explosives › Arrows*, come in stacks of 10 priced per 10 like the system's, and carry its damage settings and ablation (Poison 2d6, Biotoxin 3d6, Sleep and the Hypo arrow no damage; Poison, Biotoxin and Rubber don't ablate).
  - No more arrow / bullet hybrids: *Serrated Arrow / Hollow Point Ammunition* is now *Arrow (Serrated)* and *Hollow Point Ammunition (Heavy Pistol)* and the rest; likewise *Arrow (Warbow)* and *Overpressure Ammunition*. The stray *Improved Smart Ammunition (Arrow)* is gone (the book points arrows to Improved Smart Arrows).
  - **Arrow icons:** the system's own for the kinds it has (Basic, Armor-Piercing, Biotoxin, Expansive, Incendiary, Poison, Rubber, Sleep, Smart), and new ones in its style for the rest.
- **Mook ammo fits their guns.** Ammo a mook's guns couldn't load (no caliber given, or Corgo's caliber differs from the catalog gun) comes in the caliber they fire.

## 1.22.0

- **Mook Pack.** A new compendium, *Neon Hub: Mook Pack (Corgo's 77)*, with enemies ready to drop on a scene:
  - **128 mooks** from *Corgo's 77 Collection: Mooks* by Corgopolis (under R. Talsorian Games' Homebrew Content Policy), in 20 faction folders, as CPR mook actors: STATs, Skills, armor, weapons and gear from the Item Compendium, chrome installed, and notes for the rest;
  - **29 drones** from the Item Compendium (robots, walkers, air drones and turrets) as mooks, with CN as the base of their attacks, Evasion and Perception, and their weapons on the sheet;
  - every one has a painted portrait; the mooks show it in a token ring, the drones get a top-down token sized to the drone.
- **Art for every vehicle, ACPA and cyberpet.** All 197 ride actors have painted art on their sheet. Vehicles and ACPAs get a top-down token for the map, cut out on a clear background and sized by the ride (1 to 5 squares); cyberpets show their art in a token ring.
- **Grenades throw the way Cyberpunk RED throws them.** The Item Compendium now has the **Thrown Weapon** (Athletics with DEX, the DV Thrown Weapon table, one grenade loaded at a time): equip it, load a grenade like a gun, and throw.
  - The grenades sit with it in *Ammo & Explosives › Grenades*, named the system's way (*Grenade (Flashbang)*, *Grenade (Armor-Piercing)*), and keep their ids.
  - **Fixed:** the grenades now carry the system's damage settings. A thrown Flashbang, Smoke, Sleep, EMP or Teargas grenade no longer deals 6d6; Poison deals 2d6 and Biotoxin 3d6, as in Cyberpunk RED.
  - The Homing and Sticky Adapter Kits are gear (they modify a grenade; they aren't one to load).
  - **New grenade icons** in the style of the system's own: a red grenade with a hazard diamond showing its kind, one for each of the 20 kinds.
  - Mooks that carry grenades have a Thrown Weapon loaded with one.

## 1.21.0

- **Martial Arts Forms.** The Core Rules' 34 Martial Arts Forms (Chapter 07: the core four, the *Cyberfists of Fury* Forms and the house Forms) are in the Item Compendium under *Martial Arts*, each two ways:
  - **a Skill** (*Forms (Skills)*): Martial Arts (×2), DEX, a Fighting Skill and a Martial Art to Cyberpunk RED, with both its Special Moves and the shared rules (Special Move rolls, Recovery) in its description;
  - **a weapon** (*Attacks (Weapons)*) to attack with it on the sheet: ROF2, ignores half armor, and Brawling damage by BODY, worked out by Cyberpunk RED as for its own Martial Arts.
  - Their icon is the system's Martial Arts icon with an emblem for the Form's family: strikes, grapples and throws, blades, the staff, the bow, the gun, stealth, chrome, flow and rage.
- **Street Goods in the system's style.** The goods icons (food and drink, home goods, the Good Life and Rough Night) are redrawn as flat red icons like the rest of the compendiums; the exotic and finer goods keep their star. The Local Expert Skills get an icon of their own (a pin over the skyline) instead of the plain skill icon. Goods already in a world update with them.

## 1.20.0

- **Hub buttons open the other Neon modules' windows.** Neon Combat Manager and Neon At Home ship a macro for each of their windows. A new button action, **Open a Neon module window**, opens the same windows on the clicking player's screen, with the same calls those macros make:
  - Neon Combat Manager: the **Night City Map**, Holocall, Biomon Link, Plot Die and the Condition Lab (GM);
  - Neon At Home: Home, Loadout, Cyberdeck, Vehicle Bay, Weaponbench, Maintenance, Downtime, Biomonitor, Deep Dive, Perk Tree and Spend IP.

  Character windows open for the selected token's character, or the player's own. The action is in Monk's Active Tile Triggers' own action list too, for any tile, and in the API (`api.companions`).
- **The starter page's Night City button opens the Night City Map** when Neon Combat Manager is active (otherwise it's still a scene button). To point an existing page at the map, set its button to *Open a Neon module window: Night City Map* and Rebuild.
- **A Macros compendium.** *Neon Hub: Macros* has one macro per Neon Hub window, for the hotbar or Neon Combat Manager's Action HUD: Lifestyle, Calendar, Street Cred, Style Check, Headquarters, Neon Journal and Downtime, plus Skip Time and New Hub Page for the GM. Lifestyle, Street Cred and Style Check open for the selected token's character, or your own. The API's new `chooseHQ()` opens your HQ, or asks which one when there are several.
- **Night City Messenger: GM contacts.** Messenger buttons can open its GM contacts window too.

## 1.19.0

- **An icon for every piece of cyberware.** The Item Compendium's 292 pieces all used the system's plain cyberware icon. Now:
  - 175 take the system's own icons. Where the system draws the piece, it's matched by name, from the Cybereye and Sandevistan to Gills, the Linear Frames and the Popup weapons, including pieces it draws under another name (Realskinn, Superchrome Skin, Low Light / Infrared / UV, Mantis Blades, Optical Camo and the like). Other limb, eye and audio options take its Cyberarm, Cyberleg, Cybereye or Cyberaudio Suite icon, and cyberhands its Standard Hand.
  - Everything else takes a new icon for its kind, in the system's cyberware style: neuralware (a chip in the head), fashionware, internal body (a heart with a pulse), external body (plates), borgware (a gear in the chest) and the Dynalar cyberfingers.
  - Iconic cyberware carries the white Iconic star.
- **Fashion (2070s): each piece shows its style.** The 92 pieces keep the system's icon for their kind of clothing (jacket, top, bottoms, footwear, hat, jewelry, glasses, mirrorshades, contact lenses) with a white emblem for their style: a heart for Kitsch, a gem for Neo-Kitsch, a crown for High Fashion, a wheel for Nomad Leathers, rank chevrons for Neo-Militarism, a skull for Gang Colors, a stitched patch for Entropism and a flag for Colors & Uniforms.
- **Full Borg: each body has an icon of its own.** All 25 used one of three frame icons. Each keeps its frame (Σ, β or built in) and adds a white emblem for its role: the Murasaki's speech bubble, the Kawakami's blade, the Thalassa's waves, the Osler's cross, the Galileo's rocket and so on. The chrome in the bodies uses the new cyberware icons, and the bodies' option-slot boxes their kind's icon instead of a plain bag.

## 1.18.0

- **Fixed: broken icons on 423 items.** Every upgrade in the Item Compendium (the Melee Rebuilds, attachments, weapon mods, cyberware enhancements, operating systems, hardware, vehicle and armor upgrades, shields), and the same upgrades in the vehicles and Full Borg bodies, pointed at an icon the Cyberpunk RED system doesn't have. They show icons now:
  - the system's own where it has one for that upgrade (scopes, Smartgun Links, magazines, bayonets, underbarrels, KRASH Barrier, Backup Drive...);
  - otherwise a new icon for its kind, drawn in the system's upgrade style: Mono-edge Blading and Propulsion Impact, weapon attachments and mods, cyberware enhancements and operating systems, netrunning hardware, vehicle ICE, vehicle, bicycle and armor upgrades, armor enhancements, shield styles, Iconic weapon mods.
- **Generic Power, Smart and Tech guns.** Each generic gun comes in all three 2070s types, at Poor, Standard and Excellent Quality, in *Generic Weapons › Power / Smart / Tech Weapons*. The type is built in, free, and its rules are in the description. Grenade and Rocket Launchers stay as they are: Heavy Weapons take no Rebuild (HOUSE RULE).
- **An icon for every kind of vehicle.** Cars, trucks and the rest no longer all share the race car. Each vehicle shows what the book calls it, in the system's vehicle style: compact, high performance and super groundcars, pickups, vans, coaches, haulers, military rigs, roadbikes, superbikes, aerodynes, a jetski and a hoverboard. Gyrocopters, helicopters, aerozeps, boats, ships and the bicycle keep the system's own icons. Iconic vehicles carry a white star. ACPAs and cyberpets get icons of their own too (an armor frame, a paw).
- **Bicycle upgrades use the system's own icons** from *Spinning Your Wheels* where it has them (Bottle Dynamo, Cycle Armor, Trailer, Enclosure...).
- **Weapon icons show their type, and Iconics their star.** In the system's own pixel-art icons, a white badge bottom-left marks a Power (bolt), Smart (reticle) or Tech (double chevron) gun, and a star top-right marks an Iconic. The quality badge stays bottom-right.
- **Fixed: some weapons showed the plain default icon.** Medium Pistols, Heavy Pistols and Heavy SMGs (Iconics among them) asked for the system's icons with the wrong letter case. Excellent bows now use the system's Excellent bow icon too.
- **Smart weapons get their +1.** Every Smart gun (catalog, variant, Iconic or generic) has +1 to ranged Attacks on the weapon. Each typed gun also carries its type in the flag `cpr-neon-hub.weaponType2070`.

## 1.17.1

- **The Skydrivers and the CyberConductor now follow the Item Compendium.** The book now prints both, and Neon Hub uses its rows instead of its own entries:
  - the **Rocklin Augmentics Skydrivers** cost 1,000eb, like the Wyzard Romanova Cyberlegs;
  - the **Integrated Zetatech CyberConductor**'s program swap is once per Round, since a Program activates only once per Round.

  The Phoenix Security Unit and the Sage bodies carry the new text too.

## 1.17.0

- **Neon Hub: Full Borg**, a new companion module in the same repository and release. It brings the Item Compendium's 25 Full Body Conversions, each built on the sheet with its free chassis and chrome installed. A package item for each body can be sold in shops. **Go Metal** (GM) moves a character into a body: it uninstalls the old chrome, adds a Biosystem, doubles the Internal and External Body slots and rolls the package's Humanity Loss once. It can also switch bodies or leave one. Install it from `releases/latest/download/cpr-neon-full-borg.json`.
- **Two new catalog entries** in the book's style: the **Rocklin Augmentics Skydrivers** (paired cyberlegs with built-in Jump Boosters, which the Phoenix Security Unit stands on) and the **Integrated Zetatech CyberConductor** (the Sage's Borgware that runs its integrated decks as one). When the Item Compendium prints its own versions, the generator uses those instead.
- **Internal Hydraulics and implanted Linear Frames work on the sheet.** Their "REF, DEX and MOVE become 6 unless higher" and "BODY becomes 14" are Active Effects now. They apply before other chrome's penalties, so Dragoon Plating's −2 still counts.
- **Fixed: the Street Cred and Style Check tabs.** Their tab buttons used a name Foundry v12 keeps for itself, so clicking a tab did nothing. They switch tabs now, and the pre-release check stops that name coming back.

## 1.16.0

- **The 2070s Item Compendium.** The *Cyberpunk: The Unification Era* Item Compendium in Foundry, built from the book's own tables and text, with each item's chapter in its footer.
  - **Neon Hub: Item Compendium (2070s)**: about 1,800 items in the book's chapters. Weapons by class (generic, variants and iconics included), ammunition per ammo kind, explosives, attachments, rebuilds and mods, armor with SP and penalties, armor upgrades and shields, ACPA parts, cyberware by system with install, Humanity Loss and option slots, enhancements and operating systems, exotic packages, decks, cybersuites, hardware, quickhacks, programs and Black ICE, gear, apps, drones, drugs, security systems, vehicle upgrades, invented Tech Upgrades, and every vehicle as an item for character sheets.
  - **Neon Hub: Vehicles, ACPAs & Cyberpets (2070s)**: 197 actors for MMuton's CPR Vehicle Actor Sheet. Vehicles have SDP, SP, MOVE and crew seats from their seat count (driver, gunner, passengers), with bulletproof glass; ACPAs have a pilot seat with their onboard weapons mounted (attachments fitted, barrels on their new range tables) and their cyberware installed; and the eight cyberpets.
  - **Active Effects** for about 80 items' flat bonuses, read from the book's own lines. Cyberware works while installed, gear while equipped, drugs once dosed and booster programs while rezzed. Upgrades and activated chrome start switched off, and conditional skill bonuses are situational toggles on the roll.
  - **Neon Hub: DV Tables (2070s)**: the 2070 Core Rules' range tables (Chapter 07), plus CPR's own table names. Neon Hub offers the GM, once, to make them Cyberpunk RED's DV tables (`api.items.useDvTables`).
  - Items already in Street Goods, Lifestyle (2070s) and Fashion (2070s) aren't repeated. Full Body Conversions come in their own module.

## 1.15.0

- **Style Check.** Fashion analysis for 2070s Night City, from **Style Check** in the Actors sidebar, the **Style** button on a character sheet, or a new hub button action (and MATT action).
  - **The 2070 styles**: Entropism, Nomad Leathers, Kitsch, Neo-Militarism, Neo-Kitsch, High Fashion and Gang Colors. Older clothing reads as its 2070 heir, and in the 2070s era the sheet's style names show it.
  - **Look**: a grade from S to F out of 100 (coverage, cohesion, quality, fashionware flair, Wardrobe & Style, Personal Grooming and COOL), the full look, and the weapons, chrome and armor in plain sight.
  - **Districts**: how the look fits each of the eighteen districts and the Badlands, from Belongs to Marked, with a suggested social modifier and every reason, including colors on rival turf, chrome and weapons where they're unwelcome, money, and Street Cred Standing and Heat.
  - **Factions & Disguise**: which faction the look reads as, and a disguise planner with a roll.
  - **Shopping**: a shopping list for a district or a faction within a budget, with the grade and fit before and after, and **Buy and wear** through the wealth ledger.
  - **Street Feed**: the street's comments on the look, postable to chat.
  - **Scene (GM)**: the scene's district, every token's look and fit, the crew's cohesion and weakest link, and flashpoints.
- **Neon Hub: Fashion (2070s)**, a new compendium: 63 pieces, one of every style for every slot at the Item Compendium's prices, and 29 faction colors and uniforms.

## 1.14.0

- **Street Cred.** A new window for who knows you, who likes you and how hot the badge runs, by the 2070s rules' *Street Cred* chapter. Open it from **Street Cred** in the Actors sidebar, the **Cred** button on a character sheet, or a new hub button action (and Monk's Active Tile Triggers action).
  - **Reputation** is the character's own CPR Reputation. The GM raises or lowers it through its ledger, and anyone can roll **Recognize** or a **Facedown** to chat.
  - **Standing** from −10 to +10 with every faction, starting with the Players' Board: the gangs, the Scavengers, the Aldecaldos and Wraiths, the Afterlife, the corps, MaxTac and Lazarus. Each band says what it gets you and what their stores sell you at what discount. The GM moves it with −/+, along the bar, or with a deed (±1/±2/±3 with a reason, and rivals that drop by 1). New bands are whispered to the character's owners.
  - **Joining up.** At +4 a gang jumps them in or a corp hires them, one at a time; a *Ganger* or *Exec* role item's Rank follows Standing, and below +4 they're patched out. **Cooling off** flags Standing of +6 or better after three months without contact.
  - **Heat** with the NCPD, the other way round: what the badge does at each level.
  - **Relationships** with NPCs, Worldbook people or other characters (drop them onto the tab): how they feel from Arch-Nemesis to Ride or Die, tags, notes, romance, mutual with another character, and hidden ones for the GM.
  - The GM's **Board** shows every character against every faction. Settings: players see the whole crew, players edit their relationships, tell players about changes.

## 1.13.0

- **The Worldbook, revised to the Night City 2070 setting book.** It grows from 65 entries to 178 and now reads as the Night City of *Cyberpunk: The Unification Era*, just after the Arvin Accord.
  - **Revised.** Existing entries now follow the book: the NCPD as the city's one badge under Commissioner Ramos, MaxTac under Contender, Ziggurat's CitiNet and its fall, NetWatch and the Linkup, Barghest in the Occupied Zone, the gangs' 2070 leaders, and the boroughs with their eighteen districts. El Coyote Cojo now belongs to Rosa Delgado and La Catrina has Padre Ignacio, replacing the Mamá Welles and Padre Ibarra entries. The timeline is the book's.
  - **New.** All eighteen districts, each with its data block, places and people. Notable places: the Totentanz, Lizzie's Bar, the Bridgehead, the Clock Tower, the old Ziggurat tower, the Moon Garden, Bartmoss's Thumb and more, plus the NET itself. Danger Gal, the Puma Squad and the other new corporations and organizations. The Kimen-Gumi and twelve booster crews. Forty-odd people, from Lyle Thompson and the Static Night crew to every gang leader.
  - **GM secrets.** Sealed files and Lyle Thompson's theories (who Contender really is, the two Roxannes, the Flicker) sit in each entry's GM secrets block.
- **Events.** Worldbuilding has a sixth kind of entry, for history: when, where, who was involved and what it changed, outlined as what happened and its aftermath. The Worldbook brings twelve, from the Mob Wars to the Purge, Static Night and the Arvin Accord.
- Entries already imported into a world are left as they are. To get the new versions, delete them and **Import the Worldbook** again; new entries come in either way.

## 1.12.2

- **The Worldbook reads as an encyclopedia.** Its entries no longer end in gig hooks, and new worldbuilding entries are no longer outlined with a Gig hooks heading. Entries already imported into a world keep theirs: delete them and **Import the Worldbook** again to bring in the new versions.

## 1.12.1

- **Neon Journal editors keep what's already written.** The rich-text fields (a worldbook entry's write-up, a gig's briefing, a session's summary, a profile's notes, a log entry) opened empty instead of showing the existing text, so saving replaced it. They now open with it, and a field that hasn't finished loading when you save keeps its text.
- **Gig rewards up front.** The gig editor now goes details, crew, objectives, rewards, then the briefing, and the gig page shows objectives and rewards before the briefing. Record editors scroll as a whole, with Save and Cancel always in view.
- **Character journals for any character.** The GM can start a journal for any character, whether or not a player owns it yet (it used to offer only player-owned characters, so the button could vanish), and the button is always there for the GM.

## 1.12.0

The Neon Journal: Foundry's journals in Neon Hub's style, with gigs, the story and the downtime log.

- **The Neon Journal.** One window for every journal, with sections for Journals (by folder), Gigs, Story & Events and the Downtime Log, a search box, Back and Forward, and page tabs. Opening a journal anywhere in Foundry opens it here (a per-player setting, on by default); the book button opens an entry in Foundry's own journal. The GM can show, hide, set permissions on, rename and delete entries from it.
- **Gigs.** Each gig has a client, location, deadline, danger, crew, an image and a briefing, objectives that are open, done or failed, and rewards: eddies (each or split), IP, HQ IP, items, homes or a line of text. The GM takes, completes, fails or reopens it (stamping the in-world date), ticks objectives off, and **Pays out** a completed gig through the wealth and Improvement Points ledgers, the Headquarters and characters' inventories, with a chat card. **Post to chat** sends the crew its state and a link.
- **Screamsheets.** Weekly issues laid out like a paper: breaking news, news, developing stories, adverts and classifieds. **Roll stories** fills an issue from roll tables (starter tables in the new **Neon Hub: Screamsheet Tables** compendium, or your own); developing stories can be carried into the next issue. **Publish** opens it to players, posts the headlines to chat, runs a breaking-news ticker across every screen, and sends each character the headlines in Night City Messenger.
- **Worldbuilding.** Entries for corporations, gangs, places, organizations and people, each started from a template of facts and an outlined write-up with a GM secrets block.
- **The Worldbook (2070s).** A new compendium of 65 entries for the Night City of *Cyberpunk: Edgerunners*, written for Neon Hub from the facts in the *Edgerunner's Handbook*, with page references and gig hooks, plus a timeline. **Import the Worldbook** brings them into the world.
- **Character journals.** One per player character, owned by its players: a profile (handle, origin, goals, contacts, notes) and dated log entries.
- **Story & Events.** Chapters for the GM, each with session pages: numbered, dated in-world and in the real world, who was there, what happened and the key events.
- **Downtime Log.** Completing a downtime files its full record in the journal: the dates it ran and each character's log.
- Neon Journal records are text pages with a readable copy in their text, so they still read in Foundry's journal and without the module.
- Gig rewards in IP go through the CPR Improvement Points ledger, like eddies through the wealth ledger.

### Downtime vote fixes (from 1.11.1, not released separately)

- **Downtime vote:** typing an amount and clicking **Vote** (or the GM's **Start downtime**) straight away now always goes through. Before, leaving the field redrew the window under the click and the vote was lost. The amount on the button updates as you type.
- **Presets vote.** A player clicking a preset (1d, 3d, 1w…) now casts that vote straight away; before, it only filled in the amount until **Vote** was clicked. The GM's presets still just set the amount.
- Your own row in the vote is highlighted.

## 1.11.0

- **Downtime.** The GM calls downtime from the calendar (the mug button) for the characters taking part: a set amount in days, hours and minutes, or put to a vote like Skip time, with presets from a day to a month and the group's call. Each character gets that much time to spend, and a card with the total goes to chat.
- **The Downtime window.** Each character's time left and spent, and their log with where each spend falls on their calendar. **Log downtime** spends it by hand; players take back their own hand-logged spends, the GM anything. Players see only their own characters; the GM sees everyone.
- **Everyone's spent.** A full-screen alert for the GM, and a whispered card, when the last character's time runs out. **Complete downtime** posts a summary (with any unused time) and the Skip time clock winds through it on every screen on its own; the world clock and calendars move on at the end. **Call it off** ends it with no time passing. Earlier downtime is listed in the window.
- **For other modules.** `api.downtime` (`spend`, `remaining`, `balance`, `log`, `refund`, `current`, `open`, and for the GM `start`, `complete`, `cancel`) and `downtimeStarted/Spent/Refunded/AllSpent/Completed/Cancelled` hooks, so downtime actions elsewhere can spend the time into the log. No downtime actions are built in.
- Skip time shows days on the amount once past 24 hours ("+5d 3h"), and fires a `cpr-neon-hub.timeSkipped` hook when the clock has moved.

## 1.10.0

- **Households.** A home several characters share, set up by the GM on the Lifestyle window's new **Households** tab: pick the home from the catalog (and its rent, if different), who lives there, and how rent is paid. **Split evenly** puts a share in each inhabitant's bill; **one character pays** puts it all in the payer's; **pool** lets anyone chip in from their wallet during the month until it's covered, with a chat note for each contribution.
- Inhabitants see the household as their home on the Expenses tab, with their share, the payer, or the pool and a **Chip in** button.
- **Three weeks in a home (2070s).** Moving in is dated on the character's calendar (adding or switching on a home, joining a household). In the rent-day Humanity check, a new *Living-space tax this month* choice starts on "None: under three weeks" when they've lived there under 21 days, else on the home's tax and credit, and offers the street (6), a vehicle (3) or an upgraded vehicle (1) for a month with time in those. Kibble's tax and the rolls are unaffected.
- In the 2070s, the home's houseware slots are shared by everyone living there, CyberBeds add to how many it sleeps, and the home's Humanity tax, credit and monthly roll apply to each inhabitant; furnishings and art stay personal. Going over the home's sleepers asks the GM first.

## 1.9.2

- **2070s Kibble:** living on Kibble is now a flat **2 Humanity tax** each month plus the 1d6 for living below Good PrePak, instead of two 1d6 rolls. Kibble already on characters follows the new rule without being re-added. The rent-day check lists each tax (Kibble, home) on its own line.
- **2070s Living on the Street:** the 6 Humanity tax and the megabuilding-or-worse 1d6 each month; the 3d6 for living on the streets is now the GM's tick in the rent-day check, for when it fits what happened, instead of automatic. Homes already on characters follow this too.

## 1.9.1

- **2070s catalog:** each membership shows one *Needs Kibble / Generic PrePak / Good PrePak / Fresh Food* badge, with a lock when the character's lifestyle is below it, instead of the 2045 "in packages from tier" badge as well.
- Item descriptions in the Lifestyle window no longer show a stray space before punctuation after bold text (both eras).
- The rent-day Humanity check lines its two columns up at the top.
- README: screenshots of the 2070s catalog and the rent-day Humanity check.

## 1.9.0

Lifestyle for the 2070s, from a Living & Humanity Rework homebrew, alongside the 2045 Lifestyle.

- **Lifestyle era.** A world setting picks the era per campaign: **2045 (Time of the Red)**, the original catalog and the default, or the **2070s**. World homebrew can belong to one era or both.
- **Neon Hub: Lifestyle (2070s)** compendium, 88 items: the four 2070s lifestyle packages with their stat changes; memberships and health plans by lifestyle tier with their skill bonuses and arrival rolls; transit from the bus to the lifetime Delamain Excelsior, four fuels, a screamsheet, loan sharks and bank loans; real estate from the street to North Oak with houseware slots and Humanity tax or credit, and Living in a Ship; nine furnishing sets with their Humanity modifiers; houseware; art pieces; therapy and Immunoblockers for reference; homebrew templates. The existing pack is now labelled Lifestyle (2045).
- **Rent day (2070s).** Memberships bought mid-month start on rent day, and lapse when the lifestyle drops below them. Paying opens the month's **environmental Humanity check**: the GM ticks what happened, Neon Hub fills in what the lifestyle brings, rolls it all with the furnishing modifiers, housing tax or credit and displayed art, adds Living the good life when earned, and applies the net through the Humanity ledger.
- **Humanity incidents.** One-time Humanity Loss and Gain rolls for any characters, from the incident tables or custom dice.
- **Houseware and art.** Housing has slots, houseware fills them, and the Lifestyle window shows slots, sleepers, furnishings and art on display. **Make art** pays the materials, rolls the art skill against the quality's DV and adds the piece; music and acting can be performed for more.
- New item settings: era, up-front price, housing slots, Humanity tax and credit, the monthly Humanity effect, furnishing quality and modifiers, houseware slots, displays and extra sleepers, art Humanity. Cabs can be called like health plans.
- New icons for houseware, art, ships, megabuildings, Delamain, therapy and more.

## 1.8.0

- **Pop the month out.** A button beside the month picker moves the month grid into its own resizable window, so the calendar window keeps the date, time, rent, forecast and notes without crowding. Popped out, each day names its weather under the date. The two windows stay in step (pick a day in the month to read its notes; the GM's double-click still sets the date), and closing the month window docks it again. Each user's choice is remembered.

## 1.7.0

Night City weather on the calendar, from R. Talsorian's free Night City Weather.

- **Planned weather.** The GM plans weeks of weather per calendar from the DLC's tables: each day a temperature and a sky for the season, and Strange Weather on a 6 with its duration. Short events get a time of day; multi-day ones (flooding, inversion smog, cold snaps, heat waves, blackouts) carry on across the days. It can keep itself planned five weeks ahead as the date moves.
- **Turn weather off.** Any condition can be unticked so it's never rolled (rolls on it are rolled again), with a 2070s preset that drops radioactive windstorms and blood rain.
- **Hidden notes.** Each day's weather is a GM note on that day, with how it plays at the table (in Neon Hub's own words, with CP:R pages), revealed to players with the eye button.
- **On the calendar.** Weather icons and temperatures on each day, multi-day events as a coloured band across the days. The GM sees the real weather, players what they'd know: past days, today, and the forecast.
- **Weekly forecast.** On a set weekday players get a seven-day forecast, also posted to chat: reliable for tomorrow, shakier further out, temperatures as ranges, short strange weather as a chance that may be a false alarm, obvious multi-day storms called, blackouts never. Today's real weather is always shown.
- API: `weather()`, `planWeather()`, `postForecast()`.
- The calendar window opens a little taller to fit the forecast.

## 1.6.2

- **Fixed: Lifestyle and Headquarters tabs did nothing on Foundry v12**, and neither did Lifestyle's **Browse catalog** button. Foundry's own windows claim clicks on anything marked as a "tab" action and handle them their own way, so Neon Hub's tab switching never ran. The catalog, bills, month overview and every HQ tab open again.

## 1.6.1

- **Fixed: shop buttons didn't list Neon Market shops set up on tokens.** Neon Market's shop settings open from the token HUD, and an unlinked token (how Cyberpunk RED NPCs come by default) keeps its shop on the token, not on the actor in the Actors directory, which was the only place the list looked. The list now also shows those token shops, grouped by scene, and the button opens that token's shop.
- **Closed shops are listed too.** The list only showed shops ticked *Open for business*, and Neon Market starts shops closed. It now lists every shop, marks closed ones, and warns on a button whose shop is closed (players clicking it would get "shop closed").
- **Dropping a shop's actor now makes a shop button**, open or closed, on the button list or a button's drop zone. Dropping an actor that isn't a shop on a shop button says so instead of doing nothing, and a drop that fails shows the error.
- Each drop zone says what it takes ("Or drop a shop's actor here", "Or drop a scene here", …).
- The hub editor no longer breaks for shop buttons when Neon Market is disabled.

## 1.6.0

- **Skip time.** A Cyberpunk 2077-style time skip, from the **Skip** button on the calendar's time strip (GM) or `skipTime()` in the API. It opens on everyone's screen: players drag the hand around a 24-hour dial and vote, everyone sees the votes and the group's call (the median vote), and the GM goes with the call, any one vote or their own dial. Then every screen winds the clock through the skip: the sky over a Night City skyline turns from day to night, the sun and moon rise and set (sun times from SmallTime, the moon from its real phase), and each sunrise, sunset, moonrise, moonset and midnight is called out as it passes. The world clock moves on at the end, so calendars change day as usual.

## 1.5.0

The calendar runs on SmallTime's clock.

- **Days follow the world clock.** With [SmallTime](https://github.com/unsoluble/smalltime) 1.24.0 (its last release for Foundry v12) enabled, each calendar moves on a day whenever the world clock passes midnight, whatever moved it: SmallTime, the calendar, a macro or combat. Rent days, bills and HQ months run as usual, and going back past midnight moves the calendars back. Each calendar can opt out with **Moves with the world clock** in its settings.
- **Time controls in the calendar.** A time strip under the date shows the time to the GM, and to players when SmallTime lets them see the clock. The GM gets SmallTime's small and large steps, a day/night slider for the time of day, and a button that shows or hides SmallTime's window. SmallTime's window and darkness link follow along.
- **SmallTime shows the real Moon.** SmallTime's moon phase, and the moonlight darkness that goes with it, is set to the real Moon on the date of the first calendar that follows the clock (a world setting turns this off).
- API: `time()`, `advanceTime(minutes)` and `setTime("HH:MM")`.

## 1.4.1

- **Fixed: hovered buttons didn't light up.** Neon Hub changed only the tile's mesh, and Foundry v12 redrew the tile from its own texture straight away. The lit image now goes on both, the way Monk's Active Tile Triggers swaps tile images, and the pointer is read the way MATT reads it for its hover triggers. No rebuild needed if you rebuilt for 1.4.0.
- New console helper for troubleshooting: `game.modules.get("cpr-neon-hub").api.hoverStatus()`.

## 1.4.0

Hub buttons react to the pointer.

- **Hand cursor.** Working buttons now show Monk's Active Tile Triggers' pointer cursor. Their tiles trigger on click and hover, with landings that keep hovering from running the click actions.
- **Lit buttons.** Each working button gets a second, lit image: the button inverted into its accent colour, dark text and icon, and the second accent on its border and corner stripe (picture buttons get an accent wash over the picture). It's swapped in on each player's own screen while they hover, so it works for players while the GM is online and nobody sees anyone else's hover. Turn it off per page with **Light buttons up under the pointer**.
- Existing hub pages need one **Rebuild** to get both.

## 1.3.1

- **Fixed: building a hub page failed with "FP is undefined" on Foundry v12, and browse buttons did nothing.** Neon Hub looked up Foundry v12's FilePicker, TextEditor and FormDataExtended in a way that only works in v13. This also broke the hub editor's image and sound pickers, the HQ picture picker, dragging documents into the hub editor, HQ and calendar notes, links in notes, and saving Lifestyle item settings. All fixed, and uploads on The Forge go to your asset library.

## 1.3.0

One look across Neon Hub, and a door to Night City Messenger.

- **Night City Messenger buttons.** A new hub button action and MATT action, *Open Night City Messenger*, open the clicker's Agent inbox, a new message or contacts, or (GM) Network Management and the Admin Panel, from christinophrappuccino's [Night City Messenger](https://github.com/christinophrappuccino/night-city-messenger) module, installed alongside. The starter hub page has a Messenger button, and the API adds `openMessenger` and `showMessenger`.
- **Night City chrome theme.** The calendar's look as a theme for hub pages, Headquarters and Lifestyle: black chrome, notched corners with an accent stripe, uppercase Tektur titles and scanlines. It's the default for new pages and HQs and for the Lifestyle window; existing pages and HQs keep their theme.
- **Calendar styling everywhere.** Every Neon Hub window has the calendar's title bar; Headquarters and Lifestyle get notched panels, cards and buttons, `//` kickers and Tektur labels in any theme; the hub editor, item settings, dialogs and chat cards match.
- **Icons** redrawn as notched black chrome tiles to match.
- README screenshots updated, with a landing page and the chrome theme.

## 1.2.0

Calendar: group calendars that run the rent month, with the real Moon.

- **Calendar window.** One calendar per group, each with its own date, color, players and rent day. The GM shifts dates (±1 day, ±7 days, ±1 month), targets a day or double-clicks it, and posts the date to chat. Players see their calendars read-only and get a notice when the date changes. Other groups' dates show as markers on the grid. Opens from the left toolbar, a new *Open calendar* hub button and MATT action, the API, or the Lifestyle window.
- **Day notes.** Click a day to read and write its notes, Simple Calendar style. The GM's notes are hidden until made visible to players; players write their own, private until shared with their group. The GM sees and manages them all. Days with notes are marked on the grid, and dragged-in journals, actors and items become links.
- **Rent day.** Each calendar counts down to its rent day and marks it on the grid. Passing it starts the month for that calendar's characters (lifestyle bills due, or charged automatically with the new setting) and Headquarters (Morale Boost Humanity, rent due), and posts a rent-day notice. Jumping several months asks whether to bill each month or just skip the time. **To rent day** jumps straight there.
- **Lifestyle runs on the calendar.** Months are named after the character's calendar ("November 2045"), the window shows days to rent day, and characters who missed several rent days owe each month (installment loans count down month by month). Worlds without a calendar keep the **New month** counter.
- **Headquarters** can be tied to a calendar on their Setup tab and show the days to rent day.
- **The Moon.** Every day shows the real Moon's phase, computed with Meeus's *Astronomical Algorithms* method (new, quarter and full moons to within a minute or two), counted in Night City's time zone (a world setting).
- Layout and look follow Vokashu's Cyberpunk Calendar, rebuilt for Neon Hub; bundles the Tektur font (SIL Open Font License).

## 1.1.1

- **Lavish Luxury** furniture now costs 10,000eb (it was 100eb, cheaper than the +2 set). Copies already added to characters or imported into a world keep their old price; fix those by hand or re-add them from the compendium.

## 1.1.0

Lifestyle: rent and monthly expenses for every character.

- **Lifestyle window.** Each character's housing, lifestyle package, memberships, health plans, screamsheets, transit, fuel, loans and furnishings, with the month's bill, wallet and status. Open it from a hub button, the character sheet, the Actors sidebar or the Headquarters screen.
- **Equippable lifestyle items.** Lifestyle items are Cyberpunk RED gear: equipping one makes it active, so it's billed each month and its stat and skill bonuses apply; switching it off stops both. Only one lifestyle package is active at a time.
- **Monthly billing.** Players pay their own bill, or the GM bills everyone. Payments go through the CPR wealth ledger with a chat receipt. Installment loans count down and clear themselves. Wallets can go into debt (a world setting can turn that off). A month overview shows the GM who has paid.
- **Lifestyle compendium.** 72 items rewritten from the Datapool: Lifestyles homebrew (aru.guy & Henzard): 11 homes with purchase prices, core and "+" membership lifestyle packages, memberships, Trauma Team and other health plans with a response-time roll, 7 screamsheets, transit passes, fuel, loan-shark and car loans, and 9 furniture sets. Fixes the original's Streetwise bonus, which never applied.
- **Homebrew.** A template for every category, a "New homebrew item" button, and a Lifestyle settings form on any gear item's sheet for monthly cost, category and rules.
- **Street Goods & Lifepath compendium.** One-time items: 8 homebrew street drugs with their effects, Rough Night and Living the Good Life conditions, 15 food and livestock items, 5 home goods, and 8 Local Expert districts not in the core skill list.
- **Integration.** A new hub button action and MATT action, *Open Lifestyle*. Headquarters crew get the Morale Boost lifestyle discount automatically. Active furnishings add to the Headquarters' monthly Humanity roll. "New month" can roll every Headquarters' month too. The actor's own `system.lifestyle` fields are kept in sync.
- Tooling: unit tests, a pre-release check, and compendium packs built from JSON sources with Foundry's CLI.

## 1.0.0

First release, for Foundry VTT v12, Cyberpunk RED - CORE 0.92 and Monk's Active Tile Triggers 12.02+.

- Hub page editor with live preview, eight themes, background art, picture buttons, four button sizes, grid or hand-placed layout.
- Builds a hub scene of locked Monk's Active Tile Triggers click tiles and rebuilds it in place.
- Button actions: go to a scene, open a journal or page, open a character sheet (or the clicker's own), open a Neon Market shop, open a Headquarters, play a sound, control a playlist, show an image, run a macro; per-button click sounds; GM-only buttons.
- Two new MATT actions, usable on any tile: Open Neon Market shop and Open Headquarters.
- Headquarters screen from *No Place Like Home*: HQ IP awards and history, all twelve Improvements and their Upgrades, ten Morale Boost levels, rent and access status, Server Room eurobucks through the CPR wealth ledger, monthly Humanity roll with the Humanity ledger, player purchase proposals confirmed by the GM.
