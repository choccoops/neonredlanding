#!/usr/bin/env python3
"""What the 2070 items' cards say and the short tables items2070.py reads don't: each weapon's, armor's and round's own
numbers, as fields Cyberpunk RED 0.93 (or Neon Hub, by flag) plays. One place for the generators and for the packs:

    items2070.py and mooks2070.py call items(), actors() at their end;
    python3 tools/gen/as_written.py [--dry]    writes the same into packs/_source, where the book's source isn't at hand.

Ids stay, and a second run changes nothing. A copy on a ride or a mook only takes a number where it still has the one
the catalog used to print: what its own stat block says stays. Every rule is pinned by tests/items-as-written.test.mjs.
"""
import glob
import hashlib
import json
import os
import re
import sys

MOD, SYS = "cpr-neon-hub", "systems/cyberpunk-red-core/icons/compendium"
ASSETS = f"modules/{MOD}/assets/items"
B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

# ------------------------------------------------------------------ weapons
MELEE = {"lightMelee", "medMelee", "heavyMelee", "vHeavyMelee"}
# Core Ch07: a melee weapon ignores half the target's SP. Their cards say these two don't.
WHOLE_ARMOR = {"Cynosure Crowbar", "Hello Cutie Pwr-Up Hypurr-Hammer"}
# What a Shotgun Shell from this gun deals, where its card names it (any other gun's deals the shell's own 3d6).
# scripts/items/as-written.js has the same table, for copies made before the flag. Amstaff: its Shotgun Rechamber.
SHELL_DAMAGE = {**dict.fromkeys(["Amstaff", "Bloody Maria", "Budget Arms Carnage", "Dezerter", "Guts (Rebecca’s Shotgun)", "Hansen Armory M2070 Soldier",
                                 "Hansen Armory Mauler", "Kang Tao L-69 Zhuo", "Militech M-120 Hydra", "Mox", "Order",
                                 "Radline Blitzkrieg Arc-Thrower Cyberarm", "Sovereign", "Techronika ST-53 Grom"], "4d6"),
                "Ba Xing Chong (Smasher’s Shotgun)": "5d6"}
# "Drop Lowest": (the dice, how many of the lowest are dropped).
DROP_LOWEST = {"Arasaka STKM-45 Hanzo": ("4d6", 2), "Budget Arms Carnage": ("6d6", 1), "Chinook": ("6d6", 1), "Constitutional Arms M2076 Eagle": ("4d6", 1),
               "Death And Taxes (Maiko’s Pistol)": ("4d6", 1), "Doom Doom (Dum Dum’s Pistol)": ("6d6", 2), "Hansen Armory Chupacabra": ("6d6", 1),
               "Hawk (Myer’s Rifle)": ("6d6", 1), "Hypercritical (Tiny Mike’s Rifle)": ("7d6", 2), "Kanabo": ("5d6", 1), "Kyubi X-MOD2": ("6d6", 1),
               "Laika": ("5d6", 1), "Lastimosa Arms Kraber-AP": ("7d6", 1), "Rostović Kolac": ("7d6", 2), "Techtronika RT-46 Burya": ("5d6", 1),
               "Tsunami Arms Kyubi": ("6d6", 1), "Tsunami Arms Tamamo": ("6d6", 1)}
