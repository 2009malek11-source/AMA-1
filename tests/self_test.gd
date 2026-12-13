extends Node
# اختبار ذاتي للمرحلة 1: افتح هذا المشهد في Godot (F6). النتائج تظهر على الشاشة وتُحفظ في user://self_test_report.txt
# كل اختبار فعلي (يحرّك اللاعب ويقيس) وليس شكلياً. أرسل لي لقطة الشاشة أو الملف.

const Store = preload("res://scripts/settings_store.gd")
const AudioGen = preload("res://scripts/audio_gen.gd")

var lines: Array = []
var passed: int = 0
var failed: int = 0
var main
var label: Label

func _check(ok: bool, msg: String) -> void:
	if ok:
		passed += 1
	else:
		failed += 1
	lines.append(("نجح  " if ok else "فشل  ") + msg)
	if label:
		label.text = "\n".join(lines)

func _frames(n: int) -> void:
	for i in range(n):
		await get_tree().physics_frame

func _place(pos: Vector3) -> void:
	main.player.global_position = pos
	main.player.velocity = Vector3.ZERO
	main.player._vel_h = Vector3.ZERO

func _ready() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	label = Label.new()
	label.position = Vector2(16, 16)
	label.add_theme_font_size_override("font_size", 18)
	layer.add_child(label)
	label.text = "جاري الاختبار…"
	main = load("res://main.tscn").instantiate()
	add_child(main)
	await get_tree().process_frame
	main.set_process(false)           # نمنع main من قراءة الإدخال حتى نتحكم نحن
	await _run()
	lines.append("")
	lines.append("النتيجة: نجح %d / فشل %d" % [passed, failed])
	label.text = "\n".join(lines)
	var f := FileAccess.open("user://self_test_report.txt", FileAccess.WRITE)
	if f:
		f.store_string("\n".join(lines))
	print("\n".join(lines))

