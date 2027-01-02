"""Independent two-way shear at a slab and a column. Units: m, kN, MPa.

The control section is walked over the slab's plan: every shape a standard lets it take, closed round
the column or carried to an edge, and the shortest. Its centroid and its polar property are summed
over pieces of it. Nothing here reads the product.
"""
import math

PIECES = 4000

RULE = {
    'aci19': dict(phi=0.75, clause='22.6.4.1, 22.6.5.2, 8.4.4.2'),
    'aci08': dict(phi=0.75, clause='11.11.1.2, 11.11.2.1, 11.11.7.2'),
    'e060': dict(phi=0.85, clause='11.12.1.2, 11.12.2.1, 11.12.6.2'),
    'is456': dict(phi=1.0, clause='31.6.1, 31.6.2.2, 31.6.3.1'),
    'ts500': dict(phi=1.0, clause='8.3.1'),
    'ec2': dict(phi=1.0, clause='6.4.2'),
    'nbr': dict(phi=1.0, clause='19.5.2.1, 19.5.2.2, 19.5.3.1, 19.5.3.2'),
}


def sides(c1, c2, off, slab, to_x, to_y):
    """The straight control section, off from a column c1 by c2 at the origin, over the slab (x0, y0, x1, y1). to_x and to_y carry it to the slab's lower edges instead of closing it there."""
    x0 = slab[0] if to_x else -c1 / 2 - off
    y0 = slab[1] if to_y else -c2 / 2 - off
    x1, y1 = c1 / 2 + off, c2 / 2 + off
    out = [((x1, y0), (x1, y1)), ((x0, y1), (x1, y1))]
    if not to_x:
        out.append(((x0, y0), (x0, y1)))
    if not to_y:
        out.append(((x0, y0), (x1, y0)))
    return out


def length(segments):
    return sum(math.dist(a, b) for a, b in segments)


def critical(c1, c2, off, slab):
    """The shortest section that lies on the slab, and how many edges it runs out to."""
    options = []
    for to_x in (False, True):
        for to_y in (False, True):
            if (not to_x and slab[0] > -c1 / 2 - off) or (not to_y and slab[1] > -c2 / 2 - off):
                continue
            options.append((length(sides(c1, c2, off, slab, to_x, to_y)), to_x + to_y, to_x, to_y))
    bo, edges, to_x, to_y = min(options)
    return bo, edges, sides(c1, c2, off, slab, to_x, to_y)


def turned(points, degrees):
    """Points of the plan as a column turned counterclockwise by so many degrees sees them."""
    c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    return [(x * c + y * s, y * c - x * s) for x, y in points]


def corners(hole):
    x0, y0, x1, y1 = hole
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def hides(hole):
    """Whether a point is between the two straight lines from the column's centre tangent to a hole, on the hole's side. The hole is given by its corners and the centre is not in it."""
    turn = lambda a, b: a[0] * b[1] - a[1] * b[0]
    right = next(c for c in hole if all(turn(c, k) >= -1e-12 for k in hole))
    left = next(c for c in hole if all(turn(c, k) <= 1e-12 for k in hole))
    towards = (sum(c[0] for c in hole), sum(c[1] for c in hole))
    return (right, left), lambda p: turn(right, p) >= 0 and turn(left, p) <= 0 and p[0] * towards[0] + p[1] * towards[1] > 0


def beyond(segment, holes):
    """The pieces of a side no hole hides: the side cut where a tangent meets it, and each piece judged by its middle."""
    a, b = segment
    at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    shades, cuts = [hides(h) for h in holes], [0.0, 1.0]
    for tangents, _ in shades:
        for e in tangents:
            fa, fb = e[0] * a[1] - e[1] * a[0], e[0] * b[1] - e[1] * b[0]
            if fa * fb < 0:
                cuts.append(fa / (fa - fb))
    cuts.sort()
    return [(at(s), at(t)) for s, t in zip(cuts, cuts[1:]) if t - s > 1e-12 and not any(hidden(at((s + t) / 2)) for _, hidden in shades)]


