extends CanvasLayer
# واجهة المرحلة 1 (مطابقة لمرجع الصور): شعار + خريطة مصغّرة دائرية + بطاقة المنطقة، أزرار علوية يمين،
# عصا حركة يسار، أزرار ركض/قفز/تفاعل يمين، مؤشر تفاعل، لوحة مفاتيح الحاسوب، قائمة إيقاف وإعدادات حقيقية.
# اللمس متعدد الأصابع تُديره هذه الفئة مركزياً (لا اعتماد على محاكاة الفأرة) لتعمل العصا والأزرار معاً.

const Store = preload("res://scripts/settings_store.gd")
const ACTIONS := [["move_forward", "التقدم"], ["move_back", "الرجوع"], ["move_left", "اليسار"], ["move_right", "اليمين"],
	["run", "الركض"], ["jump", "القفز"], ["interact", "التفاعل"], ["mode", "وضع المشي"], ["crouch", "الانحناء"], ["sit", "الجلوس"], ["map", "الخريطة"]]
const STATE_NAMES := {"idle": "وقوف", "walk_slow": "مشي بطيء", "walk": "مشي", "walk_fast": "مشي سريع", "run": "ركض",
	"jump": "قفز", "fall": "سقوط", "crouch": "انحناء", "sit": "جلوس"}

var main
var canvas: Control
var ui: Control
var panel: PanelContainer
var page: VBoxContainer
var font: Font
var font_b: Font
var logo_tex: Texture2D
var vp: Vector2 = Vector2(1280, 720)
var k: float = 1.0
var ui_a: float = 0.9
var move_vec: Vector2 = Vector2.ZERO
var run_on: bool = false
var is_touch: bool = false
var menu_open: bool = false
var edit_mode: bool = false
var map_open: bool = false
var _look: Vector2 = Vector2.ZERO
var _taps: Dictionary = {}
var touches: Dictionary = {}
var joy_c: Vector2 = Vector2.ZERO
var joy_r: float = 78.0
var knob: Vector2 = Vector2.ZERO
var btns: Dictionary = {}
var top: Dictionary = {}
var done_rect: Rect2 = Rect2()
var mini_c: Vector2 = Vector2.ZERO
var mini_r: float = 60.0
var toast_text: String = ""
var toast_t: float = 0.0
var help_t: float = 16.0
var intro_t: float = 8.0
var sub: SubViewport
var mini_cam: Camera3D
var mini_rect: TextureRect
var _rebind: String = ""
var _rebind_btn: Button
var _sb: StyleBoxFlat

func setup(m) -> void:
	main = m
	layer = 10
	font = load("res://fonts/DejaVuSans.ttf")
	font_b = load("res://fonts/DejaVuSans-Bold.ttf")
	logo_tex = load("res://logo.png")
	is_touch = DisplayServer.is_touchscreen_available() or OS.has_feature("mobile")
	_sb = StyleBoxFlat.new()
	_sb.bg_color = Color(0.05, 0.09, 0.15, 0.78)
	_sb.set_corner_radius_all(14)
	_sb.set_border_width_all(1)
	_sb.border_color = Color(0.4, 0.7, 1.0, 0.35)
	canvas = Control.new()
	canvas.set_anchors_preset(Control.PRESET_FULL_RECT)
	canvas.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(canvas)
	canvas.draw.connect(_draw_hud)
	_make_minimap()
	_make_menu()
	get_viewport().size_changed.connect(_on_size)
	apply_settings()

func _on_size() -> void:
	_layout()

func apply_settings() -> void:
	ui_a = float(main.settings["ui_opacity"])
	_layout()

func _off(n: String) -> Vector2:
	var o: Dictionary = main.settings["offsets"]
	if o.has(n) and o[n] is Array and o[n].size() == 2:
		return Vector2(float(o[n][0]), float(o[n][1]))
	return Vector2.ZERO

