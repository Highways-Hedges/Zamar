#!/usr/bin/env python3
"""
Makes Zamar's free starter pack: still backgrounds and seamless motion loops.

Everything here is drawn from maths (gradients, soft circles, noise), so the
pack is Zamar's own work with no third-party pictures and no licence questions.
The files land in resources/starter and electron-builder copies them into the
installer. The list of files and their names lives in src/shared/v2/starter.ts.

Needs Python 3 with numpy and Pillow, and ffmpeg (with libx264) on the PATH.

    python3 scripts/make-starter-pack.py            make everything
    python3 scripts/make-starter-pack.py stills     only the pictures
    python3 scripts/make-starter-pack.py motion     only the videos
    python3 scripts/make-starter-pack.py <id> ...   only these files

The results are the same every run (fixed random seeds).

Motion loops are perfectly periodic: every movement repeats a whole number of
times in the loop's length, and frame N would equal frame 0, so the video loops
with no jump. Videos are drawn at half size and scaled up by ffmpeg: they are
soft by design, and this keeps the script quick.
"""

import os
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'resources', 'starter')
W, H = 1920, 1080
TAU = np.pi * 2


# ---------------------------------------------------------------- helpers

def hexc(s):
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x / w, y / h  # 0..1 across, 0..1 down


def linear(w, h, stops, angle=90):
    """Gradient through colour stops [(pos, '#hex')], angle in degrees (90 = top to bottom)."""
    x, y = grid(w, h)
    a = np.deg2rad(angle)
    t = (x - 0.5) * np.cos(a) * (w / h) + (y - 0.5) * np.sin(a)
    t = (t - t.min()) / (t.max() - t.min())
    return ramp(t, stops)


def ramp(t, stops):
    out = np.zeros(t.shape + (3,), dtype=np.float32)
    pos = [p for p, _ in stops]
    cols = [hexc(c) for _, c in stops]
    for ch in range(3):
        out[..., ch] = np.interp(t, pos, [c[ch] for c in cols])
    return out


def glow(img, cx, cy, r, colour, strength=1.0):
    """Add a soft round light. cx, cy, r are shares of the width (r) and of width/height (cx, cy)."""
    h, w = img.shape[:2]
    x, y = grid(w, h)
    d2 = ((x - cx) * w / h) ** 2 + (y - cy) ** 2
    img += hexc(colour) * (strength * np.exp(-d2 / (r * r)))[..., None]
    return img


def value_noise(w, h, cells_x, cells_y, rng, smooth=Image.BICUBIC):
    small = rng.random((cells_y, cells_x)).astype(np.float32)
    im = Image.fromarray((small * 255).astype(np.uint8), 'L').resize((w, h), smooth)
    return np.asarray(im, dtype=np.float32) / 255


def fbm(w, h, rng, base=4, octaves=5):
    total = np.zeros((h, w), dtype=np.float32)
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        c = base * (2 ** o)
        total += amp * value_noise(w, h, max(2, int(c * w / h)), max(2, c), rng)
        norm += amp
        amp *= 0.5
    return total / norm


def vignette(img, strength=0.45, power=2.2):
    h, w = img.shape[:2]
    x, y = grid(w, h)
    d = np.sqrt(((x - 0.5) * 1.2) ** 2 + ((y - 0.5) * 1.0) ** 2) / 0.78
    img *= (1 - strength * np.clip(d, 0, 1) ** power)[..., None]
    return img


def grain(img, rng, amount=0.012):
    """Fine grain stops smooth gradients from showing bands on projectors."""
    img += rng.normal(0, amount, img.shape[:2]).astype(np.float32)[..., None]
    return img


def disc(img, cx, cy, r, colour, alpha, feather=0.25, ring=0.25):
    """A bokeh circle: soft edge and a slightly brighter rim, added as light. Pixel units."""
    h, w = img.shape[:2]
    x0, x1 = int(max(0, cx - r - 2)), int(min(w, cx + r + 3))
    y0, y1 = int(max(0, cy - r - 2)), int(min(h, cy + r + 3))
    if x0 >= x1 or y0 >= y1:
        return
    y, x = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r
    edge = np.clip((1 - d) / feather, 0, 1)
    rim = 1 + ring * np.clip(1 - np.abs(d - 0.88) / 0.12, 0, 1)
    img[y0:y1, x0:x1] += (hexc(colour) if isinstance(colour, str) else colour) * (alpha * edge * rim)[..., None]


