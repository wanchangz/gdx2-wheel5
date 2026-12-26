"""Local geometry of the outer blank folding turret. Units in metres, +Z faces the viewer."""

import math
from pathlib import Path
import numpy as np
from geometry import box, cylinder, tube, merge, rot_z, T
from glb import encode

ROOT = Path(__file__).resolve().parents[1]
COUNT = 8
PITCH = 360 / COUNT
START = 180
P = 0.330  # radial datum of the cassette
RIM = 0.450
HUB = RIM * 0.28
SHAFT = 0.045
SEG = 128
LOADED = (2, 3, 4)


def angle(station):
    """Number the fixed positions clockwise, looking from positive Z."""
    return (START - (station - 1) * PITCH) % 360


def sector(ri, ro, first, last, thickness, z):
    """Solid annular segment with the same edge tessellation as the cheek rings."""
    steps = round((last - first) * SEG / 360)
    vertices = []

    def quad(a, b, c, d):
        vertices.extend((a, b, c, a, c, d))

    def point(r, deg, sign):
        rad = math.radians(deg)
        return [r * math.cos(rad), r * math.sin(rad), z + sign * thickness / 2]

    pairs = []
    for a in np.linspace(first, last, steps + 1):
        pairs.append([point(ri, a, 1), point(ro, a, 1), point(ro, a, -1), point(ri, a, -1)])
    quad(*reversed(pairs[0]))
    quad(*pairs[-1])
    for left, right in zip(pairs, pairs[1:]):
        for i in range(4):
            j = (i + 1) % 4
            quad(left[i], left[j], right[j], right[i])
    return np.asarray(vertices)


def cheek(side):
    z = side * 0.055
    inner = P - 0.018
    outer = RIM - 0.045
    spokes = []
    for i in range(COUNT):
        mid = (i + 0.5) * PITCH
        spokes.append(sector(inner, outer, mid - 5.625, mid + 5.625, 0.014, z))
    return merge(tube(RIM, outer, 0.014, SEG, z),
                 tube(inner, HUB, 0.014, SEG, z), *spokes)


def cassette():
    """Two side walls butt against one seat. Feet reach the inner cheek faces."""
    return merge(
        *[box(0.082, 0.008, 0.080, P + 0.019, s * 0.026, 0) for s in (1, -1)],
        box(0.012, 0.060, 0.080, P - 0.028, 0, 0),
        *[box(0.012, 0.042, 0.008, P - 0.028, 0, s * 0.044) for s in (1, -1)],
    )


def make_parts():
    parts = []

    def add(code, role, vertices, finish, **metadata):
        suffix = "".join("-" + str(metadata[k]) for k in ("station", "side", "index") if k in metadata)
        parts.append((f"{code}-{role}{suffix}", vertices, finish,
                      dict(partId=code, role=role, **metadata)))

    add("E11", "shaft", cylinder(SHAFT, 0.400, 64), "alloy")
    add("E11", "hub", tube(HUB, SHAFT, 0.220, SEG), "steel")
    for side in (-1, 1):
        add("E11", "collar", tube((HUB + SHAFT) / 2, SHAFT, 0.012, 64, side * 0.116),
            "brass", side=side)
        add("E11", "end", tube(0.039, 0.018, 0.005, 64, side * 0.2025),
            "graphite", side=side)
        add("E12", "plate", cheek(side), "enamel", side=side)
        add("E12", "trim", tube(RIM, RIM - 0.003, 0.002, SEG, side * 0.063),
            "divider", side=side)
        screws = []
        for i in range(8):
            x = HUB + 0.013
            fastener = merge(cylinder(0.008, 0.002, 20, x, 0, side * 0.063),
                             cylinder(0.006, 0.006, 6, x, 0, side * 0.067))
            screws.append(rot_z(fastener, (i + 0.5) * PITCH))
        add("E12", "studs", merge(*screws), "brass", side=side)

    for n in range(1, COUNT + 1):
        a = angle(n)
        add("E12", "divider", rot_z(box(RIM * 0.55, 0.008, 0.096, RIM * 0.68), a - PITCH / 2),
            "divider", index=n)
        add("E39", "pocket", rot_z(cassette(), a), "alloy", station=n, angle=a)
        rivets = merge(*[cylinder(0.0035, 0.003, 12, P + x, s * 0.026, 0.0415)
                         for s in (1, -1) for x in (-0.008, 0.048)])
        add("E39", "caps", rot_z(rivets, a), "steel", station=n, angle=a)

        if n in LOADED:
            add("E40", "sample", rot_z(box(0.088, 0.023, 0.055, P + 0.022), a),
                "tool", station=n, angle=a)
            # The strip rests on the exposed axial face.
            add("E41", "strip", rot_z(box(0.009, 0.020, 0.0006, P + 0.049, 0, 0.0278), a),
                "paper", station=n, angle=a)

    bolts = merge(*[rot_z(cylinder(0.012, 0.009, 8, 0.420, 0, 0.0665), i * 36)
                    for i in range(10)])
    add("E30", "bolts", bolts, "steel", side=1)

    # Split the stationary guide axially to leave a channel for the tools.
    for side in (-1, 1):
        arc = sector(.470, .490, 20, 160, 0.010, side * 0.028)
        add("E48", "guide", arc, "steel", side=side)
    for i, a in enumerate((40, 90, 140), 1):
        edge = RIM + (.012 if i == 2 else .035)
        blade = merge(box(0.068, 0.017, 0.034, edge + 0.034),
                      box(0.017, 0.044, 0.040, edge + 0.0765),
                      cylinder(0.005, 0.003, 12, edge + 0.0765, 0, 0.0215))
        add("E13", "blade", rot_z(blade, a), "brass" if i == 2 else "tool", angle=a, index=i)

    return parts


if __name__ == "__main__":
    parts = make_parts()
    target = ROOT / "assets/wheel5.glb"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(encode(parts))
    print(f"{target.name} · {len(parts)} meshes · {sum(len(v)//3 for _, v, _, _ in parts)} triangles")