# ---------- التخطيط (يتكيف تلقائياً مع حجم الشاشة) ----------
func _layout(size_override: Vector2 = Vector2.ZERO) -> void:
	vp = size_override if size_override != Vector2.ZERO else get_viewport().get_visible_rect().size
	k = clampf(vp.y / 720.0, 0.7, 1.6) * float(main.settings["ui_scale"])
	joy_r = 78.0 * k
	joy_c = Vector2(30.0 * k + joy_r, vp.y - 30.0 * k - joy_r) + _off("joy")
	var br: float = 46.0 * k
	var bx: float = vp.x - 34.0 * k - br
	btns = {
		"run": {"c": Vector2(bx, vp.y - 300.0 * k) + _off("run"), "r": br},
		"jump": {"c": Vector2(bx, vp.y - 190.0 * k) + _off("jump"), "r": br},
		"interact": {"c": Vector2(bx, vp.y - 80.0 * k) + _off("interact"), "r": br}
	}
	var s: float = 58.0 * k
	var x: float = vp.x - 12.0 * k
	top.clear()
	for n in ["stop", "quests", "bag", "menu", "settings"]:
		x -= s
		top[n] = Rect2(Vector2(x, 10.0 * k), Vector2(s, s + 18.0 * k))
		x -= 8.0 * k
	done_rect = Rect2(Vector2(vp.x * 0.5 - 60.0 * k, 12.0 * k), Vector2(120.0 * k, 44.0 * k))
	if map_open:
		var side: float = minf(vp.x, vp.y) * 0.78
		mini_r = side * 0.5
		mini_c = vp * 0.5
	else:
		mini_r = 60.0 * k
		mini_c = Vector2(16.0 * k + mini_r, 78.0 * k + mini_r)
	if mini_rect:
		mini_rect.position = mini_c - Vector2(mini_r, mini_r)
		mini_rect.size = Vector2(mini_r, mini_r) * 2.0

# يُستخدم في الاختبار الآلي: تداخل أو خروج عن الشاشة
func layout_problems() -> Array:
	var probs: Array = []
	var shapes: Dictionary = {}
	shapes["joy"] = Rect2(joy_c - Vector2(joy_r, joy_r), Vector2(joy_r, joy_r) * 2.0)
	for n in btns:
		var b: Dictionary = btns[n]
		var rr: float = b["r"]
		shapes[n] = Rect2(b["c"] - Vector2(rr, rr), Vector2(rr, rr) * 2.0)
	for n in top:
		shapes["top_" + n] = top[n]
	shapes["mini"] = Rect2(mini_c - Vector2(mini_r, mini_r), Vector2(mini_r, mini_r) * 2.0)
	shapes["logo"] = Rect2(Vector2(10.0 * k, 6.0 * k), Vector2(200.0 * k, 64.0 * k))
	var screen := Rect2(Vector2.ZERO, vp)
	var names: Array = shapes.keys()
	for i in range(names.size()):
		var r: Rect2 = shapes[names[i]]
		if not screen.encloses(r):
			probs.append("خارج الشاشة: " + str(names[i]))
		for j in range(i + 1, names.size()):
			if r.intersects(shapes[names[j]]):
				probs.append("تداخل: %s و %s" % [names[i], names[j]])
	return probs

# ---------- الخريطة المصغّرة (عرض علوي حقيقي للمدينة) ----------
func _make_minimap() -> void:
	sub = SubViewport.new()
	sub.size = Vector2i(384, 384)
	sub.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	sub.msaa_3d = Viewport.MSAA_DISABLED
	add_child(sub)
	mini_cam = Camera3D.new()
	mini_cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	mini_cam.size = 110.0
	mini_cam.near = 0.5
	mini_cam.far = 700.0
	sub.add_child(mini_cam)
	mini_rect = TextureRect.new()
	mini_rect.texture = sub.get_texture()
	mini_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mini_rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	mini_rect.stretch_mode = TextureRect.STRETCH_SCALE
	var sh := Shader.new()
	sh.code = "shader_type canvas_item;\nvoid fragment() {\n\tvec2 d = UV - vec2(0.5);\n\tif (dot(d, d) > 0.25) { discard; }\n}\n"
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mini_rect.material = mat
	canvas.add_child(mini_rect)

func toggle_map() -> void:
	map_open = not map_open
	mini_cam.size = 320.0 if map_open else 110.0
	_layout()

func _process(delta: float) -> void:
	if main == null or main.player == null:
		return
	toast_t = maxf(0.0, toast_t - delta)
	help_t -= delta
	intro_t -= delta
	var p: Vector3 = main.player.global_position
	mini_cam.global_position = Vector3(p.x, 300.0, p.z)
	mini_cam.rotation = Vector3(-PI / 2.0, main.yaw, 0.0)
	canvas.queue_redraw()

# ---------- واجهة برمجية للتنسيق ----------
func take(n: String) -> bool:
	if _taps.get(n, false):
		_taps[n] = false
		return true
	return false

func take_look() -> Vector2:
	var l: Vector2 = _look
	_look = Vector2.ZERO
	return l

func toast(t: String, secs: float = 2.6) -> void:
	toast_text = t
	toast_t = secs

func _key_text(action: String) -> String:
	for ev in InputMap.action_get_events(action):
		if ev is InputEventKey:
			return OS.get_keycode_string(ev.physical_keycode)
	return "—"

