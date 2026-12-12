"""Craft an original 896x1200 RGBA retro pixel-art portrait for the Magical Engineer (魔導技師)."""

from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CHAR_DIR = ROOT / "assets/characters"
OUT_PATH = CHAR_DIR / "engineer_legacy.png"
COMPARE_PATH = Path(
    r"C:\Users\user\.gemini\antigravity\brain\4d65b99c-55ca-4dde-9f9d-decd485487eb\scratch\engineer_compare.png"
)

# 448x600 logical canvas upscaled 2x NEAREST -> 896x1200 matches pixel fidelity of baldo/receptionist
W, H = 448, 600

OUTLINE = (34, 22, 16, 255)

SKIN = {
    "hi": (248, 212, 178, 255),
    "base": (235, 188, 150, 255),
    "mid": (211, 154, 114, 255),
    "dark": (176, 114, 80, 255),
    "deep": (132, 74, 52, 255),
    "rim": (252, 228, 198, 255),
}

HAIR = {
    "hi": (126, 88, 62, 255),
    "base": (78, 52, 38, 255),
    "dark": (48, 31, 22, 255),
    "deep": (32, 20, 15, 255),
    "grey_hi": (182, 174, 166, 255),
    "grey": (128, 120, 114, 255),
    "rim": (208, 150, 102, 255),
}

SHIRT = {
    "rim": (176, 206, 216, 255),
    "hi": (130, 166, 184, 255),
    "base": (90, 126, 146, 255),
    "mid": (66, 96, 114, 255),
    "dark": (44, 66, 80, 255),
}

APRON = {
    "rim": (214, 160, 108, 255),
    "hi": (166, 114, 72, 255),
    "base": (122, 78, 46, 255),
    "mid": (88, 54, 30, 255),
    "dark": (56, 33, 18, 255),
    "stitch": (216, 184, 134, 255),
}

BRASS = {
    "hi": (246, 224, 154, 255),
    "base": (204, 162, 90, 255),
    "dark": (140, 98, 46, 255),
}

LENS = {
    "hi": (232, 246, 252, 255),
    "base": (130, 174, 194, 255),
    "dark": (78, 114, 134, 255),
}


def spline_poly(pts, closed=True, steps=10):
    n = len(pts)
    out = []
    for i in range(n if closed else n - 1):
        p0 = np.array(pts[(i - 1) % n] if closed else pts[max(0, i - 1)], dtype=float)
        p1 = np.array(pts[i], dtype=float)
        p2 = np.array(pts[(i + 1) % n], dtype=float)
        p3 = np.array(pts[(i + 2) % n] if closed else pts[min(n - 1, i + 2)], dtype=float)
        for t in np.linspace(0, 1, steps, endpoint=False):
            t2, t3 = t * t, t * t * t
            pos = 0.5 * (
                (2 * p1)
                + (-p0 + p2) * t
                + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
            )
            out.append((pos[0], pos[1]))
    if not closed:
        out.append(tuple(pts[-1]))
    return out


def poly_mask(pts, smooth=True):
    m = Image.new("L", (W, H), 0)
    draw_pts = spline_poly(pts, closed=True, steps=10) if smooth else pts
    ImageDraw.Draw(m).polygon(draw_pts, fill=255)
    return np.array(m) > 0


def line_mask(pts, width=3, smooth=True):
    m = Image.new("L", (W, H), 0)
    draw_pts = spline_poly(pts, closed=False, steps=10) if smooth and len(pts) >= 3 else pts
    ImageDraw.Draw(m).line(draw_pts, fill=255, width=width, joint="curve")
    return np.array(m) > 0


def ellipse_mask(cx, cy, rx, ry):
    yy, xx = np.mgrid[0:H, 0:W]
    return (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2) <= 1.0


def paint(c, mask, col):
    c[mask] = col


