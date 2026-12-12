from pathlib import Path
from collections import deque
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CHAR_DIR = ROOT / "assets/characters"
SCRATCH_PREVIEW = Path(
    r"C:\Users\user\.gemini\antigravity\brain\4d65b99c-55ca-4dde-9f9d-decd485487eb\scratch\portraits_alpha_check.png"
)


def fit_backdrop_model(rgb: np.ndarray):
    h, w, _ = rgb.shape
    ys, xs, vals = [], [], []
    for x in range(0, w, 4):
        for y in (2, 6, 12):
            ys.append(y / h)
            xs.append(x / w)
            vals.append(rgb[y, x])
    for y in range(0, h, 4):
        for x in (2, 6, w - 7, w - 3):
            ys.append(y / h)
            xs.append(x / w)
            vals.append(rgb[y, x])

    ys = np.array(ys)
    xs = np.array(xs)
    vals = np.array(vals, dtype=np.float32)
    A = np.column_stack([np.ones_like(xs), xs, ys, xs * xs, ys * ys, xs * ys])
    coeffs, _, _, _ = np.linalg.lstsq(A, vals, rcond=None)

    gy, gx = np.mgrid[0:h, 0:w].astype(np.float32)
    gx /= w
    gy /= h
    return (
        coeffs[0]
        + gx[..., None] * coeffs[1]
        + gy[..., None] * coeffs[2]
        + (gx * gx)[..., None] * coeffs[3]
        + (gy * gy)[..., None] * coeffs[4]
        + (gx * gy)[..., None] * coeffs[5]
    )


def compute_gradient(rgb: np.ndarray):
    gray = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    dx = np.zeros_like(gray)
    dy = np.zeros_like(gray)
    dx[:, 1:-1] = np.abs(gray[:, 2:] - gray[:, :-2]) * 0.5
    dy[1:-1, :] = np.abs(gray[2:, :] - gray[:-2, :]) * 0.5
    g = np.hypot(dx, dy)
    p = np.pad(g, 1, mode="edge")
    g_max = np.maximum.reduce([
        p[:-2, :-2], p[:-2, 1:-1], p[:-2, 2:],
        p[1:-1, :-2], p[1:-1, 1:-1], p[1:-1, 2:],
        p[2:, :-2], p[2:, 1:-1], p[2:, 2:],
    ])
    return g, g_max


def remove_backdrop(
    img: Image.Image,
    max_dist: float,
    max_grad: float,
    max_step: float,
    seed_bottom_sides: bool = True,
    max_side_seed_ratio: float = 1.0,
) -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.array(rgba)
    rgb = arr[..., :3].astype(np.float32)
    h, w, _ = rgb.shape

    bg_pred = fit_backdrop_model(rgb)
    dist = np.linalg.norm(rgb - bg_pred, axis=2)
    grad, grad_max = compute_gradient(rgb)

    can_fill = (dist <= max_dist) & (grad_max <= max_grad)

    is_bg = np.zeros((h, w), dtype=bool)
    q = deque()

    def seed(x, y):
        if 0 <= x < w and 0 <= y < h and not is_bg[y, x] and can_fill[y, x]:
            is_bg[y, x] = True
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        if seed_bottom_sides or x < int(w * 0.14) or x > int(w * 0.86):
            if seed_bottom_sides:
                seed(x, h - 1)
    max_y = int(h * max_side_seed_ratio)
    for y in range(max_y):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        cur_rgb = rgb[y, x]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not is_bg[ny, nx]:
                if can_fill[ny, nx]:
                    step = np.linalg.norm(rgb[ny, nx] - cur_rgb)
                    if step <= max_step:
                        is_bg[ny, nx] = True
                        q.append((nx, ny))

    # 1px 外周の背景寄りピクセルを吸収
    padded_bg = np.pad(is_bg, 1, mode="constant", constant_values=True)
    border1 = (
        padded_bg[:-2, 1:-1] | padded_bg[2:, 1:-1] | padded_bg[1:-1, :-2] | padded_bg[1:-1, 2:]
    ) & (~is_bg)
    is_bg = is_bg | (border1 & (dist <= max_dist * 0.85) & (grad <= max_grad * 1.4))

    alpha = np.where(is_bg, 0, 255).astype(np.uint8)

    # 背景隣接1pxをソフトフェザー化
    padded2 = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near_bg = (
        padded2[:-2, 1:-1] | padded2[2:, 1:-1] | padded2[1:-1, :-2] | padded2[1:-1, 2:]
    ) & (~is_bg)
    ys, xs = np.where(near_bg)
    for y, x in zip(ys, xs):
        d = dist[y, x]
        if d < max_dist:
            a = int(max(40, min(255, (d / max_dist) * 255.0)))
            alpha[y, x] = min(alpha[y, x], a)

    out = arr.copy()
    out[..., 3] = alpha
    return Image.fromarray(out, "RGBA")


def main():
    apply_write = "--apply" in sys.argv
    configs = [
        ("receptionist.png", 38.0, 7.5, 4.5, True, 1.0),
        ("baldo.png", 44.0, 9.5, 6.0, False, 0.56),
        ("mira.png", 26.0, 11.0, 12.0, True, 1.0),
        ("noah.png", 26.0, 11.0, 12.0, True, 1.0),
    ]
    results = []
    for name, md, mg, ms, sbs, msr in configs:
        p = CHAR_DIR / name
        src = Image.open(p)
        cut = remove_backdrop(src, md, mg, ms, sbs, msr)
        results.append((name, cut))
        if apply_write:
            cut.save(p, "PNG", optimize=True)
            print(f"Saved RGBA PNG: {p}")

    cell_w, cell_h = 300, 400
    sheet = Image.new("RGBA", (cell_w * len(results), cell_h * 2), (0, 0, 0, 255))
    parchment = Image.new("RGBA", (cell_w, cell_h), (232, 220, 194, 255))
    wood = Image.new("RGBA", (cell_w, cell_h), (92, 67, 49, 255))

    for i, (_, cut) in enumerate(results):
        thumb = cut.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        top_tile = parchment.copy()
        top_tile.alpha_composite(thumb)
        bot_tile = wood.copy()
        bot_tile.alpha_composite(thumb)
        sheet.paste(top_tile, (i * cell_w, 0))
        sheet.paste(bot_tile, (i * cell_w, cell_h))

    SCRATCH_PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SCRATCH_PREVIEW, "PNG")
    print(f"Preview saved: {SCRATCH_PREVIEW}")


if __name__ == "__main__":
    main()
