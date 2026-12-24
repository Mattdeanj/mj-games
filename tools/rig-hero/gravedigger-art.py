# python3 tools/rig-hero/gravedigger-art.py : paints Grave Digger's flanks and writes tools/rig-hero/gravedigger-art.json.
# The truck's scheme since 1986: a foggy graveyard at night, a haunted house under a full moon, a giant skull-shaped
# ghost, green flames off the nose and the name in dripping red letters. gravedigger.mjs lays it on the body sides as
# vertex colours. Two pictures, one per side, so the flames start at the nose and the name reads the right way on both.
import base64, json, math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont
W, H, K = 288, 64, 6
FONT = next(p for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"] if os.path.exists(p))

def side(nose_right):
    random.seed(7)
    w, h = W * K, H * K
    im = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):                                   # night sky down into green fog
        t = y / h
        d.line([(0, y), (w, y)], fill=(int(46 + 24 * t), int(22 + 84 * t * t), int(96 - 20 * t)))
    X = (lambda x: w - x) if not nose_right else (lambda x: x)     # x measured from the tail
    def poly(pts, fill): d.polygon([(X(x), y) for x, y in pts], fill=fill)
    # the moon, behind the house at the tail end
    mx, my, mr = 0.17 * w, 0.30 * h, 0.2 * h
    glow = Image.new("RGB", (w, h)); gd = ImageDraw.Draw(glow)
    gd.ellipse([X(mx) - mr * 2.2, my - mr * 2.2, X(mx) + mr * 2.2, my + mr * 2.2], fill=(40, 50, 70))
    im = Image.composite(im, Image.blend(im, glow, 0.5), Image.new("L", (w, h), 255)) if False else Image.blend(im, Image.composite(glow.filter(ImageFilter.GaussianBlur(mr)), im, glow.filter(ImageFilter.GaussianBlur(mr)).convert("L").point(lambda v: min(255, v * 3))), 0.6)
    d = ImageDraw.Draw(im)
    d.ellipse([X(mx) - mr, my - mr, X(mx) + mr, my + mr], fill=(236, 232, 205))
    for cx, cy, cr in [(-0.3, -0.2, 0.22), (0.25, 0.3, 0.16), (0.1, -0.45, 0.12)]:
        d.ellipse([X(mx + cx * mr) - cr * mr, my + cy * mr - cr * mr, X(mx + cx * mr) + cr * mr, my + cy * mr + cr * mr], fill=(205, 200, 170))
    # the hill and the haunted house on it
    hill = [(0, h)] + [(x, h * (0.92 - 0.34 * math.exp(-((x - 0.15 * w) / (0.13 * w)) ** 2))) for x in range(0, w + 6, 6)] + [(w, h)]
    poly(hill, (8, 10, 14))
    bx, by, s = 0.1 * w, 0.58 * h, h * 0.012
    for pts in [[(0, 0), (0, -22), (10, -32), (20, -22), (20, 0)], [(20, 0), (20, -15), (38, -15), (38, 0)], [(26, -15), (26, -34), (31, -44), (36, -34), (36, -15)], [(4, -30), (4, -38), (7, -38), (7, -33)]]:
        poly([(bx + x * s, by + y * s) for x, y in pts], (8, 10, 14))
    for x, y in [(6, -16), (13, -16), (29, -27), (26, -8), (32, -8)]:
        d.rectangle([min(X(bx + x * s), X(bx + (x + 2.6) * s)), by + y * s, max(X(bx + x * s), X(bx + (x + 2.6) * s)), by + (y + 4) * s], fill=(255, 196, 60))
    # tombstones and crosses in the fog
    for i in range(9):
        x = (0.3 + 0.075 * i + random.uniform(-0.01, 0.01)) * w; tw = h * random.uniform(0.05, 0.075); th = h * random.uniform(0.12, 0.2); y0 = h * random.uniform(0.86, 0.98)
        c = (70, 82, 80) if i % 2 else (52, 62, 64)
        if i % 3 == 2:
            d.rectangle([X(x) - tw * 0.16, y0 - th * 1.2, X(x) + tw * 0.16, y0], fill=c); d.rectangle([X(x) - tw * 0.6, y0 - th * 0.95, X(x) + tw * 0.6, y0 - th * 0.75], fill=c)
        else:
            d.rounded_rectangle([X(x) - tw, y0 - th, X(x) + tw, y0 + 4], radius=int(tw * 0.9), fill=c); d.rectangle([X(x) - tw, y0 - th * 0.5, X(x) + tw, y0 + 4], fill=c)
    # the ghost: a pale green skull with a trailing shroud, toward the nose
    gx, gy, gr = 0.72 * w, 0.42 * h, 0.3 * h
    ghost = Image.new("L", (w, h), 0); g2 = ImageDraw.Draw(ghost)
    g2.ellipse([X(gx) - gr, gy - gr, X(gx) + gr, gy + gr * 0.9], fill=255)
    g2.rounded_rectangle([X(gx) - gr * 0.55, gy + gr * 0.3, X(gx) + gr * 0.55, gy + gr * 1.25], radius=int(gr * 0.2), fill=255)
    tail = [(gx - gr * 0.6, gy - gr * 0.7), (gx - gr * 3.4, gy - gr * 0.2), (gx - gr * 2.2, gy + gr * 0.2), (gx - gr * 3.0, gy + gr * 0.9), (gx - gr * 0.4, gy + gr * 0.8)]
    g2.polygon([(X(x), y) for x, y in tail], fill=150)
    ghost = ghost.filter(ImageFilter.GaussianBlur(K * 0.8))
    im = Image.composite(Image.new("RGB", (w, h), (196, 232, 190)), im, ghost)
    d = ImageDraw.Draw(im)
    for ex in (-0.42, 0.42):
        d.ellipse([X(gx + ex * gr) - gr * 0.26, gy - gr * 0.3, X(gx + ex * gr) + gr * 0.26, gy + gr * 0.22], fill=(6, 8, 6))
        d.ellipse([X(gx + ex * gr) - gr * 0.08, gy - gr * 0.1, X(gx + ex * gr) + gr * 0.08, gy + gr * 0.06], fill=(255, 40, 20))
    d.polygon([(X(gx) - gr * 0.1, gy + gr * 0.42), (X(gx), gy + gr * 0.2), (X(gx) + gr * 0.1, gy + gr * 0.42)], fill=(6, 8, 6))
    for k in range(-3, 4):
        d.line([(X(gx + k * gr * 0.14), gy + gr * 0.62), (X(gx + k * gr * 0.14), gy + gr * 1.2)], fill=(20, 30, 22), width=max(2, K // 2))
    d.line([(X(gx - gr * 0.5), gy + gr * 0.9), (X(gx + gr * 0.5), gy + gr * 0.9)], fill=(20, 30, 22), width=max(2, K // 2))
    # green flames off the nose
    fl = Image.new("L", (w, h), 0); f2 = ImageDraw.Draw(fl)
    for i in range(11):
        y = h * (0.06 + 0.088 * i); ln = w * random.uniform(0.1, 0.24); th = h * random.uniform(0.05, 0.085)
        f2.polygon([(X(w), y - th), (X(w - ln * 0.5), y - th * 0.9), (X(w - ln), y + th * random.uniform(-0.8, 0.8)), (X(w - ln * 0.55), y + th * 0.5), (X(w), y + th)], fill=255)
    f2.rectangle([min(X(w), X(w * 0.955)), 0, max(X(w), X(w * 0.955)), h], fill=255)
    im = Image.composite(Image.new("RGB", (w, h), (70, 230, 40)), im, fl.filter(ImageFilter.GaussianBlur(K * 0.5)))
    core = fl.filter(ImageFilter.MinFilter(K * 2 + 1)).filter(ImageFilter.GaussianBlur(K * 0.6))
    im = Image.composite(Image.new("RGB", (w, h), (215, 255, 120)), im, core)
    # the name, red letters with a dark edge and drips
    font = ImageFont.truetype(FONT, int(h * 0.36))
    for txt, cx, cy in [("GRAVE", 0.385, 0.27), ("DIGGER", 0.47, 0.63)]:
        tw = d.textlength(txt, font=font); x0 = (cx * w if nose_right else w - cx * w) - tw / 2; y0 = cy * h - h * 0.2
        lay = Image.new("L", (w, h), 0); l2 = ImageDraw.Draw(lay); l2.text((x0, y0), txt, font=font, fill=255, stroke_width=K, stroke_fill=255)
        im = Image.composite(Image.new("RGB", (w, h), (10, 4, 6)), im, lay)
        d = ImageDraw.Draw(im); d.text((x0, y0), txt, font=font, fill=(232, 22, 26))
        bb = d.textbbox((x0, y0), txt, font=font)
        for i in range(9):
            x = bb[0] + (i + 0.5) / 9 * (bb[2] - bb[0]) + random.uniform(-6, 6); ln = h * random.uniform(0.03, 0.11)
            d.rounded_rectangle([x - K * 0.45, bb[3] - K, x + K * 0.45, bb[3] + ln], radius=K // 2, fill=(232, 22, 26))
    from PIL import ImageEnhance
    im = ImageEnhance.Brightness(im).enhance(1.25)                # it sits in the shadow of its own tyres most of the time
    return im.resize((W, H), Image.LANCZOS)

out = {"w": W, "h": H}
for name, nr in (("R", True), ("L", False)):
    im = side(nr); out[name] = base64.b64encode(im.tobytes()).decode(); im.resize((W * 4, H * 4), Image.NEAREST).save("/tmp/w/gd-art-" + name + ".png")
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "gravedigger-art.json"), "w"))
print("wrote", W, H)
