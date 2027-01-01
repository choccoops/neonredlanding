"""Builds Neon Hub's 2070 item packs from the 2070 Item Compendium (the book's own markup and data modules).

Run: python3 -I items2070.py <module root> <book source dir>
Writes packs/_source/items-2070 (Items), packs/_source/rides-2070 (vehicles, ACPAs and cyberpets as Actors for
Neon Vehicles, whose data tools/vehicle-flags.mjs adds, and the older vehicle sheet) and packs/_source/dv-tables-2070 (the 2070 Core Rules' range tables as CPR DV tables).
Ids are derived from names, so re-running keeps every document's id. Items carry Active Effects read from the
book's own "+2 Stealth"-style lines. Icons point at the CPR system's own; nothing else comes from its packs.
"""
import glob, hashlib, html, json, os, re, shutil, string, subprocess, sys

ROOT, BOOK = sys.argv[1], sys.argv[2]
sys.path[:0] = [os.path.join(BOOK, "data"), os.path.join(BOOK, "notes")]
import range_tables as RT
import src_house as HOUSE, src_exotics as EXO, src_pets as PETS, src_sof as SOF
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import icons2070 as ICONS
import as_written as AW

MOD = "cpr-neon-hub"
SYS = "systems/cyberpunk-red-core/icons/compendium"
MIGRATION = {"cyberpunk-red-core": {"_migration": {"current": 50}}}
SOURCE = "Item Compendium (2070)"
ASSETS = f"modules/{MOD}/assets/items"
B62 = string.ascii_letters + string.digits


def rid(*parts):
    h = int(hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest(), 16)
    out = ""
    for _ in range(16):
        h, r = divmod(h, 62)
        out += B62[r]
    return out


# ------------------------------------------------------------------ text
def strip(s):
    return re.sub(r"\s+", " ", str(s or "").replace("\u200b", "")).strip()


def inline(s):
    s = html.escape(strip(s), quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
    return s


def plain(s):
    return re.sub(r"\*+", "", strip(s)).strip(" ◆").strip()


def para(*parts):
    return "".join(f"<p>{p}</p>" for p in parts if p)


CATEGORY = {"free": 0, "dirt cheap": 5, "cheap": 10, "everyday": 20, "costly": 50, "premium": 100, "expensive": 500,
            "very expensive": 1000, "v. expensive": 1000, "v.exp": 1000, "luxury": 5000, "super luxury": 10000, "s. luxury": 10000}


def price(s):
    s = strip(s)
    m = re.search(r"(\d[\d,.]*)\s*eb", s)
    if m:  # one cost is printed "1.000eb"
        return int(re.sub(r"[,.]", "", m.group(1)))
    low = s.lower()
    for k in sorted(CATEGORY, key=len, reverse=True):
        if k in low:
            return CATEGORY[k]
    return 0


def num(s, default=0):
    m = re.search(r"-?\d+", str(s or ""))
    return int(m.group()) if m else default


# ------------------------------------------------------------------ the book's markup
def read_markup():
    """Tables, weapon cards and paragraphs, each with where it sits in the book."""
    lines = open(os.path.join(BOOK, "out", "compendium_markup.txt"), encoding="utf-8").read().split("\n")
    where = {"chapter": "", "h1": "", "h2": "", "h3": "", "tag": ""}
    out = []
    i = 0
    while i < len(lines):
        l = lines[i]
        if l.startswith("@chapter"):
            where = {"chapter": l.split("|")[1].strip(), "h1": "", "h2": "", "h3": "", "tag": ""}
        elif l.startswith("# "):
            where.update(h1=l[2:].strip(), h2="", h3="", tag="")
        elif l.startswith("## "):
            where.update(h2=l[3:].strip(), h3="")
        elif l.startswith("### "):
            where.update(h3=l[4:].strip())
        elif l.startswith("@tag "):
            where["tag"] = l[5:].strip()
        elif l.startswith("@card "):
            out.append(dict(where, kind="card", card=json.loads(l[6:])))
        elif l.startswith("@table"):
            title = re.search(r"title=(.+?)(?: size=| align=| widths=|$)", l)
            j = i + 1
            while j < len(lines) and not lines[j].startswith("|"):
                j += 1
            rows = []
            while j < len(lines) and lines[j].startswith("|"):
                rows.append([c.strip() for c in lines[j].strip().strip("|").split("|")])
                j += 1
            out.append(dict(where, kind="table", title=title.group(1).strip() if title else "", header=rows[0], rows=rows[1:]))
            i = j
            continue
        i += 1
    return additions(out, "\n".join(lines))


PISTOL_DVS = ["13", "15", "20", "25", "30", "35", "—", "—"]
RIFLE_DVS = ["17", "16", "15", "13", "15", "20", "25", "30"]
VEHICLE_HEADER = ["Vehicle", "Cost", "Nomad", "SDP", "SP", "Seats", "MOVE", "Speed", "Type, upgrades & notes"]
AIR, LAND = ["**Air Vehicles**"] + [""] * 8, ["**Land Vehicles**"] + [""] * 8
ADDITIONS = [
    ("Weapons", "Pistols", "card", {
        "name": "Microwaver", "cost": "500eb (Expensive)", "tier": "grn", "skill": "Handgun", "range": "Pistol", "damage": "None", "rof": "1",
        "hands": "1", "capacity": "8 (battery)", "modes": "None", "conceal": "Yes", "slots": "0", "attachments": "None", "mods": "None", "fab": "",
        "special": "No damage. On a hit, the target rolls DV15 Cybertech or the GM switches off 2 pieces of their cyberware or electronics for "
                   "1 minute; a disabled cyberlimb hangs limp. Hardened chrome shrugs it off. Its 8-shot battery recharges in an hour; spare packs 50eb.",
        "flavor": "A pistol-sized pulse emitter that cooks circuits and leaves the meat alone.", "dvs": PISTOL_DVS,
        "class": "Exotic Very Heavy Pistol"}),
    ("Weapons", "Pistols", "card", {
        "name": "Shrieker", "cost": "500eb (Expensive)", "tier": "grn", "skill": "Handgun", "range": "Pistol", "damage": "None", "rof": "1",
        "hands": "1", "capacity": "8 (battery)", "modes": "None", "conceal": "No", "slots": "0", "attachments": "None", "mods": "None", "fab": "",
        "special": "No damage. On a hit, the target rolls DV15 Resist Torture/Drugs or suffers Damaged Ear (no Bonus Damage). Without ear "
                   "protection, so do you. Its 8-shot battery recharges in an hour; spare packs 50eb.",
        "flavor": "A sonic projector for crowds and doorways. Buy the earplugs first.", "dvs": PISTOL_DVS,
        "class": "Exotic Very Heavy Pistol"}),
    ("Weapons", "Machine Guns", "card", {
        "name": "Techtronika BMG-570", "cost": "1,000eb (V. Expensive)", "tier": "yel", "skill": "Heavy Weapons", "range": "Assault Rifle",
        "damage": "5d6", "rof": "1", "hands": "2", "capacity": "500", "modes": "Autofire (Assault Rifle 4), Suppressive Fire", "conceal": "No",
        "slots": "0", "attachments": "Bipod", "mods": "None", "fab": "",
        "special": "Belt-fed from a 500-round box: single shots use Heavy Weapons, Autofire and Suppressive Fire use Autofire. BODY 11+ unless "
                   "mounted. Deploying the bipod is an Action, and it stays mounted until you move. Fits a Vehicle Heavy Weapon Mount. "
                   "The Silver finish changes nothing but the price of a repaint.",
        "flavor": "Standard on Kaukaz armored pickups. Water-cooled barrel, 500-round box.", "dvs": RIFLE_DVS,
        "class": "Exotic Assault Rifle (belt-fed)  •  POWER"}),
    ("Cyberware", "Internal Body Cyberware", "table", (
        ["Cyberware", "Install", "Cost", "HL", "Slots", "Effect", "Source"],
        ["Bodyweight Autoinjector", "Clinic", "500eb", "3 (1d6)", "1",
         "Holds one dose of a drug or Pharmaceutical under the skin. Release it without an Action once a Turn, or set it at install to fire on "
         "its own the moment you're Seriously Wounded. Refilling it takes an Action with an Airhypo.", ""])),
    ("Cyberware", "Cyberlimbs & Options", "table", (
        ["Cyberware", "Install", "Cost", "HL", "Slots", "Effect", "Source"],
        ["Rocklin Augmentics Skydrivers", "Hospital", "2,500eb (V. Expensive)", "14 (4d6)", "0, gives 3",
         "Paired cyberlegs, priced and HL'd as one item, each with 3 option slots and a fixed Jump Booster (no HL, no slot). Falls deal damage "
         "as if they were 4m/yds shorter. Out of production since Rocklin folded; Militech bought the last stock for its Phoenix units.", ""])),
    ("Cyberware", "Borgware", "table", (
        ["Cyberware", "Install", "Cost", "HL", "Slots", "Effect", "Source"],
        ["Integrated Zetatech CyberConductor", "Hospital", "5,000eb", "14 (4d6)", "0",
         "Borgware; needs an Integrated Netstation and two or more integrated decks. Your integrated decks run as one: Programs and Hardware in "
         "any of them count as installed in the deck you Jack In with. Once per Turn, derez one of your Programs and rez another in the same NET "
         "Action. Overheat or Short Circuit on one deck hits them all.", ""])),
    # Liveries the book doesn't list: the same vehicle in a force's colors, on the base model's numbers.
    ("Vehicles", "", "table", (VEHICLE_HEADER, AIR, [
        'Militech Manticore "MaxTac"', "80,000eb", "10 (MaxTac)", "120", "15", "10", "40", "200 mph",
        "*AV-4 Multipurpose Aerodyne.* Upgrades: Armored Chassis, Bulletproof Glass [x2], Bulwark Armor, Communications Center, CrystalDome, "
        "Heavy Chassis, TUp (Uses Autofire [Machine Gun 5]) Onboard Machine Gun (w/ Autoloader), Reinforced Thrusters, Seating Upgrade [x2]. "
        "The Manticore in MaxTac's black and blue: the one that lands when a cyberpsycho call goes out."])),
    ("Vehicles", "", "table", (VEHICLE_HEADER, AIR, [
        'Militech Manticore "Herakles" (MaxTac)', "63,000eb", "10 (MaxTac)", "120", "13", "8", "40", "200 mph",
        "AV-4: Armored Chassis, Bulletproof Glass, Heavy Chassis, Seating Upgrade, Onboard Machine Gun, Vehicle Heavy Weapon Mount. "
        "The older Herakles airframe MaxTac keeps flying as a second-line squad carrier."])),
    ("Vehicles", "", "table", (VEHICLE_HEADER, LAND, [
        'Villefort Columbus V340-F NCPD "Tactical"', "52,000eb", "7 (NCPD)", "70", "13", "8", "20", "100 mph",
        "Compact Groundcar: Armored Chassis, Bulletproof Glass [x2], Combat Plow, Communications Center, Heavy Chassis, Reinforced Tires, "
        "Seating Upgrade [x3]. The NCPD's tactical van: a driver, a shotgun seat and a squad of six on benches in the back."])),
    ("Vehicles", "", "table", (VEHICLE_HEADER, LAND, [
        'Chevillon Centurion 1000 "REO Meatwagon"', "41,500eb", "6 (REO)", "70", "—", "2", "25", "125 mph",
        "Compact Groundcar: Ambulance Conversion, Combat Plow, Heavy Chassis, Improved Engine. A decades-old box ambulance on a truck "
        "frame, the kind REO still runs on its city contract in the 2070s. Its bay has beds for 4 patients and seats for 2 medics, with a "
        "cryopump, a medscanner and a Medtech Bag aboard. No armor, and the glass is only glass."])),
    ("Vehicles", "", "table", (VEHICLE_HEADER, LAND, [
        'Chevillon Thrax 388 Jefferson "Combat Cab"', "46,500eb", "7 (Combat Cab)", "70", "13", "5", "20", "100 mph",
        "*Compact Groundcar.* Upgrades: Armored Chassis, Bulletproof Glass [x2], Combat Plow, Communications Center, Heavy Chassis, "
        "Reinforced Tires. The battledrivers' cab: it takes a fare anywhere in the city, the Combat Zone included."])),
    ("Vehicles", "", "table", (VEHICLE_HEADER, LAND, [
        'Chevillon Emperor 620 Ragnar "Combat Cab"', "47,500eb", "7 (Combat Cab)", "70", "13", "5", "20", "100 mph",
        "*Compact Groundcar.* Upgrades: Armored Chassis, Bulletproof Glass [x2], Combat Plow, Communications Center, Heavy Chassis, "
        "Onboard Machine Gun, Reinforced Tires, Smuggling Upgrade. The big cab, for big fares and bad districts."])),
    ("Iconics", "", "table", (VEHICLE_HEADER, [
        "Quadra Turbo-R “Bigfoot” (Sasquatch’s Cab)", "Not for sale (Super Luxury)", "10 (Combat Cab)", "50", "13", "4", "80", "400 mph",
        "*Iconic Super Groundcar.* Upgrades: Armored Chassis (w/ Stalwart Shell), Bulletproof Glass [x2], Communications Center, "
        "TUp (Turbocharged) Improved Engine, NOS [x3], Seating Upgrade, Security Upgrade (Advanced). Also: TUp (Improved) Racing Tires. "
        "Racing tires: +2 to Maneuvers on pavement. Ablation to its SP is 1 less (min 0). Basic driving needs Drive Land Vehicle Skill "
        "Base 14. A supercar in a Combat Cab's paint, checkered band, meter and roof light: nobody expects the taxi to do 400. It answers "
        "one call in a thousand, and only Sasquatch drives it."])),
]


def additions(events, raw):
    """The ADDITIONS the book hasn't printed yet, as events the router reads like the book's own."""
    have = {plain(n).lower() for n in re.findall(r'"name": "([^"]+)"', raw)} | {plain(l.split("|")[1]).lower() for l in raw.split("\n") if l.startswith("| ")}
    for chapter, h1, kind, data in ADDITIONS:
        where = {"chapter": chapter, "h1": h1, "h2": "", "h3": "", "tag": ""}
        name = data["name"] if kind == "card" else data[-1][0]  # a table's last row; a vehicle's first is its group
        if name.lower() in have:
            continue
        NOTES.append(f"not printed in the book yet, using Neon Hub's entry: {name}")
        events.append(dict(where, kind="card", card=data) if kind == "card" else dict(where, kind="table", title="", header=data[0], rows=list(data[1:])))
    return events


# ------------------------------------------------------------------ documents
ITEMS, ACTORS, FOLDERS = {}, {}, {}
DUPES = []
NOTES = []


def folder(pack, path, color=None):
    """A folder (and its parents) in a pack; path is a tuple of names."""
    parent = None
    for depth in range(1, len(path) + 1):
        key = (pack,) + tuple(path[:depth])
        if key not in FOLDERS:
            fid = rid("folder", *key)
            FOLDERS[key] = {"_id": fid, "_key": f"!folders!{fid}", "name": path[depth - 1],
                            "type": "Actor" if pack == "rides-2070" else "Item", "folder": parent, "sorting": "a",
                            "sort": len(FOLDERS) * 100, "color": color if depth == 1 else None, "description": "", "flags": {}}
        parent = FOLDERS[key]["_id"]
    return parent


def source_html(where=""):
    return f"<p><small>{html.escape(SOURCE)}{' • ' + html.escape(where) if where else ''}</small></p>"


# The book's few mentions of where an entry was first printed: Neon Hub keeps the 2070 wording only.
TEXT_FIX = [(" (The DLC's summary table says 2 slots; its full entry says 3.)", ""),
            ("(Corgo's Projectile Launch System)", "(Projectile Launch System)"),
            ("the CEMK Neuroport Cyberdeck Port", "the Neuroport Cyberdeck Port"),
            # the Militech-internal Basilisk's launcher, as older printings had it
            ("Multi-Swarm Launcher", "Mini-Swarm Launcher"),
            # punctuation that cut a model's upgrade list short: the Trailbruiser's, and the Garbage Aerozep's
            ("Bulwark Armor [x2]. Combat Plow", "Bulwark Armor [x2], Combat Plow"),
            ("Titanic Hull**Room", "Titanic Hull. **Room")]


def fix_text(s):
    for old, new in TEXT_FIX:
        s = s.replace(old, new)
    return s


# The system's own icon for a piece it also carries, where the type's default would be a blank box.
NAMED_ICONS = {"ion cuffs": f"{SYS}/gear/handcuffs.svg", "timewarp": f"{SYS}/drugs/generic_street_drugs.svg",
               "smart ears": f"{SYS}/gear/auto_leveldampeningear_protectors.svg",
               "mercurius cyberchair": f"{ASSETS}/gear/cyberchair.svg", "spider cyberchair": f"{ASSETS}/gear/cyberchair.svg"}


# Items Neon Hub already ships (Street Goods, Lifestyle 2070s, Fashion 2070s) aren't repeated here.
ELSEWHERE = set()
SKIPPED = []


def load_elsewhere():
    for pack in ("street-goods", "lifestyle-2070", "fashion-2070"):
        for f in glob.glob(os.path.join(ROOT, "packs/_source", pack, "*.json")):
            d = json.load(open(f, encoding="utf-8"))
            if "system" in d:
                ELSEWHERE.add(d["name"].lower())


def item(type_, name, system, desc, path, src="", tag="", img=None, flags=None, effects=None):
    name = plain(name)
    if not name:
        return None
    if name.lower() in ELSEWHERE and type_ != "vehicle":
        SKIPPED.append(name)
        return None
    key = (type_, name.lower())
    if key in ITEMS:
        DUPES.append(f"{type_}: {name} ({' / '.join(path)})")
        return ITEMS[key]
    iid = rid("item", type_, name.lower())
    system = dict(system)
    desc = fix_text(desc)
    system.setdefault("description", {"value": desc + source_html(path[0])})
    system.setdefault("sources", [{"book": SOURCE, "page": 0}])
    system.setdefault("revealed", True)
    system.setdefault("favorite", False)
    img = img or NAMED_ICONS.get(name.lower())
    if type_ == "cyberware" and not img:
        img = cyber_img(name, system.get("type"), path)
    if type_ == "itemUpgrade" and not img:
        kind, rel = ICONS.upgrade_icon(name, path, SYSDIR)
        img = f"{SYS}/{rel}" if rel else f"{ASSETS}/upgrades/{kind}.svg"
    if effects == [{"_none": True}]:
        effects, skip_fx = [], True
    else:
        skip_fx = False
    doc = {"_id": iid, "_key": f"!items!{iid}", "name": name, "type": type_, "img": img or IMG.get(type_, f"{SYS}/default/Default_Gear.svg"),
           "folder": folder("items-2070", path, COLORS.get(path[0])), "sort": len(ITEMS) * 10,
           "system": system, "effects": effects or [], "flags": {**MIGRATION, MOD: {"source2070": {"book": SOURCE, "chapter": path[0]}, **(flags or {})}},
           "ownership": {"default": 0}}
    borg = COUNTS_AS_BORGWARE.search(desc) if type_ in ("cyberware", "itemUpgrade") else None
    if borg:
        doc["flags"][MOD]["countsAsBorgware"] = True
        if borg.group(1):
            doc["flags"][MOD]["borgwareCount"] = 2  # a pair sold as one item: two pieces of Borgware
    if not effects and not skip_fx:
        usage, doc["effects"] = effects_for(doc, desc, path)
        if usage:
            system["usage"] = usage
        if doc["effects"] and type_ == "itemUpgrade":
            doc["flags"][MOD]["fittedEffects"] = True
            if name in NEEDS_HOST_EFFECT:
                doc["flags"][MOD]["needsHostEffect"] = True
    ITEMS[key] = doc
    return doc


# ------------------------------------------------------------------ Active Effects
# Read from the book's own bonus lines ("+2 Stealth", "COOL and TECH −2"), in CPR 0.93.2's effect format.
STAT_KEYS = {"REF": "ref", "DEX": "dex", "MOVE": "move", "BODY": "body", "COOL": "cool", "TECH": "tech", "INT": "int", "WILL": "will"}
SKILLS = ["Accounting", "Acting", "Air Vehicle Tech", "Animal Handling", "Archery", "Athletics", "Autofire", "Basic Tech", "Brawling", "Bribery",
          "Bureaucracy", "Business", "Composition", "Conceal/Reveal Object", "Concentration", "Contortionist", "Conversation", "Criminology",
          "Cryptography", "Cybertech", "Dance", "Deduction", "Demolitions", "Drive Land Vehicle", "Education", "Electronics/Security Tech",
          "Endurance", "Evasion", "First Aid", "Forgery", "Gamble", "Handgun", "Heavy Weapons", "Human Perception", "Interrogation",
          "Land Vehicle Tech", "Library Search", "Lip Reading", "Local Expert", "Martial Arts", "Melee Weapon", "Paint/Draw/Sculpt", "Paramedic",
          "Perception", "Personal Grooming", "Persuasion", "Photography/Film", "Pick Lock", "Pick Pocket", "Pilot Air Vehicle", "Pilot Sea Vehicle",
          "Play Instrument", "Resist Torture/Drugs", "Riding", "Sea Vehicle Tech", "Shoulder Arms", "Stealth", "Streetwise", "Tactics", "Tracking",
          "Trading", "Wardrobe & Style", "Weaponstech", "Wilderness Survival"]
COMBAT = {"Initiative": ("bonuses.initiative", "combat"), "Aimed Shots": ("bonuses.aimedShot", "combat"), "Aimed Shot": ("bonuses.aimedShot", "combat"),
          "Melee": ("bonuses.melee", "combat"), "Ranged": ("bonuses.ranged", "combat"), "Ranged Attacks": ("bonuses.ranged", "combat"),
          "Single Shot": ("bonuses.singleShot", "combat"), "Speed": ("bonuses.speed", "netrun"),
          "everything": ("bonuses.allActions", "misc"), "all Actions": ("bonuses.allActions", "misc"),
          # The book's other wordings for the same bonuses. CPR adds Single Shot's to Single and Aimed Shots alike.
          "melee attacks": ("bonuses.melee", "combat"), "Single and Aimed Shots": ("bonuses.singleShot", "combat"),
          "sight-based Perception": ("bonuses.perceptionSight", "skill"),
          # A Role Ability a piece of chrome adds to.
          "Surgery": ("bonuses.surgery", "role")}


def slugify(name):
    """CPR's own skill-key rule (SystemUtils.slugify), so a skill effect lands where the roll looks."""
    if name in ("Conceal/Reveal Object", "Paint/Draw/Sculpt", "Resist Torture/Drugs"):
        s = name.replace(" ", "").replace("/", "Or")
    else:
        s = name.replace(" ", "").replace("/", "And").replace("&", "And")
    return s[0].lower() + s[1:]


TARGETS = {**{k: (f"system.stats.{v}.value", "stat") for k, v in STAT_KEYS.items()}, "EMP": ("system.stats.emp.max", "stat"),
           **{k: (f"bonuses.{slugify(k)}", "skill") for k in SKILLS}, "Wardrobe": ("bonuses.wardrobeAndStyle", "skill"), **COMBAT}
_T = "|".join(re.escape(t) for t in sorted(TARGETS, key=len, reverse=True))
_TLIST = rf"(?:{_T})(?![\w-])(?:\s*(?:,|/|\band\b|\bor\b|, and)\s*(?:{_T})(?![\w-]))*"
TFIND = re.compile(rf"(?:{_T})(?![\w-])")
BONUS_BEFORE = re.compile(rf"([+−-])(\d+)(?![\dd])\s+(?:more\s+)?(?:(?:to|on)\s+)?(?:(?:all|your)\s+)?({_TLIST})(?:\s+Checks?)?")
BONUS_AFTER = re.compile(rf"(?<![\w+−-])((?:{'|'.join(STAT_KEYS)})(?:\s*(?:,|/|and)\s*(?:{'|'.join(STAT_KEYS)}))*)\s+([+−-])(\d+)(?![\dd])(?!\s*(?:to|on)\b)")
# Wording that makes a bonus depend on the moment: those become toggles (skills) or are left to the table.
CONDITION = re.compile(r"\b(when|whenever|while|if|unless|against|without|with|once|until|instead|per|each|after|before|during|first|"
                       r"or more|installs?|by (?:sight|smell|hearing)|for (?:hearing|sight|smell)|for \w+ing|to (?!a max)\w+|in (?:any|a|the)\b|"
                       r"on (?:a|an|the|Move)|vs\.?|only|next|about|through|inside|jacked|except|two-handed|at \d+|within)\b", re.I)
TIMED = re.compile(r"\b(activate[sd]?|as an Action|lasts|for (?:the first )?(?:\d+|one|two|three|1) (?:Rounds?|minutes?|hours?|Turns?)|for \d+ Rounds)\b", re.I)
NOT_A_CONDITION = re.compile(r"\b(?:while (?:rezzed|worn|installed|running|it runs)|worn,?|installed,?)\b", re.I)
WEAPON_SKILLS = {f"bonuses.{slugify(k)}" for k in ("Archery", "Autofire", "Brawling", "Handgun", "Heavy Weapons", "Martial Arts", "Melee Weapon", "Shoulder Arms")}
USAGE = {"cyberware": "installed", "gear": "equipped", "weapon": "equipped", "armor": "equipped", "clothing": "equipped",
         "drug": "snorted", "program": "rezzed", "itemUpgrade": "installed"}
# An upgrade's effects count while it's fitted: CPR suppresses an "installed" item's effects until something holds it, and
# Neon Hub (scripts/items/upgrade-effects.js) also while what holds it isn't worn or installed itself. So they ship switched
# on, like chrome's. (They used to ship "toggled" and off, to be ticked by hand.)
RUNNING = re.compile(r"\bwhile (?:it runs|it's running|running)\b", re.I)
# What a piece does that its text doesn't put as "+N Skill": { bucket: { key: value } }, in place of what the text reads as.
# "always" is on while installed; "situational" a tick-box on the rolls CPR offers it on; "default" a tick-box that starts
# ticked (CPR adds those to rolls that have no tick-boxes, like Interface).
FIXED_EFFECTS = {
    # Cyberware
    "C-Link Socket": {"default": {"bonuses.interface": 1}},
    "Immovable Force": {"situational": {"bonuses.autofire": 1}},  # on top of its Shock Absorber's own +1
    "Kairos 6-M": {"situational": {"bonuses.pickLock": 2, "bonuses.tactics": 2, "bonuses.perception": 2}},
    "Neo-Soviet Cyberarm": {"situational": {"bonuses.allActionsHands": -1}},
    # A penalty that only bites below a threshold (CONDITIONAL_EFFECTS): the effect is here, Neon Hub holds it back.
    "Dense Marrow": {"always": {"system.stats.ref.value": -1, "system.stats.dex.value": -1, "system.stats.move.value": -1}},
    "Heavy Subdermal Plating": {"always": {"system.stats.ref.value": -2, "system.stats.dex.value": -2, "system.stats.move.value": -2}},
    "N-Tech Barrage Cyberarm": {"always": {"system.stats.move.value": -1}, "situational": {"bonuses.allActionsHands": -1}},
    "Needle Leg": {"always": {"system.stats.move.value": -1}},
    "Oracle Cybereyes": {"situational": {"bonuses.perception": 1}},
    "Remote Sync": {"situational": {"bonuses.electronicsAndSecurityTech": 2}},
    # Enhancements
    "Clairvoyant Optics": {"situational": {"bonuses.perception": 1, "bonuses.lipReading": 1, "bonuses.concealOrRevealObject": 1}},
    "Epimorphic Skeleton": {"always": {"bonuses.maxHp": 5}},
    "Feedback Circuit": {"situational": {"bonuses.driveLandVehicle": 1, "bonuses.pilotAirVehicle": 1, "bonuses.pilotSeaVehicle": 1, "bonuses.ranged": 1}},
    "Hardpoint Bracing": {"always": {"system.stats.ref.value": 1, "system.stats.dex.value": 1, "system.stats.move.value": 1}},
    "Immune Primer": {"situational": {"bonuses.resistTortureOrDrugs": 2}},
    "Independent Tracking": {"situational": {"bonuses.perceptionSight": 1}},
    "Latency Trim": {"situational": {"bonuses.evasion": 1}},
}
# Chrome whose bonus something else adds by itself, so it carries no effect: TeleOptics' +1 to Single and Aimed Shots from
# 51 m is Neon Combat Manager's, by the distance to the target (a tick-box beside it would count it twice).
NO_EFFECTS = {"TeleOptics"}
# An Enhancement that takes the edge off its piece's own penalty: its effect only counts while that piece's is on.
NEEDS_HOST_EFFECT = {"Hardpoint Bracing"}
TICK_ATTACKS = {"bonuses.melee", "bonuses.ranged", "bonuses.aimedShot", "bonuses.singleShot"}
KEY_CATS = {**{k: c for k, c in TARGETS.values()}, "bonuses.maxHp": "combat", "bonuses.universalDamageReduction": "combat", "bonuses.autofire": "skill",
            "bonuses.interface": "role", "bonuses.allActionsHands": "misc", "bonuses.hasPainSuppression": "misc", "bonuses.perceptionSight": "skill"}
EFFECT_NOTES = []


def _clauses(text):
    """The book text as plain clauses; for drugs only the Primary effect (not the come-down or withdrawal)."""
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text)))
    t = t.replace("Land/Sea/Air Vehicle Tech", "Land Vehicle Tech, Sea Vehicle Tech, Air Vehicle Tech")
    return [c.strip() for c in re.split(r"(?<=[.;])\s+|;\s*", t) if c.strip()]


