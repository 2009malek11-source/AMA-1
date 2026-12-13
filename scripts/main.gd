extends Node3D
# منسّق المرحلة 1: البيئة والإضاءة ووقت اليوم، المدينة، الشخصية، الكاميرا، التفاعل، الصوت، الحفظ.
# لا يحتوي على منطق حركة (في player.gd) ولا على رسم واجهة (في hud.gd): الفصل مقصود لتوسعة المراحل القادمة.

const InputSetup = preload("res://scripts/input_setup.gd")
const City = preload("res://scripts/city.gd")
const Player = preload("res://scripts/player.gd")
const Hud = preload("res://scripts/hud.gd")
const Store = preload("res://scripts/settings_store.gd")
const AudioGen = preload("res://scripts/audio_gen.gd")

const MODE_NAMES := ["مشي بطيء", "مشي عادي", "مشي سريع"]
const LOOK_SENS := 0.0032

var settings: Dictionary = {}
var city
var player
var hud
var rig: Node3D
var arm: SpringArm3D
var cam: Camera3D
var sun: DirectionalLight3D
var env: Environment
var sky_mat: ProceduralSkyMaterial
var yaw: float = 0.0
var elev: float = 0.3
var paused: bool = false
var prompt: String = ""
var _prompt_action: Callable = Callable()
var _time: float = 0.0
var _save_t: float = 0.0
var _last_step: int = 0
var _was_air: bool = false
var _bird_t: float = 5.0
var snd_step: AudioStreamPlayer
var snd_jump: AudioStreamPlayer
var snd_land: AudioStreamPlayer
var snd_bird: AudioStreamPlayer
var dbg: Label
var _dbg_t: float = 10.0
var _dbg_pin: bool = false
var step_streams: Dictionary = {}
var bird_streams: Array = []

func _ready() -> void:
	settings = Store.load_settings()
	InputSetup.setup()
	_apply_saved_keys()
	_make_environment()
	city = City.new()
	city.build(self)
	player = Player.new()
	add_child(player)
	player.global_position = city.player_start
	player.respawn_pos = city.player_start
	player.surface_fn = Callable(city, "surface_at")
	_make_camera()
	_make_audio()
	hud = Hud.new()
	add_child(hud)
	hud.setup(self)
	_load_progress()
	apply_settings()
	_make_debug()
	hud.toast("مدينة صغيرة جميلة وقابلة للاستكشاف", 5.0)

# ---------- البيئة والوقت ----------
func _make_environment() -> void:
	sky_mat = ProceduralSkyMaterial.new()
	var sky := Sky.new()
	sky.sky_material = sky_mat
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.fog_enabled = true
	env.fog_density = 0.0012
	env.glow_enabled = true
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 80.0
	add_child(sun)

func apply_time(t: String) -> void:
	var night_k: float = 0.0
	match t:
		"evening":
			sun.rotation_degrees = Vector3(-9, 70, 0)
			sun.light_energy = 0.9
			sun.light_color = Color(1.0, 0.62, 0.38)
			sky_mat.sky_top_color = Color(0.16, 0.22, 0.5)
			sky_mat.sky_horizon_color = Color(1.0, 0.58, 0.32)
			sky_mat.ground_horizon_color = Color(1.0, 0.58, 0.32)
			sky_mat.ground_bottom_color = Color(0.2, 0.15, 0.18)
			env.fog_light_color = Color(0.95, 0.62, 0.45)
			env.ambient_light_energy = 0.7
			night_k = 0.55
		"night":
			sun.rotation_degrees = Vector3(-35, 35, 0)
			sun.light_energy = 0.15
			sun.light_color = Color(0.55, 0.65, 1.0)
			sky_mat.sky_top_color = Color(0.01, 0.02, 0.07)
			sky_mat.sky_horizon_color = Color(0.05, 0.08, 0.18)
			sky_mat.ground_horizon_color = Color(0.05, 0.08, 0.18)
			sky_mat.ground_bottom_color = Color(0.02, 0.03, 0.05)
			env.fog_light_color = Color(0.04, 0.06, 0.12)
			env.ambient_light_energy = 0.35
			night_k = 1.0
		_:
			sun.rotation_degrees = Vector3(-55, 35, 0)
			sun.light_energy = 1.2
			sun.light_color = Color(1.0, 0.96, 0.88)
			sky_mat.sky_top_color = Color(0.25, 0.5, 0.9)
			sky_mat.sky_horizon_color = Color(0.65, 0.8, 0.95)
			sky_mat.ground_horizon_color = Color(0.7, 0.75, 0.8)
			sky_mat.ground_bottom_color = Color(0.3, 0.3, 0.32)
			env.fog_light_color = Color(0.7, 0.82, 0.95)
			env.ambient_light_energy = 1.0
			night_k = 0.0
	if city:
		city.set_night(night_k)