func _run() -> void:
	var p = main.player
	# 1) السقوط والوقوف على الأرض
	await _frames(40)
	_check(p.is_on_floor(), "الشخصية تقف على الأرض بعد السقوط الأولي (y=%.2f)" % p.global_position.y)
	# 2) المشي للأمام (اتجاه -Z)
	_place(Vector3(8, 0.1, 14))
	await _frames(5)
	var z0: float = p.global_position.z
	p.cam_yaw = 0.0
	p.mode = 1
	p.running = false
	p.move_input = Vector2(0, 1)
	await _frames(60)
	var walk_d: float = z0 - p.global_position.z
	_check(walk_d > 1.0, "المشي للأمام يقطع %.2f م خلال ثانية" % walk_d)
	# 3) الركض أسرع من المشي
	_place(Vector3(8, 0.1, 14))
	await _frames(5)
	z0 = p.global_position.z
	p.running = true
	await _frames(60)
	var run_d: float = z0 - p.global_position.z
	_check(run_d > walk_d * 1.4, "الركض (%.2f م) أسرع من المشي (%.2f م)" % [run_d, walk_d])
	p.running = false
	# 4) المشي في الاتجاهات الأخرى
	for dir in [Vector2(0, -1), Vector2(1, 0), Vector2(-1, 0), Vector2(0.7, 0.7)]:
		_place(Vector3(8, 0.1, 14))
		await _frames(5)
		var s0: Vector3 = p.global_position
		p.move_input = dir
		await _frames(40)
		_check(p.global_position.distance_to(s0) > 0.6, "الحركة نحو الاتجاه %s" % str(dir))
	p.move_input = Vector2.ZERO
	# 5) التوقف بسلاسة
	await _frames(40)
	_check(Vector2(p.velocity.x, p.velocity.z).length() < 0.2, "التوقف عند ترك العصا")
	# 6) القفز والهبوط
	await _frames(20)
	var y0: float = p.global_position.y
	p.want_jump = true
	var ymax: float = y0
	for i in range(45):
		await _frames(1)
		ymax = maxf(ymax, p.global_position.y)
	await _frames(30)
	_check(ymax - y0 > 0.5, "القفز يرفع الشخصية %.2f م" % (ymax - y0))
	_check(p.is_on_floor(), "الهبوط وعودة الشخصية إلى الأرض")
	# 7) التصادم بمبنى (برج عند x=28 وواجهته z=-29)
	_place(Vector3(28, 0.1, -15))
	await _frames(5)
	p.running = true
	p.move_input = Vector2(0, 1)
	await _frames(120)
	_check(p.global_position.z > -29.0, "لا تخترق الشخصية جدار المبنى (z=%.2f)" % p.global_position.z)
	# 8) حد العالم
	_place(Vector3(100, 0.1, 0))
	await _frames(5)
	p.move_input = Vector2(1, 0)
	await _frames(180)
	_check(p.global_position.x < 112.0, "حدود العالم تمنع الخروج (x=%.1f)" % p.global_position.x)
	p.running = false
	p.move_input = Vector2.ZERO
	# 9) صعود المدرّج بسلاسة
	_place(Vector3(58, 0.1, 40))
	await _frames(10)
	p.running = false
	p.move_input = Vector2(1, 0)
	await _frames(420)
	_check(p.global_position.y > 1.0, "صعود درجات المدرّج الحقيقية إلى المنصة (y=%.2f)" % p.global_position.y)
	p.move_input = Vector2.ZERO
	# 10) الأبواب: التفاعل والفتح الفعلي
	_place(Vector3(-30, 0.1, -23.5))
	await _frames(5)
	main._update_interaction()
	_check(main.prompt != "", "يظهر زر التفاعل قرب الباب: «%s»" % main.prompt)
	var d: Dictionary = main.city.doors[0]
	main._toggle_door(d)
	await get_tree().create_timer(0.8).timeout
	_check(absf(d["hinge"].rotation.y - float(d["angle"])) < 0.05, "الباب انفتح فعلاً (زاوية=%.2f)" % d["hinge"].rotation.y)
	p.move_input = Vector2(0, 1)
	await _frames(90)
	_check(p.global_position.z < -26.0, "الشخصية دخلت من الباب المفتوح (z=%.2f)" % p.global_position.z)
	p.move_input = Vector2.ZERO
	main._toggle_door(d)
	await get_tree().create_timer(0.7).timeout
	_check(absf(d["hinge"].rotation.y) < 0.05, "الباب أُغلق")
	# 11) لا زر تفاعل بعيداً عن أي عنصر
	_place(Vector3(90, 0.1, 90))
	await _frames(5)
	main._update_interaction()
	_check(main.prompt == "", "لا يظهر زر تفاعل حيث لا يوجد عنصر")
	# 12) الجلوس والوقوف
	var bench: Dictionary = main.city.benches[0]
	var seat: Node3D = bench["seat"]
	_place(seat.global_position + Vector3(0, 0.05, 0.8))
	await _frames(5)
	main._update_interaction()
	_check(main.prompt != "", "يظهر زر الجلوس قرب المقعد: «%s»" % main.prompt)
	main._sit(bench)
	await _frames(20)
	_check(p.sitting and p.state == "sit", "الشخصية جالسة (الحالة=%s)" % p.state)
	main._stand()
	await _frames(20)
	_check((not p.sitting) and p.global_position.distance_to(seat.global_position) > 0.4, "الوقوف بعد الجلوس إلى موضع حر")
	# 13) نوع الأرضية
	_check(main.city.surface_at(Vector3(0, 0, 40)) == "grass", "الحديقة عشب")
	_check(main.city.surface_at(Vector3(0, 0, 0)) == "pavement", "الشارع صلب")
	# 14) الواجهة: لا تداخل ولا خروج عن الشاشة في مقاسات متعددة
	for sz in [Vector2(1280, 720), Vector2(800, 360), Vector2(1920, 1080), Vector2(2560, 1440), Vector2(960, 540), Vector2(1024, 768)]:
		main.hud._layout(sz)
		var probs: Array = main.hud.layout_problems()
		_check(probs.is_empty(), "تخطيط الواجهة عند %dx%d %s" % [int(sz.x), int(sz.y), "" if probs.is_empty() else str(probs)])
	main.hud._layout()
	# 15) الإعدادات: حفظ واستعادة
	var tmp: Dictionary = Store.defaults()
	tmp["volume"] = 0.33
	tmp["offsets"] = {"joy": [12.0, -8.0]}
	Store.save_json("user://selftest_settings.json", tmp)
	var back: Dictionary = Store.load_json("user://selftest_settings.json")
	_check(absf(float(back["volume"]) - 0.33) < 0.001 and back["offsets"]["joy"][0] == 12.0, "حفظ واستعادة الإعدادات (JSON)")
	# 16) حفظ التقدم
	_place(Vector3(15, 0.1, 12))
	await _frames(5)
	main.save_progress()
	_place(Vector3(-50, 0.1, 12))
	main._load_progress()
	_check(absf(p.global_position.x - 15.0) < 0.5, "حفظ موقع اللاعب واستعادته (x=%.1f)" % p.global_position.x)
	# 17) الأصوات المولّدة
	for s in ["pavement", "grass", "sand", "water"]:
		_check(AudioGen.step(s).data.size() > 100, "صوت خطوات «%s» مولَّد" % s)
	_check(AudioGen.wind().data.size() > 1000 and AudioGen.bird(1).data.size() > 100, "صوت الرياح والطيور مولَّدان")
	# 18) المفاتيح المعرّفة
	var missing: Array = []
	for a in main.hud.ACTIONS:
		if not InputMap.has_action(a[0]):
			missing.append(a[0])
	_check(missing.is_empty(), "كل إجراءات الإدخال معرّفة %s" % str(missing))
	# 19) إعادة ربط مفتاح
	main.apply_key_binding("run", KEY_Z)
	_check(main.hud._has_key("run", KEY_Z) and not main.hud._has_key("run", KEY_SHIFT), "إعادة ربط مفتاح الركض")
	main.apply_key_binding("run", KEY_SHIFT)
	# 20) تبديل الوقت
	for t in ["evening", "night", "day"]:
		main.apply_time(t)
	_check(true, "تبديل وقت اليوم (نهار/مساء/ليل) لم يُسقط اللعبة")
	# 21) المياه الضحلة: البركة سطح "water" وتبطئ الشخصية
	var pc := Vector3(main.city.POND_C.x, 0.1, main.city.POND_C.y)
	_check(main.city.surface_at(pc) == "water", "مركز البركة سطح ماء")
	_check(main.city.surface_at(pc + Vector3(12, 0, 0)) != "water", "خارج البركة ليس ماءً")
	_place(pc + Vector3(-4.0, 0, 0))
	await _frames(5)
	p.running = false
	p.move_input = Vector2(1, 0)
	await _frames(30)
	_check(p.surface == "water" or main.city.in_pond(p.global_position), "الشخصية دخلت البركة (surface=%s)" % p.surface)
	p.move_input = Vector2.ZERO
	# 22) سياج الكورنيش يمنع دخول البحر
	_place(Vector3(86, 0.1, 57))
	await _frames(5)
	p.running = true
	p.move_input = Vector2(1, 0)
	await _frames(120)
	_check(p.global_position.x < 92.0, "سياج الكورنيش يمنع النزول إلى البحر (x=%.1f)" % p.global_position.x)
	p.running = false
	p.move_input = Vector2.ZERO
	# 23) القطار المعلّق يتحرك
	var tr: Node3D = null
	for a in main.city.animated:
		if a["kind"] == "train":
			tr = a["node"]
	_check(tr != null, "القطار المعلّق موجود")
	if tr:
		main.city.animate_all(0.0)       # main معطّل المعالجة أثناء الاختبار فنحرّك المدينة يدوياً
		var x1: float = tr.position.x
		main.city.animate_all(1.0)
		_check(absf(tr.position.x - x1) > 0.5, "القطار المعلّق يتحرك (من %.1f إلى %.1f)" % [x1, tr.position.x])
	# 24) تخصيص الملابس وإعادة بناء النموذج
	var old_model = p.model
	p.apply_outfit("red", "khaki")
	await _frames(3)
	_check(p.model != old_model and p.model.body != null, "تغيير لون الملابس أعاد بناء النموذج")
	p.move_input = Vector2(0, 1)
	await _frames(20)
	_check(p.state != "" and is_instance_valid(p.model), "الأنيميشن يعمل بعد تغيير الملابس (الحالة=%s)" % p.state)
	p.move_input = Vector2.ZERO
	p.apply_outfit("black", "jeans")
	# 25) حماية السقوط خارج العالم
	p.global_position = Vector3(0, -20, 0)
	await _frames(3)
	_check(p.global_position.y > -5.0, "إعادة اللاعب إلى نقطة البداية عند السقوط (y=%.1f)" % p.global_position.y)