def outline(shape, b, h, web, flange):
    """The corners of a section b wide and h deep round its box's centre; a circle as a polygon of many sides."""
    if shape == 'CHS':
        return [(b / 2 * math.cos(2 * math.pi * i / PIECES), b / 2 * math.sin(2 * math.pi * i / PIECES)) for i in range(PIECES)]
    x, y = b / 2, h / 2
    if shape == 'T':
        return [(-x, y), (x, y), (x, y - flange), (web / 2, y - flange), (web / 2, -y), (-web / 2, -y), (-web / 2, y - flange), (-x, y - flange)]
    if shape == 'L':
        return [(-x, y), (-x, -y), (x, -y), (x, -y + flange), (-x + web, -y + flange), (-x + web, y)]
    return [(-x, -y), (x, -y), (x, y), (-x, y)]


def round_it(points, off):
    """The shortest closed contour everywhere off from a section at least: a string round its corners, and a full turn at off."""
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def half(ps):
        out = []
        for p in ps:
            while len(out) > 1 and cross(out[-2], out[-1], p) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]
    ps = sorted(set(points))
    hull = half(ps) + half(ps[::-1])
    return sum(math.dist(a, b) for a, b in zip(hull, hull[1:] + hull[:1])) + 2 * math.pi * off


def rounded(c1, c2, off, slab):
    """The same with quarter circles at the corners, walked and cut by the slab's edge, or carried to it."""
    best = None
    for to_x in (False, True):
        for to_y in (False, True):
            if (not to_x and slab[0] > -c1 / 2 - off) or (not to_y and slab[1] > -c2 / 2 - off):
                continue
            x0 = slab[0] if to_x else -c1 / 2
            y0 = slab[1] if to_y else -c2 / 2
            u = (c2 / 2 - y0) + (c1 / 2 - x0) + math.pi * off / 2
            if not to_x:
                u += (c2 / 2 - y0) + math.pi * off / 2
            if not to_y:
                u += (c1 / 2 - x0) + math.pi * off / 2
            if not to_x and not to_y:
                u += math.pi * off / 2
            best = u if best is None else min(best, u)
    return best


def solve(rows):
    """The unknowns of a square system given as rows with their right-hand side last, by elimination."""
    rows, n = [list(r) for r in rows], len(rows)
    for k in range(n):
        top = max(range(k, n), key=lambda i: abs(rows[i][k]))
        rows[k], rows[top] = rows[top], rows[k]
        for i in range(n):
            if i != k:
                f = rows[i][k] / rows[k][k]
                rows[i] = [x - f * y for x, y in zip(rows[i], rows[k])]
    return [rows[k][n] / rows[k][k] for k in range(n)]


def eccentric_stress(segments, d, v, ex, ey, whole=None):
    """The largest stress at the ends of the section's sides, MPa, of v acting at (ex, ey) from the column's centre.

    The stress is a plane over the fibres of the section's faces, and its three unknowns come from equilibrium written about
    the column's centre, both directions at once: the fibres add up to v, and to v at the centroid plus the share γv of its
    moment about it. A face along a direction also takes that moment through its depth. Where openings leave part of a section,
    the share goes by the length of the whole one along the moment and by the width left across it.
    """
    fibres = []
    for a, b in segments:
        for i in range(PIECES):
            t = (i + 0.5) / PIECES
            for z in (-d / math.sqrt(12), d / math.sqrt(12)):
                fibres.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z if abs(a[1] - b[1]) < 1e-12 else 0, z if abs(a[0] - b[0]) < 1e-12 else 0, math.dist(a, b) * d / PIECES / 2))
    total = lambda f: sum(f(x, y, zx, zy) * area for x, y, zx, zy, area in fibres)
    area = total(lambda x, y, zx, zy: 1)
    cx, cy = total(lambda x, y, zx, zy: x) / area, total(lambda x, y, zx, zy: y) / area
    xs = [p[0] for s in segments for p in s]
    ys = [p[1] for s in segments for p in s]
    b_x, b_y = max(xs) - min(xs), max(ys) - min(ys)
    wx, wy = ([p[i] for s in whole or segments for p in s] for i in (0, 1))
    l_x, l_y = max(wx) - min(wx), max(wy) - min(wy)
    share = lambda along, across: 1 - 1 / (1 + 2 / 3 * math.sqrt(along / across))
    a, by_x, by_y = solve([
        (area, total(lambda x, y, zx, zy: x), total(lambda x, y, zx, zy: y), v),
        (total(lambda x, y, zx, zy: x), total(lambda x, y, zx, zy: x * x + zx * zx), total(lambda x, y, zx, zy: x * y), v * (cx + share(l_x, b_y) * (ex - cx))),
        (total(lambda x, y, zx, zy: y), total(lambda x, y, zx, zy: x * y), total(lambda x, y, zx, zy: y * y + zy * zy), v * (cy + share(l_y, b_x) * (ey - cy))),
    ])
    return max(abs(a + by_x * x + by_y * y) for s in segments for x, y in s) / 1000