func _has_key(action: String, code: int) -> bool:
	for ev in InputMap.action_get_events(action):
		if ev is InputEventKey and ev.physical_keycode == code:
			return true
	return false

# ---------- الرسم ----------
func _a(c: Color) -> Color:
	return Color(c.r, c.g, c.b, c.a * ui_a)

func _txt(text: String, pos: Vector2, size: int, col: Color, bold: bool = false, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_LEFT, width: float = -1.0) -> void:
	canvas.draw_string(font_b if bold else font, pos, text, align, width, size, col)

func _tw(text: String, size: int) -> float:
	return font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x

func _pill(center: Vector2, text: String, size: int, col: Color = Color(1, 1, 1)) -> void:
	var w: float = _tw(text, size) + 40.0 * k
	var r := Rect2(center - Vector2(w * 0.5, size * 0.95), Vector2(w, size * 1.9))
	canvas.draw_style_box(_sb, r)
	_txt(text, Vector2(r.position.x, center.y + size * 0.35), size, col, true, HORIZONTAL_ALIGNMENT_CENTER, w)

func _btn_visible(n: String) -> bool:
	if not (is_touch or edit_mode):
		return false
	return n != "interact" or main.prompt != "" or edit_mode

func _draw_hud() -> void:
	if main == null or main.player == null:
		return
	var p = main.player
	if map_open:
		canvas.draw_rect(Rect2(Vector2.ZERO, vp), Color(0, 0, 0, 0.55))
		canvas.draw_arc(mini_c, mini_r + 3.0, 0.0, TAU, 72, Color(0.35, 0.75, 1.0), 4.0 * k)
		_arrow(mini_c, 16.0 * k)
		_pill(Vector2(vp.x * 0.5, 40.0 * k), "الخريطة — اضغط %s للإغلاق" % _key_text("map"), int(20.0 * k))
		return
	# الشعار
	if logo_tex:
		canvas.draw_texture_rect(logo_tex, Rect2(Vector2(10.0 * k, 6.0 * k), Vector2(62.0 * k, 62.0 * k)), false)
	_txt("AMA-1", Vector2(78.0 * k, 42.0 * k), int(30.0 * k), Color(1, 1, 1), true)
	_txt("Open World", Vector2(80.0 * k, 62.0 * k), int(14.0 * k), Color(0.7, 0.85, 1.0))
	# الخريطة المصغّرة
	canvas.draw_arc(mini_c, mini_r + 2.0 * k, 0.0, TAU, 64, Color(0.35, 0.75, 1.0, 0.95), 3.0 * k)
	var np: Vector2 = mini_c + Vector2(sin(main.yaw), -cos(main.yaw)) * (mini_r - 10.0 * k)
	canvas.draw_circle(np, 10.0 * k, Color(0.05, 0.1, 0.2, 0.9))
	_txt("N", np + Vector2(-6.0 * k, 6.0 * k), int(16.0 * k), Color.WHITE, true)
	_arrow(mini_c, 11.0 * k)
	# بطاقة المنطقة والحالة
	var zr := Rect2(Vector2(12.0 * k, mini_c.y + mini_r + 10.0 * k), Vector2(200.0 * k, 46.0 * k))
	canvas.draw_style_box(_sb, zr)
	_txt(main.city.zone_name(p.global_position), Vector2(zr.position.x, zr.position.y + 20.0 * k), int(17.0 * k), Color.WHITE, true, HORIZONTAL_ALIGNMENT_CENTER, zr.size.x)
	_txt(str(STATE_NAMES.get(p.state, "")), Vector2(zr.position.x, zr.position.y + 39.0 * k), int(13.0 * k), Color(0.7, 0.85, 1.0), false, HORIZONTAL_ALIGNMENT_CENTER, zr.size.x)
	# الأزرار العلوية
	var labels: Dictionary = {"stop": "إيقاف", "quests": "المهام", "bag": "المخزون", "menu": "القائمة", "settings": "الإعدادات"}
	for n in top:
		var r: Rect2 = top[n]
		var dim: bool = n == "quests" or n == "bag"
		canvas.draw_style_box(_sb, Rect2(r.position, Vector2(r.size.x, r.size.x)))
		_icon(n, r.position + Vector2(r.size.x, r.size.x) * 0.5, r.size.x * 0.27, Color(1, 1, 1, 0.4 if dim else 0.95))
		_txt(labels[n], Vector2(r.position.x, r.end.y - 3.0 * k), int(11.0 * k), Color(1, 1, 1, 0.5 if dim else 1.0), true, HORIZONTAL_ALIGNMENT_CENTER, r.size.x)
	# العصا والأزرار
	if is_touch or edit_mode:
		canvas.draw_circle(joy_c, joy_r, _a(Color(0.5, 0.55, 0.62, 0.3)))
		canvas.draw_arc(joy_c, joy_r, 0.0, TAU, 48, _a(Color(1, 1, 1, 0.4)), 2.0 * k)
		for d in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
			_tri(joy_c + d * joy_r * 0.74, d, joy_r * 0.11, _a(Color(1, 1, 1, 0.55)))
		canvas.draw_circle(joy_c + knob * 0.6, joy_r * 0.36, _a(Color(0.92, 0.94, 0.98, 0.92)))
	for n in btns:
		if not _btn_visible(n):
			continue
		var b: Dictionary = btns[n]
		var c: Vector2 = b["c"]
		var rr: float = b["r"]
		canvas.draw_circle(c, rr, _a(Color(0.08, 0.1, 0.14, 0.6)))
		var on: bool = n == "run" and run_on
		canvas.draw_arc(c, rr, 0.0, TAU, 40, _a(Color(0.3, 1.0, 0.6, 0.95) if on else Color(1, 1, 1, 0.45)), 3.0 * k)
		_icon(n, c, rr * 0.5, _a(Color(1, 1, 1, 0.95)))
	if is_touch and main.prompt != "":
		var ic: Vector2 = btns["interact"]["c"]
		_txt(main.prompt, Vector2(ic.x - btns["interact"]["r"] - 260.0 * k, ic.y + 6.0 * k), int(18.0 * k), Color(1, 1, 1), true, HORIZONTAL_ALIGNMENT_RIGHT, 250.0 * k)
	# مؤشر التفاعل على الحاسوب
	if not is_touch and main.prompt != "":
		var cc := Vector2(vp.x * 0.5, vp.y * 0.72)
		var w: float = _tw(main.prompt, int(20.0 * k)) + 110.0 * k
		canvas.draw_style_box(_sb, Rect2(cc - Vector2(w * 0.5, 26.0 * k), Vector2(w, 52.0 * k)))
		canvas.draw_circle(cc + Vector2(w * 0.5 - 30.0 * k, 0), 18.0 * k, Color(1, 1, 1, 0.95))
		_txt(_key_text("interact"), cc + Vector2(w * 0.5 - 44.0 * k, 7.0 * k), int(20.0 * k), Color(0.05, 0.1, 0.2), true, HORIZONTAL_ALIGNMENT_CENTER, 28.0 * k)
		_txt(main.prompt, Vector2(cc.x - w * 0.5, cc.y + 7.0 * k), int(20.0 * k), Color.WHITE, true, HORIZONTAL_ALIGNMENT_CENTER, w - 60.0 * k)
	# لوحة مفاتيح الحاسوب
	if not is_touch and help_t > 0.0 and not edit_mode:
		var al: float = clampf(help_t / 3.0, 0.0, 1.0)
		var hr := Rect2(Vector2(vp.x * 0.5 - 190.0 * k, vp.y - 190.0 * k), Vector2(380.0 * k, 172.0 * k))
		canvas.draw_style_box(_sb, hr)
		_txt("أهم الأزرار على الحاسوب", Vector2(hr.position.x, hr.position.y + 28.0 * k), int(18.0 * k), Color(1, 1, 1, al), true, HORIZONTAL_ALIGNMENT_CENTER, hr.size.x)
		var rows: Array = [["الحركة", "%s %s %s %s" % [_key_text("move_left"), _key_text("move_forward"), _key_text("move_back"), _key_text("move_right")]],
			["الركض", _key_text("run")], ["القفز", _key_text("jump")], ["التفاعل", _key_text("interact")], ["القائمة", "Esc"]]
		for i in range(rows.size()):
			var y: float = hr.position.y + 54.0 * k + i * 22.0 * k
			_txt(str(rows[i][0]), Vector2(hr.end.x - 130.0 * k, y), int(15.0 * k), Color(0.75, 0.85, 1.0, al), false, HORIZONTAL_ALIGNMENT_RIGHT, 120.0 * k)
			_txt(str(rows[i][1]), Vector2(hr.position.x + 16.0 * k, y), int(15.0 * k), Color(1, 1, 1, al), true)
	# شريط الترحيب وشعار سفلي
	if intro_t > 0.0:
		var yy: float = vp.y - 230.0 * k if (not is_touch and help_t > 0.0) else vp.y - 60.0 * k
		_pill(Vector2(vp.x * 0.5, yy), "مدينة صغيرة جميلة وقابلة للاستكشاف", int(20.0 * k), Color(0.7, 0.9, 1.0))
	elif not is_touch:
		_txt("AMA-1  |  Realistic · Modern · Immersive", Vector2(14.0 * k, vp.y - 12.0 * k), int(13.0 * k), Color(1, 1, 1, 0.75))
	if toast_t > 0.0:
		_pill(Vector2(vp.x * 0.5, vp.y * 0.2), toast_text, int(20.0 * k))
	if edit_mode:
		canvas.draw_style_box(_sb, done_rect)
		_txt("تم", Vector2(done_rect.position.x, done_rect.position.y + 30.0 * k), int(22.0 * k), Color(0.4, 1.0, 0.6), true, HORIZONTAL_ALIGNMENT_CENTER, done_rect.size.x)
		_pill(Vector2(vp.x * 0.5, 84.0 * k), "اسحب العناصر لتغيير مواضعها", int(16.0 * k))