def _drug_primary(text):
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text)))
    m = re.search(r"Primary \([^)]*\):(.*?)(?:Secondary|$)", t) or re.search(r"\b\d+\s*(?:h|hours?|minutes?|minute)\s*:(.*?)(?:\bDV\d+:|$)", t)
    return m.group(1) if m else ""


def effects_for(doc, desc, path):
    """(usage, [ActiveEffect]) for an item, from its own text. Mechanics the sheet can't hold stay in the text."""
    type_, name, sysd = doc["type"], doc["name"], doc["system"]
    if type_ not in USAGE or name.startswith("ACPA ") or name in NO_EFFECTS:
        return None, []
    if type_ == "itemUpgrade" and sysd.get("type") not in ("cyberware", "armor", "clothing", "gear"):
        return None, []  # weapon, vehicle and deck upgrades improve the item, not the person
    if type_ == "program" and (sysd.get("class") not in ("booster", "defender") or "Cooldown:" in desc):
        return None, []  # attackers and Black ICE work on their target, not the runner
    text = _drug_primary(desc) if type_ == "drug" else desc
    if "at the table" in text:
        return None, []
    always, timed, situational, default_on = {}, {}, {}, set()
    fixed = FIXED_EFFECTS.get(name)
    for kind, changes in (fixed or {}).items():
        bucket = always if kind == "always" else situational
        for key, val in changes.items():
            bucket[key] = (KEY_CATS[key], val, 2)
            if kind == "default":
                default_on.add(key)
    for clause in ([] if fixed else _clauses(text)):
        # "REF, DEX and MOVE become 6 unless higher" and an implanted frame's "BODY becomes 14": a floor under the stat,
        # set before other chrome's penalties (priority 10, ahead of their ADDs at 20).
        if type_ == "cyberware" and not re.search(r"plugged in", clause):
            for m in re.finditer(rf"((?:{'|'.join(STAT_KEYS)})(?:\s*(?:,|and)\s*(?:{'|'.join(STAT_KEYS)}))*) becomes? (\d+)\b", clause):
                for st in re.findall("|".join(STAT_KEYS), m.group(1)):
                    always[f"system.stats.{STAT_KEYS[st]}.value"] = ("stat", int(m.group(2)), 4, 10)
        if type_ == "cyberware":
            # Not put as "+N to a Skill": no −2 for being Seriously Wounded; damage that got through armor, N less.
            if re.search(r"\bIgnore the Seriously Wounded Wound State\b", clause):
                always["bonuses.hasPainSuppression"] = ("misc", 1, 2)
            m = re.search(r"\bDamage after armor is (\d+) less\b", clause)
            if m:
                always["bonuses.universalDamageReduction"] = ("combat", int(m.group(1)), 2)
        if re.search(r"against (?:you|them)|no HP|without a dose|addicted|\banyone\b|to hear|\bdodging\b|\bbecomes?\b|\btargets?\b", clause, re.I):
            continue
        found = [(m, [(n, m.group(1), m.group(2)) for n in TFIND.findall(m.group(3))])
                 for m in BONUS_BEFORE.finditer(clause)]
        found += [(m, [(n, m.group(2), m.group(3)) for n in TFIND.findall(m.group(1))])
                  for m in BONUS_AFTER.finditer(clause)]
        if type_ == "cyberware" and path[-1] == "Linear Frames":
            found += [(m, [("BODY=", "", m.group(1))]) for m in re.finditer(r"\bBODY (\d+)\b(?! *[+−-])", clause)]
        for m, targets in found:
            rest = clause[:m.start()] + " " + clause[m.end():]
            rest = re.sub(r"\((?:max|min|[^)]*at most|[^)]*a max)[^)]*\)|to a max of \d+|\(once\)", " ", rest)
            # An Operating System's "while it runs" is a switch: only a program's or a worn thing's "while" is the item's own state.
            running = type_ == "itemUpgrade" and RUNNING.search(rest)
            rest = NOT_A_CONDITION.sub(" ", rest)
            cond = CONDITION.search(rest)
            timed_hit = TIMED.search(rest) or (running and not cond)
            # CPR adds a Single Shot bonus to Aimed Shots too: "+1 to Single Shot or Aimed Shot attacks" is the one bonus.
            if {"Single Shot"} < {t[0] for t in targets} and all(t[1:] == targets[0][1:] for t in targets):
                targets = [t for t in targets if not t[0].startswith("Aimed Shot")]
            for tname, sign, n in targets:
                if tname == "BODY=":
                    always["system.stats.body.value"] = ("stat", int(n), 4)
                    continue
                key, cat = TARGETS[tname]
                if cat == "stat" and (type_ == "armor" or sysd.get("type") == "armor"):
                    continue  # CPR applies armor penalties itself
                if type_ == "weapon" and (cat != "skill" or key in WEAPON_SKILLS):
                    continue  # a weapon's own attack bonuses live on the weapon
                if key == "bonuses.speed" and type_ != "program":
                    continue
                if cat == "role" and type_ != "cyberware":
                    continue  # a drug's "+1 to Surgery on you" is the surgeon's
                val = int(n) * (-1 if sign in "−-" else 1)
                if timed_hit:
                    bucket = timed
                elif cond:
                    if cat not in ("skill", "role") and not (key in TICK_ATTACKS and type_ in ("cyberware", "itemUpgrade")):
                        continue  # CPR offers a tick-box for a Skill, a Role Ability or (chrome's) an attack; Initiative's stays at the table
                    bucket = situational
                else:
                    bucket = always
                old = bucket.get(key)
                bucket[key] = (cat, (old[1] if old else 0) + val, 2)
    effects = []
    for label, bucket, disabled, sit in ((name, always, type_ == "drug", False),
                                         (f"{name} (active)", timed, True, False),
                                         (f"{name} (situational)", situational, type_ == "drug", True)):
        if not bucket:
            continue
        eid = rid("effect", doc["_id"], label)
        changes, cats, sits = [], {}, {}
        for i, (key, (cat, val, mode, *prio)) in enumerate(sorted(bucket.items())):
            changes.append({"key": key, "mode": mode, "value": str(val), "priority": prio[0] if prio else None})
            cats[str(i)] = cat
            sits[str(i)] = {"isSituational": sit and cat != "stat", "onByDefault": sit and key in default_on}
        effects.append({"_id": eid, "_key": f"!items.effects!{doc['_id']}.{eid}", "name": label, "img": "icons/svg/aura.svg",
                        "type": "base", "system": {}, "changes": changes, "disabled": disabled, "transfer": True, "origin": None,
                        "duration": {}, "description": "", "statuses": [], "tint": "#ffffff", "sort": 0,
                        "flags": {"cyberpunk-red-core": {"changes": {"cats": cats, "situational": sits}}}})
        EFFECT_NOTES.append(f"{type_:11} {label}: " + ", ".join(f"{c['key'].split('.')[-2 if c['key'].startswith('system') else -1]} {c['value']}" for c in changes))
    return (USAGE[type_] if effects else None), effects


IMG = {"weapon": f"{SYS}/default/Default_Weapon.svg", "ammo": f"{SYS}/default/Default_Ammo.svg", "armor": f"{SYS}/default/Default_Armor.svg",
       "cyberware": f"{SYS}/default/Default_Cyberware.svg", "cyberdeck": f"{SYS}/default/Default_Cyberdeck.svg",
       "program": f"{SYS}/default/Default_Program.svg", "drug": f"{SYS}/drugs/stim.svg", "gear": f"{SYS}/default/Default_Gear.svg",
       "itemUpgrade": f"modules/{MOD}/assets/items/upgrades/upgrade.svg", "vehicle": f"{SYS}/vehicles/super_car.svg"}
COLORS = {"Weapons": "#ff2a6d", "Ammo & Explosives": "#ff8a1f", "Attachments & Mods": "#f3e600", "Armor & Shields": "#8fb0cc",
          "Power Armor": "#7f9cb5", "Cyberware": "#05d9e8", "Netrunning": "#39ff88", "Gear & Goods": "#d8dbec",
          "Drugs": "#ff4fd8", "Vehicles & Upgrades": "#e8813a", "Invented Tech": "#c792ff", "Iconics": "#ffd400", "Martial Arts": "#ff4b4b"}


def fixup_defaults():
    # Use whichever default icons exist in the system (names checked against CPR 0.93.2).
    have = set(os.listdir(os.path.join(SYSDIR, "icons/compendium/default")))
    for t, path in list(IMG.items()):
        base = os.path.basename(path)
        if path.startswith(f"{SYS}/default/") and base not in have:
            alt = next((h for h in have if h.lower().startswith(base.lower().split(".")[0][:14])), "Default_Gear.svg" if "Default_Gear.svg" in have else sorted(have)[0])
            IMG[t] = f"{SYS}/default/{alt}"


SYSDIR = os.environ.get("CPR_SYSTEM", "")
# weapon icons drawn from the system's, with badges (written to assets/items/weapons at the end)
DERIVED = {}

# ------------------------------------------------------------------ weapons
WTYPE = [("very heavy melee", "vHeavyMelee"), ("heavy melee", "heavyMelee"), ("medium melee", "medMelee"), ("light melee", "lightMelee"),
         ("martial", "martialArts"), ("very heavy pistol", "vHeavyPistol"), ("heavy pistol", "heavyPistol"), ("medium pistol", "medPistol"),
         ("heavy smg", "heavySmg"), ("smg", "smg"), ("shotgun", "shotgun"), ("assault rifle", "assaultRifle"), ("machine gun", "assaultRifle"),
         ("sniper", "sniperRifle"), ("rifle", "assaultRifle"), ("crossbow", "bow"), ("bow", "bow"), ("grenade launcher", "grenadeLauncher"),
         ("rocket", "rocketLauncher"), ("missile", "rocketLauncher"), ("flamethrower", "shotgun"), ("thrown", "thrownWeapon"),
         ("pistol", "medPistol"), ("melee", "medMelee")]
AMMO_FOR = {"medPistol": ["medPistol"], "heavyPistol": ["heavyPistol"], "vHeavyPistol": ["vHeavyPistol"], "smg": ["medPistol"],
            "heavySmg": ["heavyPistol"], "shotgun": ["shotgunShell", "shotgunSlug"], "assaultRifle": ["rifle"], "sniperRifle": ["rifle"],
            "bow": ["arrow"], "grenadeLauncher": ["grenade"], "rocketLauncher": ["rocket"]}
WIMG = {"medPistol": "mediumPistol", "heavyPistol": "heavyPistol", "vHeavyPistol": "veryHeavyPistol", "smg": "SMG", "heavySmg": "heavySMG",
        "shotgun": "Shotgun", "assaultRifle": "AssaultRifle", "sniperRifle": "SniperRifle", "bow": "Bow", "grenadeLauncher": "GrenadeLauncher",
        "rocketLauncher": "RocketLauncher", "lightMelee": "CombatKnife", "medMelee": "BaseballBat", "heavyMelee": "Sword",
        "vHeavyMelee": "Chainsaw", "thrownWeapon": "thrown_weapon", "martialArts": "unarmed"}
MELEE_SKILLS = ("Melee Weapon", "Brawling", "Martial Arts")
RANGE_ALIAS = {"Long-Barrel Pistol": "Long Barrel Pistol", "Anti-Materiel Rifle": "Anti-materiel Rifle", "Bows & Crossbows": "Bow",
               "Crossbow": "Bow", "Machine Gun": "Assault Rifle", "Shortbow": "Shortbow", "Longbow": "Longbow"}


# A melee weapon's icon follows what it is (a knife, a katana, a baton), not only how heavy it is. Named ones by their
# Cyberpunk 2077 model, the rest by a word in the name; anything else keeps its class's icon.
MELEE_NAMED = {"Sword": ("scalpel", "byakko", "tsumetogi", "satori", "jinchu-maru", "errata", "black unicorn", "gwynbleidd", "cocktail stick"),
               "CombatKnife": ("stinger", "headhunter", "nehan", "blue fang", "fang (", "punknife"),
               "Tomahawk": ("agaou",), "StunBaton": ("murphy", "tinker bell", "cottonmouth"), "BaseballBat": ("bfc-9000", "baby boomer"),
               "Chainsaw": ("volkodav",), "LeadPipe": ("phallustiff",)}
MELEE_WORDS = [(r"chainsaw|chainsword|cut-o-matic|chainripp", "Chainsaw"), (r"katana|wakizashi|sword|mantis|blade|saber", "Sword"),
               (r"machete|cleaver", "Machete"), (r"knife|dirk|dagger|kaiken|tanto|shiv|bayonet|\bfangs?\b", "CombatKnife"), (r"baton", "StunBaton"),
               (r"sledgehammer|hammer|spade|jackhammer", "Sledgehammer"), (r"tomahawk|\baxe\b|\bclaw\b", "Tomahawk"), (r"crowbar", "Crowbar"),
               (r"kanabo|spiked", "SpikedBat"), (r"\bbat\b", "BaseballBat"), (r"\bpipe\b|\bclub\b", "LeadPipe"),
               (r"naginata|spear|glaive|halberd|mono-three", "Naginata")]
MELEE_TYPES = ("lightMelee", "medMelee", "heavyMelee", "vHeavyMelee")


def melee_icon(name):
    """The system weapon icon a melee weapon's name calls for, or None."""
    low = plain(name).lower().replace("’", "'")
    for base, names in MELEE_NAMED.items():
        if any(low.startswith(n) or low == n for n in names):
            return base
    return next((base for pat, base in MELEE_WORDS if re.search(pat, low)), None)


def wimg(wtype, quality="standard", rebuild=None, iconic=False, name=""):
    """The system's icon for the weapon type and quality; with a 2070s type or as an Iconic, Neon Hub's copy with its badges."""
    base = (melee_icon(name) if name and wtype in MELEE_TYPES else None) or WIMG.get(wtype)
    if not base:
        return IMG["weapon"]
    if (rebuild or iconic) and SYSDIR:
        fname = f"{base}_{quality}" + (f"_{rebuild}" if rebuild else "") + ("_iconic" if iconic else "") + ".svg"
        if fname not in DERIVED:
            svg = ICONS.derive_weapon(SYSDIR, base, quality, rebuild, iconic)
            if svg:
                DERIVED[fname] = svg
        if fname in DERIVED:
            return f"{ASSETS}/weapons/{fname}"
    if SYSDIR:
        name, _ = ICONS.system_weapon_file(SYSDIR, base, quality)
        if not name:
            name, _ = ICONS.system_weapon_file(SYSDIR, base, "standard")
        return f"{SYS}/weapons/{name}.svg" if name else IMG["weapon"]
    return f"{SYS}/weapons/{base}{'' if quality == 'standard' else '_' + quality}.svg"


# system icons with the Iconic star (written to assets/items/derived)
DERIVED_SYS = {}


def cyber_img(name, ctype, path):
    """The system's icon for the piece (by name, else its kind's), or Neon Hub's for its kind; starred on an Iconic."""
    key, rel = ICONS.cyber_icon(name, ctype, path, SYSDIR)
    iconic = path[0] == "Iconics"
    if rel:
        if iconic and SYSDIR:
            fname = "cyber_" + re.sub(r"[^a-z0-9]+", "_", rel.lower().rsplit(".", 1)[0]).strip("_") + "_iconic.svg"
            DERIVED_SYS.setdefault(fname, ICONS.starred_system(SYSDIR, rel))
            return f"{ASSETS}/derived/{fname}"
        return f"{SYS}/{rel}"
    return f"{ASSETS}/cyberware/{key}{'_iconic' if iconic else ''}.svg"


def add_martial_arts():
    """Each Martial Arts Form of the Core Rules (Chapter 07) as a Skill to train and a weapon to attack with."""
    core = open(os.path.join(BOOK, "content", "07_combat.txt"), encoding="utf-8").read()
    sec = core[core.index("# Martial Arts\n"):]
    sec = sec[:sec.index("\n# ", 5)]
    intro = next(l for l in sec.split("\n") if l.startswith("Martial Arts (×2)"))
    rules = [l[2:] for l in sec.split("\n") if l.startswith("- **")]
    tag = re.search(r"@tag (.+)", sec).group(1).strip()
    forms, cur = [], None
    for l in open(os.path.join(BOOK, "notes", "martial_forms.txt"), encoding="utf-8"):
        cells = [c.strip() for c in l.strip().strip("|").split("|")]
        if len(cells) < 3:
            continue
        if cells[0]:
            m = re.match(r"\*\*(.+?)\*\*\s*(?:\*\((\w+)\)\*)?", cells[0])
            cur = {"name": m.group(1).strip(), "kind": m.group(2) or "", "moves": []}
            forms.append(cur)
        cur["moves"].append((cells[1], cells[2]))
    damage = "Brawling damage by BODY: 1d6 at BODY 4 or less, 2d6 at 5–6, 3d6 at 7–10, 4d6 at 11+."
    for f in forms:
        name = f"Martial Arts ({f['name']})"
        img = martial_img(f["name"])
        src = {"core": "CORE p.178", "house": "HOUSE RULE"}.get(f["kind"], "DLC: Cyberfists of Fury")
        moves = "".join(f"<li><strong>{inline(mv)}:</strong> {inline(txt)}</li>" for mv, txt in f["moves"])
        desc = (f"<p>{inline(intro)}</p><p><strong>Special Moves</strong></p><ul>{moves}</ul>"
                + "".join(f"<p>{inline(r)}</p>" for r in rules))
        item("skill", name, {"level": 0, "stat": "dex", "category": "fightingSkills", "difficulty": "difficult", "skillType": "martialArt",
                             "core": False, "basic": False}, desc, ("Martial Arts", "Forms (Skills)"), tag=src, img=img)
        weapon = {"weaponSkill": name, "weaponType": "martialArts", "isRanged": False, "quality": "standard", "attackmod": 0, "damage": "1d6",
                  "rof": 2, "handsReq": 1, "canIgnoreArmor": True, "ignoreArmorPercent": 50, "ignoreBelowSP": 0, "unarmedAutomaticCalculation": True,
                  "magazine": {"value": 0, "max": 0}, "ammoVariety": [], "usesType": "magazine",
                  "fireModes": {"autoFire": 0, "suppressiveFire": False}, "concealable": {"concealable": True, "isConcealed": False},
                  "dvTable": "", "critFailEffect": "jammed", "equipped": "owned", "usage": "equipped", "price": {"market": 0}, "brand": "",
                  "installedItems": {"allowed": False, "allowedTypes": ["itemUpgrade"], "list": [], "slots": 0, "usedSlots": 0}}
        item("weapon", name, weapon,
             para(f"<strong>{inline(f['name'])} Attacks</strong> with the Martial Arts ({inline(f['name'])}) Skill: ROF2, ignoring half the target's SP (round up), "
                  f"for {damage} Its Special Moves are on the Skill."),
             ("Martial Arts", "Attacks (Weapons)"), tag=src, img=img, effects=[{"_none": True}])
    return tag


def martial_img(form):
    fam = ICONS.MA_EMBLEM.get(form, "fist")
    if not SYSDIR:
        return f"{SYS}/weapons/martial_arts.svg"
    fname = f"martial_{fam}.svg"
    DERIVED_SYS.setdefault(fname, ICONS.emblemed(SYSDIR, "weapons/martial_arts.svg", fam))
    return f"{ASSETS}/derived/{fname}"


def write_derived(prefix, files):
    """Write one generator's derived icons (cyber_*, body_*), clearing its stale ones, with the license note."""
    d = os.path.join(ROOT, "assets/items/derived")
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        if f.startswith(prefix):
            os.remove(os.path.join(d, f))
    for fname, svg in sorted(files.items()):
        open(os.path.join(d, fname), "w", encoding="utf-8").write(svg)
    open(os.path.join(d, "LICENSE.md"), "w", encoding="utf-8").write(ICONS.DERIVED_LICENSE)


TYPES_2070 = ("power", "smart", "tech")


def rebuild_of(*texts):
    """A gun's 2070s type, from its card ("Tech Rebuild" built in, or a "• TECH" class): power, smart, tech or None."""
    for t in texts:
        t = strip(t or "")
        m = re.search(r"\b(Power|Smart|Tech) Rebuild\b", t) or re.search(r"•\s*(POWER|SMART|TECH)\b", t)
        if m:
            return m.group(1).lower()
    return None


def weapon_type(cls, skill, rng):
    text = f"{cls} {rng}".lower()
    if "grenade launcher" in cls.lower():  # the MAW: a launcher that fires on the SMG table
        return "grenadeLauncher"
    if "rocket launcher" in cls.lower():  # the Nokota Condor: a launcher that fires on the Sniper Rifle table
        return "rocketLauncher"
    if skill in MELEE_SKILLS and "melee" not in text and skill != "Melee Weapon":
        return "martialArts" if skill == "Martial Arts" else "lightMelee"
    for k, v in WTYPE:
        if k in text:
            return v
    return "medMelee" if skill == "Melee Weapon" else "assaultRifle"


CLASS_RANGE = [("machine gun", "Machine Gun"), ("missile", "Missile Launcher"), ("rocket", "Rocket Launcher"), ("grenade launcher", "Grenade Launcher"),
               ("shotgun", "Shotgun"), ("sniper", "Sniper Rifle"), ("assault rifle", "Assault Rifle"), ("heavy smg", "SMG"), ("smg", "SMG"),
               ("crossbow", "Bow"), ("bow", "Bow"), ("pistol", "Pistol")]


def dv_table(rng, ranged, cls=""):
    if not ranged:
        return ""
    rng = strip(rng).split(" / ")[0]
    rng = RANGE_ALIAS.get(rng, rng)
    if rng in RT.SINGLE:
        return f"DV {rng}"
    low = cls.lower()
    found = next((r for k, r in CLASS_RANGE if k in low), None)
    return f"DV {found}" if found in RT.SINGLE or found == "Machine Gun" else ""


