# blender -b --python vehicle.py -- <outdir> [look | export | video]
# Car that unfolds into a jet. Every part is rigid: rest pose = car (frame 0), last frame = jet. +Y is forward, metres.
import bpy, sys, math
from mathutils import Vector, Euler
out, *rest = sys.argv[sys.argv.index("--") + 1:]; mode = rest[0] if rest else "look"
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.fps = 30; LAST = 48; S.frame_start, S.frame_end = 0, LAST
link = lambda o: (S.collection.objects.link(o), o)[1]
D = math.radians

def mat(name, color, metal=0, rough=.4, coat=0, glow=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"].inputs
    b["Base Color"].default_value = (*color, 1); b["Metallic"].default_value = metal; b["Roughness"].default_value = rough
    b["Coat Weight"].default_value = coat; b["Coat Roughness"].default_value = .04
    if glow: b["Emission Color"].default_value = (*color, 1); b["Emission Strength"].default_value = glow
    return m
Paint = mat("Paint", (.008, .085, .72), .12, .34, 1); Grey = mat("Grey", (.33, .36, .42), .55, .38, .3); Dark = mat("Dark", (.018, .02, .026), .5, .45)
Glass = mat("Glass", (.006, .008, .014), .2, .05, 1); Metal = mat("Metal", (.62, .63, .66), 1, .24); Rubber = mat("Rubber", (.012, .012, .013), 0, .85)
White = mat("LightWhite", (1, .93, .8), glow=9); Red = mat("LightRed", (1, .03, .015), glow=7); Blue = mat("LightBlue", (.15, .5, 1), glow=6); Orange = mat("Orange", (1, .24, .02), .2, .35, 1)

def mesh(name, v, f, mats, idx=None, smooth=35):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], f); me.validate(); [me.materials.append(m) for m in (mats if isinstance(mats, list) else [mats])]
    if idx: me.polygons.foreach_set("material_index", idx)
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.set_sharp_from_angle(angle=D(smooth))
    return link(bpy.data.objects.new(name, me))
def bake(o, smooth=35):
    """Apply modifiers"""
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.set_sharp_from_angle(angle=D(smooth)); return o
def boolean(o, other, op, keep=False):
    m = o.modifiers.new("B", "BOOLEAN"); m.operation = op; m.object = other; m.solver = "EXACT"; bpy.context.view_layer.update(); bake(o)
    if not keep: bpy.data.objects.remove(other)
    return o
def box(x0, x1, y0, y1, z0, z1, m=None, name="Box"):
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    return mesh(name, v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], m or Dark, smooth=0)
def bevel(o, w, seg=2):
    b = o.modifiers.new("Bv", "BEVEL"); b.width = w; b.segments = seg; b.limit_method = "ANGLE"; bpy.context.view_layer.update(); return bake(o, 50)
def join(name, objs):
    """Merge meshes, keeping materials"""
    v, f, ix, ms, sharp = [], [], [], [], None
    for o in objs:
        base = len(v); v += [o.matrix_world @ p.co if o.matrix_world else p.co for p in o.data.vertices]
        for p in o.data.polygons:
            m = o.data.materials[p.material_index] if o.data.materials else Dark
            if m not in ms: ms.append(m)
            f.append([base + k for k in p.vertices]); ix.append(ms.index(m))
    for o in objs: bpy.data.objects.remove(o)
    return mesh(name, v, f, ms, ix)
def cyl(r, x0, x1, at, m, seg=40, axis="X", r2=None, name="Cyl"):
    v, r2 = [], r if r2 is None else r2
    for q, rr in ((x0, r), (x1, r2)):
        for s in range(seg):
            a = 2 * math.pi * s / seg; c, d = rr * math.cos(a), rr * math.sin(a); v.append(Vector(at) + Vector((q, c, d) if axis == "X" else (c, q, -d) if axis == "Y" else (c, d, q)))
    f = [(s, (s + 1) % seg, seg + (s + 1) % seg, seg + s)[::-1] for s in range(seg)] + [tuple(range(seg)), tuple(range(2 * seg - 1, seg - 1, -1))]
    return fix(mesh(name, v, f, m))