def allowed(law, c1, c2, d, bo, edges, fck, on_ground=False):
    beta = max(c1, c2) / min(c1, c2)
    if law == 'is456':
        return min(1.0, 0.5 + 1 / beta) * 0.25 * math.sqrt(fck)
    if law == 'ts500':
        return 0.35 * math.sqrt(fck) / 1.5
    alpha = {0: 40, 1: 30, 2: 20}[edges]
    size = min(1.0, math.sqrt(2 / (1 + 0.004 * d * 1000))) if law == 'aci19' and not on_ground else 1.0
    return RULE[law]['phi'] * size * min(0.33, 0.17 * (1 + 2 / beta), 0.083 * (2 + alpha * d / bo)) * math.sqrt(fck)


def walk_closed(c1, c2, off):
    """Pieces (x, y, length) of the contour off from a column c1 by c2, quarter circles at its corners."""
    out = []
    for a, b in (((-c1 / 2, c2 / 2 + off), (c1 / 2, c2 / 2 + off)), ((-c1 / 2, -c2 / 2 - off), (c1 / 2, -c2 / 2 - off)),
                 ((c1 / 2 + off, -c2 / 2), (c1 / 2 + off, c2 / 2)), ((-c1 / 2 - off, -c2 / 2), (-c1 / 2 - off, c2 / 2))):
        for i in range(PIECES):
            t = (i + 0.5) / PIECES
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, math.dist(a, b) / PIECES))
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)) if off > 0 else ():
        for i in range(PIECES):
            t = (i + 0.5) / PIECES * math.pi / 2
            out.append((sx * (c1 / 2 + off * math.cos(t)), sy * (c2 / 2 + off * math.sin(t)), math.pi * off / 2 / PIECES))
    return out


