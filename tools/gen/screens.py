"""Builds the Screens compendium's source (packs/_source/screens): animated title screens and living-space
backgrounds.

  python3 -I -B tools/gen/screens.py <module root>

Each screen is a Scene with a painted background (assets/art/screens, see screen_art.py) and effect tiles the
module animates live (scripts/screens). Places and sizes below are fractions of the 1920 x 1080 picture, so a
layout reads the same whatever the scene's size: (cx, cy) is a centre, (x0, y0, x1, y1) a box.
Ids come from the names, so rebuilding changes nothing that didn't change here.
"""
import hashlib
import json
import os
import sys

MOD = "cpr-neon-hub"
MATT = "monks-active-tiles"
ART = f"modules/{MOD}/assets/art/screens"
W, H = 1920, 1080
B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

PINK, CYAN, AMBER, VIOLET, BLUE, RED, GOLD = "#ff3fd0", "#4fe3ff", "#ffa23a", "#7a5cff", "#6a8dff", "#ff5a3c", "#ffe14a"


def rid(*parts):
    h = int(hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest(), 16)
    out = ""
    for _ in range(16):
        h, r = divmod(h, 62)
        out += B62[r]
    return out


# --- effect tiles: each returns (key, box in pixels, flags) --------------------------------------------------

def box(x0, y0, x1, y1):
    return round(x0 * W), round(y0 * H), round((x1 - x0) * W), round((y1 - y0) * H)


def centred(cx, cy, w, h):
    return round(cx * W - w * W / 2), round(cy * H - h * H / 2), round(w * W), round(h * H)


def fx(key, rect, kind, **options):
    return key, rect, {"fx": {"type": kind, **options}}


def moon(cx, cy, size=0.12, **o):
    side = round(size * W)
    return fx("moon", (round(cx * W - side / 2), round(cy * H - side / 2), side, side), "moon", **o)


def rain(x0, y0, x1, y1, key="rain", **o):
    return fx(key, box(x0, y0, x1, y1), "rain", **o)


def haze(x0, y0, x1, y1, key="haze", **o):
    return fx(key, box(x0, y0, x1, y1), "haze", **o)


def traffic(x0, y0, x1, y1, **o):
    return fx("traffic", box(x0, y0, x1, y1), "traffic", **o)


def stars(x0, y0, x1, y1, **o):
    return fx("stars", box(x0, y0, x1, y1), "stars", **o)


def glints(x0, y0, x1, y1, key="glints", **o):
    return fx(key, box(x0, y0, x1, y1), "glints", **o)


def neon(key, cx, cy, w, h, color, alpha=0.4, rate=1):
    return fx(f"neon-{key}", centred(cx, cy, w, h), "neon", color=color, alpha=alpha, rate=rate)


def pulse(key, cx, cy, w, h, **o):
    return fx(f"pulse-{key}", centred(cx, cy, w, h), "pulse", **o)


def sparks(x0, y0, x1, y1, **o):
    return fx("sparks", box(x0, y0, x1, y1), "sparks", **o)


def steam(key, x0, y0, x1, y1, **o):
    return fx(f"steam-{key}", box(x0, y0, x1, y1), "steam", **o)


def image(key, rect, src, **flags):
    return key, rect, {"image": src, **flags}


# --- the screens ---------------------------------------------------------------------------------------------

LOGO = (360, 110, 1200, 675)  # the Ad Astra logo, 16:9, centred over the skyline
START = (780, 882, 360, 96)


def over_logo(fx_, fy):
    """A point of the logo picture (fractions of it) in scene pixels, as fractions of the scene."""
    return (LOGO[0] + fx_ * LOGO[2]) / W, (LOGO[1] + fy * LOGO[3]) / H


def logo_glow():
    # logo-glow.webp is the logo at half size with a 40 px margin: 720 x 440 for a 640 x 360 logo.
    w, h = LOGO[2] * 720 / 640, LOGO[3] * 440 / 360
    return round(LOGO[0] - (w - LOGO[2]) / 2), round(LOGO[1] - (h - LOGO[3]) / 2), round(w), round(h)


