extends RefCounted
# المدينة التجريبية (المرحلة 1): شارع رئيسي وتقاطع، أرصفة، ساحة بنافورة ومدرّج، حديقة، موقف سيارات،
# مبنيان قابلان للدخول (متجر ومقهى) بأبواب فعلية، مبانٍ وأبراج، نخيل وأشجار وإنارة ومقاعد.
# كل ما هنا يُبنى برمجياً من موارد أصلية (بلا ملفات خارجية). الاتجاه: -Z شمالاً، الشارع الرئيسي على محور X.

var doors: Array = []          # {hinge, open, pos, label, angle}
var benches: Array = []        # {seat: Node3D, pos: Vector3, label}
var facade_mats: Array = []    # مواد واجهات تتوهج ليلاً
var lamp_mats: Array = []      # مواد رؤوس الأعمدة
var player_start: Vector3 = Vector3(8.0, 0.2, 14.0)
var animated: Array = []       # عناصر تتحرك كل إطار: {node, kind, ...}
var tex_window: ImageTexture
var tex_lit: ImageTexture
var tex_tile: ImageTexture
var tex_asphalt: ImageTexture
var tex_grass: ImageTexture
const POND_C := Vector2(6.0, 54.0)      # مركز البركة الضحلة في الحديقة (x, z)
const POND_R := Vector2(5.0, 3.5)       # أنصاف الأقطار
var rng := RandomNumberGenerator.new()
var root: Node3D

