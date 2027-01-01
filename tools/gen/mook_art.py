#!/usr/bin/env python3
"""The Mook Pack's portraits and tokens: Foundry's default actor image, or the art data/mook_art.json names for a mook.

Run: python3 -I -B tools/gen/mook_art.py <Neon Hub root> [--check]
Sets every actor in packs/_source/mooks-2070 from the table, without the book or the system's source (tools/gen/mooks2070.py
applies the same rule when it builds the pack). --check changes nothing and fails if an actor isn't as the table says.

data/mook_art.json maps a mook's _id or its name to its images, in assets/art/mooks-own/ (a name covers every mook that
has it; an _id wins over a name):
  "Kurt Hansen": { "img": "assets/art/mooks-own/kurt-hansen.webp", "token": "assets/art/mooks-own/kurt-hansen-token.webp" }
Leave one out, or name a file that isn't there, and that image stays the default. Keys that start with _ are notes.
"""
import glob, json, os, sys

MOD = "cpr-neon-hub"
DEFAULT = "icons/svg/mystery-man.svg"  # Foundry's own default for an actor and its token
FOLDER = "assets/art/mooks-own/"
TABLE = "tools/gen/data/mook_art.json"


def table(root):
    with open(os.path.join(root, TABLE), encoding="utf-8") as f:
        return {k: v for k, v in json.load(f).items() if not k.startswith("_")}


def image(root, path, who, notes):
    """The path as Foundry reads it, or the default when there's none to use."""
    if not path:
        return DEFAULT
    if not path.startswith(FOLDER) or ".." in path:
        notes.append(f"{who}: {path} isn't in {FOLDER}")
    elif not os.path.isfile(os.path.join(root, path)):
        notes.append(f"{who}: no file {path}")
    else:
        return f"modules/{MOD}/{path}"
    return DEFAULT


def dress(actors, root):
    """Set each actor's portrait and token. Foundry's defaults for the rest: no ring, no scale or offset. Returns notes."""
    art, notes, used = table(root), [], set()
    for a in actors:
        used |= {a["_id"], a["name"]} & art.keys()
        entry = art.get(a["_id"]) or art.get(a["name"]) or {}
        a["img"] = image(root, entry.get("img"), a["name"], notes)
        a["prototypeToken"]["texture"] = {"src": image(root, entry.get("token"), a["name"], notes)}
        a["prototypeToken"]["ring"] = {"enabled": False}
    return notes + [f"mook_art.json: no mook has the id or name {k!r}" for k in art if k not in used]


def main(root, check=False):
    docs = {}
    for f in sorted(glob.glob(os.path.join(root, "packs/_source/mooks-2070/mook_*.json"))):
        with open(f, encoding="utf-8") as h:
            docs[f] = h.read()
    actors = {f: json.loads(text) for f, text in docs.items()}
    notes = dress(actors.values(), root)
    changed = [f for f, a in actors.items() if a != json.loads(docs[f])]
    if not check:
        for f in changed:
            with open(f, "w", encoding="utf-8") as h:
                h.write(json.dumps(actors[f], indent=2, ensure_ascii=False))
    own = sum(DEFAULT not in (a["img"], a["prototypeToken"]["texture"]["src"]) for a in actors.values())
    print(f"mook art: {len(actors)} mooks, {own} with their own portrait and token; {len(changed)} {'out of step' if check else 'changed'}")
    for n in notes:
        print("NOTE", n)
    return 1 if check and (changed or notes) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], "--check" in sys.argv[2:]))