def quality_of(text):
    t = text.lower()
    return "excellent" if "excellent" in t or re.search(r"\beq\b", t) else "poor" if "poor quality" in t or re.search(r"\bpq\b", t) else "standard"


def weapon_system(w, cls, cost, rebuild=None):
    skill = strip(w.get("skill")) or "Melee Weapon"
    if skill in ("N/A", "—", "-"):  # a gun that only fires Autofire and Suppressive Fire prints no Skill of its own
        skill = "Autofire" if "Autofire" in strip(w.get("modes")) else "Heavy Weapons"
    ranged = skill not in MELEE_SKILLS
    wtype = weapon_type(cls, skill, w.get("range", ""))
    q = quality_of(cls)
    modes = strip(w.get("modes"))
    af = re.search(r"Autofire \([^)]*?(\d+)\)", modes)
    dmg = re.search(r"\d+d\d+", strip(w.get("damage")))
    dmg = dmg.group() if dmg else "0"
    capacity = num(w.get("capacity"))
    ammo = AMMO_FOR.get(wtype, [])
    # "Shell Only" guns print no damage of their own: a Shotgun Shell's is in the firing modes, 3d6 where it names none.
    if "shell only" in strip(w.get("capacity")).lower():
        shell = re.search(r"Shotgun Shell \((\d+d6)", modes)
        dmg, ammo = (shell.group(1) if shell else "3d6"), ["shotgunShell"]
    elif "modball" in strip(w.get("capacity")).lower():
        ammo = ["paintball"]
    if "?" in strip(w.get("damage")):  # Chaos: rerolled at each reload; what it holds and deals before the first
        dmg, capacity = "3d6", 20
    return wtype, q, {
        "weaponSkill": skill, "weaponType": wtype, "isRanged": ranged, "quality": q,
        # Excellent Quality +1; a Smart weapon +1 to ranged Attacks with it
        "attackmod": (1 if q == "excellent" else 0) + (1 if rebuild == "smart" and ranged else 0),
        "damage": dmg, "rof": max(1, num(w.get("rof"), 1)), "handsReq": max(1, num(w.get("hands"), 1)),
        "magazine": {"value": 0, "max": (max(1, capacity) if wtype == "bow" else capacity) if ranged else 0},
        "ammoVariety": ammo if ranged else [], "usesType": "magazine",
        "fireModes": {"autoFire": int(af.group(1)) if af else 0, "suppressiveFire": "Suppressive" in modes},
        "concealable": {"concealable": strip(w.get("conceal")).lower().startswith("yes"), "isConcealed": False},
        "dvTable": dv_table(w.get("range", ""), ranged, cls), "critFailEffect": "jammed", "equipped": "owned", "usage": "equipped",
        "price": {"market": price(cost)}, "brand": "",
        "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade", "ammo"], "list": [], "slots": num(w.get("slots")), "usedSlots": 0},
        "unarmedAutomaticCalculation": True
    }


def weapon_desc(w, cls):
    rows = [("Class", cls), ("Range table", w.get("range")), ("Damage", w.get("damage")), ("Alt. fire", w.get("modes")),
            ("Built-in", w.get("attachments")), ("Mods", w.get("mods")), ("Fabrication", w.get("fab"))]
    stats = "<br>".join(f"<strong>{k}:</strong> {inline(v)}" for k, v in rows if strip(v) and strip(v) not in ("None", "—", "N/A"))
    return para(inline(w.get("special")) if strip(w.get("special")) not in ("", "None") else "", f"<em>{inline(w.get('flavor'))}</em>" if strip(w.get("flavor")) else "", stats)


CARDS = {}
# Made last, so adding them doesn't move every other item's sort
LATER = []
# What each 2070s type does, in the book's words (its Power, Smart & Tech Weapons table)
TYPE_RULES = {}


def add_card(ev, path):
    w = ev["card"]
    cls = strip(w.get("class", "")).split("//")[0].strip()
    src = strip(w.get("class", "")).split("//")[1].strip() if "//" in w.get("class", "") else ev["tag"]
    rb = rebuild_of(w.get("attachments"), w.get("class"))
    wtype, q, system = weapon_system(w, cls, w.get("cost"), rb)
    rb = rb if system["isRanged"] else None
    doc = item("weapon", w["name"], system, weapon_desc(w, cls), path, src, img=wimg(wtype, q, rb, path[0] == "Iconics", w["name"]),
               flags={"weaponType2070": rb} if rb else None)
    if doc:
        CARDS[plain(w["name"]).lower()] = (w, cls)
    return doc


def add_variant(row, header, path, tag):
    name, base, cost, listing = plain(row[0]), plain(row[1]), row[2], row[3]
    key = re.sub(r"\b(generic|two-handed|one-handed)\s+", "", base.lower()).strip()
    found = CARDS.get(base.lower()) or CARDS.get(key) or next((v for k, v in CARDS.items() if base.lower() in k), None)
    if not found:
        NOTES.append(f"variant without a base card: {name} (based on {base})")
        return item("gear", name, gear_sys(cost), para(inline(listing), f"<strong>Based on:</strong> {inline(base)}"), path, tag=tag)
    w, cls = found
    q = quality_of(listing)
    cls2 = re.sub(r"(Excellent|Poor) Quality ", "", cls)
    cls2 = (f"{q.title()} Quality " if q != "standard" else "") + cls2
    rb = rebuild_of(listing, w.get("attachments"), w.get("class"))
    wtype, q, system = weapon_system(w, cls2, cost, rb)
    rb = rb if system["isRanged"] else None
    desc = para(inline(listing), f"<strong>Based on:</strong> {inline(base)}", f"<strong>{inline(header[2])}:</strong> {inline(cost)}")
    return item("weapon", name, system, desc, path, tag=tag, img=wimg(wtype, q, rb, path[0] == "Iconics", name), flags={"weaponType2070": rb} if rb else None)


def add_generic(ev, path):
    h = ev["header"]
    melee = h[1] == "Examples"
    for r in ev["rows"]:
        name = plain(r[0])
        for q, col in (("poor", "Poor"), ("standard", "Standard"), ("excellent", "Excellent")):
            c = r[h.index(col)]
            if melee:
                w = {"skill": "Melee Weapon", "damage": r[2], "rof": r[3], "hands": "1" if "Light" in name or "Medium" in name else "2",
                     "conceal": r[4], "range": "", "capacity": "0", "slots": "3"}
            else:
                w = {"skill": r[1], "damage": r[2], "capacity": r[3], "rof": r[4], "hands": r[5], "conceal": r[6], "range": r[10], "slots": "3",
                     "modes": "Autofire, Suppressive Fire" if "SMG" in name or "Assault" in name else ""}
            cls = ("" if q == "standard" else f"{q.title()} Quality ") + name
            wtype, qq, system = weapon_system(w, cls, c)
            nm = name if q == "standard" else f"{name} ({q.title()})"
            ex = f"<strong>Examples:</strong> {inline(r[1])}" if melee else ""
            item("weapon", nm, system, para(ex, f"<strong>Generic weapon</strong> ({q} quality)."), path, tag=ev["tag"], img=wimg(wtype, qq))
            if q == "standard":
                CARDS.setdefault(name.lower(), (w, cls))
            if melee:
                continue
            # A generic gun is Power, Smart or Tech, picked when it's bought, free. Heavy Weapons take no Rebuild (HOUSE RULE).
            if wtype in ("grenadeLauncher", "rocketLauncher"):
                continue
            for t in TYPES_2070:
                wtype, qq, system = weapon_system(w, f"{cls} • {t.upper()}", c, t)
                tn = t.title()
                rule = TYPE_RULES.get(t, "")
                LATER.append(lambda name=name, q=q, tn=tn, rule=rule, ex=ex, system=system, wtype=wtype, qq=qq, t=t: item("weapon", f"{name} ({tn})" if q == "standard" else f"{name} ({q.title()}, {tn})", system,
                     para(ex, f"<strong>Generic {tn} weapon</strong> ({q} quality): the type is built in, at no extra cost, and takes no slots.",
                          f"<strong>{tn}:</strong> {rule}" if rule else ""),
                     path + (f"{tn} Weapons",), tag=ev["tag"], img=wimg(wtype, qq, t), flags={"weaponType2070": t}))


# ------------------------------------------------------------------ ammo
VARIETY_WORDS = [("arrow", ["arrow"]), ("bullet", ["medPistol", "heavyPistol", "vHeavyPistol", "rifle"]), ("rifle round", ["rifle"]), ("slug", ["shotgunSlug"]),
                 ("shell", ["shotgunShell"]), ("grenade", ["grenade"]), ("rocket", ["rocket"]), ("modball", ["paintball"])]
ALL_VARIETIES = ["arrow", "medPistol", "heavyPistol", "vHeavyPistol", "rifle", "shotgunSlug", "shotgunShell", "grenade", "rocket"]
VLABEL = {"arrow": "Arrow", "medPistol": "Medium Pistol", "heavyPistol": "Heavy Pistol", "vHeavyPistol": "Very Heavy Pistol", "rifle": "Rifle",
          "shotgunSlug": "Shotgun Slug", "shotgunShell": "Shotgun Shell", "grenade": "Grenade", "rocket": "Rocket", "paintball": "ModBall"}
ATYPE = [("armor-piercing", "armorPiercing"), ("biotoxin", "biotoxin"), ("emp", "emp"), ("hyper expansive", "expansive"), ("expansive", "expansive"),
         ("flashbang", "flashbang"), ("incendiary", "incendiary"), ("poison", "poison"), ("rubber", "rubber"), ("sleep", "sleep"),
         ("smart", "smart"), ("smoke", "smoke"), ("teargas", "teargas"), ("acid", "acid")]


def ammo_varieties(name, effect):
    first = effect.split(".")[0].lower()
    if "modball" in name.lower() or "modball gun" in first:
        return ["paintball"]
    if first.startswith("all types"):
        v = list(ALL_VARIETIES)
        if "except" in first:
            for word, vs in VARIETY_WORDS:
                if word in first.split("except", 1)[1]:
                    v = [x for x in v if x not in vs]
        return v
    out = []
    for word, vs in VARIETY_WORDS:
        if re.search(rf"\b{word}s?\b", first):
            out += [x for x in vs if x not in out]
    if re.search(r"for arrows, see", first):  # arrows have their own entry
        out = [x for x in out if x != "arrow"]
    return out


def add_ammo(row, path, tag):
    name, cost, effect = plain(row[0]), row[1], row[2]
    src = row[3] if len(row) > 3 else ""
    vs = ammo_varieties(name, effect)
    if not vs or "adapter kit" in name.lower():  # a kit works on a grenade; it isn't one to load
        return item("gear", name, gear_sys(cost), para(inline(effect), f"<strong>Cost:</strong> {inline(cost)}"), path, src, tag)
    # by its name, or by what its entry opens with (a gun's own rounds: "Armor-Piercing rifle rounds for ...")
    atype = next((v for k, v in ATYPE if k in name.lower()), None) or next((v for k, v in ATYPE if effect.lower().startswith(k)), "basic")
    per_ten = "/10" in cost or "for 10" in cost
    grenade_price = re.search(r"([\d,]+)eb per grenade", cost)
    for v in vs:
        p = price(cost)
        amount = 10 if per_ten and v not in ("grenade", "rocket") else 1
        if v in ("grenade", "rocket") and grenade_price:
            p = int(grenade_price.group(1).replace(",", ""))
        nm = name if len(vs) == 1 else f"{name} ({VLABEL[v]})"
        if " / " in name:  # one row for an arrow and a round ("Serrated Arrow / Hollow Point Ammunition"): each its own name
            arrow, rnd = sorted(name.split(" / "), key=lambda x: "Arrow" not in x)
            nm = arrow if v == "arrow" else f"{rnd} ({VLABEL[v]})"
        system = {"variety": v, "type": atype, "amount": amount, "price": {"market": p}, "ablationValue": 2 if atype == "armorPiercing" else 1,
                  "concealable": {"concealable": True, "isConcealed": False},
                  "overrides": {"autofire": {"minimum": 0, "mode": "none", "value": 0}, "damage": {"minimum": "", "mode": "none", "value": ""}}}
        item("ammo", nm, system, para(inline(effect), f"<strong>Cost:</strong> {inline(cost)}" + (" (price per 10)" if amount == 10 else "")), path, src, tag)


# ------------------------------------------------------------------ upgrades, gear, armor
def gear_sys(cost, **kw):
    return {"price": {"market": price(cost)}, "amount": 1, "equipped": "owned", "usage": "carried", "brand": "",
            "concealable": {"concealable": False, "isConcealed": False}, "isElectronic": False, **kw}


def upgrade(name, utype, cost, slots, desc, path, src="", tag="", flags=None):
    system = {"type": utype, "size": max(0, num(slots)) if re.search(r"\d", str(slots or "")) else 0, "price": {"market": price(cost)},
              "installLocation": "mall", "brand": "", "concealable": {"concealable": False, "isConcealed": False}, "isElectronic": False}
    return item("itemUpgrade", name, system, desc, path, src, tag, flags=flags)


ARMOR_CLASS_KEYS = {"light": "light", "medium": "medium", "heavy": "heavy", "flak": "flak", "metalgear": "metalgear", "acpa": "acpa"}


def armor_fit(where, text="", fits=""):
    """What an armor enhancement goes on: a shield, or worn armor (fit-notices.js; Neon At Home's bench reads it too),
    which piece (body, head, or both together), and the armor classes its Fits column names.
    A shield upgrade its entry bars from Popup Shields says so."""
    shield = "shield" in str(where).lower()
    f = {"upgradeFor": "shield" if shield else "armor"}
    w = str(where).strip().lower()
    if w in ("body", "head", "both"):
        f["armorWhere"] = w
    classes = [ARMOR_CLASS_KEYS[c.strip().lower()] for c in str(fits).split(",") if c.strip().lower() in ARMOR_CLASS_KEYS]
    if classes and not shield:
        f["armorClasses"] = classes
    if shield and re.search(r"not for popup shields", text or "", re.I):
        f["noPopup"] = True
    return f


def rowdict(header, row):
    return {h: row[i] if i < len(row) else "" for i, h in enumerate(header)}


def fields_html(d, skip=()):
    return "<br>".join(f"<strong>{inline(k)}:</strong> {inline(v)}" for k, v in d.items() if k not in skip and strip(v) not in ("", "—", "N/A"))


KIND_SP = [("heavy metalgear", 19, 4), ("light metalgear", 16, 3), ("metalgear", 18, 4), ("flak", 15, 4), ("heavy armorjack", 13, 2),
           ("medium armorjack", 12, 2), ("light armorjack", 11, 0), ("bodyweight", 11, 0), ("kevlar", 7, 0), ("leathers", 4, 0)]
HEAD_WORDS = re.compile(r"helmet|mask|kabuto|optics platform|\bhat\b|helm\b|head armor", re.I)


def add_armor(row, header, path, tag):
    d = rowdict(header, row)
    name = plain(d[header[0]])
    notes = d.get("Notes") or d.get("Effect") or ""
    cost = d.get("Cost") or d.get("Category") or ""
    if re.search(r"\bshield\b", name, re.I) and re.search(r"(\d+)\s*HP", notes):
        return add_shield([name, cost, re.search(r"(\d+)\s*HP", notes).group(1), notes], ["Gun Shield", "Cost", "HP", "Effect"], path, tag)
    name = re.sub(r"\s*\(Body / Head\)", "", name)
    body = re.search(r"(?:Body\s*)?SP\s?(\d+)", notes)
    head = re.search(r"Head SP\s?(\d+)", notes)
    pen = re.search(r"[−-](\d)\s+(?:armor )?penalty|penalty\s+[−-](\d)|[−-](\d) REF", notes, re.I)
    penalty = next((int(g) for g in (pen.groups() if pen else []) if g), 0)
    sp_b = int(body.group(1)) if body else 0
    if not sp_b:
        kind = next((k for k in KIND_SP if k[0] in notes.lower()), None)
        if kind:
            sp_b, penalty = kind[1], penalty or kind[2]
    if not sp_b and not head:
        return item("gear", name, gear_sys(cost), para(inline(notes), f"<strong>Cost:</strong> {inline(cost)}"), ("Armor & Shields", "Armor Gear"), d.get("Source", ""), tag)
    sp_h = int(head.group(1)) if head else sp_b
    if HEAD_WORDS.search(f"{name} {notes.split('.')[0]}") and not head:
        head, sp_h = True, sp_b
    only_head = bool(head) and not re.search(r"\bBody\b", notes)
    desc = para(inline(notes), f"<strong>Cost:</strong> {inline(cost)}") 
    base = {"price": {"market": price(cost)}, "penalty": penalty, "equipped": "owned", "usage": "equipped", "brand": "", "isShield": False,
            "shieldHitPoints": {"value": 0, "max": 0}, "concealable": {"concealable": False, "isConcealed": False}, "isElectronic": False,
            "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade"], "list": [], "slots": 3, "usedSlots": 0}}  # its class's own number: as_written.py
    out = []
    if not only_head:
        out.append(item("armor", f"{name} (Body)" if not head else name, {**base, "isBodyLocation": True, "isHeadLocation": bool(head) and "head and body" in notes.lower(),
                                                                          "bodyLocation": {"sp": sp_b, "ablation": 0}, "headLocation": {"sp": sp_h if head else 0, "ablation": 0}},
                        desc, path, d.get("Source", ""), tag))
    if not head and sp_b and "body only" not in notes.lower():
        out.append(item("armor", f"{name} (Head)", {**base, "isBodyLocation": False, "isHeadLocation": True, "bodyLocation": {"sp": 0, "ablation": 0},
                                                     "headLocation": {"sp": sp_b, "ablation": 0}}, desc, path, d.get("Source", ""), tag))
    elif only_head:
        out.append(item("armor", name, {**base, "isBodyLocation": False, "isHeadLocation": True, "bodyLocation": {"sp": 0, "ablation": 0},
                                         "headLocation": {"sp": sp_h, "ablation": 0}}, desc, path, d.get("Source", ""), tag))
    return out


SHIELD_SLOTS = 4


def add_shield(row, header, path, tag):
    d = rowdict(header, row)
    hp = num(d.get("HP"))
    system = {"price": {"market": price(d.get("Cost"))}, "isShield": True, "isBodyLocation": False, "isHeadLocation": False, "penalty": 0,
              "shieldHitPoints": {"value": hp, "max": hp}, "bodyLocation": {"sp": 0, "ablation": 0}, "headLocation": {"sp": 0, "ablation": 0},
              "equipped": "owned", "usage": "equipped", "brand": "", "concealable": {"concealable": False, "isConcealed": False},
              # A shield has 4 upgrade slots (Core Rules Ch12, Carry & Upgrade Slots; CPR's own default is 3).
              "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade"], "list": [], "slots": SHIELD_SLOTS, "usedSlots": 0}}
    return item("armor", d[header[0]], system, para(inline(d.get("Effect"))), path, tag=tag, img=f"{SYS}/armor/bullet_proof_shield.svg")


# ------------------------------------------------------------------ cyberware
CYBER_TYPE = {"Fashionware": "fashionware", "Neuralware & Chipware": "neuralWare", "Cyberoptics": "cyberEye", "Cyberaudio": "cyberAudioSuite",
              "Internal Body Cyberware": "cyberwareInternal", "External Body Cyberware": "cyberwareExternal", "Cyberlimbs & Options": "cyberArm",
              "Dynalar Cyberfingers": "cyberArm", "Borgware": "borgware"}


def hl(s):
    s = strip(s)
    m = re.match(r"(\d+)\s*\(([^)]+)\)", s)
    if m:
        return {"static": int(m.group(1)), "roll": m.group(2).replace(" ", "")}
    n = num(s, 0)
    return {"static": n, "roll": "0" if n == 0 else ""}


def install_of(s):
    s = strip(s).lower()
    return "hospital" if "hospital" in s else "clinic" if "clinic" in s else "mall" if "mall" in s else "notApplicable"


def guess_cyber_type(name, effect, default):
    t = f"{name} {effect}".lower()
    if default == "cyberArm" and re.search(r"cyberleg|\bfoot\b|\bleg option|\bankle", t) and "cyberarm" not in t.split(".")[0]:
        return "cyberLeg"
    if default != "cyberwareInternal":
        return default
    for k, v in (("cyberarm", "cyberArm"), ("cyberleg", "cyberLeg"), ("cybereye", "cyberEye"), ("cyberaudio", "cyberAudioSuite"),
                 ("neuralware", "neuralWare"), ("borgware", "borgware"), ("fashionware", "fashionware"), ("external", "cyberwareExternal")):
        if k in t.split(".")[0]:
            return v
    return default


NO_ENHANCEMENT = re.compile(r"cyberfinger", re.I)
# An Operating System or Enhancement whose entry says its piece counts as Borgware (Core Ch09: -4 Maximum Humanity in place
# of -2), or a piece that says so of itself. Neon At Home reads the flag for the 2070 Maximum Humanity.
COUNTS_AS_BORGWARE = re.compile(r"counts as (?:(two) )?Borgware", re.I)


# Chrome that is a melee weapon: on the sheet it attacks like one (CPR lists installed cyberware weapons in the Fight tab).
# (class, damage, ROF, Skill, quality), from each entry's own words; a class's usual damage and ROF where it gives none.
CYBER_WEAPONS = {"Big Knucks": ("medMelee", "2d6", 2, "Brawling", "standard"), "ChainRipp": ("vHeavyMelee", "4d6", 1, "Melee Weapon", "standard"),
                 "Combat Jaw": ("vHeavyMelee", "4d6", 1, "Brawling", "standard"), "Combat Tail": ("heavyMelee", "3d6", 2, "Melee Weapon", "standard"),
                 "Cybersnake": ("vHeavyMelee", "4d6", 1, "Melee Weapon", "standard"), "Gorilla Arm": ("heavyMelee", "3d6", 2, "Brawling", "excellent"),
                 "Hello Cutie Mono-Paw": ("medMelee", "1d6", 2, "Melee Weapon", "excellent"),
                 "Higurashi 20-13 Mantis Blades": ("heavyMelee", "3d6", 2, "Melee Weapon", "excellent"),
                 "Mantis Blade": ("heavyMelee", "3d6", 2, "Melee Weapon", "excellent"), "Medtool Cyberfinger": ("lightMelee", "1d6", 2, "Melee Weapon", "excellent"),
                 "Monowire": ("heavyMelee", "3d6", 2, "Melee Weapon", "standard"), "Rippers": ("medMelee", "2d6", 2, "Melee Weapon", "standard"),
                 "Scratchers": ("lightMelee", "1d6", 2, "Melee Weapon", "standard"), "Slice 'N Dice": ("medMelee", "2d6", 2, "Melee Weapon", "standard"),
                 "Talon Foot": ("lightMelee", "1d6", 2, "Melee Weapon", "standard"), "Vampyres": ("lightMelee", "1d6", 2, "Melee Weapon", "excellent"),
                 "Wolvers": ("heavyMelee", "3d6", 2, "Melee Weapon", "standard")}


# Chrome that is a gun: (class, damage, magazine, Skill, ammo, range table), from each entry's own words. A net does no damage.
CYBER_GUNS = {"Popup Shotgun": ("shotgun", "5d6", 2, "Shoulder Arms", ["shotgunShell", "shotgunSlug"], "DV Shotgun"),
              "Popup Net Launcher": ("shotgun", "0", 1, "Shoulder Arms", ["shotgunSlug"], "DV Shotgun (Slug)"),
              # "One-handed launcher, 1 grenade": the Weapons chapter's Grenade Launcher, one in the tube.
              "Popup Grenade Launcher": ("grenadeLauncher", "6d6", 1, "Heavy Weapons", ["grenade"], "DV Grenade Launcher"),
              # "One-shot palm launcher: Rocket Launcher or Grenade Launcher by ammo": a Grenade Launcher until a rocket
              # goes in (CYBER_GUN_BY_AMMO; Neon Hub's by-ammo.js rewrites it as it's loaded).
              "Projectile Launch System": ("grenadeLauncher", "6d6", 1, "Heavy Weapons", ["grenade", "rocket"], "DV Grenade Launcher")}
# Chrome that is one gun or another by what's loaded: the ammo's variety -> the weapon it then is (by-ammo.js).
CYBER_GUN_BY_AMMO = {"Projectile Launch System": {
    "grenade": {"weaponType": "grenadeLauncher", "damage": "6d6", "dvTable": "DV Grenade Launcher"},
    "rocket": {"weaponType": "rocketLauncher", "damage": "8d6", "dvTable": "DV Rocket Launcher"}}}


def cyber_gun(name):
    wtype, dmg, mag, skill, ammo, table = CYBER_GUNS[name]
    return {"isWeapon": True, "weaponSkill": skill, "weaponType": wtype, "isRanged": True, "quality": "standard", "attackmod": 0,
            "damage": dmg, "rof": 1, "handsReq": 1, "magazine": {"value": 0, "max": mag}, "ammoVariety": ammo, "usesType": "magazine",
            "fireModes": {"autoFire": 0, "suppressiveFire": False}, "dvTable": table, "critFailEffect": "jammed", "unarmedAutomaticCalculation": False,
            "concealable": {"concealable": True, "isConcealed": False}}


def cyber_weapon(name):
    wtype, dmg, rof, skill, q = CYBER_WEAPONS[name]
    return {"isWeapon": True, "weaponSkill": skill, "weaponType": wtype, "isRanged": False, "quality": q, "attackmod": 1 if q == "excellent" else 0,
            "damage": dmg, "rof": rof, "handsReq": 1, "magazine": {"value": 0, "max": 0}, "ammoVariety": [], "usesType": "magazine",
            "fireModes": {"autoFire": 0, "suppressiveFire": False}, "dvTable": "", "critFailEffect": "jammed", "unarmedAutomaticCalculation": False,
            "concealable": {"concealable": True, "isConcealed": False}}