TITLES = [{
    "slug": "ad-astra",
    "name": "Ad Astra: Title Screen",
    "background": f"{ART}/ad-astra/city.webp",
    "tiles": [
        haze(0, 0.5, 1, 1, color=VIOLET, alpha=0.2, count=7),
        moon(0.855, 0.19, 0.15),
        traffic(0, 0.03, 1, 0.46, count=6),
        neon("softsys", 0.136, 0.18, 0.11, 0.07, "#8fe9ff", 0.45),
        neon("dat", 0.251, 0.335, 0.045, 0.15, "#c9f4ff", 0.4, 0.8),
        neon("bliss", 0.09, 0.655, 0.07, 0.06, RED, 0.5, 1.3),
        neon("billboard", 0.575, 0.615, 0.11, 0.26, PINK, 0.2, 0.5),
        neon("tower", 0.865, 0.555, 0.06, 0.09, GOLD, 0.4, 0.7),
        rain(0, 0, 1, 1, density=0.7, angle=10, alpha=0.45),
        fx("logo-glow", logo_glow(), "pulse", src=f"{ART}/ad-astra/logo-glow.webp", min=0.4, max=1, period=5.5),
        image("logo", LOGO, f"{ART}/ad-astra/logo.webp"),
        pulse("star", *over_logo(0.885, 0.346), 0.085, 0.15, shape="star", color="#fff2c8", min=0.25, max=1, period=3.2),
        fx("start-glow", (700, 845, 520, 170), "pulse", color="#05d9e8", min=0.12, max=0.5, period=3),
        image("start", START, f"{ART}/start.webp", start=True, element="start", hover=f"{ART}/start-lit.webp"),
    ],
}]