func _arrow(c: Vector2, s: float) -> void:
	canvas.draw_colored_polygon(PackedVector2Array([c + Vector2(0, -s * 1.2), c + Vector2(s * 0.9, s), c + Vector2(0, s * 0.45), c + Vector2(-s * 0.9, s)]), Color(0.25, 0.65, 1.0))

func _tri(c: Vector2, d: Vector2, s: float, col: Color) -> void:
	var n := Vector2(-d.y, d.x)
	canvas.draw_colored_polygon(PackedVector2Array([c + d * s, c - d * s * 0.6 + n * s * 0.8, c - d * s * 0.6 - n * s * 0.8]), col)

# أيقونات تخطيطية مرسومة بالشيفرة (SVG-like): بلا صور ولا إيموجي
func _icon(kind: String, c: Vector2, s: float, col: Color) -> void:
	var w: float = maxf(2.0, 2.4 * k)
	match kind:
		"stop":
			canvas.draw_arc(c, s * 0.8, deg_to_rad(-55), deg_to_rad(235), 32, col, w)
			canvas.draw_line(c + Vector2(0, -s * 1.0), c + Vector2(0, -s * 0.15), col, w)
		"quests":
			canvas.draw_rect(Rect2(c + Vector2(-s * 0.8, -s * 0.15), Vector2(s * 1.6, s * 0.95)), col, false, w)
			canvas.draw_rect(Rect2(c + Vector2(-s * 0.9, -s * 0.55), Vector2(s * 1.8, s * 0.4)), col, false, w)
			canvas.draw_line(c + Vector2(0, -s * 0.55), c + Vector2(0, s * 0.8), col, w)
		"bag":
			canvas.draw_rect(Rect2(c + Vector2(-s * 0.7, -s * 0.35), Vector2(s * 1.4, s * 1.15)), col, false, w)
			canvas.draw_arc(c + Vector2(0, -s * 0.35), s * 0.35, PI, TAU, 16, col, w)
			canvas.draw_rect(Rect2(c + Vector2(-s * 0.4, s * 0.1), Vector2(s * 0.8, s * 0.4)), col, false, w)
		"menu":
			for i in range(3):
				var h: float = s * (0.5 + i * 0.5)
				canvas.draw_rect(Rect2(c + Vector2(-s * 0.7 + i * s * 0.5, s * 0.8 - h), Vector2(s * 0.34, h)), col)
		"settings":
			canvas.draw_arc(c, s * 0.5, 0.0, TAU, 24, col, w)
			for i in range(8):
				var a: float = i * TAU / 8.0
				canvas.draw_line(c + Vector2(cos(a), sin(a)) * s * 0.7, c + Vector2(cos(a), sin(a)) * s * 1.0, col, w * 1.6)
		"run":
			canvas.draw_circle(c + Vector2(s * 0.25, -s * 0.8), s * 0.2, col)
			canvas.draw_line(c + Vector2(s * 0.15, -s * 0.5), c + Vector2(-s * 0.1, s * 0.1), col, w)
			canvas.draw_line(c + Vector2(s * 0.1, -s * 0.35), c + Vector2(s * 0.7, -s * 0.1), col, w)
			canvas.draw_line(c + Vector2(s * 0.1, -s * 0.35), c + Vector2(-s * 0.5, -s * 0.1), col, w)
			canvas.draw_line(c + Vector2(-s * 0.1, s * 0.1), c + Vector2(s * 0.5, s * 0.5), col, w)
			canvas.draw_line(c + Vector2(-s * 0.1, s * 0.1), c + Vector2(-s * 0.6, s * 0.7), col, w)
		"jump":
			canvas.draw_circle(c + Vector2(0, -s * 0.85), s * 0.2, col)
			canvas.draw_line(c + Vector2(0, -s * 0.6), c + Vector2(0, s * 0.1), col, w)
			canvas.draw_line(c + Vector2(0, -s * 0.5), c + Vector2(-s * 0.6, -s * 0.9), col, w)
			canvas.draw_line(c + Vector2(0, -s * 0.5), c + Vector2(s * 0.6, -s * 0.9), col, w)
			canvas.draw_line(c + Vector2(0, s * 0.1), c + Vector2(-s * 0.4, s * 0.5), col, w)
			canvas.draw_line(c + Vector2(0, s * 0.1), c + Vector2(s * 0.4, s * 0.5), col, w)
		"interact":
			canvas.draw_rect(Rect2(c + Vector2(-s * 0.45, -s * 0.05), Vector2(s * 0.9, s * 0.8)), col, false, w)
			for i in range(4):
				canvas.draw_line(c + Vector2(-s * 0.35 + i * s * 0.23, -s * 0.05), c + Vector2(-s * 0.35 + i * s * 0.23, -s * 0.8), col, w)
			canvas.draw_line(c + Vector2(-s * 0.45, s * 0.2), c + Vector2(-s * 0.8, -s * 0.2), col, w)