def lathe(prof, at, m, seg=40, axis="Y", name="Lathe"):
    """prof = [(r, along)] closed tube"""
    v, f, n = [], [], len(prof)
    for r, q in prof:
        for s in range(seg):
            a = 2 * math.pi * s / seg; c, d = r * math.cos(a), r * math.sin(a); v.append(Vector(at) + Vector((c, q, d) if axis == "Y" else (q, c, d)))
    for i in range(n):
        for s in range(seg): f.append((i * seg + s, i * seg + (s + 1) % seg, (i + 1) % n * seg + (s + 1) % seg, (i + 1) % n * seg + s))
    return fix(mesh(name, v, f, m))

# ---------- body surface ----------
def spline(tab, y):
    tab = sorted(tab); n = len(tab)
    if y <= tab[0][0]: return tab[0][1]
    if y >= tab[-1][0]: return tab[-1][1]
    i = max(k for k in range(n - 1) if tab[k][0] <= y); (x0, a), (x1, b) = tab[i], tab[i + 1]; h = x1 - x0; t = (y - x0) / h
    sl = lambda k: (tab[k + 1][1] - tab[k][1]) / (tab[k + 1][0] - tab[k][0])
    def tan(k):
        if k in (0, n - 1): return sl(0 if k == 0 else n - 2)
        p, q = sl(k - 1), sl(k); return 0 if p * q <= 0 else 2 * p * q / (p + q)
    m0, m1 = tan(i), tan(i + 1); return (2 * t**3 - 3 * t**2 + 1) * a + (t**3 - 2 * t**2 + t) * h * m0 + (-2 * t**3 + 3 * t**2) * b + (t**3 - t**2) * h * m1
TOP = [(-2.28, .82), (-2.1, .925), (-1.7, .945), (-1.3, .935), (-.6, .875), (.3, .83), (1, .765), (1.6, .665), (2, .56), (2.2, .485), (2.28, .43)]
WID = [(-2.28, .85), (-2.12, .93), (-1.75, .985), (-1.35, 1.0), (-.7, .945), (0, .915), (.7, .925), (1.38, .97), (1.8, .925), (2.08, .8), (2.22, .62), (2.28, .45)]
BOT = [(-2.28, .4), (-2.1, .27), (-1.8, .2), (-1, .15), (1.6, .15), (2.05, .17), (2.28, .24)]
WY, WR, WX = (1.38, -1.36), .35, .815
def body(off=0, wmax=9, m=Paint, y0=-2.28, y1=2.28, NY=56, NA=56, name="Body"):
    v, f = [], []; ys = [y0 + (y1 - y0) * (.5 - .5 * math.cos(math.pi * (k / NY) ** 1)) * 1 for k in range(NY + 1)]
    for y in ys:
        t, w, b = spline(TOP, y) + off, min(spline(WID, y) + off, wmax), spline(BOT, y) - off; mid = b + (t - b) * .52
        for s in range(NA):
            a = 2 * math.pi * s / NA; c, d = math.cos(a), math.sin(a); e = .62 if d >= 0 else .42
            x = w * math.copysign(abs(c) ** e, c); z = mid + ((t - mid) if d >= 0 else (mid - b)) * math.copysign(abs(d) ** (.72 if d >= 0 else .5), d)
            if d > 0: z += sum(k * math.exp(-((y - q) / .42) ** 2) for q, k in ((1.38, .17), (-1.36, .11))) * math.exp(-((abs(x) - .74) / .17) ** 2) * min(1, d * 2.2) * (1 if wmax > 1 else 0)
            if d < .25: x *= 1 - .05 * min(1, (.25 - d))
            v.append((x, y + (off if y > 0 else -off) * (1 if y in (ys[0], ys[-1]) else 0), z))
    for j in range(NY): f += [(j * NA + s, j * NA + (s + 1) % NA, (j + 1) * NA + (s + 1) % NA, (j + 1) * NA + s)[::-1] for s in range(NA)]
    f += [tuple(range(NA)), tuple(range((NY + 1) * NA - 1, NY * NA - 1, -1))]
    return mesh(name, v, f, m)