LIVING = [
    {"slug": "street", "name": "Home: On the Street", "tiles": [
        moon(0.73, 0.118, 0.13),
        traffic(0.2, 0, 0.95, 0.3, count=4),
        neon("sign-a", 0.37, 0.17, 0.07, 0.24, PINK),
        neon("sign-b", 0.845, 0.37, 0.06, 0.22, CYAN),
        haze(0.2, 0.42, 1, 0.82, color=VIOLET, alpha=0.18, count=5),
        glints(0.28, 0.72, 0.86, 0.99, color="#ff8be0", count=34),
        steam("grate", 0.2, 0.52, 0.42, 0.95, alpha=0.26),
        steam("pipe", 0.36, 0.36, 0.5, 0.62, alpha=0.18, count=5),
        sparks(0.87, 0.3, 1, 0.665),
        rain(0.19, 0, 1, 1, density=1.1, angle=10),
    ]},
    {"slug": "vehicle", "name": "Home: In a Vehicle", "tiles": [
        moon(0.72, 0.13, 0.1),
        traffic(0.5, 0.07, 0.96, 0.24, count=3),
        neon("ring", 0.245, 0.215, 0.05, 0.12, PINK),
        neon("lamp", 0.85, 0.27, 0.04, 0.07, "#ffb45a", 0.4, 0.7),
        glints(0.2, 0.42, 0.95, 0.56, color="#ffd9a0", count=26),
        rain(0.18, 0.08, 0.97, 0.52, density=1, angle=14),
        neon("dash", 0.29, 0.67, 0.19, 0.09, AMBER, 0.3, 0.5),
    ]},
    {"slug": "ship", "name": "Home: Aboard a Ship", "tiles": [
        stars(0.38, 0.04, 0.86, 0.2, density=0.6),
        moon(0.72, 0.115, 0.11),  # above the skyline, not across its tallest towers
        traffic(0.25, 0.08, 0.88, 0.36, count=3),
        glints(0.25, 0.4, 0.89, 0.6, color="#8feaff", count=64),
        neon("lantern", 0.078, 0.25, 0.1, 0.24, "#ffb463", 0.35, 0.6),
        neon("panel", 0.975, 0.22, 0.05, 0.14, CYAN, 0.22, 0.5),
    ]},
    {"slug": "cube", "name": "Home: Cube Hotel", "tiles": [
        moon(0.72, 0.1, 0.11),
        traffic(0.5, 0, 0.92, 0.25, count=3),
        neon("sign-a", 0.582, 0.25, 0.05, 0.3, PINK),
        neon("sign-b", 0.79, 0.375, 0.045, 0.22, CYAN),
        haze(0.55, 0.45, 1, 0.93, color=VIOLET, alpha=0.15, count=5),
        rain(0.34, 0, 1, 0.7, density=1, angle=6),
        rain(0.6, 0.7, 1, 0.97, key="rain-low", density=1, angle=6),
        neon("screen", 0.1, 0.235, 0.16, 0.24, "#c86bff", 0.2, 0.4),
    ]},
    {"slug": "pod", "name": "Home: Megabuilding Pod", "tiles": [
        moon(0.6875, 0.167, 0.07, clouds=0),  # the open sky in the right-hand pane, clear of the towers
        neon("hologram", 0.365, 0.3, 0.09, 0.32, "#ff4fb0", 0.3, 0.5),
        neon("sign-a", 0.585, 0.55, 0.05, 0.16, AMBER),
        neon("sign-b", 0.665, 0.55, 0.04, 0.14, BLUE),
        rain(0.275, 0.23, 0.625, 0.62, density=1.1, angle=8),
        rain(0.633, 0.1, 0.742, 0.62, key="rain-right", density=1.1, angle=8),
        neon("strip", 0.09, 0.2, 0.13, 0.07, "#ffc27a", 0.22, 0.5),
        steam("cooker", 0.86, 0.33, 0.93, 0.5, alpha=0.2, count=4),
    ]},
    {"slug": "studio", "name": "Home: Studio Apartment", "tiles": [
        moon(0.755, 0.09, 0.1),
        traffic(0.24, 0, 0.85, 0.2, count=3),
        neon("ring", 0.39, 0.16, 0.045, 0.12, PINK),
        neon("screen", 0.805, 0.37, 0.045, 0.24, PINK, 0.3),
        neon("sign", 0.63, 0.27, 0.04, 0.08, CYAN),
        rain(0.235, 0, 0.44, 0.5, key="rain-left", density=0.9, angle=9),
        rain(0.44, 0, 0.595, 0.61, key="rain-middle", density=0.9, angle=9),
        rain(0.61, 0, 0.855, 0.6, key="rain-right", density=0.9, angle=9),
    ]},
    {"slug": "twobed", "name": "Home: Two-Bedroom Apartment", "tiles": [
        moon(0.675, 0.115, 0.1),
        traffic(0.3, 0, 0.77, 0.3, count=3),
        neon("sign-a", 0.378, 0.16, 0.04, 0.22, PINK),
        neon("sign-b", 0.519, 0.245, 0.035, 0.14, CYAN),
        rain(0.292, 0, 0.422, 0.5, key="rain-left", density=0.9, angle=9),
        rain(0.43, 0, 0.566, 0.5, key="rain-middle", density=0.9, angle=9),
        rain(0.575, 0, 0.778, 0.5, key="rain-right", density=0.9, angle=9),
        neon("screen", 0.965, 0.3, 0.08, 0.16, "#9ad0ff", 0.2, 0.4),
    ]},
    {"slug": "conapt", "name": "Home: Conapt", "tiles": [
        moon(0.5, 0.24, 0.13),
        traffic(0.3, 0.1, 0.95, 0.55, count=6),
        neon("tower-a", 0.185, 0.3, 0.08, 0.44, PINK, 0.28, 0.6),
        neon("sign", 0.255, 0.47, 0.04, 0.12, CYAN),
        neon("tower-b", 0.885, 0.37, 0.04, 0.12, PINK),
        haze(0.1, 0.44, 0.98, 0.66, color=VIOLET, alpha=0.12, count=5),
        rain(0.1, 0.09, 0.318, 0.58, key="rain-left", density=0.8, angle=8),
        rain(0.328, 0.09, 0.636, 0.65, key="rain-middle", density=0.8, angle=8),
        rain(0.646, 0.09, 0.86, 0.65, key="rain-right", density=0.8, angle=8),
        rain(0.86, 0.09, 0.975, 0.52, key="rain-far", density=0.8, angle=8),
        neon("lamp", 0.046, 0.36, 0.09, 0.07, AMBER, 0.22, 0.3),
    ]},
    {"slug": "penthouse", "name": "Home: Luxury Penthouse", "tiles": [
        stars(0.38, 0, 0.9, 0.3, density=0.8),
        moon(0.6, 0.14, 0.14),
        traffic(0.3, 0.02, 0.92, 0.36, count=5),
        neon("tower", 0.312, 0.265, 0.035, 0.08, PINK),
        glints(0.3, 0.545, 0.8, 0.66, color="#9ffcff", count=52),
        pulse("chandelier", 0.2, 0.2, 0.1, 0.32, color="#ffc27a", min=0.08, max=0.3, period=6),
        sparks(0.085, 0.48, 0.24, 0.735, count=14, glow=0.7),
    ]},
    {"slug": "estate", "name": "Home: North Oak Estate", "tiles": [
        stars(0.33, 0, 0.93, 0.3, density=0.9),
        moon(0.62, 0.13, 0.14),
        traffic(0.3, 0.05, 0.95, 0.4, count=4),
        haze(0.3, 0.3, 1, 0.62, color="#8a6cff", alpha=0.12, count=5),
        glints(0.08, 0.635, 0.45, 0.745, color="#9ffcff", count=46),
        neon("lantern", 0.06, 0.736, 0.05, 0.07, "#ffb463", 0.35, 0.6),
    ]},
]