def dither_paint(c, mask, col, mod=2):
    yy, xx = np.mgrid[0:H, 0:W]
    chk = ((xx // 2 + yy // 2) % mod) == 0
    c[mask & chk] = col


def build_engineer():
    c = np.zeros((H, W, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:H, 0:W]

    # 1. Grounded Shoulders & Rolled-Sleeve Slate-Blue Work Shirt (higher trapezius & wider shoulders)
    torso = poly_mask([
        (10, 599),
        (16, 470),
        (44, 374),
        (98, 330),
        (168, 314),
        (280, 314),
        (356, 334),
        (406, 382),
        (428, 480),
        (438, 599),
        (438, 620),
        (10, 620),
    ], smooth=True) & (yy < H)
    paint(c, torso, SHIRT["base"])

    # Left highlight + soft dither transition + right shadow
    paint(c, torso & ((xx < 146) & (yy < 465)), SHIRT["hi"])
    dither_paint(c, torso & (xx >= 146) & (xx < 176) & (yy < 475), SHIRT["hi"])
    paint(c, torso & ((xx > 282) | ((xx > 236) & (yy > 432))), SHIRT["mid"])
    dither_paint(c, torso & (xx > 258) & (xx <= 282), SHIRT["mid"])
    paint(c, torso & ((xx > 346) | ((xx < 64) & (yy > 510))), SHIRT["dark"])

    # Sleeve seams & folds
    paint(c, line_mask([(98, 354), (82, 434), (74, 599)], width=5), SHIRT["dark"])
    paint(c, line_mask([(352, 358), (368, 436), (376, 599)], width=5), SHIRT["dark"])
    paint(c, line_mask([(44, 468), (74, 492)], width=4), SHIRT["mid"])
    paint(c, line_mask([(370, 484), (412, 466)], width=4), SHIRT["dark"])

    # Golden sunset key-rim along left shoulder & arm
    pad_t = np.pad(torso, ((0, 0), (3, 0)), mode="constant", constant_values=False)[:, :-3]
    paint(c, torso & (~pad_t) & (yy >= 344) & (yy <= 585) & (xx < 140), SHIRT["rim"])

    # Open shirt collar V-neck & Tapered Strong Neck (collar sits cleanly at y=306..388)
    collar_open = poly_mask([(170, 306), (278, 306), (224, 392)], smooth=False)
    paint(c, collar_open, SKIN["base"])

    neck = poly_mask([
        (182, 248),
        (266, 248),
        (274, 338),
        (224, 384),
        (174, 338),
    ])
    paint(c, neck, SKIN["base"])
    chin_cast = neck & (ellipse_mask(224, 272, 52, 28) | (xx > 236))
    paint(c, chin_cast, SKIN["mid"])
    paint(c, neck & ellipse_mask(220, 264, 42, 20), SKIN["dark"])
    paint(c, line_mask([(186, 340), (214, 360)], width=3), SKIN["mid"])
    paint(c, line_mask([(262, 338), (236, 358)], width=3), SKIN["mid"])

    # Short cropped nape hair (tucked tightly behind ears so NO bob silhouette!)
    nape_hair = poly_mask([
        (134, 128),
        (304, 124),
        (312, 206),
        (288, 232),
        (146, 220),
    ])
    paint(c, nape_hair, HAIR["dark"])

    # Head silhouette: warm grounded 45-50 y.o. craftsman jaw
    head = poly_mask([
        (142, 124),
        (218, 90),
        (294, 112),
        (306, 172),
        (296, 226),
        (264, 268),
        (220, 286),
        (188, 284),
        (158, 256),
        (142, 212),
        (138, 166),
    ])
    paint(c, head, SKIN["base"])

    # Smooth skin plane modeling (no harsh chalk bars!)
    paint(c, head & ((xx > 260) | ((xx > 242) & (yy > 214)) | ((yy > 268) & (xx > 196))), SKIN["mid"])
    dither_paint(c, head & (xx > 246) & (xx <= 260), SKIN["mid"])
    paint(c, head & ((xx > 282) | ((yy > 276) & (xx > 214))), SKIN["dark"])
    paint(c, head & ellipse_mask(194, 130, 34, 12), SKIN["hi"])
    dither_paint(c, head & ellipse_mask(170, 210, 14, 7), SKIN["hi"])

    # Ear (right side in 3/4 view)
    ear = ellipse_mask(298, 198, 13, 23)
    paint(c, ear, SKIN["base"])
    paint(c, ear & (xx > 300), SKIN["mid"])
    paint(c, ear & ellipse_mask(298, 200, 6, 14), SKIN["dark"])
    paint(c, line_mask([(304, 182), (309, 198), (302, 216)], width=3), OUTLINE)

    # Very light subtle stubble stipple along jaw/chin (soft midtone only)
    stubble_zone = head & (
        ((yy >= 248) & (yy <= 282) & (xx >= 166) & (xx <= 272))
        | ((yy >= 224) & (yy <= 238) & (xx >= 186) & (xx <= 228))
    ) & (~ellipse_mask(208, 248, 20, 7))
    stubble_pts = stubble_zone & (((xx * 7 + yy * 13) % 11) == 0) & (((xx // 2 + yy // 2) % 2) == 0)
    paint(c, stubble_pts, SKIN["mid"])

    # Gentle expression lines (kind observant warmth)
    paint(c, line_mask([(178, 222), (172, 238)], width=2), SKIN["mid"])
    paint(c, line_mask([(238, 222), (244, 238)], width=2), SKIN["mid"])

    # 3. Expressive Kind Eyes, Tapered Brows, Nose & Calm Smile
    def draw_eye(cx, cy, rx, ry):
        paint(c, line_mask([(cx - rx - 3, cy - 7), (cx, cy - 10), (cx + rx + 2, cy - 7)], width=2), SKIN["mid"])
        sclera = ellipse_mask(cx, cy + 1, rx, ry)
        paint(c, sclera, (246, 238, 224, 255))
        paint(c, line_mask([(cx - rx - 2, cy - 2), (cx - 1, cy - 6), (cx + rx + 1, cy - 3)], width=4), OUTLINE)
        paint(c, line_mask([(cx - rx + 3, cy + ry + 1), (cx, cy + ry + 2), (cx + rx - 3, cy + ry + 1)], width=2), SKIN["mid"])
        ix = cx - 2
        iris = ellipse_mask(ix, cy + 1, 7.6, 8.2) & sclera
        paint(c, iris, (112, 68, 40, 255))
        paint(c, iris & (yy <= cy), (68, 38, 22, 255))
        paint(c, iris & (yy >= cy + 5), (156, 102, 62, 255))
        paint(c, ellipse_mask(ix, cy + 1, 3.6, 4.0) & iris, OUTLINE)
        paint(c, ellipse_mask(ix - 3, cy - 2, 2.3, 2.2), (255, 250, 242, 255))

    draw_eye(178, 180, 14, 9)
    draw_eye(240, 180, 15, 9)

    paint(c, line_mask([(159, 180), (154, 183)], width=2), SKIN["mid"])
    paint(c, line_mask([(258, 180), (264, 183)], width=2), SKIN["mid"])

    # Eyebrows
    paint(c, poly_mask([(156, 161), (184, 155), (197, 160), (193, 165), (158, 166)]), HAIR["dark"])
    paint(c, poly_mask([(221, 160), (241, 156), (264, 162), (262, 167), (221, 164)]), HAIR["dark"])

    # Grounded 3/4 Nose (slightly shorter & higher)
    paint(c, line_mask([(203, 174), (199, 200), (195, 217)], width=3), SKIN["mid"])
    paint(c, line_mask([(206, 180), (203, 212)], width=3), SKIN["hi"])
    paint(c, poly_mask([(194, 219), (209, 222), (213, 217), (206, 225), (192, 222)], smooth=False), SKIN["dark"])

    # Calm steady half-smile
    paint(c, line_mask([(188, 246), (209, 249), (230, 244)], width=3), SKIN["deep"])
    paint(c, line_mask([(196, 256), (219, 256)], width=4), SKIN["hi"])
    paint(c, line_mask([(202, 262), (215, 262)], width=2), SKIN["mid"])

    # Natural Swept Short Dark Brown Hair (lifted crown + subtle blended highlights, no blocky grey ear-patches)
    hair_crown = poly_mask([
        (134, 180),
        (124, 124),
        (146, 72),
        (188, 44),
        (238, 44),
        (288, 62),
        (316, 106),
        (316, 160),
        (304, 178),
        (294, 174),
        (284, 134),
        (262, 122),
        (244, 144),
        (230, 118),
        (208, 142),
        (192, 116),
        (170, 144),
        (152, 128),
        (144, 168),
        (144, 194),
        (136, 198),
    ])
    wisp1 = poly_mask([(168, 114), (156, 152), (176, 132)])
    wisp2 = poly_mask([(204, 108), (196, 148), (216, 126)])
    wisp3 = poly_mask([(248, 112), (256, 148), (266, 124)])
    wisp_top = poly_mask([(192, 48), (216, 36), (246, 46)])
    hair = hair_crown | wisp1 | wisp2 | wisp3 | wisp_top
    paint(c, hair, HAIR["base"])

    paint(c, hair & ((xx > 266) | (yy > 154)), HAIR["dark"])
    paint(c, hair & ellipse_mask(204, 74, 54, 16), HAIR["hi"])
    paint(c, hair & ellipse_mask(168, 96, 20, 10), HAIR["hi"])
    for sx in (162, 186, 218, 248, 276):
        paint(c, hair & line_mask([(sx, 66), (sx - 4, 128)], width=2), HAIR["dark"])

    # Subtle 2px salt-and-pepper strands woven cleanly inside temple hair
    paint(c, hair & line_mask([(137, 136), (141, 168)], width=2), HAIR["grey"])
    paint(c, hair & line_mask([(303, 132), (305, 164)], width=2), HAIR["grey"])

    # Golden left rim on hair
    pad_h = np.pad(hair, ((0, 0), (3, 0)), mode="constant", constant_values=False)[:, :-3]
    paint(c, hair & (~pad_h) & (xx < 200) & (yy < 166), HAIR["rim"])

    # Soft bang cast shadow on forehead
    paint(c, head & (~hair) & (yy <= 150) & (ellipse_mask(168, 136, 22, 16) | ellipse_mask(208, 132, 22, 15) | ellipse_mask(252, 134, 22, 16)), SKIN["mid"])

    # 5. Shirt Collar & Grounded Leather Craftsman's Apron (straight full-bottom extension!)
    col_l = poly_mask([(152, 314), (178, 304), (200, 376), (162, 370)])
    col_r = poly_mask([(294, 314), (270, 304), (248, 376), (286, 370)])
    paint(c, col_l, SHIRT["hi"])
    paint(c, col_r, SHIRT["base"])
    paint(c, line_mask([(176, 306), (200, 376), (162, 370)], width=3), SHIRT["dark"])
    paint(c, line_mask([(272, 306), (248, 376), (286, 370)], width=3), SHIRT["dark"])

    strap_l = poly_mask([(124, 336), (156, 324), (170, 466), (138, 466)])
    strap_r = poly_mask([(294, 324), (326, 336), (312, 466), (280, 466)])
    # Use straight unrounded edges down to bottom y=599
    bib = poly_mask([(134, 444), (316, 444), (336, 599), (118, 599)], smooth=False)
    apron = strap_l | strap_r | bib
    paint(c, apron, APRON["base"])

    paint(c, strap_l & (xx < 146), APRON["hi"])
    paint(c, strap_r & (xx > 304), APRON["mid"])
    paint(c, bib & ((xx > 266) | (yy > 544)), APRON["mid"])
    dither_paint(c, bib & (xx > 246) & (xx <= 266), APRON["mid"])
    paint(c, bib & ((xx > 296) | ((xx > 274) & (yy > 558))), APRON["dark"])
    paint(c, bib & (xx < 176) & (yy < 540), APRON["hi"])

    # Soft cloth/leather crease & clean golden seam highlight
    paint(c, line_mask([(142, 496), (242, 526)], width=5), APRON["mid"])
    paint(c, line_mask([(144, 492), (240, 521)], width=3), APRON["hi"])
    paint(c, bib & (yy >= 444) & (yy <= 450), APRON["dark"])
    paint(c, bib & (yy >= 451) & (yy <= 454), APRON["hi"])
    stitch = bib & ((yy == 459) | (xx == 132) | (xx == 316)) & ((xx + yy) % 6 < 2)
    paint(c, stitch, APRON["stitch"])

    # Brass buckles below goggles
    for bx in (138, 283):
        bo = (xx >= bx) & (xx <= bx + 26) & (yy >= 434) & (yy <= 458)
        bi = (xx >= bx + 6) & (xx <= bx + 20) & (yy >= 440) & (yy <= 452)
        paint(c, bo & (~bi), BRASS["base"])
        paint(c, bo & (~bi) & (yy <= 440), BRASS["hi"])
        paint(c, bo & (~bi) & (yy >= 452), BRASS["dark"])
        paint(c, (xx >= bx + 12) & (xx <= bx + 14) & (yy >= 438) & (yy <= 454), BRASS["hi"])

    # Pocket with brass caliper & drafting pencil
    caliper = poly_mask([(262, 466), (274, 466), (278, 502), (258, 502)], smooth=False)
    paint(c, caliper, BRASS["base"])
    paint(c, caliper & (xx <= 266), BRASS["hi"])
    paint(c, poly_mask([(284, 468), (291, 470), (288, 502), (281, 502)], smooth=False), APRON["stitch"])
    paint(c, poly_mask([(285, 460), (291, 462), (291, 470), (284, 468)], smooth=False), SKIN["dark"])

    pocket = poly_mask([(238, 494), (304, 494), (304, 566), (271, 578), (238, 566)], smooth=False)
    paint(c, pocket, APRON["mid"])
    paint(c, pocket & (yy <= 503), APRON["hi"])
    paint(c, pocket & ((xx <= 241) | (xx >= 301) | (yy >= 564)), APRON["dark"])
    paint(c, pocket & ((xx == 245) | (xx == 297)) & (yy % 6 < 2), APRON["stitch"])

    # 6. Brass Workshop Goggles Resting Around Neck
    paint(c, line_mask([(168, 342), (186, 396)], width=8), APRON["dark"])
    paint(c, line_mask([(280, 342), (262, 396)], width=8), APRON["dark"])
    paint(c, (xx >= 212) & (xx <= 238) & (yy >= 402) & (yy <= 412), APRON["dark"])
    paint(c, (xx >= 216) & (xx <= 234) & (yy >= 405) & (yy <= 408), BRASS["base"])

    for gcx, gcy in ((190, 412), (258, 412)):
        ro = ellipse_mask(gcx, gcy, 24, 22)
        ri = ellipse_mask(gcx, gcy, 16.5, 15)
        re = ellipse_mask(gcx, gcy, 26.5, 24.5) & (~ro)
        paint(c, re, OUTLINE)
        paint(c, ro & (~ri), BRASS["base"])
        paint(c, ro & (~ri) & (yy < gcy - 4), BRASS["hi"])
        paint(c, ro & (~ri) & (yy > gcy + 8), BRASS["dark"])
        paint(c, ri, LENS["base"])
        paint(c, ri & (yy > gcy + 5), LENS["dark"])
        glare = ri & (((xx - gcx) + (yy - gcy) >= -10) & ((xx - gcx) + (yy - gcy) <= -2))
        paint(c, glare, LENS["hi"])

    # Internal jawline & bib contour
    paint(c, line_mask([(158, 256), (188, 283), (220, 285), (264, 267), (295, 226)], width=3), OUTLINE)
    paint(c, line_mask([(134, 444), (118, 599)], width=3), OUTLINE)
    paint(c, line_mask([(316, 444), (336, 599)], width=3), OUTLINE)

    # Outer 2px crisp dark sepia outline around non-transparent silhouette
    alpha = c[..., 3] > 0
    a_im = Image.fromarray((alpha.astype(np.uint8) * 255), "L")
    dil = np.array(a_im.filter(ImageFilter.MaxFilter(5))) > 0
    border = dil & (~alpha)
    border[H - 2 :, :] = False
    c[border] = OUTLINE

    big = Image.fromarray(c, "RGBA").resize((896, 1200), Image.Resampling.NEAREST)
    return big


def save_compare_sheet(eng_img: Image.Image):
    baldo = Image.open(CHAR_DIR / "baldo.png").convert("RGBA")
    recep = Image.open(CHAR_DIR / "receptionist.png").convert("RGBA")
    cw, ch = 300, 400
    sheet = Image.new("RGBA", (cw * 3, ch * 2), (0, 0, 0, 255))
    parchment = Image.new("RGBA", (cw, ch), (232, 220, 194, 255))
    wood = Image.new("RGBA", (cw, ch), (72, 51, 37, 255))

    for i, im in enumerate((baldo, eng_img, recep)):
        thumb = im.resize((cw, ch), Image.Resampling.LANCZOS)
        t1 = parchment.copy()
        t1.alpha_composite(thumb)
        t2 = wood.copy()
        t2.alpha_composite(thumb)
        sheet.paste(t1, (i * cw, 0))
        sheet.paste(t2, (i * cw, ch))

    COMPARE_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(COMPARE_PATH, "PNG")
    print(f"Saved comparison preview: {COMPARE_PATH}")


def main():
    eng = build_engineer()
    save_compare_sheet(eng)
    if "--apply" in sys.argv:
        eng.save(OUT_PATH, "PNG", optimize=True)
        print(f"Saved RGBA portrait: {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
