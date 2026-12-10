"""Register the six painted whole-character sequences into the gameplay atlas.

Requires Pillow, NumPy and SciPy. Every output pose comes from a single drawing.
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument("champion", choices=["annalita","slayther"], default="annalita", nargs="?")
champion = parser.parse_args().champion
clips = {"idle": 6, "walk": 8, "hand": 12, "staff": 14, "stun": 10, "death": 8}
if champion == "slayther":
    clips = {"stance":8, "strike":12, "spin":14, "roar":10, "leap":14, "fall":8}
canvas_size = 320
foot_y = 286
tiles = []
for name, count in clips.items():
    pixels = np.array(Image.open(root / "art-source" / f"{champion}-full" / (name + ".png")))
    alpha = pixels[:, :, 3]
    labels, _ = ndimage.label(alpha > 230)
    sizes = np.bincount(labels.ravel())
    # Isolate complete figures by their opaque silhouettes. A falling or swinging
    # silhouette may cross the nominal grid line without belonging to its neighbor.
    ids = np.argsort(sizes[1:])[-count:] + 1
    slices = ndimage.find_objects(labels)
    def center(index):
        y, x = slices[index - 1]
        return ((x.start + x.stop) / 2, (y.start + y.stop) / 2)
    ids = sorted(ids, key=lambda i: center(i)[1])
    cols = count // 2
    ids = [i for start in (0, cols) for i in sorted(ids[start:start + cols], key=lambda i: center(i)[0])]
    core = np.where(np.isin(labels, ids), labels, 0)
    distance, nearest = ndimage.distance_transform_edt(core == 0, return_indices=True)
    owner = core[tuple(nearest)]
    # Remove the translucent studio haze but keep fine edges attached to the paint.
    matte = np.clip((alpha.astype(float) - (215 if name == "hand" else 34)) /
                    (36 if name == "hand" else 218), 0, 1)
    matte *= np.clip(1 - distance / (3 if name == "hand" else 6), 0, 1)
    first_y, _ = slices[ids[0] - 1]
    scale = 187 / (first_y.stop - first_y.start)
    for start in (0, cols):
        group = ids[start:start + cols]
        # The feet of successive painted figures share a baseline. Use the
        # sheet spacing to preserve lateral weight transfer within a row.
        centers = np.array([center(i)[0] for i in group])
        anchors = np.polyval(np.polyfit(np.arange(cols), centers, 1), np.arange(cols))
        for j, i in enumerate(group):
            y, x = slices[i - 1]
            l, r = max(0,x.start-6), min(pixels.shape[1],x.stop+6)
            t, b = max(0,y.start-6), min(pixels.shape[0],y.stop+6)
            rgba = pixels[t:b,l:r].copy()
            rgba[:,:,3] = np.uint8(255 * matte[t:b,l:r] * (owner[t:b,l:r] == i))
            art = Image.fromarray(rgba).resize((round((r-l)*scale), round((b-t)*scale)), Image.Resampling.LANCZOS)
            tile = Image.new("RGBA",(canvas_size,canvas_size))
            tile.paste(art,(round(160+(l-anchors[j])*scale),round(foot_y+(t-y.stop)*scale)))
            tiles.append(tile)
atlas = Image.new("RGBA",(8*canvas_size,((len(tiles)+7)//8)*canvas_size))
for i,tile in enumerate(tiles):
    atlas.paste(tile,((i%8)*canvas_size,(i//8)*canvas_size))
atlas.save(root.parent / f"assets/art/{champion}-actions.webp",lossless=True,method=4)
