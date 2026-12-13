extends Node3D
# نموذج شخصية إجرائي (يُبنى من مجسمات بسيطة) مع أنيميشن مبني على المسافة المقطوعة لتجنب الانزلاق.
# الاتجاه الأمامي للنموذج: -Z. الشخصية ذكر بالغ (قميص أسود بحرف A خلفي، جينز، حذاء أبيض) وفق الصورة المرجعية.

var body: Node3D
var head: Node3D
var arm_l: Node3D
var arm_r: Node3D
var hip_l: Node3D
var hip_r: Node3D
var knee_l: Node3D
var knee_r: Node3D
# ألوان الملابس المتاحة للتخصيص (المفتاح يُحفظ في الإعدادات)
const SHIRTS := {"black": Color(0.09, 0.10, 0.13), "white": Color(0.9, 0.9, 0.92), "navy": Color(0.1, 0.15, 0.35),
	"green": Color(0.12, 0.38, 0.25), "red": Color(0.6, 0.12, 0.14), "gray": Color(0.4, 0.42, 0.45)}
const PANTS := {"jeans": Color(0.17, 0.31, 0.48), "black": Color(0.08, 0.08, 0.1), "khaki": Color(0.55, 0.47, 0.33),
	"gray": Color(0.35, 0.36, 0.4)}
var phase: float = 0.0
var _amp: float = 0.0
var _body_y: float = 0.92
const HIP_Y := 0.92

func _mat(color: Color, rough: float = 0.8) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	return m

