# Optional helper: remove photo backgrounds in bulk.
# Setup once:  python3 -m venv .venv && .venv/bin/pip install "rembg[cpu]"
# Use:         .venv/bin/python tools/cutout.py isnet-general-use public/outfits/15-my-look photo.jpg=front
# (The first run downloads a ~180 MB model.)
import sys
from rembg import remove, new_session
from PIL import Image, ImageDraw, ImageFilter, ImageChops
sess = new_session(sys.argv[1]); out = sys.argv[2]
def fill_holes(a):
    m = a.point(lambda v: 255 if v>127 else 0)
    w,h = m.size; work = m.copy()
    for s in [(0,0),(w-1,0),(0,h-1),(w-1,h-1)]:
        if work.getpixel(s)==0: ImageDraw.floodfill(work, s, 128)
    holes = work.point(lambda v: 255 if v==0 else 0)
    return ImageChops.lighter(a, holes)
for spec in sys.argv[3:]:
    src, name = spec.split('=')
    im = Image.open(src).convert('RGB')
    r = remove(im, session=sess, post_process_mask=True)
    a = fill_holes(r.getchannel('A')); r.putalpha(a)
    r = r.crop(r.getbbox()); r.thumbnail((900,900))
    r.save(f'{out}/{name}.webp', quality=88); r.save(f'{out}/{name}.png'); print(name, r.size)