# A variant's own line over its base card's: {field: (the base's, its own)}.
VARIANTS = {
    "Hansen Armory M-77 Private": {"magazine.max": (9, 12), "dvTable": ("DV Pistol", "DV Long Barrel Pistol")},
    "Hansen Armory M2070 Soldier": {"magazine.max": (8, 12)}, "Hansen Armory M227 Freeman": {"magazine.max": (40, 30)},
    "Hansen Armory Mauler": {"magazine.max": (12, 8), "handsReq": (1, 2)}, "Amstaff": {"magazine.max": (12, 8), "handsReq": (1, 2)},
    "Catahoula": {"magazine.max": (30, 36)}, "Foxhound": {"magazine.max": (4, 3)}, "Pit Bull": {"magazine.max": (30, 20)},
    "Hansen Armory Chupacabra": {"dvTable": ("DV Marksman Rifle", "DV Battle Rifle")}, "Hansen Armory Python": {"fireModes.autoFire": (4, 3)},
    "Chesapeake": {"fireModes.autoFire": (3, 4)}, "Guillotine X-MOD2": {"fireModes.autoFire": (3, 4)},
    # What a gun loads, where its class isn't what its card says it fires.
    "Arasaka Hoichi Airgun": {"ammoVariety": (["vHeavyPistol"], ["arrow"])},
    "Centurian Essentials Rocket-Slinger": {"ammoVariety": (["rifle"], ["arrow"]), "weaponType": ("assaultRifle", "bow")},
    "Microwaver": {"ammoVariety": (["vHeavyPistol"], ["battery"])}, "Shrieker": {"ammoVariety": (["vHeavyPistol"], ["battery"])},
    "Rostović DB-2 Testera": {"ammoVariety": (["shotgunShell", "shotgunSlug"], ["shotgunShell"])},
    "Radline Blitzkrieg Arc-Thrower Cyberarm": {"ammoVariety": (["shotgunShell", "shotgunSlug"], ["shotgunShell"])},
    "Hello Cutie Pwr-Up My Friend The Ocelot": {"ammoVariety": (["shotgunShell", "shotgunSlug"], ["shotgunSlug"])},
    "The Headsman": {"ammoVariety": (["shotgunShell", "shotgunSlug"], ["shotgunSlug"])},
}
# Variants whose line says Excellent Quality: +1 to attacks on top of what they have (a ranged Smart weapon's own +1).
EXCELLENT = {"Amstaff", "Catahoula", "Chesapeake", "Alabai", "Laika", "Taigan", "Volkodav", "Baseball Bat X-MOD2", "Claw X-MOD2", "Cut-O-Matic X-MOD2",
             "Guillotine X-MOD2", "Kappa X-MOD2", "Pozhar X-MOD2", "Lexington X-MOD2", "Umbra X-MOD2"}
# 5s count as 6s for causing a Critical Injury.
CRIT_ON_5 = {"Malorian Arms 3577 Reaver", "Ogou", "Dezerter", "Guts (Rebecca’s Shotgun)", "Gold Plated Bat", "Urbantech Auto-Slugger", "Rostović DB-10 Sekira",
             "Midnight Arms MA70 HB", "MA70 HB X-MOD2", "Baseball Bat X-MOD2", "Ba Xing Chong (Smasher’s Shotgun)", "Psalm 11:6", "Comrade’s Hammer"}
CRIT_5 = {"threshold": 5, "count": 2, "bonus": 5}
# A penalty to every attack. Cyberpunk RED's attackmod can't go below 0, so Neon Hub adds it to the roll from a flag
# (as-written.js), beside the quality's +1. A weapon's own number counts in place of Explosive Ammunition's −2: the
# three at 0 fire as if loaded with it "without the −2".
ATTACK_PENALTY = {"Urbantech Auto-Slugger": -2, "Rostović DB-10 Sekira": -2, "Ba Xing Chong (Smasher’s Shotgun)": -2, "Comrade’s Hammer": -2,
                  "Baseball Bat X-MOD2": -2, "Midnight Arms MA70 HB": 0, "MA70 HB X-MOD2": 0, "Psalm 11:6": 0}
# Armor below this SP is ignored altogether (the Mono-Wakizashi's needs its biometric key, which it's sold with).
IGNORE_BELOW = {"Arasaka KSJR-23 Aka-Ashi": 9, "Rhinemetall EMG-70 Railgun": 11, "Hello Cutie Mono-Paw": 11, "Kendachi M-35 Mono-Wakizashi": 7}

# A drone's Flamethrower is a Shotgun stand-in with the slug's 5d6; Core Ch07's deals 3d6.
COPIES = {"Flamethrower": {"damage": ("5d6", "3d6")}}

# ------------------------------------------------------------------ ammo
SHELL = re.compile(r"\(Shotgun Shell\)$")
EXPLOSIVE = re.compile(r"^Explosive Ammunition \(|^Arrow \(Explosive\)$")
ABLATION = {**dict.fromkeys(["Grenade (KTech Security)", "Grenade (Shuriken Tornado)"], 2),
            **dict.fromkeys(["Grenade (Poison)", "Grenade (Biotoxin)", "Grenade (Laser)", "Ouchie ModBall", "Mega Ouchie ModBall"], 0)}
