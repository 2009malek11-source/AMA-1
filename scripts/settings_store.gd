extends RefCounted
# حفظ واستعادة الإعدادات وتقدّم اللاعب (JSON في user://). المفاتيح الرقمية تُعاد إلى int عند القراءة.

const SETTINGS_PATH := "user://ama1_settings.json"
const SAVE_PATH := "user://ama1_save.json"

static func defaults() -> Dictionary:
	return {
		"quality": "low" if OS.has_feature("mobile") else "medium",
		"volume": 0.8, "mute": false,
		"sens": 1.0, "cam_dist": 4.6, "fov": 70.0,
		"ui_scale": 1.0, "ui_opacity": 0.9,
		"tod": "day",
		"shirt": "black", "pants": "jeans",
		"offsets": {},
		"keys": {}
	}

static func load_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return {}
	var parsed = JSON.parse_string(f.get_as_text())
	if typeof(parsed) == TYPE_DICTIONARY:
		return parsed
	return {}

static func save_json(path: String, data: Dictionary) -> bool:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data))
	return true

static func load_settings() -> Dictionary:
	var d: Dictionary = defaults()
	var saved: Dictionary = load_json(SETTINGS_PATH)
	for k in saved.keys():
		if d.has(k):
			d[k] = saved[k]
	return d

static func save_settings(d: Dictionary) -> bool:
	return save_json(SETTINGS_PATH, d)
