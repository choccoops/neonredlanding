#!/usr/bin/env python3
"""The Mook Pack's guns come loaded: rounds in the magazine, the ammo they came from installed in the gun (which is how
Cyberpunk RED 0.93 models a loaded weapon), and spares on the sheet.

    mooks2070.py calls load() on the actors it builds;
    python3 -I -B tools/gen/mook_ammo.py <Neon Hub root> [--dry]    does the same to packs/_source/mooks-2070, where the
    book's source isn't at hand.

A loaded gun is left as it is, so a second run changes nothing. tools/loaded-guns.mjs refuses a pack with an empty one.

What goes in:
- A drone's guns: what its entry prints for them (DRONES), and no more than that aboard.
- A mook's guns: the special ammo it carries that fits, which is kept whole as its spares (Corgo's blocks print the loaded
  magazine apart from it), else Basic of the gun's kind, with two magazines spare as the blocks that print spares have.
  A gun whose card refuses Basic gets what the card asks for. Shotguns load Slugs, whose damage is the gun's own; one
  whose block prints a Shell's damage too has Shells aboard as well.
- Launchers: Armor-Piercing, the basic grade of grenades and rockets, with one reload.
- A Team Member's first magazine comes out of the rounds the job's package lists.
"""
import glob, hashlib, json, os, re, string, sys

MOD = "cpr-neon-hub"
B62 = string.ascii_letters + string.digits
LABEL = {"medPistol": "Medium Pistol", "heavyPistol": "Heavy Pistol", "vHeavyPistol": "Very Heavy Pistol", "rifle": "Rifle", "shotgunSlug": "Shotgun Slug",
         "shotgunShell": "Shotgun Shell", "rocket": "Rocket", "grenade": "Grenade"}
LAUNCHED = ("grenade", "rocket")
MAGAZINES = 2  # a mook's spares

# A drone's rounds, by its entry in the Item Compendium (or an Exec's Drone, Core Rules ch.04): {gun: [(ammo, how many), ...]}.
# The first is what's loaded, as far as the magazine holds it.
AP, BASIC, SMART, FIRE = "Armor-Piercing Ammunition", "Basic Ammunition", "Improved Smart Ammunition", "Incendiary Ammunition"
DRONES = {
    "Arasaka Patrol Robot R MK. 2": {"Arasaka HJSH-18 Masamune": [(BASIC, 24)], "Arasaka Shigure": [(AP, 50)], "Arasaka TKI-20 Shingen": [(SMART, 30)]},
    "Arasaka Shinsengumi": {"Arasaka TKI-20 Shingen": [(SMART, 40)], "Oni Autoshotgun": [("Hyper Expansive Ammunition", 16)], "Flamethrower": [(FIRE, 4)],
                            "Smart Grenade Launcher": [("Grenade (Sonic)", 2)]},
    "Combat Drone": {"Machine Gun": [(BASIC, 40)], "Heavy Pistol (Excellent)": [(AP, 26)]},
    "Militech Aegis X2": {"Militech Mk. 31 HMG": [(AP, 300)]},
    "Militech Chimera": {"GD27 Aangstschema Launcher": [(SMART, 5)], "KL-274XYA Flechette Cannon": [(BASIC, 80)]},  # no number printed
    "Militech Griffin": {"Heavy SMG": [(AP, 60)]},
    "Militech Minotaur": {"Militech Mk. 31 HMG": [(SMART, 50)], "Smart Grenade Launcher": [("Grenade (EMP)", 2)], "Smart Rocket Launcher": [(SMART, 2)]},
    "Militech Rht-1 Moth": {"Air Pistol": [("Paintball (Acid)", 8)], "Goop Launcher": [("Goop Canister", 4)]},
    "Militech Theseus": {"Authority Double-Boom": [("Grenade (Smoke)", 1), ("Grenade (Teargas)", 1)], "Militech Mk. 31 HMG": [(AP, 300)],
                         "Militech M-120 Hydra": [(FIRE, 8)], "Militech M-179E Achilles": [(AP, 9)]},
    "Militech Wyvern": {"Heavy Pistol (Smart)": [(SMART, 14)]},
    "NCPD Patrol Recon Mech (PRM)": {"Militech M221 Saratoga (Military)": [(AP, 50)], "Militech M251S Ajax": [(BASIC, 30)], "Tsunami Arms Kyubi": [(BASIC, 20)]},
    "Nomad Scout Drone": {"Militech M-179E Achilles": [(AP, 9)]},
    "Security Turret": {"Arasaka Shigure": [(AP, 50)], "Constitutional Arms M2067 Defender": [(BASIC, 80)], "Militech M251S Ajax": [(BASIC, 30)]},
    "Sentry Turret": {"Hansen Armory HA-7 Warden": [("Tracer Ammunition", 40)], "Militech M-76E Omaha": [(AP, 9)], "Nokota D5 Copperhead": [(BASIC, 40)],
                      "Rostović DB-2 Testera": [(FIRE, 2)]},
    "Stealth Drone": {"Very Heavy Pistol": [(AP, 10)]},
    "Zetatech Octant": {"Machine Gun": [(AP, 60)], "Very Heavy Pistol": [(AP, 8)], "Authority Double-Boom": [("Grenade (Smoke)", 1), ("Grenade (Teargas)", 1)]},
}
# Rounds no catalog entry covers: {name: (the catalog's nearest, its own fields, its text)}.
OWN = {
    "Paintball (Acid)": ("Basic Ammunition (Medium Pistol)", {"variety": "paintball", "type": "acid", "price": {"market": 10}, "damage": "0", "ablationValue": 1,
                         "img": "systems/cyberpunk-red-core/icons/compendium/ammo/paintball_acid.svg"},
                         "<p>Acid paintballs for an Air Pistol. No damage: a hit takes 1 SP off the armor it lands on.</p>"),
    "Goop Canister": ("Grenade (Teargas)", {"variety": "grenade", "type": "special", "price": {"market": 0}, "damage": "0", "ablationValue": 0,
                      "img": "systems/cyberpunk-red-core/icons/compendium/default/Default_Ammo.svg"},
                      "<p>For the Moth's goop launcher. No damage: a hit costs the target <strong>2d6 MOVE</strong> until someone spends an Action clearing it.</p>"),
}


