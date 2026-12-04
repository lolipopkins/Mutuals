import sys
from PIL import Image, ImageDraw, ImageChops
out = sys.argv[1]
def render(size, pad):
    S = size * 4
    img = Image.new('RGB', (S, S), '#FBFAFE')
    r = S * (0.25 - pad); off = r * 0.52; cy = S / 2
    def mask(cx):
        m = Image.new('L', (S, S), 0)
        ImageDraw.Draw(m).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
        return m
    m1, m2 = mask(S / 2 - off), mask(S / 2 + off)
    img.paste('#5B4BF5', mask=m1); img.paste('#F2762E', mask=m2)
    img.paste('#D6338A', mask=ImageChops.multiply(m1, m2))
    return img.resize((size, size), Image.LANCZOS)
render(180, 0).save(f'{out}/apple-touch-icon.png')
render(192, 0).save(f'{out}/icon-192.png')
render(512, 0).save(f'{out}/icon-512.png')
render(512, 0.06).save(f'{out}/icon-maskable-512.png')