def cyber(name, ctype, install, cost, hlv, slots, effect, path, src="", tag="", extra=None):
    if plain(name) in CYBER_WEAPONS and not extra:
        extra = cyber_weapon(plain(name))
    gun = plain(name) in CYBER_GUNS and not extra
    if gun:
        extra = cyber_gun(plain(name))
    slots = strip(slots)
    # A foundation says what it gives in its Slots column, or (a pair of eyes or legs sold as one) in its own words.
    gives = re.search(r"gives\s+(\d+)", slots) or re.search(r"\beach with (\d+) (?:option )?slots\b", effect)
    foundational = bool(gives) or effect.lower().startswith("foundation")
    system = {"type": ctype, "installLocation": install, "humanityLoss": hlv, "isFoundational": foundational,
              "size": 0 if foundational else max(0, num(slots, 1) if re.search(r"\d", slots) else 1),
              "price": {"market": price(cost)}, "usage": "installed", "brand": "", "core": False, "isWeapon": False, "isElectronic": True,
              "concealable": {"concealable": False, "isConcealed": False}, "providesHardening": False,
              # Every piece of chrome has one Enhancement slot (Core Ch09), which is also where an Operating System goes, so
              # upgrades can be installed without editing the item. Cyberfingers have none: they're the modular part.
              "installedItems": {"allowed": foundational or not NO_ENHANCEMENT.search(name),
                                 "allowedTypes": (["cyberware"] if foundational else []) + ([] if NO_ENHANCEMENT.search(name) else ["itemUpgrade"]) or ["itemUpgrade"],
                                 "list": [], "slots": int(gives.group(1)) if gives else 0, "usedSlots": 0}}
    if extra:
        system.update(extra)
    if gun or (extra and extra.get("isRanged")):  # CPR loads a gun by installing its ammo in it
        system["installedItems"]["allowedTypes"] = system["installedItems"]["allowedTypes"] + ["ammo"]
    return item("cyberware", name, system, para(inline(effect), f"<strong>Install:</strong> {inline(install.title())} • <strong>HL:</strong> {hlv['static']}{' (' + hlv['roll'] + ')' if hlv['roll'] not in ('', '0') else ''}"), path, src, tag)


# ------------------------------------------------------------------ netrunning
def program(name, pclass, cost, desc, path, tag, size=1, stats=None, ice=None, flags=None):
    system = {"class": pclass, "size": size, "price": {"market": price(cost)}, "installLocation": "mall", "isRezzed": False, "usage": "toggled",
              "atk": 0, "def": 0, "rez": 0, "per": 0, "spd": 0, "interface": 0, "damage": {"standard": "1d6", "blackIce": "1d6"}}
    if stats:
        system.update(stats)
    if ice:
        system["blackIceType"] = ice
    return item("program", name, system, desc, path, tag=tag, img=f"{SYS}/default/Default_Program.svg", flags=flags)


def deck(name, slots, cost, desc, path, tag, quality="standard"):
    system = {"price": {"market": price(cost)}, "quality": quality, "size": 1, "installLocation": "mall", "equipped": "owned", "isElectronic": True,
              "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade", "program"], "list": [], "slots": slots, "usedSlots": 0},
              "concealable": {"concealable": False, "isConcealed": False}, "brand": ""}
    return item("cyberdeck", name, system, desc, path, tag=tag, img=f"{SYS}/default/Default_Cyberdeck.svg")


def split_versions(name, *cols):
    """'Cyberdeck (Poor / Standard / Excellent)' with '100eb / 500eb / 1,000eb' -> one tuple per version."""
    m = re.match(r"(.+?)\s*\(([^)]*/[^)]*)\)\s*$", plain(name))
    if not m:
        return [(plain(name), None) + tuple(cols)]
    base, versions = m.group(1), [v.strip() for v in m.group(2).split("/")]
    out = []
    for i, v in enumerate(versions):
        vals = []
        for c in cols:
            parts = [p.strip() for p in str(c).split("/")]
            vals.append(parts[i] if len(parts) == len(versions) else c)
        out.append((f"{base} ({v})" if v.lower() != "standard" else base, v.lower()) + tuple(vals))
    return out


# ------------------------------------------------------------------ vehicles and actors
def vehicle_kind(group, notes):
    t = notes.lower()
    if group == "Air Vehicles" or re.search(r"aerodyne|aerozep|gyrocopter|helicopter|\bav-\d", t):
        return "air"
    if group == "Sea Vehicles" or re.search(r"boat|yacht|jetski|ship|hydrofoil|submarine", t):
        return "sea"
    return "land"


def seat(pid, name, n, skills, weapons=False, control=False, glass=0):
    return {"id": pid, "name": name, "builtIn": False, "maxOccupants": max(1, n), "canControlWeapons": weapons, "bulletproofGlass": bool(glass),
            "glassHpMax": glass, "glassHp": glass, "skills": skills, "statMods": "", "matchVehicleMove": False, "matchOccupantMove": False,
            "grantsTokenControl": control, "occupants": []}


def seats_for(vid, kind, seats, notes, bike):
    glass = 30 if re.search(r"bulletproof glass\s*(?:\[x2\]|×2|x2)", notes, re.I) else 15 if "bulletproof glass" in notes.lower() else 0
    if bike:
        glass = 0
    drive = {"air": ("Cockpit", "Pilot Air Vehicle, Air Vehicle Tech, Evasion"), "sea": ("Helm", "Pilot Sea Vehicle, Sea Vehicle Tech, Evasion"),
             "land": ("Driver's Seat", "Drive Land Vehicle, Land Vehicle Tech, Evasion")}[kind]
    out = [seat(rid("pos", vid, "drive"), drive[0], 1, drive[1], weapons=True, control=True, glass=glass)]
    left = max(0, seats - 1)
    if re.search(r"onboard|turret|rocket pod|machine gun|harpoon|weapon mount with", notes, re.I) and left:
        out.append(seat(rid("pos", vid, "gunner"), "Gunner", 1, "Heavy Weapons, Autofire, Evasion", weapons=True, glass=glass))
        left -= 1
    if left:
        out.append(seat(rid("pos", vid, "front"), "Co-Pilot" if kind == "air" else "Passenger Seat", 1,
                        drive[1] if kind == "air" else "Evasion", weapons=kind == "air", glass=glass))
        left -= 1
    if left:
        out.append(seat(rid("pos", vid, "back"), "Cabin" if kind != "land" else "Back Seat", left, "Evasion", glass=glass))
    return out


RIDE_ART = f"modules/{MOD}/assets/art/rides"
TOKEN_ART = f"modules/{MOD}/assets/art/tokens"
TOKEN_SIZES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data/token_sizes.json"), encoding="utf-8"))


def actor(name, img, system, items, path, flags, token=None):
    aid = rid("actor", name.lower())
    # generated art (assets/art/rides/<slug>.webp) replaces the type icon, on the sheet and the token
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("’", "").replace("‘", "")).strip("-")
    ring, texture = {}, None
    if os.path.exists(os.path.join(ROOT, "assets/art/rides", f"{slug}.webp")):
        img = f"{RIDE_ART}/{slug}.webp"
        ring = {"ring": {"enabled": False}}
        # no top-down token (a cyberpet): the art cropped to a round token (tools/gen/ring_tokens.py), as Foundry's ring crops nothing
        if os.path.exists(os.path.join(ROOT, "assets/art/ring", f"{slug}.webp")):
            texture = f"modules/{MOD}/assets/art/ring/{slug}.webp"
    # a top-down token (assets/art/tokens/<slug>.webp, cut out on a clear background) takes the map instead, at its size in squares
    if os.path.exists(os.path.join(ROOT, "assets/art/tokens", f"{slug}.webp")):
        texture = f"{TOKEN_ART}/{slug}.webp"
        size = TOKEN_SIZES.get(slug, 1)
        ring = {"width": size, "height": size, "ring": {"enabled": False}}
    embedded = []
    for it in items:
        e = json.loads(json.dumps(it))
        e["_id"] = e.pop("_embedId", None) or rid("embed", aid, it["_id"], len(embedded))
        e["_key"] = f"!actors.items!{aid}.{e['_id']}"
        for fx in e.get("effects", []):
            fx["_key"] = f"!actors.items.effects!{aid}.{e['_id']}.{fx['_id']}"
        e.pop("folder", None)
        e.pop("sort", None)
        embedded.append(e)
    doc = {"_id": aid, "_key": f"!actors!{aid}", "name": name, "type": "mook", "img": img, "folder": folder("rides-2070", path),
           "system": system, "items": embedded, "effects": [],
           "prototypeToken": {"name": name, "actorLink": True, "texture": {"src": texture or img}, "width": 1, "height": 1, "disposition": 0,
                              "displayName": 20, "displayBars": 20, "bar1": {"attribute": "derivedStats.hp"}, **(token or {}), **ring},
           "flags": {**MIGRATION, **flags}, "ownership": {"default": 0}}
    ACTORS[aid] = doc
    return doc


VAS = "mmutons-cyberpunk-red-vas"


def armor_plate(name, sp):
    return {"_id": rid("plate", name, sp), "name": f"{name} Armor (SP{sp})", "type": "armor", "img": f"{SYS}/armor/flak_body.svg",
            "system": {"bodyLocation": {"sp": sp, "ablation": 0}, "headLocation": {"sp": sp, "ablation": 0}, "isBodyLocation": True,
                       "isHeadLocation": True, "penalty": 0, "equipped": "equipped", "usage": "equipped", "price": {"market": 0},
                       "description": {"value": "<p>The vehicle's or suit's own armor. Ablates like any armor.</p>"}},
            "effects": [], "flags": MIGRATION}


# Models with a plain Armored Chassis whose SP older printings left out: SP 13. Their armor came after their other
# items had ids, so it isn't counted in those (place): every id stays as it was.
ARMORED_LATE = {"Chevillon Thrax 388 Jefferson", "Brennan Apollo Barghest", "Mizutani Shion ‘Coyote’", "Quadra Type-66 Avenger",
                "Quadra Type-66 Reaver", "Yaiba ASM-R250 Muramasa"}


# A model whose SP older printings added up wrong -> (what they say, what its upgrades make). The Wygar's: Armored Chassis 13,
# its "+1 SP" Tech Upgrade, Bulwark Armor 2. The armor's id counts its SP: it stays the one it had.
SP_FIX = {"Rayfield Wygar": (15, 16)}


def place(doc):
    """The number the next item on an actor gets, for its id."""
    return len(doc["items"]) - (doc["name"] in ARMORED_LATE)


def gun_seat(positions):
    """The seat a mounted gun is fired from: the Gunner's, else the last other seat that fires, else the driver's."""
    return next((p["id"] for p in positions if p["name"] == "Gunner"), None) or \
        next((p["id"] for p in reversed(positions[1:]) if p["canControlWeapons"]), positions[0]["id"])


def first_load(gun, rounds):
    """What a mounted gun comes with aboard, a magazine's worth, the grade it's loaded with first: [(ammo, amount)]. Its
    card's own rounds where it names them (the VMAT's Improved Smart Rockets, the MIL-40L's mixed grenades), else Basic
    of its kind, or Armor-Piercing where there's no Basic grade. ride-mounts.js does the same for a gun the GM picks."""
    kinds = gun["system"].get("ammoVariety", [])
    card = re.sub(r"<[^>]+>", " ", gun["system"]["description"]["value"])

    def grade(g):
        return next((ITEMS[("ammo", n)] for k in kinds for n in (f"{g} ammunition ({VLABEL[k]})".lower(), f"{VLABEL[k]} ({g})".lower())
                     if ("ammo", n) in ITEMS), None)
    mixed = re.search(r"Comes loaded: ([^.]+)\.", card)
    if mixed:
        listed = [(grade(g), int(n)) for n, g in re.findall(r"(\d+) ([\w-]+)", mixed.group(1))]
        if listed and all(a for a, _ in listed):
            return listed
    ammo = grade("improved smart") if re.search(r"Improved Smart Rockets only", card) else grade("basic") or grade("armor-piercing")
    return [(ammo, rounds)] if ammo else []


def mounted_gun(aid, gun, positions, nth=0, parts=(), damage=None):
    """A catalog gun as it sits on a vehicle's Vehicle Heavy Weapon Mount, with what's fitted to it and its rounds:
    [gun, parts..., ammo...]. `nth`: how many of the same gun the vehicle already has on its mounts."""
    again = (nth,) if nth else ()
    e = json.loads(json.dumps(gun))
    e["_embedId"] = rid("embed", aid, gun["_id"], "mount", *again)
    e["flags"].setdefault(VAS, {})["mountedPosition"] = gun_seat(positions)
    e["flags"][MOD]["mount"] = True  # the gun on its Vehicle Heavy Weapon Mount
    e["system"]["equipped"] = "equipped"
    held_in = e["system"]["installedItems"]
    rounds = e["system"]["magazine"]["max"]
    out = [e]
    for up in parts:
        u = json.loads(json.dumps(up))
        u["_embedId"] = rid("embed", aid, gun["_id"], up["_id"], "mount", *again)
        u["system"]["equipped"] = "owned"
        held_in["list"].append(u["_embedId"])
        held_in["usedSlots"] += u["system"].get("size", 0)
        held_in["slots"] = max(held_in["slots"], held_in["usedSlots"])
        column = up["flags"][MOD].get("capacityMod", {}).get("column")
        if column:  # as capacity-mods.js writes it on a fitted one: the Capacity Chart's number, which its text prints
            row = {"sniperRifle": "Sniper Rifle", "rocketLauncher": "Rocket Launcher", "grenadeLauncher": "Grenade Launcher"}[gun["system"]["weaponType"]]
            more = int(re.search(rf"{row} \+(\d+)", up["system"]["description"]["value"]).group(1))
            u["system"].setdefault("modifiers", {})["magazine"] = {"type": "modifier", "value": more, "isSituational": False, "onByDefault": False}
            rounds += more
        delta = up["flags"][MOD].get("autofireMod", {}).get("delta")
        if delta:  # as autofire-mods.js does: the rating it had is kept for when the part comes out
            fm = e["system"]["fireModes"]
            e["flags"][MOD]["autofireBase"] = {"autoFire": fm["autoFire"], "suppressiveFire": fm["suppressiveFire"], "table": None}
            fm["autoFire"] += delta
        out.append(u)
    if damage:  # a Single Shot the vehicle's own entry prints for it
        e["system"]["damage"] = damage
    # It comes loaded, with a magazine's worth aboard.
    for at, (ammo, amount) in enumerate(first_load(gun, rounds) if rounds else []):
        a = json.loads(json.dumps(ammo))
        a["_embedId"] = rid("embed", aid, ammo["_id"], "mount")
        a["system"]["amount"] = amount
        a["flags"][MOD]["onboard"] = True
        if at == 0:
            e["system"]["magazine"]["value"] = rounds
            held_in["list"].append(a["_embedId"])
        out.append(a)
    return out


def add_vehicle(row, header, group, path, tag):
    d = rowdict(header, row)
    name = plain(d[header[0]])
    if name in ARMORED_LATE and not num(d.get("SP")):
        d["SP"] = "13"
    if name in SP_FIX:
        d["SP"] = str(SP_FIX[name][1])
    notes = fix_text(d.get("Type, upgrades & notes", d.get("Notes", "")))
    sdp, sp, seats, move = num(d.get("SDP")), num(d.get("SP")), max(1, num(d.get("Seats"), 1)), num(d.get("MOVE"))
    kind = vehicle_kind(group, notes)
    bike = bool(re.search(r"\bbike|motorcycle|trike|scooter|bicycle", f"{name} {notes}", re.I)) and kind == "land"
    key, rel = ICONS.vehicle_icon(name, notes, kind)
    img = (rel if rel.startswith("modules/") else f"{SYS}/{rel}") if rel else f"{ASSETS}/vehicles/{key}{'_iconic' if path[0] == 'Iconic Vehicles' else ''}.svg"
    desc = para(inline(notes), fields_html({"Cost": d.get("Cost"), "Nomad": d.get("Nomad"), "SDP": d.get("SDP"), "SP": d.get("SP"), "Seats": d.get("Seats"),
                                            "MOVE": d.get("MOVE"), "Speed": d.get("Speed")}))
    vi = item("vehicle", name, {"sdp": sdp, "seats": seats, "speedCombat": move, "speedNarrative": strip(d.get("Speed")), "price": {"market": price(d.get("Cost"))},
                                "brand": "", "concealable": {"concealable": False, "isConcealed": False},
                                "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade"], "list": [], "slots": 3, "usedSlots": 0}},
              desc, ("Vehicles & Upgrades", "Vehicles (for character sheets)", group or path[-1]), tag=tag, img=img)
    aid = rid("actor", name.lower())
    items = [armor_plate(name, sp)] if sp else []
    if name in SP_FIX:
        items[0]["_id"] = armor_plate(name, SP_FIX[name][0])["_id"]
    positions = seats_for(aid, kind, seats, notes, bike)
    # A gun the book names on the vehicle's mount comes mounted, on the gunner's seat if it has one.
    mount = re.search(r"Weapon Mount with an? (.+?)(?: and [\d,]+ [\w ]*rounds)?(?=[.,;]|$)", plain(notes))
    gun = find_item(mount.group(1), ("weapon",)) if mount else None
    if mount and not gun:
        NOTES.append(f"Vehicle {name}: mounted gun not in the catalog: {mount.group(1)}")
    if gun:
        items += mounted_gun(aid, gun, positions)
    actor(name, img, {"stats": {"move": {"value": move}}, "derivedStats": {"hp": {"value": sdp, "max": sdp}},
                      "information": {"description": fix_text(desc) + source_html("Vehicles"), "alias": "", "history": "", "notes": ""}},
          items, path, {"core": {"sheetClass": f"{VAS}.VehicleSheet"}, VAS: {"positions": positions},
                        MOD: {"vehicle2070": {"kind": kind, "seats": seats, "nomad": strip(d.get("Nomad")), "cost": strip(d.get("Cost"))}}},
          token={"width": 1 if bike or kind == "land" and sdp < 60 else 2, "height": 1 if bike or kind == "land" and sdp < 60 else 2})
    VEHICLE_FITS.append((aid, name, notes))
    return vi


# ------------------------------------------------------------------ vehicle upgrades: the Core Rules' own, and fitting each model's
VEHICLE_FITS = []  # (actor id, name, the book's notes): fitted once every upgrade is in the catalog
CORE_RULES = "Core Rules (2070) • Chapter 11"
# How a model's notes spell an upgrade -> its name in the catalog.
UPGRADE_ALIASES = {"enhanced interface plug integration": "enhanced interface integration", "deployable spike strips": "deployable spike strip",
                   "seating": "seating upgrade", "smuggling": "smuggling upgrade", "selfsealing gasbag": "aerozep selfsealing gasbag",
                   "vehicle heavy weapons mount": "vehicle heavy weapon mount", "housing upgrade": "housing capacity",
                   "racing tires": "racing/offroad tires", "offroad tires": "racing/offroad tires", "reinforced thrusters": "reinforced blades/intakes",
                   "metalgear coating": "", "improved": "", "glow lights": "neon lights"}
NOT_UPGRADES = re.compile(r"^(?:no |a |with no |the class as|\d+ sdp|x\d |two front|.*room (?:upgrade|loadout)|complex vehicle upgrade|drink master)", re.I)


def core_upgrade_names():
    """The names in the Core Rules' Vehicle Upgrades table (Chapter 11), read before anything is made."""
    try:
        lines = open(os.path.join(BOOK, "content", "11_rides.txt"), encoding="utf-8").read().split("\n")
    except OSError:
        return set()
    start = next((i for i, l in enumerate(lines) if l.startswith("@table") and "title=Vehicle Upgrades" in l), None)
    out = set()
    for l in lines[start + 2:] if start is not None else []:
        if not l.startswith("|"):
            break
        out.add(plain(l.strip().strip("|").split("|")[1]).lower())
    return out


CORE_UPGRADE_NAMES = set()


def core_vehicle_upgrades():
    """The Core Rules' Vehicle Upgrades table (Chapter 11), as items: the 2070 models are built from these, and the
    Item Compendium only prints the upgrades it adds."""
    lines = open(os.path.join(BOOK, "content", "11_rides.txt"), encoding="utf-8").read().split("\n")
    start = next((i for i, l in enumerate(lines) if l.startswith("@table") and "title=Vehicle Upgrades" in l), None)
    if start is None:
        NOTES.append("Core Rules Chapter 11: no Vehicle Upgrades table found")
        return
    for l in lines[start + 2:]:
        if not l.startswith("|"):
            break
        moto, names, fits, effect = [c.strip() for c in l.strip().strip("|").split("|")][:4]
        names = plain(names)
        split = re.match(r"(\w+) (\w+) / (\w+)$", names)  # "Reinforced Hull / Tires": one upgrade, two names
        for name in ([f"{split.group(1)} {split.group(2)}", f"{split.group(1)} {split.group(3)}"] if split else [names]):
            if ("itemUpgrade", name.lower()) in ITEMS:
                continue
            cost = "500eb" if name == "Drive-ICE" else "1,000eb (Very Expensive)" if moto.startswith("1") else "5,000eb (Luxury)"
            desc = para(inline(effect), fields_html({"Moto": moto, "Cost": cost, "Fits": fits})) + f"<p><small>{html.escape(CORE_RULES)}</small></p>"
            system = {"type": "vehicle", "size": 0, "price": {"market": price(cost)}, "installLocation": "mall", "brand": "",
                      "concealable": {"concealable": False, "isConcealed": False}, "isElectronic": False, "description": {"value": fix_text(desc)},
                      "sources": [{"book": "Core Rules (2070)", "page": 0}]}
            item("itemUpgrade", name, system, desc, ("Vehicles & Upgrades", "Vehicle Upgrades"), tag="CORE")


# Attachments that hold other things: what goes in, and how many slots of it.
HOLDERS = {"variable scope mount": ("scope", ["itemUpgrade"], 3), "magrail kit": ("oneSlot", ["itemUpgrade"], 2), "smart scope": ("cybereyeOption", ["cyberware"], 2),
           "chipware link": ("chip", ["cyberware"], 1)}


def holder_attachments():
    """A Variable Scope Mount takes scopes, a Magrail Kit 1-slot attachments, a Smart Scope cybereye options, a Chipware
    Link one Memory or Skill Chip: give each its own slots."""
    for name, (only, types, slots) in HOLDERS.items():
        doc = ITEMS.get(("itemUpgrade", name))
        if not doc:
            NOTES.append(f"holder attachment not in the catalog: {name}")
            continue
        doc["system"]["installedItems"] = {"allowed": True, "allowedTypes": types, "list": [], "slots": slots, "usedSlots": 0}
        doc["flags"][MOD]["holder"] = {"only": only, "slots": slots}


# Fixed numbers an upgrade adds to what it's fitted to, as CPR's own upgrade modifiers: CPR counts slots, an armor's SP
# when damage is applied, and a shield's HP on its sheet (Neon Hub's upgrade-effects.js moves the shield's HP as one goes
# on or off; CPR only does on a Repair). A minus only works for these, summed by CPR: it drops one on an attack or damage roll.
UPGRADE_MODS = {
    # Armor & Shields
    "Better Coverage": {"shieldHp": 5}, "Superdense Layer": {"shieldHp": 3}, "Brawler Style": {"shieldHp": -2},
    "Carbon Plated": {"bodySp": 1, "headSp": 1},
    "Superheavy Plates": {"bodySp": 3, "headSp": 3},  # its +1 to the armor penalty isn't a modifier CPR has
    "Reactive Armor Panels": {"bodySp": 1},           # until the armor is next ablated: taken off by hand
    # Attachments
    "Compatibility Rail": {"slots": 1}, "Flared Magwell": {"slots": 1}, "Modular Rails": {"slots": 2},
    "Rangefinder Scope": {"attackmod": (1, "situational")},  # a tick-box: Extra Time or a Complementary Check at 51m+
    # Cyberware Enhancements
    "Expanded Housing": {"slots": 1}, "ICE-Silo": {"slots": 2}, "Kiroshi Premier Cybereye": {"slots": 1},
}


def upgrade_numbers():
    for name, mods in UPGRADE_MODS.items():
        doc = ITEMS.get(("itemUpgrade", name.lower()))
        if not doc:
            NOTES.append(f"upgrade with fixed numbers not in the catalog: {name}")
            continue
        out = doc["system"].setdefault("modifiers", {})
        for key, val in mods.items():
            val, tick = val if isinstance(val, tuple) else (val, None)
            out[key] = {"type": "modifier", "value": val, "isSituational": bool(tick), "onByDefault": False}


# ------------------------------------------------------------------ install plans (Neon Hub's scripts/items/*-mods.js)
# What Neon Hub does when one of these is fitted, as a flag on the item. Each script keeps the same table by name for
# copies made before the flag; tests keep the two in step.
# Capacity attachments: the Capacity Chart column a magazine reads (capacity-mods.js writes the number on install).
CAPACITY_MODS = {"Extended Magazine": {"column": "extended"}, "Drum Magazine": {"column": "drum"}, "Belt Box": {"column": "beltBox"},
                 "Backpack Magazine": {"column": "backpack"}, "Expanded Battery": {"column": "extended", "battery": True},
                 "Kinetic Recycler": {"halve": True}}
