"""Low-poly Type 1 Beetle with a rounded roof and separate wheel arches."""

import math

from city_scenes import box_part, frame


PAINT = (207, 42, 34)
GLASS = (54, 80, 93)
CHROME = (183, 191, 192)
RUBBER = (38, 40, 41)


def panel(mesh, vertices, inside, color, material=0):
    a, b, c = vertices[:3]
    ux, uy, uz = (b[i] - a[i] for i in range(3))
    vx, vy, vz = (c[i] - a[i] for i in range(3))
    normal = (uy*vz - uz*vy, uz*vx - ux*vz, ux*vy - uy*vx)
    length = math.hypot(*normal)
    if length < 1e-8:
        return
    if sum(n*(p-q) for n, p, q in zip(normal, a, inside)) < 0:
        normal = tuple(-n for n in normal)
        vertices = vertices[::-1]
    emit = mesh.tri if len(vertices) == 3 else mesh.quad
    emit(vertices, tuple(n/length for n in normal), color, material)


def round_part(mesh, place, radius, depth, color, material=0, sides=16):
    """place maps the outward axis and the two in-plane axes to the mesh."""
    rims = [
        [place(d, radius*math.sin(i*math.tau/sides), radius*math.cos(i*math.tau/sides))
         for i in range(sides)]
        for d in (-depth, 0)
    ]
    back, front = rims
    center = place(-depth/2, 0, 0)
    for i in range(sides):
        j = (i+1) % sides
        panel(mesh, [back[i], back[j], front[j], front[i]], center, color, material)
        panel(mesh, [place(0, 0, 0), front[i], front[j]], center, color, material)
        panel(mesh, [place(-depth, 0, 0), back[i], back[j]], center, color, material)


def body(mesh, at):
    # Longitudinal stations: distance, half-width, beltline, crown height.
    stations = (
        (-1.93, .23, .42, .47), (-1.83, .38, .52, .59), (-1.62, .50, .64, .75),
        (-1.39, .55, .74, .89), (-1.21, .56, .79, 1.08), (-.98, .58, .81, 1.29),
        (-.77, .59, .83, 1.43), (-.56, .60, .84, 1.515), (-.43, .60, .84, 1.54),
        (-.36, .60, .84, 1.55), (-.12, .61, .85, 1.56), (.17, .61, .85, 1.55),
        (.38, .60, .85, 1.51), (.52, .59, .84, 1.46), (.67, .57, .83, 1.30),
        (.83, .55, .82, 1.09), (.99, .53, .80, .89), (1.24, .49, .74, .82),
        (1.54, .41, .66, .74), (1.79, .33, .54, .62), (1.94, .18, .42, .49),
    )
    rings = []
    for v, w, belt, crown in stations:
        window_top = crown - .28*(crown-belt)
        section = (
            (-.72*w, .20), (.72*w, .20), (w, .365), (.995*w, belt-.053),
            (.93*w, belt), (.76*w, window_top), (.40*w, crown-.012),
            (-.40*w, crown-.012), (-.76*w, window_top), (-.93*w, belt),
            (-.995*w, belt-.053), (-w, .365),
        )
        rings.append([at(u, h, v) for u, h in section])
    for i, (rear, front) in enumerate(zip(rings, rings[1:])):
        lo, hi = stations[i][0], stations[i+1][0]
        side_glass = -1.21 <= lo < hi <= .67 and (lo, hi) != (-.43, -.36)
        end_glass = (-1.39 <= lo < hi <= -.98) or (.52 <= lo < hi <= .99)
        center = at(0, .39, (lo+hi)/2)
        for face, a in enumerate(rear):
            j = (face+1) % len(rear)
            glass = (side_glass and face in (4, 8)) or (end_glass and face in (5, 6, 7))
            panel(mesh, [a, rear[j], front[j], front[face]], center,
                  GLASS if glass else PAINT, 3 if glass else 2)
    for index in (0, -1):
        ring, v = rings[index], stations[index][0]
        for i, a in enumerate(ring):
            panel(mesh, [at(0, .35, v), a, ring[(i+1) % len(ring)]], at(0, .35, 0), PAINT, 2)


def fender(mesh, at, side, axle):
    # The outer edge follows the wheel opening; wider profiles bridge to the body.
    profiles = ((.785, .345, .362), (.804, .397, .425),
                (.735, .485, .525), (.60, .471, .565), (.43, .433, .588))
    ribs = [
        [at(side*u, .292+ry*math.sin(angle), axle+rv*math.cos(angle))
         for u, ry, rv in profiles]
        for angle in (i*math.pi/12 for i in range(13))
    ]
    for a, b in zip(ribs, ribs[1:]):
        for j in range(len(profiles)-1):
            panel(mesh, [a[j], b[j], b[j+1], a[j+1]], at(side*.58, .27, axle), PAINT, 2)


def bumper(mesh, at, end):
    sweep = ((-.66, 1.76), (-.54, 1.93), (-.29, 2.013), (.29, 2.013), (.54, 1.93), (.66, 1.76))
    shape = ((.316, -.027), (.338, .028), (.393, .028), (.411, -.027))
    rings = [[at(u, h, end*(v+d)) for h, d in shape] for u, v in sweep]
    for i, (left, right) in enumerate(zip(rings, rings[1:])):
        u = (sweep[i][0]+sweep[i+1][0])/2
        v = (sweep[i][1]+sweep[i+1][1])/2
        for j in range(len(shape)):
            k = (j+1) % len(shape)
            panel(mesh, [left[j], left[k], right[k], right[j]], at(u, .36, end*v), CHROME, 2)
    for index in (0, -1):
        panel(mesh, rings[index], at(0, .36, end*1.76), CHROME, 2)


def bake_beetle(mesh, x, z, heading, terrain):
    horizontal = frame(x, 0, z, heading)

    def at(u, h, v):
        px, _, pz = horizontal(u, 0, v)
        return (px, terrain.height(px, pz)+h, pz)

    body(mesh, at)
    for side in (-1, 1):
        for axle in (-1.20, 1.20):
            def wheel(d, h, v):
                return at(side*(.776+d), .292+h, axle+v)

            round_part(mesh, wheel, .290, .176, RUBBER)
            round_part(mesh, lambda d,h,v: wheel(d+.006,h,v), .174, .014, (157, 167, 170), 2)
            round_part(mesh, lambda d,h,v: wheel(d+.027,h,v), .108, .025, CHROME, 2)
            fender(mesh, at, side, axle)
        edge = sorted((side*.55, side*.735))
        box_part(mesh, at, *edge, .227, .271, .79, -.79, RUBBER)
        trim = sorted((side*.586, side*.609))
        box_part(mesh, at, *trim, .776, .793, .63, -.65, CHROME, 2)
        box_part(mesh, at, *trim, .867, .902, -.31, -.43, CHROME, 2)
        for end, length, height, tilt, radius, lens in (
            (1, 1.65, .585, .73, .122, (228, 223, 201)),
            (-1, 1.696, .49, .32, .076, (143, 37, 32)),
        ):
            def lamp(d, h, u):
                return at(side*.663+u, height+h, end*(length+d-tilt*h))

            round_part(mesh, lamp, radius+.014, .12, PAINT, 2)
            round_part(mesh, lambda d,h,u: lamp(d+.016,h,u), radius, .026, CHROME, 2)
            round_part(mesh, lambda d,h,u: lamp(d+.025,h,u), radius*.83, .020, lens, 2)
    for end in (-1, 1):
        bumper(mesh, at, end)