def _box(a, r, axis):
    """Moving average of width 2r+1 along an axis, edges held."""
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(img, radius):
    """Close to a Gaussian blur: three box blurs each way."""
    r = max(1, int(round(radius * 0.9)))
    out = img
    for _ in range(3):
        out = _box(_box(out, r, 0), r, 1)
    return out


def save_jpg(img, name, quality=84):
    arr = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    path = os.path.join(OUT, name + '.jpg')
    Image.fromarray(arr, 'RGB').save(path, 'JPEG', quality=quality, optimize=True, progressive=True, subsampling=0)
    print(f'{name}.jpg  {os.path.getsize(path) // 1024} KB  mean {arr.mean() / 255:.2f}')


# ---------------------------------------------------------------- stills

def still_gradient(name, stops, angle, glows, seed):
    rng = np.random.default_rng(seed)
    img = linear(W, H, stops, angle)
    for g in glows:
        glow(img, *g)
    img = vignette(img, 0.35)
    img = grain(img, rng, 0.014)
    save_jpg(img, name)


def still_light_leak(seed=11):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#1a0f1c'), (1, '#0d0a14')], 70)
    glow(img, -0.05, 0.05, 0.55, '#ff8a3d', 0.55)
    glow(img, 0.15, -0.1, 0.35, '#ffc070', 0.35)
    glow(img, 1.08, 0.95, 0.6, '#d9466f', 0.45)
    glow(img, 0.95, 1.1, 0.3, '#ff9a6a', 0.25)
    n = fbm(W, H, rng, 2, 4)
    img *= (0.85 + 0.3 * n)[..., None]
    img = vignette(img, 0.3)
    img = grain(img, rng, 0.016)
    save_jpg(img, 'light-leak')


def still_bokeh(name, stops, colours, seed, count=70):
    rng = np.random.default_rng(seed)
    img = linear(W, H, stops, 100)
    layer = np.zeros_like(img)
    for _ in range(count):
        r = rng.uniform(25, 120)
        disc(layer, rng.uniform(-50, W + 50), rng.uniform(-50, H + 50), r, colours[rng.integers(len(colours))], rng.uniform(0.06, 0.22) * (60 / r) ** 0.3)
    layer = blur(layer, 3)
    img += layer
    img = vignette(img, 0.4)
    img = grain(img, rng, 0.012)
    save_jpg(img, name)


def still_rays(seed=21):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#16324f'), (0.6, '#0b1a2e'), (1, '#060c18')], 90)
    x, y = grid(W, H)
    sx, sy = 0.62, -0.25
    ang = np.arctan2((y - sy), (x - sx) * W / H)
    # 1D noise over the angle, so rays fan out from above the top edge.
    steps = 900
    noise = np.convolve(rng.random(steps), np.ones(9) / 9, mode='same')
    noise = (noise - noise.min()) / (noise.max() - noise.min())
    idx = ((ang - ang.min()) / (ang.max() - ang.min()) * (steps - 1)).astype(int)
    rays = noise[idx] ** 3
    dist = np.sqrt(((x - sx) * W / H) ** 2 + (y - sy) ** 2)
    fall = np.exp(-((dist - 0.25) / 0.9) ** 2)
    img += hexc('#cfe6ff') * (0.32 * rays * fall)[..., None]
    glow(img, sx, 0.0, 0.35, '#e8f3ff', 0.25)
    img = vignette(img, 0.35)
    img = grain(img, rng, 0.013)
    save_jpg(img, 'light-rays')