def rid(*parts):
    h, out = int(hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest(), 16), ""
    for _ in range(16):
        h, r = divmod(h, 62)
        out += B62[r]
    return out


def ammo_item(name, catalog):
    """The catalog's round of that name, or one of OWN made from its nearest."""
    if name not in OWN:
        return catalog.get(("ammo", name.lower()))
    base, own, text = OWN[name]
    own = dict(own)
    doc = json.loads(json.dumps(catalog[("ammo", base.lower())]))
    doc.update({"_id": rid("mook-ammo", name), "name": name, "img": own.pop("img")})
    doc["flags"].pop(MOD, None)
    doc["system"]["overrides"]["damage"].update({"mode": "set", "value": own.pop("damage")})
    doc["system"]["overrides"]["crit"] = {"override": True, "threshold": 0, "count": 0, "bonus": 0}  # no damage, so no Critical Injury
    doc["system"].update({**own, "description": {"value": text}})
    return doc


def graded(grade, kinds, catalog):
    """That grade in the first of a gun's kinds the catalog has it in."""
    for name in [grade] if "(" in grade or grade in OWN else [f"{grade} ({LABEL[k]})" for k in kinds if k in LABEL]:
        it = ammo_item(name, catalog)
        if it:
            return it
    return None


def text_of(item):
    return re.sub(r"<[^>]+>", " ", item["system"]["description"]["value"])


def fits(ammo, gun):
    """May this carried stack go in this gun: the kind it fires, and what its card allows."""
    s = ammo["system"]
    if s["variety"] not in gun["system"]["ammoVariety"]:
        return False
    if ammo["name"].startswith("Nobunaga"):
        return "Nobunaga" in gun["name"]
    if s["type"] == "smart" and gun["flags"].get(MOD, {}).get("weaponType2070") != "smart":
        return False  # Improved Smart works only in a Smart weapon
    return s["type"] == "basic" or not re.search(r"(?<!Non-)Basic Ammunition only", text_of(gun))


def grade_for(gun):
    """What a gun is loaded with when its mook carries nothing for it."""
    card = text_of(gun)
    if gun["name"] == "Flamethrower":
        return FIRE  # Cyberpunk RED's: Incendiary Shotgun Shells only
    if re.search(r"Improved Smart Ammunition only|its own Improved Smart rounds", card):
        return SMART
    if re.search(r"Non-Basic Ammunition|Armor-Piercing only", card) or gun["system"]["ammoVariety"][0] in LAUNCHED:
        return AP if gun["system"]["ammoVariety"] != ["grenade"] else "Grenade (Armor-Piercing)"
    return BASIC


def kinds_of(gun, grade):
    kinds = gun["system"]["ammoVariety"]
    if {"shotgunSlug", "shotgunShell"} <= set(kinds):  # a Smart shotgun's own rounds are sold as Shells, and work as either
        return ["shotgunShell", "shotgunSlug"] if grade == SMART else ["shotgunSlug", "shotgunShell"]
    return kinds