# ---------- مدير اللمس والفأرة ----------
func _hit_circle(pos: Vector2, c: Vector2, r: float) -> bool:
	return pos.distance_to(c) <= r

func _press(id: int, pos: Vector2) -> bool:
	if edit_mode:
		if done_rect.has_point(pos):
			edit_mode = false
			Store.save_settings(main.settings)
			return true
		if _hit_circle(pos, joy_c, joy_r):
			touches[id] = {"role": "edit", "name": "joy"}
			return true
		for n in btns:
			if _hit_circle(pos, btns[n]["c"], btns[n]["r"]):
				touches[id] = {"role": "edit", "name": n}
				return true
		return false
	for n in top:
		if top[n].has_point(pos):
			_top_action(n)
			return true
	if is_touch:
		if _hit_circle(pos, joy_c, joy_r * 1.35):
			touches[id] = {"role": "joy"}
			_update_joy(pos)
			return true
		for n in btns:
			if _btn_visible(n) and _hit_circle(pos, btns[n]["c"], btns[n]["r"] * 1.15):
				touches[id] = {"role": "btn", "name": n}
				_btn_press(n)
				return true
		if pos.x > vp.x * 0.35 and id != -100:
			touches[id] = {"role": "look"}
			return true
	return false

func _release(id: int) -> void:
	if not touches.has(id):
		return
	var t: Dictionary = touches[id]
	if t["role"] == "joy":
		move_vec = Vector2.ZERO
		knob = Vector2.ZERO
	elif t["role"] == "edit":
		Store.save_settings(main.settings)
	touches.erase(id)

