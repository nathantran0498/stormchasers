"""Build a skinned glTF from the transparent front/back character turnarounds.

Usage: python tools/build-unit-model.py slayther turnaround.png assets/models/slayther.glb
Each scan section shares the same anatomical pivots between its two UV islands.
Distances and bone origins use a 100-unit neutral standing height.
"""

import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

hero, source, destination = sys.argv[1:]
# Image-relative heights of the shoulder, elbow, grip, hips and knee, from the ground.
# Widths are absolute lateral distances from the standing character's center.
profiles = {
    "melee": dict(y=[79, 63, 46, 47, 26], x=[13, 18, 22, 6, 8], head=85, arm_end=40, hip_cut=48),
    "caster": dict(y=[79, 63, 46, 47, 26], x=[12, 17, 21, 6, 7], head=85, arm_end=40, hip_cut=48),
    "slayther": dict(
        y=[81, 65, 49, 49, 29], x=[13, 17, 21.4, 7.3, 8], head=86, arm_end=44, hip_cut=53
    ),
    "annalita": dict(
        y=[80, 65, 50, 49, 27], x=[10, 14, 19, 5, 5.5], head=86, arm_end=44, hip_cut=51
    ),
    "reeva": dict(y=[80, 64, 50, 49, 26], x=[9.5, 14, 19, 5, 6], head=87, arm_end=43, hip_cut=52),
}
cfg = profiles[hero]
image = Image.open(source).convert("RGBA")
alpha = np.asarray(image)[:, :, 3]
width, height = image.size


class View:
    def __init__(self, left, right):
        self.left = left
        self.mask = alpha[:, left:right] > 100
        yy, xx = np.where(self.mask)
        self.top, self.bottom = np.quantile(yy, [0.0001, 0.9999])
        self.unit = (self.bottom - self.top) / 100
        foot = xx[yy > self.bottom - 0.035 * (self.bottom - self.top)]
        self.center = float((np.quantile(foot, 0.02) + np.quantile(foot, 0.98)) / 2)

    def row(self, y):
        return int(np.clip(round(self.bottom - y * self.unit), 0, height - 1))

    def sections(self, y):
        xs = (np.where(self.mask[self.row(y)])[0] - self.center) / self.unit
        if not len(xs):
            return {}
        xs = xs[::2]
        arm_cut = np.interp(
            y,
            [cfg["arm_end"], cfg["y"][2], cfg["y"][1], cfg["y"][0], cfg["y"][0] + 6],
            [
                cfg["x"][2] - 2.8,
                cfg["x"][2] - 2.4,
                cfg["x"][1] - 3.2,
                cfg["x"][0] - 3,
                cfg["x"][0] + 1,
            ],
        )
        hand = cfg["arm_end"] <= y <= cfg["y"][0] + 6
        selections = {}
        if hand:
            for sign, name in [(-1, "leftArm"), (1, "rightArm")]:
                candidates = xs[sign * xs >= arm_cut]
                if len(candidates):
                    selections[name] = candidates
            xs = xs[np.abs(xs) < arm_cut]
        if y < cfg["hip_cut"] + 0.85:
            selections.update(leftLeg=xs[xs < 0], rightLeg=xs[xs >= 0])
        if y > cfg["hip_cut"] - 1.65:
            selections["body"] = xs
        return {
            name: (float(v.min()), float(v.max())) for name, v in selections.items() if len(v) > 1
        }

    def uv(self, x, y):
        return (
            (self.left + self.center + x * self.unit) / width,
            (self.bottom - y * self.unit) / height,
        )


