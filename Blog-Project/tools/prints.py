"""Builds public/prints/*.webp from public-domain pictures on Wikimedia Commons.
Usage: python tools/prints.py <folder for the originals> [name ...]      needs pillow, numpy

Each print is a grey picture; the browser does the dithering. The whale also carries a map of the sea in its
green channel (red = tone), so only the water moves."""
import sys, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "public" / "prints"
# file on Commons, crop (left, top, right, bottom as fractions), tones that become black and white
PRINTS = {
    "whale":   ("Miyamoto-Musashi-Attacking-Giant-Whale-Utagawa-Kuniyoshi.png", None, (.10, .74)),
    "goya":    ("Francisco José de Goya y Lucientes - The sleep of reason produces monsters (No. 43), from Los Caprichos - Google Art Project.jpg", (.03, .22, .98, .97), (.40, .86)),
    "neurons": ("Neurons (Purkinje cells).jpg", (0, .25, 1, .85), (.22, .72)),
    "narcissus": ("Narcissus-Caravaggio (1594-96) edited.jpg", (0, .06, 1, .94), (.05, .50)),
    "chess":   ("Taby kyrka Death playing chess.jpg", (0, .2, 1, .8), (.20, .67)),
    "squid":   ("20000 squid Nautilus viewbay.jpg", (.02, .015, .98, .985), (.12, .85)),
    "cheetah": ("Cheetah in the shade DVIDS147321.jpg", (0, .1, 1, .95), (.22, .72)),
}

def original(name, folder):
    path = folder / f"{name}.png"
    if not path.exists():
        url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(PRINTS[name][0]) + "?width=1920"
        data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "image-lookup/1.0"}), timeout=30).read()
        path.write_bytes(data)
    return Image.open(path).convert("RGB")

def levels(img, low, high):
    a = np.asarray(img.convert("L"), np.float32) / 255
    return np.clip((a - low) / (high - low), 0, 1)

def build(name, folder):
    img, (_, crop, tones) = original(name, folder), PRINTS[name]
    if name == "whale":
        # three sheets with white gaps between them: put them edge to edge
        a = np.asarray(img)
        img = Image.fromarray(np.concatenate([a[:, 3:623], a[:, 645:1276], a[:, 1298:1917]], 1))
        rgb = np.asarray(img, np.int16)
        blue = Image.fromarray(((rgb[..., 2] - rgb[..., 0] > 14) * 255).astype("uint8"))
        # close the pale foam between the blue strokes, drop specks, then ease off towards the whale so it never bends
        sea = blue.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.MinFilter(23)).filter(ImageFilter.MaxFilter(7))
        # Musashi's blue clothes are not water, and they print darker so he reads as one figure
        man = Image.new("L", img.size, 0)
        ImageDraw.Draw(man).polygon([(884, 200), (938, 0), (1122, 0), (1122, 68), (1168, 262), (1075, 222), (930, 186)], fill=255)
        sea.paste(0, mask=man)
        sea = sea.filter(ImageFilter.GaussianBlur(5))
        tone = Image.fromarray((levels(img, *tones) * 255).astype("uint8"))
        tone.paste(Image.fromarray((levels(img, .30, .72) * 255).astype("uint8")), mask=man.filter(ImageFilter.GaussianBlur(3)))
        ImageDraw.Draw(tone).polygon([(1165, 0), (1480, 0), (1480, 236), (1300, 236), (1252, 214), (1165, 182)], fill=255)      # the signature and the story stood here; the blog's name does now
        Image.merge("RGB", (tone, sea, sea)).crop((0, 12, img.width, img.height)).save(OUT / "whale.webp", quality=88)
        return
    if crop:
        w, h = img.size
        img = img.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    if name == "chess":                            # the church's ornament on both sides fades into the plaster
        x = np.linspace(0, 1, img.width)
        keep = np.clip((x - .20) / .06, 0, 1) * np.clip((.80 - x) / .05, 0, 1)
        img = Image.fromarray((255 - (255 - np.asarray(img, np.float32)) * keep[None, :, None]).astype("uint8"))
    if name == "squid":                            # empty water on the left, so Nemo and the whole squid fit beside a title
        shade = np.clip(np.linspace(0, 1, img.width) / .3, 0, 1)[None, :, None]
        img = Image.fromarray((np.asarray(img, np.float32) * shade).astype("uint8"))
        wide = Image.new("RGB", (int(img.width * 1.42), img.height))
        wide.paste(img, (wide.width - img.width, 0))
        img = wide
    img.thumbnail((1400, 1400))
    Image.fromarray((levels(img, *tones) * 255).astype("uint8")).save(OUT / f"{name}.webp", quality=68)

if __name__ == "__main__":
    for n in sys.argv[2:] or PRINTS:
        build(n, Path(sys.argv[1]))