AMMO_DAMAGE = {"Airburst Ammunition (Rocket)": "0", "Ouchie ModBall": "2d6", "Mega Ouchie ModBall": "3d6", "Grenade (Laser)": "4d6"}
# Poison works on HP, not through armor: no Critical Injury, as the Poison and Biotoxin grenades (v13-data.js has them too).
NO_CRIT_AMMO = {"Ouchie ModBall", "Mega Ouchie ModBall"}
SOLD_SINGLY = {"Arrow (Improved Smart)", "Arrow (Harpoon)", "Arrow (Hypo)"}
BATTERY = "Battery Pack"
BATTERY_SHOTS, BATTERY_PRICE = 8, 50  # "It runs on an 8-shot battery that recharges in an hour. Spare battery packs cost 50eb."
AMMO_PATH = ("Ammo & Explosives", "Ammunition")
NOT_AMMO = {"ModBall Construction Kit"}  # a kit that makes ModBalls: gear

# ------------------------------------------------------------------ armor
SHIELD_SLOTS = 4
PENALTY = {"Fire Brand Bunker Gear": 4, "SkidRow Trench": 4, "Tokyo Dynamics MechaMan Motorcycle Helmet": 4, "Gibson Battlegear Tactical Smart Armor": 2}
# Cards that sell one piece for the body (there is no helmet), and suits that are body and head in one, at one price.
BODY_ONLY = {"Zhukova The Dirk Combat Jacket", "Gibson Battlegear Shock Armor", "Laser Light Street Jacket", "Montage Variable Clothing Line", "SkidRow Trench",
             "Masetto AirRider", "Mimic Clothing Kit", "Torrell and Chiang Executive Armor", "Nu-Tek Corporate Island", "Zonda Street Viper Riding Suit",
             "Gibson Battlegear Max-Vest"}
ONE_PIECE = {"Bodyweight Suit", "Gibson Battlegear Tactical Smart Armor", "Fire Brand Bunker Gear", "Lotos Netsuit", "Hydrosubsidium Diving Suit"}
PIECE = re.compile(r"\s*\((Body|Head)\)$")


def rid(*parts):
    n, out = int.from_bytes(hashlib.sha1("|".join(map(str, parts)).encode()).digest(), "big"), ""
    while len(out) < 16:
        n, r = divmod(n, 62)
        out += B62[r]
    return out


def armor_slots(name, text, sp):
    """An armor's upgrade slots, by its class (Core Ch12, Carry & Upgrade Slots): Leathers to Light Armorjack 4, Medium 5,
    Heavy 6, Flak 8, Metalgear 10. A helmet has its class's. The M-98A3's SP14 is between Heavy and Flak: its −2 is Heavy's."""
    n = name.lower()
    if re.search(r"metalgear|max-helm|max-vest", n):
        return 10
    if "flak" in n or "flak" in text.lower():
        return 8
    return 4 if sp <= 11 else 5 if sp == 12 else 6 if sp <= 14 else 8 if sp == 15 else 10


def at(system, path):
    for k in path.split("."):
        system = system.get(k) if isinstance(system, dict) else None
    return system


def put(system, path, value):
    *way, last = path.split(".")
    for k in way:
        system = system.setdefault(k, {})
    system[last] = json.loads(json.dumps(value))


def swap(doc, path, old, new, catalog):
    """A number of the card's own in place of the one the generator gave it; on a copy, only where that's still there."""
    have = at(doc["system"], path)
    if have == old:
        put(doc["system"], path, new)
    elif have != new and catalog:
        raise SystemExit(f"{doc['name']}: {path} is {have!r}, neither {old!r} nor {new!r}")


def flag(doc, key, value):
    doc.setdefault("flags", {}).setdefault(MOD, {})[key] = value


def excellent(doc, catalog):
    s = doc["system"]
    if s["quality"] == "excellent":
        return
    s["attackmod"] = (s.get("attackmod") or 0) + 1
    doc["img"] = re.sub(r"_(standard|poor)(?=[_.])", "_excellent", doc["img"])
    s["quality"] = "excellent"


