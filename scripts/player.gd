extends CharacterBody3D
# الشخصية القابلة للتحكم خارج المركبة: مشي بطيء/عادي/سريع، ركض، قفز، انحناء، جلوس، وتأثير نوع الأرضية.

const CharacterModel = preload("res://scripts/character_model.gd")

const WALK_SPEEDS := [1.3, 2.0, 3.4]    # بطيء، عادي، سريع (م/ث)
const RUN_SPEED := 6.2
const CROUCH_SPEED := 1.2
const JUMP_SPEED := 5.2
const GRAVITY := 14.0
const STEP_H := 0.35    # أقصى ارتفاع درجة يصعدها اللاعب تلقائياً

var model: Node3D
var shape: CollisionShape3D
var enabled: bool = true
var cam_yaw: float = 0.0
var move_input: Vector2 = Vector2.ZERO   # x يمين، y أمام
var mode: int = 1
var running: bool = false
var crouching: bool = false
var want_jump: bool = false
var sitting: bool = false
var seat: Node3D = null
var surface_fn: Callable = Callable()
var state: String = "idle"
var surface: String = "pavement"
var _vel_h: Vector3 = Vector3.ZERO
var _air_time: float = 0.0
var respawn_pos: Vector3 = Vector3(8, 0.2, 14)
var outfit: String = ""

func _ready() -> void:
	collision_layer = 2          # طبقة اللاعب
	collision_mask = 1 | 4       # العالم + المركبات
	floor_snap_length = 0.4
	shape = CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.75
	shape.shape = cap
	shape.position = Vector3(0, 0.875, 0)
	add_child(shape)
	model = CharacterModel.new()
	add_child(model)
	model.build()

# تغيير ألوان الملابس: يُعاد بناء النموذج (يحتفظ بالاتجاه). المفاتيح من CharacterModel.SHIRTS / PANTS
func apply_outfit(shirt_key: String, pants_key: String) -> void:
	var key: String = shirt_key + "|" + pants_key
	if key == outfit:
		return
	outfit = key
	var rot: float = model.rotation.y
	remove_child(model)
	model.queue_free()
	model = CharacterModel.new()
	add_child(model)
	model.build(CharacterModel.SHIRTS.get(shirt_key, CharacterModel.SHIRTS["black"]), CharacterModel.PANTS.get(pants_key, CharacterModel.PANTS["jeans"]))
	model.rotation.y = rot

func surface_factor() -> float:
	match surface:
		"sand": return 0.72
		"grass": return 0.93
		"water": return 0.6
		_: return 1.0

func terrain_amount() -> float:
	return 1.0 if (surface == "sand" or surface == "water") else 0.0

func set_crouch(on: bool) -> void:
	if crouching == on:
		return
	crouching = on
	var cap: CapsuleShape3D = shape.shape
	cap.height = 1.1 if on else 1.75
	shape.position.y = cap.height * 0.5

func sit_on(s: Node3D) -> void:
	sitting = true
	seat = s
	velocity = Vector3.ZERO
	_vel_h = Vector3.ZERO
	global_position = s.global_position
	model.rotation.y = s.global_rotation.y
	set_crouch(false)
	shape.set_deferred("disabled", true)

func stand_up() -> void:
	if not sitting:
		return
	sitting = false
	var fwd: Vector3 = -seat.global_transform.basis.z
	global_position = seat.global_position + fwd * 0.7
	seat = null
	shape.set_deferred("disabled", false)

# صعود الدرجات: إن اصطدمت الحركة الأفقية بعائق ولم يعد العائق قائماً بعد رفع الشخصية STEP_H، تُرفع فوقه.
func _try_step_up(delta: float) -> void:
	if not is_on_floor() or sitting:
		return
	var hv := Vector3(velocity.x, 0.0, velocity.z)
	if hv.length() < 0.2:
		return
	var motion: Vector3 = hv.normalized() * maxf(hv.length() * delta, 0.08)
	var xf: Transform3D = global_transform
	if not test_move(xf, motion):
		return
	var up := Vector3.UP * STEP_H
	if test_move(xf, up):
		return
	if test_move(xf.translated(up), motion):
		return
	global_position += up

func _physics_process(delta: float) -> void:
	if not enabled:
		return
	if global_position.y < -8.0:      # حماية من السقوط خارج العالم
		global_position = respawn_pos
		velocity = Vector3.ZERO
		_vel_h = Vector3.ZERO
	if surface_fn.is_valid():
		surface = surface_fn.call(global_position)
	if sitting:
		model.animate(delta, 0.0, "sit", 0.0)
		state = "sit"
		return
	var dir := Vector3(move_input.x, 0.0, -move_input.y).rotated(Vector3.UP, cam_yaw)
	var mag: float = minf(1.0, move_input.length())
	var speed: float = WALK_SPEEDS[mode]
	if running and not crouching:
		speed = RUN_SPEED
	if crouching:
		speed = CROUCH_SPEED
	speed *= surface_factor()
	var target := Vector3.ZERO
	if dir.length() > 0.01 and mag > 0.1:
		target = dir.normalized() * speed * mag
	var acc: float = 22.0 if is_on_floor() else 6.0
	_vel_h = _vel_h.move_toward(target, acc * delta)
	velocity.x = _vel_h.x
	velocity.z = _vel_h.z
	if is_on_floor():
		_air_time = 0.0
		velocity.y = -0.5
		if want_jump and not crouching:
			velocity.y = JUMP_SPEED
	else:
		_air_time += delta
		velocity.y -= GRAVITY * delta
	want_jump = false
	_try_step_up(delta)
	move_and_slide()
	var hs: float = Vector2(velocity.x, velocity.z).length()
	if hs > 0.25:
		var ty: float = atan2(-velocity.x, -velocity.z)
		model.rotation.y = lerp_angle(model.rotation.y, ty, clampf(delta * 10.0, 0.0, 1.0))
	# اختيار الحالة (للأنيميشن وللوحة الحركات)
	if not is_on_floor() and _air_time > 0.08:
		state = "jump" if velocity.y > 0.0 else "fall"
	elif crouching:
		state = "crouch"
	elif hs < 0.25:
		state = "idle"
	elif running and hs > 4.0:
		state = "run"
	elif mode == 0:
		state = "walk_slow"
	elif mode == 2:
		state = "walk_fast"
	else:
		state = "walk"
	model.animate(delta, hs, state, terrain_amount())