func _drag(id: int, pos: Vector2, rel: Vector2) -> void:
	if not touches.has(id):
		return
	var t: Dictionary = touches[id]
	match t["role"]:
		"joy":
			_update_joy(pos)
		"look":
			_look += rel
		"edit":
			var o: Dictionary = main.settings["offsets"]
			var cur: Vector2 = _off(t["name"]) + rel
			o[t["name"]] = [cur.x, cur.y]
			_layout()

func _update_joy(pos: Vector2) -> void:
	var d: Vector2 = pos - joy_c
	if d.length() > joy_r:
		d = d.normalized() * joy_r
	knob = d
	var v := Vector2(d.x, -d.y) / joy_r
	move_vec = Vector2.ZERO if v.length() < 0.12 else v

func _btn_press(n: String) -> void:
	match n:
		"run":
			run_on = not run_on
		"jump":
			_taps["jump"] = true
		"interact":
			_taps["interact"] = true

func _top_action(n: String) -> void:
	match n:
		"stop":
			open_menu("quit")
		"menu":
			open_menu("pause")
		"settings":
			open_menu("settings")
		"quests":
			toast("المهام: مستقبلاً")
		"bag":
			toast("المخزون: يأتي لاحقاً")

func _input(event: InputEvent) -> void:
	if main == null:
		return
	if menu_open:
		if _rebind != "" and event is InputEventKey and event.pressed and not event.echo:
			get_viewport().set_input_as_handled()
			if event.physical_keycode == KEY_ESCAPE:
				_cancel_rebind()
			else:
				_apply_rebind(event.physical_keycode)
			return
		if event.is_action_pressed("pause", false) and _rebind == "":
			get_viewport().set_input_as_handled()
			close_menu()
		return
	if event.is_action_pressed("pause", false):
		get_viewport().set_input_as_handled()
		open_menu("pause")
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			if _press(event.index, event.position):
				get_viewport().set_input_as_handled()
		else:
			_release(event.index)
	elif event is InputEventScreenDrag:
		_drag(event.index, event.position, event.relative)
	elif event is InputEventMouseButton and event.device != -1:
		if event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
				if _press(-100, event.position):
					get_viewport().set_input_as_handled()
			elif not event.pressed:
				_release(-100)
	elif event is InputEventMouseMotion and event.device != -1 and touches.has(-100):
		_drag(-100, event.position, event.relative)