def weapon(doc, catalog):
    s, name = doc["system"], doc["name"]
    if s.get("weaponType") in MELEE and not s.get("isRanged") and s.get("weaponSkill") != "Athletics":
        whole = name in WHOLE_ARMOR
        s["canIgnoreArmor"], s["ignoreArmorPercent"] = not whole, 0 if whole else 50
        s.setdefault("ignoreBelowSP", 0)
    if name in IGNORE_BELOW:
        s.setdefault("canIgnoreArmor", False)
        s.setdefault("ignoreArmorPercent", 0)
        s["ignoreBelowSP"] = IGNORE_BELOW[name]
        s["canIgnoreArmor"] = True
    if name in SHELL_DAMAGE:
        flag(doc, "shellDamage", SHELL_DAMAGE[name])
    if name in DROP_LOWEST:
        dice, n = DROP_LOWEST[name]
        swap(doc, "damage", dice, f"{dice}dl{n}", catalog)
    for path, (old, new) in {**VARIANTS.get(name, {}), **({} if catalog else COPIES.get(name, {}))}.items():
        swap(doc, path, old, new, catalog)
    if name == "Centurian Essentials Rocket-Slinger" and s["weaponType"] == "bow":
        doc["img"] = doc["img"].replace("/AssaultRifle_", "/Bow_")
    if name in EXCELLENT:
        excellent(doc, catalog)
    if name in CRIT_ON_5:
        s["damageCrit"] = dict(CRIT_5)
    if name in ATTACK_PENALTY:
        flag(doc, "attackPenalty", ATTACK_PENALTY[name])
    if (s.get("attackmod") or 0) < 0:  # a mook whose block prints less than its STAT and Skill make
        flag(doc, "attackPenalty", s["attackmod"])
        s["attackmod"] = 0


def ammo(doc, catalog):
    s, name = doc["system"], doc["name"]
    over = s.setdefault("overrides", {})
    if SHELL.search(name):  # the shell's damage, whatever the gun's slugs deal
        over["damage"] = {"minimum": "1d6", "mode": "set", "value": "3d6"}
    if EXPLOSIVE.search(name):
        over["crit"] = {"override": True, **CRIT_5}
        flag(doc, "attackPenalty", -2)
    if name.startswith("HVAP Ammunition"):
        s["ablationValue"] = 2  # counts as Armor-Piercing
    if name.startswith("Rubber Ammunition"):
        s["ablationValue"] = 0
    if name in ABLATION:
        s["ablationValue"] = ABLATION[name]
    if name in AMMO_DAMAGE:
        over["damage"] = {"minimum": "1d6", "mode": "set", "value": AMMO_DAMAGE[name]}
    if name in NO_CRIT_AMMO:
        over["crit"] = {"override": True, "threshold": 0, "count": 0, "bonus": 0}
    if name in SOLD_SINGLY:
        if catalog:  # a copy's amount is how many its owner has
            s["amount"] = 1
        s["description"]["value"] = s["description"]["value"].replace(" (price per 10)", "")


def armor(doc, slots=None):
    s = doc["system"]
    if s.get("isShield") or not isinstance(s.get("installedItems"), dict):
        return
    sp = max(s["bodyLocation"]["sp"], s["headLocation"]["sp"])
    want = slots or armor_slots(doc["name"], s["description"]["value"], sp)
    s["installedItems"]["slots"] = max(want, s["installedItems"].get("usedSlots", 0))


def effect(doc, changes, key):
    """An always-on effect as items2070.py's effects_for writes them: [(key, value)], all Skills."""
    eid = rid("effect", doc["_id"] if key.startswith("!items") else doc["_catalog"], doc["name"])
    return {"_id": eid, "_key": f"{key}.{eid}", "name": doc["name"], "img": "icons/svg/aura.svg", "type": "base", "system": {},
            "changes": [{"key": k, "mode": 2, "value": str(v), "priority": None} for k, v in changes], "disabled": False, "transfer": True,
            "origin": None, "duration": {}, "description": "", "statuses": [], "tint": "#ffffff", "sort": 0,
            "flags": {"cyberpunk-red-core": {"changes": {"cats": {str(i): "skill" for i in range(len(changes))},
                                                         "situational": {str(i): {"isSituational": False, "onByDefault": False} for i in range(len(changes))}}}}}


