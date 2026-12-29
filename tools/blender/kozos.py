"""Közös segédek a Blenderben (bpy) készülő képekhez: háló numpy tömbökből, anyag, vetített kép színnel, normállal és takarással."""
import os
import bpy
import numpy as np


def tiszta():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Raw'
    s.render.threads_mode = 'FIXED'
    s.render.threads = int(os.environ.get('SZAL', '4'))
    w = bpy.data.worlds.new('w')
    s.world = w
    return s


def halo(nev, P, F, uv=None, szin=None, sima=True, anyag=None):
    """P: n×3, F: m×3 vagy m×4 index, uv: n×2, szin: n×4 (tetszőleges adat az anyagnak)."""
    P, F = np.asarray(P, np.float32), np.asarray(F, np.int32)
    me = bpy.data.meshes.new(nev)
    k = F.shape[1]
    me.vertices.add(len(P))
    me.vertices.foreach_set('co', P.ravel())
    me.loops.add(F.size)
    me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
    if uv is not None:
        a = me.attributes.new('uvk', 'FLOAT2', 'POINT')
        a.data.foreach_set('vector', np.asarray(uv, np.float32).ravel())
    if szin is not None:
        a = me.attributes.new('adat', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.asarray(szin, np.float32).ravel())
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.full(len(F), sima))
    ob = bpy.data.objects.new(nev, me)
    bpy.context.scene.collection.objects.link(ob)
    if anyag:
        me.materials.append(anyag)
    return ob


class Anyag:
    """Rövid csomópont-építő: a.n(típus, bemenetek…, beállítás=…) → kimenet."""

    def __init__(self, nev, rough=0.7):
        self.m = bpy.data.materials.new(nev)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')
        self.b = self.t.nodes.new('ShaderNodeBsdfDiffuse')
        self.t.links.new(self.b.outputs[0], self.out.inputs[0])

    def n(self, tip, *be, ki=0, **op):
        q = self.t.nodes.new('ShaderNode' + tip)
        for k, v in op.items():
            setattr(q, k, v)
        for i, v in enumerate(be):
            if v is not None:
                self.kot(v, q.inputs[i])
        return q.outputs[ki]

    def kot(self, v, inp):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, inp)
        else:
            if inp.type == 'RGBA' and hasattr(v, '__len__') and len(v) == 3:
                v = (*v, 1)
            inp.default_value = v

    def mat(self, op, a, b=0.0, c=0.0):
        return self.n('Math', a, b, c, operation=op)

    def kever(self, f, a, b, mod='MIX'):
        q = self.t.nodes.new('ShaderNodeMix')
        q.data_type = 'RGBA'
        q.blend_type = mod
        self.kot(f, q.inputs[0])
        self.kot(a, q.inputs[6])
        self.kot(b, q.inputs[7])
        return q.outputs[2]

    def adat(self, nev='adat'):
        q = self.t.nodes.new('ShaderNodeAttribute')
        q.attribute_name = nev
        s = self.t.nodes.new('ShaderNodeSeparateColor')
        self.t.links.new(q.outputs[0], s.inputs[0])
        return s.outputs[0], s.outputs[1], s.outputs[2]

    def szin(self, c, normal=None):
        self.kot(c, self.b.inputs[0])
        if normal is not None:
            self.kot(normal, self.b.inputs[2])
        return self.m


def kep(ki, W, H, kozep, meret, irany='Z', minta=48, ao=0.35, melyseg=False):
    """Merőleges vetítés. irany Z: felülről, Y: szemből (−Y felől nézve). Eredmény: npz a szín (sRGB), alfa, normál (képsíkhoz képest), takarás tömbbel."""
    s = bpy.context.scene
    cd = bpy.data.cameras.new('k')
    cd.type = 'ORTHO'
    cd.ortho_scale = meret
    cd.clip_end = 1000
    co = bpy.data.objects.new('k', cd)
    s.collection.objects.link(co)
    s.camera = co
    if irany == 'Z':
        co.location = (kozep[0], kozep[1], kozep[2] + 100)
    else:
        co.location = (kozep[0], kozep[1] - 100, kozep[2])
        co.rotation_euler = (np.pi / 2, 0, 0)
    s.render.resolution_x, s.render.resolution_y = W, H
    s.cycles.samples = minta
    s.cycles.use_denoising = False
    s.world.light_settings.distance = ao
    v = s.view_layers[0]
    v.use_pass_normal = v.use_pass_diffuse_color = v.use_pass_ambient_occlusion = True
    v.use_pass_z = melyseg
    f = s.render.image_settings
    f.media_type = 'MULTI_LAYER_IMAGE'
    f.color_depth = '16'
    s.render.filepath = ki
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    return olvas(ki + '.exr' if os.path.exists(ki + '.exr') else ki)


def olvas(ut):
    import OpenEXR
    R = {}
    with OpenEXR.File(ut, separate_channels=True) as f:
        for p in f.parts:
            for k, c in p.channels.items():
                R[k] = c.pixels.astype(np.float32)
    def vesz(*veg):
        o = []
        for v in veg:
            k = [q for q in R if q.lower().endswith(v.lower())]
            assert k, (v, list(R))
            o.append(R[k[0]])
        return np.dstack(o)
    a = vesz('Combined.A')[..., 0]
    q = {'a': a.clip(0, 1), 'c': vesz('Diffuse Color.R', 'Diffuse Color.G', 'Diffuse Color.B'), 'n': vesz('Normal.X', 'Normal.Y', 'Normal.Z'), 'ao': vesz('Ambient Occlusion.R')[..., 0]}
    z = [k for k in R if k.lower().endswith('depth.z') or k.lower().endswith('depth.v')]
    if z:
        q['z'] = R[z[0]]
    return q


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def terit(c, a, lep=11):
    """Az átlátszó képpontok színe a legközelebbi átlátszatlané legyen (ne legyen sötét szegély a kicsinyítésnél)."""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(a < 0.5, return_distances=False, return_indices=True)
    k = np.clip(a, 0, 1)[..., None]
    t = c[i[0], i[1]]
    return np.where(k > 0.5, c, t)


def felez(x, k=2):
    h, w = x.shape[:2]
    return x.reshape(h // k, k, w // k, k, -1).mean((1, 3)).squeeze()