front, back = View(0, width // 2), View(width // 2, width)
# Skeleton and inverse bind transforms. Joint weights are continuous on either side of each hinge.
nodes = []
origins = []
parents = []


def bone(name, pos, parent=None):
    idx = len(nodes)
    origins.append(np.array(pos))
    parents.append(parent)
    offset = origins[-1] - (origins[parent] if parent is not None else 0)
    nodes.append(dict(name=name, translation=offset.tolist()))
    if parent is not None:
        nodes[parent].setdefault("children", []).append(idx)
    return idx


hip = bone("Hips", [0, cfg["y"][3], 0])
chest = bone("Chest", [0, 60, 0], hip)
head = bone("Head", [0, cfg["head"], 0], chest)
bone_groups = {}
for side, tag, part in [(-1, "L", "left"), (1, "R", "right")]:
    arm = bone("Arm" + tag, [side * cfg["x"][0], cfg["y"][0], 0], chest)
    elbow = bone("Elbow" + tag, [side * cfg["x"][1], cfg["y"][1], 0], arm)
    hand = bone("Hand" + tag, [side * cfg["x"][2], cfg["y"][2], 1], elbow)
    leg = bone("Leg" + tag, [side * cfg["x"][3], cfg["y"][3], 0], hip)
    knee = bone("Knee" + tag, [side * cfg["x"][4], cfg["y"][4], 0.3], leg)
    bone_groups[part + "Arm"] = [
        (cfg["y"][2], hand),
        (cfg["y"][1], elbow),
        (cfg["y"][0], arm),
        (110, chest),
    ]
    bone_groups[part + "Leg"] = [(cfg["y"][4], knee), (cfg["y"][3], leg), (110, hip)]
bone_groups["body"] = [(53, hip), (cfg["head"], chest), (110, head)]


def weights(name, y):
    pairs = bone_groups[name]
    for i, (level, idx) in enumerate(pairs[:-1]):
        if y < level + 3:
            mix = float(np.clip((y - level + 3) / 6, 0, 1))
            mix = mix * mix * (3 - 2 * mix)
            return [idx, pairs[i + 1][1], 0, 0], [1 - mix, mix, 0, 0]
    return [pairs[-1][1], 0, 0, 0], [1, 0, 0, 0]


xyz = []
uv = []
joints = []
weight = []
indices = []
is_minion = hero in ("melee", "caster")
layers = np.linspace(0.05, 99.95, 72 if is_minion else 181)
sections = [(front.sections(y), back.sections(y)) for y in layers]
for name in bone_groups:
    previous = None
    for y, (f, b) in zip(layers, sections):
        if name not in f:
            previous = None
            continue
        lo, hi = f[name]
        half = (hi - lo) / 2
        center = (hi + lo) / 2
        rear_name = name.replace("left", "RIGHT").replace("right", "left").replace("RIGHT", "right")
        blo, bhi = b.get(rear_name, (-hi, -lo))
        if half < 0.12:
            continue
        if name == "body":
            depth = np.interp(
                y, [50, 57, 68, 78, 84, 88, 93, 100], [5.8, 6.5, 6.7, 7.1, 4.9, 4.5, 5.4, 3.8]
            )
        elif "Arm" in name:
            depth = min(4.9, half * 1.03)
        else:
            depth = np.interp(y, [0, 4, 12, 28, 40, 51], [4.6, 5.6, 3, 3.9, 5.2, 5.6])
        depth = min(depth, max(0.2, half * 1.45))
        j, w = weights(name, y)
        base = len(xyz)
        steps = 12 if is_minion else 24
        for rear in [False, True]:
            for k in range(steps + 1):
                a = (-np.pi / 2 if not rear else np.pi / 2) + np.pi * k / steps
                u = np.sin(a)
                v = np.cos(a)
                x = center + u * half
                z = depth * v
                if name == "body" and not rear:
                    # Facial relief is anchored to the actual head center, not the cape width.
                    z += max(0, v) * (1.15 * np.exp(-((x / 1.65) ** 2) - ((y - 92) / 2.1) ** 2))
                if "Leg" in name:
                    z += np.exp(-(((y - 3.5) / 3.7) ** 2)) * 2.8
                # At shared arm/body boundaries and coat hems the cut approaches the body interior.
                xyz.append([x, y, z])
                view = back if rear else front
                tx = (blo + bhi) / 2 - u * (bhi - blo) / 2 if rear else x
                # Inset the silhouette by one texel to avoid a dark transparent seam.
                tx = np.clip(tx, (blo if rear else lo) + 0.09, (bhi if rear else hi) - 0.09)
                uv.append(view.uv(tx, y))
                joints.append(j)
                weight.append(w)
        if previous is None:
            # Close the underside of each shell with a triangle fan.
            for k in range(1, 2 * (steps + 1) - 1):
                indices.extend([base, base + k + 1, base + k])
        if previous is not None:
            for side in range(2):
                for k in range(steps):
                    a = previous + side * (steps + 1) + k
                    b0 = base + side * (steps + 1) + k
                    indices.extend([a, a + 1, b0, b0, a + 1, b0 + 1])
        previous = base
        next_index = np.searchsorted(layers, y) + 1
        if next_index == len(layers) or name not in sections[next_index][0]:
            for k in range(1, 2 * (steps + 1) - 1):
                indices.extend([base, base + k, base + k + 1])

xyz = np.asarray(xyz, dtype="<f4")
tri = np.asarray(indices).reshape(-1, 3)
normal = np.zeros_like(xyz)
cross = np.cross(xyz[tri[:, 1]] - xyz[tri[:, 0]], xyz[tri[:, 2]] - xyz[tri[:, 0]])
for c in range(3):
    np.add.at(normal, tri[:, c], cross)
normal /= np.maximum(1e-8, np.linalg.norm(normal, axis=1, keepdims=True))
blob = bytearray()
views = []
accessors = []


def addview(data):
    while len(blob) % 4:
        blob.append(0)
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
    blob.extend(data)
    return len(views) - 1


def attr(data, dtype, kind, typecode, bounds=False):
    a = np.ascontiguousarray(data, dtype=dtype)
    acc = dict(bufferView=addview(a.tobytes()), componentType=typecode, count=len(a), type=kind)
    if bounds:
        acc.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
    accessors.append(acc)
    return len(accessors) - 1


attrs = dict(
    POSITION=attr(xyz, "<f4", "VEC3", 5126, True),
    NORMAL=attr(normal, "<f4", "VEC3", 5126),
    TEXCOORD_0=attr(uv, "<f4", "VEC2", 5126),
    JOINTS_0=attr(joints, "u1", "VEC4", 5121),
    WEIGHTS_0=attr(weight, "<f4", "VEC4", 5126),
)
idx = attr(
    indices, "<u2" if len(xyz) < 65536 else "<u4", "SCALAR", 5123 if len(xyz) < 65536 else 5125
)
matrices = []
for origin in origins:
    m = np.eye(4)
    m[:3, 3] = -origin
    matrices.append(m.T.flatten())
ibm = attr(matrices, "<f4", "MAT4", 5126)
# Preserve the fine alpha-cut contours of hair, fingers and embroidered hems.
im = addview(Path(source).read_bytes())
# Build tangent-space microrelief from fine surface detail. Exclude silhouette edges
# and use color plus anatomical regions to separate skin, plate, leather and cloth.
rgb = np.asarray(image, dtype=np.float32)[:, :, :3] / 255
red, green, blue = rgb.transpose(2, 0, 1)
light = 0.2126 * red + 0.7152 * green + 0.0722 * blue
maximum = rgb.max(axis=2)
minimum = rgb.min(axis=2)
sat = (maximum - minimum) / np.maximum(maximum, 0.01)
covered = alpha > 230
head_zone = np.zeros_like(light)
for v, limit in [(front, width // 2), (back, width)]:
    row = (v.bottom - np.arange(height)) / v.unit
    col = np.abs((np.arange(limit - v.left) - v.center) / v.unit)
    head_zone[:, v.left : limit] = (row[:, None] > 84) & (col[None, :] < 6.9)
skin_tone = (red > blue * 1.19) & (red > green * 1.06) & (green > blue * 0.99)
skin_zone = np.where(head_zone > 0, 1.0, skin_tone * (red > 0.54)).astype(np.float32)
neutral = np.clip((0.42 - sat) * 3, 0, 1) * np.clip((light - 0.13) * 2.8, 0, 1)
gold = np.clip((red - blue) * 4 - 0.25, 0, 1) * np.clip((green - 0.2) * 3, 0, 1)
if hero == "annalita":
    metal = 0.48 * (blue > red * 1.3) + 0.32 * neutral
elif hero == "reeva":
    metal = 0.48 * gold + 0.14 * neutral
else:
    metal = 0.77 * neutral + 0.57 * gold
metal = np.clip(metal * (1 - skin_zone), 0, 0.84)
rough = np.clip(0.87 - 0.53 * metal - 0.13 * skin_zone, 0.28, 0.91)


def map_image(arr):
    stream = io.BytesIO()
    Image.fromarray((255 * np.clip(arr, 0, 1)).astype("uint8")).save(
        stream, "JPEG", quality=86, subsampling=0
    )
    return addview(stream.getvalue())


orm = map_image(np.stack([np.ones_like(metal), rough, metal], axis=2))
detail = gaussian_filter(light, 0.65) - gaussian_filter(light, 3)
dy, dx = np.gradient(detail)
safe = gaussian_filter(covered.astype("float32"), 2) > 0.99
strength = (1 - skin_zone * 0.60) * safe
normal_tex = np.stack([-dx * 2.8 * strength, dy * 2.8 * strength, np.ones_like(light)], axis=2)
normal_tex /= np.linalg.norm(normal_tex, axis=2, keepdims=True)
relief = map_image(normal_tex * 0.5 + 0.5)
skin = dict(inverseBindMatrices=ibm, joints=list(range(len(nodes))), skeleton=hip)
nodes.append(dict(name=hero.title(), mesh=0, skin=0))
doc = dict(
    asset=dict(version="2.0", generator="Stormchasers character modeller"),
    scene=0,
    scenes=[dict(nodes=[hip, len(nodes) - 1])],
    nodes=nodes,
    skins=[skin],
    meshes=[dict(primitives=[dict(attributes=attrs, indices=idx, material=0)])],
    materials=[
        dict(
            doubleSided=True,
            alphaMode="MASK",
            alphaCutoff=0.36,
            normalTexture=dict(index=2, scale=0.7),
            pbrMetallicRoughness=dict(
                baseColorTexture=dict(index=0),
                metallicRoughnessTexture=dict(index=1),
                metallicFactor=1,
                roughnessFactor=1,
            ),
        )
    ],
    textures=[dict(source=i) for i in range(3)],
    images=[
        dict(bufferView=v, mimeType=fmt)
        for v, fmt in [(im, "image/png"), (orm, "image/jpeg"), (relief, "image/jpeg")]
    ],
    buffers=[dict(byteLength=len(blob))],
    bufferViews=views,
    accessors=accessors,
)
js = json.dumps(doc, separators=(",", ":")).encode()
js += b" " * (-len(js) % 4)
blob.extend(b"\0" * (-len(blob) % 4))
Path(destination).write_bytes(
    struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(blob))
    + struct.pack("<I4s", len(js), b"JSON")
    + js
    + struct.pack("<I4s", len(blob), b"BIN\0")
    + blob
)
print(hero, len(xyz), "vertices,", len(indices) // 3, "triangles,", len(origins), "joints")