def between(table, x):
    if x <= table[0][0]:
        return table[0][1]
    for (x0, y0), (x1, y1) in zip(table, table[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return table[-1][1]


def nbr_interior(c1, c2, d, fck, ex, ey):
    """The shear an interior column's slab carries without stirrups under NBR 6118, kN, with the 2 % of steel the clause counts at most; and its contour at 2d, m. The plastic moduli are the contours' own, summed."""
    k = ((0.5, 0.45), (1.0, 0.60), (2.0, 0.70), (3.0, 0.80))
    loads = []
    for off, limit in ((2 * d, 0.13 * min(2.0, 1 + math.sqrt(0.20 / d)) * (100 * 0.02 * fck) ** (1 / 3)), (0.0, 0.27 * (1 - fck / 250) * fck / 1.4)):
        pieces = walk_closed(c1, c2, off)
        u = sum(p[2] for p in pieces)
        wx, wy = sum(abs(p[0]) * p[2] for p in pieces), sum(abs(p[1]) * p[2] for p in pieces)
        loads.append(limit * 1000 * d / (1 / u + between(k, c1 / c2) * abs(ex) / wx + between(k, c2 / c1) * abs(ey) / wy))
    return min(loads), sum(p[2] for p in walk_closed(c1, c2, 2 * d))


def round_left(c1, c2, off, slab, holes):
    """The shortest contour off from a column, quarter circles at its corners, closed round it or carried to the slab's lower edges: all its pieces (x, y, length), those no hole hides, and whether one of its sides, with the half of each corner next to it, is wholly hidden."""
    best = None
    for to_x in (False, True):
        for to_y in (False, True):
            if (not to_x and slab[0] > -c1 / 2 - off) or (not to_y and slab[1] > -c2 / 2 - off):
                continue
            x0, y0 = slab[0] if to_x else -c1 / 2, slab[1] if to_y else -c2 / 2
            runs = dict(e=[((c1 / 2 + off, y0), (c1 / 2 + off, c2 / 2))], n=[((x0, c2 / 2 + off), (c1 / 2, c2 / 2 + off))])
            if not to_x:
                runs['w'] = [((-c1 / 2 - off, y0), (-c1 / 2 - off, c2 / 2))]
            if not to_y:
                runs['s'] = [((x0, -c2 / 2 - off), (c1 / 2, -c2 / 2 - off))]
            sides_ = {name: [(a[0] + (b[0] - a[0]) * (i + 0.5) / PIECES, a[1] + (b[1] - a[1]) * (i + 0.5) / PIECES, math.dist(a, b) / PIECES) for a, b in run for i in range(PIECES)] for name, run in runs.items()}
            for sx, sy, across, up in ((1, 1, 'e', 'n'), (1, -1, 'e', 's'), (-1, 1, 'w', 'n'), (-1, -1, 'w', 's')):
                if across in sides_ and up in sides_:
                    for i in range(PIECES):
                        t = (i + 0.5) / PIECES * math.pi / 2
                        sides_[across if t < math.pi / 4 else up].append((sx * (c1 / 2 + off * math.cos(t)), sy * (c2 / 2 + off * math.sin(t)), math.pi * off / 2 / PIECES))
            u = sum(p[2] for side in sides_.values() for p in side)
            if best is None or u < best[0]:
                best = u, sides_
    shades = [hides(h)[1] for h in holes]
    left = {name: [p for p in side if not any(hidden(p) for hidden in shades)] for name, side in best[1].items()}
    return [p for side in best[1].values() for p in side], [p for side in left.values() for p in side], any(not side for side in left.values())


def widened(hole, c1, c2, off):
    """A hole as EN 1992-1-1 Fig. 6.14 takes it: with l1 its length away from the column and l2 its width, one with l1 > l2 is drawn √(l1·l2) wide, as much on each side.

    The figure has the hole straight in front of a face. Where a rectangular hole stands in a diagonal, l1 is tried along
    both pairs of its sides and along the line from the column's centre to its own, whenever the whole hole is past the
    column that way, and the drawing that leaves the least contour is kept. The hole is given by its corners in turn.
    """
    far = 1e3
    length_left = lambda h: sum(p[2] for p in round_left(c1, c2, off, (-far, -far, far, far), [h])[1])
    centre = (sum(p[0] for p in hole) / 4, sum(p[1] for p in hole) / 4)
    headings = [math.atan2(centre[1], centre[0])]
    for a, b in ((hole[0], hole[1]), (hole[1], hole[2])):
        t = math.atan2(b[1] - a[1], b[0] - a[0])
        headings += [t, t + math.pi]
    best, least = hole, length_left(hole)
    for t in headings:
        seen = turned(hole, math.degrees(t))
        column = turned([(sx * c1 / 2, sy * c2 / 2) for sx in (1, -1) for sy in (1, -1)], math.degrees(t))
        l1, l2 = (max(p[i] for p in seen) - min(p[i] for p in seen) for i in (0, 1))
        if min(p[0] for p in seen) < max(p[0] for p in column) - 1e-9 or l1 <= l2 * (1 + 1e-9):
            continue
        axis = (max(p[1] for p in seen) + min(p[1] for p in seen)) / 2
        drawn = turned([(x, axis + (y - axis) * math.sqrt(l1 * l2) / l2) for x, y in seen], -math.degrees(t))
        if length_left(drawn) < least - 1e-9:
            best, least = drawn, length_left(drawn)
    return best


K_TABLE = ((0.5, 0.45), (1.0, 0.60), (2.0, 0.70), (3.0, 0.80))


def by_coefficient(law, c1, c2, d, slab, fck, ex, ey, holes):
    """The shear a joint carries without stirrups under EN 1992-1-1 or NBR 6118 with holes near the column, kN, and the contour at 2d they leave, m; None for the shear where a side is wholly hidden, which neither standard gives coefficients for.

    v = V/(u·d) + k·M/(W·d), u and W = ∫|e| dl both over the contour that is left and e from the axis through the column's centre, which is where each standard takes its moment. The top steel is the 2 % they count at most.
    """
    _, left, lost = round_left(c1, c2, 2 * d, slab, holes)
    u = sum(p[2] for p in left)
    if lost:
        return None, u
    wx, wy = sum(abs(p[0]) * p[2] for p in left), sum(abs(p[1]) * p[2] for p in left)
    moment = between(K_TABLE, c1 / c2) * abs(ex) / wx + between(K_TABLE, c2 / c1) * abs(ey) / wy
    size = min(2.0, 1 + math.sqrt(0.20 / d))
    if law == 'nbr':
        return 0.13 * size * (100 * 0.02 * fck) ** (1 / 3) * 1000 * d / (1 / u + moment), u
    return 0.18 / 1.5 * size * (100 * 0.02 * fck) ** (1 / 3) * 1000 * d / max(1.15 / u, 1 / u + moment), u


def capacity(law, c1, c2, d, slab, fck, ex, ey, holes=()):
    """The shear the joint carries when it acts at (ex, ey) from the column's centre, kN, and its control section, m, without what the holes make ineffective. A joint with a side wholly lost is one of as many sides as are left; the strength is the lesser of the whole section's and of what is left."""
    bo, edges, segments = critical(c1, c2, d / 2, slab)
    if law == 'ts500':
        return allowed(law, c1, c2, d, bo, edges, fck) * bo * d * 1000, bo
    left = [beyond(s, holes) for s in segments]
    gone = sum(1 for pieces in left if not pieces)
    pieces = [p for s in left for p in s]
    limit = min(allowed(law, c1, c2, d, bo, edges, fck), allowed(law, c1, c2, d, length(pieces), edges + gone, fck))
    return limit / eccentric_stress(pieces, d, 1.0, ex, ey, segments), length(pieces)


def round_a_footing_column(base, column, at, d, pressed, off, loads=None):
    """The sections `off` from a column that may punch its footing: each one's stress under a force of 1 kN, its length, how many edges it
    runs out to, which, and the turn of the plan it was read in.

    The footing is base = (B, L), rigid and wholly in contact, its column of column = (c1, c2) at `at` from its middle. The
    force and the moments the column brings have their resultant at `pressed` from the middle, which gives the soil's pressure.
    What punches is the force less the soil inside the section, and its moment about the section's centroid that of the two.
    Where more than one column shares the force, `loads` gives each one's size, place, share and where its own resultant stands.
    A section takes the share of every column that stands whole inside it, and is none where its line would cut one.
    22.6.4.1 asks for the section of least perimeter, and its commentary lets it reach an edge the column is near. The one
    closed on every side the edges leave, and each that reaches an edge and would be longer closed there, are all admissible.
    One that reaches two edges belongs to a column near both: where the room to an edge is under half the room across, or
    twice the run to it from d/2 past the column is under the side that does away with. The plan is read four ways, turned
    over so that each edge in turn is one of the low ones.
    """
    (B, L), (c1, c2) = base, column
    if abs(pressed[0]) / B + abs(pressed[1]) / L > 1 / 6:
        raise ValueError('the base lifts')
    found, half_x, half_y = [], c1 / 2 + off, c2 / 2 + off
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        xc, yc, rx, ry = sx * at[0], sy * at[1], sx * pressed[0], sy * pressed[1]
        plan = (-B / 2 - xc, -L / 2 - yc, B / 2 - xc, L / 2 - yc)
        if plan[2] < half_x or plan[3] < half_y:
            continue
        cut = (-plan[0] < half_x, -plan[1] < half_y)
        span = {to: length(sides(c1, c2, off, plan, *to)) for to in ((False, False), (True, False), (False, True), (True, True)) if to[0] >= cut[0] and to[1] >= cut[1]}
        rooms = ((-plan[0] - c1 / 2, plan[2] - c1 / 2), (-plan[1] - c2 / 2, plan[3] - c2 / 2))
        near = [cut[i] or low < high / 2 or 2 * (low - d / 2) < across + d for i, ((low, high), across) in enumerate(zip(rooms, (c2, c1)))]
        for to, bo in span.items():
            if (to == cut and found) or (to == (True, True) and not all(near)) or any(bo >= other for less, other in span.items() if less != to and less[0] <= to[0] and less[1] <= to[1]):
                continue
            segments = sides(c1, c2, off, plan, *to)
            x0, x1 = (f(p[0] for s in segments for p in s) for f in (min, max))
            y0, y1 = (f(p[1] for s in segments for p in s) for f in (min, max))
            share, own_x, own_y, cuts = (1.0, rx - xc, ry - yc, False) if loads is None else (0.0, 0.0, 0.0, False)
            for size, place, part, acts in loads or ():
                x, y, wide, deep = sx * place[0] - xc, sy * place[1] - yc, size[0] / 2, size[1] / 2
                if x - wide >= x0 - 1e-9 and x + wide <= x1 + 1e-9 and y - deep >= y0 - 1e-9 and y + deep <= y1 + 1e-9:
                    share, own_x, own_y = share + part, own_x + part * (sx * acts[0] - xc), own_y + part * (sy * acts[1] - yc)
                elif x - wide < x1 - 1e-9 and x + wide > x0 + 1e-9 and y - deep < y1 - 1e-9 and y + deep > y0 + 1e-9:
                    cuts = True
            if cuts:
                continue
            n, inside, turn_x, turn_y = 400, 0.0, 0.0, 0.0
            for i in range(n):
                for j in range(n):
                    x, y = x0 + (i + 0.5) * (x1 - x0) / n, y0 + (j + 0.5) * (y1 - y0) / n
                    push = (1 + 12 * rx * (x + xc) / B ** 2 + 12 * ry * (y + yc) / L ** 2) / (B * L) * (x1 - x0) * (y1 - y0) / n ** 2
                    inside, turn_x, turn_y = inside + push, turn_x + push * x, turn_y + push * y
            v = share - inside
            stress = eccentric_stress(segments, d, v, (own_x - turn_x) / v, (own_y - turn_y) / v)
            found.append((stress, bo, to, (sx, sy)))
    if not found:
        raise ValueError('edges that face each other cut the section')
    return found


def footing(law, base, column, at, d, fck, pressed):
    """The force a column may bring a footing before it punches it, kN, and the control section that decides it, m: the first of them to give."""
    return min((allowed(law, *column, d, bo, sum(to), fck, on_ground=True) / stress, bo) for stress, bo, to, _ in round_a_footing_column(base, column, at, d, pressed, d / 2))


def two_columns(law, base, columns, d, fck, pressed):
    """The force two columns may bring a footing between them, kN, the control section that decides it, m, and whether it goes round both.

    Each of `columns` is its size, where it stands from the middle and its share of the force; each brings a moment of its own in
    that share, so that the resultant of all is at `pressed`. The sections are those round each column and those round the rectangle
    that holds both, since the ones d/2 from each overlap (C 13.2.7.2), and each takes the columns that stand inside it.
    """
    moved = [pressed[i] - sum(share * at[i] for _, at, share in columns) for i in (0, 1)]
    (size_a, at_a, _), (size_b, at_b, _) = columns
    gaps = [abs(at_a[i] - at_b[i]) - (size_a[i] + size_b[i]) / 2 for i in (0, 1)]
    if not d / 2 < max(gaps) < d:
        raise ValueError('the sections do not overlap, or one holds the other column')
    low, high = ([pick(at[i] + side * size[i] / 2 for size, at, _ in columns) for i in (0, 1)] for pick, side in ((min, -1), (max, 1)))
    round_both = tuple(b - a for a, b in zip(low, high)), tuple((a + b) / 2 for a, b in zip(low, high))
    loads = [(size, at, share, tuple(at[i] + moved[i] for i in (0, 1))) for size, at, share in columns]
    return min((allowed(law, *size, d, bo, sum(to), fck, on_ground=True) / stress, bo, both)
               for size, at, both in ((size_a, at_a, False), (size_b, at_b, False), (*round_both, True)) for stress, bo, to, _ in round_a_footing_column(base, size, at, d, pressed, d / 2, loads))


def legs_as_drawn(base, column, at, d, cover, lines, legs, first, spacing):
    """Where the sheet stands the legs of each line of closed stirrups, m from the column, with the side of the line each is on.

    A line follows the column's faces at its distance, and where a section that may punch runs out to an edge, its sides go on
    to the cover there. The legs are spread evenly, as many as asked for over the line's length and never over 2d apart.
    """
    low = [-base[i] / 2 - at[i] + cover for i in (0, 1)]
    high = [base[i] / 2 - at[i] - cover for i in (0, 1)]
    runs = {(i, turn[i]) for _, _, to, turn in round_a_footing_column(base, column, at, d, (0.0, 0.0), d / 2) for i in (0, 1) if to[i]}
    out = []
    for k in range(lines):
        half = [c / 2 + first + k * spacing for c in column]
        start = [low[i] if (i, 1) in runs else max(low[i], -half[i]) for i in (0, 1)]
        end = [high[i] if (i, -1) in runs else min(high[i], half[i]) for i in (0, 1)]
        faces = [(i, way) for i in (0, 1) for way in (-1, 1) if low[i] < way * half[i] < high[i]]
        gap = min(sum(end[1 - i] - start[1 - i] for i, _ in faces) / legs, 2 * d)
        line = []
        for i, way in faces:
            a, b = start[1 - i], end[1 - i]
            n = math.ceil((b - a) / gap - 1e-9)
            for m in range(n):
                along = a + (m + 0.5) * (b - a) / n
                line.append(((way * half[0], along) if i == 0 else (along, way * half[1]), i, way, half))
        out.append(line)
    return out


def footing_with_stirrups(law, base, column, at, d, fck, fyk, cover, pressed, cage):
    """The force a column may bring a footing with closed stirrups round it, kN.

    22.6.6.1 and 22.6.7.2: at d/2, 0.17 √f'c and the steel of the legs each section crosses, Av fyt / (bo s), up to 0.5 √f'c
    (22.6.6.3), for every section that may punch; and past the outermost line, d/2 further out, 0.17 √f'c alone (22.6.4.2). A
    section that runs out to an edge crosses no leg between the column and that edge, and beside the column those as far as it.
    """
    root, phi, area = math.sqrt(fck), RULE[law]['phi'], math.pi * cage['dia_mm'] ** 2 / 4
    drawn = legs_as_drawn(base, column, at, d, cover, cage['lines'], cage['legs'], cage['first_mm'] / 1000, cage['spacing_mm'] / 1000)
    found = []
    for stress, bo, to, turn in round_a_footing_column(base, column, at, d, pressed, d / 2):
        def crosses(leg):
            where, i, way, half = leg
            across = 1 - i
            beyond = to[across] and where[across] * turn[across] < 0
            return not (to[i] and way == -turn[i]) and (beyond or abs(where[across]) <= half[across])
        fewest = min(sum(crosses(leg) for leg in line) for line in drawn if line)
        steel = fewest * area * fyk / (bo * 1000 * cage['spacing_mm'])
        found += [phi * (0.17 * root + steel) / stress, phi * 0.5 * root / stress]
    last = max(k for k, line in enumerate(drawn) if line)
    past = (cage['first_mm'] + last * cage['spacing_mm']) / 1000 + d / 2
    found += [phi * 0.17 * root / stress for stress, *_ in round_a_footing_column(base, column, at, d, pressed, past)]
    return min(found)