# ---------- أدوات ----------
func _m(color: Color, rough: float = 0.7, metal: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	m.metallic = metal
	return m

func _tm(tex: Texture2D, scale: Vector3, tint: Color = Color.WHITE, rough: float = 0.8) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = tex
	m.albedo_color = tint
	m.uv1_triplanar = true
	m.uv1_world_triplanar = true
	m.uv1_scale = scale
	m.roughness = rough
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m

func _emit(color: Color, energy: float = 2.0) -> StandardMaterial3D:
	var m := _m(color, 0.4)
	m.emission_enabled = true
	m.emission = color
	m.emission_energy_multiplier = energy
	return m

func _box(parent: Node, size: Vector3, pos: Vector3, mat: Material, solid: bool = true) -> Node3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	if not solid:
		mi.position = pos
		parent.add_child(mi)
		return mi
	var sb := StaticBody3D.new()
	sb.position = pos
	sb.collision_layer = 1
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	sb.add_child(cs)
	sb.add_child(mi)
	parent.add_child(sb)
	return sb

func _cyl(parent: Node, r_top: float, r_bot: float, h: float, pos: Vector3, mat: Material, solid: bool = false) -> Node3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r_top
	cm.bottom_radius = r_bot
	cm.height = h
	cm.radial_segments = 10
	mi.mesh = cm
	mi.material_override = mat
	if not solid:
		mi.position = pos
		parent.add_child(mi)
		return mi
	var sb := StaticBody3D.new()
	sb.position = pos
	sb.collision_layer = 1
	var cs := CollisionShape3D.new()
	var sh := CylinderShape3D.new()
	sh.radius = maxf(r_top, r_bot)
	sh.height = h
	cs.shape = sh
	sb.add_child(cs)
	sb.add_child(mi)
	parent.add_child(sb)
	return sb

func _sphere(parent: Node, r: float, pos: Vector3, mat: Material, sy: float = 1.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = r
	sm.height = r * 2.0
	sm.radial_segments = 12
	sm.rings = 6
	mi.mesh = sm
	mi.material_override = mat
	mi.position = pos
	mi.scale = Vector3(1, sy, 1)
	parent.add_child(mi)
	return mi

# ---------- خامات إجرائية ----------
func _make_tex(w: int, h: int, painter: Callable) -> ImageTexture:
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	painter.call(img)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

func _paint_window(img: Image) -> void:
	img.fill(Color(0.80, 0.84, 0.88))
	for i in range(4):
		for j in range(4):
			var k: float = 0.75 + rng.randf() * 0.25
			var c := Color(0.22 * k, 0.40 * k, 0.58 * k)
			for x in range(6 + i * 30, 6 + i * 30 + 24):
				for y in range(6 + j * 30, 6 + j * 30 + 22):
					var t: float = float(y - (6 + j * 30)) / 22.0
					img.set_pixel(x, y, c.lerp(Color(0.6, 0.78, 0.9), (1.0 - t) * 0.35))

func _paint_lit(img: Image) -> void:
	img.fill(Color(0, 0, 0))
	for i in range(4):
		for j in range(4):
			if rng.randf() < 0.45:
				for x in range(6 + i * 30, 6 + i * 30 + 24):
					for y in range(6 + j * 30, 6 + j * 30 + 22):
						img.set_pixel(x, y, Color(1.0, 0.82, 0.5))

func _paint_tile(img: Image) -> void:
	for tx in range(2):
		for ty in range(2):
			var base: float = 0.60 + rng.randf() * 0.08
			for x in range(tx * 64, tx * 64 + 64):
				for y in range(ty * 64, ty * 64 + 64):
					var edge: bool = (x % 64) < 2 or (y % 64) < 2
					var v: float = base - 0.18 if edge else base + (rng.randf() - 0.5) * 0.03
					img.set_pixel(x, y, Color(v, v * 0.98, v * 0.95))

func _paint_asphalt(img: Image) -> void:
	for x in range(64):
		for y in range(64):
			var v: float = 0.16 + rng.randf() * 0.05
			img.set_pixel(x, y, Color(v, v, v * 1.05))

func _paint_grass(img: Image) -> void:
	for x in range(64):
		for y in range(64):
			var v: float = rng.randf() * 0.08
			img.set_pixel(x, y, Color(0.16 + v, 0.42 + v * 1.4, 0.14 + v))

func _facade(tint: Color) -> StandardMaterial3D:
	var m := _tm(tex_window, Vector3(0.11, 0.07, 0.11), tint, 0.35)
	m.metallic = 0.25
	m.emission_enabled = true
	m.emission_texture = tex_lit
	m.emission_energy_multiplier = 0.0
	facade_mats.append(m)
	return m

# ---------- البناء ----------
func build(parent: Node3D) -> void:
	root = parent
	rng.seed = 20261
	tex_window = _make_tex(128, 128, Callable(self, "_paint_window"))
	tex_lit = _make_tex(128, 128, Callable(self, "_paint_lit"))
	tex_tile = _make_tex(128, 128, Callable(self, "_paint_tile"))
	tex_asphalt = _make_tex(64, 64, Callable(self, "_paint_asphalt"))
	tex_grass = _make_tex(64, 64, Callable(self, "_paint_grass"))
	var city := Node3D.new()
	city.name = "City"
	parent.add_child(city)
	_ground(city)
	_roads(city)
	_plaza(city)
	_park(city)
	_parking(city)
	_buildings(city)
	_street_furniture(city)
	_pond(city)
	_monorail(city)
	_waterfront(city)
	_sky_life(city)
	_bounds(city)

func _ground(p: Node3D) -> void:
	_box(p, Vector3(300, 1, 300), Vector3(0, -0.5, 0), _m(Color(0.25, 0.26, 0.27)))

func _roads(p: Node3D) -> void:
	var asph := _tm(tex_asphalt, Vector3(0.25, 0.25, 0.25), Color.WHITE, 0.9)
	var tile := _tm(tex_tile, Vector3(0.4, 0.4, 0.4), Color(1, 1, 1), 0.55)
	var yellow := _m(Color(0.95, 0.78, 0.15), 0.6)
	var white := _m(Color(0.95, 0.95, 0.95), 0.6)
	# الشارع الرئيسي (X) والشارع العرضي (Z)
	_box(p, Vector3(220, 0.2, 16), Vector3(0, -0.1, 0), asph)
	_box(p, Vector3(16, 0.2, 220), Vector3(0, -0.095, 0), asph)
	# الأرصفة (تحاذي الطريق بنفس المستوى لتسهيل الحركة)
	for sz in [-1, 1]:
		_box(p, Vector3(220, 0.2, 10), Vector3(0, -0.1, 13.0 * sz), tile)
	# خطوط وسط الطريق المتقطعة وممرات المشاة
	for i in range(-17, 18):
		var x: float = i * 6.0
		if absf(x) > 10.0:
			_box(p, Vector3(3.0, 0.02, 0.18), Vector3(x, 0.01, 0), yellow, false)
	for i in range(-17, 18):
		var z: float = i * 6.0
		if absf(z) > 10.0 and absf(z) < 100.0:
			_box(p, Vector3(0.18, 0.02, 3.0), Vector3(0, 0.012, z), yellow, false)
	for k in range(-6, 7):
		_box(p, Vector3(3.2, 0.02, 0.55), Vector3(16, 0.012, k * 1.15), white, false)
		_box(p, Vector3(3.2, 0.02, 0.55), Vector3(-16, 0.012, k * 1.15), white, false)

func _plaza(p: Node3D) -> void:
	var tile := _tm(tex_tile, Vector3(0.4, 0.4, 0.4), Color(0.95, 0.95, 1.0), 0.45)
	var stone := _m(Color(0.72, 0.72, 0.74), 0.6)
	_box(p, Vector3(52, 0.2, 40), Vector3(54, -0.1, 40), tile)
	# النافورة
	_cyl(p, 4.0, 4.2, 0.6, Vector3(50, 0.3, 40), stone, true)
	var water := _emit(Color(0.2, 0.7, 0.9), 0.6)
	water.albedo_color = Color(0.2, 0.6, 0.85, 0.8)
	water.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_cyl(p, 3.6, 3.6, 0.05, Vector3(50, 0.62, 40), water, false)
	_cyl(p, 0.35, 0.5, 2.4, Vector3(50, 1.5, 40), stone, true)
	_sphere(p, 0.55, Vector3(50, 2.8, 40), water)
	# المدرّج: ثماني درجات حقيقية بتصادم (ارتفاع كل درجة 0.15 م) يصعدها اللاعب عبر منطق صعود الدرجات في player.gd
	for i in range(8):
		_box(p, Vector3(1.0, 0.15 * (i + 1), 12), Vector3(62.5 + i * 1.0, 0.075 * (i + 1), 40), stone, true)
	_box(p, Vector3(10, 1.2, 14), Vector3(75, 0.6, 40), stone)
	# سور خفيف على المدرّج الجانبي
	for sz in [-1, 1]:
		_box(p, Vector3(8, 0.6, 0.15), Vector3(66, 0.8, 40 + 6.3 * sz), _m(Color(0.6, 0.62, 0.66), 0.3, 0.6))
	# طاولات ومظلات المقهى على حافة الساحة
	var colors: Array = [Color(0.95, 0.45, 0.25), Color(0.95, 0.8, 0.2), Color(0.9, 0.35, 0.45)]
	for i in range(3):
		var cx: float = 32.0 + i * 7.0
		_cyl(p, 0.04, 0.04, 2.2, Vector3(cx, 1.1, 28), _m(Color(0.3, 0.3, 0.3)), false)
		_cyl(p, 0.05, 1.6, 0.5, Vector3(cx, 2.35, 28), _m(colors[i], 0.8), false)
		_cyl(p, 0.5, 0.5, 0.05, Vector3(cx, 0.75, 28), _m(Color(0.9, 0.9, 0.9)), false)
		for s in [-1, 1]:
			_cyl(p, 0.2, 0.2, 0.45, Vector3(cx + 0.9 * s, 0.22, 28), _m(Color(0.25, 0.25, 0.28)), false)
	# مقاعد الساحة
	_bench(p, Vector3(40, 0, 52), PI)
	_bench(p, Vector3(60, 0, 52), PI)
	_bench(p, Vector3(38, 0, 30), 0.0)

func _park(p: Node3D) -> void:
	var grass := _tm(tex_grass, Vector3(0.5, 0.5, 0.5), Color.WHITE, 0.95)
	var tile := _tm(tex_tile, Vector3(0.4, 0.4, 0.4), Color(0.9, 0.85, 0.75), 0.6)
	_box(p, Vector3(44, 0.2, 40), Vector3(-2, -0.1, 42), grass)
	_box(p, Vector3(3.0, 0.22, 40), Vector3(-2, -0.09, 42), tile, false)
	_box(p, Vector3(44, 0.22, 3.0), Vector3(-2, -0.09, 42), tile, false)
	for i in range(8):
		var a: float = i * TAU / 8.0
		_palm(p, Vector3(-2 + cos(a) * 16.0, 0, 42 + sin(a) * 14.0), rng.randf() * TAU)
	for i in range(6):
		_leafy(p, Vector3(rng.randf_range(-22, 18), 0, rng.randf_range(26, 60)))
	_bench(p, Vector3(-8, 0, 40.2), PI * 0.5)
	_bench(p, Vector3(4, 0, 43.8), -PI * 0.5)
	_bench(p, Vector3(-2, 0, 30), 0.0)
	_flowers(p, Vector3(-14, 0, 52), 10.0, 6.0, 140)
	_flowers(p, Vector3(10, 0, 32), 8.0, 4.0, 90)

func _flowers(p: Node3D, c: Vector3, w: float, d: float, n: int) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	var sm := SphereMesh.new()
	sm.radius = 0.12
	sm.height = 0.24
	sm.radial_segments = 6
	sm.rings = 3
	mm.mesh = sm
	mm.instance_count = n
	var pal: Array = [Color(0.95, 0.3, 0.5), Color(1, 0.8, 0.2), Color(0.85, 0.4, 0.95), Color(1, 0.55, 0.25), Color(1, 1, 1)]
	for i in range(n):
		var t := Transform3D(Basis(), Vector3(c.x + rng.randf_range(-w, w) * 0.5, 0.18 + rng.randf() * 0.15, c.z + rng.randf_range(-d, d) * 0.5))
		mm.set_instance_transform(i, t)
		mm.set_instance_color(i, pal[rng.randi() % pal.size()])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.8
	mi.material_override = m
	p.add_child(mi)
	_box(p, Vector3(w, 0.2, d), Vector3(c.x, 0.1, c.z), _m(Color(0.2, 0.13, 0.08), 1.0), false)

func _parking(p: Node3D) -> void:
	var asph := _tm(tex_asphalt, Vector3(0.25, 0.25, 0.25), Color.WHITE, 0.9)
	var white := _m(Color(0.95, 0.95, 0.95), 0.6)
	_box(p, Vector3(32, 0.2, 14), Vector3(-60, -0.1, -28), asph)
	for i in range(9):
		_box(p, Vector3(0.12, 0.02, 5.0), Vector3(-74 + i * 3.6, 0.012, -28), white, false)

func _enterable(p: Node3D, center: Vector3, size: Vector3, wall_tint: Color, sign_text: String, door_label: String, interior: Color) -> void:
	# مبنى بغرفة داخلية حقيقية: جدران بتصادم، واجهة زجاجية، وباب أمامي يُفتح فعلاً
	var wall := _m(wall_tint, 0.7)
	var glass := _m(Color(0.55, 0.75, 0.9, 0.35), 0.05, 0.3)
	glass.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var t: float = 0.3
	var w: float = size.x
	var d: float = size.z
	var h: float = size.y
	var fz: float = center.z + d * 0.5      # الواجهة الأمامية (نحو +Z)
	var floor_mat := _m(interior, 0.5)
	_box(p, Vector3(w, 0.2, d), Vector3(center.x, 0.0, center.z), floor_mat)
	_box(p, Vector3(w, h, t), Vector3(center.x, h * 0.5, center.z - d * 0.5), wall)
	_box(p, Vector3(t, h, d), Vector3(center.x - w * 0.5, h * 0.5, center.z), wall)
	_box(p, Vector3(t, h, d), Vector3(center.x + w * 0.5, h * 0.5, center.z), wall)
	_box(p, Vector3(w, 0.4, d), Vector3(center.x, h + 0.2, center.z), _m(Color(0.2, 0.22, 0.26), 0.5))
	# الواجهة: فتحة الباب بعرض 1.6 م في المنتصف + زجاج على الجانبين + عتبة علوية
	var gap: float = 1.6
	var side: float = (w - gap) * 0.5
	for s in [-1, 1]:
		var cx: float = center.x + (gap * 0.5 + side * 0.5) * s
		_box(p, Vector3(side, 0.9, t), Vector3(cx, 0.45, fz), wall)
		_box(p, Vector3(side, h - 0.9 - 0.8, t), Vector3(cx, 0.9 + (h - 1.7) * 0.5, fz), glass)
		_box(p, Vector3(side, 0.8, t), Vector3(cx, h - 0.4, fz), wall)
	_box(p, Vector3(gap, h - 2.4, t), Vector3(center.x, 2.4 + (h - 2.4) * 0.5, fz), wall)
	# لوحة المحل
	var lb := Label3D.new()
	lb.text = sign_text
	lb.font_size = 160
	lb.pixel_size = 0.006
	lb.modulate = Color(1.0, 0.8, 0.5)
	lb.outline_modulate = Color(0.3, 0.1, 0.0)
	lb.position = Vector3(center.x, h + 1.1, fz + 0.2)
	p.add_child(lb)
	# الباب (مفصلة على يسار الفتحة)
	var hinge := Node3D.new()
	hinge.position = Vector3(center.x - gap * 0.5, 0.0, fz)
	p.add_child(hinge)
	var door_mat := _m(Color(0.35, 0.28, 0.2), 0.5, 0.1)
	_box(hinge, Vector3(gap, 2.3, 0.1), Vector3(gap * 0.5, 1.15, 0), door_mat)
	_box(hinge, Vector3(0.08, 0.08, 0.3), Vector3(gap - 0.2, 1.1, 0), _m(Color(0.8, 0.8, 0.85), 0.2, 0.9), false)
	doors.append({"hinge": hinge, "open": false, "pos": Vector3(center.x, 0, fz), "label": door_label, "angle": 1.75})
	# الأثاث الداخلي
	_box(p, Vector3(w * 0.5, 1.0, 0.8), Vector3(center.x, 0.6, center.z - d * 0.5 + 1.8), _m(Color(0.45, 0.3, 0.2), 0.6))
	_box(p, Vector3(0.6, 2.0, d * 0.55), Vector3(center.x - w * 0.5 + 0.7, 1.1, center.z + 0.5), _m(Color(0.5, 0.4, 0.3), 0.7))
	var lamp := OmniLight3D.new()
	lamp.position = Vector3(center.x, h - 0.6, center.z)
	lamp.omni_range = maxf(w, d)
	lamp.light_energy = 1.3
	lamp.light_color = Color(1.0, 0.92, 0.8)
	p.add_child(lamp)

func _tower(p: Node3D, x: float, z: float, w: float, d: float, h: float, tint: Color) -> void:
	_box(p, Vector3(w, h, d), Vector3(x, h * 0.5, z), _facade(tint))
	_box(p, Vector3(w * 0.6, 3.0, d * 0.6), Vector3(x, h + 1.5, z), _m(Color(0.3, 0.32, 0.36), 0.4, 0.5))
	if h > 70.0:
		_cyl(p, 0.1, 0.2, 14.0, Vector3(x, h + 10.0, z), _m(Color(0.7, 0.7, 0.75), 0.3, 0.8), false)
		_box(p, Vector3(w, 0.5, 0.2), Vector3(x, h * 0.6, z + d * 0.5 + 0.1), _emit(Color(0.2, 0.9, 1.0), 1.5), false)

func _buildings(p: Node3D) -> void:
	_enterable(p, Vector3(-30, 0, -30), Vector3(14, 4.6, 10), Color(0.86, 0.84, 0.78), "MARKET", "فتح باب المتجر", Color(0.55, 0.45, 0.35))
	_enterable(p, Vector3(2, 0, -30), Vector3(12, 4.6, 9), Color(0.78, 0.55, 0.4), "CAFÉ", "فتح باب المقهى", Color(0.4, 0.3, 0.22))
	var tints: Array = [Color(1, 1, 1), Color(0.85, 0.95, 1.0), Color(1.0, 0.95, 0.85), Color(0.8, 0.85, 0.95)]
	# مبانٍ سكنية وتجارية على الشارع
	_tower(p, 28, -36, 16, 14, 26, tints[0])
	_tower(p, 50, -36, 18, 14, 18, tints[2])
	_tower(p, 74, -36, 16, 16, 34, tints[1])
	_tower(p, -52, -45, 14, 12, 22, tints[3])
	_tower(p, -88, -34, 16, 16, 28, tints[0])
	_tower(p, -86, 40, 16, 26, 24, tints[1])
	_tower(p, -62, 44, 16, 18, 30, tints[2])
	_tower(p, -40, 62, 14, 12, 18, tints[3])
	_tower(p, 30, 66, 14, 12, 22, tints[0])
	_tower(p, 78, 66, 16, 12, 28, tints[1])
	# أبراج الخلفية (أفق المدينة)
	var xs: Array = [-80, -56, -30, -4, 22, 48, 74]
	for i in range(xs.size()):
		var h: float = 55.0 + rng.randf() * 70.0
		_tower(p, xs[i], -92 - rng.randf() * 6.0, 14.0 + rng.randf() * 6.0, 14.0, h, tints[i % 4])
	for i in range(5):
		_tower(p, -70 + i * 36, 96, 16, 14, 45.0 + rng.randf() * 50.0, tints[(i + 1) % 4])

func _palm(p: Node3D, pos: Vector3, rot: float) -> void:
	var trunk := _m(Color(0.45, 0.33, 0.22), 0.9)
	var leaf := _m(Color(0.18, 0.5, 0.2), 0.7)
	var n := Node3D.new()
	n.position = pos
	n.rotation = Vector3(rng.randf_range(-0.05, 0.05), rot, rng.randf_range(-0.05, 0.05))
	p.add_child(n)
	var tb := _cyl(n, 0.13, 0.22, 6.4, Vector3(0, 3.2, 0), trunk, false)
	var sb := StaticBody3D.new()
	sb.collision_layer = 1
	var cs := CollisionShape3D.new()
	var sh := CylinderShape3D.new()
	sh.radius = 0.22
	sh.height = 3.0
	cs.shape = sh
	cs.position = Vector3(0, 1.5, 0)
	sb.add_child(cs)
	n.add_child(sb)
	for i in range(9):
		var fr := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.45, 0.03, 3.0)
		fr.mesh = bm
		fr.material_override = leaf
		var piv := Node3D.new()
		piv.position = Vector3(0, 6.4, 0)
		piv.rotation = Vector3(0, i * TAU / 9.0, 0)
		n.add_child(piv)
		fr.position = Vector3(0, 0, 1.4)
		var tilt := Node3D.new()
		tilt.rotation = Vector3(0.45, 0, 0)
		piv.add_child(tilt)
		tilt.add_child(fr)

func _leafy(p: Node3D, pos: Vector3) -> void:
	var trunk := _m(Color(0.35, 0.25, 0.17), 0.9)
	var leaf := _m(Color(0.2, 0.45 + rng.randf() * 0.1, 0.18), 0.9)
	_cyl(p, 0.18, 0.26, 3.0, pos + Vector3(0, 1.5, 0), trunk, true)
	for i in range(3):
		_sphere(p, 1.6 - i * 0.2, pos + Vector3(rng.randf_range(-0.5, 0.5), 3.4 + i * 0.7, rng.randf_range(-0.5, 0.5)), leaf, 0.85)

func _bench(p: Node3D, pos: Vector3, rot: float) -> void:
	var n := Node3D.new()
	n.position = pos
	n.rotation.y = rot
	p.add_child(n)
	var wood := _m(Color(0.55, 0.36, 0.2), 0.7)
	var metal := _m(Color(0.25, 0.26, 0.3), 0.4, 0.6)
	_box(n, Vector3(1.8, 0.07, 0.5), Vector3(0, 0.45, 0), wood, false)
	_box(n, Vector3(1.8, 0.4, 0.06), Vector3(0, 0.78, 0.25), wood, false)
	for s in [-1, 1]:
		_box(n, Vector3(0.06, 0.45, 0.5), Vector3(0.8 * s, 0.22, 0), metal, false)
	var sb := StaticBody3D.new()
	sb.collision_layer = 1
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(1.8, 0.9, 0.55)
	cs.shape = bs
	cs.position = Vector3(0, 0.45, 0.05)
	sb.add_child(cs)
	n.add_child(sb)
	var seat := Marker3D.new()      # موضع الجلوس عند مستوى الأرض، واجهته -Z (أمام المقعد)
	seat.position = Vector3(0, 0.0, 0.05)
	n.add_child(seat)
	benches.append({"seat": seat, "label": "الجلوس على المقعد"})

func _street_furniture(p: Node3D) -> void:
	var pole := _m(Color(0.22, 0.24, 0.28), 0.4, 0.7)
	for i in range(-5, 6):
		for s in [-1, 1]:
			var x: float = i * 20.0 + 6.0
			if absf(x) < 14.0:
				continue
			var lm := _emit(Color(1.0, 0.9, 0.7), 0.0)
			lamp_mats.append(lm)
			var z: float = 17.0 * s
			_cyl(p, 0.07, 0.1, 6.0, Vector3(x, 3.0, z), pole, true)
			_box(p, Vector3(1.4, 0.08, 0.08), Vector3(x, 6.0, z - 0.7 * s), pole, false)
			_box(p, Vector3(0.5, 0.12, 0.25), Vector3(x, 5.92, z - 1.35 * s), lm, false)
	for i in range(-5, 6):
		var x2: float = i * 14.0 + 3.0
		if absf(x2) < 14.0:
			continue
		for s in [-1, 1]:
			_palm(p, Vector3(x2, 0, 15.0 * s), rng.randf() * TAU)
	# إشارات المرور عند التقاطع (الأخضر مضاء)
	for c in [Vector2(9.5, 9.5), Vector2(-9.5, -9.5)]:
		_cyl(p, 0.08, 0.1, 4.5, Vector3(c.x, 2.25, c.y), pole, true)
		_box(p, Vector3(0.4, 1.0, 0.3), Vector3(c.x, 4.6, c.y), _m(Color(0.1, 0.1, 0.12)), false)
		_sphere(p, 0.11, Vector3(c.x, 4.95, c.y + 0.17), _emit(Color(0.9, 0.1, 0.1), 0.3))
		_sphere(p, 0.11, Vector3(c.x, 4.6, c.y + 0.17), _emit(Color(0.9, 0.7, 0.1), 0.3))
		_sphere(p, 0.11, Vector3(c.x, 4.25, c.y + 0.17), _emit(Color(0.1, 0.9, 0.3), 2.0))
	# لافتة توقف وعلامات
	var stop := _cyl(p, 0.45, 0.45, 0.04, Vector3(-9.5, 2.6, 9.5), _m(Color(0.8, 0.1, 0.1), 0.5), false)
	stop.rotation.x = PI / 2.0
	_cyl(p, 0.04, 0.04, 2.6, Vector3(-9.5, 1.3, 9.5), pole, false)
	# سلال مهملات
	for pos in [Vector3(20, 0.45, 10.5), Vector3(-20, 0.45, -10.5), Vector3(40, 0.45, 22)]:
		_cyl(p, 0.28, 0.25, 0.9, pos, _m(Color(0.2, 0.35, 0.3), 0.6), true)

func _sky_life(p: Node3D) -> void:
	# طائرات مسيّرة مستقبلية تدور فوق المدينة، وسرب طيور (حركة حقيقية بلا ذكاء اصطناعي)
	for i in range(3):
		var d := Node3D.new()
		p.add_child(d)
		_box(d, Vector3(2.4, 0.25, 2.4), Vector3.ZERO, _m(Color(0.75, 0.8, 0.9), 0.3, 0.7), false)
		_box(d, Vector3(1.5, 0.1, 1.5), Vector3(0, 0.2, 0), _emit(Color(0.3, 0.7, 1.0), 2.0), false)
		animated.append({"node": d, "kind": "orbit", "c": Vector3(10.0 * i - 10, 42.0 + i * 8.0, -20.0), "r": 40.0 + i * 12.0, "w": 0.12 + i * 0.03, "t": i * 2.1})
	for i in range(8):
		var b := Node3D.new()
		p.add_child(b)
		var wl := _box(b, Vector3(0.7, 0.03, 0.18), Vector3(-0.35, 0, 0), _m(Color(0.1, 0.1, 0.12)), false)
		var wr := _box(b, Vector3(0.7, 0.03, 0.18), Vector3(0.35, 0, 0), _m(Color(0.1, 0.1, 0.12)), false)
		animated.append({"node": b, "kind": "bird", "c": Vector3(0, 22.0 + (i % 3) * 3.0, 30.0), "r": 30.0 + i * 3.0, "w": 0.35 + (i % 4) * 0.04, "t": i * 0.8, "wl": wl, "wr": wr})

# ---------- إضافات v4 (غير مجرَّبة في Godot بعد) ----------
func _pond(p: Node3D) -> void:
	# بركة ضحلة في الحديقة: حافة حجرية وسطح ماء شفاف غير صلب (المشي فيه يبطئ الشخصية ويغيّر صوت الخطوات)
	var stone := _m(Color(0.7, 0.7, 0.72), 0.6)
	var water := _m(Color(0.2, 0.55, 0.8, 0.6), 0.05, 0.2)
	water.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var rim := _cyl(p, 1.0, 1.0, 0.04, Vector3(POND_C.x, 0.03, POND_C.y), stone, false)
	rim.scale = Vector3(POND_R.x + 0.5, 1.0, POND_R.y + 0.5)
	var w := _cyl(p, 1.0, 1.0, 0.04, Vector3(POND_C.x, 0.06, POND_C.y), water, false)
	w.scale = Vector3(POND_R.x, 1.0, POND_R.y)

func _monorail(p: Node3D) -> void:
	# خط قطار معلّق على ارتفاع 9 م على امتداد المدينة مع قطار يتحرك فعلاً
	var concrete := _m(Color(0.62, 0.64, 0.68), 0.6)
	_box(p, Vector3(216, 0.8, 3.2), Vector3(0, 9.0, -62), concrete, false)
	for i in range(-5, 6):
		if i == 0:
			continue      # لا عمود في منتصف الشارع العرضي
		_cyl(p, 0.6, 0.8, 8.6, Vector3(i * 20.0, 4.3, -62), concrete, true)
	var train := Node3D.new()
	train.position = Vector3(0, 10.4, -62)
	p.add_child(train)
	var body := _m(Color(0.9, 0.93, 0.98), 0.3, 0.4)
	var glass := _emit(Color(0.3, 0.7, 1.0), 0.8)
	for c in range(3):
		_box(train, Vector3(11.0, 2.0, 2.6), Vector3(c * 11.6, 0, 0), body, false)
		_box(train, Vector3(10.0, 0.7, 2.7), Vector3(c * 11.6, 0.3, 0), glass, false)
	animated.append({"node": train, "kind": "train", "c": Vector3.ZERO, "r": 0.0, "w": 9.0, "t": 40.0})

func _waterfront(p: Node3D) -> void:
	# كورنيش بحري شرق المدينة: بحر، رصيف مشاة بسياج بتصادم، يخوت تتمايل، فنار، ودولاب دوّار
	var sea := _m(Color(0.08, 0.38, 0.62, 0.85), 0.05, 0.3)
	sea.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_box(p, Vector3(18, 0.1, 70), Vector3(101, 0.05, 57), sea, false)
	var tile := _tm(tex_tile, Vector3(0.4, 0.4, 0.4), Color(0.95, 0.92, 0.85), 0.5)
	_box(p, Vector3(12, 0.2, 70), Vector3(86, -0.1, 57), tile)
	var rail := _m(Color(0.75, 0.78, 0.82), 0.3, 0.7)
	# أسوار بتصادم تمنع النزول إلى البحر (السباحة غير مُنفّذة بعد)
	_box(p, Vector3(0.3, 1.1, 70), Vector3(92, 0.55, 57), rail)
	_box(p, Vector3(18, 1.1, 0.3), Vector3(101, 0.55, 22), rail)
	_box(p, Vector3(18, 1.1, 0.3), Vector3(101, 0.55, 92), rail)
	for k in range(15):
		_box(p, Vector3(0.12, 1.4, 0.12), Vector3(91.9, 0.7, 22.5 + k * 5.0), rail, false)
	# يخوت
	var hull := _m(Color(0.96, 0.96, 0.98), 0.3, 0.2)
	var trim := _m(Color(0.1, 0.2, 0.4), 0.4)
	for i in range(3):
		var b := Node3D.new()
		b.position = Vector3(99.0 + (i % 2) * 5.0, 0.15, 34.0 + i * 20.0)
		p.add_child(b)
		_box(b, Vector3(3.0, 0.9, 9.0), Vector3(0, 0.2, 0), hull, false)
		_box(b, Vector3(2.0, 0.8, 4.0), Vector3(0, 1.0, -0.5), trim, false)
		_box(b, Vector3(2.2, 0.15, 4.4), Vector3(0, 1.45, -0.5), hull, false)
		animated.append({"node": b, "kind": "bob", "c": b.position, "r": 0.0, "w": 0.0, "t": i * 1.7})
	# فنار
	_cyl(p, 1.3, 2.0, 14.0, Vector3(105, 7.0, 88), _m(Color(0.95, 0.95, 0.95), 0.6), true)
	_cyl(p, 1.35, 1.35, 3.0, Vector3(105, 10.5, 88), _m(Color(0.85, 0.15, 0.15), 0.6), false)
	_sphere(p, 1.1, Vector3(105, 15.2, 88), _emit(Color(1.0, 0.9, 0.5), 2.0))
	# دولاب دوّار على الكورنيش (يدور حول محور X)
	var ferris := Node3D.new()
	ferris.position = Vector3(86, 10.5, 30)
	p.add_child(ferris)
	var fm := _m(Color(0.85, 0.2, 0.3), 0.5, 0.3)
	var gm := [Color(1, 0.8, 0.2), Color(0.2, 0.7, 0.95), Color(0.95, 0.4, 0.6)]
	for i in range(8):
		var spoke := _box(ferris, Vector3(0.15, 0.15, 18.0), Vector3.ZERO, fm, false)
		spoke.rotation.x = i * PI / 8.0
	for i in range(16):
		var a: float = i * TAU / 16.0
		_sphere(ferris, 0.7, Vector3(0, sin(a) * 9.0, cos(a) * 9.0), _m(gm[i % 3], 0.5))
	for sz in [-1, 1]:
		_box(p, Vector3(0.5, 10.5, 0.5), Vector3(86, 5.2, 30 + 3.0 * sz), fm, false)
	animated.append({"node": ferris, "kind": "wheel", "c": Vector3.ZERO, "r": 0.0, "w": 0.15, "t": 0.0})

func _bounds(p: Node3D) -> void:
	# جدران حدود غير مرئية (تصادم فقط). كانت النسخة السابقة ترسم أيضاً مجسمات بمادة شفافة الألوان دون تفعيل الشفافية،
	# فكانت ستظهر جدراناً سوداء بارتفاع 40م؛ أُزيلت.
	for s in [-1, 1]:
		var a := StaticBody3D.new()
		a.collision_layer = 1
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(2, 40, 240)
		cs.shape = bs
		a.position = Vector3(112.0 * s, 20, 0)
		a.add_child(cs)
		p.add_child(a)
		var b := StaticBody3D.new()
		b.collision_layer = 1
		var cs2 := CollisionShape3D.new()
		var bs2 := BoxShape3D.new()
		bs2.size = Vector3(240, 40, 2)
		cs2.shape = bs2
		b.position = Vector3(0, 20, 112.0 * s)
		b.add_child(cs2)
		p.add_child(b)

func in_pond(pos: Vector3) -> bool:
	var dx: float = (pos.x - POND_C.x) / POND_R.x
	var dz: float = (pos.z - POND_C.y) / POND_R.y
	return dx * dx + dz * dz < 1.0

func surface_at(pos: Vector3) -> String:
	if in_pond(pos):
		return "water"
	if pos.x > -24.0 and pos.x < 20.0 and pos.z > 22.0 and pos.z < 62.0:
		return "grass"
	return "pavement"

func zone_name(pos: Vector3) -> String:
	if pos.x > -24.0 and pos.x < 20.0 and pos.z > 22.0 and pos.z < 62.0:
		return "الحديقة العامة"
	if pos.x > 28.0 and pos.z > 20.0 and pos.z < 60.0:
		return "الساحة والنافورة"
	if absf(pos.z) < 18.0:
		return "الشارع الرئيسي"
	if pos.z < -18.0 and pos.z > -40.0:
		return "واجهة المتاجر"
	return "وسط المدينة"

func animate_all(t: float) -> void:
	for a in animated:
		var n: Node3D = a["node"]
		if a["kind"] == "train":
			n.position.x = -104.0 + fposmod(t * a["w"] + a["t"], 208.0)
			continue
		if a["kind"] == "bob":
			n.position.y = a["c"].y + sin(t * 1.2 + a["t"]) * 0.08
			n.rotation.z = sin(t * 0.9 + a["t"]) * 0.03
			continue
		if a["kind"] == "wheel":
			n.rotation.x = t * a["w"]
			continue
		var ang: float = t * a["w"] + a["t"]
		var c: Vector3 = a["c"]
		n.position = Vector3(c.x + cos(ang) * a["r"], c.y + (sin(t * 0.7 + a["t"]) * 1.5 if a["kind"] == "orbit" else sin(t * 1.3 + a["t"]) * 1.2), c.z + sin(ang) * a["r"])
		n.rotation.y = -ang
		if a["kind"] == "bird":
			var fl: float = sin(t * 14.0 + a["t"]) * 0.6
			var wl: Node3D = a["wl"]
			var wr: Node3D = a["wr"]
			wl.rotation.z = fl
			wr.rotation.z = -fl

func set_night(k: float) -> void:     # k من 0 (نهار) إلى 1 (ليل): توهج النوافذ والأعمدة
	for m in facade_mats:
		(m as StandardMaterial3D).emission_energy_multiplier = k * 1.6
	for m in lamp_mats:
		(m as StandardMaterial3D).emission_energy_multiplier = k * 4.0