def stack(actor, it, amount):
    """The actor's own stack of that round, `amount` bigger; a new one when it has none."""
    have = next((i for i in actor["items"] if i["type"] == "ammo" and i["name"] == it["name"]), None)
    if have:
        have["system"]["amount"] += amount
        return have
    e = json.loads(json.dumps(it))
    for k in ("folder", "sort", "ownership"):
        e.pop(k, None)
    e["_id"] = rid("mook-ammo", actor["_id"], it["_id"])
    e["_key"] = f"!actors.items!{actor['_id']}.{e['_id']}"
    e["system"]["amount"] = amount
    actor["items"].append(e)
    return e


def put_in(gun, ammo, rounds):
    gun["system"]["magazine"]["value"] = rounds
    ii = gun["system"]["installedItems"]
    ii["allowed"] = True
    if "ammo" not in ii["allowedTypes"]:
        ii["allowedTypes"].append("ammo")
    ii["list"].append(ammo["_id"])


def shells_printed():
    """Blocks that print what a gun's Shells deal beside its Slugs."""
    out = set()
    for f in ("mooks.json", "mooks_own.json"):
        data = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", f), encoding="utf-8"))
        out |= {b["slug"] for b in (data if isinstance(data, list) else data["mooks"]) for w in b["weapons"]
                if "(Slug)" in (w.get("dmg") or "") and "(Shell)" in (w.get("dmg") or "")}
    return out


def load(actors, catalog):
    """Load every empty gun on these actors. `catalog`: {(type, lower-case name): the Item Compendium's document}."""
    both = shells_printed()
    for a in actors:
        flags = a["flags"].get(MOD, {})
        carried = [i for i in a["items"] if i["type"] == "ammo" and i["system"]["variety"] not in LAUNCHED]
        for gun in [i for i in a["items"] if i["system"].get("isRanged") and i["system"].get("magazine", {}).get("max")]:
            size = gun["system"]["magazine"]["max"]
            if gun["system"]["magazine"]["value"] > 0:
                continue
            if "mook2070" not in flags and "teamMember" not in flags:
                listed = DRONES[a["name"]][gun["name"]]
                for at, (grade, n) in enumerate(listed):
                    it = graded(grade, kinds_of(gun, grade), catalog)
                    if not it:
                        raise SystemExit(f"{a['name']}: no {grade} for its {gun['name']}")
                    here = min(n, size) if at == 0 else 0
                    ammo = stack(a, it, n - here)
                    if at == 0:
                        put_in(gun, ammo, here)
                continue
            mine = next((i for i in carried if fits(i, gun)), None)
            if mine:
                if "teamMember" in flags:
                    mine["system"]["amount"] -= size
                put_in(gun, mine, size)
                continue
            grade = grade_for(gun)
            it = graded(grade, kinds_of(gun, grade), catalog)
            if not it:
                raise SystemExit(f"{a['name']}: nothing to load its {gun['name']} with")
            if gun["system"]["weaponType"] == "thrownWeapon":  # the block's one grenade, the GM's to pick
                put_in(gun, stack(a, it, 0), 1)
                info = a["system"]["information"]
                info["notes"] = info["notes"].replace("(load it in the Thrown Weapon)", "(the Thrown Weapon holds an Armor-Piercing one until you load your pick)")
                continue
            put_in(gun, stack(a, it, size * (1 if it["system"]["variety"] in LAUNCHED else MAGAZINES)), size)
            if grade == BASIC and it["system"]["variety"] == "shotgunSlug" and flags.get("mook2070", {}).get("slug") in both:
                stack(a, graded(BASIC, ["shotgunShell"], catalog), size * MAGAZINES)
    return actors


def main(root, dry=False):
    def read(pack):
        return {f: json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(os.path.join(root, "packs/_source", pack, "*.json")))}

    catalog = {(d["type"], d["name"].lower()): d for d in read("items-2070").values() if d.get("system")}
    found = {f: d for f, d in read("mooks-2070").items() if "items" in d}
    before = {f: json.dumps(d) for f, d in found.items()}
    load(found.values(), catalog)
    changed = [f for f, d in found.items() if json.dumps(d) != before[f]]
    if not dry:
        for f in changed:
            with open(f, "w", encoding="utf-8") as h:
                h.write(json.dumps(found[f], indent=2, ensure_ascii=False))
    print(f"mook ammo: {len(found)} mooks, {len(changed)} {'to load' if dry else 'loaded'}")


if __name__ == "__main__":
    main(sys.argv[1], "--dry" in sys.argv[2:])