def fix(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def dup(o, name): n = o.copy(); n.data = o.data.copy(); n.name = name; return link(n)

outer = fix(body()); inner = fix(body(-.045, m=Dark, name="Inner")); boolean(outer, inner, "DIFFERENCE")
for y in WY:
    for sd in (-1, 1): boolean(outer, cyl(WR + .04, *sorted((sd * .56, sd * 1.3)), (0, y, WR), Dark, 56), "DIFFERENCE")
skin = {o: fix(body(o)) for o in (.004, .012)}
def patch(name, x0, x1, y0, y1, z0, z1, m, off=.004):
    p = dup(skin[off], name); p.data.materials.clear(); p.data.materials.append(m); boolean(p, box(x0, x1, y0, y1, z0, z1, m), "INTERSECT")
    boolean(p, fix(body(-.02, m=m)), "DIFFERENCE"); return p
def side(sd, a, b): return (a, b) if sd > 0 else (-b, -a)

parts = {}   # name -> (object, pivot, jet offset, jet rotation deg, start, end)
def part(name, objs, pivot=(0, 0, 0), move=(0, 0, 0), rot=(0, 0, 0), t=(0, 1), parent=None):
    o = join(name, objs) if isinstance(objs, list) else objs; o.name = name; p = Vector(pivot)
    for q in o.data.vertices: q.co -= p
    o.location = p; parts[name] = (o, p, Vector(move), rot, t); return o

C = .46; GAP = .006
# centre strip: hood, deck, belly. The nose tip of the car is its own piece and drops under the jet nose
strip = dup(outer, "strip"); boolean(strip, box(-C, C, -2.4, 1.93, 0, 2), "INTERSECT")
tail = [patch("l", -C, C, -2.4, -2.05, .735, .775, Red, .012), patch("g", -C, C, -2.4, -2.02, .3, .6, Dark)]
part("Core", [strip] + tail + [patch("vent%d" % k, -.3, .3, -1.95 + .11 * k, -1.89 + .11 * k, .6, 1.2, Dark) for k in range(4)])
chin = dup(outer, "chin"); boolean(chin, box(-C, C, 1.93 + GAP, 2.4, 0, 2), "INTERSECT")
part("Chin", [chin, patch("grille", -C, C, 2.0, 2.4, .2, .33, Dark, .012)], (0, 1.93, .2), (0, -.35, -.02), (-88, 0, 0), (0, .4))
hull = fix(body(-.055, wmax=.44, m=Grey, y0=-2.2, y1=2.0, NY=28, NA=28, name="Hull"))
part("Hull", [hull])
# greenhouse: the cabin becomes the canopy
GT = [(-1.72, .9), (-1.35, .99), (-.85, 1.13), (-.3, 1.205), (.05, 1.195), (.45, 1.06), (.8, .9), (1.02, .775)]; GW = [(-1.72, .4), (-1.3, .56), (-.6, .69), (.1, .72), (.6, .7), (1.02, .6)]
def cabin(off, m, name, y0=-1.72, y1=1.02, a0=0, a1=1, rail=False):
    NY, NA = 26, 24; v, f = [], []
    for j in range(NY + 1):
        y = y0 + (y1 - y0) * j / NY; t, w = spline(GT, y) + off, spline(GW, y) + off; b = .7
        for s in range(NA + 1):
            a = math.pi * (a0 + (a1 - a0) * s / NA); c, d = math.cos(a), math.sin(a); v.append((w * math.copysign(abs(c) ** .55, c) * (1 - .24 * max(0, d) ** 2), y, b + (t - b) * max(0, d) ** .62))
    n = NA + 1; f = [(j * n + s, j * n + s + 1, (j + 1) * n + s + 1, (j + 1) * n + s)[::-1] for j in range(NY) for s in range(NA)]
    if a0 == 0 and a1 == 1 and y0 == -1.72: f += [tuple(range(n)), tuple(range((NY + 1) * n - 1, NY * n - 1, -1)), ] + [(j * n, (j + 1) * n, (j + 1) * n + NA, j * n + NA) for j in range(NY)]; return fix(mesh(name, v, f, m))   # closed glass
    return mesh(name, v, f, m)
part("Canopy", [cabin(0, Glass, "glass"), cabin(.007, Paint, "roof", -1.72, .02, .36, .64)] + [cabin(.008, Paint, "pil", y, y + w, 0, 1) for y, w in ((-.62, .07), (.98, .04))] + [cabin(.009, Paint, "arch%d" % k, -1.5, .98, a, a + .022) for k, a in enumerate((.115, .863))])
# nose cone hidden under the hood
NZ, prof = [], [(0, .3, .2), (.35, .43, .225), (.9, .39, .205), (1.4, .28, .15), (1.75, .15, .085), (1.93, .035, .025)]
nv = [(w * math.copysign(abs(math.cos(a)) ** .8, math.cos(a)), .22 + q, .435 - q * .02 + h * math.copysign(abs(math.sin(a)) ** .9, math.sin(a))) for q, w, h in prof for a in (2 * math.pi * s / 36 for s in range(36))]
nose = fix(mesh("Nose", nv, [(j * 36 + s, j * 36 + (s + 1) % 36, (j + 1) * 36 + (s + 1) % 36, (j + 1) * 36 + s) for j in range(5) for s in range(36)] + [tuple(range(36)), tuple(range(5 * 36, 6 * 36))], [Paint, Dark], [1 if j >= 4 else 0 for j in range(5) for s in range(36)] + [0, 1]))
nose.modifiers.new("s", "SUBSURF").render_levels = 1; nose.modifiers["s"].levels = 1; bpy.context.view_layer.update(); bake(nose)
part("Nose", [nose, cyl(.012, 2.1, 2.6, (0, 0, .4), Metal, 10, "Y", .003)], (0, 0, 0), (0, 1.93, 0), (0, 0, 0), (.12, .62)); nose = parts['Nose'][0]; parts['Nose'] = (nose, Vector((0, -.38, 0)), *parts['Nose'][2:])

for sd, L in ((-1, "L"), (1, "R")):
    X = lambda a, b: side(sd, a, b)
    # front quarter with headlight: slides back over the door and becomes the shoulder pod
    q = dup(outer, "fq"); boolean(q, box(*X(C + GAP, 1.2), .74 + GAP, 2.4, 0, 2), "INTERSECT")
    lights = [patch("h", *X(C + .03, 1.1), 1.86, 2.4, .5, .545, White, .012), patch("h2", *X(C + .02, 1.1), 1.98, 2.4, .19, .36, Dark), patch("line", *X(.6, 1.2), .78, .92, .42, .62, Dark)]
    part("Front" + L, [q] + lights, (sd * .7, 1.4, .5), (sd * .03, -.98, -.015), (0, 0, sd * 2.5), (.05, .6))
    # door with the wing slot
    d = dup(outer, "door"); boolean(d, box(*X(C + GAP, 1.2), -.66 + GAP, .74 - GAP, 0, 2), "INTERSECT")
    part("Door" + L, [d, patch("slot", *X(.7, 1.2), -.66, .74, .405, .475, Dark), patch("skirt", *X(.7, 1.2), -.66, .74, .14, .225, Dark, .012), patch("glow", *X(.7, 1.2), -.6, .68, .232, .244, Blue, .012)], (sd * .7, 0, .5), (-sd * .045, 0, .0), (0, 0, 0), (.1, .5))
    mir = bevel(box(*X(.93, 1.09), .5, .6, .885, .975, Paint), .03, 3); arm = box(*X(.8, .96), .53, .57, .875, .9, Dark)
    part("Mirror" + L, [mir, arm, box(*X(.945, 1.075), .497, .502, .9, .96, Glass)], (sd * .8, .55, .88), (-sd * .3, 0, -.2), (0, 0, sd * 70), (0, .3))
    # rear quarter: slides back and becomes the engine nacelle
    r = dup(outer, "rq"); boolean(r, box(*X(C + GAP, 1.2), -2.4, -.66 - GAP, 0, 2), "INTERSECT")
    part("Rear" + L, [r, patch("l", *X(C, 1.1), -2.4, -1.98, .735, .775, Red, .012), patch("g", *X(C, 1.1), -2.4, -2.0, .3, .6, Dark), patch("in", *X(.75, 1.2), -.95, -.72, .5, .74, Dark), patch("sk", *X(.7, 1.2), -.95, -.66, .14, .225, Dark, .012)], (sd * .7, -1.4, .5), (-sd * .05, -.62, .02), (0, 0, 0), (.15, .7))
    # engine tube and nozzle
    part("Engine" + L, [cyl(.235, -1.9, .1, (sd * .66, 0, .5), Dark, 36, "Y")] + [lathe([(.225, y), (.25, y), (.25, y + .05), (.225, y + .05)], (sd * .66, 0, .5), Metal, 36) for y in (-.62, -.75, -.88, -1.01)], (sd * .66, -1, .5), (-sd * .04, -.35, .03), (0, 0, 0), (.15, .7))
    noz = [lathe([(.2, -1.75), (.235, -1.75), (.245, -2.0), (.19, -2.3), (.165, -2.3), (.205, -2.0)], (sd * .66, 0, .47), Metal, 28), cyl(.17, -2.02, -2.0, (sd * .66, 0, .47), Blue, 28, "Y")]
    noz += [box(sd * .66 + .236 * math.cos(a) - .012, sd * .66 + .236 * math.cos(a) + .012, -2.02, -1.8, .47 + .236 * math.sin(a) - .012, .47 + .236 * math.sin(a) + .012, Dark) for a in (2 * math.pi * k / 14 for k in range(14))]
    part("Nozzle" + L, noz, (sd * .66, -2, .47), (-sd * .04, -1.2, .045), (0, 0, 0), (.3, .85))
    o = parts['Nozzle' + L]; parts['Nozzle' + L] = (o[0], o[1] + Vector((0, .22, 0)), *o[2:])
    pipe = [lathe([(.05, -2.18), (.062, -2.18), (.062, -2.36), (.05, -2.36)], (sd * (.56 + k * .15), 0, .36), Metal, 24) for k in (0, 1)]
    part("Exhaust" + L, pipe, (sd * .63, -2.2, .36), (-sd * .05, .1, .05), (0, 0, 0), (0, .3))
    # wing: three telescoping panels stored inside the body
    seg, x0, step = 3, .9, .82; lead = lambda x: .62 - (x - .9) * .80; trail = lambda x: -1.42 - (x - .9) * .17
    for k in range(seg):
        a, b = x0 + step * k - .02, x0 + step * (k + 1); th = .05 - .011 * k; z = .44; pv = []
        for x in (a, b):
            l, t = lead(x), trail(x); h = th * (1 - .12 * (x == b)); pv += [(sd * x, l, z), (sd * x, l - (l - t) * .22, z + h), (sd * x, l - (l - t) * .7, z + h * .8), (sd * x, t, z), (sd * x, l - (l - t) * .7, z - h * .5), (sd * x, l - (l - t) * .22, z - h * .6)]
        w = fix(mesh("w", pv, [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [tuple(range(6)), tuple(range(6, 12))], Grey, smooth=25)); extra = []
        zt = z + th
        l, t = lead((a + b) / 2), trail((a + b) / 2)
        if k < 2: extra.append(box(*X(a + .08, b - .05), t + .02, t + .3, z - .012, z + .026, Paint))                          # flap
        if k == 2:
            tip = [(sd * (b - .004), lead(b) + .1, z), (sd * (b - .004), trail(b) - .1, z), (sd * (b + .05), trail(b) - .22, z + .2), (sd * (b + .05), lead(b) - .3, z + .2)]
            tv = tip + [(x + sd * .022, y, zz) for x, y, zz in tip]; extra.append(fix(mesh("tip", tv, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], Paint, smooth=0)))
            extra.append(box(*X(b - .01, b + .035), lead(b) - .12, lead(b) + .02, z - .015, z + .02, Red if sd < 0 else White))
        o = part(f"Wing{k}{L}", [w] + extra, (sd * a, 0, z), (0, 0, 0), (0, 0, 0), (.22 + .06 * k, .8 + .07 * k))
        # stored pose is the rest pose: shift inward so that the panel sits at |x| .06-.88, then slide out
        o.location.x -= sd * step * (k + 1); parts[o.name] = (o, o.location.copy(), Vector((sd * step * (k + 1), -.05, .012 * (1 - k))), (0, sd * -3.0 * 0, 0), (.22 + .06 * k, .8 + .07 * k))
    # tail fin: lies flat as half of the spoiler, stands up in the jet
    hx, hz = .8, 1.0; prof = [(0, -1.42), (0, -2.42), (.78, -2.52), (.78, -2.2)]; fv = [(sd * (hx - h), y, hz + s * (.02 - .012 * h)) for s in (-1, 1) for h, y in prof]
    fin = fix(mesh("fin", fv, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], Paint, smooth=0)); rud = [(.12, -2.2), (.12, -2.46), (.72, -2.535), (.72, -2.38)]
    rv = [(sd * (hx - h), y, hz + s * .022) for s in (-1, 1) for h, y in rud]; ru = fix(mesh("rud", rv, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], Dark, smooth=0))
    part("Fin" + L, [bevel(fin, .006, 2), ru, cyl(.03, -2.35, -1.5, (sd * hx, 0, hz - .015), Metal, 14, "Y")], (sd * hx, -1.9, hz - .01), (-sd * .05, -.55, .0), (0, sd * 112, 0), (.35, .95))
    part("FinPost" + L, [box(*X(hx - .02, hx + .02), -2.25, -1.7, .86, hz - .015, Dark)], (sd * hx, -1.9, .9), (-sd * .05, -.55, 0), (0, 0, 0), (.15, .7))
    # stabilator
    sv = [(sd * .15, -1.35, .5), (sd * .15, -2.0, .5), (sd * .82, -2.12, .5), (sd * .82, -1.85, .5)]; sv = [(x, y, z + s * .018) for s in (-1, 1) for x, y, z in sv]
    st = fix(mesh("stab", sv, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], Grey, smooth=0)); bevel(st, .008, 2)
    part("Stab" + L, [st], (sd * .45, -1.9, .5), (sd * .93, -.85, -.02), (0, 0, 0), (.4, .92))
    # wheels
    for y, W in ((WY[0], "F"), (WY[1], "B")):
        w0 = .13 if W == "F" else .145; c = (sd * WX, y, WR); R0 = .235
        tyre = lathe([(R0, -w0), (WR - .03, -w0), (WR - .008, -w0 + .02), (WR, -w0 + .05), (WR, w0 - .05), (WR - .008, w0 - .02), (WR - .03, w0), (R0, w0)], c, Rubber, 56, "X")
        rim = [lathe([(R0 - .02, -w0 + .01), (R0 + .008, -w0 + .01), (R0 + .008, w0 - .002), (R0 - .012, w0 - .002)], c, Metal, 56, "X"), cyl(.05, *sorted((sd * (w0 - .075), sd * (w0 - .02))), c, Metal, 24), cyl(.024, *sorted((sd * (w0 - .02), sd * (w0 - .012))), c, Blue, 18), cyl(.17, *sorted((-sd * .02, sd * .0)), c, Grey, 40)]
        for k in range(10):
            a = 2 * math.pi * k / 10; e, g = sd * (w0 - .035), .013; u, n = Vector((0, math.cos(a), math.sin(a))), Vector((0, -math.sin(a), math.cos(a))); p = Vector(c)
            vv = [p + u * r + n * s * wd + Vector((e + dx - sd * (.03 if r < .1 else 0), 0, 0)) for dx in (-g, g) for r, wd in ((.03, .022), (.225, .011)) for s in (-1, 1)]
            rim.append(fix(mesh("sp", vv, [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)], Metal, smooth=0)))
        wy = -.8 if W == "F" else -.45
        spin = join("Spin" + W + L, [tyre] + rim); piv = Vector(c)
        for q in spin.data.vertices: q.co -= piv
        e = link(bpy.data.objects.new("Wheel" + W + L, None)); e.empty_display_size = .2; e.location = piv; spin.parent = e
        parts[e.name] = (e, piv, Vector((-sd * .3, wy, .13)), (0, sd * 78, 0), (0, .38))
        cal = box(*X(WX - .02, WX + .05), y + .11, y + .19, WR - .09, WR + .1, Orange); part("Caliper" + W + L, [bevel(cal, .012)], c, (-sd * .3, wy, .12), (0, 0, 0), (0, .38))
