extends RefCounted
# تعريف مفاتيح التحكم برمجياً (لوحة مفاتيح + يد تحكم). قابلة لإعادة الربط لاحقاً من الإعدادات.

static func _key(action: String, code: int) -> void:
	if not InputMap.has_action(action):
		InputMap.add_action(action, 0.2)
	var ev := InputEventKey.new()
	ev.physical_keycode = code
	InputMap.action_add_event(action, ev)

static func _axis(action: String, axis: int, value: float) -> void:
	if not InputMap.has_action(action):
		InputMap.add_action(action, 0.25)
	var ev := InputEventJoypadMotion.new()
	ev.axis = axis
	ev.axis_value = value
	InputMap.action_add_event(action, ev)

static func _btn(action: String, button: int) -> void:
	if not InputMap.has_action(action):
		InputMap.add_action(action, 0.5)
	var ev := InputEventJoypadButton.new()
	ev.button_index = button
	InputMap.action_add_event(action, ev)

static func setup() -> void:
	_key("move_forward", KEY_W); _key("move_forward", KEY_UP)
	_key("move_back", KEY_S); _key("move_back", KEY_DOWN)
	_key("move_left", KEY_A); _key("move_left", KEY_LEFT)
	_key("move_right", KEY_D); _key("move_right", KEY_RIGHT)
	_key("run", KEY_SHIFT)
	_key("jump", KEY_SPACE)
	_key("interact", KEY_E)
	_key("mode", KEY_C)
	_key("sit", KEY_F)
	_key("crouch", KEY_CTRL)
	_key("map", KEY_M)
	_key("pause", KEY_ESCAPE)
	_axis("move_left", JOY_AXIS_LEFT_X, -1.0); _axis("move_right", JOY_AXIS_LEFT_X, 1.0)
	_axis("move_forward", JOY_AXIS_LEFT_Y, -1.0); _axis("move_back", JOY_AXIS_LEFT_Y, 1.0)
	_btn("run", JOY_BUTTON_LEFT_STICK)
	_btn("jump", JOY_BUTTON_A)
	_btn("interact", JOY_BUTTON_X)
	_btn("mode", JOY_BUTTON_Y)
	_btn("crouch", JOY_BUTTON_B)
	_btn("sit", JOY_BUTTON_RIGHT_SHOULDER)