func apply_key_binding(action: String, code: int) -> void:
	for ev in InputMap.action_get_events(action):
		if ev is InputEventKey:
			InputMap.action_erase_event(action, ev)
	var e := InputEventKey.new()
	e.physical_keycode = code
	InputMap.action_add_event(action, e)

func _apply_saved_keys() -> void:
	var keys: Dictionary = settings.get("keys", {})
	for a in keys.keys():
		if InputMap.has_action(a):
			apply_key_binding(a, int(keys[a]))

func apply_settings() -> void:
	match str(settings["quality"]):
		"low":
			sun.shadow_enabled = false
			get_viewport().msaa_3d = Viewport.MSAA_DISABLED
			env.glow_enabled = false
		"high":
			sun.shadow_enabled = true
			sun.directional_shadow_max_distance = 140.0
			RenderingServer.directional_shadow_atlas_set_size(4096, true)
			get_viewport().msaa_3d = Viewport.MSAA_2X
			env.glow_enabled = true
		_:
			sun.shadow_enabled = true
			sun.directional_shadow_max_distance = 70.0
			RenderingServer.directional_shadow_atlas_set_size(2048, true)
			get_viewport().msaa_3d = Viewport.MSAA_DISABLED
			env.glow_enabled = true
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(float(settings["volume"]), 0.0001)))
	AudioServer.set_bus_mute(0, bool(settings["mute"]))
	apply_time(str(settings["tod"]))
	if player:
		player.apply_outfit(str(settings["shirt"]), str(settings["pants"]))
	if hud:
		hud.apply_settings()

# ---------- الكاميرا ----------
func _make_camera() -> void:
	rig = Node3D.new()
	add_child(rig)
	arm = SpringArm3D.new()
	arm.spring_length = float(settings["cam_dist"])
	arm.collision_mask = 1
	arm.margin = 0.2
	var ss := SphereShape3D.new()
	ss.radius = 0.3
	arm.shape = ss
	rig.add_child(arm)
	cam = Camera3D.new()
	cam.fov = float(settings["fov"])
	cam.far = 1500.0
	arm.add_child(cam)
	cam.current = true
	rig.global_position = city.player_start + Vector3(0, 1.5, 0)

func _update_camera(delta: float) -> void:
	var h: float = 1.1 if player.crouching else 1.55
	var target: Vector3 = player.global_position + Vector3(0, h, 0)
	rig.global_position = rig.global_position.lerp(target, 1.0 - exp(-14.0 * delta))
	rig.rotation = Vector3(-elev, yaw, 0.0)
	arm.spring_length = lerpf(arm.spring_length, float(settings["cam_dist"]), 1.0 - exp(-6.0 * delta))
	cam.fov = float(settings["fov"])