# Attachments that rewrite their weapon (host-mods.js): damage dice up to a cap, ROF, hands, concealable.
HOST_MODS = {"Reinforced String": {"dice": {"add": 1, "max": 5}, "hands": 2, "fits": "bow"},
             "Shotgun Rechamber": {"dice": {"add": 1, "max": 5}, "hands": 2, "fits": "shells"},
             "Sniper Rifle Rechamber": {"dice": {"add": 1, "max": 6}, "fits": "sniperRifle"},
             "Rapid Fire": {"rof": {"add": 1, "max": 2}},
             "Sawn Off": {"concealable": True, "notWith": ["upsized power"]},
             "Chainsaw Grip": {"hands": 2},
             # Concealable while folded: Neon Combat Manager's "folded" switch on the weapon (fitted is enough without it).
             "Folding Structure": {"concealable": True, "switch": "folded", "notWith": ["drum magazine", "belt box"]},
             "Melee Range Modification": {"meleeRange": True, "fits": "melee"},
             "Rebuild Reduction": {"rebuildSize": 1}}
# Armor upgrades that change the armor penalty per STAT, and the Neuro-port's slots (armor-mods.js).
# (Improved Flexibility, Mobility and Reflexes left the book on 2026-12-02; armor-mods.js still knows a world's copies by name.)
ARMOR_MODS = {"Ultralight Rebuild": {"all": -1}, "Combat Weave": {"pick": -2}, "Superheavy Plates": {"plates": True},
              # The Combat Weave line's upper tiers: the penalty to its STAT gone; and Metalgear's, 3 less but never better than -1,
              # and only while a Neuro-port is worn.
              "Improved Combat Weave": {"pick": "zero", "suit": True}, "Servo Combat Weave": {"pick": -3, "floor": 1, "needs": "neuroPort", "suit": True},
              "Neuro-port": {"neuralSlots": 2}}
# The armor classes an upgrade is made for, where it isn't every armor (Neon At Home's bench reads it).
ARMOR_CLASSES = {"Improved Combat Weave": ["medium", "heavy", "flak"], "Servo Combat Weave": ["metalgear"]}
# Chrome that comes with options fixed in it, at no Humanity Loss and no slot (built-ins.js adds them when it lands on a
# sheet). A piece sold as a pair gets one of each: the one item stands for both.
BUILT_INS = {"Hausstock-W Arms": ["Gorilla Arm", "Reinforced Cyberlimb Upgrade"],
             "Cockatrice Optics": ["Color Shift", "Image Enhance", "Low Light / Infrared / UV"],
             "Oracle Cybereyes": ["Color Shift", "Image Enhance"],
             "XtremSight": ["MicroOptics", "Opti-Zoom", "TeleOptics"],
             "Rocklin Augmentics Skydrivers": ["Jump Booster"],
             "Wyzard Romanova Cyberlegs": ["Talon Foot"],
             "N-Tech Barrage Cyberarm": ["Projectile Launch System"],
             "Neo-Soviet Cyberarm": ["Standard Hand"]}
# Chrome whose effects are off while its owner meets a threshold (conditional-effects.js).
CONDITIONAL_EFFECTS = {"Dense Marrow": {"body": 13, "fbc": True}, "Heavy Subdermal Plating": {"body": 14, "fbc": True},
                       "N-Tech Barrage Cyberarm": {"body": 9}, "Neo-Soviet Cyberarm": {"body": 8},
                       "Needle Leg": {"skill": {"name": "Athletics", "base": 13}}}
# Chrome that is armor (chrome-armor.js makes a worn armor item of it while it's installed), and what changes that armor.
# "repair": how it mends itself (chrome-repair.js): "healing" 1 SP a day of natural healing, "day" 1 SP every day,
# "quiet" 1 SP at the end of a day it lost none. A Sycust Fleshweave mends in ten minutes' rest instead.
CHROME_ARMOR = {"Skin Weave": {"sp": 7, "kind": "skinweave", "repair": "healing"}, "Sycust Fleshweave": {"sp": 7, "kind": "skinweave"},
                "Subdermal Armor": {"sp": 11, "kind": "subdermal", "repair": "healing"},
                "Nano-Plating": {"sp": 12, "kind": "subdermal", "less": 1, "repair": "quiet"},
                "Heavy Subdermal Plating": {"sp": 13, "kind": "plating", "repair": "healing"},
                "Dragoon Plating": {"sp": 15, "kind": "dragoon", "repair": "day"},
                "Dragoon Plating, Metalgear": {"sp": 18, "kind": "dragoon", "repair": "day"}}
# Chrome that adds to what chrome armor mends by itself: Chitin whenever it does, a Universal Booster for Skinweave and
# Subdermal Armor on a day of natural healing.
CHROME_REPAIR = {"Chitin": {"add": 1}, "Universal Booster": {"add": 1, "on": ["healing"], "kinds": ["skinweave", "subdermal"]}}
CHROME_ARMOR_MODS = {("cyberware", "Rara Avis"): {"sp": 4, "firstFromFull": 1, "kinds": ["skinweave", "subdermal"]},
                     ("itemUpgrade", "Para Bellum (SP 12 or lower / SP 13 or higher)"): {"sp": 1, "kinds": ["skinweave", "subdermal", "plating"]},
                     ("itemUpgrade", "SkinProtect"): {"less": 1, "kinds": ["skinweave"]},
                     # Ranged hits ablate 1 less: which hit is ranged is said by whoever applies the damage (Neon Combat
                     # Manager, from the damage card). "Subdermal Armor; not Skinweave or Dragoon Plating".
                     ("itemUpgrade", "RangeGuard"): {"lessRanged": 1, "kinds": ["subdermal", "plating"]},
                     # Fire: halved at SP11 or lower, can't be set On Fire at SP12+ (read by Neon Combat Manager).
                     ("itemUpgrade", "ThermaSkin"): {"therma": True, "kinds": ["subdermal", "plating"]}}
# What adds slots to the deck a Cybersuite holds (deck-slots.js): Hardware-only as a Bodyweight Suit's is (and not on top
# of one), or one for a Booster Program per piece.
DECK_SLOTS = {("itemUpgrade", "Cogito Lattice"): {"hardware": 1, "asSuit": True}, ("cyberware", "Memory Boost"): {"booster": 1}}
CYBERSUITES = set()  # the branded Cybersuites of the Netrunning chapter, by name (filled as they're read)
# Chrome that holds a weapon its owner supplies (popup-mounts.js links one by flag: CPR installs no weapon in chrome).
POPUP_MOUNTS = {"Popup Melee Weapon": {"kind": "melee", "limb": "arm"}, "Popup Melee Weapon (Cyberleg)": {"kind": "melee", "limb": "leg"},
                "Popup Ranged Weapon": {"kind": "ranged", "limb": "arm"}, "Popup Ranged Weapon (Cyberleg)": {"kind": "ranged", "limb": "leg"}}
# A Knee Mounting lets its leg mount take a one-handed Very Heavy Melee Weapon.
POPUP_MOUNT_MODS = {"Knee Mounting": {"veryHeavy": True}}
# Underbarrels that are a weapon of their own, as CPR's secondary weapon (its own Shotgun Underbarrel is one): the gun it
# is, what it holds and how it fires. A net does no damage.
UNDERBARREL_GUNS = {
    "Micromissile Underbarrel": {"weaponType": "rocketLauncher", "weaponSkill": "Heavy Weapons", "damage": "5d6", "magazine": 3,
                                 "ammoVariety": ["rocket"], "dvTable": "DV Missile Launcher"},
    "NET Launcher Underbarrel": {"weaponType": "shotgun", "weaponSkill": "Shoulder Arms", "damage": "0", "magazine": 2,
                                 "ammoVariety": ["shotgunSlug"], "dvTable": "DV Shotgun (Slug)"},
    # The Shotgun, Grenade Launcher and Bow / Crossbow of the Weapons chapter, with what the underbarrel's entry says it holds.
    "Shotgun Underbarrel": {"weaponType": "shotgun", "weaponSkill": "Shoulder Arms", "damage": "5d6", "magazine": 2,
                            "ammoVariety": ["shotgunShell", "shotgunSlug"], "dvTable": "DV Shotgun"},
    "Grenade Launcher Underbarrel": {"weaponType": "grenadeLauncher", "weaponSkill": "Heavy Weapons", "damage": "6d6", "magazine": 1,
                                     "ammoVariety": ["grenade"], "dvTable": "DV Grenade Launcher"},
    "Crossbow Underbarrel": {"weaponType": "bow", "weaponSkill": "Archery", "damage": "4d6", "magazine": 1,
                             "ammoVariety": ["arrow"], "dvTable": "DV Bow"},
    # A Flamethrower that isn't the Crisp-ER fires as a Shotgun with Heavy Weapons and loads only Incendiary Shotgun
    # Shells (Weapons, Flamethrowers; Core Rules Ch07: 3d6).
    "Flamethrower Underbarrel": {"weaponType": "shotgun", "weaponSkill": "Heavy Weapons", "damage": "3d6", "magazine": 2,
                                 "ammoVariety": ["shotgunShell"], "dvTable": "DV Shotgun"},
    # Battery weapons "fired with the gun's own Skill": the Skill here is the Microwaver's and Shrieker's own, and Neon
    # Hub's underbarrels.js writes the gun's once it's fitted (hostSkill). The 2070 books have no Stun Gun of their own:
    # its damage and class are Cyberpunk RED's (an Exotic Heavy Pistol, 3d6).
    "Microwaver Underbarrel": {"weaponType": "vHeavyPistol", "weaponSkill": "Handgun", "damage": "0", "magazine": 4,
                               "ammoVariety": ["battery"], "dvTable": "DV Pistol", "hostSkill": True},
    "Shrieker Underbarrel": {"weaponType": "vHeavyPistol", "weaponSkill": "Handgun", "damage": "0", "magazine": 4,
                             "ammoVariety": ["battery"], "dvTable": "DV Pistol", "hostSkill": True},
    "Stun Gun Underbarrel": {"weaponType": "heavyPistol", "weaponSkill": "Handgun", "damage": "3d6", "magazine": 4,
                             "ammoVariety": ["battery"], "dvTable": "DV Pistol", "hostSkill": True},
}


def install_plans():
    def stamp(type_, table, flag):
        for name, value in table.items():
            doc = ITEMS.get((type_, name.lower()))
            if not doc:
                NOTES.append(f"{flag}: not in the catalog: {name}")
                continue
            doc["flags"][MOD][flag] = value
    stamp("itemUpgrade", CAPACITY_MODS, "capacityMod")
    stamp("itemUpgrade", HOST_MODS, "hostMod")
    stamp("itemUpgrade", ARMOR_MODS, "armorMod")
    stamp("itemUpgrade", ARMOR_CLASSES, "armorClasses")
    stamp("cyberware", BUILT_INS, "builtIns")
    stamp("cyberware", CONDITIONAL_EFFECTS, "effectUnless")
    stamp("cyberware", CHROME_ARMOR, "chromeArmor")
    stamp("cyberware", CHROME_REPAIR, "chromeArmorRepair")
    for (type_, name), value in CHROME_ARMOR_MODS.items():
        stamp(type_, {name: value}, "chromeArmorMod")
    for (type_, name), value in DECK_SLOTS.items():
        stamp(type_, {name: value}, "deckSlots")
    stamp("cyberware", CYBER_GUN_BY_AMMO, "byAmmo")
    stamp("cyberware", POPUP_MOUNTS, "popupMount")
    stamp("itemUpgrade", POPUP_MOUNT_MODS, "popupMountMod")
    # A Cybersuite: the chrome that holds the deck (the generic one, and the branded ones of the Netrunning chapter).
    for doc in ITEMS.values():
        if doc["type"] == "cyberware" and (doc["name"].lower().startswith("cybersuite") or doc["name"] in CYBERSUITES):
            doc["flags"][MOD]["cybersuite"] = True
    # Launch Capacity Override: its launcher holds 5 (CPR's own magazine modifier on the upgrade: 4 on top of the one
    # both launchers it fits hold).
    lco = ITEMS.get(("itemUpgrade", "launch capacity override"))
    if lco:
        lco["system"].setdefault("modifiers", {})["magazine"] = {"type": "modifier", "value": 4, "isSituational": False, "onByDefault": False}
    else:
        NOTES.append("Launch Capacity Override is not in the catalog")
    # A Memory Boost takes a Neural Link slot and holds no chrome: the slot it gives is its deck's (deck-slots.js).
    mb = ITEMS.get(("cyberware", "memory boost"))
    if mb:
        mb["system"].update({"isFoundational": False, "size": 1})
        mb["system"]["installedItems"].update({"allowedTypes": ["itemUpgrade"], "slots": 0})
    for name, options in BUILT_INS.items():
        for o in options:
            if ("cyberware", o.lower()) not in ITEMS:
                NOTES.append(f"builtIns: {name}'s {o} is not in the catalog")
    for name, g in UNDERBARREL_GUNS.items():
        doc = ITEMS.get(("itemUpgrade", name.lower()))
        if not doc:
            NOTES.append(f"underbarrel not in the catalog: {name}")
            continue
        doc["system"].update({
            "weaponType": g["weaponType"], "weaponSkill": g["weaponSkill"], "damage": g["damage"], "rof": 1, "handsReq": 0, "isRanged": True,  # no hands of its own: CPR adds an underbarrel's to the gun's
            "magazine": {"value": 0, "max": g["magazine"]}, "ammoVariety": g["ammoVariety"], "usesType": "magazine",
            "dvTable": g["dvTable"], "fireModes": {"autoFire": 0, "suppressiveFire": False}, "attackmod": 0, "critFailEffect": "jammed",
            "unarmedAutomaticCalculation": False,
            "installedItems": {"allowed": True, "allowedTypes": ["ammo"], "list": [], "slots": 3, "usedSlots": 0}})
        doc["system"].setdefault("modifiers", {})["secondaryWeapon"] = {"configured": True}
        if g.get("hostSkill"):
            doc["flags"][MOD]["underbarrel"] = {"hostSkill": True}


# Corpochrome (Item Compendium, Cyberware): a brand-name model of a piece of chrome, with one Upgrade Expertise option
# built in that isn't its Tech Upgrade. It is built as its base piece is (type, slots, effects, weapon, every install
# plan), then given its own name, price, Humanity Loss and slots, and stamped with what it counts as (countsAs), which
# Neon Hub, Neon Combat Manager and Neon At Home read wherever they know the base piece by name.
# option: "hl" (lower Humanity Loss), "slot" (an extra slot) or "capacity"; builtIns: what comes fitted on top of the
# base piece's own (built-ins.js: a name goes in at no HL and no slot; { name } goes in as the compendium's piece is,
# with its own slots and HL, unless the entry gives them; type: "itemUpgrade" for an Enhancement). A pair sold as one
# item gets one of each fitted piece; the Infiniti's Reinforced Cyberlimb Upgrade stands for both legs' (HL 3 each).
CORPO_BASE = {}  # model -> its base piece, as the book's table names it (filled as it's read)
CORPOCHROME = {
    "Arasaka Kohama MZ": {"option": "hl", "builtIns": [{"name": "Reinforced Cyberlimb Upgrade"}]},
    # A second Hardware-only slot on top of the Ex-Disk's own (Neon At Home counts it as one Ex-Disk): deck-slots.js.
    "Arasaka Neural Bridge": {"option": "slot", "deckSlots": {"hardware": 1}},
    "Arasaka Yonaguni XC": {"option": "hl", "builtIns": [{"name": "Amplified Hearing"}, {"name": "Level Damper"}, {"name": "Radar Detector (implant)"}]},
    "Biodyne WR-098 Infiniti": {"option": "slot", "builtIns": [{"name": "Reinforced Cyberlimb Upgrade", "humanityLoss": {"static": 6, "roll": "2d6"}}]},
    "Dynalar PX-12 Coolant": {"option": "hl"},
    "Fenghuang Hu Shén-II": {"option": "hl"},
    "Jinguji Superarm": {"option": "slot", "builtIns": ["Superchrome® Covering"]},
    "Jinguji Superlegs": {"option": "hl", "builtIns": ["Superchrome® Covering"]},
    "Kendachi Opti-Blade": {"option": "hl"},
    "Kiroshi Allsight": {"option": "slot"},
    "Militech Bi-Launcher": {"option": "capacity", "magazine": 2},
    "Militech Cannonade": {"option": "slot", "builtIns": [{"name": "Popup Shotgun", "humanityLoss": {"static": 3, "roll": "1d6"}}]},
    "Moore Tech Liskamm-C": {"option": "slot"},
    "Zetatech Superarmor": {"option": "hl", "builtIns": [{"name": "Para Bellum (SP 12 or lower / SP 13 or higher)", "type": "itemUpgrade"}]},
}
CORPO_OPTION = {"hl": "lower Humanity Loss", "slot": "an extra slot", "capacity": "more capacity"}


def corpochrome():
    for name, base_name in CORPO_BASE.items():
        doc, base = ITEMS.get(("cyberware", name.lower())), ITEMS.get(("cyberware", base_name.lower()))
        spec = CORPOCHROME.get(name)
        if not doc or not base or not spec:
            NOTES.append(f"corpochrome: {name} (based on {base_name}): {'no base piece' if not base else 'not in CORPOCHROME'}")
            continue
        own, sysd = doc["system"], json.loads(json.dumps(base["system"]))
        for key in ("description", "sources", "installLocation", "humanityLoss", "price"):
            sysd[key] = own[key]
        if sysd.get("isFoundational"):
            sysd["installedItems"]["slots"] = own["installedItems"]["slots"]  # its "gives N"
        else:
            sysd["size"] = own["size"]
        if spec.get("magazine"):
            sysd["magazine"]["max"] = spec["magazine"]
        opt = CORPO_OPTION[spec["option"]]
        sysd["description"]["value"] = sysd["description"]["value"].replace(
            "<p><small>", f"<p><strong>Corpochrome</strong> of the {html.escape(base['name'], quote=False)}: it works as that piece does and takes its Enhancements. "
            f"Built-in option: {opt}, which isn't its Tech Upgrade (Item Compendium, Cyberware, Corpochrome).</p><p><small>", 1)
        doc["system"], doc["img"] = sysd, base["img"]
        doc["effects"] = []
        for e in json.loads(json.dumps(base["effects"])):
            e["name"] = name + e["name"][len(base["name"]):] if e["name"].startswith(base["name"]) else e["name"]
            e["_id"] = rid("effect", doc["_id"], e["name"])
            e["_key"] = f"!items.effects!{doc['_id']}.{e['_id']}"
            doc["effects"].append(e)
        flags = {k: v for k, v in json.loads(json.dumps(base["flags"][MOD])).items() if k != "source2070"}
        flags.update({"source2070": doc["flags"][MOD]["source2070"], "countsAs": base["name"], "corpochrome": {"base": base["name"], "option": spec["option"]}})
        if spec.get("builtIns"):
            flags["builtIns"] = flags.get("builtIns", []) + spec["builtIns"]
        if spec.get("deckSlots"):
            flags["deckSlots"] = spec["deckSlots"]
        doc["flags"][MOD] = flags
        for o in flags.get("builtIns", []):
            o = o if isinstance(o, dict) else {"name": o}
            if (o.get("type", "cyberware"), o["name"].lower()) not in ITEMS:
                NOTES.append(f"corpochrome: {name}'s fitted {o['name']} is not in the catalog")
    for name in CORPOCHROME:
        if name not in CORPO_BASE:
            NOTES.append(f"corpochrome: {name} is not in the book's table")


def rebuild_items():
    """The three Rebuilds as attachments to carry and fit (a RED-era gun's conversion, a modular gun's type): 1,000eb and 2 slots each."""
    for t in TYPES_2070:
        name = f"{t.title()} Rebuild"
        if ("itemUpgrade", name.lower()) in ITEMS:
            continue
        rules = TYPE_RULES.get(t, "")
        desc = para(f"Makes the weapon it's fitted to a <strong>{t.title()}</strong> weapon. One per weapon; a Tech installs or removes one in 1 hour.", rules,
                    fields_html({"Cost": "1,000eb (Very Expensive)", "Slots": "2"}))
        doc = upgrade(name, "weapon", "1,000eb (Very Expensive)", 2, desc, ("Attachments & Mods", "Rebuilds"), tag="HOUSE RULE")
        if doc:
            doc["flags"][MOD]["rebuild2070"] = t


MODULAR = re.compile(r"^Militech Stalker\b")


def modular_weapons():
    """A gun that comes apart (the Militech Stalker): sold in pieces, concealable that way, and it takes its type from the Rebuild fitted."""
    for doc in ITEMS.values():
        if doc["type"] == "weapon" and MODULAR.search(doc["name"]):
            doc["flags"][MOD]["modular"] = {"apart": True}
            doc["flags"][MOD].pop("weaponType2070", None)
            doc["system"]["concealable"] = {"concealable": True, "isConcealed": False}
            doc["system"]["equipped"] = "owned"


# Upgrades that are a gun: the generic weapon it is, what it holds and how it fires (Core Rules Ch.11).
ONBOARD_GUNS = {
    "onboard machine gun": {"base": "assault rifle", "rounds": 30, "modes": {"autoFire": 4, "suppressiveFire": True}, "ammo": "basic ammunition (rifle)",
                            "text": "A front-facing Assault Rifle, Autofire only, 30 rounds. The driver fires it as an Action."},
    # Rockets have no Basic grade: Armor-Piercing is their basic one (Ammo & Explosives).
    "onboard rocket pod": {"base": "rocket launcher", "rounds": 3, "spare": 0, "modes": {"autoFire": 0, "suppressiveFire": False}, "ammo": "armor-piercing ammunition (rocket)",
                           "text": "A Rocket Launcher with a drum of 3. The driver fires it as an Action."},
}


def split_list(text):
    """A model's upgrade list, cut where its sentence ends and at its commas, minding brackets ("Mk. 31", "[w/ Belt Box]")."""
    parts, depth, cur = [], 0, ""
    for i, ch in enumerate(text):
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        if depth == 0 and ch in ",;":
            parts.append(cur)
            cur = ""
            continue
        if depth == 0 and ch == "." and (i + 1 == len(text) or text[i + 1] == " "):
            break
        cur += ch
    parts.append(cur)
    return [strip(p) for p in parts if strip(p)]


def vehicle_upgrade(name):
    n = norm(plain(name))
    n = UPGRADE_ALIASES.get(n, n)
    if not n:
        return None
    hit = ITEMS.get(("itemUpgrade", n))
    return hit if hit and hit["system"].get("type") == "vehicle" else None


def upgrades_in(notes):
    """What the book lists on a model: [(the name as listed, the catalog's upgrade)], and the names nothing matched.
    What older versions of this missed comes last ("late"): an embedded upgrade's id counts its place, and those stay."""
    text = plain(notes).replace("&amp;", "&")
    found, missing, late = [], [], []
    lists = [m.group(1) for m in re.finditer(r"(?:Upgrades?|Also):\s*(.+)", text)]
    if lists:
        lists = [lists[0]] + [m.group(1) for m in re.finditer(r"Also:\s*(.+)", text)][:1]
    else:
        # "Compact Groundcar: …", or "Compact Groundcar with AV-4 Engine Upgrade, …"
        m = re.match(r"[^:.]{3,60}:\s*(.+)", text) or re.match(r"[^:.,]{3,40} with (?=[A-Z])(.+)", text)
        lists = [m.group(1)] if m else []
    for part in [p for l in lists for p in split_list(l)]:
        count = re.search(r"\s*(?:\[x(\d+)\]|(?<= )[×x](\d+))(?=\s*(?:[(\[]|$))", part)
        n = int(next(g for g in count.groups() if g)) if count else 1
        part = part[:count.start()] + part[count.end():] if count else part
        part = re.sub(r"^\W+", "", part)
        tech = re.match(r"TUp \((.+?)\)\s+(?=[A-Z])", part)
        extras = [tech.group(1)] if tech else []
        part = part[tech.end():] if tech else part
        extras += [x for w in re.findall(r"[(\[]w/ ([^)\]]+)", part) for x in re.split(r"\s*&\s*|\s+and\s+", w)]
        # Named in passing: "200 SDP (including Heavy Chassis)", "a flying billboard with a Communications Center".
        passing = re.search(r"\(including ([^)]+)\)|^a [^(\[]* with an? (.+)$", part)
        up = vehicle_upgrade(next(g for g in passing.groups() if g)) if passing else None
        if up:
            late.append((up["name"], up))
            continue
        front = re.match(r"two front (.+?)s?$", part)  # "two front Onboard Machine Guns"
        up = vehicle_upgrade(front.group(1)) if front else None
        if up:
            late += [(up["name"], up)] * 2
            continue
        base = strip(re.sub(r"\s*[(\[].*$|\s+with an? .*$", "", part))
        if not base or NOT_UPGRADES.search(base):
            continue
        up = vehicle_upgrade(base)
        if not up:
            missing.append(base)
            continue
        grade = re.match(r"[^(]+(\((?:Simple|Complex|Advanced)[^)]*\))", part)
        found += [(f"{up['name']} {grade.group(1)}" if grade else up["name"], up)] * min(n, 12)
        for x in extras:  # a Tech Upgrade or a fitting that is an upgrade of its own ("TUp (Turbocharged)", "w/ Stalwart Shell")
            xu = vehicle_upgrade(x)
            if xu and xu is not up:
                found.append((xu["name"], xu))
                late += [(xu["name"], xu)] * (min(n, 12) - 1)  # "[x2]": each has its own
        # A Tech Upgrade with its own note ("TUp (Hardwired Locks [DV23 …])"), and a fitting listed without its "w/".
        loose = [(extras[0].split(" [")[0], 1)] if tech and " [" in extras[0] else []
        loose += [(x, n) for w in re.findall(r"\((?!w/)([^)]+ & [^)]+)\)", part) for x in w.split(" & ")]
        for x, times in loose:
            xu = vehicle_upgrade(x)
            if xu and xu is not up:
                late += [(xu["name"], xu)] * min(times, 12)
    return found + late, missing


