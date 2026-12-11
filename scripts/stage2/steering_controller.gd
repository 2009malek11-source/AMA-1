extends RefCounted
# متحكم التوجيه: يحوّل أي مصدر إدخال (مقود دائري، أسهم، إمالة، لوحة مفاتيح/يد) إلى قيمة توجيه موحدة [-1..1].
# المدخلات لا تعرف المركبة، والمركبة لا تعرف الجهاز: هذا الفصل مقصود (منع تكرار الشيفرة بين الهاتف والحاسوب).

var mode: String = "wheel"            # wheel | arrows | tilt | keys
var sensitivity: float = 1.0          # 0.3..2.0
var response: float = 2.0             # سرعة الأسهم/المفاتيح: قفل كامل في 1/response ثانية
var return_speed: float = 2.0         # سرعة العودة للمنتصف (قفل/ثانية)
var return_to_center: bool = true
var dead_zone: float = 0.03
var smoothing: float = 0.5            # 0 بلا تنعيم .. 1 تنعيم عالٍ
var speed_sensitive: bool = true
var max_lock: float = 1.0             # 0.3..1.0
var assist: float = 0.5               # 0..1: مساعد يقلل التوجيه الزائد عند السرعة
var invert: bool = false
var tilt_full_deg: float = 30.0       # الإمالة المطلوبة للتوجيه الكامل
var tilt_dead_deg: float = 3.0
var tilt_center: float = 0.0          # معايرة الوضع المستقيم (راديان)
var steer: float = 0.0                # الناتج النهائي [-1..1]
var raw: float = 0.0                  # قبل حد السرعة (للمقود المعروض)

var _wheel_norm: float = 0.0          # من عنصر المقود: [-1..1]
var _wheel_held: bool = false
var _dir: float = 0.0                 # أسهم/مفاتيح: -1 يمين .. +1 يسار (نفس اتجاه اللعبة)
var _tilt_rel: float = 0.0
var _tilt_ok: bool = false

# --- إدخال ---
func set_wheel(norm: float, held: bool) -> void:
	_wheel_norm = clampf(norm, -1.0, 1.0)
	_wheel_held = held

func set_direction(d: float) -> void:
	_dir = clampf(d, -1.0, 1.0)

# زاوية الجاذبية في مستوى الشاشة؛ الاتجاه الصحيح يُضبط بالمعايرة والعكس (يختلف بين الأجهزة)
static func tilt_angle(g: Vector3) -> float:
	return atan2(g.y, g.x)

func calibrate_tilt(g: Vector3) -> void:
	tilt_center = tilt_angle(g)

func set_tilt(g: Vector3) -> void:
	if g.length() < 0.5:                      # لا قراءة: الجهاز لا يدعم المستشعر
		_tilt_ok = false
		_tilt_rel = 0.0
		return
	_tilt_ok = true
	_tilt_rel = wrapf(tilt_angle(g) - tilt_center, -PI, PI)

func tilt_available() -> bool:
	return _tilt_ok

func _tilt_target() -> float:
	var deg: float = rad_to_deg(_tilt_rel)
	var dz: float = tilt_dead_deg
	if absf(deg) <= dz:
		return 0.0
	var v: float = (absf(deg) - dz) / maxf(1.0, tilt_full_deg - dz)
	return clampf(v, 0.0, 1.0) * signf(deg)

# --- تحديث كل إطار ---
# speed_frac: السرعة الحالية ÷ القصوى (0..1)
func update(delta: float, speed_frac: float) -> float:
	var lock: float = max_lock
	if speed_sensitive:
		lock *= 1.0 - (0.55 * speed_frac * (0.4 + 0.6 * assist))
	var target: float = 0.0
	var active: bool = false
	match mode:
		"wheel":
			active = _wheel_held
			target = _wheel_norm if _wheel_held else (0.0 if return_to_center else raw)
			target = _apply_dead(target) * sensitivity
		"tilt":
			active = _tilt_ok
			target = _tilt_target() * sensitivity
		_:                                    # arrows | keys
			active = absf(_dir) > 0.01
			target = _dir
	target = clampf(target, -1.0, 1.0)
	if mode == "arrows" or mode == "keys":
		# انزلاق تدريجي: لا قفزات. مع الإدخال بسرعة response، وبدونه بسرعة العودة
		var rate: float = response if active else (return_speed if return_to_center else 0.0)
		var goal: float = target if active else 0.0
		raw = move_toward(raw, goal, rate * delta)
	else:
		var k: float = 20.0 - smoothing * 16.0
		if not active and return_to_center and mode == "wheel":
			raw = move_toward(raw, 0.0, return_speed * delta)
		else:
			raw = lerpf(raw, target, 1.0 - exp(-k * delta))
	var out: float = clampf(raw, -lock, lock)
	steer = -out if invert else out
	return steer

func _apply_dead(v: float) -> float:
	if absf(v) <= dead_zone:
		return 0.0
	return signf(v) * (absf(v) - dead_zone) / (1.0 - dead_zone)

func reset() -> void:
	steer = 0.0
	raw = 0.0
	_dir = 0.0
	_wheel_norm = 0.0
	_wheel_held = false