func _unhandled_input(event: InputEvent) -> void:
	if paused:
		return
	var sens: float = LOOK_SENS * float(settings["sens"])
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		yaw -= event.relative.x * sens
		elev = clampf(elev + event.relative.y * sens, -0.25, 1.2)
	elif event is InputEventMouseButton and event.pressed and event.device != -1:
		if event.button_index == MOUSE_BUTTON_LEFT and not OS.has_feature("mobile"):
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif event.button_index == MOUSE_BUTTON_WHEEL_UP:
			settings["cam_dist"] = clampf(float(settings["cam_dist"]) - 0.4, 2.0, 9.0)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			settings["cam_dist"] = clampf(float(settings["cam_dist"]) + 0.4, 2.0, 9.0)

# ---------- الإدخال والحركة ----------
func _make_debug() -> void:
	var cl := CanvasLayer.new()
	cl.layer = 30
	add_child(cl)
	dbg = Label.new()
	dbg.position = Vector2(8, 8)
	dbg.add_theme_font_size_override("font_size", 14)
	dbg.add_theme_color_override("font_color", Color(0.4, 1.0, 0.6))
	cl.add_child(dbg)

# لوحة تشخيص تظهر 10 ثوانٍ عند البدء ثم تُثبَّت/تُخفى بالمفتاح F3 (تساعد على معرفة ما إذا كان العالم يعمل)
func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.physical_keycode == KEY_F3:
		_dbg_pin = not _dbg_pin

func _update_debug(delta: float) -> void:
	_dbg_t -= delta
	dbg.visible = _dbg_pin or _dbg_t > 0.0
	if dbg.visible:
		var p: Vector3 = player.global_position
		dbg.text = "AMA-1 | FPS %d | pos %.1f %.1f %.1f | %s | %s | meshes ok" % [Engine.get_frames_per_second(), p.x, p.y, p.z, player.state, player.surface]

func _process(delta: float) -> void:
	_time += delta
	city.animate_all(_time)
	_update_debug(delta)
	if paused:
		return
	_read_input(delta)
	_update_camera(delta)
	_update_interaction()
	_update_audio(delta)
	_save_t += delta
	if _save_t > 10.0:
		_save_t = 0.0
		save_progress()

func _read_input(delta: float) -> void:
	var mv: Vector2 = Input.get_vector("move_left", "move_right", "move_back", "move_forward")
	mv += hud.move_vec
	if mv.length() > 1.0:
		mv = mv.normalized()
	player.move_input = mv
	player.cam_yaw = yaw
	player.running = Input.is_action_pressed("run") or hud.run_on
	var jump_pressed: bool = Input.is_action_just_pressed("jump") or hud.take("jump")
	if player.sitting:
		if jump_pressed or mv.length() > 0.7:
			_stand()
	elif jump_pressed:
		player.want_jump = true
		if player.is_on_floor():
			snd_jump.play()
	if Input.is_action_just_pressed("mode"):
		player.mode = (player.mode + 1) % 3
		hud.toast(MODE_NAMES[player.mode])
	if Input.is_action_just_pressed("crouch") and not player.sitting:
		player.set_crouch(not player.crouching)
	if Input.is_action_just_pressed("interact") or Input.is_action_just_pressed("sit") or hud.take("interact"):
		_do_interact()
	if Input.is_action_just_pressed("map"):
		hud.toggle_map()
	var look: Vector2 = hud.take_look()
	var rs := Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if rs.length() > 0.2:
		look += rs * 420.0 * delta
	var sens: float = LOOK_SENS * float(settings["sens"])
	yaw -= look.x * sens
	elev = clampf(elev + look.y * sens, -0.25, 1.2)

# ---------- التفاعل ----------
func _update_interaction() -> void:
	prompt = ""
	_prompt_action = Callable()
	if player.sitting:
		prompt = "الوقوف"
		_prompt_action = Callable(self, "_stand")
		return
	var best: float = 99.0
	var p: Vector3 = player.global_position
	for d in city.doors:
		var dist: float = p.distance_to(d["pos"])
		if dist < 2.6 and dist < best:
			best = dist
			prompt = str(d["label"]).replace("فتح", "إغلاق") if d["open"] else str(d["label"])
			_prompt_action = Callable(self, "_toggle_door").bind(d)
	for b in city.benches:
		var s: Node3D = b["seat"]
		var dist2: float = p.distance_to(s.global_position)
		if dist2 < 1.5 and dist2 < best:
			best = dist2
			prompt = str(b["label"])
			_prompt_action = Callable(self, "_sit").bind(b)