for o in [outer, *skin.values()]: bpy.data.objects.remove(o)

# ---------- animation: car at frame 0, jet at frame LAST ----------
root = link(bpy.data.objects.new("Vehicle", None))
for name, (o, p, mv, rot, (t0, t1)) in parts.items():
    if not o.parent: o.parent = root
    o.rotation_mode = "XYZ"; act = bpy.data.actions.new(name)
    for t, k in ((t0, 0), (t1, 1)):
        o.location = p + mv * k; o.rotation_euler = [D(a) * k for a in rot]; o.keyframe_insert("location", frame=t * LAST); o.keyframe_insert("rotation_euler", frame=t * LAST)
    o.location = p
S.frame_set(0)
tris = sum(len(p.vertices) - 2 for o in S.objects if o.type == "MESH" for p in o.data.polygons); print("PARTS", len(parts), "TRIS", tris)

def cycles(w, h, samples):
    R = S.render; R.engine = "CYCLES"; S.cycles.device = "CPU"; S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.max_bounces = 6; R.resolution_x, R.resolution_y = w, h; R.use_persistent_data = True
    S.view_settings.view_transform = "AgX"; S.view_settings.look = "AgX - Medium High Contrast"
    w_ = bpy.data.worlds.new("W"); S.world = w_; w_.use_nodes = True; n, l = w_.node_tree.nodes, w_.node_tree.links; bg = next(x for x in n if x.type == "BACKGROUND")
    tc, sp, rp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeValToRGB"); e = rp.color_ramp.elements; e[0].position, e[0].color = .0, (.95, .42, .2, 1); e[1].position, e[1].color = .7, (.1, .13, .34, 1); k = e.new(.22); k.color = (.62, .3, .36, 1)
    l.new(tc.outputs["Generated"], sp.inputs[0]); l.new(sp.outputs["Z"], rp.inputs[0]); l.new(rp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .8
    for loc, size, power, col in (((5, 3, 5), 3, 700, (1, .75, .5)), ((-5, -3, 4), 4, 420, (.55, .68, 1)), ((0, 0, 7), 5, 300, (1, .9, .85)), ((0, -8, 2), 3, 260, (1, .6, .4))):
        a = bpy.data.lights.new("A", "AREA"); a.size = size; a.energy = power; a.color = col; o = link(bpy.data.objects.new("A", a)); o.location = loc; o.rotation_euler = (Vector((0, 0, .5)) - o.location).to_track_quat("-Z", "Y").to_euler()
    m = mat("Floor", (.03, .032, .04), 0, .22); mesh("Floor", [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], m, smooth=0)
    c = bpy.data.cameras.new("C"); c.lens = 40; o = link(bpy.data.objects.new("C", c)); S.camera = o; return o
def aim(c, loc, at): c.location = loc; c.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

if mode == "look":
    c = cycles(640, 400, 20); S.render.image_settings.file_format = "PNG"; shots = {"front": ((5.2, 6.2, 2.3), (0, .1, .5)), "back": ((-4.2, -7.4, 2.6), (0, -.2, .5)), "side": ((8.4, 0, 1.1), (0, 0, .5)), "top": ((3.5, -3.5, 8.6), (0, 0, .4))}
    for spec in (rest[1:] or ["front:0", "back:0", "side:0", "front:24", "back:24", "front:48", "back:48", "top:48"]):
        k, fr = spec.split(":"); loc, at = shots[k]; fr = int(fr); S.frame_set(fr); s = .62 + .34 * fr / LAST; aim(c, Vector(at) + (Vector(loc) - Vector(at)) * s, at); S.render.filepath = f"{out}/{k}_{fr:02d}.png"; bpy.ops.render.render(write_still=True)
elif mode == "export":
    bpy.ops.wm.save_as_mainfile(filepath=f"{out}/hero.blend", copy=True)   # without the light copies: for the mesh check
    def lite(fr, name):   # one light mesh per pose for the other racers
        S.frame_set(fr); o = join(name, [dup_world(q) for q in list(S.objects) if q.type == "MESH" and not q.name.startswith(("Lite", "Engine", "Caliper"))]); m = o.modifiers.new("D", "DECIMATE"); m.ratio = .15; bpy.context.view_layer.update(); return bake(o, 40)
    def dup_world(q): n = bpy.data.objects.new("t", q.data.copy()); link(n); n.data.transform(q.matrix_world); return n
    for fr, name in ((0, "LiteCar"), (LAST, "LiteJet")): print("PARTS", name, sum(len(p.vertices) - 2 for p in lite(fr, name).data.polygons))
    S.frame_set(0)
    bpy.ops.wm.save_as_mainfile(filepath=f"{out}/vehicle.blend")
    bpy.ops.export_scene.gltf(filepath=f"{out}/vehicle.glb", export_format="GLB", export_animations=True, export_animation_mode="SCENE", export_frame_range=True, export_force_sampling=True, export_apply=True, export_yup=True, export_texcoords=False, export_materials="EXPORT")