# ---------- القوائم (واجهات Control حقيقية بخط عربي مضمَّن) ----------
func _make_theme() -> Theme:
	var th := Theme.new()
	th.default_font = font
	th.default_font_size = 22
	var pb := StyleBoxFlat.new()
	pb.bg_color = Color(0.05, 0.09, 0.15, 0.97)
	pb.set_corner_radius_all(18)
	pb.set_content_margin_all(22)
	th.set_stylebox("panel", "PanelContainer", pb)
	var cols: Dictionary = {"normal": Color(0.12, 0.2, 0.32), "hover": Color(0.18, 0.3, 0.48), "pressed": Color(0.12, 0.5, 0.38), "focus": Color(0.18, 0.3, 0.48)}
	for st in cols.keys():
		var b := StyleBoxFlat.new()
		b.bg_color = cols[st]
		b.set_corner_radius_all(10)
		b.set_content_margin_all(10)
		th.set_stylebox(st, "Button", b)
	return th

func _make_menu() -> void:
	ui = Control.new()
	ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui.visible = false
	ui.theme = _make_theme()
	ui.layout_direction = Control.LAYOUT_DIRECTION_RTL
	add_child(ui)
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.6)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui.add_child(dim)
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui.add_child(cc)
	panel = PanelContainer.new()
	cc.add_child(panel)
	page = VBoxContainer.new()
	page.add_theme_constant_override("separation", 10)
	panel.add_child(page)

func open_menu(which: String) -> void:
	for c in page.get_children():
		page.remove_child(c)
		c.queue_free()
	match which:
		"settings":
			_build_settings()
		"quit":
			_build_quit()
		_:
			_build_pause()
	menu_open = true
	ui.visible = true
	touches.clear()
	move_vec = Vector2.ZERO
	knob = Vector2.ZERO
	main.set_paused(true)

func close_menu() -> void:
	_rebind = ""
	menu_open = false
	ui.visible = false
	Store.save_settings(main.settings)
	main.set_paused(false)

func _label(t: String, size: int = 22) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_size_override("font_size", size)
	return l

func _title(t: String) -> Label:
	var l := _label(t, 30)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_color_override("font_color", Color(0.5, 0.85, 1.0))
	return l

func _section(t: String) -> Label:
	var l := _label(t, 20)
	l.add_theme_color_override("font_color", Color(0.4, 1.0, 0.7))
	return l

func _button(t: String, cb: Callable) -> Button:
	var b := Button.new()
	b.text = t
	b.pressed.connect(cb)
	return b

func _build_pause() -> void:
	page.add_child(_title("قائمة الإيقاف"))
	page.add_child(_button("متابعة اللعب", close_menu))
	page.add_child(_button("الإعدادات", func(): open_menu("settings")))
	page.add_child(_button("الخريطة", _open_map_from_menu))
	page.add_child(_button("إنهاء اللعبة", func(): open_menu("quit")))

func _open_map_from_menu() -> void:
	close_menu()
	if not map_open:
		toggle_map()

func _build_quit() -> void:
	page.add_child(_title("إنهاء اللعبة؟"))
	page.add_child(_label("سيُحفظ تقدمك تلقائياً."))
	page.add_child(_button("نعم، إنهاء", main.quit_game))
	page.add_child(_button("لا، رجوع", close_menu))