func _do_interact() -> void:
	if _prompt_action.is_valid():
		_prompt_action.call()

func _toggle_door(d: Dictionary) -> void:
	var open: bool = not d["open"]
	d["open"] = open
	var tw := create_tween()
	tw.tween_property(d["hinge"], "rotation:y", float(d["angle"]) if open else 0.0, 0.5)

func _sit(b: Dictionary) -> void:
	player.sit_on(b["seat"])

func _stand() -> void:
	player.stand_up()

# ---------- الصوت ----------
func _sound(stream: AudioStream, db: float, autoplay: bool) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.stream = stream
	p.volume_db = db
	add_child(p)
	if autoplay:
		p.play()
	return p

func _make_audio() -> void:
	_sound(AudioGen.wind(), -17.0, true)
	_sound(AudioGen.city_hum(), -20.0, true)
	snd_step = _sound(AudioGen.step("pavement"), -9.0, false)
	snd_jump = _sound(AudioGen.jump(), -10.0, false)
	snd_land = _sound(AudioGen.land(), -8.0, false)
	snd_bird = _sound(AudioGen.bird(0), -18.0, false)
	for s in ["pavement", "grass", "sand", "water"]:
		step_streams[s] = AudioGen.step(s)
	bird_streams = [AudioGen.bird(0), AudioGen.bird(1), AudioGen.bird(2)]

func _update_audio(delta: float) -> void:
	var hs: float = Vector2(player.velocity.x, player.velocity.z).length()
	if player.is_on_floor() and hs > 0.6 and not player.sitting:
		var idx: int = int(floor(player.model.phase / PI))
		if idx != _last_step:
			_last_step = idx
			snd_step.stream = step_streams.get(player.surface, step_streams["pavement"])
			snd_step.pitch_scale = randf_range(0.9, 1.1)
			snd_step.volume_db = -5.0 if player.state == "run" else -9.0
			snd_step.play()
	var air: bool = not player.is_on_floor()
	if _was_air and not air:
		snd_land.play()
	_was_air = air
	_bird_t -= delta
	if _bird_t <= 0.0:
		_bird_t = randf_range(4.0, 9.0)
		if str(settings["tod"]) != "night":
			snd_bird.stream = bird_streams[randi() % bird_streams.size()]
			snd_bird.play()

# ---------- الإيقاف والحفظ ----------
func set_paused(p: bool) -> void:
	paused = p
	player.enabled = not p
	if p:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func quit_game() -> void:
	save_progress()
	get_tree().quit()

func save_progress() -> void:
	if player == null:
		return
	var p: Vector3 = player.global_position
	if player.sitting and player.seat != null:
		p = player.seat.global_position - player.seat.global_transform.basis.z * 0.7
	Store.save_json(Store.SAVE_PATH, {"version": 1, "pos": [p.x, p.y, p.z], "yaw": yaw})

func _load_progress() -> void:
	var d: Dictionary = Store.load_json(Store.SAVE_PATH)
	if d.has("pos") and d["pos"] is Array and d["pos"].size() == 3:
		var v := Vector3(float(d["pos"][0]), float(d["pos"][1]), float(d["pos"][2]))
		if absf(v.x) < 105.0 and absf(v.z) < 105.0 and v.y > -1.0 and v.y < 5.0:
			player.global_position = v
			yaw = float(d.get("yaw", 0.0))
			rig.global_position = v + Vector3(0, 1.5, 0)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_PAUSED:
		save_progress()