TECH_SKILLS = ["airVehicleTech", "basicTech", "cybertech", "electronicsAndSecurityTech", "landVehicleTech", "seaVehicleTech", "weaponstech"]
# Play Instrument is a Skill per instrument, and a bonus only reaches the one it names.
INSTRUMENT = {"AudioVox": "Singing", "KillStrom Banshee Microphone": "Singing", "Laser Light Electric Guitar": "Guitar"}


def effects(doc, actor=None):
    name = doc["name"]
    if doc["type"] == "cyberware" and name == "Techscanner (arm)" and not doc.get("effects"):
        doc["_catalog"] = rid("item", "cyberware", name.lower())
        key = f"!actors.items.effects!{actor}.{doc['_id']}" if actor else f"!items.effects!{doc['_id']}"
        doc["effects"] = [effect(doc, [(f"bonuses.{k}", 2) for k in TECH_SKILLS], key)]
        del doc["_catalog"]
        doc["system"]["usage"] = "installed"
    if name in INSTRUMENT:
        for fx in doc.get("effects") or []:
            for c in fx["changes"]:
                if c["key"] == "bonuses.playInstrument":
                    c["key"] = f"bonuses.playInstrument({INSTRUMENT[name]})"


def fix(doc, actor=None, slots=None):
    """One item, in place: the catalog's, or a copy on `actor` (its id)."""
    t = doc.get("type")
    if t == "weapon" or t == "cyberware" and doc["system"].get("isWeapon"):
        weapon(doc, actor is None)
    if t == "ammo" and doc["name"] not in NOT_AMMO:
        ammo(doc, actor is None)
    if t == "armor":
        armor(doc, slots)
    if t in ("cyberware", "gear"):
        effects(doc, actor)
    if t == "itemUpgrade" and doc["name"] == "Supercharger":
        doc["system"]["price"]["market"] = 1000  # printed "1.000eb"
    return doc


def one_suit(body, head):
    """A suit sold as one piece: the body half, under its plain name, covering the head too."""
    s = body["system"]
    body["name"] = PIECE.sub("", body["name"])
    s["isBodyLocation"] = s["isHeadLocation"] = True
    s["headLocation"] = {"sp": (head or body)["system"]["headLocation" if head else "bodyLocation"]["sp"], "ablation": 0}


def kit(doc):
    """Ammo by its table, gear by its card."""
    s = doc["system"]
    doc["type"] = "gear"
    doc["img"] = f"{SYS}/default/Default_Gear.svg"
    doc["system"] = {"price": s["price"], "amount": 1, "equipped": "owned", "usage": "carried", "brand": "",
                     "concealable": {"concealable": False, "isConcealed": False}, "isElectronic": False,
                     **{k: s[k] for k in ("description", "sources", "revealed", "favorite")}}


def battery(like):
    """The Battery Pack a Microwaver, a Shrieker and the battery underbarrels load. `like`: another round, for its folder,
    flags and source line. A plain one, so it is typed basic: what a mounted gun is loaded with first."""
    iid = rid("item", "ammo", BATTERY.lower())
    doc = json.loads(json.dumps(like))
    line = re.search(r"<p><small>.*?</small></p>$", like["system"]["description"]["value"]).group()
    text = (f"<p>A charged battery for a Microwaver, a Shrieker, or an underbarrel that runs on one (Microwaver, Shrieker, Stun Gun). "
            f"One pack is {BATTERY_SHOTS} shots: load it like any other ammunition.</p><p>An empty pack recharges in <strong>an hour</strong>: set its "
            f"amount back to {BATTERY_SHOTS}. An underbarrel's battery holds 4 shots.</p><p><strong>Cost:</strong> {BATTERY_PRICE}eb for a pack of {BATTERY_SHOTS} shots</p>")
    doc.update({"_id": iid, "_key": f"!items!{iid}", "name": BATTERY, "type": "ammo", "img": f"{SYS}/default/Default_Ammo.svg", "effects": []})
    doc["system"].update({"variety": "battery", "type": "basic", "amount": BATTERY_SHOTS, "price": {"market": BATTERY_PRICE}, "ablationValue": 1,
                          "overrides": {"autofire": {"minimum": 0, "mode": "none", "value": 0}, "damage": {"minimum": "", "mode": "none", "value": ""}},
                          "description": {"value": text + line}})
    return doc