func _mesh(parent: Node3D, mesh: Mesh, mat: Material, pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi

func _capsule(r: float, h: float) -> CapsuleMesh:
	var c := CapsuleMesh.new()
	c.radius = r
	c.height = h
	return c

func build(shirt: Color = Color(0.09, 0.10, 0.13), pants: Color = Color(0.17, 0.31, 0.48), skin: Color = Color(0.78, 0.60, 0.45), hair: Color = Color(0.05, 0.04, 0.04), logo: bool = true) -> void:
	var m_shirt := _mat(shirt)
	var m_pants := _mat(pants)
	var m_skin := _mat(skin, 0.7)
	var m_hair := _mat(hair, 0.9)
	var m_shoe := _mat(Color(0.95, 0.95, 0.95), 0.6)
	body = Node3D.new()
	body.position = Vector3(0, HIP_Y, 0)
	add_child(body)
	# الجذع والرأس
	var torso_mesh := BoxMesh.new()
	torso_mesh.size = Vector3(0.50, 0.62, 0.27)
	_mesh(body, torso_mesh, m_shirt, Vector3(0, 0.33, 0))
	_mesh(body, _capsule(0.09, 0.26), m_pants, Vector3(0, 0.0, 0))
	head = Node3D.new()
	head.position = Vector3(0, 0.74, 0)
	body.add_child(head)
	var head_mesh := SphereMesh.new()
	head_mesh.radius = 0.12
	head_mesh.height = 0.25
	_mesh(head, head_mesh, m_skin, Vector3(0, 0.1, 0))
	var hair_mesh := SphereMesh.new()
	hair_mesh.radius = 0.125
	hair_mesh.height = 0.2
	_mesh(head, hair_mesh, m_hair, Vector3(0, 0.15, 0.015))
	var neck_mesh := CylinderMesh.new()
	neck_mesh.top_radius = 0.05
	neck_mesh.bottom_radius = 0.055
	neck_mesh.height = 0.1
	_mesh(body, neck_mesh, m_skin, Vector3(0, 0.68, 0))
	if logo:
		var lb := Label3D.new()
		lb.text = "A"
		lb.pixel_size = 0.004
		lb.font_size = 110
		lb.modulate = Color(0.95, 0.95, 0.95)
		lb.position = Vector3(0, 0.38, 0.141)
		body.add_child(lb)
	# الذراعان
	arm_l = _make_arm(-1, m_shirt, m_skin)
	arm_r = _make_arm(1, m_shirt, m_skin)
	# الساقان بمفصلين (ورك وركبة) لدعم الجلوس والانحناء
	var l := _make_leg(-1, m_pants, m_shoe)
	hip_l = l[0]
	knee_l = l[1]
	var r := _make_leg(1, m_pants, m_shoe)
	hip_r = r[0]
	knee_r = r[1]

func _make_arm(side: int, m_shirt: Material, m_skin: Material) -> Node3D:
	var p := Node3D.new()
	p.position = Vector3(0.33 * side, 0.58, 0)
	body.add_child(p)
	_mesh(p, _capsule(0.065, 0.56), m_shirt, Vector3(0, -0.26, 0))
	var hand := SphereMesh.new()
	hand.radius = 0.055
	hand.height = 0.11
	_mesh(p, hand, m_skin, Vector3(0, -0.57, 0))
	return p

func _make_leg(side: int, m_pants: Material, m_shoe: Material) -> Array:
	var hip := Node3D.new()
	hip.position = Vector3(0.12 * side, 0.0, 0)
	body.add_child(hip)
	_mesh(hip, _capsule(0.085, 0.44), m_pants, Vector3(0, -0.21, 0))
	var knee := Node3D.new()
	knee.position = Vector3(0, -0.42, 0)
	hip.add_child(knee)
	_mesh(knee, _capsule(0.07, 0.44), m_pants, Vector3(0, -0.21, 0))
	var shoe := BoxMesh.new()
	shoe.size = Vector3(0.12, 0.08, 0.27)
	_mesh(knee, shoe, m_shoe, Vector3(0, -0.44, -0.05))
	return [hip, knee]

# state: idle | walk_slow | walk | walk_fast | run | jump | fall | crouch | sit
# speed: السرعة الأفقية الفعلية م/ث، terrain: 0 صلب .. 1 رمل/ماء (ركب أعلى وخطوة أقصر)
func animate(delta: float, speed: float, state: String, terrain: float = 0.0) -> void:
	var s: float = clampf(speed, 0.0, 7.0)
	phase += delta * s * (2.2 - terrain * 0.4)
	var target_amp: float = clampf(s / 3.2, 0.0, 1.0) * 0.75 + (0.25 if s > 4.5 else 0.0)
	if state == "idle" or state == "crouch" and s < 0.1 or state == "sit":
		target_amp = 0.0
	_amp = lerpf(_amp, target_amp, clampf(delta * 10.0, 0.0, 1.0))
	var swing: float = sin(phase) * _amp
	var lean: float = 0.0
	var by: float = HIP_Y
	var a_l: float = 0.0
	var a_r: float = 0.0
	var h_l: float = swing
	var h_r: float = -swing
	var k_l: float = maxf(0.0, -cos(phase)) * _amp * (0.9 + terrain * 0.5)
	var k_r: float = maxf(0.0, cos(phase)) * _amp * (0.9 + terrain * 0.5)
	a_l = -swing * 0.9
	a_r = swing * 0.9
	var bob: float = absf(sin(phase)) * 0.035 * _amp
	by += bob
	if s > 4.5:
		lean = -0.16
		a_l = -swing * 1.1 + 0.4
		a_r = swing * 1.1 + 0.4
	match state:
		"jump", "fall":
			h_l = 0.5
			h_r = -0.2
			k_l = 0.9
			k_r = 0.4
			a_l = 2.2
			a_r = 2.0
			by = HIP_Y + 0.02
		"crouch":
			by = 0.64
			h_l = 1.0 + swing * 0.3
			h_r = 1.0 - swing * 0.3
			k_l = 1.7
			k_r = 1.7
			lean = -0.25
			a_l = 0.5
			a_r = 0.5
		"sit":
			by = 0.54
			h_l = 1.5
			h_r = 1.5
			k_l = 1.5
			k_r = 1.5
			a_l = 0.5
			a_r = 0.5
	var k: float = clampf(delta * 14.0, 0.0, 1.0)
	body.position.y = lerpf(body.position.y, by, k)
	body.rotation.x = lerpf(body.rotation.x, lean, k)
	hip_l.rotation.x = lerpf(hip_l.rotation.x, h_l, k)
	hip_r.rotation.x = lerpf(hip_r.rotation.x, h_r, k)
	knee_l.rotation.x = lerpf(knee_l.rotation.x, -k_l, k)
	knee_r.rotation.x = lerpf(knee_r.rotation.x, -k_r, k)
	arm_l.rotation.x = lerpf(arm_l.rotation.x, a_l, k)
	arm_r.rotation.x = lerpf(arm_r.rotation.x, a_r, k)
	head.rotation.x = lerpf(head.rotation.x, -lean * 0.6, k)
