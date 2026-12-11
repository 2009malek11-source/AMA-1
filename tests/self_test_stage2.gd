extends Node
# اختبارات منطق المرحلة 2 (التوجيه ومواصفات المركبات): منطق نقي بلا فيزياء. شغّل المشهد بـ F6.

const SC = preload("res://scripts/stage2/steering_controller.gd")
const DB = preload("res://scripts/stage2/vehicle_db.gd")

var lines: Array = []
var passed: int = 0
var failed: int = 0

func _check(ok: bool, msg: String) -> void:
	if ok:
		passed += 1
	else:
		failed += 1
	lines.append(("نجح  " if ok else "فشل  ") + msg)

func _run(c, secs: float, speed: float = 0.0) -> void:
	var n: int = int(secs * 60.0)
	for i in range(n):
		c.update(1.0 / 60.0, speed)

func _ready() -> void:
	var c = SC.new()
	# المقود الدائري: يتبع الإصبع ويعود للمنتصف
	c.mode = "wheel"
	c.set_wheel(0.5, true)
	_run(c, 1.0)
	_check(absf(c.steer - 0.5) < 0.05, "المقود يتبع الإصبع (steer=%.3f)" % c.steer)
	c.set_wheel(0.5, false)
	_run(c, 0.2)
	_check(c.steer > 0.0 and c.steer < 0.5, "العودة تدريجية لا فورية (%.3f)" % c.steer)
	_run(c, 2.0)
	_check(absf(c.steer) < 0.01, "العودة إلى المنتصف عند ترك المقود (%.3f)" % c.steer)
	c.return_to_center = false
	c.set_wheel(0.4, true)
	_run(c, 1.0)
	c.set_wheel(0.4, false)
	_run(c, 2.0)
	_check(absf(c.steer - 0.4) < 0.05, "خيار «عدم العودة» يثبّت المقود (%.3f)" % c.steer)
	c.return_to_center = true
	# المنطقة الميتة
	c.reset()
	c.set_wheel(0.02, true)
	_run(c, 1.0)
	_check(absf(c.steer) < 0.001, "المنطقة الميتة تتجاهل الحركة الصغيرة")
	# الحساسية
	c.reset()
	c.sensitivity = 0.5
	c.set_wheel(0.8, true)
	_run(c, 1.0)
	_check(absf(c.steer - 0.4) < 0.06, "الحساسية 0.5 تنصّف التوجيه (%.3f)" % c.steer)
	c.sensitivity = 1.0
	# الأسهم: انزلاق تدريجي بسرعة response
	var a = SC.new()
	a.mode = "arrows"
	a.response = 2.0
	a.set_direction(1.0)
	_run(a, 0.25)
	_check(a.steer > 0.3 and a.steer < 0.7, "الأسهم: توجيه تدريجي بعد 0.25ث (%.2f)" % a.steer)
	_run(a, 0.5)
	_check(absf(a.steer - 1.0) < 0.01, "الأسهم: القفل الكامل خلال 0.5ث (%.2f)" % a.steer)
	a.set_direction(0.0)
	_run(a, 0.2)
	_check(a.steer > 0.0 and a.steer < 1.0, "الأسهم: العودة تدريجية بعد رفع الإصبع")
	_run(a, 1.0)
	_check(absf(a.steer) < 0.01, "الأسهم: العودة للمنتصف")
	# العكس
	a.invert = true
	a.set_direction(1.0)
	_run(a, 1.0)
	_check(a.steer < -0.9, "عكس التوجيه")
	a.invert = false
	# حد التوجيه الأقصى
	a.reset()
	a.max_lock = 0.6
	a.set_direction(1.0)
	_run(a, 2.0)
	_check(absf(a.steer - 0.6) < 0.01, "الحد الأقصى للتوجيه 0.6")
	# الإمالة: معايرة ومنطقة ميتة وعدم الدعم
	var t = SC.new()
	t.mode = "tilt"
	var g0 := Vector3(0, -9.8, 0)
	t.calibrate_tilt(g0)
	t.set_tilt(g0)
	_run(t, 1.0)
	_check(absf(t.steer) < 0.01, "الإمالة: الوضع المعاير يعطي صفراً")
	var ang: float = SC.tilt_angle(g0) + deg_to_rad(16.5)       # نصف المدى (30° مع ميت 3°)
	var g1 := Vector3(cos(ang), sin(ang), 0) * 9.8
	t.set_tilt(g1)
	_run(t, 1.0)
	_check(absf(t.steer - 0.5) < 0.08, "الإمالة 16.5° تعطي نحو نصف التوجيه (%.3f)" % t.steer)
	var ang2: float = SC.tilt_angle(g0) + deg_to_rad(2.0)
	t.set_tilt(Vector3(cos(ang2), sin(ang2), 0) * 9.8)
	_run(t, 1.0)
	_check(absf(t.steer) < 0.01, "الإمالة: الاهتزازات الصغيرة (2°) لا تحرّك السيارة")
	t.set_tilt(Vector3.ZERO)
	_check(not t.tilt_available(), "عدم دعم المستشعر يُكتشف (لا قراءة)")
	# حساسية السرعة: حد التوجيه يقل مع السرعة
	var s = SC.new()
	s.mode = "arrows"
	s.set_direction(1.0)
	_run(s, 2.0, 0.0)
	var low: float = s.steer
	var s2 = SC.new()
	s2.mode = "arrows"
	s2.set_direction(1.0)
	_run(s2, 2.0, 1.0)
	_check(s2.steer < low - 0.1, "حد التوجيه يقل مع السرعة (%.2f مقابل %.2f)" % [s2.steer, low])
	# المركبات: اختلاف فعلي
	var ur: Dictionary = DB.get_spec("urban")
	var sp: Dictionary = DB.get_spec("sport")
	var tr: Dictionary = DB.get_spec("truck")
	var r_ur: float = DB.turn_radius(ur, DB.wheel_angle_deg(ur, 1.0, 0.0))
	var r_sp: float = DB.turn_radius(sp, DB.wheel_angle_deg(sp, 1.0, 0.0))
	var r_tr: float = DB.turn_radius(tr, DB.wheel_angle_deg(tr, 1.0, 0.0))
	_check(r_tr > r_ur * 1.8 and r_tr > r_sp * 1.8, "الشاحنة أوسع دوراناً: %.1f م مقابل %.1f/%.1f م" % [r_tr, r_ur, r_sp])
	_check(DB.wheel_angle_deg(sp, 1.0, 200.0) < DB.wheel_angle_deg(sp, 1.0, 20.0) * 0.5, "الرياضية تقلل زاوية العجلات بشدة عند 200 كم/س")
	_check(DB.shown_wheel_deg(tr, 1.0) > DB.shown_wheel_deg(sp, 1.0), "المقود المعروض للشاحنة يدور أكثر (نسبة توجيه أبطأ)")
	_check(DB.get_spec("suv4x4").has("drive_modes") and not DB.get_spec("urban").has("drive_modes"), "أوضاع 2H/4H/4L للدفع الرباعي فقط")
	_check(DB.get_spec("sport")["gears"].size() == 6 and DB.get_spec("urban")["gears"].size() == 5, "عدد التروس يختلف حسب السيارة")
	lines.append("")
	lines.append("النتيجة: نجح %d / فشل %d" % [passed, failed])
	var layer := CanvasLayer.new()
	add_child(layer)
	var lb := Label.new()
	lb.position = Vector2(16, 16)
	lb.add_theme_font_size_override("font_size", 18)
	lb.text = "\n".join(lines)
	layer.add_child(lb)
	print("\n".join(lines))