def items(docs):
    """The catalog: {(type, lower-case name): doc}, as items2070.py keeps it. Changed in place."""
    for base in sorted(BODY_ONLY):
        docs.pop(("armor", f"{base} (Head)".lower()), None)
    for base in sorted(ONE_PIECE):
        body = docs.pop(("armor", f"{base} (Body)".lower()), None)
        head = docs.pop(("armor", f"{base} (Head)".lower()), None)
        if body:
            one_suit(body, head)
            docs[("armor", base.lower())] = body
    for name in sorted(NOT_AMMO):
        doc = docs.pop(("ammo", name.lower()), None)
        if doc:
            kit(doc)
            docs[("gear", name.lower())] = doc
    names = {d["name"] for d in docs.values()}
    lost = [n for table in (WHOLE_ARMOR, SHELL_DAMAGE, DROP_LOWEST, VARIANTS, EXCELLENT, CRIT_ON_5, ATTACK_PENALTY, IGNORE_BELOW, ABLATION, AMMO_DAMAGE,
                            NO_CRIT_AMMO, SOLD_SINGLY, NOT_AMMO, ONE_PIECE, INSTRUMENT) for n in table if n not in names]
    if lost:
        raise SystemExit(f"as_written: not in the catalog: {', '.join(lost)}")
    for doc in docs.values():
        fix(doc)
        if doc["type"] == "armor" and PIECE.sub("", doc["name"]) in PENALTY:
            doc["system"]["penalty"] = PENALTY[PIECE.sub("", doc["name"])]
    if ("ammo", BATTERY.lower()) not in docs:
        like = docs[("ammo", "net slug")]
        docs[("ammo", BATTERY.lower())] = {**battery(like), "sort": max(d.get("sort", 0) for d in docs.values()) + 10}
    return docs


def actors(docs, catalog):
    """Rides and mooks: the items on each, and a battery aboard for what runs on one."""
    for doc in docs:
        aid, own = doc["_id"], doc.get("items") or []
        for head in [i for i in own if i["type"] == "armor" and i["name"].endswith("(Head)") and PIECE.sub("", i["name"]) in ONE_PIECE]:
            body = next((i for i in own if i["name"] == head["name"].replace("(Head)", "(Body)")), None)
            if body:
                one_suit(body, head)
                own.remove(head)
        for i in own:
            base = catalog.get((i["type"], i["name"].lower()))
            fix(i, aid, base["system"]["installedItems"]["slots"] if base and i["type"] == "armor" and not base["system"]["isShield"] else None)
        block_shells(doc)
        stock(doc, catalog[("ammo", BATTERY.lower())])
    return docs


BLOCKS = {}


def block_shells(doc):
    """A stat block prints its shotgun's two numbers, "5d6 (Slug) 4d6 (Shell)": the shell's is the mook's own."""
    if not BLOCKS:
        for f in ("mooks.json", "mooks_own.json"):
            data = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", f), encoding="utf-8"))
            BLOCKS.update({b["slug"]: b for b in (data if isinstance(data, list) else data["mooks"])})
    block = BLOCKS.get((doc.get("flags", {}).get(MOD, {}).get("mook2070") or {}).get("slug"))
    shells = [m[1] for w in (block or {}).get("weapons", []) for m in [re.search(r"(\d+d6) \(Shell\)", w.get("dmg") or "")] if m]
    guns = [i for i in doc["items"] if i["type"] == "weapon" and "shotgunShell" in (i["system"].get("ammoVariety") or [])]
    if shells and len(guns) != 1:
        raise SystemExit(f"{doc['name']}: {len(guns)} guns for the shells its block prints")
    if shells and shells[0] != "3d6":
        flag(guns[0], "shellDamage", shells[0])


