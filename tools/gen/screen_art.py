"""Builds the art for the Screens pack into assets/art/screens.

  python3 -I -B tools/gen/screen_art.py <module root> <raw dir> [--logo <png/webp>] [--city <png/webp>]

<raw dir> holds the ten living-tier paintings as <slug>.png (made from the briefs in screen_prompts.py).
--logo and --city are the Ad Astra campaign logo and the Night City skyline it sits on.
The Start button, the logo's glow and the transparent placeholder are drawn here. Needs Pillow; the Start
button's lettering uses URW Gothic (urw-base35), falling back to Pillow's default font.
"""
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H = 1920, 1080
LIVING = ["street", "vehicle", "ship", "cube", "pod", "studio", "twobed", "conapt", "penthouse", "estate"]
FONT = "/usr/share/fonts/opentype/urw-base35/URWGothic-Demi.otf"
CYAN, MAGENTA = (5, 217, 232), (255, 42, 109)


def save(img, path, quality=84):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "WEBP", quality=quality, method=6)
    print(f"{os.path.relpath(path)}  {img.size[0]}x{img.size[1]}  {os.path.getsize(path) // 1024} KB")


def cover(img, w=W, h=H):
    """Centre-crop to the w:h shape, then resize."""
    sw, sh = img.size
    if sw * h > sh * w:
        cw = round(sh * w / h)
        img = img.crop(((sw - cw) // 2, 0, (sw - cw) // 2 + cw, sh))
    else:
        ch = round(sw * h / w)
        img = img.crop((0, (sh - ch) // 2, sw, (sh - ch) // 2 + ch))
    return img.resize((w, h), Image.LANCZOS)


def thumb(img, path):
    save(cover(img.convert("RGB"), 400, 225), path, 80)


def city_plate(src):
    """The skyline, with the browser's pop-out badge at the top centre painted out with the sky beside it."""
    img = Image.open(src).convert("RGB")
    if img.size == (1995, 1074):
        patch = img.crop((905, 0, 965, 46))
        mask = Image.new("L", patch.size, 0)
        ImageDraw.Draw(mask).ellipse((4, -6, 56, 42), fill=255)
        img.paste(patch, (970, 0), mask.filter(ImageFilter.GaussianBlur(4)))
    return cover(img)


def logo_glow(logo):
    """A soft bloom of the logo's own colours, for the pulse behind it."""
    small = logo.resize((logo.width // 2, logo.height // 2), Image.LANCZOS)
    pad = 40
    canvas = Image.new("RGBA", (small.width + pad * 2, small.height + pad * 2), (0, 0, 0, 0))
    canvas.paste(small, (pad, pad))
    r, g, b, a = canvas.split()
    # Blur the premultiplied colour and the alpha alike, then divide back, so the bloom has no dark fringe.
    pre = [ImageChops.multiply(c, a).filter(ImageFilter.GaussianBlur(22)) for c in (r, g, b)]
    a2 = a.filter(ImageFilter.GaussianBlur(22))
    out = [c.copy() for c in pre]
    px = [ch.load() for ch in out]
    al = a2.load()
    for y in range(canvas.height):
        for x in range(canvas.width):
            av = al[x, y]
            if av:
                for ch in px:
                    ch[x, y] = min(255, ch[x, y] * 255 // av)
    a2 = Image.eval(a2, lambda v: min(255, int(v * 1.5)))
    return Image.merge("RGBA", (*out, a2))


def plate(text, lit, w=480, h=128, size=58, gap=22, inset=14, radius=14, edge_color=None, s=2):
    """A neon-outlined button, w by h, in the logo's lettering: white with a cyan and a magenta edge."""
    lw, lh = w, h
    w, h = w * s, h * s
    try:
        font = ImageFont.truetype(FONT, size * s)
    except OSError:
        font = ImageFont.load_default()
    gap, inset, radius = gap * s, inset * s, radius * s
    k = size / 58  # everything else scales with the lettering

    def lettering(fill, dx=0):
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        widths = [d.textlength(ch, font=font) for ch in text]
        x = (w - sum(widths) - gap * (len(text) - 1)) / 2 + dx
        top, bottom = d.textbbox((0, 0), text, font=font)[1::2]
        y = (h - (bottom - top)) / 2 - top
        for ch, cw in zip(text, widths):
            d.text((x, y), ch, font=font, fill=fill)
            x += cw + gap
        return layer

    def frame(color, width):
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle((inset, inset, w - inset, h - inset), radius=radius, outline=color, width=max(1, round(width)))
        return layer

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    back = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(back).rounded_rectangle((inset, inset, w - inset, h - inset), radius=radius,
                                           fill=(8, 10, 24, 190 if lit else 150))
    out.alpha_composite(back)
    edge = (edge_color or CYAN) + (255 if lit else 190,)
    for blur, strength in ((10 * s * k, 1.0 if lit else 0.55), (3 * s * k, 1.0 if lit else 0.7)):
        glow = frame(edge, 4 * s * k).filter(ImageFilter.GaussianBlur(blur))
        glow.putalpha(Image.eval(glow.getchannel("A"), lambda v, f=strength: min(255, int(v * 1.8 * f))))
        out.alpha_composite(glow)
    out.alpha_composite(frame(edge, 2 * s * max(k, 0.6)))
    for color, dx in ((MAGENTA, -3 * s * k), (CYAN, 3 * s * k)):
        side = lettering(color + (255,), dx)
        soft = side.filter(ImageFilter.GaussianBlur((5 if lit else 3) * s * k))
        out.alpha_composite(soft)
        out.alpha_composite(side)
    out.alpha_composite(lettering((255, 255, 255, 255)))
    if not lit:
        out.putalpha(Image.eval(out.getchannel("A"), lambda v: int(v * 0.92)))
    return out.resize((lw, lh), Image.LANCZOS) if s == 2 and (lw, lh) == (480, 128) else out


def start_button(lit):
    """The title screen's START plate, 480x128."""
    return plate("START", lit)


# The buttons on a living screen: Neon At Home's windows, and the way out. key -> lettering.
HOME_BUTTONS = {
    "loadout": "LOADOUT", "deck": "CYBERDECK", "bay": "VEHICLE BAY", "bench": "WEAPONBENCH",
    "maintenance": "MAINTENANCE", "downtime": "DOWNTIME", "biomonitor": "BIOMONITOR", "deepDive": "DEEP DIVE",
    "perkTree": "PERK TREE", "spendIp": "SPEND IP", "patchwork": "PATCHWORK", "leave": "LEAVE",
}


def home_button(key, lit):
    """A living screen's menu button, drawn at twice its 290x64 tile."""
    return plate(HOME_BUTTONS[key], lit, w=290, h=64, size=22, gap=5, inset=5, radius=8,
                 edge_color=MAGENTA if key == "leave" else CYAN, s=2)


def main():
    args = sys.argv[1:]
    opts = {}
    for flag in ("--logo", "--city"):
        if flag in args:
            i = args.index(flag)
            opts[flag] = args[i + 1]
            del args[i:i + 2]
    root, raw = args
    out = os.path.join(root, "assets", "art", "screens")

    save(Image.new("RGBA", (8, 8), (0, 0, 0, 0)), os.path.join(out, "blank.webp"), 100)
    save(start_button(False), os.path.join(out, "start.webp"), 92)
    save(start_button(True), os.path.join(out, "start-lit.webp"), 92)
    for key in HOME_BUTTONS:
        save(home_button(key, False), os.path.join(out, "buttons", f"{key}.webp"), 92)
        save(home_button(key, True), os.path.join(out, "buttons", f"{key}-lit.webp"), 92)

    for slug in LIVING:
        src = os.path.join(raw, f"{slug}.png")
        if not os.path.exists(src):
            print(f"missing {src}")
            continue
        img = cover(Image.open(src).convert("RGB"))
        save(img, os.path.join(out, "living", f"{slug}.webp"))
        thumb(img, os.path.join(out, "thumbs", f"{slug}.webp"))

    if "--city" in opts:
        plate = city_plate(opts["--city"])
        save(plate, os.path.join(out, "ad-astra", "city.webp"), 88)
    if "--logo" in opts:
        logo = Image.open(opts["--logo"]).convert("RGBA")
        logo = logo.resize((1280, round(1280 * logo.height / logo.width)), Image.LANCZOS)
        save(logo, os.path.join(out, "ad-astra", "logo.webp"), 92)
        save(logo_glow(logo), os.path.join(out, "ad-astra", "logo-glow.webp"), 80)
        if "--city" in opts:
            card = plate.convert("RGBA")
            small = logo.resize((1200, round(1200 * logo.height / logo.width)), Image.LANCZOS)
            card.alpha_composite(small, ((W - small.width) // 2, 110))
            thumb(card, os.path.join(out, "thumbs", "ad-astra.webp"))


if __name__ == "__main__":
    main()