def still_linen(seed=31):
    rng = np.random.default_rng(seed)
    img = np.ones((H, W, 3), dtype=np.float32) * hexc('#352e27')
    # Short threads both ways: noise stretched along rows, and along columns.
    across = value_noise(W, H, W // 6, H, rng, Image.BILINEAR) - 0.5
    down = value_noise(W, H, W, H // 6, rng, Image.BILINEAR) - 0.5
    weave = 0.035 * across + 0.035 * down + 0.012 * rng.normal(0, 1, (H, W)).astype(np.float32)
    slub = fbm(W, H, rng, 5, 4) - 0.5
    img += (weave + 0.05 * slub)[..., None]
    glow(img, 0.5, 0.42, 0.7, '#5e5040', 0.22)
    img = vignette(img, 0.5)
    save_jpg(img, 'linen', 80)


def still_night(seed=41):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#03060f'), (0.7, '#0a1430'), (1, '#1a2550')], 90)
    x, y = grid(W, H)
    band = np.exp(-(((y - 0.55) - (x - 0.5) * 0.45) / 0.18) ** 2)
    haze = fbm(W, H, rng, 3, 5)
    img += hexc('#6c7fb8') * (0.18 * band * haze)[..., None]
    stars = np.zeros((H, W), dtype=np.float32)
    n = 1400
    sx = rng.integers(0, W, n)
    sy = rng.integers(0, H, n)
    b = rng.power(6, n) * 0.25 + rng.random(n) ** 8 * 0.9
    np.add.at(stars, (sy, sx), b)
    st = blur(np.repeat(stars[..., None], 3, 2), 0.9) * 5
    tint = np.where(rng.random((H, W, 1)) > 0.5, hexc('#ffffff'), hexc('#dfe8ff'))
    img += st * tint
    img = vignette(img, 0.3)
    img = grain(img, rng, 0.008)
    save_jpg(img, 'night-sky')


def still_sunrise(seed=51):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#0d1230'), (0.45, '#2b1f4a'), (0.72, '#7a3b52'), (0.88, '#c9674a'), (1, '#e89a5a')], 90)
    glow(img, 0.5, 1.05, 0.34, '#ffd08a', 0.4)
    glow(img, 0.5, 1.0, 0.9, '#ff9a5a', 0.15)
    x, y = grid(W, H)
    clouds = fbm(W, H, rng, 3, 5)
    streak = np.exp(-((y - 0.78) / 0.12) ** 2)
    img += hexc('#ffb88a') * (0.12 * streak * np.clip(clouds - 0.45, 0, 1) * 3)[..., None]
    img = vignette(img, 0.25)
    img = grain(img, rng, 0.013)
    save_jpg(img, 'sunrise')


def still_ripple(seed=61):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#073039'), (1, '#03141c')], 90)
    x, y = grid(W, H)
    # One drop, off to the side, with rings that fade as they spread.
    cx, cy = 0.28, 0.62
    d = np.sqrt(((x - cx) * W / H) ** 2 + ((y - cy) * 1.6) ** 2)
    h = np.sin(d * 38 - 1.2) * np.exp(-d / 0.55) * np.clip(d / 0.05, 0, 1)
    shade = np.clip(np.gradient(h, axis=0) * 140 + np.gradient(h, axis=1) * 40, -1, 1)
    img += hexc('#6fd0d8') * (0.07 * shade + 0.04 * h)[..., None]
    glow(img, 0.6, 0.3, 0.7, '#0f5a63', 0.3)
    img = vignette(img, 0.4)
    img = grain(img, rng, 0.012)
    save_jpg(img, 'water-ripple')


def still_silk(name, stops, colour, seed):
    rng = np.random.default_rng(seed)
    img = linear(W, H, stops, 120)
    x, y = grid(W, H)
    for i in range(5):
        f = rng.uniform(1.0, 2.2)
        ph = rng.uniform(0, TAU)
        amp = rng.uniform(0.08, 0.18)
        c = rng.uniform(0.3, 0.8)
        curve = c + amp * np.sin(x * TAU * f / 2 + ph) + 0.05 * np.sin(x * TAU * 1.7 + ph * 2)
        d = (y - curve) / rng.uniform(0.05, 0.12)
        band = np.exp(-d * d) * (0.5 + 0.5 * np.tanh(d * 3))
        img += hexc(colour) * (0.16 * band)[..., None]
    img = vignette(img, 0.35)
    img = grain(img, rng, 0.013)
    save_jpg(img, name)


def still_christmas(seed=71):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#3a0a12'), (0.6, '#22060b'), (1, '#0c1a12')], 110)
    layer = np.zeros_like(img)
    for _ in range(80):
        r = rng.uniform(18, 95)
        col = ['#ffcf6b', '#ffe3a3', '#e8a64a', '#ff7a6b'][rng.integers(4)]
        cx = rng.uniform(-40, W + 40)
        # Lights gather along the top and the sides, so the middle stays calm for the words.
        cy = rng.choice([rng.uniform(-40, H * 0.3), rng.uniform(H * 0.75, H + 40), rng.uniform(-40, H + 40)])
        if 0.3 * W < cx < 0.7 * W and 0.3 * H < cy < 0.7 * H:
            continue
        disc(layer, cx, cy, r, col, rng.uniform(0.08, 0.25))
    img += blur(layer, 3)
    sparks = np.zeros((H, W), dtype=np.float32)
    n = 260
    np.add.at(sparks, (rng.integers(0, H, n), rng.integers(0, W, n)), rng.random(n) * 4)
    img += blur(np.repeat(sparks[..., None], 3, 2), 1.2) * hexc('#fff3d6')
    img = vignette(img, 0.4)
    img = grain(img, rng, 0.012)
    save_jpg(img, 'christmas-lights')


def still_spring(seed=81):
    rng = np.random.default_rng(seed)
    img = linear(W, H, [(0, '#183a35'), (0.55, '#24453a'), (1, '#5b5a34')], 100)
    glow(img, 0.85, 0.1, 0.5, '#ffe3a0', 0.35)
    glow(img, 0.9, 0.0, 0.2, '#fff4d0', 0.25)
    layer = np.zeros_like(img)
    for _ in range(60):
        r = rng.uniform(15, 80)
        col = ['#ffd6e0', '#fff6e8', '#f7c7d4', '#e8f5c8'][rng.integers(4)]
        cx = rng.uniform(-40, W + 40)
        cy = rng.uniform(-40, H + 40)
        if 0.25 * W < cx < 0.75 * W and 0.25 * H < cy < 0.75 * H:
            continue
        disc(layer, cx, cy, r, col, rng.uniform(0.05, 0.16))
    img += blur(layer, 4)
    img = vignette(img, 0.4)
    img = grain(img, rng, 0.012)
    save_jpg(img, 'spring-morning')


STILLS = {
    'calm-blue': lambda: still_gradient('calm-blue', [(0, '#0f3b5c'), (0.55, '#0b2540'), (1, '#071526')], 65, [(0.25, 0.2, 0.5, '#2f7fa8', 0.25)], 1),
    'evening-purple': lambda: still_gradient('evening-purple', [(0, '#3a1d52'), (0.6, '#24123a'), (1, '#120a22')], 60, [(0.8, 0.25, 0.45, '#8a4fb0', 0.25)], 2),
    'warm-amber': lambda: still_gradient('warm-amber', [(0, '#5a2e12'), (0.5, '#3a1c0e'), (1, '#1c0d08')], 115, [(0.2, 0.8, 0.5, '#c4662a', 0.3)], 3),
    'deep-green': lambda: still_gradient('deep-green', [(0, '#0f3b30'), (0.6, '#0b2a22'), (1, '#061611')], 75, [(0.7, 0.2, 0.5, '#2d7a5f', 0.22)], 4),
    'soft-charcoal': lambda: still_gradient('soft-charcoal', [(0, '#2c3038'), (0.6, '#1c1f25'), (1, '#0f1114')], 90, [(0.5, 0.35, 0.6, '#4a505c', 0.2)], 5),
    'light-leak': still_light_leak,
    'bokeh-blue': lambda: still_bokeh('bokeh-blue', [(0, '#0a1f3a'), (1, '#050d1c')], ['#5aa9ff', '#8fd0ff', '#3f7fd9', '#b8e1ff'], 6),
    'bokeh-gold': lambda: still_bokeh('bokeh-gold', [(0, '#2a1a0c'), (1, '#120b06')], ['#ffc46b', '#ffdf9e', '#e89a3a', '#fff0c8'], 7),
    'light-rays': still_rays,
    'linen': still_linen,
    'night-sky': still_night,
    'sunrise': still_sunrise,
    'water-ripple': still_ripple,
    'flowing-silk': lambda: still_silk('flowing-silk', [(0, '#1c2448'), (1, '#0c1024')], '#7c8fe0', 8),
    'christmas-lights': still_christmas,
    'spring-morning': still_spring,
}


# ---------------------------------------------------------------- motion

VW, VH = 960, 540  # drawn at half size, scaled to 1920x1080 by ffmpeg
FPS = 30


def encode(name, seconds, draw, crf=24):
    n = seconds * FPS
    path = os.path.join(OUT, name + '.mp4')
    cmd = [
        'ffmpeg', '-y', '-loglevel', 'error',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{VW}x{VH}', '-r', str(FPS), '-i', '-',
        '-vf', 'scale=1920:1080:flags=lanczos,noise=alls=3:allf=t,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-level', '4.1', '-crf', str(crf),
        '-g', str(FPS * 2), '-movflags', '+faststart', '-an', path,
    ]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        frame = draw(i / n)  # phase 0..1; phase 1 would equal phase 0
        p.stdin.write((np.clip(frame, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
    p.stdin.close()
    if p.wait() != 0:
        raise SystemExit(f'ffmpeg failed for {name}')
    print(f'{name}.mp4  {os.path.getsize(path) // 1024} KB  {seconds}s')


def wrap_disc(img, cx, cy, r, colour, alpha):
    """Draw a circle and its copies across the edges, so drifting circles wrap without popping."""
    h, w = img.shape[:2]
    for dx in (-w, 0, w):
        for dy in (-h, 0, h):
            x, y = cx + dx, cy + dy
            if -r - 2 < x < w + r + 2 and -r - 2 < y < h + r + 2:
                disc(img, x, y, r, colour, alpha)


def motion_bokeh():
    rng = np.random.default_rng(101)
    base = linear(VW, VH, [(0, '#0a1f3a'), (1, '#050d1c')], 100)
    base = vignette(base, 0.4)
    cols = [hexc(c) for c in ['#5aa9ff', '#8fd0ff', '#ffc46b', '#b8e1ff']]
    circles = []
    for _ in range(36):
        r = rng.uniform(14, 60)
        # Whole number of trips across the screen per loop: back where it began at the end.
        laps_x = int(rng.choice([1, -1]))
        circles.append(dict(x=rng.uniform(0, VW), y=rng.uniform(0, VH), r=r, c=cols[rng.integers(4)], a=rng.uniform(0.06, 0.18),
                            lx=laps_x if r < 35 else 0, ly=-1 if r < 25 else 0,
                            wob=rng.uniform(5, 18), ph=rng.uniform(0, TAU), pulse=int(rng.integers(1, 3))))

    def draw(t):
        img = base.copy()
        for c in circles:
            x = (c['x'] + c['lx'] * VW * t + c['wob'] * np.sin(TAU * t + c['ph'])) % VW
            y = (c['y'] + c['ly'] * VH * t + c['wob'] * np.cos(TAU * t + c['ph'])) % VH
            a = c['a'] * (0.75 + 0.25 * np.sin(TAU * c['pulse'] * t + c['ph']))
            wrap_disc(img, x, y, c['r'], c['c'], a)
        return img
    encode('motion-bokeh', 20, draw)


def motion_gradient():
    x, y = grid(VW, VH)
    blobs = [('#3d1f6b', 0.55, 1, 0.0), ('#0f5a73', 0.5, 1, 2.1), ('#1b2f7a', 0.6, 2, 4.2), ('#6b2a5a', 0.45, 1, 1.0)]
    base = np.ones((VH, VW, 3), dtype=np.float32) * hexc('#0a0d1f')

    def draw(t):
        img = base.copy()
        for i, (col, r, k, ph) in enumerate(blobs):
            cx = 0.5 + 0.32 * np.cos(TAU * k * t + ph)
            cy = 0.5 + 0.28 * np.sin(TAU * t * (1 if i % 2 else -1) + ph * 1.3)
            d2 = ((x - cx) * VW / VH) ** 2 + (y - cy) ** 2
            img += hexc(col) * (0.5 * np.exp(-d2 / (r * r)))[..., None]
        return vignette(img, 0.35)
    encode('motion-gradient', 20, draw)


def motion_particles():
    rng = np.random.default_rng(103)
    base = linear(VW, VH, [(0, '#120c06'), (0.7, '#1e140a'), (1, '#2e1d0c')], 90)
    glow(base, 0.5, 1.1, 0.6, '#6b3e12', 0.35)
    base = vignette(base, 0.45)
    parts = []
    for _ in range(160):
        parts.append(dict(x=rng.uniform(0, VW), y=rng.uniform(0, VH), r=rng.uniform(1.2, 4.0), laps=int(rng.integers(1, 3)),
                          sway=rng.uniform(4, 16), ph=rng.uniform(0, TAU), k=int(rng.integers(1, 4)), a=rng.uniform(0.25, 0.8)))
    col = hexc('#ffd28a')

    def draw(t):
        layer = np.zeros((VH, VW, 3), dtype=np.float32)
        for p in parts:
            y = (p['y'] - p['laps'] * VH * t) % VH
            x = (p['x'] + p['sway'] * np.sin(TAU * p['k'] * t + p['ph'])) % VW
            a = p['a'] * (0.6 + 0.4 * np.sin(TAU * p['k'] * t * 2 + p['ph']))
            wrap_disc(layer, x, y, p['r'] * 2.2, col, a * 0.5)
        return base + layer
    encode('motion-particles', 15, draw)


def motion_waves():
    x, y = grid(VW, VH)
    base = linear(VW, VH, [(0, '#06222e'), (1, '#020b12')], 90)
    layers = [(0.45, 0.05, 1, 1, '#0f4a5c', 0.55), (0.6, 0.045, 2, -1, '#136074', 0.45), (0.72, 0.04, 1, 2, '#1a7488', 0.4), (0.84, 0.035, 3, -1, '#2a8fa0', 0.35)]

    def draw(t):
        img = base.copy()
        for (level, amp, f, speed, col, a) in layers:
            # speed is a whole number of wave periods per loop, so it lines up at the end.
            surface = level + amp * np.sin(TAU * (f * x * 1.5 + speed * t)) + amp * 0.4 * np.sin(TAU * (f * 2.3 * x - speed * 2 * t) + 1.0)
            body = 1 / (1 + np.exp(np.clip(-(y - surface) / 0.01, -60, 60)))
            crest = np.exp(-((y - surface) / 0.012) ** 2)
            img = img * (1 - body[..., None] * a) + hexc(col) * (body * a)[..., None] + hexc('#7fd3dc') * (0.12 * crest)[..., None]
        return vignette(img, 0.35)
    encode('motion-waves', 15, draw)


def motion_stars():
    rng = np.random.default_rng(105)
    # A sky twice as wide as the screen, panned across exactly once per loop.
    SW = VW * 2
    sky = linear(SW, VH, [(0, '#02040b'), (0.75, '#081230'), (1, '#121c44')], 90)
    xs, ys = grid(SW, VH)
    haze = fbm(SW, VH, rng, 3, 4)
    # Make the haze tile across the seam by blending with its mirror.
    ramp_x = np.minimum(xs, 1 - xs) * 2
    haze = haze * ramp_x + haze[:, ::-1] * (1 - ramp_x)
    band = np.exp(-(((ys - 0.5) - np.sin(xs * TAU) * 0.12) / 0.2) ** 2)
    sky += hexc('#5a6aa8') * (0.14 * band * haze)[..., None]
    n = 700
    stars = dict(x=rng.uniform(0, SW, n), y=rng.uniform(0, VH, n), b=rng.power(5, n) * 0.4 + rng.random(n) ** 10 * 0.8,
                 k=rng.integers(1, 4, n), ph=rng.uniform(0, TAU, n))

    def draw(t):
        off = int(round(t * SW)) % SW
        img = np.roll(sky, -off, axis=1)[:, :VW].copy()
        layer = np.zeros((VH, VW), dtype=np.float32)
        sx = (stars['x'] - t * SW) % SW
        vis = sx < VW
        tw = stars['b'] * (0.7 + 0.3 * np.sin(TAU * stars['k'] * t * 3 + stars['ph']))
        yy, xx = stars['y'][vis].astype(int), sx[vis].astype(int)
        np.add.at(layer, (yy, xx), tw[vis] * 2.2)
        # A soft halo on the neighbours so stars survive scaling up.
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            np.add.at(layer, ((yy + dy) % VH, (xx + dx) % VW), tw[vis] * 0.35)
        img += np.repeat(layer[..., None], 3, 2) * hexc('#f2f5ff')
        return vignette(img, 0.3)
    encode('motion-stars', 20, draw, crf=23)


MOTION = {
    'motion-bokeh': motion_bokeh,
    'motion-gradient': motion_gradient,
    'motion-particles': motion_particles,
    'motion-waves': motion_waves,
    'motion-stars': motion_stars,
}


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    args = sys.argv[1:] or ['stills', 'motion']
    jobs = []
    for a in args:
        if a == 'stills':
            jobs += list(STILLS.values())
        elif a == 'motion':
            jobs += list(MOTION.values())
        elif a in STILLS:
            jobs.append(STILLS[a])
        elif a in MOTION:
            jobs.append(MOTION[a])
        else:
            raise SystemExit(f'unknown: {a}')
    for job in jobs:
        job()