def fit_vehicles():
    """Mount each model's listed upgrades on its sheet (MMuton's Upgrades tab shows itemUpgrades flagged `mounted`)."""
    for aid, name, notes in VEHICLE_FITS:
        doc = ACTORS[aid]
        found, missing = upgrades_in(notes)
        for m in missing:
            NOTES.append(f"Vehicle {name}: upgrade not in the catalog: {m}")
        for label, up in found:
            e = json.loads(json.dumps(up))
            e["_id"] = rid("embed", aid, up["_id"], place(doc))
            e["_key"] = f"!actors.items!{aid}.{e['_id']}"
            e["name"] = label
            e.pop("folder", None)
            e.pop("sort", None)
            e["flags"].setdefault(VAS, {})["mounted"] = True
            doc["items"].append(e)
        doc["flags"][MOD]["vehicle2070"]["upgrades"] = len(found)
        rooms = re.search(r"\b(\d+) rooms?\b", plain(notes))
        if rooms:
            doc["flags"][MOD]["vehicle2070"]["rooms"] = int(rooms.group(1))
        # The guns an upgrade is: on the driver's seat, to fire from there (Core Rules Ch.11), with a first load aboard.
        seat = doc["flags"][VAS]["positions"][0]["id"]
        for label, up in found:
            spec = ONBOARD_GUNS.get(up["name"].lower())
            gun = ITEMS.get(("weapon", spec["base"])) if spec else None
            if not gun:
                continue
            e = json.loads(json.dumps(gun))
            e["_id"] = rid("embed", aid, gun["_id"], place(doc))
            e["_key"] = f"!actors.items!{aid}.{e['_id']}"
            e["name"] = up["name"]
            e.pop("folder", None)
            e.pop("sort", None)
            e["system"]["magazine"]["max"] = spec["rounds"]
            e["system"]["fireModes"] = dict(spec["modes"])
            e["system"]["equipped"] = "equipped"
            e["system"]["description"]["value"] = para(spec["text"]) + f"<p><small>{html.escape(CORE_RULES)}</small></p>"
            e["flags"].setdefault(VAS, {})["mountedPosition"] = seat
            e["flags"][MOD]["onboard"] = True
            doc["items"].append(e)
            ammo = ITEMS.get(("ammo", spec["ammo"])) if spec.get("ammo") else None
            if ammo:
                # It comes loaded: full, with the rounds it's loaded from aboard (and a spare load for a machine gun).
                spare = spec.get("spare", spec["rounds"])
                have = next((i for i in doc["items"] if i["type"] == "ammo" and i["name"] == ammo["name"]), None)
                if have:
                    have["system"]["amount"] += spare
                else:
                    have = json.loads(json.dumps(ammo))
                    have["_id"] = rid("embed", aid, ammo["_id"], place(doc))
                    have["_key"] = f"!actors.items!{aid}.{have['_id']}"
                    have.pop("folder", None)
                    have.pop("sort", None)
                    have["system"]["amount"] = spare
                    have["flags"][MOD]["onboard"] = True
                    doc["items"].append(have)
                e["system"]["magazine"]["value"] = spec["rounds"]
                e["system"]["installedItems"]["list"] = [have["_id"]]
        mount_listed_guns(doc, notes)


def top_split(text, sep):
    """Split on a separator that isn't inside brackets."""
    out, depth, cur = [], 0, ""
    for c in text:
        depth += (c in "([{") - (c in ")]}")
        if c == sep and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += c
    return [x.strip() for x in out + [cur] if x.strip()]


def mount_guns_in(notes):
    """The guns a model's notes name on its Vehicle Heavy Weapon Mounts, one entry a gun: [(name, [attachments])]."""
    text, out = fix_text(plain(notes).replace("&amp;", "&")), []
    for m in re.finditer(r"Weapons? Mount(?: ×(\d+))? \(", text):
        end, depth = m.end(), 1
        while end < len(text) and depth:
            depth += (text[end] == "(") - (text[end] == ")")
            end += 1
        after = re.match(r"\s*\[x(\d+)\]", text[end:])
        n = int(m.group(1) or (after.group(1) if after else 1))
        for thing in top_split(re.sub(r"^w/ ", "", text[m.end():end - 1]), "&"):
            if re.match(r"Remote Weapon System$|empty$", thing):
                continue
            name, _, parts = thing.partition(" [w/ ")
            out += [(name.strip(), top_split(parts.rstrip("] "), ","))] * n
    return out


# How a vehicle's entry spells a mounted gun -> its name in the catalog.
MOUNT_ALIASES = {"mini-swarm launcher": "mini-swarm launcher", "twin autocannon": "twin-linked autocannons", "emg-70": "rhinemetall emg-70 railgun",
                 "militech achilles m-179e achilles": "militech m-179e achilles", "militech mk.31 hmg": "militech mk. 31 hmg"}


def mount_listed_guns(doc, notes):
    """A model that names the gun on a mount comes with it there. They come last, so every other item keeps its id.
    ("Weapon Mount with a Techtronika BMG-570" is add_vehicle's.)"""
    fitted = []
    for name, parts in mount_guns_in(notes):
        gun = find_item(MOUNT_ALIASES.get(name.lower(), name), ("weapon",))
        ups = [find_item(re.sub(r"\s*\(.*$", "", p), ("itemUpgrade",)) for p in parts]
        if not gun or not all(ups):
            NOTES.append(f"Vehicle {doc['name']}: mounted gun not in the catalog: {name} {parts}")
            continue
        damage = next((d.group(1) for d in (re.search(r"\((\d+d6) Single Shot", p) for p in parts) if d), None)
        for e in mounted_gun(doc["_id"], gun, doc["flags"][VAS]["positions"], fitted.count(gun["_id"]), ups, damage):
            e["_id"] = e.pop("_embedId")
            have = next((i for i in doc["items"] if i["_id"] == e["_id"]), None)
            if have:  # the same rounds as another gun on its mounts: one stack
                have["system"]["amount"] += e["system"]["amount"]
                continue
            e["_key"] = f"!actors.items!{doc['_id']}.{e['_id']}"
            e.pop("folder", None)
            e.pop("sort", None)
            doc["items"].append(e)
        fitted.append(gun["_id"])


def norm(s):
    return re.sub(r"\s*/\s*", "/", s.lower()).strip()


ALIASES = {"integrated techscanner": "techscanner (arm)", "techtronika russia bmg-570": "techtronika bmg-570"}
# The book's Range Table Modification: which table each barrel, tube, choke or limb puts a weapon on.
RTM = {"pistol": {"snub barrel": "Snubnose Pistol", "long barrel": "Long Barrel Pistol"}, "smg": {"short barrel": "Subcompact SMG"},
       "shotgun": {"short barrel": "Short Barrel Shotgun", "choke": "Long Barrel Shotgun"},
       "rifle": {"carbine barrel": "Carbine", "battle barrel": "Battle Rifle", "marksman barrel": "Marksman Rifle"},
       "sniper": {"scout barrel": "Scout Rifle", "long barrel": "Anti-materiel Rifle"}, "bow": {"short limbs": "Shortbow", "long limbs": "Longbow"},
       "launcher": {"short tube": "Grenade Launcher", "standard tube": "Rocket Launcher", "long tube": "Missile Launcher"}}
FAMILY = {"medPistol": "pistol", "heavyPistol": "pistol", "vHeavyPistol": "pistol", "smg": "smg", "heavySmg": "smg", "shotgun": "shotgun",
          "assaultRifle": "rifle", "sniperRifle": "sniper", "bow": "bow", "grenadeLauncher": "launcher", "rocketLauncher": "launcher"}
# What a family's modification fits: a weapon on one of these tables (the 2070 ones, then the system's own names for
# them), whatever its type, so Exotic Weapons qualify; a weapon with no table of its own goes by its type.
RTM_FAMILY = {"pistol": ("Pistols", ["DV Pistol", "DV Snubnose Pistol", "DV Long Barrel Pistol"], ["DV Long-Barrel Pistol"]),
              "smg": ("SMGs and Heavy SMGs", ["DV SMG", "DV Subcompact SMG"], []),
              "shotgun": ("Shotguns", ["DV Shotgun", "DV Short Barrel Shotgun", "DV Long Barrel Shotgun"], ["DV Shotgun (Slug)"]),
              "rifle": ("Assault Rifles", ["DV Assault Rifle", "DV Carbine", "DV Battle Rifle", "DV Marksman Rifle"], []),
              "sniper": ("Sniper Rifles", ["DV Sniper Rifle", "DV Scout Rifle", "DV Anti-materiel Rifle"], []),
              "bow": ("Bows and Crossbows", ["DV Bow", "DV Shortbow", "DV Longbow"], ["DV Bows & Crossbows"]),
              "launcher": ("Launchers", ["DV Grenade Launcher", "DV Rocket Launcher", "DV Missile Launcher"], [])}
RTM_LABEL = {"pistol": "Pistol", "smg": "SMG", "shotgun": "Shotgun", "rifle": "Assault Rifle", "sniper": "Sniper Rifle", "bow": "Bow", "launcher": "Launcher"}
RTM_PATH = ("Attachments & Mods", "Range Table Modifications")
# Upgrades made from one book row (a Range Table Modification per option, keyed (family, option), and the second SMG Cyclic
# Internals). Kept out of ITEMS until the end, so they don't move every later item's sort.
HELD = {}


def range_mod(name, weapon):
    """The table a barrel/tube/limbs attachment puts this weapon on, or None if it isn't one."""
    n = re.sub(r"^(?:SMG|Sniper Rifle|Sniper|Shotgun|Pistol|Rocket|Grenade|Assault Rifle|Bow)\s+", "", plain(name)).lower()
    return RTM.get(FAMILY.get(weapon["system"]["weaponType"], ""), {}).get(n)


def range_mod_item(name, weapon):
    """The Range Table Modification upgrade for this attachment on this weapon, or None."""
    n = re.sub(r"^(?:SMG|Sniper Rifle|Sniper|Shotgun|Pistol|Rocket|Grenade|Assault Rifle|Bow)\s+", "", plain(name)).lower()
    return HELD.get((FAMILY.get(weapon["system"]["weaponType"], ""), n))


def range_mods():
    """The book's one Range Table Modification row, as an upgrade per barrel, choke, limbs or tube. Each carries what it
    does in flags (the table it puts the weapon on, and the tables and weapon types it fits), which Neon Hub applies
    when it's installed. The book's row stays, under its own id, as an old entry that changes nothing."""
    generic = ITEMS.get(("itemUpgrade", "range table modification"))
    if not generic:
        NOTES.append("Range Table Modification: the book's row wasn't found")
        return
    base_sort = generic["sort"]
    generic["folder"] = folder("items-2070", RTM_PATH, COLORS.get(RTM_PATH[0]))
    generic["flags"][MOD]["rangeMod"] = {"legacy": True}
    generic["system"]["description"]["value"] = para(
        "<strong>The book's summary entry.</strong> It changes nothing by itself: install the barrel, choke, limbs or tube for your "
        "weapon from this folder instead, and Neon Hub moves the weapon to its new range table.") + generic["system"]["description"]["value"]
    i = 0
    for fam, options in RTM.items():
        who, tables, system_names = RTM_FAMILY[fam]
        types = sorted(t for t, f in FAMILY.items() if f == fam)
        for opt, table in options.items():
            label = string.capwords(opt)
            name = f"{label} ({RTM_LABEL[fam]})"
            desc = para(f"A Range Table Modification for {who}: the weapon fires on the {table} range table (DV {table}) instead of its own, "
                        "and nothing else about it changes.",
                        "Takes no Attachment Slot and fits Exotic Weapons that use one of these tables. One Range Table Modification at "
                        "a time: take the old one out before another goes in. None while a Conversion Kit is in.",
                        f"<strong>Fits:</strong> weapons on the {html.escape(', '.join(t[3:] for t in tables[:-1]))} or {html.escape(tables[-1][3:])} "
                        "table<br><strong>Cost:</strong> 100eb")
            doc = upgrade(name, "weapon", "100eb", 0, desc, RTM_PATH)
            doc["img"] = generic["img"]
            ITEMS.pop(("itemUpgrade", name.lower()))
            i += 1
            doc["sort"] = base_sort + i
            doc["flags"][MOD]["rangeMod"] = {"table": f"DV {table}", "family": fam, "option": label, "tables": tables + system_names,
                                         "weaponTypes": types}
            HELD[(fam, opt)] = doc


# The book's Autofire attachments, as what they do to a gun (Neon Hub applies it when one's installed, and the ACPAs'
# guns carry it): the Autofire table and rating they set, when a better rating applies, and what they fit; one that adds
# to the rating; and ones that take Autofire and Suppressive Fire away.
AF_MP, AF_SMG, AF_AR, AF_MG = "DV Pistol (Autofire, Machine Pistol)", "DV SMG (Autofire)", "DV Assault Rifle (Autofire)", "DV Machine Gun (Autofire)"
AUTOFIRE_MODS = {
    "Pistol Autosear": {"fits": "pistol", "table": AF_MP, "rating": 3, "boosted": 4, "boostIf": ["excellent", "automatic"], "suppressive": True},
    "SMG Cyclic Internals (SMG 4)": {"fits": "smg3", "table": AF_SMG, "rating": 4},
    "SMG Cyclic Internals (Machine Pistol 4)": {"fits": "smg3", "table": AF_MP, "rating": 4},
    "Shotgun Automatic Control Group": {"fits": "shells", "table": AF_MP, "rating": 3, "boosted": 4, "boostIf": ["excellent", "automatic"]},
    "Constant Recoil System": {"fits": "assaultRifle", "table": AF_MG, "rating": 3, "boosted": 4, "boostIf": ["excellent"]},
    "Upsized Power": {"delta": 1},
    "Binary Trigger": {"none": True},
    "Electrothermal Enhancement (ETE)": {"none": True},
}
AF_CARD = {"machine pistol": AF_MP, "smg": AF_SMG, "assault rifle": AF_AR, "machine gun": AF_MG}
# What the attachments do to the rounds an Autofire or Suppressive Fire attack spends (Cyberpunk RED spends 10): the
# control group's 4-slug bursts and 4-shell attacks (dodged at -3), the Gatling Barrel's double, the Efficient
# Autosear's 6 for 10, the Superior Autosear's halving of 20+ and the Burst Governor's 5 fewer.
BURST_MODS = {
    "Shotgun Automatic Control Group": {"slugs": 4, "shells": 4, "shellDodge": -3},
    "Gatling Barrel": {"double": True},
    "Efficient Autosear": {"tenTo": 6},
    "Superior Autosear": {"twentyPlus": True},
    "Burst Governor": {"less": 5, "min": 5},
    # A Single Shot as Burst Fire spends 2 more: always for the Fixed option, else while the weapon's "burst" switch is on.
    "Burst Mod Internals (Bimodal / Fixed / Selective)": {"burstFire": 2, "switch": "burst"},
    # Autofire spends double while the weapon's "heavy" switch is on (Neon Combat Manager's).
    "Heavy Barrel": {"switchDouble": "heavy"},
}


def burst_governor():
    """The Burst Governor, from the book's Street Stock (a street Tech's Tech Upgrade, Hot): as an upgrade to install in
    the gun, since it changes what its bursts spend. Held back like the Range Table Modifications."""
    raw = open(os.path.join(BOOK, "out", "compendium_markup.txt"), encoding="utf-8").read()
    row = re.search(r"^\| Hot \| Burst Governor \| ([^|]+) \| ([^|]+) \|", raw, re.M)
    if not row:
        NOTES.append("Burst Governor: the Street Stock row wasn't found")
        return
    path = ("Invented Tech", "Street Stock")
    doc = upgrade("Burst Governor", "weapon", "1,000eb", 0,
                  para(inline(row.group(2)), "A Tech Upgrade a street Tech stocks (Street Stock, Hot): it uses up the weapon's one Tech Upgrade.",
                       fields_html({"Fits": row.group(1), "Cost": "1,000eb"})), path)
    ITEMS.pop(("itemUpgrade", "burst governor"))
    HELD[("street", "burst governor")] = doc


def autofire_mods():
    """Flag the Autofire attachments with what they do. SMG Cyclic Internals is two options (SMG 4 or Machine Pistol 4):
    the book's entry becomes the SMG 4 one, under its own id, and the Machine Pistol 4 one is new."""
    cyclic = ITEMS.pop(("itemUpgrade", "smg cyclic internals"), None)
    if cyclic:
        cyclic["name"] = "SMG Cyclic Internals (SMG 4)"
        ITEMS[("itemUpgrade", cyclic["name"].lower())] = cyclic
        mp = upgrade("SMG Cyclic Internals (Machine Pistol 4)", "weapon", "100eb", 0, cyclic["system"]["description"]["value"].rsplit("<p><small>", 1)[0],
                     ("Attachments & Mods", "Attachments"))
        ITEMS.pop(("itemUpgrade", mp["name"].lower()))
        mp["sort"], mp["img"], mp["folder"] = cyclic["sort"] + 1, cyclic["img"], cyclic["folder"]
        HELD[("autofire", "cyclic mp")] = mp
        for doc, rating in ((cyclic, "SMG 4"), (mp, "Machine Pistol 4")):
            doc["system"]["description"]["value"] = para(f"<strong>This option:</strong> Autofire ({rating}).") + doc["system"]["description"]["value"]
    for name, flag in AUTOFIRE_MODS.items():
        doc = held("itemUpgrade", name)
        if not doc:
            NOTES.append(f"Autofire attachment not in the catalog: {name}")
            continue
        doc["flags"][MOD]["autofireMod"] = dict(flag)
    for name, flag in BURST_MODS.items():
        doc = held("itemUpgrade", name)
        if not doc:
            NOTES.append(f"Burst attachment not in the catalog: {name}")
            continue
        doc["flags"][MOD]["burstMod"] = dict(flag)


def autofire_table(gun):
    """The Autofire table a gun fires on: Neon Hub's flag, the one its card names, else its type's."""
    if gun["flags"].get(MOD, {}).get("autofireTable"):
        return gun["flags"][MOD]["autofireTable"]
    m = re.search(r"Autofire\s*\(\s*([A-Za-z ]+?)\s*\d", re.sub(r"<[^>]+>", " ", gun["system"]["description"]["value"]))
    if m and m.group(1).lower().strip() in AF_CARD:
        return AF_CARD[m.group(1).lower().strip()]
    t = gun["system"]["weaponType"]
    return {"smg": AF_SMG, "heavySmg": AF_SMG, "medPistol": AF_MP, "heavyPistol": AF_MP, "vHeavyPistol": AF_MP}.get(t) or \
        ((AF_MG if "Machine Gun" in gun["system"]["dvTable"] else AF_AR) if t == "assaultRifle" else None)


def fit_autofire(gun, up):
    """An Autofire attachment fitted to an ACPA's gun, as Neon Hub applies it: the rating, Suppressive Fire and table, with
    the gun's own kept for when it comes out."""
    flag = up["flags"].get(MOD, {}).get("autofireMod")
    if not flag or "table" not in flag:
        return
    fm = gun["system"]["fireModes"]
    gun["flags"].setdefault(MOD, {})["autofireBase"] = {"autoFire": fm["autoFire"], "suppressiveFire": fm["suppressiveFire"], "table": None}
    boost = ("excellent" in flag.get("boostIf", []) and gun["system"]["quality"] == "excellent") or ("automatic" in flag.get("boostIf", []) and fm["autoFire"] > 0)
    fm["autoFire"] = flag.get("boosted", flag["rating"]) if boost else flag["rating"]
    fm["suppressiveFire"] = fm["suppressiveFire"] or flag.get("suppressive", False)
    gun["flags"][MOD]["autofireTable"] = flag["table"]


def range_mods_done():
    """Put the held-back upgrades in the pack, and mark the weapons the book bars Range Table Modifications from."""
    for doc in HELD.values():
        ITEMS[("itemUpgrade", doc["name"].lower())] = doc
    for doc in ITEMS.values():
        if doc["type"] == "weapon" and "No Range Table Modification" in doc["system"]["description"]["value"]:
            doc["flags"][MOD]["noRangeMod"] = True
        # "Autofire and Suppressive Fire only, 20 rounds each": what its bursts spend (Cyberpunk RED's are 10).
        burst = re.search(r"Autofire[^.<]*only[^.<]*?(\d+) rounds each", doc["system"]["description"]["value"]) if doc["type"] == "weapon" else None
        if burst:
            doc["flags"][MOD]["autofireRounds"] = int(burst.group(1))


def held(type_, name):
    """An item by its exact name, in ITEMS or still held back."""
    return ITEMS.get((type_, name.lower())) or next((d for d in HELD.values() if d["type"] == type_ and d["name"].lower() == name.lower()), None)


def find_item(name, types=("weapon", "cyberware")):
    n = plain(re.sub(r"^TUp \([^)]*\)\s*", "", name))
    for t in types:  # an exact name first ("SMG Cyclic Internals (Machine Pistol 4)" is its own item)
        if held(t, n):
            return held(t, n)
    n = re.sub(r"\s*\((?:Machine Pistol|SMG|Assault Rifle) \d\)$", "", n)
    n = ALIASES.get(n.lower(), ALIASES.get(re.sub(r"\s*\((?:Silver|Gold)\)$", "", n).lower(), n))
    n = re.sub(r"\s+w/.*$", "", n)
    n = re.sub(r"\s*\((?:Silver|Gold|x\d|×\d|[^)]*Welder)\)$", "", n).strip()
    n = re.sub(r"\s*×\d+$", "", n).strip()
    n = re.sub(r"^EQ ", "", n)
    for t in types:
        for (tt, k), v in ITEMS.items():
            if tt == t and norm(k) == norm(n):
                return v
    for t in types:
        if (t, n.lower()) in ITEMS:
            return ITEMS[(t, n.lower())]
    for t in types:
        for (tt, k), v in ITEMS.items():
            if tt == t and (norm(k).startswith(norm(n)) or norm(n) in norm(k)) and len(n) > 5:
                return v
    return None


def add_acpa(m, flavor, path):
    name, cost, stats, frame, weapons, cyberware = m[:6]
    hp, sp = num(re.search(r"(\d+)\s*HP", stats).group(1)), num(re.search(r"(\d+)\s*SP", stats).group(1))
    body = re.search(r"BODY\s*(\d+)", stats)
    aid = rid("actor", name.lower())
    pilot = seat(rid("pos", aid, "pilot"), "Pilot", 1, "Evasion, Athletics, Brawling, Melee Weapon, Heavy Weapons", weapons=True, control=True)
    items = [armor_plate(name, sp)]
    missing = []

    def embed(it):
        e = json.loads(json.dumps(it))
        e["_embedId"] = rid("embed", aid, it["_id"], len(items))
        items.append(e)
        return e

    def fit(gun, part):
        """Fit an attachment into a gun: CPR's installed list and slots, and a barrel's new range table."""
        table = range_mod(part, gun)
        up = range_mod_item(part, gun) if table else find_item(part, ("itemUpgrade",))
        if not up:
            return False
        e = embed(up)
        e["system"]["equipped"] = "owned"
        gun["system"]["installedItems"]["list"].append(e["_embedId"])
        gun["system"]["installedItems"]["usedSlots"] += e["system"].get("size", 0)
        # Onboard fits are the suit maker's: the gun takes them whatever its catalog slots say.
        gun["system"]["installedItems"]["slots"] = max(gun["system"]["installedItems"]["slots"], gun["system"]["installedItems"]["usedSlots"])
        fit_autofire(gun, up)
        if table:
            # As Neon Hub does when one's installed: the gun's own table is kept, for when it comes out.
            gun["flags"].setdefault(MOD, {})["dvTableBase"] = gun["system"]["dvTable"]
            gun["system"]["dvTable"] = f"DV {table}"
        return True

    gun = None
    for w in [x.strip() for x in re.split(r",\s*(?![^()]*\))", weapons) if x.strip()]:
        count = re.search(r"\s*×(\d+)$", w)
        w = w[:count.start()] if count else w
        base, _, parts = w.partition(" w/ ")
        it = find_item(base, ("weapon",))
        if it:
            for _ in range(int(count.group(1)) if count else 1):
                gun = embed(it)
                gun["flags"].setdefault(VAS, {})["mountedPosition"] = pilot["id"]
                gun["system"]["equipped"] = "equipped"
                for part in [x for x in re.split(r"\s*&\s*", parts) if x]:
                    if not fit(gun, part):
                        missing.append(part)
        elif gun and all(range_mod(x, gun) or find_item(x, ("itemUpgrade",)) for x in re.split(r"\s*&\s*", w)):
            for part in re.split(r"\s*&\s*", w):  # more of the last gun's attachments, after a comma
                fit(gun, part)
        else:
            missing.append(w)
    chrome = []
    for c in [x.strip() for x in re.split(r",\s*(?![^()]*\))", cyberware) if x.strip()]:
        it = find_item(c, ("cyberware",))
        if it:
            e = embed(it)
            e["flags"].setdefault(VAS, {})["installed"] = True
            chrome.append(e["_embedId"])
        else:
            missing.append(c)
    if missing:
        NOTES.append(f"ACPA {name}: not in the catalog, listed in the description only: {', '.join(missing)}")
    desc = para(f"<em>{inline(flavor)}</em>", fields_html({"Cost": cost, "Frame / Shell": frame, "Stats": stats, "Onboard weapons": weapons,
                                                          "Onboard cyberware": cyberware}),
                "One pilot. The suit's stats modify the pilot's; see the Item Compendium, Power Armor.")
    actor(name, f"{ASSETS}/vehicles/acpa.svg",
          {"stats": {"body": {"value": int(body.group(1)) if body else 0}}, "derivedStats": {"hp": {"value": hp, "max": hp}},
           "installedItems": {"allowed": True, "allowedTypes": ["cyberware"], "list": chrome},
           "information": {"description": desc + source_html("Power Armor"), "alias": "", "history": "", "notes": ""}},
          items, path, {"core": {"sheetClass": f"{VAS}.VehicleSheet"}, VAS: {"positions": [pilot]}, MOD: {"acpa2070": {"cost": cost, "frame": frame}}})