# --- documents -----------------------------------------------------------------------------------------------

# A living screen is the hub for its home: a menu along the bottom with a button for each of Neon At Home's
# windows, and the way out. Two rows of five, 290 by 64, over the floor of every painting, the same for
# everyone; above them, a row of two that only a Netrunner sees (the Cyberdeck and Deep Dive).
HOME_ID = "cpr-neon-at-home"
HOME_MENU = ["loadout", "bay", "bench", "maintenance", "downtime", "biomonitor", "perkTree", "spendIp", "patchwork"]
NET_MENU = ["deck", "deepDive"]
MENU_W, MENU_H, MENU_GAP, MENU_BOTTOM, MENU_COLS = 290, 64, 14, 20, 5


def menu_rect(row, col, cols=MENU_COLS):
    """Row 0 is the bottom one; each row is centred on the picture."""
    x0 = (W - cols * MENU_W - (cols - 1) * MENU_GAP) // 2
    y = H - MENU_BOTTOM - MENU_H - row * (MENU_H + MENU_GAP)
    return (x0 + col * (MENU_W + MENU_GAP), y, MENU_W, MENU_H)


def home_menu():
    """The menu's tiles: each opens its window for whoever clicks; Leave is linked by the screen's setup form."""
    def button(key, rect, **more):
        return image(f"menu-{key}", rect, f"{ART}/buttons/{key}.webp", element=key, hover=f"{ART}/buttons/{key}-lit.webp",
                     companion=f"{HOME_ID}/{key}", needs=HOME_ID, **more)
    tiles = [button(key, menu_rect(1 - i // MENU_COLS, i % MENU_COLS)) for i, key in enumerate(HOME_MENU)]
    tiles.append(image("menu-leave", menu_rect(0, MENU_COLS - 1), f"{ART}/buttons/leave.webp", start=True, element="leave",
                       hover=f"{ART}/buttons/leave-lit.webp"))
    # Only shown to a player whose character has the Role (and to the GM): see Screens.gate.
    tiles += [button(key, menu_rect(2, i, len(NET_MENU)), role="Netrunner") for i, key in enumerate(NET_MENU)]
    return tiles


def matt_flags(actions):
    """As MATT.tileFlags(actions) writes them (scripts/matt.js)."""
    live = bool(actions)
    return {"active": live, "trigger": ["click", "hoverin", "hoverout"] if live else "click", "restriction": "all", "controlled": "all",
            "pertoken": False, "minrequired": 0, "chance": 100, "allowpaused": True, "pointer": True, "usealpha": False,
            "vision": False, "record": False, "actions": actions}


def tile(scene_id, slug, index, key, rect, flags):
    tid = rid("screens", "tile", slug, key)
    x, y, w, h = rect
    own = {k: v for k, v in flags.items() if k != "image"}
    doc = {
        "_id": tid,
        "_key": f"!scenes.tiles!{scene_id}.{tid}",
        "texture": {"src": flags.get("image", f"{ART}/blank.webp")},
        "x": x, "y": y, "width": w, "height": h,
        "elevation": 0, "sort": (index + 1) * 10, "rotation": 0, "alpha": 1,
        "hidden": False, "locked": True,
        "occlusion": {"mode": 0, "alpha": 0},
        "restrictions": {"light": False, "weather": False},
        "video": {"loop": True, "autoplay": True, "volume": 0},
        "flags": {MOD: own},
    }
    if flags.get("start"):
        # A clickable tile with nothing to do yet: the setup form writes the "go to scene" action here.
        doc["flags"][MATT] = matt_flags([])
    if flags.get("companion"):
        # Neon Hub's own MATT action: the window opens on the clicking player's screen, for their character.
        # Landings as MATT.withLandings: a click runs the action, hovers only give the pointer.
        aid = lambda part: rid("screens", "action", slug, key, part)
        doc["flags"][MATT] = matt_flags([
            {"id": aid("click"), "action": "anchor", "data": {"tag": "_click", "stop": False}},
            {"id": aid("open"), "action": f"{MOD}.opencompanion", "data": {"window": flags["companion"], "showto": "trigger"}},
            {"id": aid("hoverin"), "action": "anchor", "data": {"tag": "_hoverin", "stop": True}},
            {"id": aid("hoverout"), "action": "anchor", "data": {"tag": "_hoverout", "stop": True}},
        ])
    return doc


def scene(spec, kind, folder_id, sort, hub=True):
    """A screen. A living space comes twice: the hub for its home (the menu, "Home: ..."), and the same room
    with nothing on it (hub=False), for a scene played there."""
    art = spec["slug"]
    hub = hub and kind == "living"
    slug = art if hub or kind != "living" else f"set-{art}"
    name = spec["name"] if hub or kind != "living" else spec["name"].removeprefix("Home: ")
    sid = rid("screens", "scene", slug)
    return {
        "_id": sid,
        "_key": f"!scenes!{sid}",
        "name": name,
        "navigation": kind == "title",
        "navOrder": sort,
        "navName": "",
        "background": {"src": spec.get("background", f"{ART}/living/{art}.webp")},
        "thumb": f"{ART}/thumbs/{art}.webp",
        "width": W, "height": H, "padding": 0,
        "backgroundColor": "#05060f",
        "grid": {"type": 0, "size": 100},
        "tokenVision": False,
        "fog": {"exploration": False},
        "folder": folder_id,
        "sort": sort,
        "ownership": {"default": 0},
        # A home's hub is the home of that name in Lifestyle: "go home" opens it for whoever lives there.
        "flags": {MOD: {"screen": {"kind": kind, "home": art if hub else "", "calendar": "", "start": "", "startMode": "view"}}},
        "tiles": [tile(sid, slug, i, *t) for i, t in enumerate(spec["tiles"] + (home_menu() if hub else []))],
    }, f"scene_{slug}_{sid}.json"


def folder(name, color, sort):
    fid = rid("screens", "folder", name)
    return {"_id": fid, "_key": f"!folders!{fid}", "name": name, "type": "Scene", "folder": None, "sorting": "m", "sort": sort,
            "color": color, "description": "", "flags": {}}, f"folder_{name.lower().replace(' ', '-')}_{fid}.json"


def main():
    root = sys.argv[1]
    out = os.path.join(root, "packs", "_source", "screens")
    os.makedirs(out, exist_ok=True)
    docs = []
    titles, f1 = folder("Title Screens", "#ff2a6d", 100)
    hubs, f2 = folder("Home Hubs", "#05d9e8", 200)
    living, f3 = folder("Living Spaces", "#ffc27a", 300)
    docs += [(titles, f1), (hubs, f2), (living, f3)]
    for i, spec in enumerate(TITLES):
        docs.append(scene(spec, "title", titles["_id"], (i + 1) * 100))
    for i, spec in enumerate(LIVING):
        docs.append(scene(spec, "living", hubs["_id"], (i + 1) * 100))
        docs.append(scene(spec, "living", living["_id"], (i + 1) * 100, hub=False))
    keep = set()
    for doc, name in docs:
        keep.add(name)
        with open(os.path.join(out, name), "w", encoding="utf-8") as fh:
            fh.write(json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
    for name in os.listdir(out):
        if name.endswith(".json") and name not in keep:
            os.remove(os.path.join(out, name))
    print(f"screens: {len(TITLES)} title, {len(LIVING)} home hubs, {len(LIVING)} living spaces, {sum(len(d.get('tiles', [])) for d, _ in docs)} tiles")


if __name__ == "__main__":
    main()
