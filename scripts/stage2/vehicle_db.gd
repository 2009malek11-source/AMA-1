extends RefCounted
# قاعدة مواصفات المركبات (بيانات لا شيفرة): لكل مركبة توجيه وناقل ودفع مختلفة فعلاً.
# المرحلة 2 — منطق نقي قابل للاختبار؛ لم يُربط بعد بجسم فيزيائي (يُربط بعد تأكيد المرحلة 1).

# lock_curve: [نسبة السرعة من القصوى, معامل حد التوجيه] — كلما زادت السرعة قلّ أقصى توجيه
const SPECS := {
	"urban": {"name": "AMA-1 Urban", "class": "city", "mass": 1100.0, "wheelbase": 2.4, "track": 1.5,
		"max_steer_deg": 38.0, "steer_ratio_deg": 540.0, "lock_curve": [[0.0, 1.0], [0.5, 0.6], [1.0, 0.35]],
		"max_speed_kmh": 150.0, "drive": "fwd", "gearbox": "auto", "gears": [3.6, 2.1, 1.4, 1.0, 0.8],
		"final_drive": 4.1, "tire": "street", "fuel_cap": 40.0, "clutch": false, "cruise": true},
	"sport": {"name": "AMA-1 Vega GT", "class": "sport", "mass": 1350.0, "wheelbase": 2.65, "track": 1.6,
		"max_steer_deg": 34.0, "steer_ratio_deg": 450.0, "lock_curve": [[0.0, 1.0], [0.5, 0.5], [1.0, 0.25]],
		"max_speed_kmh": 250.0, "drive": "rwd", "gearbox": "manual", "gears": [3.5, 2.3, 1.7, 1.3, 1.0, 0.8],
		"final_drive": 3.7, "tire": "street", "fuel_cap": 55.0, "clutch": true, "cruise": true},
	"suv4x4": {"name": "AMA-1 Titan 4x4", "class": "suv", "mass": 2300.0, "wheelbase": 2.95, "track": 1.65,
		"max_steer_deg": 36.0, "steer_ratio_deg": 720.0, "lock_curve": [[0.0, 1.0], [0.5, 0.55], [1.0, 0.3]],
		"max_speed_kmh": 200.0, "drive": "4wd", "gearbox": "auto", "gears": [3.9, 2.3, 1.5, 1.0, 0.75],
		"final_drive": 4.3, "tire": "allroad", "fuel_cap": 90.0, "clutch": false, "cruise": true,
		"drive_modes": ["2H", "4H", "4L"]},
	"truck": {"name": "AMA-1 Cargo T", "class": "truck", "mass": 8000.0, "wheelbase": 4.6, "track": 2.0,
		"max_steer_deg": 32.0, "steer_ratio_deg": 900.0, "lock_curve": [[0.0, 1.0], [0.5, 0.4], [1.0, 0.2]],
		"max_speed_kmh": 120.0, "drive": "rwd", "gearbox": "manual", "gears": [7.0, 4.5, 3.0, 2.0, 1.4, 1.0, 0.8],
		"final_drive": 4.9, "tire": "allroad", "fuel_cap": 200.0, "clutch": true, "cruise": true}
}

static func get_spec(id: String) -> Dictionary:
	return SPECS.get(id, SPECS["urban"])

# معامل حد التوجيه عند نسبة سرعة معينة (استيفاء خطي على المنحنى)
static func lock_factor(spec: Dictionary, speed_frac: float) -> float:
	var c: Array = spec["lock_curve"]
	var f: float = clampf(speed_frac, 0.0, 1.0)
	for i in range(c.size() - 1):
		var a: Array = c[i]
		var b: Array = c[i + 1]
		if f <= float(b[0]):
			var t: float = (f - float(a[0])) / maxf(0.0001, float(b[0]) - float(a[0]))
			return lerpf(float(a[1]), float(b[1]), t)
	return float(c[c.size() - 1][1])

# زاوية العجلات الفعلية (درجات) من قيمة التوجيه [-1..1] والسرعة
static func wheel_angle_deg(spec: Dictionary, steer: float, speed_kmh: float) -> float:
	var frac: float = speed_kmh / float(spec["max_speed_kmh"])
	return clampf(steer, -1.0, 1.0) * float(spec["max_steer_deg"]) * lock_factor(spec, frac)

# نصف قطر الدوران (م) عند زاوية عجلات معينة (نموذج أكرمان المبسّط)
static func turn_radius(spec: Dictionary, wheel_deg: float) -> float:
	var a: float = absf(deg_to_rad(wheel_deg))
	if a < 0.001:
		return INF
	return float(spec["wheelbase"]) / tan(a)

# الدوران المعروض للمقود (درجات): كامل الرينج يقابل أقصى توجيه
static func shown_wheel_deg(spec: Dictionary, steer: float) -> float:
	return clampf(steer, -1.0, 1.0) * float(spec["steer_ratio_deg"]) * 0.5