STATS = ["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"]


def add_pet(p, path):
    stats = {k.lower(): int(v) for k, v in re.findall(r"\b(INT|REF|DEX|TECH|COOL|WILL|MOVE|BODY|EMP)\s+(\d+)", p["stats"])}
    system = {"stats": {k: {"value": stats.get(k, 0)} for k in STATS}, "derivedStats": {"hp": {"value": p["hp"], "max": p["hp"]}},
              "information": {"description": para(f"<em>{inline(p.get('line', ''))}</em>",
                                                  fields_html({"Cost": p["cost"], "Lifestyle": p.get("life"), "Cyberware slots": p.get("slots"), "Threat": p.get("level"),
                                                               "Death Save": p.get("ds"), "Seriously Wounded": p.get("sw"), "Attacks": p.get("weapons"),
                                                               "Armor": p.get("armor"), "Skills": p.get("skills"), "Cyberware": p.get("cyber"), "Notes": p.get("notes")}))
                              + source_html("Cyberpets"), "alias": "", "history": "", "notes": ""}}
    actor(p["name"], f"{ASSETS}/vehicles/cyberpet.svg", system, [], path, {MOD: {"pet2070": {"cost": p["cost"]}}})


# ------------------------------------------------------------------ DV tables
TABLES = []


def dv_tables():
    bands = [tuple(int(x) for x in b.split("-")) for b in RT.BANDS]
    abands = [tuple(int(x) for x in b.split("-")) for b in RT.AUTO_BANDS]
    defs = [(f"DV {k}", bands, v, "Single shot") for k, v in RT.SINGLE.items()]
    auto_names = {"Machine Pistol": "DV Pistol (Autofire, Machine Pistol)", "SMGs": "DV SMG (Autofire)", "Assault Rifle": "DV Assault Rifle (Autofire)",
                  "Machine Gun": "DV Machine Gun (Autofire)"}
    defs += [(auto_names[k], abands, v, "Autofire") for k, v in RT.AUTOFIRE.items()]
    defs += [("DV Machine Gun", bands, RT.SINGLE["Assault Rifle"], "Single shot (fires on the Assault Rifle table)")]
    # CPR's own table names, so the system's weapons still find a table: the 2070 rules' values for each.
    defs += [("DV Bows & Crossbows", bands, RT.SINGLE["Bow"], "Single shot (the Bow table)"),
             ("DV Long-Barrel Pistol", bands, RT.SINGLE["Long Barrel Pistol"], "Single shot (the Long Barrel Pistol table)"),
             ("DV Shotgun (Slug)", bands, RT.SINGLE["Shotgun"], "Single shot (the Shotgun table)"),
             ("DV Thrown Weapon", bands, [16, 15, 15, None, None, None, None, None], "Thrown (Core Rules, Chapter 07: DV16 to 6m, DV15 to 25m)"),
             ("DV Generic", bands, [""] * len(bands), "Blank: set the DVs at the table")]
    # Cyberpunk RED's own Autofire looks for "<table> (Autofire)", so every table an autofire gun sits on gets one. A
    # gun's card names its Autofire table (Neon Combat Manager reads that); these copy the one its family fires, the
    # family it takes Range Table Modifications for: pistols and shotguns Machine Pistol, SMGs SMG, rifles Assault
    # Rifle, so a Carbine Barrel keeps an assault rifle on the Assault Rifle table.
    for base, auto in (("Snubnose Pistol", "Machine Pistol"), ("Pistol", "Machine Pistol"), ("Long Barrel Pistol", "Machine Pistol"),
                       ("Subcompact SMG", "SMGs"), ("Short Barrel Shotgun", "Machine Pistol"), ("Shotgun", "Machine Pistol"),
                       ("Long Barrel Shotgun", "Machine Pistol"), ("Carbine", "Assault Rifle"), ("Battle Rifle", "Assault Rifle"),
                       ("Marksman Rifle", "Assault Rifle")):
        defs.append((f"DV {base} (Autofire)", abands, RT.AUTOFIRE[auto], f"Autofire for weapons on the {base} table, the same as {auto_names[auto]}",
                     "<p>Not a table to give a weapon: Cyberpunk RED's Autofire switch looks for this name. A gun whose card names another "
                     "Autofire table fires on that one in Neon Combat Manager.</p>"))
    for name, bs, dvs, kind, *note in defs:
        tid = rid("table", name)
        results = []
        for (lo, hi), dv in zip(bs, dvs):
            if dv is None:
                continue
            res_id = rid("result", name, lo)
            results.append({"_id": res_id, "_key": f"!tables.results!{tid}.{res_id}", "type": "text", "description": str(dv), "range": [lo, hi],
                            "weight": 1, "drawn": False, "img": "icons/svg/d20-black.svg", "flags": {}})
        TABLES.append({"_id": tid, "_key": f"!tables!{tid}", "name": name, "img": f"{SYS}/default/Default_DV_Table.svg" if SYSDIR and os.path.exists(os.path.join(SYSDIR, "icons/compendium/default/Default_DV_Table.svg")) else "icons/svg/d20-grey.svg",
                       "description": f"<p>{kind}, by distance in m/yds. The 2070 Standard range tables (Core Rules (2070), Chapter 07).</p>" + "".join(note),
                       "formula": "", "replacement": True, "displayRoll": False, "results": results, "folder": None, "sort": len(TABLES) * 100,
                       "ownership": {"default": 0}, "flags": {}})


# ------------------------------------------------------------------ routing
SKIP_SECTIONS = {"Fashion", "Full Body Conversions", "Services", "Vehicle Classes", "Building an Architecture", "Paydata"}
SKIP_HEADERS = {"Category", "Band", "Autofire", "Type", "d100", "Weapon type", "Style", "Tuning", "Below STAB", "Heat", "Class", "Floors",
                "Password / File / Node", "Demon", "1d6"}
CH = {"Weapons": "Weapons", "Ammo, Attachments, Mods & Explosives": None, "Armor & Fashion": "Armor & Shields", "Power Armor": "Power Armor",
      "Cyberware": "Cyberware", "Netrunning Gear": "Netrunning", "Gear & Goods": "Gear & Goods", "Vehicles": "Vehicles & Upgrades",
      "Invented Tech Upgrades": "Invented Tech", "Iconics": "Iconics"}


def add_vehicle_class(row, header, tag):
    """A class's base model, with no upgrades, as a vehicle item for a character sheet (it has no named model, so no ride of its own)."""
    d = rowdict(header, row)
    full = plain(d["Class"])
    name = re.sub(r"\s*\(.*\)$", "", full)
    kind = vehicle_kind(None, full)
    key, rel = ICONS.vehicle_icon(name, full, kind)
    seats = strip(d.get("Seats"))
    desc = para(inline(f"The base {full}: the class as it leaves the lot, with no upgrades. Named 2070 models start from these numbers."),
                fields_html({"Cost": d.get("Cost"), "Moto": d.get("Moto"), "SDP": d.get("SDP"), "Seats": seats, "MOVE": d.get("MOVE"), "Speed": d.get("Speed")}))
    item("vehicle", name, {"sdp": num(d.get("SDP")), "seats": max(1, num(seats, 1)), "speedCombat": num(d.get("MOVE")),
                           "speedNarrative": strip(d.get("Speed")), "price": {"market": price(d.get("Cost"))}, "brand": "",
                           "concealable": {"concealable": False, "isConcealed": False},
                           "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade"], "list": [], "slots": 3, "usedSlots": 0}},
         desc, ("Vehicles & Upgrades", "Vehicles (for character sheets)", "Base Classes"), tag=tag,
         img=(rel if rel.startswith("modules/") else f"{SYS}/{rel}") if rel else f"{ASSETS}/vehicles/{key}.svg")


def route(ev):
    chapter, h1 = ev["chapter"], ev["h1"]
    if h1 == "Vehicle Classes" and ev["kind"] == "table" and ev["header"][0] == "Class":
        for r in ev["rows"]:
            add_vehicle_class(r, ev["header"], ev["tag"])
        return
    if chapter.startswith("Living") or chapter.startswith("Using") or h1 in SKIP_SECTIONS:
        return
    tag = ev["tag"]
    if ev["kind"] == "card":
        if chapter == "Cyberware":
            w = ev["card"]
            cls = strip(w.get("class", "")).split("//")[0].strip()
            wtype, q, ws = weapon_system(w, cls, w.get("cost"))
            ws.pop("equipped", None)
            ws.pop("usage", None)
            ws.pop("installedItems", None)
            # A cyberarm that is a gun: a Cyberarm's HL and 4 option slots, unless its card says otherwise ("HL 14", "0 option slots").
            special = strip(w.get("special"))
            own_hl = re.search(r"\bHL (\d+)\b", special)
            own_slots = re.search(r"\b(\d+) option slots?\b", special)
            hlv = {"static": int(own_hl.group(1)), "roll": f"{int(own_hl.group(1)) * 2 // 7}d6"} if own_hl else {"static": 7, "roll": "2d6"}
            cyber(w["name"], "cyberArm", "hospital", w.get("cost"), hlv, f"0, gives {own_slots.group(1) if own_slots else 4}",
                  f"Foundation. {special}", ("Cyberware", h1), tag=tag, extra={**ws, "isWeapon": True})
            return
        top = "Iconics" if chapter == "Iconics" else "Vehicles & Upgrades" if chapter == "Vehicles" else "Gear & Goods" if chapter == "Gear & Goods" else "Weapons"
        add_card(ev, (top, h1 or "Other"))
        return
    header, rows = ev["header"], ev["rows"]
    h0 = header[0]
    if h0 in SKIP_HEADERS or (h0 == "Item" and header[1:3] == ["Cost", "Details"]):
        return
    if h0 == "Rebuild" and "Fits" in header:
        for r in rows:
            d = rowdict(header, r)
            upgrade(d["Rebuild"], "weapon", d["Cost"], 0, para(inline(d["Effect"]), fields_html(d, ("Rebuild", "Effect"))), ("Attachments & Mods", "Melee Rebuilds"), tag=tag)
        return
    if h0 == "Weapon" and "Skill" in header or h0 == "Weapon" and "Examples" in header:
        add_generic(ev, ("Weapons", "Generic Weapons"))
        return
    if h0 == "Variant":
        top = "Iconics" if chapter == "Iconics" else "Weapons"
        for r in rows:
            add_variant(r, header, (top, ev["h3"] or h1, ) if chapter != "Iconics" else (top, h1), tag)
        return
    if h0 == "Ammo":
        for r in rows:
            add_ammo(r, ("Ammo & Explosives", "Ammunition"), tag)
        return
    if h0 in ("Attachment", "Attachment Mod", "Weapon Mod", "Upgrade") and chapter.startswith("Ammo"):
        sub = "Weapon Mods" if h1 == "Weapon Mods" else "Attachments"
        for r in rows:
            d = rowdict(header, r)
            cost = d.get("Cost") or d.get("Materials", "")
            upgrade(d[h0], "weapon", cost, d.get("Slots", 0), para(inline(d.get("Effect")), fields_html(d, (h0, "Effect", "Slots", "Source"))),
                    ("Attachments & Mods", sub), d.get("Source", ""), tag)
        return
    if h0 == "Item" and h1 == "Explosives & Special Grenades":
        for r in rows:
            d = rowdict(header, r)
            if "grenade" in d["Item"].lower():
                p = price(d["Cost"])
                item("ammo", d["Item"], {"variety": "grenade", "type": next((v for k, v in ATYPE if k in d["Item"].lower()), "basic"), "amount": 1,
                                         "price": {"market": p}, "ablationValue": 1, "concealable": {"concealable": True, "isConcealed": False}},
                     para(inline(d["Effect"])), ("Ammo & Explosives", "Grenades"), d.get("Source", ""), tag)
            else:
                item("gear", d["Item"], gear_sys(d["Cost"]), para(inline(d["Effect"])), ("Ammo & Explosives", "Explosives"), d.get("Source", ""), tag)
        return
    if h0 == "Armor":
        for r in rows:
            add_armor(r, header, ("Iconics", "Iconic Armor") if chapter == "Iconics" else ("Armor & Shields", "Body & Head Armor"), tag)
        return
    if h0 == "Upgrade" and "Where" in header:
        for r in rows:
            d = rowdict(header, r)
            upgrade(d["Upgrade"], "armor", d["Cost"], d.get("Slots", 1), para(inline(d["Effect"]), fields_html(d, ("Upgrade", "Effect", "Cost"))), ("Armor & Shields", "Armor Enhancements"), tag=tag,
                    flags=armor_fit(d.get("Where", ""), fits=d.get("Fits", "")))
        return
    if h0 in ("Enhancement", "Shield Attachment") and "Slots" in header:
        for r in rows:
            d = rowdict(header, r)
            upgrade(d[h0], "armor", d["Cost"], d["Slots"], para(inline(d["Effect"])), ("Armor & Shields", "Armor Enhancements" if h0 == "Enhancement" else "Shields"), tag=tag,
                    flags=armor_fit("shield" if h0 == "Shield Attachment" else "armor", d["Effect"]))
        return
    if h0 == "Gun Shield":
        for r in rows:
            add_shield(r, header, ("Armor & Shields", "Shields"), tag)
        return
    if h0 in ("Frame", "Shell") and chapter == "Power Armor":
        for r in rows:
            d = rowdict(header, r)
            item("gear", f"ACPA {h0}: {plain(d[h0])}", gear_sys(d["Cost"]), para(fields_html(d, (h0,)), "A part for building an ACPA (Item Compendium, Power Armor)."),
                 ("Power Armor", "Frames & Shells"), tag=tag)
        return
    if h0 == "Cyberware":
        ctype = CYBER_TYPE.get(h1)
        for r in rows:
            d = rowdict(header, r)
            name = d["Cyberware"]
            effect = d.get("Effect", "")
            if chapter == "Iconics" and re.search(r"\bOS\b", plain(name)) and "Operating System rules" in effect:
                # An Iconic Operating System (the Militech 'Apogee' OS) is an upgrade for chrome like any other OS, so it
                # installs into the implant it runs instead of taking a slot of its own.
                upgrade(name, "cyberware", d.get("Category • Fabrication", ""), "0",
                        para(inline(f"{effect} **Category • Fabrication:** {d.get('Category • Fabrication', '')}")), ("Iconics", "Iconic Cyberware"), tag=tag)
            elif chapter == "Iconics":
                hlcol = d.get("HL", "")
                hlv = hl(hlcol.split("•")[0])
                inst = install_of(hlcol)
                cyber(name, guess_cyber_type(name, effect, "cyberwareInternal"), inst, d.get("Category • Fabrication", ""), hlv, "1",
                      f"{effect} **Category • Fabrication:** {d.get('Category • Fabrication', '')}", ("Iconics", "Iconic Cyberware"), tag=tag)
            else:
                doc = cyber(name, guess_cyber_type(name, effect, ctype), install_of(d.get("Install")), d.get("Cost"), hl(d.get("HL")), d.get("Slots", "1"),
                            effect, ("Cyberware", h1), d.get("Source", ""), tag)
                if doc and d.get("Based on"):
                    CORPO_BASE[doc["name"]] = plain(d["Based on"])  # built as its base piece once that's done (corpochrome())
        return
    if h0 in ("Enhancement", "Operating System") and chapter == "Cyberware":
        for r in rows:
            d = rowdict(header, r)
            upgrade(d[h0], "cyberware", d["Cost"], 0, para(inline(d["Effect"]), fields_html(d, (h0, "Effect", "Cost"))),
                    ("Cyberware", "Enhancements" if h0 == "Enhancement" else "Operating Systems"), tag=tag)
        return
    if h0 == "Frame" and "Maker" in header:
        for r in rows:
            d = rowdict(header, r)
            cyber(d["Frame"], "borgware", "hospital", "", {"static": 14, "roll": "4d6"}, "0", f"{d['Effect']} **Maker:** {d['Maker']}. **Type:** {d['Type']}. Price on request.",
                  ("Cyberware", "Linear Frames"), tag=tag)
        return
    if h0 == "Frame" and chapter == "Gear & Goods":
        for r in rows:
            d = rowdict(header, r)
            item("gear", d["Frame"], gear_sys(d["Cost"]), para(inline(d["Effect"]), f"<strong>Cost:</strong> {inline(d['Cost'])}"), ("Gear & Goods", h1), tag=tag)
        return
    if h0 == "Rig":
        for r in rows:
            d = rowdict(header, r)
            special = d.get("Special") or d.get("Notes", "")
            rig = DIVE_RIG_FLAGS.get(plain(d["Rig"]).lower())
            if not rig:
                NOTES.append(f"dive rig with no id (add it to DIVE_RIG_IDS): {plain(d['Rig'])}")
            item("gear", d["Rig"], gear_sys(d["Cost"], isElectronic=True), para(inline(special), fields_html(d, ("Rig", "Special", "Notes"))), ("Netrunning", h1), tag=tag,
                 flags={"diveRig": rig} if rig else None)
        return
    if h0 == "Deck":
        for r in rows:
            d = rowdict(header, r)
            rules = REWORDED.get(plain(d["Deck"]), d.get("Rules") or d.get("Effect", ""))
            cost = d.get("Cost") or d.get("Category • Fabrication", "")
            slots = d.get("Slots", "")
            for name, q, s, c in split_versions(d["Deck"], slots, cost):
                n_slots = num(s) or num(re.search(r"(\d+) slots", rules).group(1)) if (num(s) or re.search(r"(\d+) slots", rules)) else 7
                deck(name, n_slots, c, para(inline(rules), fields_html({"Slots": s, "Cost": c})), ("Iconics", "Iconic Cyberdecks") if chapter == "Iconics" else ("Netrunning", h1), tag,
                     q if q in ("poor", "standard", "excellent") else "standard")
        return
    if h0 == "Cybersuite":
        for r in rows:
            d = rowdict(header, r)
            CYBERSUITES.add(plain(d["Cybersuite"]))
            cyber(d["Cybersuite"], "neuralWare", "hospital", d["Cost"], {"static": 7, "roll": "2d6"}, "1",
                  f"{d['Perk']} **Built-in quickhacks:** {d['Built-in quickhacks']}. Takes 1 Neural Link slot; needs a Neuroport.", ("Netrunning", "Cybersuites"), tag=tag)
        return
    if h0 == "Hardware":
        for r in rows:
            d = rowdict(header, r)
            upgrade(d["Hardware"], "cyberdeck", d["Cost"], d["Slots"] if re.search(r"\d", d["Slots"]) else 1, para(inline(d["Effect"])), ("Netrunning", "Hardware"), tag=tag)
        return
    if h0 == "Quickhack":
        vehicle = "Type" not in header
        for r in rows:
            d = rowdict(header, r)
            quiet = "◆" in d["Quickhack"]
            name = plain(d["Quickhack"]) + (" (Vehicle Quickhack)" if vehicle and ("program", plain(d["Quickhack"]).lower()) in ITEMS else "")
            effect = QH_TEXT.get(plain(d["Quickhack"]).lower(), "")
            program(name, "booster", d["Cost"], para(inline(effect), fields_html({k: v for k, v in d.items() if k not in ("Quickhack", "Cost")}),
                                                     "<strong>Quiet</strong> (◆): keeps a Ghost run hidden." if quiet else ""),
                    ("Netrunning", "Vehicle Quickhacks" if vehicle else "Quickhacks"), tag, size=max(1, num(d.get("Slots"), 1)),
                    # The system has no quickhack class, so they ride as boosters; this says what they are
                    # (a Memory Boost's slot takes a Booster Program, and a quickhack counts as an Attacker).
                    flags={"quickhack": True})
        return
    if h0 == "Program":
        for r in rows:
            d = rowdict(header, r)
            cls = d["Class"].lower()
            pclass = "booster" if "booster" in cls else "defender" if "defender" in cls else "antipersonnelattacker" if "personnel" in cls else "antiprogramattacker"
            program(d["Program"], pclass, d["Cost"], para(inline(d["Effect"]), fields_html({"Class": d["Class"]})), ("Netrunning", "Programs"), tag,
                    stats={"atk": num(d["ATK"]), "def": num(d["DEF"]), "rez": num(d["REZ"])})
        return
    if h0 == "ICE":
        for r in rows:
            d = rowdict(header, r)
            ice = "antipersonnel" if "personnel" in d["Class"].lower() else "antiprogram" if "program" in d["Class"].lower() else "other"
            program(d["ICE"], "blackice", d["Cost"], para(inline(d["Effect"]), fields_html({"Class": d["Class"]})), ("Netrunning", "Black ICE"), tag, size=2,
                    stats={k.lower(): num(d[k]) for k in ("PER", "SPD", "ATK", "DEF", "REZ")}, ice=ice)
        return
    if h0 == "App":
        for r in rows:
            d = rowdict(header, r)
            item("gear", d["App"], gear_sys(d["Cost"], isElectronic=True), para(inline(d["Effect"]), fields_html({"Publisher": d["Publisher"], "Cost": d["Cost"]})),
                 ("Gear & Goods", "Holophone Apps"), tag=tag)
        return
    if h0 == "Drone":
        for r in rows:
            d = rowdict(header, r)
            item("gear", d["Drone"], gear_sys(d["Cost"], isElectronic=True), para(inline(d.get("Profile") or d.get("Type & loadout", "")), fields_html(d, ("Drone", "Profile", "Type & loadout"))),
                 ("Gear & Goods", "Drones"), tag=tag)
        return
    if h0 == "Drug":
        for r in rows:
            d = rowdict(header, r)
            cost = d.get("Cost") or d.get("Category • Fabrication", "")
            system = {"price": {"market": price(cost)}, "amount": 1, "equipped": "owned", "usage": "toggled", "consumed": "None", "brand": "",
                      "concealable": {"concealable": True, "isConcealed": False}}
            item("drug", d["Drug"], system, para(inline(d["Effect"]), f"<strong>Cost:</strong> {inline(cost)}"),
                 ("Iconics", "Iconic Drugs") if chapter == "Iconics" else ("Drugs", "Drugs"), d.get("Source", ""), tag)
        return
    if h0 == "System":
        for r in rows:
            d = rowdict(header, r)
            item("gear", d["System"], gear_sys("", isElectronic=True), para(inline(d["Description"]), fields_html(d, ("System", "Description"))), ("Gear & Goods", "Security Systems"), tag=tag)
        return
    if h0 == "Vehicle":
        group = None
        for r in rows:
            if r[0].startswith("**") and all(not strip(x) for x in r[1:]):
                group = plain(r[0])
                continue
            path = ("Iconic Vehicles",) if chapter == "Iconics" else ((group or "Vehicles"),)
            add_vehicle(r, header, group, path, tag)
        return
    if h0 == "Bicycle":
        for r in rows:
            add_vehicle(r, header, "Land Vehicles", ("Bicycles",), tag)
        return
    if h0 in ("Upgrade", "Vehicle ICE", "Bicycle Upgrade") and chapter == "Vehicles":
        for r in rows:
            d = rowdict(header, r)
            cost = d.get("Cost / Moto") or d.get("Cost", "")
            # A bicycle or trike upgrade that shares its name with one of the Core Rules' own (Bulletproof Glass) keeps
            # that name for the general one: this is the bike's.
            uname = f"{plain(d[h0])} (Bicycle)" if h0 == "Bicycle Upgrade" and plain(d[h0]).lower() in CORE_UPGRADE_NAMES else d[h0]
            upgrade(uname, "vehicle", cost, 0, para(inline(d["Effect"]), fields_html(d, (h0, "Effect"))),
                    ("Vehicles & Upgrades", {"Upgrade": "Vehicle Upgrades", "Vehicle ICE": "Vehicle ICE", "Bicycle Upgrade": "Bicycle Upgrades"}[h0]), tag=tag)
        return
    if h0 == "Skates & Boards":
        for r in rows:
            d = rowdict(header, r)
            item("gear", d[h0], gear_sys(d["Cost"]), para(inline(d["Effect"])), ("Vehicles & Upgrades", "Skates & Boards"), tag=tag)
        return
    if h0 == "Upgrade" and "Cost #2" in header:
        for r in rows:
            d = rowdict(header, r)
            item("gear", d["Upgrade"], gear_sys(d["Cost #2"]), para(inline(d["Effect"]), fields_html(d, ("Upgrade", "Effect")),
                                                                    f"An invented Tech Upgrade by {html.escape(ev['h2'] or ev['h3'] or 'a Night City Tech')}."),
                 ("Invented Tech", "Night City Techs"), tag=tag)
        return
    if h0 == "Heat" and "Upgrade" in header:
        heat_cost = {"mild": 100, "medium": 500, "hot": 1000, "extra hot": 5000, "diablo": 10000}
        for r in rows:
            d = rowdict(header, r)
            item("gear", d["Upgrade"], gear_sys(f"{heat_cost.get(plain(d['Heat']).lower(), 0)}eb"), para(inline(d["Effect"]), fields_html(d, ("Upgrade", "Effect"))),
                 ("Invented Tech", "Street Stock"), tag=tag)
        return
    if h0 == "Mod" and chapter == "Iconics":
        for r in rows:
            d = rowdict(header, r)
            upgrade(d["Mod"], "weapon", d["Category"], 0, para(inline(d["Effect"]), fields_html(d, ("Mod", "Effect"))), ("Iconics", "Iconic Weapon Mods"), tag=tag)
        return
    if h0 in ("Item", "Frame") or "Cost" in header:
        top = CH.get(chapter) or "Gear & Goods"
        sub = h1 if chapter != "Iconics" else h1
        effect_col = next((h for h in ("Effect", "Notes", "Profile") if h in header), header[-1])
        for r in rows:
            d = rowdict(header, r)
            name = d[h0]
            if plain(name).lower() in DIVE_TYPED:
                continue  # listed again in a summary table: it's deck Hardware or a Program, made from its own table
            worn = re.match(r"Body armor: SP\s?(\d+)", plain(d.get(effect_col, "")))
            if worn and top == "Armor & Shields":
                # carry gear worn as body armor (the Armored Trench Coat): armor on the body only, under its own name
                sp = int(worn.group(1))
                item("armor", name, {"price": {"market": price(d.get("Cost", ""))}, "penalty": 0, "equipped": "owned", "usage": "equipped", "brand": "",
                                     "isShield": False, "shieldHitPoints": {"value": 0, "max": 0}, "concealable": {"concealable": False, "isConcealed": False},
                                     "isElectronic": False, "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade"], "list": [], "slots": 3, "usedSlots": 0},
                                     "isBodyLocation": True, "isHeadLocation": False, "bodyLocation": {"sp": sp, "ablation": 0}, "headLocation": {"sp": 0, "ablation": 0}},
                     para(inline(d.get(effect_col, "")), f"<strong>Cost:</strong> {inline(d.get('Cost', ''))}"), (top, sub), d.get("Source", ""), tag)
                continue
            item("gear", name, gear_sys(d.get("Cost", "")), para(inline(d.get(effect_col, "")), f"<strong>Cost:</strong> {inline(d.get('Cost', ''))}" if d.get("Cost") else ""),
                 (top, sub), d.get("Source", ""), tag)
        return
    NOTES.append(f"unrouted table: {chapter} / {h1} / {header}")


