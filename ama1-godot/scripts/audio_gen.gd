extends RefCounted
# أصوات مولَّدة برمجياً (أصلية بالكامل، بلا ملفات صوتية خارجية): خطوات حسب الأرضية، قفز، هبوط، رياح، أجواء مدينة، تغريد.

const RATE := 22050

static func _wav(samples: PackedFloat32Array, loop: bool) -> AudioStreamWAV:
	var data := PackedByteArray()
	data.resize(samples.size() * 2)
	for i in range(samples.size()):
		data.encode_s16(i * 2, int(clampf(samples[i], -1.0, 1.0) * 32767.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = data
	if loop:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_begin = 0
		w.loop_end = samples.size()
	return w

static func _noise(n: int, seed_v: int) -> PackedFloat32Array:
	var r := RandomNumberGenerator.new()
	r.seed = seed_v
	var a := PackedFloat32Array()
	a.resize(n)
	for i in range(n):
		a[i] = r.randf() * 2.0 - 1.0
	return a

# خطوة: ضجيج قصير مرشّح بتضاؤل سريع؛ "كثافة" المرشح تختلف حسب السطح
static func step(surface: String) -> AudioStreamWAV:
	var n: int = int(RATE * 0.13)
	var raw := _noise(n, 11 + surface.length())
	var out := PackedFloat32Array()
	out.resize(n)
	var k: float = 0.35
	var gain: float = 0.5
	match surface:
		"grass":
			k = 0.18
			gain = 0.35
		"sand":
			k = 0.55
			gain = 0.3
		"water":
			k = 0.7
			gain = 0.4
		_:
			k = 0.3
			gain = 0.55
	var y: float = 0.0
	for i in range(n):
		y += (raw[i] - y) * k
		var env: float = pow(1.0 - float(i) / float(n), 3.0)
		out[i] = y * env * gain * 1.8
	return _wav(out, false)

static func jump() -> AudioStreamWAV:
	var n: int = int(RATE * 0.12)
	var out := PackedFloat32Array()
	out.resize(n)
	for i in range(n):
		var t: float = float(i) / RATE
		out[i] = sin(TAU * (180.0 + 400.0 * t) * t) * pow(1.0 - float(i) / n, 2.0) * 0.25
	return _wav(out, false)

static func land() -> AudioStreamWAV:
	var n: int = int(RATE * 0.18)
	var raw := _noise(n, 5)
	var out := PackedFloat32Array()
	out.resize(n)
	var y: float = 0.0
	for i in range(n):
		y += (raw[i] - y) * 0.15
		out[i] = y * pow(1.0 - float(i) / n, 2.5) * 1.4
	return _wav(out, false)

# رياح: ضجيج منخفض التردد بتضمين بطيء، حلقة 4 ثوانٍ مع تلاشٍ عند الحواف لتقليل النقرة
static func wind() -> AudioStreamWAV:
	var n: int = RATE * 4
	var raw := _noise(n, 3)
	var out := PackedFloat32Array()
	out.resize(n)
	var y: float = 0.0
	for i in range(n):
		y += (raw[i] - y) * 0.02
		var t: float = float(i) / RATE
		var m: float = 0.6 + 0.4 * sin(TAU * t / 4.0 * 2.0)
		var edge: float = minf(1.0, minf(float(i), float(n - i)) / 2000.0)
		out[i] = y * m * edge * 4.0
	return _wav(out, true)

# أجواء المدينة: همهمة منخفضة جداً
static func city_hum() -> AudioStreamWAV:
	var n: int = RATE * 3
	var raw := _noise(n, 9)
	var out := PackedFloat32Array()
	out.resize(n)
	var y: float = 0.0
	for i in range(n):
		y += (raw[i] - y) * 0.006
		var edge: float = minf(1.0, minf(float(i), float(n - i)) / 2000.0)
		out[i] = y * edge * 7.0 + sin(TAU * 55.0 * float(i) / RATE) * 0.02
	return _wav(out, true)

static func bird(variant: int) -> AudioStreamWAV:
	var n: int = int(RATE * 0.35)
	var out := PackedFloat32Array()
	out.resize(n)
	var base: float = 2600.0 + variant * 450.0
	for i in range(n):
		var t: float = float(i) / RATE
		var f: float = base + 900.0 * sin(TAU * 9.0 * t) + 600.0 * t * (1.0 if variant % 2 == 0 else -1.0)
		var env: float = sin(PI * float(i) / n)
		var gate: float = 1.0 if fmod(t, 0.12) < 0.07 else 0.0
		out[i] = sin(TAU * f * t) * env * gate * 0.12
	return _wav(out, false)