func _build_settings() -> void:
	page.add_child(_title("الإعدادات"))
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(660, minf(vp.y * 0.72, 560.0))
	page.add_child(sc)
	var box := VBoxContainer.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.add_theme_constant_override("separation", 8)
	sc.add_child(box)
	box.add_child(_section("الرسومات"))
	_option(box, "الجودة", "quality", [["low", "منخفضة"], ["medium", "متوسطة"], ["high", "عالية"]])
	_option(box, "وقت اليوم", "tod", [["day", "نهار"], ["evening", "مساء"], ["night", "ليل"]])
	box.add_child(_section("مظهر الشخصية"))
	_option(box, "لون القميص", "shirt", [["black", "أسود"], ["white", "أبيض"], ["navy", "كحلي"], ["green", "أخضر"], ["red", "أحمر"], ["gray", "رمادي"]])
	_option(box, "لون البنطال", "pants", [["jeans", "جينز"], ["black", "أسود"], ["khaki", "كاكي"], ["gray", "رمادي"]])
	box.add_child(_section("الصوت"))
	_slider(box, "مستوى الصوت", "volume", 0.0, 1.0, 0.05)
	_check(box, "كتم الصوت", "mute")
	box.add_child(_section("الكاميرا"))
	_slider(box, "الحساسية", "sens", 0.3, 2.5, 0.05)
	_slider(box, "المسافة", "cam_dist", 2.0, 9.0, 0.1)
	_slider(box, "مجال الرؤية", "fov", 55.0, 95.0, 1.0)
	box.add_child(_section("أزرار اللمس"))
	_slider(box, "حجم الأزرار", "ui_scale", 0.7, 1.5, 0.05)
	_slider(box, "الشفافية", "ui_opacity", 0.3, 1.0, 0.05)
	box.add_child(_button("تعديل أماكن الأزرار (اسحبها)", _start_edit))
	box.add_child(_button("إعادة الأماكن الافتراضية", _reset_offsets))
	box.add_child(_section("المفاتيح (اضغط ثم اختر مفتاحاً)"))
	for a in ACTIONS:
		var row := HBoxContainer.new()
		var lb := _label(str(a[1]))
		lb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var kb := Button.new()
		kb.text = _key_text(a[0])
		kb.custom_minimum_size = Vector2(170, 0)
		kb.pressed.connect(_start_rebind.bind(a[0], kb))
		row.add_child(lb)
		row.add_child(kb)
		box.add_child(row)
	page.add_child(_button("رجوع", func(): open_menu("pause")))

func _option(parent: Node, label: String, key: String, items: Array) -> void:
	var row := HBoxContainer.new()
	var lb := _label(label)
	lb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var ob := OptionButton.new()
	var sel: int = 0
	for i in range(items.size()):
		ob.add_item(str(items[i][1]), i)
		if str(items[i][0]) == str(main.settings[key]):
			sel = i
	ob.select(sel)
	ob.item_selected.connect(_on_option.bind(key, items))
	row.add_child(lb)
	row.add_child(ob)
	parent.add_child(row)

func _slider(parent: Node, label: String, key: String, mn: float, mx: float, st: float) -> void:
	var row := HBoxContainer.new()
	var lb := _label(label)
	lb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var sl := HSlider.new()
	sl.min_value = mn
	sl.max_value = mx
	sl.step = st
	sl.value = float(main.settings[key])
	sl.custom_minimum_size = Vector2(260, 0)
	sl.value_changed.connect(_on_slider.bind(key))
	row.add_child(lb)
	row.add_child(sl)
	parent.add_child(row)

func _check(parent: Node, label: String, key: String) -> void:
	var cb := CheckBox.new()
	cb.text = label
	cb.button_pressed = bool(main.settings[key])
	cb.toggled.connect(_on_check.bind(key))
	parent.add_child(cb)

func _on_option(index: int, key: String, items: Array) -> void:
	main.settings[key] = items[index][0]
	main.apply_settings()

func _on_slider(value: float, key: String) -> void:
	main.settings[key] = value
	main.apply_settings()

func _on_check(on: bool, key: String) -> void:
	main.settings[key] = on
	main.apply_settings()

func _start_edit() -> void:
	close_menu()
	edit_mode = true

func _reset_offsets() -> void:
	main.settings["offsets"] = {}
	_layout()
	toast("أُعيدت المواضع الافتراضية")

func _start_rebind(action: String, btn: Button) -> void:
	_rebind = action
	_rebind_btn = btn
	btn.text = "اضغط مفتاحاً…"

func _cancel_rebind() -> void:
	if _rebind_btn:
		_rebind_btn.text = _key_text(_rebind)
	_rebind = ""

func _apply_rebind(code: int) -> void:
	for a in ACTIONS:
		if a[0] != _rebind and _has_key(a[0], code):
			toast("المفتاح مستخدم في: " + str(a[1]))
			_cancel_rebind()
			return
	main.apply_key_binding(_rebind, code)
	var keys: Dictionary = main.settings["keys"]
	keys[_rebind] = code
	_rebind_btn.text = _key_text(_rebind)
	_rebind = ""