QH_TEXT = {}

# Deep Dive rigs (Core Rules ch.10, Part 2), from the book data's DIVE_RIGS. Each rig's item carries
# flags["cpr-neon-hub"].diveRig = { range, safeMinutes, slots, decks, special }: the range band it dives cleanly,
# its safe time in minutes (None: indefinite), extra Hardware slots, decks run at once, and an id for its special
# rule, which Neon At Home's dive reads.
DIVE_RIG_IDS = {"ice bath": "iceBath", "ntech basic netrunner chair": "ntechBasic", "chrome surfer one seater": "chromeSurfer",
                "turbo magnum mobility chair": "turboMagnum", "bounty hunter lounger": "bountyHunter", "safety seat red": "safetySeat",
                "system admin's secret": "sysAdmin", "digital ghost": "digitalGhost", "soul eater seat": "soulEater",
                "paladin defensive model": "paladin", "wayfinder familiar": "wayfinder", "musashi ronin": "musashi",
                "world strider premium": "worldStrider", "messiah black": "messiahBlack", "immersion cradle": "cradle"}
DIVE_RIG_FLAGS = {}
DIVE_TYPED = set()  # Deep Dive Hardware and Programs the book also lists in a plain "Item" table


def safe_minutes(text):
    """'3 hours' -> 180, '90 minutes' -> 90, 'Indefinite' -> None."""
    m = re.search(r"([\d.]+)\s*(hour|minute)", str(text).lower())
    if not m:
        return None
    return round(float(m.group(1)) * (60 if m.group(2) == "hour" else 1))


def read_dive(QH):
    for name, _cost, rng, safe, slots, decks, _special in getattr(QH, "DIVE_RIGS", []):
        rid_ = DIVE_RIG_IDS.get(name.lower())
        if rid_:
            DIVE_RIG_FLAGS[name.lower()] = {"range": num(rng), "safeMinutes": safe_minutes(safe), "slots": num(slots), "decks": num(decks, 1), "special": rid_}
    for hw in getattr(QH, "DIVE_HW", []):
        DIVE_TYPED.add(hw[0].lower())
    if getattr(QH, "DIVE_PROGRAM", None):
        DIVE_TYPED.add(QH.DIVE_PROGRAM[0].lower())

# Entries the book still prints in Corgo's own words: Neon Hub's rewording (stats and mechanics unchanged).
REWORDED = {
    "Militech Canto Mk.6": (
        "An Iconic Cyberdeck: 8 Program slots and 2 Hardware slots, and it only works installed in a Cybersuite. Once in, it stays in for a "
        "month, unless you pay 5,000eb and spend a week in a Hospital having it taken out. While you run it you get +1 NET Action every Turn, "
        "and you can take more than your limit: each NET Action past it costs 2 Humanity. It gives you the Blackwall Gateway quickhack. Now and "
        "then, while you use it, you hear voices from the far side of the Blackwall. Play that. "
        "**Blackwall Gateway** (DV 10, +2 per extra target, max 14): choose up to 2 more targets within 20 m/yds of the first. One roll covers all "
        "three; the second is hit the Round after the first, the third the Round after that. It works however many Passwalls you've Breached. "
        "**Every attempt, hit or miss, costs you 1d6 Humanity and 1d6 HP.** A target it hits takes 6d6 straight to HP (no ablation) and 1d6 "
        "Humanity Loss, loses 1d6 MOVE for 3 Rounds, and suffers Short Circuit; a double 6 also gives them Brain Injury (no Bonus Damage). "
        "Seriously Wounded: 8d6, −2d6 MOVE and Prone. Mortally Wounded: also an immediate Death Save at +10 Death Save Penalty."),
    "NetWatch Netdriver Mk.1": (
        "An Iconic Cyberdeck: 14 slots for Programs or Hardware, and it only works installed in a Cybersuite. When you Jack In, you can activate "
        "one non-Black ICE Program or use one Interface Ability without spending a NET Action. While you run it you get +1 NET Action every Turn. "
        "Quickhacks and Programs that deal damage roll 1d6 extra and drop the lowest die, and their durations, if any, are doubled."),
}


def capacity_attachments():
    raw = open(os.path.join(BOOK, "out", "compendium_markup.txt"), encoding="utf-8").read()
    chart = re.search(r"title=Capacity Chart[^\n]*\n((?:\|[^\n]*\n)+)", raw)
    prices = re.search(r"^Capacity attachments: (.+)$", raw, re.M)
    if not (chart and prices):
        NOTES.append("Capacity attachments: chart or prices not found")
        return
    rows = [[c.strip() for c in l.strip().strip("|").split("|")] for l in chart.group(1).strip().split("\n")]
    header, rows = rows[0], rows[1:]
    for m in re.finditer(r"\*\*(.+?)\*\* ([\d,]+eb(?: \([^)]*\))?), (\d+) slots?", prices.group(1)):
        name, cost, slots = m.group(1), m.group(2), m.group(3)
        col = next(i for i, h in enumerate(header) if h.split()[0].lower() in name.lower())
        adds = ", ".join(f"{r[0]} {r[col]}" for r in rows)
        upgrade(name, "weapon", cost, slots,
                para(f"A capacity attachment: it adds rounds to the weapon's base capacity, by weapon type: {adds}.",
                     "One capacity attachment per weapon. Crossbows can take one too; a loaded crossbow magazine holds one arrow type "
                     "(you can still hand-load another with a free hand)."), ("Attachments & Mods", "Attachments"))


def main():
    global SYSDIR
    import src_quickhacks as QH
    for q in QH.QUICKHACKS:
        QH_TEXT[q[0].lower()] = q[-1]
    for q in QH.VEHICLE_HACKS:
        QH_TEXT.setdefault(q[0].lower(), q[-1])
    read_dive(QH)
    CORE_UPGRADE_NAMES.update(core_upgrade_names())
    fixup_defaults() if SYSDIR else None
    load_elsewhere()
    events = read_markup()
    for ev in events:
        if ev["kind"] == "table" and ev["header"][:3] == ["Type", "Fits", "What it does"]:
            for r in ev["rows"]:
                TYPE_RULES[plain(r[0]).lower()] = inline(r[2])
    # Cards first, so variants and ACPAs can find their base weapons.
    for ev in events:
        if ev["kind"] == "card":
            route(ev)
    for ev in events:
        if ev["kind"] == "table":
            route(ev)
    for pkg in EXO.EXOTIC_PACKAGES:
        name, cost, hlv, size, includes, flavor = pkg[:6]
        item("gear", name, gear_sys(cost), para(f"<em>{inline(flavor)}</em>", fields_html({"Package": size, "Humanity Loss": hlv, "Includes": includes}),
                                               "Install the pieces it includes as cyberware; the package price covers them all."),
             ("Cyberware", "Exotic Packages"), tag="DLC: Exotics of 2045 • HOUSE RULE (2070 editions)")
    capacity_attachments()
    range_mods()
    burst_governor()
    autofire_mods()
    flavor = dict(HOUSE.ACPA_FLAVOR)
    for m in sorted(HOUSE.CORGO_ACPAS, key=lambda m: m[0].lower()):
        add_acpa(m, flavor.get(m[0], ""), ("ACPAs",))
    for p in PETS.PETS:
        add_pet(p, ("Cyberpets",))
    dv_tables()
    for make in LATER:
        make()
    add_martial_arts()
    grenades()
    arrows()
    special_ammo()
    range_mods_done()
    core_vehicle_upgrades()  # last, so the items before them keep their place in the pack
    fit_vehicles()
    rebuild_items()
    modular_weapons()
    holder_attachments()
    upgrade_numbers()
    install_plans()
    corpochrome()  # after the install plans, so each model carries its base piece's
    net_slug()  # after everything, so the items before it keep their place in the pack
    cyberchairs()  # and after that, for the same reason
    AW.items(ITEMS)  # each card's own numbers, the Battery Pack, suits that are one piece
    if SYSDIR:
        DERIVED.update(AW.drawn(ITEMS.values(), SYSDIR, DERIVED.__contains__))
    AW.actors(ACTORS.values(), {(d["type"], d["name"].lower()): d for d in ITEMS.values()})


# ------------------------------------------------------------------ grenades
# Cyberpunk RED throws a grenade the way a gun fires a round: grenade ammo loaded into an equipped Thrown
# Weapon (Athletics with DEX, the DV Thrown Weapon table, one at a time), and the throw uses it up. So the
# grenades take the system's names ("Grenade (Flashbang)") and its damage overrides, and the Thrown Weapon
# sits in their folder.
GRENADE_NAME = [(r"^(.+) Ammunition \(Grenade\)$", r"\1"), (r"^(.+) Ammunition$", r"\1"), (r"^(.+) Grenade$", r"\1")]
GRENADE_THROWN = {"Armor-Piercing", "Incendiary", "Improved Smart", "Shuriken Tornado", "Wall-Piercing"}  # the Thrown Weapon's 6d6
GRENADE_DAMAGE = {"Poison": "2d6", "Biotoxin": "3d6", "KTech Security": "5d6"}
GRENADE_NONE = {"EMP", "Flashbang", "Sleep", "Smoke", "Teargas", "Airburst", "Arachnid", "CO2", "Hello Cutie Chromatic Rave", "Laser", "Recon", "Sonic"}
GRENADE_PATH = ("Ammo & Explosives", "Grenades")


def grenades():
    where = folder("items-2070", GRENADE_PATH, COLORS.get(GRENADE_PATH[0]))
    for key, doc in [(k, d) for k, d in ITEMS.items() if d["type"] == "ammo" and d["system"]["variety"] == "grenade"]:
        kind = next((re.sub(p, r, doc["name"]) for p, r in GRENADE_NAME if re.match(p, doc["name"])), doc["name"])
        if kind not in GRENADE_THROWN | set(GRENADE_DAMAGE) | GRENADE_NONE:
            raise SystemExit(f"grenade {doc['name']!r}: say how much damage it does (GRENADE_THROWN, GRENADE_DAMAGE or GRENADE_NONE)")
        doc["name"] = f"Grenade ({kind})"  # the id stays the book name's, so worlds that took it keep their links
        ITEMS[("ammo", doc["name"].lower())] = ITEMS.pop(key)
        doc["img"] = f"{ASSETS}/grenades/{ICONS.grenade_slug(kind)}.svg"
        doc["folder"] = where
        damage = {"minimum": "1d6", "mode": "none", "value": "6d6"} if kind in GRENADE_THROWN else \
            {"minimum": "1d6", "mode": "set", "value": GRENADE_DAMAGE.get(kind, "0")}
        doc["system"]["overrides"] = {"autofire": {"minimum": 3, "mode": "none", "value": -1}, "damage": damage}
    system = {"weaponSkill": "Athletics", "weaponType": "thrownWeapon", "isRanged": True, "quality": "standard", "attackmod": 0,
              "damage": "6d6", "rof": 1, "handsReq": 1, "magazine": {"value": 0, "max": 1}, "ammoVariety": ["grenade"],
              "usesType": "magazine", "fireModes": {"autoFire": 0, "suppressiveFire": False}, "canIgnoreArmor": False, "ignoreArmorPercent": 0,
              "ignoreBelowSP": 0, "concealable": {"concealable": True, "isConcealed": False}, "dvTable": "DV Thrown Weapon",
              "critFailEffect": "jammed", "equipped": "owned", "usage": "equipped", "price": {"market": 0}, "brand": "",
              "installedItems": {"allowed": True, "allowedTypes": ["itemUpgrade", "ammo"], "list": [], "slots": 3, "usedSlots": 0},
              "unarmedAutomaticCalculation": True}
    item("weapon", "Thrown Weapon", system,
         para("Throwing a grenade, or anything else you can lob. A Ranged Attack with Athletics (DEX) at up to 25m/yds on the DV Thrown "
              "Weapon table; anyone who can Dodge bullets can Dodge it.",
              "<strong>Grenades:</strong> equip it and load a grenade, the way you load a gun; the throw uses the grenade up. "
              "The grenade decides the damage: 6d6 unless it says otherwise."),
         GRENADE_PATH, img=f"{SYS}/weapons/thrown_weapon.svg", effects=[{"_none": True}])


# ------------------------------------------------------------------ arrows
# Cyberpunk RED's bows hold one arrow, nocked as part of the Attack action (no Reload Action): the arrows are a
# stack of 10 (priced per 10, like bullets) loaded into the bow one at a time. So the arrows take the system's
# names ("Arrow (Poison)"), its damage overrides and ablation, and its own icons for the kinds it has.
ARROW_NAME = [(r"^(.+) Ammunition \(Arrow\)$", r"\1"), (r"^Arrowhypo Ammunition$", "Hypo"), (r"^(.+) \(Arrow\)$", r"\1"),
              (r"^(.+) Arrows?$", r"\1")]
ARROW_DAMAGE = {"Poison": "2d6", "Biotoxin": "3d6", "Sleep": "0", "Hypo": "0"}  # set, as the system's; the rest use the bow's
ARROW_NO_ABLATION = {"Biotoxin", "Poison", "Rubber", "Hypo"}
SYSTEM_ARROWS = {"Basic": "bow_basic", "Armor-Piercing": "bow_armorpiercing", "Biotoxin": "bow_biotoxin", "Expansive": "bow_expansive",
                 "Incendiary": "bow_incendiary", "Poison": "bow_poison", "Rubber": "bow_rubber", "Sleep": "bow_sleep", "Improved Smart": "bow_smart"}
ARROW_PATH = ("Ammo & Explosives", "Arrows")
BOW_NOTE = "<p><strong>Archery:</strong> one arrow at a time, nocked as part of the Attack action (no Reload Action). Load a stack of arrows and reload after each shot.</p>"


def arrows():
    where = folder("items-2070", ARROW_PATH, COLORS.get(ARROW_PATH[0]))
    for key, doc in [(k, d) for k, d in ITEMS.items() if d["type"] == "ammo" and d["system"]["variety"] == "arrow"]:
        kind = next((re.sub(p, r, doc["name"]) for p, r in ARROW_NAME if re.match(p, doc["name"])), doc["name"])
        if kind not in SYSTEM_ARROWS and kind not in ICONS.ARROW_GLYPHS:
            raise SystemExit(f"arrow {doc['name']!r}: give it an icon (SYSTEM_ARROWS or icons2070.ARROW_GLYPHS)")
        doc["name"] = f"Arrow ({kind})"  # the id stays the book name's
        ITEMS[("ammo", doc["name"].lower())] = ITEMS.pop(key)
        doc["img"] = f"{SYS}/ammo/{SYSTEM_ARROWS[kind]}.svg" if kind in SYSTEM_ARROWS else f"{ASSETS}/arrows/{ICONS.arrow_slug(kind)}.svg"
        doc["folder"] = where
        s = doc["system"]
        if s["amount"] == 1:  # priced as one; arrows come (and are priced) by the 10
            s["description"]["value"] = s["description"]["value"].replace("</p><p><small>", " (price per 10)</p><p><small>", 1) \
                if "(price per 10)" not in s["description"]["value"] else s["description"]["value"]
        s["amount"] = 10
        s["ablationValue"] = 0 if kind in ARROW_NO_ABLATION else 2 if kind == "Armor-Piercing" else 1
        damage = {"minimum": "1d6", "mode": "set", "value": ARROW_DAMAGE[kind]} if kind in ARROW_DAMAGE else \
            {"minimum": "1d6", "mode": "none", "value": "3d6"}
        s["overrides"] = {"autofire": {"minimum": 3, "mode": "none", "value": -1}, "damage": damage}
    for doc in ITEMS.values():
        s = doc["system"]
        if doc["type"] == "weapon" and s.get("weaponType") == "bow" and s["magazine"]["max"] == 1 and BOW_NOTE not in s["description"]["value"]:
            s["description"]["value"] = BOW_NOTE + s["description"]["value"]


def special_ammo():
    """Ammo of a kind Cyberpunk RED has no type for (Explosive, Burrowing, Laser...) is its "special", as the system's own
    odd ammo is; "basic" put a wrong (Basic) on it in the Load Ammo dialog, which shows the type the name doesn't."""
    for doc in ITEMS.values():
        if doc["type"] == "ammo" and doc["system"]["type"] == "basic" and not re.search(r"\bbasic\b", doc["name"], re.I):
            doc["system"]["type"] = "special"


def net_slug():
    """The Net Slug a NET Launcher Underbarrel and a Popup Net Launcher fire (their entries: 50eb each, no damage, no
    ablation, no crits, max 25m): a slug to load, so CPR's Load and Reload work on them."""
    item("ammo", "Net Slug",
         {"variety": "shotgunSlug", "type": "special", "amount": 1, "price": {"market": 50}, "ablationValue": 0,
          "concealable": {"concealable": True, "isConcealed": False},
          "overrides": {"autofire": {"minimum": 0, "mode": "none", "value": 0}, "damage": {"minimum": "", "mode": "set", "value": "0"}}},
         para("The net a NET Launcher Underbarrel or a Popup Net Launcher fires: no damage, no ablation, no Critical Injuries, 25m at most. "
              "A hit nets the target (one net per target): no Move Action, no two-handed weapons, −2 to physical Actions. The net has 15 HP, "
              "and shots from outside hit net and target alike. Escape: DV13 Contortionist from inside, or DV13 Brawling by anyone.",
              "<strong>Cost:</strong> 50eb each"),
         ("Ammo & Explosives", "Ammunition"))


# ------------------------------------------------------------------ cyberchairs
# The two Cyberchairs are in the book's data (src_house.py) and in the CPR system's own DLC pack: here as there, gear
# with a transferred effect that sets MOVE to 5 while the chair is equipped, on the system's cyberchair icon. A Deep Dive
# rig that is also a Mercurius gets the same. The Spider's 4 cyberlimb options stay in its text: CPR only installs chrome
# under foundational chrome in a body, never into gear (its own Spider says the same).
CHAIR_SRC = "DLC: Cyberchairs"
CHAIR_PATH = ("Gear & Goods", "Smart Gloves, Smart Optics & Cyberchairs")
CHAIR_ICON = f"{ASSETS}/gear/cyberchair.svg"
CHAIR_MOVE = 5
ALSO_CHAIRS = ["Turbo Magnum Mobility Chair"]


def chair_effect(doc):
    eid = rid("effect", doc["_id"], doc["name"])
    EFFECT_NOTES.append(f"{'gear':11} {doc['name']}: move ={CHAIR_MOVE}")
    return {"_id": eid, "_key": f"!items.effects!{doc['_id']}.{eid}", "name": doc["name"], "img": CHAIR_ICON, "type": "base", "system": {},
            "changes": [{"key": "system.stats.move.value", "mode": 5, "value": str(CHAIR_MOVE), "priority": None}], "disabled": False,
            "transfer": True, "origin": None, "duration": {}, "description": "", "statuses": [], "tint": "#ffffff", "sort": 0,
            "flags": {"cyberpunk-red-core": {"changes": {"cats": {"0": "stat"}, "situational": {"0": {"isSituational": False, "onByDefault": False}}}}}}


def cyberchairs():
    chairs = [i for i in HOUSE.ITEMS if i.get("src") == CHAIR_SRC]
    if len(chairs) != 2:
        NOTES.append(f"cyberchairs: {len(chairs)} in the book's data, 2 expected")
    docs = []
    for c in chairs:
        # the book's own table would have made it already, were it printed there
        doc = ITEMS.get(("gear", plain(c["name"]).lower())) or item("gear", c["name"], gear_sys(c["cost"]), para(inline(c["text"])), CHAIR_PATH,
                                                                   effects=[{"_none": True}])
        if doc:
            docs.append(doc)
    for name in ALSO_CHAIRS:
        doc = ITEMS.get(("gear", name.lower()))
        if not doc or not re.search(r"Mercurius Cyberchair", doc["system"]["description"]["value"]):
            NOTES.append(f"cyberchairs: {name} isn't in the catalog as a Mercurius Cyberchair; no MOVE effect given")
            continue
        docs.append(doc)
    for doc in docs:
        doc["img"] = CHAIR_ICON
        doc["system"]["usage"] = "equipped"
        doc["effects"] = [chair_effect(doc)]
        doc["flags"][MOD]["cyberchair"] = {"move": CHAIR_MOVE}


def write(pack, docs, folders):
    d = os.path.join(ROOT, "packs/_source", pack)
    if os.path.isdir(d):
        shutil.rmtree(d)
    os.makedirs(d)
    for f in folders:
        json.dump(f, open(os.path.join(d, f"folder_{re.sub(r'[^a-z0-9]+', '-', f['name'].lower()).strip('-')}_{f['_id']}.json"), "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    for doc in docs:
        slug = re.sub(r"[^a-z0-9]+", "-", doc["name"].lower()).strip("-")[:60]
        json.dump(doc, open(os.path.join(d, f"{doc.get('type', 'table')}_{slug}_{doc['_id']}.json"), "w", encoding="utf-8"), indent=2, ensure_ascii=False)


if __name__ == "__main__":
    SYSDIR = os.environ.get("CPR_SYSTEM", "")
    main()
    used = {d["folder"] for d in ITEMS.values()} | {d["folder"] for d in ACTORS.values()}
    # keep every ancestor of a used folder
    byid = {f["_id"]: f for f in FOLDERS.values()}
    keep = set()
    for fid in used:
        while fid:
            keep.add(fid)
            fid = byid[fid]["folder"]
    write("items-2070", list(ITEMS.values()), [f for k, f in FOLDERS.items() if k[0] == "items-2070" and f["_id"] in keep])
    write("rides-2070", list(ACTORS.values()), [f for k, f in FOLDERS.items() if k[0] == "rides-2070" and f["_id"] in keep])
    write("dv-tables-2070", TABLES, [])
    # Each ride's seats, guns and fittings for Neon Vehicles too, by that module's own conversion.
    subprocess.run(["node", os.path.join(ROOT, "tools/vehicle-flags.mjs")], check=True)
    ICONS.write_grenade_icons(os.path.join(ROOT, "assets/items/grenades"))
    ICONS.write_arrow_icons(os.path.join(ROOT, "assets/items/arrows"))
    if SYSDIR:
        ICONS.write_upgrade_icons(os.path.join(ROOT, "assets/items/upgrades"))
        ICONS.write_vehicle_icons(os.path.join(ROOT, "assets/items/vehicles"))
        ICONS.write_cyber_icons(os.path.join(ROOT, "assets/items/cyberware"))
        write_derived("cyber_", {k: v for k, v in DERIVED_SYS.items() if k.startswith("cyber_")})
        write_derived("martial_", {k: v for k, v in DERIVED_SYS.items() if k.startswith("martial_")})
        wdir = os.path.join(ROOT, "assets/items/weapons")
        if os.path.isdir(wdir):
            shutil.rmtree(wdir)
        os.makedirs(wdir)
        for fname, svg in sorted(DERIVED.items()):
            open(os.path.join(wdir, fname), "w", encoding="utf-8").write(svg)
        open(os.path.join(wdir, "LICENSE.md"), "w", encoding="utf-8").write(ICONS.WEAPON_LICENSE)
    import collections
    print("items:", len(ITEMS), dict(collections.Counter(d["type"] for d in ITEMS.values())))
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "effects_report.txt"), "w").write("\n".join(sorted(EFFECT_NOTES)))
    print("effects:", len(EFFECT_NOTES))
    print("actors:", len(ACTORS), "tables:", len(TABLES), "dupes:", len(DUPES), "already in Neon Hub:", len(SKIPPED))
    for n in NOTES:
        print("NOTE", n)
