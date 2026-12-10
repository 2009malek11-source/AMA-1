extends CharacterBody3D
# سيارة أركيد (نموذج الدراجة) مُحوَّلة من نموذج الفيزياء المُختبَر في Node. الأمام -Z، السائق على اليسار (-X).

var throttle: float = 0.0
var brake: float = 0.0
var steer_in: float = 0.0
var handbrake: bool = false
var driver: bool = false
var speed: float = 0.0
var steer: float = 0.0
var heading: float = 0.0
var vy: float = 0.0
var door: Node3D
var wheels: Array = []
var front_pivots: Array = []
var spin: float = 0.0
const MAX_SPEED := 42.0      # م/ث (~150 كم/س)
const ACCEL := 6.0
const BRAKE := 11.0
const WHEELBASE := 2.6
const GRIP := 1.0
const STEER_REF := 24.0
const GRAVITY := 20.0

func speed_ms() -> float:
	return absf(speed)

func _mat(c: Color, metal: float = 0.5, rough: float = 0.3) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.metallic = metal
	m.roughness = rough
	return m

func _box(parent: Node3D, size: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = size
	mi.mesh = b
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi

func _ready() -> void:
	collision_layer = 4
	collision_mask = 1
	floor_snap_length = 0.4
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(1.9, 0.9, 4.2)
	cs.shape = bs
	cs.position = Vector3(0, 0.75, 0)
	add_child(cs)
	var paint := _mat(Color(0.12, 0.38, 0.95), 0.6, 0.25)
	var glass := _mat(Color(0.05, 0.09, 0.13), 0.3, 0.05)
	var dark := _mat(Color(0.05, 0.05, 0.06), 0.1, 0.8)
	_box(self, Vector3(1.85, 0.55, 4.1), Vector3(0, 0.62, 0), paint)
	_box(self, Vector3(1.6, 0.5, 2.1), Vector3(0, 1.12, 0.25), glass)
	_box(self, Vector3(1.5, 0.06, 1.9), Vector3(0, 1.4, 0.25), paint)
	_box(self, Vector3(1.9, 0.12, 4.15), Vector3(0, 0.38, 0), dark)
	var light := _mat(Color(1.0, 0.95, 0.78), 0.0, 0.2)
	light.emission_enabled = true
	light.emission = Color(1.0, 0.95, 0.78)
	for sx in [-1, 1]:
		_box(self, Vector3(0.4, 0.14, 0.06), Vector3(0.65 * sx, 0.7, -2.07), light)
		_box(self, Vector3(0.4, 0.12, 0.06), Vector3(0.65 * sx, 0.7, 2.07), _mat(Color(0.8, 0.05, 0.05), 0.0, 0.4))
	# باب السائق (مفصلة أمامية) — يُفتح أثناء الدخول والخروج
	door = Node3D.new()
	door.position = Vector3(-0.93, 0.0, -0.55)
	add_child(door)
	_box(door, Vector3(0.05, 0.55, 1.1), Vector3(0, 0.62, 0.55), paint)
	# العجلات: أمامية (توجيه) وخلفية
	for z in [-1.3, 1.3]:
		for sx in [-1, 1]:
			var piv := Node3D.new()
			piv.position = Vector3(0.93 * sx, 0.35, z)
			add_child(piv)
			var spin_node := Node3D.new()
			piv.add_child(spin_node)
			var cyl := CylinderMesh.new()
			cyl.top_radius = 0.35
			cyl.bottom_radius = 0.35
			cyl.height = 0.26
			var mi := MeshInstance3D.new()
			mi.mesh = cyl
			mi.material_override = dark
			mi.rotation.z = PI / 2.0
			spin_node.add_child(mi)
			var rim := CylinderMesh.new()
			rim.top_radius = 0.22
			rim.bottom_radius = 0.22
			rim.height = 0.28
			var rm := MeshInstance3D.new()
			rm.mesh = rim
			rm.material_override = _mat(Color(0.8, 0.84, 0.88), 0.9, 0.2)
			rm.rotation.z = PI / 2.0
			spin_node.add_child(rm)
			wheels.append(spin_node)
			if z < 0.0:
				front_pivots.append(piv)

func driver_door_world() -> Vector3:
	return to_global(Vector3(-1.15, 0.0, 0.0))

func open_door(open: bool) -> void:
	var tw := create_tween()
	tw.tween_property(door, "rotation:y", 1.1 if open else 0.0, 0.3)

func _physics_process(delta: float) -> void:
	heading = rotation.y
	var th: float = throttle if driver else 0.0
	var br: float = brake if driver else (1.0 if absf(speed) > 0.1 else 0.0)
	var v: float = speed
	var a: float = 0.0
	if th > 0.0:
		if v >= -0.2:
			a += ACCEL * th * maxf(0.0, 1.0 - pow(maxf(v, 0.0) / MAX_SPEED, 3.0))
		else:
			a += BRAKE * th
	if br > 0.0:
		if v > 0.4:
			a -= BRAKE * br
		elif driver:
			a -= ACCEL * 0.45 * br * maxf(0.0, 1.0 - absf(v) / (MAX_SPEED * 0.28))
	v += a * delta
	var fr: float = 0.35 + absf(v) * 0.02
	if handbrake or not driver:
		fr += BRAKE * 0.6
	var dv: float = fr * delta
	if absf(v) <= dv:
		if th == 0.0 and br == 0.0 or not driver:
			v = 0.0
	else:
		v -= signf(v) * dv
	var av: float = absf(v)
	var target: float = (steer_in if driver else 0.0) * 0.62 / (1.0 + pow(av / STEER_REF, 2.0))
	steer += (target - steer) * minf(1.0, delta * 8.0)
	var w: float = v * tan(steer) / WHEELBASE if av > 0.05 else 0.0
	var limit: float = 9.8 * GRIP
	if av > 0.5 and absf(w * av) > limit:
		w = signf(w) * limit / av
	rotation.y += w * delta
	var fwd: Vector3 = -global_transform.basis.z
	velocity.x = fwd.x * v
	velocity.z = fwd.z * v
	if is_on_floor():
		vy = -0.5
	else:
		vy -= GRAVITY * delta
	velocity.y = vy
	move_and_slide()
	# بعد التصادم: نقيس السرعة الفعلية على الاتجاه الأمامي
	var real: float = Vector2(velocity.x, velocity.z).dot(Vector2(fwd.x, fwd.z))
	speed = lerpf(real, v, 0.5) if absf(real - v) > 3.0 else v
	spin += speed * delta / 0.35
	for wn in wheels:
		wn.rotation.x = spin
	for p in front_pivots:
		p.rotation.y = steer * 0.9