def stock(doc, pack):
    """Battery guns come loaded, with a pack each aboard, as items2070.py's mounted_gun does for a mounted gun's rounds."""
    guns = [i for i in doc.get("items") or [] if i["type"] == "weapon" and i["system"].get("ammoVariety") == ["battery"]]
    if not guns or any(i["type"] == "ammo" and i["system"]["variety"] == "battery" for i in doc["items"]):
        return
    a = json.loads(json.dumps(pack))
    for k in ("folder", "sort"):
        a.pop(k, None)
    a["_id"] = rid("embed", doc["_id"], pack["_id"], "battery")
    a["_key"] = f"!actors.items!{doc['_id']}.{a['_id']}"
    a["system"]["amount"] = BATTERY_SHOTS * len(guns)
    if doc["flags"].get(MOD, {}).get("acpa2070"):
        a["flags"][MOD]["onboard"] = True
    for g in guns:
        g["system"]["magazine"]["value"] = g["system"]["magazine"]["max"]
        g["system"]["installedItems"]["list"].append(a["_id"])
    doc["items"].append(a)


def drawn(docs, sysdir, have):
    """The badged weapon icons these items name and `have(file)` doesn't find (a variant that is Excellent now), drawn from
    the system's as items2070.py's wimg does: {file: svg}."""
    import icons2070
    out = {}
    for doc in docs:
        m = re.match(rf"modules/{MOD}/assets/items/weapons/((\w+?)_(excellent|standard|poor)((?:_(?:power|smart|tech))?)((?:_iconic)?)\.svg)$", doc["img"])
        if not m or have(m[1]) or m[1] in out:
            continue
        out[m[1]] = icons2070.derive_weapon(sysdir, m[2], m[3], m[4][1:] or None, bool(m[5])) if sysdir else None
        if not out[m[1]]:
            raise SystemExit(f"{doc['name']}: no {m[1]} (CPR_SYSTEM is the system's folder, to draw it from)")
    return out


# ------------------------------------------------------------------ the packs as they are
def main():
    root = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
    dry = "--dry" in sys.argv
    n = {"changed": 0, "renamed": 0, "removed": 0, "new": 0, "icons": 0}

    def where(pack):
        return (*(("full-borg",) if pack.startswith("fbc-") else ()), "packs/_source", pack)

    def read(pack):
        return {f: json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(os.path.join(root, *where(pack), "*.json")))}

    def text(doc):
        return json.dumps(doc, indent=2, ensure_ascii=False)

    def write(pack, before, docs, kind=None):
        left = dict(before)
        for doc in docs:
            slug = re.sub(r"[^a-z0-9]+", "-", doc["name"].lower()).strip("-")[:60]
            f = os.path.join(root, *where(pack), f"{kind or doc['type']}_{slug}_{doc['_id']}.json")
            old = next((g for g in left if g.endswith(f"_{doc['_id']}.json")), None)
            was = left.pop(old) if old else None
            if was == text(doc) and old == f:
                continue
            n["changed" if old == f else "renamed" if old else "new"] += 1
            if dry:
                continue
            if old and old != f:
                os.remove(old)
            open(f, "w", encoding="utf-8").write(text(doc))
        for f in left:
            n["removed"] += 1
            if not dry:
                os.remove(f)

    found = read("items-2070")
    catalog = {(d["type"], d["name"].lower()): d for d in found.values() if d.get("system")}
    before = {f: text(d) for f, d in found.items() if d.get("system")}
    items(catalog)
    write("items-2070", before, catalog.values())
    # Full Borg's own parts are copies of the catalog's chrome; fullborg2070.py takes them from ITEMS, which main() there has fixed.
    parts = {f: d for f, d in read("fbc-2070").items() if d.get("system")}
    before = {f: text(d) for f, d in parts.items()}
    for d in parts.values():
        fix(d)
    write("fbc-2070", before, parts.values())
    for pack in ("rides-2070", "mooks-2070", "fbc-bodies-2070"):
        found = {f: d for f, d in read(pack).items() if "items" in d}
        before = {f: text(d) for f, d in found.items()}
        write(pack, before, actors(list(found.values()), catalog), "mook")
    for name, svg in drawn(catalog.values(), os.environ.get("CPR_SYSTEM", ""), lambda f: os.path.exists(os.path.join(root, "assets/items/weapons", f))).items():
        n["icons"] += 1
        if not dry:
            open(os.path.join(root, "assets/items/weapons", name), "w", encoding="utf-8").write(svg)
    print(n)


if __name__ == "__main__":
    main()
