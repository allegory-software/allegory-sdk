/*

	Canvas IMGUI library.
	Written by Cosmin Apreutesei. Public Domain.

USAGE (see js/demo.html):

	<script src=glue.js>
	<script src=ui.js>
	<script>
		ui.main = function() {
			if (ui.button('button1', '', 'OK'))
				alert('Hello!')
		}
	</script>

Documentation is inline, search for "////" to navigate major topics and
"///" for sections within a topic. All APIs are in the `ui` namespace, but
not all APIs can be used in app code (i.e. in the build phase). Some APIs
are only useful for creating widgets and some only work in certain rendering
phases. The docs should be clear about that. API index below for quick jump.

IMGUI FRAME     ui.main  ui.animate  ui.invalidate  ui.rebuild

CONTAINERS
  STACK         ui.stack  ui.aspect_box
  FLEX          ui.h  ui.v  ui.hv  ui.v_aligned  ui.box
  SCROLLBOX     ui.scrollbox  ui.sb  ui.sb_max_wh
    SCROLL TO   ui.scroll_to_view_next_box  ui.scroll_to_view_rect
  POPUP         ui.popup
    POPUP POS   ui.set_z_index  ui.popup_max_w
  SPLIT         ui.hsplit  ui.vsplit  ui.hvsplit  ui.splitter
  DOCK          ui.dock
  DOCK TABS     ui.set_dock_tab  ui.select_dock_tab  ui.remove_dock_tab
  TAB STRIP     ui.open_tab_strip  ui.close_tab_strip
  TOOLBOX       ui.toolbox  ui.begin_toolboxes  ui.modal  ui.set_modal_open
  SECTION       ui.begin_section
  FRAME         ui.frame
  REC BOX       ui.create_rec_box  ui.rec_box  ui.open_rec_box  ui.close_rec_box
  RECORDING     ui.start_recording  ui.end_recording  ui.play_recording

CONTENT
  TEXT          ui.text  ui.text_editable  ui.text_lines  ui.text_wrapped
    LAYOUT      ui.line_gap  ui.text_w  ui.text_h  ui.text_wh
    HEADINGS    ui.heading  ui.h1  ui.h2
    TEXT COLOR  ui.color  ui.repeat_color
    FONT        ui.font  ui.font_alias  ui.load_font
    FONT SIZE   ui.font_size  ui.default_font_size
    FONT SIZES  ui.xsmall  ui.small  ui.smaller  ui.large  ui.xlarge
    FONT WEIGHT ui.font_weight  ui.bold  ui.nobold
  TEXT MARKS    ui.mark_text
  SELECTION     ui.select_text  ui.text_selection
  ICONS         ui.icon  ui.icon_def
  IMAGE         ui.img
  VIDEO         ui.video
  BACKGROUND    ui.bb  ui.bg  ui.border
  SHADOW        ui.shadow  ui.shadow_def  ui.set_shadow  ui.reset_shadow
  TOOLTIP BB    ui.bb_tooltip
  POINTER TOOLTIP ui.pointer_tooltip
  TOASTER       ui.toast  ui.toaster
  POLYLINE      ui.polyline
  DOTS          ui.bg_dots

ACTIONS
  BUTTON        ui.button  ui.primary_button  ui.bare_button  ui.btn  ui.pri_btn
                ui.button_clicked
  POPUP BUTTON  ui.popup_button
  MENU          ui.menu  ui.set_menu_open  ui.menu_open  ui.menu_picked
  MENU BUTTON   ui.menu_button  ui.bare_menu_button
  MENU BAR      ui.menu_bar
  ACTION LIST   ui.action_list  ui.actions
    QUERY       ui.action_enabled  ui.action_checked
    DISPATCH    ui.action_requested  ui.run_actions
    ITEM        ui.action_item

INPUTS
  LABELS        ui.label  ui.error_label
  TEXT          ui.input  ui.password_input  ui.apply_input
  INPUT SIZE    ui.input_min_w_em  ui.input_max_w_em  ui.input_max_popup_w_em
  NUMBER        ui.num_slider  ui.slider
  BOOL          ui.checkbox  ui.toggle  ui.toggle_button
  SELECT        ui.enum_input  ui.enum_toggle
                ui.list_dropdown  ui.list_dropdown_inline
                ui.radio_group  ui.radio  ui.radio_list
                ui.list  ui.hlist  ui.hvlist  ui.bare_list
  DATE          ui.date_input  ui.calendar
  COLOR         ui.color_input  ui.color_picker
    H,S,L       ui.hue_slider  ui.sat_slider  ui.lum_slider
  FIELD         ui.field_input  ui.nav_input  ui.build_input
  NAV_EDITOR    ui.nav_editor
  VALUE         ui.value  ui.input_value  ui.interaction_value

LAYOUT
  UNITS         ui.em  ui.sp ui.sp025 05 075 1 2 4 8
  PADDINGS      ui.p  ui.pl  ui.pr  ui.pt  ui.pb  ui.ph  ui.pv
  MARGINS       ui.m  ui.ml  ui.mr  ui.mt  ui.mb  ui.mh  ui.mv
  MIN SIZE      ui.min_w  ui.min_h  ui.min_wh
                ui.default_min_w  ui.default_min_h  ui.default_min_wh

WIDGET STATE
  ACCESS        ui.state  ui.state_of  ui.set_state_of  ui.state_init
  LIFETIME      ui.free_state  ui.free_all_state  ui.on_free
  STATE SCOPES  ui.begin_state_scope  ui.keep_state_scope  ui.is_state_hidden

PERSISTENCE
  SAVED STATE   ui.saved_state  ui.save_state
  SAVED INPUT   ui.saved_value_def  ui.saved_value  ui.set_saved_value
                ui.saved_value_validation

MOUSE INPUT
  POSITION      ui.mx  ui.my  ui.mx_notrans  ui.my_notrans  ui.update_mouse
  BUTTONS       ui.pressed  ui.click  ui.rightclick  ui.clickup  ui.dblclick
                ui.tripleclick
                ui.clicked  ui.rightclicked  ui.dblclicked  ui.tripleclicked
  WHEEL         ui.wheel_dy  ui.trackpad  ui.capture_ctrl_wheel
  FILE DROP     ui.dragging_files  ui.dropped_files
  ENTER/LEAVE   ui.mouseenter  ui.mouseleave
  HIT CONTROL   ui.nohit
  HIT TESTING   ui.hit  ui.hovers  ui.hit_match
  HOVER EDGES   ui.hit_enter  ui.hit_leave
  CAPTURE       ui.captured_id  ui.captured  ui.capture_match ui.captured_or_hit
  DRAG          ui.drag  ui.drag_or_hit  ui.mx0  ui.my0
  CURSOR        ui.set_cursor

KEYBOARD INPUT
  KEYS          ui.keydown  ui.keyup  ui.keypressed  ui.key_chars
  EVENT STREAM  ui.key_events  ui.keys_down  ui.keys_up
  CAPTURE       ui.capture_keys  ui.capture_keydown  ui.capture_keyup
  CLIPBOARD     ui.clipboard_text  ui.clipboard_data

FOCUS
  ACCESS        ui.focused_id  ui.focused_by_key  ui.focus  ui.focused
                ui.focusing
  WINDOW        ui.window_focused  ui.window_focusing
  TAB ORDER     ui.focusables  ui.focusable  ui.nofocus  ui.keep_focus
  GROUP         ui.focus_group  ui.focus_inside  ui.focus_first
  TAB           ui.capture_tab  ui.tab_into
  BUTTONS       ui.default_button  ui.cancel_button
                ui.capture_enter  ui.capture_escape

THEMES
  THEME         ui.themes  ui.theme  ui.theme_is_dark
  SCREEN THEME  ui.screen_theme  ui.set_screen_theme
  DEFINE COLOR  ui.color_def
  TUI STYLE     ui.set_tui

SHARED SCREEN   ui.shared_screen

WIDGET API
  DOCK CONTEXT  ui.in_dock_tab
  REGISTER      ui.widget  ui.stateful_widget  ui.box_widget  ui.box_ct_widget
  BUILD PHASE   ui.cmd_begin  ui.cmd_add_arg  ui.cmd_end  ui.cmd
    BOX CMD     ui.cmd_box  ui.cmd_box_ct
    BOX ARGS    ui.PX1  ui.PX2  ui.MX1  ui.MX2  ui.FR  ui.ALIGN
    VAR ARGS    ui.BOX_ARGS  ui.BOX_CT_ARGS
    CT ARGS     ui.ct_i  ui.rel_ct_i  ui.last_i
    MEASURE     ui.measure
  MEASURE PHASE ui.add_ct_min_wh
  POS PHASE     ui.align_x  ui.align_w  ui.inner_x  ui.inner_w
    BOX POS     ui.box_position  ui.box_translate
  DRAW PHASE    ui.cx
    DRAW STATE  ui.render_state  ui.local_state  ui.image_data
    THEME COLOR ui.color_obj  ui.color_css  ui.color_rgb  ui.color_rgba
    SET BG      ui.set_bg_color  ui.bg_is_dark
    COLOR MATH  ui.hsl  ui.hsl_adjust  ui.alpha_adjust
    TEXT SIZE   ui.measure_text  ui.line_h
  HIT PHASE     ui.set_hit  ui.hit_rect  ui.hit_bbox  ui.hit_box
  LAYERS        ui.layer_def
  INPUT VALUE   ui.input_field  ui.set_interaction_value  ui.set_value
  FOCUS RING    ui.focus_ring
  BUTTON PARTS  ui.button_stack  ui.button_bb  ui.button_text  ui.button_icon
  LIST PARTS    ui.draw_value_row
  DRAG POINT    ui.drag_point
  RESIZER       ui.resizer
  POPUP STATE   ui.set_popup_open  ui.popup_update
  DROPDOWN      ui.dropdown  ui.dropdown_picker
    OPEN        ui.set_dropdown_open  ui.dropdown_open
    EDGES       ui.dropdown_opened  ui.dropdown_closed  ui.dropdown_picked
                ui.dropdown_canceled
    UPDATE      ui.dropdown_update

INTEGRATION
  POINTERS      ui.pointers  ui.pointer  ui.local_pointer  ui.add_pointer


NYI
	checklist
	action-band
	dialog
	slides
	md
	pagenav
	info
	errors
	range-slider
	input-group
	textarea
	[v]select-button
	textarea-input
	num-input
	tags-box
	tags-input
	check-dropdown
	range-calendar
	ranges-calendar
	timeofday-input
	datetime-input
	date-range-input

*/

(function () {
"use strict"

// the <script global> attribute dumps the `ui` namespace into `window`
// for less typing and more name clashing.
let script_attr = k => document.currentScript.hasAttribute(k)
let ui = script_attr('global') || script_attr('ui-global') ? window : {}
window.ui = ui

ui.VERSION = 1 // frozen at 1 until this comment is gone!

//// UTILS -------------------------------------------------------------------

const {
	repl,
	isarray, isstr, isnum, isobj, isobject, isfunc, isbool, obj,
	assert, warn, warn_once, log_error, pr, debug, trace,
	floor, ceil, round, max, min, abs, clamp, snap, logbase, lerp, random,
	dec, num, str, json, json_arg, try_json_arg, words, format_kbytes,
	set, map, array, array_resize, array_move, empty_array, attr,
	empty, empty_set, set_equals,
	assign, entries, insert, remove_value,
	noop, return_true, do_after, do_before,
	runafter, timer, clock_ms,
	copy_to_clipboard,
	freelist,
	hsl_to_rgb_out,
	hsl_to_rgb_hex,
	hsl_to_rgb_int,
	hsl_to_rgba_int,
	hex_to_hsl,
	PI,
	transform_point_x,
	transform_point_y,
	runevery,
	day, week, month, weekday, year_of, month_of, month_day_of, days,
	weekday_name, month_name, time,
	parse_date, format_date,
	lang, S,
	get,
} = glue

ui.clock_ms = clock_ms

let array_freelist = () => freelist(array)

//// THEMES ------------------------------------------------------------------

/*

Themes allow viewing a remote shared screen in the client's own color scheme,
so they can only set colors, never geometry, so that the screen shows
identical geometry to both users otherwise you won't know what you click on!

SCREEN THEME

	ui.screen_theme     () -> 'dark'  get the screen theme
	ui.set_screen_theme (theme=)      set the screen theme

COLORS DEFINITIONS

	ui.color_def  (theme, name, state=, h, s, L, a=1, is_dark=) define color
	ui.color_def  (theme, name, state=, src_name, src_state=, src_theme=, is_dark=)

THEME API, to be used exclusively in the drawing phase!

	ui.color_obj  (name, state=, theme=) -> [css_color, h, s, L, a]
	ui.color_css  (name, state=, theme=) -> css_color   for fillStyle/strokeStyle
	ui.color_rgb  (name, state=, theme=) -> 0xRRGGBB  for WebGL, ignoring alpha
	ui.color_rgba (name, state=, theme=) -> 0xRRGGBBAA  for WebGL, with alpha

	ui.hsl          (h, s, L, a=1) -> css_color     from HSL
	ui.hsl_adjust   (c, h, s, L, a=1) -> css_color  from color c with adjusted h, s, L
	ui.alpha_adjust (c, a) -> css_color        from color c with adjusted alpha

	ui.set_bg_color (color, state=)    set fill color and drawing theme
	ui.bg_is_dark   (bg_color) -> ?    should text be white on this bg?
	ui.theme_is_dark(theme=) -> ?      is (current) theme dark?
	ui.theme        () -> theme

	ui.set_shadow   (name)   set cx.shadowColor etc. for painting a shadow

*/

/// theme objects

function theme_make(name, is_dark) {
	themes[name] = {
		is_dark     : is_dark,
		name        : name,
		color_rules : map(), // {color_name->[color_id, ...]}
		colors      : map(), // {color_id * 512 + state, color}
		shadow      : {},
	}
}
let themes = {}
ui.themes = themes
theme_make('light', false)
theme_make('dark' , true )
themes.dark .dark_theme  = themes.dark
themes.dark .light_theme = themes.light
themes.light.dark_theme  = themes.dark
themes.light.light_theme = themes.light

/// current theme

let screen_theme // root theme
let cur_theme // only set in draw phase, mainly by set_bg_color()
ui.theme = () => cur_theme
ui.theme_is_dark = (theme) => themes[theme ?? cur_theme].is_dark

/// color utils

function hsl(h, s, L, a) {
	return `hsla(${dec(h)}, ${dec(s * 100)}%, ${dec(L * 100)}%, ${a ?? 1})`
}

function hsl_adjust(c, h, s, L, a) {
	return hsl(c[1] * h, c[2] * s, c[3] * L, (c[4] ?? 1) * (a ?? 1))
}

function hsl_adjust_obj(c, h, s, L, a) {
	h = c[1] * h
	s = c[2] * s
	L = c[3] * L
	a = (c[4] ?? 1) * (a ?? 1)
	return [hsl(h, s, L, a), h, s, L, a]
}

function alpha_adjust(c, a) {
	return hsl(c[1], c[2], c[3], (c[4] ?? 1) * a)
}

ui.hsl = hsl
ui.hsl_adjust = hsl_adjust
ui.alpha_adjust = alpha_adjust

/// color states

const STATE_HOVER         = 2**0
const STATE_ACTIVE        = 2**1
const STATE_FOCUSED       = 2**2
const STATE_READONLY      = 2**3
const STATE_ITEM_SELECTED = 2**4 // list items
const STATE_ITEM_FOCUSED  = 2**5 // list items
const STATE_ITEM_ERROR    = 2**6 // list items
const STATE_NEW           = 2**7 // grid cells
const STATE_MODIFIED      = 2**8 // grid cells
const COLOR_STATE_ALL     = 2**9-1

function parse_state_name(name) {
	if (name == 'hover'        ) return STATE_HOVER
	if (name == 'active'       ) return STATE_ACTIVE
	if (name == 'focused'      ) return STATE_FOCUSED
	if (name == 'readonly'     ) return STATE_READONLY
	if (name == 'item-selected') return STATE_ITEM_SELECTED
	if (name == 'item-focused' ) return STATE_ITEM_FOCUSED
	if (name == 'item-error'   ) return STATE_ITEM_ERROR
	if (name == 'new'          ) return STATE_NEW
	if (name == 'modified'     ) return STATE_MODIFIED
}

let state_combi_bits = map()
function parse_state(s) {
	if (!s) return 0
	if (isnum(s)) return s
	if (s == 'normal') return 0
	let state_bits = state_combi_bits.get(s)
	if (!state_bits) {
		state_bits = 0
		for (let state_name of words(s)) {
			let state_bit1 = parse_state_name(state_name)
			assert(state_bit1, 'unknown color state ', state_name)
			state_bits |= state_bit1
		}
		state_combi_bits.set(s, state_bits)
	}
	return state_bits
}

/// color definitions

// Colors are defined in HSL so they can be adjusted if needed. Colors are
// specified by (theme, name, [state]) where state is 'STATE !STATE ...',
// a combination of include and exclude rules (defaults to 'normal').
// Concrete colors can also be specified by prefixing them with a `:` (for
// light colors) or `*` (for dark colors), eg. `:#fff`, `*red`, etc. but that
// throws away the ability to HSL-adjust the color.
// Colors can be copied by specifying (name, [state], [theme], [is_dark]).

function parse_color_state(state) {
	assert(state == null || isstr(state) || isnum(state), 'invalid color state')
	assert(state != '*', '* allowed only to copy all color states')
	if (state == null || state == 'normal')
		return [0, 0]
	if (isnum(state)) {
		assert(
			state >= 0 &&
			state <= COLOR_STATE_ALL &&
			state == (state | 0),
			'invalid color state')
		return [state, 0]
	}
	let required_bits = 0
	let forbidden_bits = 0
	let state_words = words(state)
	assert(state_words.length, 'invalid color state')
	for (let state_word of state_words) {
		let is_forbidden = state_word.startsWith('!')
		let state_name = is_forbidden ? state_word.slice(1) : state_word
		if (state_name == 'normal')
			continue
		let state_bit1 = parse_state_name(state_name)
		assert(state_bit1, 'unknown color state ', state_name)
		if (is_forbidden) {
			assert(!(forbidden_bits & state_bit1), 'duplicate color state ', state_name)
			assert(!(required_bits & state_bit1), 'contradictory color state ', state_name)
			forbidden_bits |= state_bit1
		} else {
			assert(!(required_bits & state_bit1), 'duplicate color state ', state_name)
			assert(!(forbidden_bits & state_bit1), 'contradictory color state ', state_name)
			required_bits |= state_bit1
		}
	}
	return [required_bits, forbidden_bits]
}

function assert_color_obj(color) {
	assert(
		isarray(color) &&
		isstr(color[0]) &&
		isnum(color[1]) &&
		isnum(color[2]) &&
		isnum(color[3]) &&
		(color[4] == null || isnum(color[4])) &&
		(color[5] == null || isbool(color[5])),
		'invalid color object')
}

function resolve_color(color_rules, state_bits) {
	let color
	if (color_rules) {
		for (let i = 1, n = color_rules.length; i < n; i += 3) {
			let required_bits = color_rules[i+0]
			let forbidden_bits = color_rules[i+1]
			let rule_color     = color_rules[i+2]
			if (
				(state_bits & required_bits) == required_bits &&
				!(state_bits & forbidden_bits)
			)
				color = rule_color
		}
		if (!color && state_bits) {
			for (let i = 1, n = color_rules.length; i < n; i += 3) {
				let required_bits = color_rules[i+0]
				let rule_color    = color_rules[i+2]
				if (!required_bits)
					color = rule_color
			}
		}
	}
	return color
}

function color_def(theme_name, name, state, h, s, L, a, is_dark) {
	assert(isstr(theme_name), 'invalid color theme')
	assert(isstr(name) && name, 'invalid color name')
	if (theme_name == '*') { // define color for all themes
		for (let theme_name in themes)
			color_def(theme_name, name, state, h, s, L, a, is_dark)
		return
	}
	let theme = themes[theme_name]
	assert(theme, 'unknown color theme ', theme_name)
	if (state == '*') { // copy every state definition of a color
		assert(isstr(h) && h, 'expected color name to copy for all states')
		assert(s == null && L == null && a == null && is_dark == null,
			'color state copy has extra arguments')
		let src_color_rules = theme.color_rules.get(h)
		assert(src_color_rules, 'unknown color ', h)
		let color_rules = theme.color_rules.get(name)
		let color_id = color_rules ? color_rules[0] : theme.color_rules.size
		color_rules = src_color_rules.slice()
		color_rules[0] = color_id
		theme.color_rules.set(name, color_rules)
		theme.colors.clear()
		return
	}
	let [required_bits, forbidden_bits] = parse_color_state(state)
	let color
	if (isnum(h)) { // h, s, L, a, [is_dark]
		assert(isnum(s) && isnum(L), 'invalid HSL color')
		assert(a == null || isnum(a), 'invalid HSL color alpha')
		assert(is_dark == null || isbool(is_dark), 'invalid is_dark')
		color = [hsl(h, s, L, a), h, s, L, a, is_dark]
	} else if (isarray(h)) { // color object
		assert_color_obj(h)
		color = h
	} else { // name, [state], [theme], [is_dark] (i.e. copy color)
		let src_name       = h
		let src_state      = s
		let src_theme_name = L
		let src_is_dark    = a
		assert(isstr(src_name) && src_name, 'invalid src color name')
		assert(src_theme_name == null || isstr(src_theme_name), 'invalid src color theme')
		assert(src_is_dark == null || isbool(src_is_dark), 'invalid src color is_dark')
		let src_theme = src_theme_name ? themes[src_theme_name] : theme
		assert(src_theme, 'unknown color theme ', src_theme_name)
		let [source_state_bits] = parse_color_state(src_state ?? state)
		let src_color_rules = src_theme.color_rules.get(src_name)
		let c = resolve_color(src_color_rules, source_state_bits)
		assert(c, 'unknown color ', h)
		color = [c[0], c[1], c[2], c[3], c[4], a ?? c[5]]
	}
	let color_rules = theme.color_rules.get(name)
	if (!color_rules) {
		color_rules = [theme.color_rules.size]
		theme.color_rules.set(name, color_rules)
	}
	color_rules.push(required_bits, forbidden_bits, color)
	theme.colors.clear()
}

/// color lookups

// default color to fall back to when a name isn't found in the theme, so a
// missing/misspelled color name doesn't crash the whole frame.
function color_obj(name, state, theme_name) {
	let state_bits = parse_state(state) & COLOR_STATE_ALL
	let theme = theme_name ? themes[theme_name] : cur_theme
	let color_rules = theme.color_rules.get(name)
	let color_id = color_rules && color_rules[0]
	let color_key = color_id != null &&
		color_id * (COLOR_STATE_ALL + 1) + state_bits
	let c = color_key != null && theme.colors.get(color_key)
	if (!c) {
		c = resolve_color(color_rules, state_bits)
		if (c)
			theme.colors.set(color_key, c)
	}
	if (!c) {
		warn_once('no color for ' + name + ',' + state + ',' + theme.name)
		c = resolve_color(theme.color_rules.get('error'), 0)
	}
	return c
}

let CC_COLON = ':'.charCodeAt(0) // prefix for light colors
let CC_STAR  = '*'.charCodeAt(0) // prefix for dark colors

function color_css(name, state, theme_name) {
	if (name.charCodeAt(0) == CC_COLON) { // custom color
		return name.slice(1)
	}
	return color_obj(name, state, theme_name)[0]
}
function bg_is_dark(bg_color) {
	return isarray(bg_color) ? (bg_color[5] ?? bg_color[3] < .5) : cur_theme.is_dark
}

function color_rgb_int(name, state, theme_name) {
	let c = color_obj(name, state, theme_name)
	return hsl_to_rgb_int(c[1], c[2], c[3])
}

function color_rgba_int(name, state, theme_name) {
	let c = color_obj(name, state, theme_name)
	return hsl_to_rgba_int(c[1], c[2], c[3], c[4])
}

/// set fillStyle and set theme based on whether the bg is dark or light!

function set_bg_color(color, state) {
	let dark
	assert(isstr(color))
	let c = color.charCodeAt(0)
	if (c == CC_COLON || c == CC_STAR) { // custom color: '*...' or ':...'
		dark = c == CC_STAR
		color = color.slice(1)
	} else {
		let c = color_obj(color, state)
		dark = c[5] ?? c[3] < .5
		color = c[0]
	}
	cur_theme = dark ? cur_theme.dark_theme : cur_theme.light_theme
	cx.fillStyle = color
}

ui.color_def = color_def
ui.color_obj = color_obj
ui.color_css = color_css
ui.color_rgb = color_rgb_int
ui.color_rgba = color_rgba_int
ui.set_bg_color = set_bg_color
ui.bg_is_dark = bg_is_dark

/// text colors --------------------------------------------------------------

//            theme    name       state       h     s     L    a
// ---------------------------------------------------------------------------
ui.color_def('light', 'text'   , 'normal' ,   0, 0.00, 0.35)
ui.color_def('light', 'text'   , 'focused',   0, 0.00, 0.00)
ui.color_def('light', 'text'   , 'hover'  ,   0, 0.00, 0.10)
ui.color_def('light', 'text'   , 'active' ,   0, 0.00, 0.00)
ui.color_def('light', 'text'   , 'readonly',  0, 0.00, 0.50)
ui.color_def('dark' , 'text'   , 'normal' ,   0, 0.00, 0.80)
ui.color_def('dark' , 'text'   , 'focused',   0, 0.00, 1.00)
ui.color_def('dark' , 'text'   , 'hover'  ,   0, 0.00, 1.00)
ui.color_def('dark' , 'text'   , 'active' ,   0, 0.00, 1.00)
ui.color_def('dark' , 'text'   , 'readonly',  0, 0.00, 0.60)

ui.color_def('light', 'label'  , 'normal' ,   0, 0.00, 0.00)
ui.color_def('light', 'label'  , 'hover'  ,   0, 0.00, 0.00, 0.9)
ui.color_def('dark' , 'label'  , 'normal' ,   0, 0.00, 0.95, 0.7)
ui.color_def('dark' , 'label'  , 'hover'  ,   0, 0.00, 0.90, 0.9)

ui.color_def('dark' , 'link'   , 'normal' ,  26, 0.88, 0.60)
ui.color_def('dark' , 'link'   , 'hover'  ,  26, 0.99, 0.70)
ui.color_def('dark' , 'link'   , 'active' ,  26, 0.99, 0.80)
ui.color_def('light', 'link'   , 'normal' , 252, 0.50, 0.50, 1, true)
ui.color_def('light', 'link'   , 'hover'  , 252, 0.50, 0.40, 1, true)
ui.color_def('light', 'link'   , 'active' , 252, 0.50, 0.30, 1, true)

ui.color_def('light', 'heading', 'normal' ,   0, 0.00, 0.55)
ui.color_def('dark' , 'heading', 'normal' , 252, 0.10, 0.55)

ui.color_def('light', 'faint'  , 'normal' ,   0, 0.00, 0.70)
ui.color_def('dark' , 'faint'  , 'normal' ,   0, 0.00, 0.30)

ui.color_def('light', 'marker' , 'normal' ,  61, 1.00, 0.35)
ui.color_def('light', 'marker' , 'hover'  ,  61, 1.00, 0.42)
ui.color_def('light', 'marker' , 'active' ,  61, 1.00, 0.48)
ui.color_def('dark' , 'marker' , 'normal' ,  61, 1.00, 0.57)
ui.color_def('dark' , 'marker' , 'hover'  ,  61, 1.00, 0.65)
ui.color_def('dark' , 'marker' , 'active' ,  61, 1.00, 0.72)

ui.color_def('light', 'error-text', 'normal',   0, 0.85, 0.45)
ui.color_def('dark' , 'error-text', 'normal',   0, 0.85, 0.65)
ui.color_def('light', 'green-text', 'normal', 120, 0.59, 0.24)
ui.color_def('dark' , 'green-text', 'normal', 120, 0.59, 0.54)

/// border colors ------------------------------------------------------------

//            theme    name        state       h     s     L     a
// ---------------------------------------------------------------------------
ui.color_def('light', 'light'   , 'normal' ,   0,    0, 0.90)
ui.color_def('light', 'light'   , 'hover'  ,   0,    0, 0.70)
ui.color_def('light', 'intense' , 'normal' ,   0,    0, 0.90)
ui.color_def('light', 'intense' , 'focused',   0,    0, 0.70)
ui.color_def('light', 'intense' , 'hover'  ,   0,    0, 0.60)
ui.color_def('light', 'max'     , 'normal' ,   0,    0,    0)

ui.color_def('dark' , 'light'   , 'normal' , 216, 0.17, 0.15)
ui.color_def('dark' , 'light'   , 'hover'  , 216, 0.21, 0.13)
ui.color_def('dark' , 'intense' , 'normal' , 216, 0.15, 0.19)
ui.color_def('dark' , 'intense' , 'focused', 216, 0.06, 0.33)
ui.color_def('dark' , 'intense' , 'hover'  , 216, 0.04, 0.46)
ui.color_def('dark' , 'max'     , 'normal' ,   0,    0,    1)

/// background colors --------------------------------------------------------

//            theme    name      state        h     s     L     a
// -------------------------------------------------------------
ui.color_def('light', 'bg0'   , 'normal'  ,   0, 0.00, 0.98)
ui.color_def('light', 'bg'    , 'normal'  ,   0, 0.00, 1.00)
ui.color_def('light', 'bg'    , 'hover'   ,   0, 0.00, 0.95)
ui.color_def('light', 'bg'    , 'active'  ,   0, 0.00, 0.93)
ui.color_def('light', 'bg'    , 'readonly',   0, 0.00, 0.96)
ui.color_def('light', 'bg1'   , 'normal'  ,   0, 0.00, 0.95)
ui.color_def('light', 'bg1'   , 'hover'   ,   0, 0.00, 0.93)
ui.color_def('light', 'bg1'   , 'active'  ,   0, 0.00, 0.90)
ui.color_def('light', 'bg2'   , 'normal'  ,   0, 0.00, 0.85)
ui.color_def('light', 'bg2'   , 'hover'   ,   0, 0.00, 0.82)
ui.color_def('light', 'bg3'   , 'normal'  ,   0, 0.00, 0.70)
ui.color_def('light', 'bg3'   , 'hover'   ,   0, 0.00, 0.75)
ui.color_def('light', 'bg3'   , 'active'  ,   0, 0.00, 0.80)
ui.color_def('light', 'bg3'   , 'readonly',   0, 0.00, 0.85)
ui.color_def('light', 'alt'   , 'normal'  ,   0, 0.00, 0.98) // grid cell alternate
ui.color_def('light', 'alt'   , 'readonly',   0, 0.00, 0.94)
ui.color_def('light', 'smoke' , 'normal'  ,   0, 0.00, 1.00, 0.80)
ui.color_def('light', 'progress', 'normal',  120, 0.59, 0.45)
ui.color_def('light', 'input' , 'normal'  ,   0, 0.00, 0.98)
ui.color_def('light', 'input' , 'focused' ,   0, 0.00, 1.00)
ui.color_def('light', 'input' , 'hover'   ,   0, 0.00, 0.94)
ui.color_def('light', 'input' , 'active'  ,   0, 0.00, 0.90)
ui.color_def('light', 'input' , 'readonly',   0, 0.00, 0.90)

ui.color_def('dark' , 'bg0'   , 'normal'  , 216, 0.28, 0.08)
ui.color_def('dark' , 'bg'    , 'normal'  , 216, 0.28, 0.10)
ui.color_def('dark' , 'bg'    , 'hover'   , 216, 0.28, 0.12)
ui.color_def('dark' , 'bg'    , 'active'  , 216, 0.28, 0.14)
ui.color_def('dark' , 'bg'    , 'readonly', 216, 0.12, 0.12)
ui.color_def('dark' , 'bg1'   , 'normal'  , 216, 0.28, 0.15)
ui.color_def('dark' , 'bg1'   , 'hover'   , 216, 0.28, 0.19)
ui.color_def('dark' , 'bg1'   , 'active'  , 216, 0.28, 0.22)
ui.color_def('dark' , 'bg2'   , 'normal'  , 216, 0.28, 0.22)
ui.color_def('dark' , 'bg2'   , 'hover'   , 216, 0.28, 0.25)
ui.color_def('dark' , 'bg3'   , 'normal'  , 216, 0.28, 0.29)
ui.color_def('dark' , 'bg3'   , 'hover'   , 216, 0.28, 0.31)
ui.color_def('dark' , 'bg3'   , 'active'  , 216, 0.28, 0.33)
ui.color_def('dark' , 'bg3'   , 'readonly', 216, 0.15, 0.25)
ui.color_def('dark' , 'alt'   , 'normal'  , 260, 0.28, 0.13)
ui.color_def('dark' , 'alt'   , 'readonly', 260, 0.12, 0.14)
ui.color_def('dark' , 'smoke' , 'normal'  ,   0, 0.00, 0.00, 0.70)
ui.color_def('dark' , 'progress', 'normal',  120, 0.59, 0.45)
ui.color_def('dark' , 'input' , 'normal'  , 216, 0.28, 0.17)
ui.color_def('dark' , 'input' , 'focused' , 216, 0.28, 0.08)
ui.color_def('dark' , 'input' , 'hover'   , 216, 0.28, 0.21)
ui.color_def('dark' , 'input' , 'active'  , 216, 0.28, 0.25)
ui.color_def('dark' , 'input' , 'readonly', 216, 0.28, 0.21)

// disable alt color. comment these to get it back.
ui.color_def('*' , 'alt', 'normal' , 'bg')
ui.color_def('*' , 'alt', 'readonly', 'bg', 'readonly')

ui.color_def('light', 'scrollbar', 'normal' ,   0, 0.00, 0.70, 0.1)
ui.color_def('light', 'scrollbar', 'hover'  ,   0, 0.00, 0.70, 0.2)

ui.color_def('dark' , 'scrollbar', 'normal' , 216, 0.28, 0.37, 0.1)
ui.color_def('dark' , 'scrollbar', 'hover'  , 216, 0.28, 0.37, 0.2)

ui.color_def('light', 'scrollbar-thumb', 'normal' ,   0, 0.00, 0.70, 0.5)
ui.color_def('light', 'scrollbar-thumb', 'hover'  ,   0, 0.00, 0.75, 0.8)

ui.color_def('dark' , 'scrollbar-thumb', 'normal' , 216, 0.28, 0.37, 0.5)
ui.color_def('dark' , 'scrollbar-thumb', 'hover'  , 216, 0.28, 0.39, 0.8)

ui.color_def('*', 'search' , 'normal',  60,  1.00, 0.80) // quicksearch text bg
ui.color_def('*', 'info'   , 'normal', 200,  1.00, 0.30) // info bubbles
ui.color_def('*', 'warn'   , 'normal',  39,  1.00, 0.50) // warning bubbles
ui.color_def('*', 'error'  , 'normal',   0,  0.54, 0.43) // error bubbles

// grid cell & row states. these need to be opaque!
ui.color_def('light', 'item', 'item-focused'                       ,   0, 0.00, 0.93)
ui.color_def('light', 'item', 'item-selected'                      ,   0, 0.00, 0.91)
ui.color_def('light', 'item', 'item-focused item-selected'         ,   0, 0.00, 0.87)
ui.color_def('light', 'item', 'item-focused focused'               ,   0, 0.00, 0.87)
ui.color_def('light', 'item', 'item-focused item-selected focused' , 139 / 239 * 360, 141 / 240, 206 / 240)
ui.color_def('light', 'item', 'item-selected focused !item-focused',
	139 / 239 * 360, 150 / 240, 217 / 240)
ui.color_def('light', 'item', 'item-error'                         ,   0, 0.54, 0.43)

ui.color_def('light', 'item', 'readonly'                           ,   0, 0.00, 0.93)
// must come after the plain readonly rule above, which would override it.
ui.color_def('light', 'item', 'item-selected focused readonly !item-focused',
	139 / 239 * 360, 0.35, 217 / 240)

ui.color_def('*'    , 'row' , 'item-focused'                       , 'bg')
ui.color_def('*'    , 'row' , 'item-focused readonly'              , 'bg', 'readonly')
ui.color_def('light', 'row' , 'item-focused focused'               , 139 / 239 * 360, 150 / 240, 231 / 240)
ui.color_def('light', 'row' , 'item-focused focused readonly'      , 139 / 239 * 360, 0.35, 231 / 240)

ui.color_def('dark' , 'item', 'item-focused'                       , 195, 0.06, 0.12)
ui.color_def('dark' , 'item', 'item-selected'                      ,   0, 0.00, 0.20)
ui.color_def('dark' , 'item', 'item-focused item-selected'         , 208, 0.11, 0.23)
ui.color_def('dark' , 'item', 'item-focused focused'               ,   0, 0.00, 0.23)
ui.color_def('dark' , 'item', 'item-focused item-selected focused' , 211, 0.62, 0.24)
ui.color_def('dark' , 'item', 'item-selected focused !item-focused',
	211, 0.62, 0.19)
ui.color_def('dark' , 'item', 'item-selected focused readonly !item-focused',
	211, 0.35, 0.19)
ui.color_def('dark' , 'item', 'item-error'                         ,   0, 0.54, 0.43)

ui.color_def('dark' , 'row' , 'item-focused focused'               , 212, 0.61, 0.13)
ui.color_def('dark' , 'row' , 'item-focused focused readonly'      , 212, 0.35, 0.13)

// toggle, checkbox, radio, slider, enum_toggle
ui.color_def('*'    , 'toggle', '*'                     , 'bg2')
ui.color_def('light', 'toggle', 'item-selected'         , 'link', 'normal')
ui.color_def('light', 'toggle', 'hover item-selected'   , 'link', 'hover' )
ui.color_def('dark' , 'toggle', 'item-selected'         , 'link', 'normal', 'dark', true)
ui.color_def('dark' , 'toggle', 'hover item-selected'   , 'link', 'hover' , 'dark', true)

// desaturate selected toggle bg color when readonly
ui.color_def('light', 'toggle', 'readonly item-selected',
	hsl_adjust_obj(color_obj('toggle', 'item-selected', 'dark'), 1, 0, 0.6))
ui.color_def('dark' , 'toggle', 'readonly item-selected',
	hsl_adjust_obj(color_obj('toggle', 'item-selected', 'dark'), 1, 0, 0.7))

// toggle thumb is text with more contrast
ui.color_def('*'    , 'thumb' , 'normal'   , 'text', 'active'  , 'dark')
ui.color_def('light', 'thumb' , 'readonly' , 'text', 'active'  , 'dark')
ui.color_def('dark' , 'thumb' , 'readonly' , 'text', 'normal'  , 'dark')

// enum_toggle
ui.color_def('*', 'toggle', 'item-focused item-selected'         , 'toggle', 'item-selected')
ui.color_def('*', 'toggle', 'item-focused item-selected readonly', 'toggle', 'readonly item-selected')

ui.color_def('*', 'toggle-text', 'normal'  , 'text', 'normal')
ui.color_def('*', 'toggle-text', 'hover'   , 'text', 'normal')
ui.color_def('*', 'toggle-text', 'item-selected'                              , 'text', 'active')
ui.color_def('*', 'toggle-text', 'readonly'                                   , 'text', 'readonly')
ui.color_def('*', 'toggle-text', 'readonly focused'                           , 'text', 'normal')
ui.color_def('*', 'toggle-text', 'readonly item-selected'                     , 'text', 'normal')
ui.color_def('*', 'toggle-text', 'readonly item-selected focused'             , 'text', 'active')
//ui.color_def('*', 'toggle-text' , 'readonly item-selected' , 'text', 'normal')
//ui.color_def('*', 'toggle-text' , 'readonly focused'       , 'text', 'normal')

// grid cell state dots
ui.color_def('light', 'item', 'new'           , 240, 1.00, 0.67)
ui.color_def('light', 'item', 'modified'      , 130, 1.00, 0.38)
ui.color_def('light', 'item', 'new modified'  , 180, 1.00, 0.38)

ui.color_def('dark' , 'item', 'new'           , 240, 0.75, 0.67)
ui.color_def('dark' , 'item', 'modified'      , 130, 0.69, 0.54)
ui.color_def('dark' , 'item', 'new modified'  , 180, 0.65, 0.49)

//// CANVAS SETUP ------------------------------------------------------------

/*

There's only one global canvas stretched to the entire viewport for now
since we're not planning to have our canvas-based UI embedded in a normal
HTML page any time soon.

*/

function css(s) {
	let style = document.createElement('style')
	style.innerHTML = s
	document.head.appendChild(style)
}

css(`

* { box-sizing: border-box; }

html, body {
	width: 100%;
	height: 100%;
	padding: 0;
	margin: 0;
	border: 0;
	overflow: hidden;
	touch-action: none;
}

body {
	display: flex;
}

.ui-screen {
	position: relative; /* all inner elements are positioned relative to it */
	overflow: hidden; /* because hidden <input> elements go out of screen */
	flex: 1; /* stretch it */
}

.ui-canvas {
	position: absolute;
}

.ui-canvas:focus {
	outline: none;
}

.ui-input, .ui-input:focus {
	position: absolute;
	padding: 0;
	margin: 0;
	border: 0;
	background: none;
	outline: none;
	cursor: inherit;
}

`)

let screen = document.createElement('div')
screen.classList.add('ui-screen')
ui.screen = screen

let canvas = document.createElement('canvas')
canvas.classList.add('ui-canvas')
canvas.setAttribute('tabindex', 0)
screen.appendChild(canvas)

let cx = canvas.getContext('2d')
ui.cx = cx // drawing phase

let screen_w, screen_h, screen_dpr
let dpr // frame's dpr (comes with the frame in remote views)

function resize_canvas() {
	let dpr1 = devicePixelRatio
	let screen_r = screen.getBoundingClientRect()
	let w = floor(screen_r.width  * dpr1)
	let h = floor(screen_r.height * dpr1)
	if (screen_w == w && screen_h == h && dpr == dpr1)
		return
	dpr = dpr1
	screen_dpr = dpr1
	screen_w = w
	screen_h = h
	canvas.style.width  = (screen_w / dpr) + 'px'
	canvas.style.height = (screen_h / dpr) + 'px'
	canvas.width  = screen_w
	canvas.height = screen_h
	font_size_normal = ui.font_size_normal * dpr
	animate()
}
window.addEventListener('resize', resize_canvas)

let screen_theme_name = document.documentElement.getAttribute('theme') ?? 'light'
ui.default_font       = document.documentElement.getAttribute('font' ) ?? 'Arial'
function set_screen_bg() {
	cur_theme = screen_theme
	let color = color_css('bg')
	cur_theme = null
	document.documentElement.style.background = color
}
ui.set_screen_theme = function(name) {
	name ??= system_in_dark_mode() ? 'dark' : 'light'
	screen_theme = themes[name]
	set_screen_bg()
}
ui.screen_theme = () => screen_theme.name

function system_in_dark_mode() {
	let mql = window.matchMedia
		&& window.matchMedia('(prefers-color-scheme: dark)')
	return !!(mql && mql.matches)
}

window.matchMedia('(prefers-color-scheme: dark)')
	.addEventListener('change', function(ev) {
		ui.set_screen_theme()
	})

// prevent flicker on load by setting the screen's background color now.
ui.set_screen_theme()
set_screen_bg()

/// font loading

let fonts_to_load = []
ui.load_font = function(name, url, desc) {
	fonts_to_load.push([name, url, desc])
}

document.addEventListener('DOMContentLoaded', async function() {
	let promises = []
	for (let [name, url, desc] of fonts_to_load) {
		desc ??= url.includes('.var.') ? {weight: '1 1000'} : {}
		let font = new FontFace(name, `url(${url})`, desc)
		promises.push(font.load().then(loaded => document.fonts.add(loaded)))
	}
	await Promise.all(promises)
	await document.fonts.ready
	ready = true
	assert(ui.main, 'ui.main not set')
	document.body.appendChild(screen)
	resize_canvas()
	canvas.focus()
})

//// MOUSE HANDLING ----------------------------------------------------------

/*

We support multiple pointers for screen sharing / remote control situations
but only one can be active at any one time, so two users can't hover two
things at the same time and can't drag multiple things at the same time,
and other users can't use the mouse while one user is dragging something.

"true" multiple pointer support may sound cool, but it would complicate
mouse handling *for every widget*, and it would be a nightmare to figure
out what ops are allowed in the UI while one user is dragging something.

MULTIPLE POINTERS

	ui.pointers        [p1, ...]
	ui.add_pointer     () -> pointer     create a pointer
	ui.pointer         -> p              active pointer

MOUSE POSITION

	ui.mx              active pointer x-coord, transformed
	ui.my              active pointer y-coord, transformed
	ui.mx_notrans      active pointer x-coord
	ui.my_notrans      active pointer y-coord
	ui.update_mouse    ()   update ui.mx, ui.my to current transform

MOUSE BUTTONS STATE

	ui.pressed         active pointer pressed
	ui.click           active pointer clicked
	ui.clickup         left button released this frame
	ui.dblclick        active pointer double-clicked
	ui.tripleclick     active pointer triple-clicked
	ui.local_pointer   default pointer that tracks the local mouse and keyboard
	ui.mx0, ui.my0     mouse position at the start of the drag

MOUSE WHEEL STATE

	ui.wheel_dy        active pointer wheel delta
	ui.trackpad        wheel input is from a trackpad
	ui.capture_ctrl_wheel (id)  Ctrl+wheel over id doesn't zoom the page

DRAGGING FILES FROM THE OS

	ui.dragging_files  [{type}, ...] files dragged over the screen, or null
	ui.dropped_files   [file1, ...] files dropped this frame, or null

HIT HELPERS

	ui.hit_rect        (x, y, w, h) -> ?
	ui.hit_bbox        (x1, y1, x2, y2) -> ?     bb means bounding box
	ui.hit_box         (a, i) -> ?   test the pointer against a box

MOUSE HIT STATE

	ui.captured_id     id of the widget that mouse is down on
	ui.captured        (id) -> cs | null  get captured state if mouse is captured
	ui.capture         (id)  capture the mouse without a press, if id is hit;
	                         the next click release drops it, Escape cancels it
	ui.hit             (id, k=) -> hs|v|null  hit state if id is directly hit or dragging
	ui.clicked         (id) -> hs|null    hit state if id was clicked this frame
	ui.clicked_outside (id) -> ?          left click outside the container and its popups
	ui.dblclicked      (id) -> hs|null    hit state if id was double-clicked
	ui.tripleclicked   (id) -> hs|null    hit state if id was triple-clicked
	ui.rightclicked    (id) -> hs|false|undefined
	ui.hit_match       (id_prefix) -> suffix|undefined    read the hit id suffix
	ui.capture_match   (id_prefix) -> suffix|undefined
	ui.hit_enter       (id) -> ?          pointer entered the widget
	ui.hit_leave       (id) -> ?          pointer left the widget
	ui.hovers          (id) -> hs|null    hit state if mouse hovers or dragging over id
	ui.set_hit         (id) -> hs         mark id as hovered (in hit phase only)
	ui.drag            (id, axis=, threshold=) -> cs|null
	                   drag state if id is captured
	  axis             'x'|'y'|'xy' (default)|'none'
	  threshold        px to move before cs.moved; default ui.drag_threshold
	  cs.drag          first frame of the drag
	  cs.dragging      every frame from drag to drop
	  cs.drop          last frame of the drag
	  cs.cancel        Escape canceled the drag; last frame of the drag
	  cs.dx,dy         how far the mouse moved since the press
	  cs.moved         'l'|'r'|'t'|'b': drag-move direction, if past the threshold
	ui.captured_or_hit (id) -> cs|hs|null   ui.captured(id) || ui.hit(id)

HIT CONTROL

	ui.nohit           ()    exclude last command from hit-testing

CURSOR

	ui.set_cursor  (cursor='initial')   set cursor for this frame

*/

ui.pointers = []

ui.add_pointer = function() {

	let p = {}

	p.mx = null
	p.my = null
	p.pressed = false
	p.key_state = set() // keys held down by this pointer's user
	reset_pointer_state(p)

	ui.pointers.push(p)

	p.remove = function() {
		remove_value(ui.pointers, p)
	}

	p.activate = function() {

		if (ui.pointer && ui.pointer != p && ui.pointer.pressed)
			return

		ui.pointer = p

		if (!p.pressed) {
			if (ui.mx == null && p.mx != null) ui.mouseenter = true
			if (ui.mx != null && p.mx == null) ui.mouseleave = true
		}

		ui.mx         = p.mx
		ui.my         = p.my
		ui.mx_notrans = p.mx
		ui.my_notrans = p.my
		ui.pressed    = p.pressed
		ui.click      = p.click
		ui.rightclick = p.rightclick
		ui.clickup    = p.clickup
		ui.dblclick   = p.dblclick
		ui.tripleclick = p.tripleclick
		ui.wheel_dy   = p.wheel_dy
		ui.trackpad   = p.trackpad

		return true
	}

	return p
}

ui.mx0 = null
ui.my0 = null
ui.captured_id = null

ui.local_pointer = ui.add_pointer()

ui.local_pointer.activate()

function reset_pointer_state(p) {
	p.click = false
	p.rightclick = false // right button press for the current frame
	p.clickup = false
	p.dblclick = false
	p.tripleclick = false
	p.wheel_dy = 0
	p.trackpad = false
	p.mouseenter = false
	p.mouseleave = false
}

function update_mouse(ev) {
	ui.local_pointer.mx = round(ev.clientX * dpr)
	ui.local_pointer.my = round(ev.clientY * dpr)
}

screen.addEventListener('pointerdown', function(ev) {
	update_mouse(ev)
	if (ev.button == 0) {
		ui.local_pointer.click = true
		ui.local_pointer.pressed = true
		if (ev.target == canvas)
			canvas.setPointerCapture(ev.pointerId)
	} else if (ev.button == 2) {
		ui.local_pointer.rightclick = true
	}
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('contextmenu', function(ev) {
	if (ev.target == canvas && ui.local_pointer.rightclick)
		ev.preventDefault()
})

screen.addEventListener('pointerup', function(ev) {
	update_mouse(ev)
	if (ev.button == 0) {
		ui.local_pointer.pressed = false
		ui.local_pointer.clickup = true
		if (ev.target == canvas)
			canvas.releasePointerCapture(ev.pointerId)
	}
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('click', function(ev) {
	if (ev.button != 0 || (ev.detail != 2 && ev.detail != 3))
		return
	update_mouse(ev)
	if (ev.detail == 2)
		ui.local_pointer.dblclick = true
	else
		ui.local_pointer.tripleclick = true
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('pointermove', function(ev) {
	update_mouse(ev)
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('pointerenter', function(ev) {
	update_mouse(ev)
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('pointerleave', function(ev) {
	if (ui.pointer != ui.local_pointer || ui.captured_id == null) {
		ui.local_pointer.mx = null
		ui.local_pointer.my = null
	}
	ui.local_pointer.activate()
	ui.set_cursor()
	apply_cursor()
	animate()
})

// -> true if a widget hovered in the last frame captured Ctrl+wheel in its build.
function is_ctrl_wheel_captured() {
	for (let id of hit_state_map.keys())
		if (state_map.get(id)?.capture_ctrl_wheel_build_no == build_no - 1)
			return true
	return false
}

// NOTE: wheelDeltaY is 150 in chrome and 120 if FF. Browser developers...
screen.addEventListener('wheel', function(ev) {
	if (ev.ctrlKey && is_ctrl_wheel_captured())
		ev.preventDefault()
	ui.local_pointer.wheel_dy = ev.deltaY * dpr
	if (!ui.local_pointer.wheel_dy)
		return
	ui.local_pointer.trackpad = ev.wheelDeltaY === -ev.deltaY * 3
	update_mouse(ev)
	ui.local_pointer.activate()
	animate()
})

// dragging files from the OS. drags without files are left to the browser.

ui.dragging_files = null // [{type}, ...] while files are dragged over the screen
ui.dropped_files = null // [file1, ...] on the frame the files are dropped

screen.addEventListener('dragover', function(ev) {
	if (!ev.dataTransfer.types.includes('Files'))
		return
	ev.preventDefault()
	ev.dataTransfer.dropEffect = 'copy'
	// only the MIME types can be read before the drop.
	let files = []
	for (let item of ev.dataTransfer.items)
		if (item.kind == 'file')
			files.push({type: item.type})
	ui.dragging_files = files
	update_mouse(ev)
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('dragleave', function(ev) {
	if (!ev.dataTransfer.types.includes('Files'))
		return
	// dragleave fires also when moving between the screen's child elements.
	if (screen.contains(ev.relatedTarget))
		return
	ui.dragging_files = null
	ui.local_pointer.mx = null
	ui.local_pointer.my = null
	ui.local_pointer.activate()
	animate()
})

screen.addEventListener('drop', function(ev) {
	if (!ev.dataTransfer.types.includes('Files'))
		return
	ev.preventDefault()
	let files = []
	for (let file of ev.dataTransfer.files)
		files.push(file)
	ui.dragging_files = null
	ui.dropped_files = files
	update_mouse(ev)
	ui.local_pointer.activate()
	animate()
})

function hit_bbox(x1, y1, x2, y2) {
	return (
		(ui.mx >= x1 && ui.mx < x2) &&
		(ui.my >= y1 && ui.my < y2)
	)
}
ui.hit_bbox = hit_bbox
function hit_rect(x, y, w, h) {
	return hit_bbox(x, y, x+w, y+h)
}
ui.hit_rect = hit_rect

/// mouse pointer on current transform

ui.update_mouse = function() {
	let m = cx.getTransform().invertSelf()
	let mx = ui.mx_notrans
	let my = ui.my_notrans
	ui.mx = transform_point_x(m, mx, my)
	ui.my = transform_point_y(m, mx, my)
}

/// mouse capture state

let capture_state

function capture(id) {
	ui.captured_id = id
	capture_state = assign(obj(), hovers(id))
	ui.mx0 = ui.mx
	ui.my0 = ui.my
}

ui.capture = capture

function captured(id) {
	return id && ui.captured_id == id && capture_state || null
}
ui.captured = captured

function release_capture() {
	ui.captured_id = null
	capture_state = null
	ui.click = false
	ui.pointer.click = false
}

function cancel_capture() {
	if (ui.captured_id == null || !ui.keydown('escape'))
		return
	capture_state.cancel = true
	consume_key_down('escape')
}

/// drag & drop

ui.drag_threshold = 10

ui.drag = function(id, axis, threshold) {
	let cs = captured(id)
	if (!cs)
		return null
	let move_x = !axis || axis == 'x' || axis == 'xy'
	let move_y = !axis || axis == 'y' || axis == 'xy'
	cs.dx = move_x ? ui.mx - ui.mx0 : 0
	cs.dy = move_y ? ui.my - ui.my0 : 0
	if (!cs.moved) {
		threshold = (threshold ?? ui.drag_threshold) * dpr // in device px
		let adx = abs(cs.dx) // distance moved on x
		let ady = abs(cs.dy) // distance moved on y
		if (adx > threshold || ady > threshold)
			cs.moved = adx >= ady
				? (cs.dx < 0 ? 'l' : 'r')
				: (cs.dy < 0 ? 't' : 'b')
	}
	cs.drag = ui.click // the hit phase captured it this frame
	cs.dragging = true
	cs.drop = ui.clickup
	return cs
}

ui.drag_or_hit = function(id, axis) {
	return ui.drag(id, axis) || hit(id)
}

function captured_or_hit(id) {
	return captured(id) || hit(id)
}
ui.captured_or_hit = captured_or_hit

/// setting the cursor icon

let cur_cursor
ui.set_cursor = function(cursor) {
	cur_cursor = cursor
}

function apply_cursor() {
	let cursor = cur_cursor ?? 'initial'
	let screen_cursor = cursor == 'initial' ? 'default' : cursor
	// when the mouse is captured, setting the cursor for the element that
	// is hovered doesn't work anymore, so we use this hack instead.
	let root_style = document.documentElement.style
	let root_cursor = ui.captured_id ? cursor : ''
	if (root_style.cursor != root_cursor)
		root_style.setProperty('cursor', root_cursor, 'important')
	if (screen.style.cursor != screen_cursor)
		screen.style.cursor = screen_cursor
	if (canvas.style.cursor != cursor)
		canvas.style.cursor = cursor
}

/// setting the browser tooltip

let cur_tooltip
ui.set_tooltip = function(tooltip) {
	cur_tooltip = tooltip
}

function apply_tooltip() {
	let tooltip = cur_tooltip ?? ''
	if (canvas.title != tooltip)
		canvas.title = tooltip
}

//// KEYBOARD HANDLING -------------------------------------------------------

/*

	ui.keydown         (key) -> ?    check whether the key was pressed
	ui.keyup           (key) -> ?    check whether the key was released
	ui.keypressed      (key) -> ?    check if the active pointer's user holds a key

	ui.key_chars       () -> s  printable characters typed this frame
	ui.key_events -> [['down'|'up', full_key, key, char, ctrl, alt, shift], ...]
	ui.keys_down       () -> n  count keydown events
	ui.keys_up         () -> n  count keyup events

	ui.clipboard_text -> text read from the clipboard
	ui.clipboard_data -> {type -> text} from the current paste event
	ui.clipboard_files -> [file1, ...] files from the current paste event

	ui.capture_keys    ()     remove current keydown() and keyup() events
	ui.capture_keydown (key, target=)  stop the browser from acting on a keydown
	ui.capture_keyup   (key, target=)  stop the browser from acting on a keyup
		target = 'canvas' limits capture to events targeting the canvas

*/

let key_downs = set()
let key_ups   = set()

ui.key_events = [] // [key_event1, ...]

// keys that the app handles itself so the browser must not act on them.
// capture is app-wide, so widget modules register at load time.
let captured_keydowns = obj() // {full_key->true|'canvas'}
let captured_keyups   = obj() // {full_key->true|'canvas'}

ui.capture_keydown = function(key, target) {
	captured_keydowns[key] = target ?? true
}

ui.capture_keyup = function(key, target) {
	captured_keyups[key] = target ?? true
}

// the modifiers come from the keys that p's user is holding, so the event must
// be made on the machine where the key is typed. a forwarded event carries its
// modifiers with it and is replayed with apply_key_event().
function make_key_event(p, ev_name, key) {
	let char = key
	key = key.toLowerCase()
	// cmd is what ctrl is on a mac, and it's the same shortcuts either way.
	if (key == 'control' || key == 'meta')
		key = 'ctrl'
	let ctrl  = p.key_state.has('ctrl' ) && key != 'ctrl'
	let alt   = p.key_state.has('alt'  ) && key != 'alt'
	let shift = p.key_state.has('shift') && key != 'shift'
	char = char.length == 1 && !ctrl && !alt ? char : null
	let prefix = ctrl || alt || shift
		? (ctrl?'ctrl ':'')+(alt?'alt ':'')+(shift?'shift ':'')
		: ''
	return [ev_name, prefix + key, key, char, ctrl, alt, shift]
}

function apply_key_event(p, ev) {
	let ev_name  = ev[0]
	let full_key = ev[1]
	let key      = ev[2]
	let key_set = ev_name == 'down' ? key_downs : key_ups
	key_set.add(key)
	key_set.add(full_key)
	ui.key_events.push(ev)
	if (ev_name == 'down')
		p.key_state.add(key)
	else
		p.key_state.delete(key)
	p.activate() // typing takes over from whoever was driving
	animate()
}

function process_key(ev_name, key) {
	let p = ui.local_pointer
	let ev = make_key_event(p, ev_name, key)
	apply_key_event(p, ev)
	return ev
}

function process_dom_key(dom_ev, ev_name, captured_keys) {
	let [, full_key, key, char] = process_key(ev_name, dom_ev.key)
	if (key == 'tab') {
		dom_ev.preventDefault()
		return
	}
	let captured = captured_keys[full_key]
	if (captured == 'canvas')
		captured = dom_ev.target == canvas
	let typing = char != null && dom_ev.target == drawn_focused_input

	if (captured && !typing)
		dom_ev.preventDefault()
}
document.addEventListener('keydown', function(ev) {
	process_dom_key(ev, 'down', captured_keydowns)
})
document.addEventListener('keyup', function(ev) {
	process_dom_key(ev, 'up', captured_keyups)
})

document.addEventListener('copy', function(ev) {
	if (ev.defaultPrevented || ev.target != canvas)
		return
	// Read the callback without running the widget's update outside a build.
	let s = state_map.get(ui.focused_id)
	s?.on_copy?.(ev)
})

document.addEventListener('paste', function(ev) {
	// getting the clipboard contents and setting keydown of pseudo-key 'paste'.
	let data = obj()
	for (let type of ev.clipboardData.types)
		if (type != 'Files')
			data[type] = ev.clipboardData.getData(type)
	ui.clipboard_data = data
	ui.clipboard_text = data['text/plain'] ?? ''
	let files = []
	for (let file of ev.clipboardData.files)
		files.push(file)
	ui.clipboard_files = files
	process_key('down', 'paste')
	// because nobody is there to depress this key.
	ui.local_pointer.key_state.delete('paste')
	animate()
})

ui.capture_keys = function() {
	key_downs.clear()
	key_ups.clear()
	ui.key_events.length = 0
}

ui.keydown = function(key) {
	return key_downs.has(key)
}

ui.keyup = function(key) {
	return key_ups.has(key)
}

ui.keypressed = function(key) {
	return ui.pointer.key_state.has(key)
}

// printable characters typed this frame
ui.key_chars = function() {
	let s = ''
	for (let ev of ui.key_events)
		if (ev[0] == 'down' && ev[3] != null)
			s += ev[3]
	return s
}

function consume_key_down(key) {
	for (let i = ui.key_events.length-1; i >= 0; i--) {
		let ev = ui.key_events[i]
		if (ev[0] == 'down' && ev[2] == key) {
			key_downs.delete(ev[1])
			key_downs.delete(ev[2])
			ui.key_events.splice(i, 1)
		}
	}
}

ui.keys_down   = () => key_downs.size
ui.keys_up     = () => key_ups.size

//// WIDGET STATE ------------------------------------------------------------

/*

Persistence between frames is kept in per-id state objects. Widgets need to
call ui.state(id) otherwise their state is garbage-collected at the end
of the frame. Widgets can also register a `free` callback to be called if
the widget doesn't appear again on a future frame. State updates can be done
in an update callback registered with ui.state() so that the widget state can
be updated in advance of the widget appearing in the frame in case the widget
state is needed before the widget appears in the frame. The update callback
is called once per build pass, either due to a state access from outside or
when the widget is created in the frame.

	ui.state           (id, update_fn=) -> state      get own state and keep it alive
	ui.state_of        (id, k=) -> state | v | nil    get another widget's state
	ui.set_state_of    (id, k, v)      set another widget's state var, if alive
	ui.state_init      (id, k, v)      set widget state var if widget is alive
	ui.on_free         (id, free_fn)   add a widget gc hook
	ui.free_state      (id)            free widget state
	ui.free_all_state  ()              free all widget state
	ui.stateful_widget (create) -> build  create a widget builder

In IMGUI if you want to hide a widget you simply don't build it, but then its
state is lost. For a grid in a tab list that means reloading when you switch
tabs. State scopes solve this by protecting the contents of a tab from being
gc'ed when that tab was switched from and its contents are no longer built,
so when the tab is switched to again, the widgets inside will have kept their
state.

	ui.begin_state_scope (scope_id, hidden=false)   open state scope
	ui.keep_state_scope  (scope_id)   keep widgets in the scope alive
	ui.is_state_hidden   (id) -> ?    id's state is in a hidden scope

*/

let state_map = map() // {id->state}

function create_state_scope() {
	return {
		cur_id_set: set(),
		remove_id_set: set(),
		parent: null,
		used_build_no: null, // build_no of last pass that opened the scope
		kept_build_no: null, // build_no of last pass the kept the scope
		focused_id: null, // focused id when the scope was hidden
		hidden: false,
	}
}
let root_state_scope = create_state_scope() // ids touched outside any scope
let cur_state_scope = root_state_scope // scope for state() calls
let state_scopes = map() // {scope_id -> scope}
let open_state_scopes = [] // [scope, ...]

// an update must run once per build pass in order to avoid acting on events
// like mouse clicks more than once (one-shot state only gets cleared at the
// end of the frame). the update is triggered by ui.state() or ui.state_of().
// build_no keeps it from running twice per build pass.
function state_update(id, s) {
	let update_fn = s?.update
	if (!update_fn)
		return
	if (s.build_no == build_no)
		return
	s.build_no = build_no
	let scope0 = cur_state_scope // scope before the update
	cur_state_scope = s.state_scope
	update_fn(id, s)
	cur_state_scope = scope0
}

ui.state = function(id, update_fn) {
	assert(is_building, 'state() called outside build')
	assert(id, 'id required')
	let s = state_map.get(id)
	if (!s) {
		s = obj()
		s.build_no = build_no // build_no of the last update run, or of creation
		state_map.set(id, s)
	}
	let scope = cur_state_scope
	if (s.state_scope != scope) { // id moved to another scope
		s.state_scope?.cur_id_set.delete(id)
		s.state_scope?.remove_id_set.delete(id)
		s.state_scope = scope
	}
	scope.cur_id_set.add(id)
	scope.remove_id_set.delete(id)
	if (update_fn)
		s.update = update_fn
	state_update(id, s)
	return s
}

ui.state_of = function(id, k) {
	assert(!render_state_map, 'state_of() called while rendering')
	if (!id)
		return
	let s = state_map.get(id)
	if (!s)
		return
	state_update(id, s)
	return k ? s[k] : s
}

ui.set_state_of = function(id, k, v) {
	let s = ui.state_of(id)
	if (!s)
		return
	s[k] = v
}

ui.state_init = function(id, k, v) {
	let s = ui.state(id)
	if (s[k] != null) return
	s[k] = v
}

function free_state(id, s) {
	if (ui.captured_id == id)
		release_capture()
	let free = s.free
	if (free)
		free(s, id)
	s.state_scope.cur_id_set.delete(id)
	s.state_scope.remove_id_set.delete(id)
	state_map.delete(id)
}

ui.free_state = function(id) {
	assert(!render_state_map, 'free_state() called while rendering')
	let s = state_map.get(id)
	if (s)
		free_state(id, s)
}

ui.free_all_state = function() {
	assert(!render_state_map, 'free_all_state() called while rendering')
	for (let [id, s] of state_map)
		free_state(id, s)
}

// hidden means: content is built but it's hidden, so don't restore focus in it.
// nav also reads the hidden flag to exclude itself from master nav selection.
ui.begin_state_scope = function(scope_id, hidden) {
	let scope = state_scopes.get(scope_id)
	if (!scope) {
		scope = create_state_scope()
		state_scopes.set(scope_id, scope)
	}
	scope.parent = cur_state_scope == root_state_scope ? null : cur_state_scope
	scope.used_build_no = build_no
	scope.hidden = !!hidden
	open_state_scopes.push(cur_state_scope)
	cur_state_scope = scope
	// shown again: give the focus back to the widget that had it.
	if (scope.focused_id != null && !is_state_scope_hidden(scope)) {
		ui.focus(scope.focused_id)
		scope.focused_id = null
	}
	return scope
}

ui.end_state_scope = function() {
	cur_state_scope = assert(open_state_scopes.pop(), 'state scope not open')
}

ui.keep_state_scope = function(scope_id) {
	let scope = state_scopes.get(scope_id)
	if (scope)
		scope.kept_build_no = build_no
}

function state_scope_stack_check() {
	assert(!open_state_scopes.length, 'state scope not closed')
}

// a scope opened inside a kept scope is kept too.
function is_state_scope_kept(scope) {
	for ( ; scope; scope = scope.parent)
		if (scope.kept_build_no == build_no)
			return true
	return false
}

function is_state_scope_hidden(scope) {
	for ( ; scope; scope = scope.parent)
		if (scope.hidden || scope.kept_build_no > scope.used_build_no)
			return true
	return false
}

ui.is_state_hidden = function(id) {
	return is_state_scope_hidden(state_map.get(id)?.state_scope)
}

function scope_contains_scope(scope, inner_scope) {
	for ( ; inner_scope; inner_scope = inner_scope.parent)
		if (inner_scope == scope)
			return true
	return false
}

// free_state() removes each id from ids.
function free_state_ids(ids) {
	for (let id of ids)
		free_state(id, state_map.get(id))
}

function gc_state_scope(scope) {
	free_state_ids(scope.remove_id_set)
	let empty = scope.remove_id_set
	scope.remove_id_set = scope.cur_id_set
	scope.cur_id_set = empty
}

// opened scope: free its untouched ids. kept scope: leave it as it is.
// any other scope: free all its ids and the scope.
function state_gc() {
	gc_state_scope(root_state_scope)
	for (let [scope_id, scope] of state_scopes) {
		if (scope.used_build_no == build_no) {
			gc_state_scope(scope)
		} else if (!is_state_scope_kept(scope)) {
			free_state_ids(scope.remove_id_set)
			free_state_ids(scope.cur_id_set)
			state_scopes.delete(scope_id)
		}
	}
}

ui.on_free = function(id, free1) {
	let s = ui.state(id)
	let free0 = s.free
	if (!free0) {
		s.free = free1
	} else {
		s.free = function(s, id) {
			free0(s, id)
			free1(s, id)
		}
	}
}

// widget builder for widgets that are made from a closure that creates both
// the build function and the update function which allows them to coordinate
// via shared upvalues instead of via state(id) like usual. not important for
// small widgets but for big widgets like the grid it's much nicer to keep the
// state internal with faster access and declared and initialized in one place.
ui.stateful_widget = function(create) {
	return function(id, ...args) {
		assert(isstr(id), 'id required')
		let e
		let s = ui.state_of(id)
		if (!s) {
			e = create.call(null, id, ...args)
			s = ui.state(id, e.update)
			s.e = e
		} else {
			e = s.e
		}
		return e.build.call(e, id, ...args)
	}
}

//// SAVED STATE -------------------------------------------------------------

/*

APP API

	ui.saved_state -> {id->{k->v}}    per-id saved widget state

WIDGET API

	ui.save_state (id, [k, [v, force]])  save/delete a state var

INTEGRATION API

	ui.save_unsaved_state (saved_state)  app hook to persist saved state
	ui.load_saved_state   (saved_state)  replace the saved state

*/

ui.views = obj()

ui.saved_state = obj() // {id->{k->v}}   per-id saved widget state
ui.save_state_delay = 1
ui.save_unsaved_state = noop

ui.load_saved_state = function(saved_state) {
	ui.saved_state = saved_state
	for (let [id, saved_value] of saved_values)
		load_saved_value(id, saved_value)
}

let saved_state_changed
let has_unsaved_state

function save_unsaved_state() {
	has_unsaved_state = false
	ui.save_unsaved_state(ui.saved_state)
}
let save_unsaved_state_after = timer(save_unsaved_state)

window.addEventListener('pagehide', function() {
	if (!has_unsaved_state)
		return
	save_unsaved_state_after(null)
	save_unsaved_state()
})

ui.save_state = function(id, k, v, force) {
	if (k === undefined) {
		if (!(id in ui.saved_state)) return
		delete ui.saved_state[id]
	} else if (v === undefined) {
		let t = ui.saved_state[id] // {state key -> saved value}
		if (!t || !(k in t)) return
		delete t[k]
	} else {
		let t = attr(ui.saved_state, id) // {state key -> saved value}
		if (!force && t[k] === v) return
		t[k] = v
	}
	saved_state_changed = true
}

function schedule_save_unsaved_state() {
	if (!saved_state_changed)
		return
	saved_state_changed = false
	has_unsaved_state = true
	save_unsaved_state_after(ui.save_state_delay)
}

//// TUI STYLE ---------------------------------------------------------------

ui.TUI = false

ui.set_tui = function(on) {
	if (ui.TUI == on)
		return
	ui.TUI = on
	reset_tui()
	ui.rebuild('TUI')
}

function ceil_center(x, w) {
	return ((x + w * .5) / w) * w - (w * .5)
}
function tui_padding_x(px) { return px ? ceil_center(px, tui_cell_w) : px }
function tui_padding_y(py) { return py ? ceil_center(py, tui_cell_h) : py }

function tui_snap_paddings() {
	if (!ui.TUI) return
	px1 = tui_padding_x(px1)
	px2 = tui_padding_x(px2)
	py1 = tui_padding_y(py1)
	py2 = tui_padding_y(py2)
	mx1 = tui_padding_x(mx1)
	mx2 = tui_padding_x(mx2)
	my1 = tui_padding_y(my1)
	my2 = tui_padding_y(my2)
}

ui.TUI = false
let tui_cell_w
let tui_cell_h
function reset_tui() {
	if (!ui.TUI) return
	cx.font = font_size_normal + 'px monospace'
	let m = measure_text(cx, '0')
	let asc = m.actualBoundingBoxAscent
	let dsc = m.actualBoundingBoxDescent
	tui_cell_w = m.width
	tui_cell_h = asc + dsc
}

//// FRAME BUILDING ----------------------------------------------------------

/*

	ui.rel_ct_i    () -> relative container index
	ui.cmd_begin   (cmd) -> i           begin a command
	ui.cmd_end     (i)                  finish a command
	ui.cmd_add_arg (v)                  append a command argument
	ui.cmd         (cmd, ...args) -> i  record a command

*/

function reset_canvas() {
	assert(dpr)
	default_font = ui.TUI ? 'monospace' : ui.default_font
	reset_tui()
	default_font_str = 'normal ' + font_size_normal + 'px ' + default_font
	last_font_str = default_font_str
	cx.font = default_font_str
	reset_shadow()
}

/// container stack ----------------------------------------------------------

// used in both build phase and measuring phases.

let ct_stack // [ct_i1,...]

ui.ct_i = () => assert(ct_stack.at(-1), 'no container')
ui.rel_ct_i = () => ui.ct_i() - (n+2)
ui.last_i = () => cmd_last_i()

function ct_stack_check() {
	if (ct_stack.length) {
		for (let i of ct_stack)
			debug(C(a, i), 'not closed')
		assert(false)
	}
}

/// command recordings -------------------------------------------------------

/*

	ui.start_recording ()       begin a command recording
	ui.end_recording   () -> a  end command recording
	ui.play_recording  (a1)     append recorded commands

*/

let rec_freelist = array_freelist()

function rec() {
	let a = rec_freelist.alloc()
	a.ct_stack ??= []
	return a
}

function free_rec(a) {
	a.ct_stack.length = 0 // a frame that threw leaves its containers open.
	if (a.nohit_set)
		a.nohit_set.clear()
	a.parent_rec_i = null
	a.parent_cmd_i = null
	rec_freelist.free(a)
}

let rec_stack = []

// NOTE: ui.ct_i() and ui.rel_ct_i() are only valid if the container is
// inside the same rec, so open a container first in a recording!
ui.start_recording = function() {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	let a1 = rec()
	rec_stack.push(a, n, ct_stack)
	a = a1
	n = 0
	ct_stack = a1.ct_stack
}

ui.end_recording = function() {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	assert(!ct_stack.length,
		'recording must open and close its own containers')
	a.length = n
	let a1 = a
	ct_stack = rec_stack.pop()
	n = rec_stack.pop()
	a = rec_stack.pop()
	return a1
}

ui.play_recording = function(a1) {
	for (let j = 0; j < a1.length; j++)
		a[n++] = a1[j]
	free_rec(a1)
}

function rec_stack_check() {
	assert(!rec_stack.length, 'recordings left unplayed')
}

/// secondary command recordings ---------------------------------------------

// only used internally by redraw_all and ui.frame callbacks.

let recs = []
let rec_i

function begin_rec() {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	let a0 = a
	if (a0)
		a0.n = n
	a = rec()
	n = 0
	ct_stack = a.ct_stack
	rec_i = recs.length
	recs.push(a)
	return a0
}

function end_rec(a0) {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	a.n = n
	let a1 = a
	a = a0
	n = a0?.n
	ct_stack = a0?.ct_stack
	return a1
}

function free_recs() {
	for (let k = recs.length-1; k >= 0; k--)
		free_rec(recs[k])
	recs.length = 0
}

/// current command recording ------------------------------------------------

/*

Format of a command recording array:

 next_i, cmd, arg1..n, prev_i; next_i, cmd, arg1..n, prev_i; ...
   |            ^        |                    ^
   |            +--------+                    |
   +------------------------------------------+

With next_i and prev_i we can walk back and forth between commands,
always landing at the command's arg#1. From the arg#1 index then we have
the command code at a[i-1], next command's arg#1 at i+a[i-2] and prev
command's arg#1 at i+a[i-3]. To walk the command array as a tree, we check
when a container starts with `a[i-1] & 1` (all containers have even codes)
and when it ends with `a[i-1] == CMD_END` (all containers end with the same
"end" command). To skip all container's children and jump to the next
sibling we use cmd_next_sibling_i(). To go back to the container's command
from its "end" command, we use i+a[i].

NOTE: Using relative indexes everywhere allows creating command recordings
that are relocatable, i.e. can be moved into other recordings without
having to reoffset the indexes.

NOTE: commands can be vararg (most aren't), and can reuse their args
throughout the rendering phases for different purposes to keep the rec short.
Before drawing phase the rec must be cleaned-up so it's serializable, and
ideally won't contain many sub-objects, long fractional numbers, etc.

*/

let a // current recording
let n = 0 // current recording's length

let cmd_names = [] // [[CMD]=NAME]: command's name
let cmd_name_map = obj()
let id_i = [] // [[CMD]=ID]: command's ID arg index, if any

function C(a, i) { return cmd_names[a[i-1]] } // cmd name for debugging

let max_cmd    =  0 // even cmd ids are non-containers (0 is reserved).
let max_cmd_ct = -1 // odd cmd ids are containers
function unsparse(a, i) {
	while (a.length <= i)
		a.push(null)
}
function unsparse_all(i) {
	// since cmd ids are sparse because of the even/odd cmd_id allocation,
	// we must keep all per-cmd_id arrays dense manually on every cmd def.
	unsparse(measure       , i)
	unsparse(measure_end   , i)
	unsparse(position      , i)
	unsparse(translate     , i)
	unsparse(register      , i)
	unsparse(draw          , i)
	unsparse(draw_end      , i)
	unsparse(hittest       , i)
	unsparse(is_flex_child , i)
	unsparse(cmd_names     , i)
	unsparse(id_i          , i)
}
function cmd(name, is_ct) {
	assert(cmd_name_map[name] == null, 'duplicate command ', name)
	let cmd
	if (is_ct) {
		max_cmd_ct += 2
		cmd = max_cmd_ct
	} else {
		max_cmd += 2
		cmd = max_cmd
	}
	unsparse_all(cmd)
	cmd_names[cmd] = name
	cmd_name_map[name] = cmd
	return cmd
}
function cmd_ct(name) {
	return cmd(name, true)
}

let cmd_next_i = (a, i) => i+a[i-2] // index of next cmd
let cmd_prev_i = (a, i) => i+a[i-3] // index of prev cmd
let cmd_last_i = () => cmd_prev_i(a, n+2) // index of last command in a
let cmd_arg_end_i = (a, i) => cmd_next_i(a, i)-3 // index after the last arg

function ui_cmd_begin(cmd) {
	a[n++] = 0 // next_i, filled in by ui_cmd_end()
	a[n++] = cmd
	return n // cmd_i: abs index of this cmd's arg#1
}

function ui_cmd_end(i) {
	let next_i = n+3 - i
	a[i-2] = next_i
	a[n++] = -next_i
}

function ui_cmd_add_arg(v) {
	a[n++] = v
}

// convenient vs cmd_begin/cmd_add_arg/cmd_end, but `...args` allocates!
function ui_cmd(cmd, ...args) {
	let i = n+2 // abs index of this cmd's arg#1
	let next_i = args.length+3 // rel index of next cmd's arg#1
	let prev_i = -next_i // rel index of this cmd's arg#1, rel to next cmd's arg#1
	a[n++] = next_i
	a[n++] = cmd
	for (let j = 0; j < args.length; j++)
		a[n++] = args[j]
	a[n++] = prev_i
	return i
}

ui.cmd_begin = ui_cmd_begin
ui.cmd_end = ui_cmd_end
ui.cmd_add_arg = ui_cmd_add_arg
ui.cmd = ui_cmd

//// LAYERS ------------------------------------------------------------------

let layer_map = {} // {name->layer}

//	ui.layer_def (name, z_index=, ['root modal'])       define a popup layer
//
//   root flag  : popups on this layer are in the root stacking context.
//   modal flag : popups on this layer create their own stacking context.
//   no flags   : popups on this layer don't create a stacking context.
//
ui.layer_def = function(name, z_index, flags) {
	assert(!layer_map[name])
	let layer = obj()
	layer.name = assert(name)
	layer_map[name] = layer
	layer.z_index = z_index ?? 0 // z_index amongst layers, i.e. z_index band
	layer.root  = !!flags?.includes('root')
	layer.modal = !!flags?.includes('modal')
	return layer
}

let z_index_band = 0x10000 // 64k popups per layer

let POPUPS_ARGC    = 4
let POPUPS_Z_INDEX = 0
let POPUPS_REC_I   = 1
let POPUPS_CT_I    = 2
let POPUPS_INNER   = 3

let popups_freelist = array_freelist()

let root_popups = []
let cur_popups = root_popups

function free_inner_popups(popups) {
	for (let k = POPUPS_INNER, n = popups.length; k < n; k += POPUPS_ARGC) {
		let inner_popups = popups[k]
		if (inner_popups) {
			free_inner_popups(inner_popups)
			inner_popups.length = 0
			popups_freelist.free(inner_popups)
		}
	}
}

function reset_popups() {
	free_inner_popups(root_popups)
	root_popups.length = 0
	cur_popups = root_popups
}

function add_popup(popups, z_index, rec_i, ct_i, inner_popups) {
	let k = popups.length
	while (k) {
		let j = k - POPUPS_ARGC
		if (popups[j+POPUPS_Z_INDEX] <= z_index) // <= preserves insert order
			break
		k = j
	}
	if (k == popups.length)
		popups.push(z_index, rec_i, ct_i, inner_popups)
	else
		popups.splice(k, 0, z_index, rec_i, ct_i, inner_popups)
}

// current draw/hit popup, so we can skip draw/hit of nested popups.
let cur_popup_rec
let cur_popup_ct_i

/// built-in layers ----------------------------------------------------------

const layer_base =
ui.layer_def('base'    , 0)
ui.layer_def('overlay' , 1) // focus rings, drag points: must cover siblings.
ui.layer_def('error'   , 2) // persistent tooltips: not hover (tooltips are hover).
ui.layer_def('toolbox' , 3, 'modal') // toolboxes
ui.layer_def('open'    , 4, 'modal') // dropdowns, menus: must cover all non-modals.
ui.layer_def('modal'   , 5, 'modal') // modals: must cover all other modals.
ui.layer_def('tooltip' , 6, 'root') // tooltips: must cover all static.
ui.layer_def('drag'    , 7, 'root') // dragged object: must cover everything.

//// RENDERING PHASES --------------------------------------------------------

let measure       = []
let measure_end   = []
let position      = []
let translate     = []
let register      = []
let draw          = []
let draw_end      = []
let hittest       = []
let is_flex_child = []

/// measuring phase (per-axis) -----------------------------------------------

// walk the element tree bottom-up and call the measure function for each
// element that has it. uses ct_stack for recursion and containers'
// measure_end callback to do the work.

function measure_rec(a, axis) {
	for (let i = 2, n = a.n; i < n; i = cmd_next_i(a, i)) {
		let cmd = a[i-1]
		let measure_f = measure[cmd]
		if (!measure_f)
			continue
		measure_f(a, i, axis)
	}
}

/// positioning phase (per-axis) ---------------------------------------------

// walk the element tree top-down, and call the position function for each
// element that has it. recursive, uses call stack to pass ct_i and ct_w.

function position_rec(a, axis, ct_wh) {
	for (let i = 2, n = a.n; i < n; i = cmd_next_sibling_i(a, i)) {
		let cmd = a[i-1]
		let position_f = position[cmd]
		if (!position_f)
			continue
		let min_wh = a[i+2+axis]
		position_f(a, i, axis, 0, max(min_wh, ct_wh))
	}
}

/// translation phase --------------------------------------------------------

// do scrolling and popup positioning and offset all boxes (top-down, recursive).

// NOTE: translate is not re-runnable by design, which enables:
// - running on_build callbacks which can read one-shot state like click, etc.
// - updating offsets by delta (popups do that),
// ... but it also means you can't re-translate something if you need to,
// so you can't implement a simple force_scroll() that would work inside the
// translate phase to re-scroll a scrollbox to sync it with a later one.

function translate_rec(a, x, y) {
	for (let i = 2, n = a.n; i < n; i = cmd_next_sibling_i(a, i)) {
		let cmd = a[i-1]
		let translate_f = translate[cmd]
		if (!translate_f)
			continue
		translate_f(a, i, x, y)
	}
}

/// registration phase -------------------------------------------------------

// walk the element tree in build order and call the register function for
// each element that has it (linear scan).

function register_rec(a, rec_i) {
	let i = 2
	let n = a.n
	while (i < n) {
		let cmd = a[i-1]
		let register_f = register[cmd]
		if (register_f && register_f(a, i, rec_i) === true) {
			i = cmd_next_sibling_i(a, i)
		} else {
			i = cmd_next_i(a, i)
		}
	}
}

/// drawing phase ------------------------------------------------------------

/*

Drawing phase is the only phase that can run on a remote machine on a received
and deserialized frame object, so ui.state(), ui.hit() state, ui.captured_id,
etc. don't work here. Drawing can keep local inter-frame state with
ui.render_state().

	ui.render_state (id) -> state      get render-local widget state
	ui.local_state  (id, k=) -> state | v | nil

	ui.cx       the canvas 2D context to draw with

*/

function create_render_state_map() {
	let sm = map()
	sm.cur_id_set = set()
	sm.remove_id_set = set()
	return sm
}

function render_state_gc(sm) {
	for (let id of sm.remove_id_set) {
		let s = sm.get(id)
		if (s?.free)
			s.free(s, id)
		sm.delete(id)
	}
	sm.remove_id_set.clear()
	let empty = sm.remove_id_set
	sm.remove_id_set = sm.cur_id_set
	sm.cur_id_set = empty
}

let root_render_state_map = create_render_state_map()
let render_state_map

ui.render_state = function(id, k) {
	assert(render_state_map, 'render_state() called outside rendering')
	render_state_map.cur_id_set.add(id)
	render_state_map.remove_id_set.delete(id)
	let s = render_state_map.get(id)
	if (!s) {
		s = obj()
		render_state_map.set(id, s)
	}
	return k ? s[k] : s
}

// normally we don't allow ui.state() in the drawing phase because it's not
// available remotely. this is an exception API for widgets that need access
// to a native object (eg. Image) when drawing locally to avoid recreating it.
ui.local_state = function(id, k) {
	assert(render_state_map, 'local_state() called outside rendering')
	if (render_state_map != root_render_state_map)
		return
	let s = state_map.get(id)
	return k ? s?.[k] : s
}

let theme_stack = []

function draw_cmd(a, i, recs) {
	let prev_ts_len = theme_stack.length
	let next_sib_i = cmd_next_sibling_i(a, i)
	while (i < next_sib_i) {

		let cmd = a[i-1]
		if (cmd & 1) // container
			theme_stack.push(cur_theme)
		else if (cmd == CMD_END)
			cur_theme = theme_stack.pop()

		let draw_f = draw[cmd]
		if (draw_f && draw_f(a, i, recs)) {
			i = cmd_next_sibling_i(a, i)
			if (cmd & 1) // container
				cur_theme = theme_stack.pop()
		} else {
			i += a[i-2] // next_i
		}
	}
	assert(theme_stack.length == prev_ts_len)
}

function draw_popups(popups, recs) {
	let prev_rec  = cur_popup_rec
	let prev_ct_i = cur_popup_ct_i
	for (let k = 0, n = popups.length; k < n; k += POPUPS_ARGC) {
		reset_canvas()
		let rec_i = popups[k+POPUPS_REC_I]
		let i     = popups[k+POPUPS_CT_I]
		let a = recs[rec_i]
		/*global*/ cur_popup_rec  = a
		/*global*/ cur_popup_ct_i = i
		draw_cmd(a, i, recs)
		let inner_popups = popups[k+POPUPS_INNER]
		if (inner_popups)
			draw_popups(inner_popups, recs)
	}
	cur_popup_rec  = prev_rec
	cur_popup_ct_i = prev_ct_i
}

function draw_frame(recs, popups, sm1) {
	let sm0 = render_state_map
	render_state_map = assert(sm1)
	let cur_popup_rec0  = cur_popup_rec
	let cur_popup_ct_i0 = cur_popup_ct_i

	draw_popups(popups, recs)
	assert(cur_popup_rec  == cur_popup_rec0)
	assert(cur_popup_ct_i == cur_popup_ct_i0)

	render_state_gc(render_state_map)
	render_state_map = sm0
}

/// hit-testing phase --------------------------------------------------------

let hit_id // innermost hit widget

let hit_state_map      = map() // {id->state|null}; null: contained, not hovered
let prev_hit_state_map = map() // {id->state|null}

function hovers(id, k) {
	if (!id) return
	let s = hit_state_map.get(id)
	return k ? s?.[k] : s
}
ui.hovers = hovers

function hit(id, k) { // looks in prev. frame
	assert(!render_state_map, 'hit() called while rendering')
	if (ui.captured_id != null) {
		if (ui.captured_id != id) // another widget captured the mouse
			return
	} else if (hit_id !== id) // an inner widget took the hit
		return
	return hovers(id, k)
}
ui.hit = hit

function clicked(id) {
	return !!(ui.click && hit(id))
}
ui.clicked = clicked

ui.clicked_outside = function(id) {
	return !!(ui.click && !hit_state_map.has(id))
}

function rightclicked(id) {
	return !!(ui.rightclick && hit(id))
}
ui.rightclicked = rightclicked

function dblclicked(id) {
	return !!(ui.dblclick && hit(id))
}
ui.dblclicked = dblclicked

function tripleclicked(id) {
	return !!(ui.tripleclick && hit(id))
}
ui.tripleclicked = tripleclicked

ui.hit_enter = function(id) {
	assert(!render_state_map, 'hit_enter() called while rendering')
	if (ui.captured_id != null)
		return false
	return !!hit_state_map.get(id) && !prev_hit_state_map.get(id)
}

ui.hit_leave = function(id) {
	assert(!render_state_map, 'hit_leave() called while rendering')
	if (ui.captured_id != null)
		return false
	return !hit_state_map.get(id) && !!prev_hit_state_map.get(id)
}

function hit_match(prefix) {
	if (hit_id && hit_id.startsWith(prefix))
		return hit_id.substring(prefix.length)
}
ui.hit_match = hit_match

function capture_match(prefix) {
	if (ui.captured_id && ui.captured_id.startsWith(prefix))
		return ui.captured_id.substring(prefix.length)
}
ui.capture_match = capture_match

let hit_phase

function set_hit(id) {
	assert(hit_phase, 'set_hit() outside the hit phase')
	// ^^ because set_hit() must be called in reverse paint order so that
	// hit_state_map contains entries ordered from inner to outer.
	if (!id) return
	let s = hit_state_map.get(id)
	if (!s) {
		s = obj()
		hit_state_map.set(id, s)
		hit_id ??= id
	}
	return s
}
ui.set_hit = set_hit

function hit_popup_parents(a, i, recs, hover_parent = true) {
	if (a[i-1] == CMD_POPUP && !(a[i+POPUP_FLAGS] & POPUP_HOVER_PARENT))
		hover_parent = false
	for (i = cmd_prev_i(a, i); i >= 2; i = cmd_prev_i(a, i)) {
		let cmd = a[i-1]
		if (cmd == CMD_END) {
			i += a[i]
		} else if (cmd & 1) {
			let id
			if (cmd == CMD_POPUP) {
				id = a[i+POPUP_ID]
				if (hover_parent)
					set_hit(id)
				if (!(a[i+POPUP_FLAGS] & POPUP_HOVER_PARENT))
					hover_parent = false
			} else {
				let arg_i = id_i[cmd] // ID arg index
				if (arg_i != null) {
					id = a[i+arg_i]
					if (hover_parent)
						set_hit(id)
				}
			}
			if (id && !hit_state_map.has(id))
				hit_state_map.set(id, null)
		}
	}
	if (a.parent_rec_i != null)
		hit_popup_parents(recs[a.parent_rec_i], a.parent_cmd_i, recs, hover_parent)
}

function hit_popups(popups, recs) {
	// iterate popups in reverse order.
	for (let k = popups.length-POPUPS_ARGC; k >= 0; k -= POPUPS_ARGC) {
		let inner_popups = popups[k+POPUPS_INNER]
		if (inner_popups && hit_popups(inner_popups, recs))
			return true
		reset_canvas()
		let rec_i = popups[k+POPUPS_REC_I]
		let i     = popups[k+POPUPS_CT_I]
		let a = recs[rec_i]
		/*global*/ cur_popup_rec  = a
		/*global*/ cur_popup_ct_i = i
		let hit_f = hittest[a[i-1]]
		if (hit_f && !a.nohit_set?.has(i) && hit_f(a, i, recs)) {
			hit_popup_parents(a, i, recs)
			return true
		}
	}
}

function hit_frame(recs, popups) {

	// reset hit state. set by set_hit() calls from hit callbacks.
	hit_state_map.clear()
	hit_id = null

	if (ui.mx == null)
		return

	hit_phase = true
	hit_popups(popups, recs)
	hit_phase = false

}

//// FOCUSING ----------------------------------------------------------------

/*

CURRENT WIDGET FOCUS

	ui.focused_id      = id                    id of focused widget
	ui.focused_by_key -> ?
	ui.focus           (id, by_key=)  focus widget
	ui.focused         (id) -> ?      check whether the widget has focus
	ui.focusing        (id) -> ?      widget gained focus this frame

WIDGET FOCUS BEHAVIOR

	ui.focusable       (id, tab_order=)        add widget to the tab order
	ui.nofocus         ()             skip the next widget in Tab navigation
	ui.keep_focus      (id)           preserve focus when the widget is clicked
	ui.capture_tab     (id)           let the widget process Tab and Shift+Tab
	ui.focusables -> flat focus records

FOCUS GROUPS

	ui.focus_group     (trap=, tab_order=, id=)    begin a tab order group
	ui.focus_inside    (group_id) -> ?         focus is inside the group
	ui.focus_first     (group_id)     focus the first widget if focus is outside
	ui.tab_into        (id)           direct the next Tab into this group

GROUP BUTTONS

	ui.default_button  (id)  activate this button on Enter inside the group
	ui.cancel_button   (id)  activate this button on Escape inside the group
	ui.capture_enter   (id)  let the widget process Enter instead
	ui.capture_escape  (id)  let the widget process Escape instead

BROWSER FOCUS

	ui.window_focused -> ?            browser window has focus
	ui.window_focusing -> ?

*/

ui.focused_id = null
ui.focused_by_key = false
let focusing_id

ui.focus = function(id, by_key) {
	if (ui.focused_id == id)
		return
	ui.focused_id = id
	ui.focused_by_key = by_key
	focusing_id = id
	tab_into_id = null
}

ui.focused = function(id) {
	return id && ui.focused_id == id
}

ui.focusing = function(id) {
	return id && focusing_id == id
}

ui.window_focused = () => document.hasFocus()

window.addEventListener('blur', function(ev) {
	key_downs.clear()
	key_ups.clear()
	ui.key_events.length = 0
	// keys released while the window is unfocused send no keyup event:
	// release the held keys now so that widgets get their keyup.
	for (let key of ui.local_pointer.key_state)
		process_key('up', key)
	// NOTE: won't always fire an animation frame when tabbing out!
	animate()
})

window.addEventListener('focus', function(ev) {
	ui.window_focusing = true
	animate()
})

let FOCUSABLE_ARGC           = 6
let FOCUSABLE_ID             = 0
let FOCUSABLE_TAB_ORDER      = 1
let FOCUSABLE_END            = 2 // groups only
let FOCUSABLE_TRAP           = 3 // groups only
let FOCUSABLE_DEFAULT_BUTTON = 4 // groups only: default button id
let FOCUSABLE_CANCEL_BUTTON  = 5

let focusables = [] // FOCUSABLE_ARGC per entry, in tab order
ui.focusables = focusables

let open_focus_groups = [] // group_i stack, while registering
let focus_group_map = map() // {focus_group_id->group_i}
let FOCUSABLE       = cmd('focusable')
let FOCUS_GROUP     = cmd('focus_group')
let END_FOCUS_GROUP = cmd('end_focus_group')

let nofocus // skip the next focusable()

ui.nofocus = function() {
	nofocus = true
}

ui.focusable = function(id, tab_order) {
	if (nofocus) {
		nofocus = false
		return
	}
	let i = ui_cmd_begin(FOCUSABLE)
	a[n++] = id
	a[n++] = tab_order ?? 0
	ui_cmd_end(i)
	// calling scroll_to_view_next_box() here means that focusable() must be
	// called before the widget box is recorded.
	if (ui.focusing(id))
		ui.scroll_to_view_next_box()
}

ui.focus_group = function(trap, tab_order, id) {
	let i = ui_cmd_begin(FOCUS_GROUP)
	a[n++] = tab_order ?? 0
	a[n++] = trap ? 1 : 0
	a[n++] = id
	ui_cmd_end(i)
}

ui.end_focus_group = function() {
	ui_cmd_end(ui_cmd_begin(END_FOCUS_GROUP))
}

// must happen on register phase because that's when secondary recordings
// are already in the layout in the right order.
register[FOCUSABLE] = function(a, i) {
	focusables.push(a[i], a[i+1], 0, 0, null, null)
}

register[FOCUS_GROUP] = function(a, i) {
	let group_i = focusables.length // where the group starts
	open_focus_groups.push(group_i)
	let id = a[i+2]
	if (id != null)
		focus_group_map.set(id, group_i)
	focusables.push(null, a[i], 0, a[i+1], null, null)
}

register[END_FOCUS_GROUP] = function() {
	let group_i = open_focus_groups.pop()
	focusables[group_i+FOCUSABLE_END] = focusables.length
}

let is_focus_group = i => focusables[i+FOCUSABLE_ID] == null

function focus_group_start(group_i) {
	return group_i == null ? 0 : group_i + FOCUSABLE_ARGC
}

function focus_group_end(group_i) {
	return group_i == null ? focusables.length
		: focusables[group_i+FOCUSABLE_END]
}

function next_focus_sibling_i(i) {
	return is_focus_group(i) ? focusables[i+FOCUSABLE_END] : i + FOCUSABLE_ARGC
}

function focus_group_of(i) {
	let group_i = null
	for (let j = 0; j < i; j += FOCUSABLE_ARGC)
		if (is_focus_group(j) && focusables[j+FOCUSABLE_END] > i)
			group_i = j
	return group_i
}

function focus_find(id) {
	if (id == null)
		return null
	for (let i = 0; i < focusables.length; i += FOCUSABLE_ARGC)
		if (focusables[i+FOCUSABLE_ID] == id)
			return i
	return null
}

ui.focus_inside = function(group_id) { // looks in prev. frame
	let group_i = focus_group_map.get(group_id)
	if (group_i == null) return
	let i = focus_find(ui.focused_id)
	if (i == null) return
	return i > group_i && i < focusables[group_i+FOCUSABLE_END]
}

function pick_focus_sibling(group_i, tab_order0, i0, back) {
	let best_i = null
	let best_tab_order
	let end_i = focus_group_end(group_i)
	for (let i = focus_group_start(group_i); i < end_i;
			i = next_focus_sibling_i(i)) {
		let tab_order = focusables[i+FOCUSABLE_TAB_ORDER]
		if (i0 != null && !(back
				? tab_order < tab_order0
					|| (tab_order == tab_order0 && i < i0)
				: tab_order > tab_order0
					|| (tab_order == tab_order0 && i > i0)))
			continue
		if (best_i == null || (back
				? tab_order > best_tab_order
					|| (tab_order == best_tab_order && i > best_i)
				: tab_order < best_tab_order
					|| (tab_order == best_tab_order && i < best_i))) {
			best_i = i
			best_tab_order = tab_order
		}
	}
	return best_i
}

function first_focusable_in(group_i, back) {
	let i = pick_focus_sibling(group_i, 0, null, back)
	if (i == null)
		return null
	if (!is_focus_group(i))
		return i
	let inner_i = first_focusable_in(i, back)
	if (inner_i != null)
		return inner_i
	return next_focusable_after(group_i, i, back)
}

function next_focusable_after(group_i, i0, back) {
	while (1) {
		let i = pick_focus_sibling(group_i,
			focusables[i0+FOCUSABLE_TAB_ORDER], i0, back)
		if (i == null)
			return null
		if (!is_focus_group(i))
			return i
		let inner_i = first_focusable_in(i, back)
		if (inner_i != null)
			return inner_i
		i0 = i
	}
}

let focus_first_id // focus group to focus, resolved after register_rec

// tab order is not fully known during build, so this is recording a request
// to be solved at the end of the build.
ui.focus_first = function(group_id) {
	if (ui.focus_inside(group_id))
		return
	focus_first_id = group_id
}

function resolve_focus_first(group_id) {
	if (ui.focus_inside(group_id))
		return true
	let group_i = focus_group_map.get(group_id)
	if (group_i == null)
		return false
	let i = first_focusable_in(group_i)
	if (i == null)
		return false
	ui.focus(focusables[i+FOCUSABLE_ID])
	ui.rebuild('focus')
	return true
}

/// tab-to-focus -------------------------------------------------------------

function step_focus(back) {
	if (tab_into_id != null) {
		let group_i = focus_group_map.get(tab_into_id)
		tab_into_id = null
		// null when the group was not recorded this frame: fall through to
		// stepping from the focused widget.
		if (group_i != null) {
			let i = first_focusable_in(group_i, back)
			if (i != null)
				return i
		}
	}
	let i0 = focus_find(ui.focused_id)
	if (i0 == null)
		return first_focusable_in(null, back)
	let group_i = focus_group_of(i0)
	while (1) {
		let i = next_focusable_after(group_i, i0, back)
		if (i != null)
			return i
		if (group_i == null || focusables[group_i+FOCUSABLE_TRAP])
			return first_focusable_in(group_i, back)
		i0 = group_i
		group_i = focus_group_of(i0)
	}
}

function focus_on_tab() {
	if (ui.keydown('tab') && !tab_captured(ui.focused_id)) {
		let i = step_focus(ui.keypressed('shift'))
		if (i != null) {
			ui.focus(focusables[i+FOCUSABLE_ID], true)
			consume_key_down('tab')
		}
	}
}

/// click-to-focus -----------------------------------------------------------

// mark widget as not click-focusable so clicking on it does not steal focus.
ui.keep_focus = function(id) {
	ui.state(id).keep_focus = true
}

function focus_on_click() {
	if (!ui.click) return
	for (let id of hit_state_map.keys()) { // reverse paint order
		if (!hit_state_map.get(id))
			continue
		// prevent focus stealing or clearing (scrollbar, etc.)
		if (state_map.get(id)?.keep_focus)
			return
		if (focus_find(id) != null) { // click-to-focus
			ui.focus(id)
			return
		}
	}
	// clicked outside a focusable, clear focus.
	ui.focus(null)
}

/// default buttons ----------------------------------------------------------

let GROUP_BUTTON = cmd('group_button')

ui.default_button = function(id) {
	let i = ui_cmd_begin(GROUP_BUTTON)
	a[n++] = id
	a[n++] = FOCUSABLE_DEFAULT_BUTTON
	ui_cmd_end(i)
}

ui.cancel_button = function(id) {
	let i = ui_cmd_begin(GROUP_BUTTON)
	a[n++] = id
	a[n++] = FOCUSABLE_CANCEL_BUTTON
	ui_cmd_end(i)
}

register[GROUP_BUTTON] = function(a, i) {
	let group_i = open_focus_groups.at(-1)
	assert(group_i != null,
		'default_button/cancel_button outside a focus group')
	let button_i = a[i+1] // button index in the group
	focusables[group_i+button_i] = a[i]
}

ui.capture_enter = function(id) {
	ui.state(id).capture_enter_build_no = build_no
}

ui.capture_escape = function(id) {
	ui.state(id).capture_escape_build_no = build_no
}

ui.capture_ctrl_wheel = function(id) {
	ui.state(id).capture_ctrl_wheel_build_no = build_no
}

// focus group's default button or cancel button that was "clicked" by
// pressing Enter or Escape key inside an input in the group.
let clicked_button_id

function click_default_button() {
	let button_i = // button index in the group
		ui.keydown('enter') ? FOCUSABLE_DEFAULT_BUTTON
		: ui.keydown('escape') ? FOCUSABLE_CANCEL_BUTTON
		: null
	if (button_i == null)
		return
	let s = state_map.get(ui.focused_id)
	let capture_build_no = button_i == FOCUSABLE_DEFAULT_BUTTON
		? s?.capture_enter_build_no
		: s?.capture_escape_build_no
	if (capture_build_no == build_no - 1)
		return
	let i = focus_find(ui.focused_id)
	if (i == null)
		return
	// group without the button: try the enclosing group, but not past a trap.
	let group_i = focus_group_of(i)
	while (group_i != null) {
		let id = focusables[group_i+button_i] // button to click
		if (id != null) {
			clicked_button_id = id
			ui.capture_keys()
			return
		}
		if (focusables[group_i+FOCUSABLE_TRAP])
			return
		group_i = focus_group_of(group_i)
	}
}

/// tab capture --------------------------------------------------------------

ui.capture_tab = function(id) {
	ui.state(id).capture_tab_build_no = build_no
}

function tab_captured(id) {
	return state_map.get(id)?.capture_tab_build_no == build_no - 1
}

let tab_into_id // focus group that the next tab must move into

ui.tab_into = function(id) {
	tab_into_id = id
}

/// nohit command ------------------------------------------------------------

let NOHIT = cmd('nohit')
ui.nohit = function(ct_i) {
	ct_i ??= ui.ct_i()
	let i = ui_cmd_begin(NOHIT)
	a[n++] = ct_i - i // make it relative
	ui_cmd_end(i)
}

// doesn't have to happen on translate, any phase will do.
translate[NOHIT] = function(a, i) {
	let ct_i = i+a[i]
	if (!a.nohit_set)
		a.nohit_set = set()
	a.nohit_set.add(ct_i)
}

//// ANIMATION FRAME LOOP ----------------------------------------------------

/*

	ui.animate ()        request another animation frame
	ui.invalidate ()     request a frame to show a change, unless a build pass
	                     is running: that frame's draw shows it
	ui.rebuild (label=)  request another build/layout pass in this frame

*/

// frame build counter, used for:
// 1) preventing state updates from running twice in the same build pass.
// 2) expiring text measure cache entries.
let build_no = 0
let is_building = false // ui.main() or a frame's on_build() is running

let want_rebuild
let rebuild_for = [] // [label1,...]

// NOTE: call this only on a condition that is guaranteed false on a second
// build i.e. the caller must resolve whatever triggered the call so it cannot
// fire again. a label does not help with this: a repeat call with the same
// label turns into a silent no-op, it doesn't triggers another pass!
ui.rebuild = function(label) {
	if (label) {
		if (rebuild_for.includes(label))
			return
		rebuild_for.push(label)
	}
	want_rebuild = true
}

function layout_rec(a, x, y, w, h) {
	reset_canvas()
	ct_stack = a.ct_stack

	// x-axis
	measure_rec(a, 0)
	ct_stack_check()
	position_rec(a, 0, w)

	// y-axis
	measure_rec(a, 1)
	ct_stack_check()
	position_rec(a, 1, h)

	// reset scroll-to-view request if no scrollbox consumed it.
	scroll_to_view_i = null

	translate_rec(a, x, y)
}

function frame_end_check() {
	ct_stack_check()
	rec_stack_check()
	split_stack_check()
	state_scope_stack_check()
	toolbox_stack_check()
	text_flags_check()
}

ui.frame_changed = noop

function draw_pointer(p, x0, y0) {
	if (p.mx == null)
		return
	cx.beginPath()
	cx.fillStyle = 'red'
	cx.fillRect(x0 + p.mx, y0 + p.my, 5, 5)
}

function clear_frame_input() {

	// auto release pointer capture on clickup
	if ((ui.clickup || capture_state?.cancel) && ui.captured_id != null)
		release_capture()

	for (let p of ui.pointers)
		reset_pointer_state(p)
	reset_pointer_state(ui)

	key_downs.clear()
	key_ups.clear()
	ui.key_events.length = 0
	clicked_button_id = null
	ui.clipboard_data = null
	ui.clipboard_files = null
	ui.dropped_files = null
	requested_action = null
	requested_target_id = null
	requested_enabled = null

	ui.window_focusing = false

	// updates can run again now that they can't see the same edge state.
	build_no++
}

// a frame threw: put what a frame leaves open back to its idle value.
// the container stacks and the state scope chain stay unbalanced otherwise,
// and the next frame loops forever in is_state_scope_hidden().
function reset_frame_state() {
	is_building = false
	hit_phase = false
	render_state_map = undefined
	cur_popup_rec = undefined
	cur_popup_ct_i = undefined
	a = undefined
	n = undefined
	ct_stack = undefined
	rec_stack.length = 0
	split_stack.length = 0
	toolbox_stack.length = 0
	radio_group_stack.length = 0
	open_menu_bars.length = 0
	open_focus_groups.length = 0
	theme_stack.length = 0
	open_state_scopes.length = 0
	cur_state_scope = root_state_scope
	text_flags = 0
	scroll_to_view_next = false
	reset_spacings()
	focusing_id = null
	cur_theme = null
	// a draw that threw can leave unbalanced save() calls and a clip behind.
	cx.reset()
	clear_frame_input()
}

function redraw_all() {

	// hit_enter() and hit_leave() compare against the last frame that was drawn,
	// so hit_state_map moves to prev_hit_state_map once per frame, outside the
	// rebuild loop below.
	let sm = prev_hit_state_map
	prev_hit_state_map = hit_state_map
	hit_state_map = sm

	rebuild_for.length = 0
	ui._frame_drawn = false
	let rebuild_count = 0
	while (1) {
		let t0, t1

		want_rebuild = false

		t0 = clock_ms()

		// can be changed in hit phase or in build phase.
		// applied once at the end of the frame.
		ui.set_cursor()
		ui.set_tooltip()

		hit_frame(recs, root_popups)

		// auto capture pointer on click
		if (ui.click && ui.captured_id == null && hit_id != null)
			capture(hit_id)

		focus_on_click()
		focus_on_tab()
		cancel_capture()
		click_default_button()

		let prev_focused_id = ui.focused_id

		t1 = clock_ms()
		frame_graph_push('frame_hit_time', t1 - t0)

		reset_popups()
		free_recs()

		t0 = clock_ms()
		frame_make_ms = 0

		reset_canvas()

		begin_rec()
		let i = ui.stack()
		assert(rec_i == 0)
		add_popup(root_popups, layer_base.z_index * z_index_band, rec_i, i, null)
		is_building = true
		dispatch_actions()
		ui.begin_toolboxes('toolboxes')
		ui.main()
		debug_window()
		ui.end_toolboxes()
		reset_spacings()
		ui.end()
		is_building = false
		frame_end_check()

		t1 = clock_ms()
		let make_ms = t1 - t0

		t0 = t1

		let a = end_rec()
		viewport_x1 = 0
		viewport_y1 = 0
		viewport_x2 = screen_w
		viewport_y2 = screen_h
		layout_rec(a, 0, 0, screen_w, screen_h)

		if (window.DEBUG) {
			ui.recs_length = 0
			for (let k = 0; k < recs.length; k++)
				ui.recs_length += recs[k].n
		}

		// prev frame's focusables have to be available in layout_rec for
		// focus_inside() to work, and have to be cleared before register_rec
		// which fills it back with this frame's values.
		focusables.length = 0
		focus_group_map.clear()

		register_rec(a, 0)

		assert(!open_focus_groups.length, 'unbalanced focus_group')

		// focus changed in build phase
		if (ui.focused_id != prev_focused_id)
			ui.rebuild('focus')

		// clear invalid focus id
		if (ui.focused_id && focus_find(ui.focused_id) == null) {
			// focused widget in a hidden scope: the scope keeps the focus.
			let scope = state_map.get(ui.focused_id)?.state_scope
			if (scope && is_state_scope_hidden(scope))
				scope.focused_id = ui.focused_id
			ui.focus(null)
		}

		// focus first
		if (focus_first_id != null) {
			let group_id = focus_first_id
			focus_first_id = null
			resolve_focus_first(group_id)
		}

		t1 = clock_ms()
		frame_graph_push('frame_make_time', make_ms + frame_make_ms)
		frame_graph_push('frame_layout_time', t1 - t0 - frame_make_ms)

		state_gc()

		if (!want_rebuild) {
			t0 = clock_ms()

			cx.clearRect(0, 0, canvas.width, canvas.height)

			drawn_focused_input = null
			drawn_focused_by_key = false

			cur_theme = screen_theme
			draw_frame(recs, root_popups, root_render_state_map)
			cur_theme = null

			sync_dom_focus()
			sync_dom_selection()

			for (let p of ui.pointers)
				if (p != ui.local_pointer)
					draw_pointer(p, 0, 0)

			t1 = clock_ms()
			frame_graph_push('frame_draw_time', t1 - t0)

			ui._frame_drawn = true
			debug_pack_frame()
			ui.frame_changed()
		}

		reset_canvas()

		clear_frame_input()

		if (!want_rebuild)
			break
		rebuild_count++
		//pr('rebuild')
		/*
		TODO: allow one rebuild again. The second one exists for a single
		case: a new dock tab's content is first built in the rebuild that
		set_dock_tab() asks for, and the nav or master binding that it creates
		then asks for another rebuild, so that the dock's tab strip and the
		detail navs built earlier in the pass see it.
		*/
		if (rebuild_count > 2) {
			warn('rebuild loop detected')
			break
		}
	}

	apply_cursor()
	apply_tooltip()
	schedule_save_unsaved_state()

	// focusing_id resets once per frame, after the rebuild loop, not once per
	// build pass: resolve_focus_first() runs after register, so the widget's
	// ui.focusable() call for this pass already ran before focus changed. only
	// the next pass's build calls ui.focusable() again and reveals the widget.
	focusing_id = null
}

let raf_id
let raf_t0
function raf_animate(raf_t) {
	raf_id = null
	let raf_dt = raf_t0 != null ? raf_t - raf_t0 : 0
	raf_dt = raf_dt < 32 ? raf_dt : 20
	frame_graph_push('frame_delta_time', raf_dt)
	raf_t0 = raf_t
	let t0 = clock_ms()
	try {
		redraw_all()
	} catch (err) {
		reset_frame_state()
		log_error(err)
	}
	let t1 = clock_ms()
	frame_graph_push('frame_time', t1 - t0)
}
let ready
function animate() {
	if (raf_id) return
	if (!ready) return
	raf_id = requestAnimationFrame(raf_animate)
}
ui.animate = animate

ui.invalidate = function() {
	if (!is_building)
		animate()
}

//// WIDGETS -----------------------------------------------------------------

/*

	ui.widget(name, {
		measure       : f(a, i, axis)    measure widget on axis (0 for x, 1 for y)
		measure_end   : f(a, i, axis)    measure widget on axis at widget's end() call
		position      : f(a, i, axis, x, w, ct_i)   position widget on axis
		translate     : f(a, i, x, y)     translate widget
		draw          : f(a, i, recs)     draw widget
		draw_end      : f(a, i)           draw widget at widget's end() call
		hit           : f(a, i, recs)     hit-test widget
		is_flex_child : t|f               has fr at a[i+FR] and min_w/h at a[i+2+axis]
										          so it can be a child of a flex container.
	}, is_ct=) -> create

	ui.measure (into_id) measure container and put x,y,w,h in state of into_id.

*/

ui.widget = function(cmd_name, t, is_ct) {
	let _cmd = cmd(cmd_name, is_ct)
	measure       [_cmd] = t.measure
	measure_end   [_cmd] = t.measure_end
	position      [_cmd] = t.position
	translate     [_cmd] = t.translate
	register      [_cmd] = t.register
	draw          [_cmd] = t.draw
	draw_end      [_cmd] = t.draw_end
	hittest       [_cmd] = t.hit
	is_flex_child [_cmd] = t.is_flex_child
	id_i          [_cmd] = t.ID
	let create = t.create
	if (create) {
		// bind() avoids `...args` which allocates.
		let bound_create = create.bind(null, _cmd)
		ui[cmd_name] = bound_create
		return bound_create
	} else {
		return _cmd
	}
}

//// BOX WIDGETS -------------------------------------------------------------

/*

A box has min_w, min_h, margin, padding, align, valign, and also fr
if it's is_flex_child. a box can also be a container.
it's x,y,w,h are calculated by the layouting system using the above.

The command's first 4 args hold params at first, then are used as scratch
memory through different phases and end up storing the box's final x,y,w,h.

Flexboxes keep min_w/min_h in args 0,1, keep measured
min_w/min_h in args 2,3 and reuse args 0,1 for v_aligned min_w/min_h, etc.

CREATE
	ui.box_widget        (cmd_name, t, is_ct=)  define a box widget
	ui.box_ct_widget     (cmd_name, t)          define a container box widget
	ui.cmd_box           (cmd, fr=1, align='s', valign='s', ...args) -> i

ARGS
	ui.PX1  ui.PX2  ui.MX1  ui.MX2  ui.FR  ui.ALIGN    box arg offsets
	ui.BOX_CT_ARGS -> ct_box arg#1 offset
	ui.BOX_ARGS    -> box arg#1 offset

NEARBY COMMANDS
	ui.ct_i   () -> ct_i    get container index in a
	ui.last_i () -> last_i  get the index of the last cmd in a

MEASURE PHASE
	ui.add_ct_min_wh  (a, axis, w)    declare min width/height

POSITION PHASE
	ui.align_x       (a, i, axis, sx, sw)  calculate the aligned position
	ui.align_w       (a, i, axis, sx, sw)  calculate the aligned size
	ui.inner_x       (a, i, axis, ct_x)    calculate the inner position
	ui.inner_w       (a, i, axis, ct_x)    calculate the inner size
	ui.box_position  (a, i, axis, sx, sw)  position a box on one axis

TRANSLATE PHASE
	ui.box_translate  (a, i, dx, dy)             move a box

USER API: MARGINS & PADDINGS

	ui.em  (em=1) -> x    em units to pixels

	ui.p          (px1[, py1, [px2, py2]])    set paddings
	ui.ph  ui.pv  (p1[, p2])                  set horizontal / vertical padding
	ui.pl  ui.pr  ui.pt  ui.pb  (p)           set left / right / top / bottom padding

	ui.m          (mx1[, my1, [mx2, my2]])    set margins
	ui.mh  ui.mv  (m1[, m2])                  set horizontal / vertical margin
	ui.ml  ui.mr  ui.mt  ui.mb  (m)           set left / right / top / bottom margin

	ui.min_w   ui.min_h   ui.min_wh   (w|h|w,h)   set minimum width/ height
	ui.text_w  ui.text_h  ui.text_wh  (w|h|w,h)   set text width / height

	ui.default_min_w   (w)      set minimum width if unset
	ui.default_min_h   (h)      set minimum height if unset
	ui.default_min_wh  (w, h)   set minimum size if unset

*/

const PX1        =  4
const PX2        =  6
const MX1        =  8
const MX2        = 10
const FR         = 12 // all `is_flex_child` widgets: fraction from main-axis size.
const ALIGN      = 13 // vert. align at ALIGN+1

const BOX_CT_NEXT_SIB_I = 15 // all container-boxes: next command after this one's END command.
const BOX_CT_ARGS = 16 // first index after the ui_cmd_box_ct_begin header.
const BOX_ARGS    = 15 // first index after the ui_cmd_box header.

ui.PX1   = PX1
ui.PX2   = PX2
ui.MX1   = MX1
ui.MX2   = MX2
ui.FR    = FR
ui.ALIGN = ALIGN
ui.BOX_CT_ARGS = BOX_CT_ARGS
ui.BOX_ARGS = BOX_ARGS

function spacings(a, i, axis) {
	return (
		a[i+MX1+axis] + a[i+MX2+axis] +
		a[i+PX1+axis] + a[i+PX2+axis]
	)
}

const ALIGN_STRETCH = 0
const ALIGN_START   = 1
const ALIGN_END     = 2
const ALIGN_CENTER  = 3

function parse_align(s) {
	if (isnum(s)) return s
	if (s == 's') return ALIGN_STRETCH
	if (s == 'c') return ALIGN_CENTER
	if (s == 'l') return ALIGN_START
	if (s == 'r') return ALIGN_END
	if (s == '[') return ALIGN_START
	if (s == ']') return ALIGN_END
	if (s == 'stretch') return ALIGN_STRETCH
	if (s == 'center' ) return ALIGN_CENTER
	if (s == 'left'   ) return ALIGN_START
	if (s == 'right'  ) return ALIGN_END
	assert(false, 'invalid align ', s)
}

function parse_text_align(s, stretch) {
	if (s == 'sr' || s == 'stretch-right') return 'sr'
	if (s == 'sc' || s == 'stretch-center') return 'sc'
	let align = parse_align(s)
	if (stretch)
		return align == ALIGN_END ? 'sr'
			: align == ALIGN_CENTER ? 'sc' : 's'
	return align
}

function parse_valign(s) {
	if (isnum(s)) return s
	if (s == 's') return ALIGN_STRETCH
	if (s == 'c') return ALIGN_CENTER
	if (s == 't') return ALIGN_START
	if (s == 'b') return ALIGN_END
	if (s == '[') return ALIGN_START
	if (s == ']') return ALIGN_END
	if (s == 'stretch') return ALIGN_STRETCH
	if (s == 'center' ) return ALIGN_CENTER
	if (s == 'top'    ) return ALIGN_START
	if (s == 'bottom' ) return ALIGN_END
	assert(false, 'invalid valign ', s)
}

// spacings (margins and paddings), applied to the next box cmd and then they are reset.
let px1, px2, py1, py2
let mx1, mx2, my1, my2

ui.em = em => round((em ?? 1) * font_size_normal)

let em = ui.em
ui.sp025 = () => em( .125)
ui.sp05  = () => em( .25)
ui.sp075 = () => em( .375)
ui.sp1   = () => em( .5)
ui.sp2   = () => em( .75)
ui.sp4   = () => em(1)
ui.sp8   = () => em(2)
ui.sp    = ui.sp1

ui.padding = function(_px1, _py1, _px2, _py2) {
	px1 = _px1 ?? 0
	px2 = _px2 ?? _px1 ?? 0
	py1 = _py1 ?? _px1 ?? 0
	py2 = _py2 ?? _py1 ?? _px1 ?? 0
}
ui.p = ui.padding
ui.padding_left   = function(p) { px1 = p }; ui.pl = ui.padding_left
ui.padding_right  = function(p) { px2 = p }; ui.pr = ui.padding_right
ui.padding_top    = function(p) { py1 = p }; ui.pt = ui.padding_top
ui.padding_bottom = function(p) { py2 = p }; ui.pb = ui.padding_bottom
ui.padding_horiz  = function(p1, p2) { px1 = p1; px2 = p2 ?? p1 }
ui.padding_vert   = function(p1, p2) { py1 = p1; py2 = p2 ?? p1 }
ui.ph = ui.padding_horiz
ui.pv = ui.padding_vert

ui.margin = function(_mx1, _my1, _mx2, _my2) {
	mx1 = _mx1 ?? 0
	mx2 = _mx2 ?? _mx1 ?? 0
	my1 = _my1 ?? _mx1 ?? 0
	my2 = _my2 ?? _my1 ?? _mx1 ?? 0
}
ui.m = ui.margin
ui.margin_left   = function(m) { mx1 = m }; ui.ml = ui.margin_left
ui.margin_right  = function(m) { mx2 = m }; ui.mr = ui.margin_right
ui.margin_top    = function(m) { my1 = m }; ui.mt = ui.margin_top
ui.margin_bottom = function(m) { my2 = m }; ui.mb = ui.margin_bottom
ui.margin_horiz  = function(p1, p2) { mx1 = p1; mx2 = p2 ?? p1 }
ui.margin_vert   = function(p1, p2) { my1 = p1; my2 = p2 ?? p1 }
ui.mh = ui.margin_horiz
ui.mv = ui.margin_vert

let next_min_w, next_min_h

ui.min_w  = function(w) { next_min_w = w }
ui.min_h  = function(h) { next_min_h = h }
ui.min_wh = function(w, h) { next_min_w = w; next_min_h = h }

ui.default_min_w  = function(w) { next_min_w ??= w }
ui.default_min_h  = function(h) { next_min_h ??= h }
ui.default_min_wh = function(w, h) { next_min_w ??= w; next_min_h ??= h }

// use these for ui.text() because they convey the right meaning there!
ui.text_w  = ui.min_w
ui.text_h  = ui.min_h
ui.text_wh = ui.min_wh

function reset_spacings() {
	px1 = 0
	py1 = 0
	px2 = 0
	py2 = 0
	mx1 = 0
	my1 = 0
	mx2 = 0
	my2 = 0
	next_min_w = null
	next_min_h = null
}
reset_spacings()

/// box command

// set by ui.scroll_to_view_next_box() to indicate that the next box needs
// to be revealed by its scrollbox(es).
let scroll_to_view_next

function ui_cmd_box_begin(cmd, fr, align, valign) {
	tui_snap_paddings()

	// see "format of a command recording array" above to understand this.
	let i = ui_cmd_begin(cmd)
	a[n++] = next_min_w ?? 0 // user min_w in measure phase; x in position phase
	a[n++] = next_min_h ?? 0 // user min_h in measure phase; y in position phase
	a[n++] = 0 // children's min_w -> min_w in measure phase; w in position phase
	a[n++] = 0 // children's min_h -> min_h in measure phase; h in position phase
	a[n++] = px1; a[n++] = py1; a[n++] = px2; a[n++] = py2
	a[n++] = mx1; a[n++] = my1; a[n++] = mx2; a[n++] = my2
	a[n++] = max(0, fr ?? 1)
	a[n++] = parse_align  (align  ?? 's')
	a[n++] = parse_valign (valign ?? 's')
	return i
}

function ui_cmd_box_end(i) {
	ui_cmd_end(i)
	reset_spacings()
	if (scroll_to_view_next) {
		scroll_to_view_next = false
		let j = ui_cmd_begin(CMD_SCROLL_TO_VIEW)
		a[n++] = i - j // make the requested box index relative
		ui_cmd_end(j)
	}
}

// convenient vs cmd_box_begin/cmd_add_arg/cmd_box_end but `...args` allocates!
ui.cmd_box = function(cmd, fr, align, valign, ...args) {
	let i = ui_cmd_box_begin(cmd, fr, align, valign)
	for (let j = 0; j < args.length; j++)
		a[n++] = args[j]
	ui_cmd_box_end(i)
	return i
}

/// box measure phase

function add_ct_min_wh(a, axis, child_min_wh) {
	let ct_i = ct_stack.at(-1)
	if (ct_i == null) // root ct
		return
	let cmd = a[ct_i-1]
	let main_axis = is_main_axis(cmd, axis)
	let ct_min_wh = a[ct_i+2+axis]
	if (main_axis) {
		let gap = a[ct_i+FLEX_GAP]
		a[ct_i+2+axis] = ct_min_wh + child_min_wh + gap
	} else {
		a[ct_i+2+axis] = max(ct_min_wh, child_min_wh)
	}
}
ui.add_ct_min_wh = add_ct_min_wh

function ct_stack_push(a, i) {
	ct_stack.push(i)
}

// calculate a[i+2]=min_w (for axis=0) or a[i+3]=min_h (for axis=1).
// the minimum dimensions include margins and paddings.
function box_measure(a, i, axis) {
	let user_min_wh = a[i+0+axis]
	let min_wh = a[i+2+axis]
	min_wh = max(min_wh, user_min_wh)
	min_wh += spacings(a, i, axis)
	a[i+2+axis] = min_wh
	add_ct_min_wh(a, axis, min_wh)
}

/// box position phase

function align_w(a, i, axis, sw) {
	let align = a[i+ALIGN+axis]
	if (align == ALIGN_STRETCH)
		return sw
	return a[i+2+axis] // min_w
}

function align_x(a, i, axis, sx, sw) {
	let align = a[i+ALIGN+axis]
	if (align == ALIGN_END) {
		let min_w = a[i+2+axis]
		return sx + sw - min_w
	} else if (align == ALIGN_CENTER) {
		let min_w = a[i+2+axis]
		return sx + round((sw - min_w) / 2)
	} else {
		return sx
	}
}

// outer-box (ct_x, ct_w) -> inner-box (x, w).
function inner_x(a, i, axis, ct_x) {
	return ct_x + a[i+MX1+axis] + a[i+PX1+axis]
}
function inner_w(a, i, axis, ct_w) {
	return ct_w - spacings(a, i, axis)
}

ui.align_x = align_x
ui.align_w = align_w
ui.inner_x = inner_x
ui.inner_w = inner_w

// calculate a[i+0]=x, a[i+2]=w (for axis=0) or a[i+1]=y, a[i+3]=h (for axis=1).
// the resulting box at a[i+0..3] is the inner box which excludes margins and paddings.
// NOTE: scrolling and popup positioning is done in the translation phase.
function box_position(a, i, axis, sx, sw) {
	a[i+0+axis] = inner_x(a, i, axis, align_x(a, i, axis, sx, sw))
	a[i+2+axis] = inner_w(a, i, axis, align_w(a, i, axis, sw))
}
ui.box_position = box_position

/// box translate phase

function box_translate(a, i, dx, dy) {
	a[i+0] += dx
	a[i+1] += dy
}
ui.box_translate = box_translate

/// box hit phase

function hit_box(a, i) {
	let px1 = a[i+PX1+0]
	let py1 = a[i+PX1+1]
	let px2 = a[i+PX2+0]
	let py2 = a[i+PX2+1]
	let x = a[i+0] - px1
	let y = a[i+1] - py1
	let w = a[i+2] + px1 + px2
	let h = a[i+3] + py1 + py2
	return hit_rect(x, y, w, h)
}
ui.hit_box = hit_box

ui.box_widget = function(cmd_name, t, is_ct) {
	let ID = t.ID
	let box_hit = ID && function box_hit(a, i) {
		let id = a[i+ID]
		if (hit_box(a, i)) {
			set_hit(id)
			return true
		}
	}
	return ui.widget(cmd_name, {
		measure   : box_measure   ,
		position  : box_position  ,
		translate : box_translate ,
		hit       : box_hit,
		is_flex_child: true,
		...t,
	}, is_ct)
}

//// BOX CONTAINER WIDGETS ---------------------------------------------------

/*

	ui.cmd_box_ct (cmd, fr=1, align='s', valign='s', ...args) -> i
	ui.end        (cmd=)   close a container

*/

function cmd_next_sibling_i(a, i) {
	let cmd = a[i-1]
	if (cmd & 1) // container
		return i+a[i+BOX_CT_NEXT_SIB_I]
	return i+a[i-2] // cmd_next_i
}

// NOTE: `ct` is short for container, which must end with ui.end().
function ui_cmd_box_ct_begin(cmd, fr, align, valign) {
	let i = ui_cmd_box_begin(cmd, fr, align, valign)
	a[n++] = 0 // next_sib_i
	return i
}

function ui_cmd_box_ct_end(i) {
	ui_cmd_box_end(i)
	ct_stack.push(i)
}

// convenient vs cmd_box_ct_begin/cmd_add_arg/cmd_box_ct_end but `...args` allocates!
ui.cmd_box_ct = function(cmd, fr, align, valign, ...args) {
	let i = ui_cmd_box_ct_begin(cmd, fr, align, valign)
	for (let j = 0; j < args.length; j++)
		a[n++] = args[j]
	ui_cmd_box_ct_end(i)
	return i
}

ui.box_ct_widget = function(cmd_name, t) {
	let ID = t.ID
	function box_ct_hit(a, i, recs) {
		return hit_ct(a, i, recs, ID != null ? a[i+ID] : null)
	}
	let ret = ui.box_widget(cmd_name, {
		measure   : ct_stack_push    ,
		position  : position_stacked ,
		translate : translate_ct     ,
		hit       : box_ct_hit       ,
		...t,
	}, true)
	let cmd = cmd_name_map[cmd_name]
	ui['end_'+cmd_name] = function() { ui.end(cmd) }
	return ret
}

const CMD_END = cmd('end')

ui.end = function(cmd) {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	let i = assert(ct_stack.pop(), 'end command outside container')
	if (cmd && a[i-1] != cmd)
		assert(false, 'closing ', cmd_names[cmd], ' instead of ', C(a, i))
	let end_i = ui_cmd_begin(CMD_END)
	a[n++] = i - end_i // make relative
	ui_cmd_end(end_i)
	let next_i = cmd_next_i(a, end_i)
	a[i+BOX_CT_NEXT_SIB_I] = next_i-i // next_i but relative to the ct cmd at i
}

function ct_measure_end(a, i, axis) {
	let main_axis = is_main_axis(a[i-1], axis)
	let user_min_w = a[i+0+axis]
	let min_w      = a[i+2+axis]
	if (main_axis)
		min_w = max(0, min_w - a[i+FLEX_GAP]) // remove last element's gap
	min_w = max(min_w, user_min_w) + spacings(a, i, axis)
	a[i+2+axis] = min_w
	add_ct_min_wh(a, axis, min_w)
}

measure[CMD_END] = function(a, _, axis) {
	let i = assert(ct_stack.pop(), 'end command outside a container')
	let measure_end_f = measure_end[a[i-1]]
	if (measure_end_f)
		measure_end_f(a, i, axis)
	else
		ct_measure_end(a, i, axis)
}

draw[CMD_END] = function(a, end_i) {
	let i = end_i + a[end_i]
	let draw_end_f = draw_end[a[i-1]]
	if (draw_end_f)
		draw_end_f(a, i)
}

// position phase utils

function position_children_stacked(a, ct_i, axis, sx, sw) {

	let i = cmd_next_i(a, ct_i)
	while (a[i-1] != CMD_END) {

		let cmd = a[i-1]
		let position_f = position[cmd]
		if (position_f) {
			// position item's children recursively.
			position_f(a, i, axis, sx, sw)
		}

		i = cmd_next_sibling_i(a, i)
	}
}

// translate phase utils

function translate_children(a, i, dx, dy) {
	i = cmd_next_i(a, i)
	while (a[i-1] != CMD_END) {
		let cmd = a[i-1]
		let translate_f = translate[cmd]
		if (translate_f)
			translate_f(a, i, dx, dy)
		i = cmd_next_sibling_i(a, i)
	}
}

function translate_ct(a, i, dx, dy) {
	a[i+0] += dx
	a[i+1] += dy
	translate_children(a, i, dx, dy)
}

// hit phase utils

function hit_children(a, i, recs) {

	// hit direct children in reverse z_index.
	let ct_i = i
	let next_sib_i = cmd_next_sibling_i(a, i)
	let end_i = cmd_prev_i(a, next_sib_i)
	i = cmd_prev_i(a, end_i)
	while (i > ct_i) {
		if (a[i-1] == CMD_END)
			i = i+a[i+0] // start_i
		let hit_f = hittest[a[i-1]]
		if (hit_f && !a.nohit_set?.has(i) && hit_f(a, i, recs)) {
			return true
		}
		i = cmd_prev_i(a, i)
	}
}

// id is optional: containers without one still hit their children.
function hit_ct(a, i, recs, id) {
	if (hit_children(a, i, recs)) {
		set_hit(id)
		return true
	}
	if (hit_box(a, i)) {
		set_hit(id)
		// an id means that the app hit-tests this box, so it takes the hit.
		// nohit() opts out.
		return !!id
	}
}

//// BOX CONTAINER MEASURE REQUESTS ------------------------------------------

const CMD_MEASURE = cmd('measure')

// measure current container after layouting and put the result in
// ui.state(into_id) keys: x, y, w, h.
ui.measure = function(into_id) {
	ui.state(into_id) // id is usually not a widget, so we have to own into_id.
	let i = ui_cmd_begin(CMD_MEASURE)
	a[n++] = into_id
	a[n++] = ui.ct_i() - i // make ct_i relative
	ui_cmd_end(i)
}

register[CMD_MEASURE] = function(a, i) {
	let ct_i = i+a[i+1]
	let s = ui.state_of(a[i+0])
	s.x = a[ct_i+0]
	s.y = a[ct_i+1]
	s.w = a[ct_i+2]
	s.h = a[ct_i+3]
}

//// VIEWPORT MEASURE REQUESTS -----------------------------------------------

let viewport_x1
let viewport_y1
let viewport_x2
let viewport_y2

const CMD_MEASURE_VIEWPORT = cmd('measure_viewport')

ui.measure_viewport = function(into_id) {
	ui.state(into_id) // id is usually not a widget, so we have to own into_id.
	let i = ui_cmd_begin(CMD_MEASURE_VIEWPORT) // command index
	a[n++] = into_id
	ui_cmd_end(i)
}

translate[CMD_MEASURE_VIEWPORT] = function(a, i) {
	let s = ui.state_of(a[i])
	s.x = viewport_x1
	s.y = viewport_y1
	s.w = max(0, viewport_x2 - viewport_x1)
	s.h = max(0, viewport_y2 - viewport_y1)
}

//// FLEX --------------------------------------------------------------------

/*

	ui.h         (fr=1, gap=0, align='s', valign='s')  begin horizontal flex box
	ui.v         (fr=1, gap=0, align='s', valign='s')  begin vertical flex box
	ui.v_aligned (fr=1, gap=0, align='s', valign='s')  begin vertical flex, aligned
	ui.hv        ('h|v', fr=1, gap=0, align='s', valign='s')

*/

const FLEX_GAP = BOX_CT_ARGS+0

function ui_hv(cmd, fr, gap, align, valign) {
	let i = ui_cmd_box_ct_begin(cmd, fr, align, valign)
	a[n++] = gap ?? 0
	ui_cmd_box_ct_end(i)
	return i
}

const CMD_H = cmd_ct('h')
const CMD_V = cmd_ct('v')

ui.h = ui_hv.bind(null, CMD_H)
ui.v = ui_hv.bind(null, CMD_V)
ui.end_h = function() { ui.end(CMD_H) }
ui.end_v = function() { ui.end(CMD_V) }

ui.hv = function(hv, fr, gap, align, valign) {
	let cmd = assert(hv == 'h' ? CMD_H : hv == 'v' ? CMD_V : 0)
	return ui_hv(cmd, fr, gap, align, valign)
}
ui.end_hv = function() {
	let i = assert(ct_stack.at(-1), 'end command outside container')
	if (!(a[i-1] == CMD_H || a[i-1] == CMD_V))
		assert(false, 'closing h or v instead of ', C(a, i))
	ui.end()
}

function is_main_axis(cmd, axis) {
	return (
		(cmd == CMD_V || cmd == CMD_V_ALIGNED ? 1 : 2) == axis ||
		(cmd == CMD_H ? 0 : 2) == axis
	)
}

measure[CMD_H] = ct_stack_push
measure[CMD_V] = ct_stack_push

function is_last_flex_child(a, i) {
	while (1) {
		i = cmd_next_sibling_i(a, i)
		if (is_flex_child[a[i-1]]) return
		if (a[i-1] == CMD_END) return true
	}
}

function position_flex(a, i, axis, sx, sw, cell_w_i) {

	if (cell_w_i == null)
		cell_w_i = 2+axis

	sx = inner_x(a, i, axis, align_x(a, i, axis, sx, sw))
	sw = inner_w(a, i, axis, align_w(a, i, axis, sw))

	a[i+0+axis] = sx
	a[i+2+axis] = sw

	let ct_i = i
	if (is_main_axis(a[i-1], axis)) {

		let i = ct_i

		let next_i = cmd_next_i(a, i)
		let gap    = a[i+FLEX_GAP]

		// compute total gap and total fr.
		let total_fr = 0
		let gap_w = 0
		let n = 0
		i = next_i
		while (a[i-1] != CMD_END) {
			if (is_flex_child[a[i-1]]) {
				total_fr += a[i+FR]
				n++
			}
			i = cmd_next_sibling_i(a, i)
		}
		gap_w = max(0, (n - 1) * gap)

		if (!total_fr)
			total_fr	= 1

		// compute total overflow width and total free width.
		let total_w = sw - gap_w
		let total_overflow_w = 0
		let total_free_w     = 0
		i = next_i
		while (a[i-1] != CMD_END) {
			if (is_flex_child[a[i-1]]) {

				let min_w = a[i+cell_w_i]
				let fr    = a[i+FR]

				let flex_w = total_w * fr / total_fr
				let overflow_w = max(0, min_w - flex_w)
				let free_w = max(0, flex_w - min_w)
				total_overflow_w += overflow_w
				total_free_w     += free_w

			}
			i = cmd_next_sibling_i(a, i)
		}

		// distribute the overflow to children which have free space to
		// take it. each child shrinks to take in the percent of the overflow
		// equal to the child's percent of free space.
		i = next_i
		let ct_sx = sx
		let ct_sw = sw
		let exact_x = sx
		while (a[i-1] != CMD_END) {
			if (is_flex_child[a[i-1]]) {

				let min_w = a[i+cell_w_i]
				let fr    = a[i+FR]

				// compute item's stretched width.
				let flex_w = total_w * fr / total_fr
				let sw
				if (min_w > flex_w) { // overflow
					sw = min_w
					exact_x += min_w
				} else {
					let free_w = flex_w - min_w
					let free_p = free_w / total_free_w
					let shrink_w = total_overflow_w * free_p
					if (shrink_w != shrink_w) // total_free_w == 0
						shrink_w = 0
					exact_x += flex_w - shrink_w
					sw = round(exact_x) - sx
				}

				// the last child ends on the container's edge.
				if (is_last_flex_child(a, i))
					sw = ct_sw - (sx - ct_sx)

				// position item's children recursively.
				let position_f = position[a[i-1]]
				position_f(a, i, axis, sx, sw)

				sx += sw + gap
				exact_x += gap

			} else {

				let position_f = position[a[i-1]]
				if (position_f)
					position_f(a, i, axis, ct_sx, ct_sw)
			}

			i = cmd_next_sibling_i(a, i)
		}

	} else {

		position_children_stacked(a, i, axis, sx, sw)

	}

}
position[CMD_H] = position_flex
position[CMD_V] = position_flex
is_flex_child[CMD_H] = true
is_flex_child[CMD_V] = true

translate[CMD_H] = translate_ct
translate[CMD_V] = translate_ct

function hit_flex(a, i, recs) {
	return hit_ct(a, i, recs)
}
hittest[CMD_H] = hit_flex
hittest[CMD_V] = hit_flex

//// V_ALIGNED ---------------------------------------------------------------

const CMD_V_ALIGNED = cmd_ct('v_aligned')

ui.v_aligned = ui_hv.bind(null, CMD_V_ALIGNED)
ui.end_v_aligned = function() { ui.end(CMD_V_ALIGNED) }

let tabstop_ws = []

function align_tabstops(a, i) {

	let n_cols = 0
	let row_i = cmd_next_i(a, i)
	while (a[row_i-1] != CMD_END) {
		if (a[row_i-1] == CMD_H) {
			let col_i = 0
			let cell_i = cmd_next_i(a, row_i)
			while (a[cell_i-1] != CMD_END) {
				if (is_flex_child[a[cell_i-1]]) {
					let w = a[cell_i+2]
					if (col_i < n_cols) {
						tabstop_ws[col_i] = max(tabstop_ws[col_i], w)
					} else {
						tabstop_ws[col_i] = w
						n_cols = col_i+1
					}
					col_i++
				}
				cell_i = cmd_next_sibling_i(a, cell_i)
			}
		}
		row_i = cmd_next_sibling_i(a, row_i)
	}

	row_i = cmd_next_i(a, i)
	while (a[row_i-1] != CMD_END) {
		if (a[row_i-1] == CMD_H) {
			let col_i = 0
			let row_w = 0
			let cell_i = cmd_next_i(a, row_i)
			while (a[cell_i-1] != CMD_END) {
				if (is_flex_child[a[cell_i-1]]) {
					let w = tabstop_ws[col_i]
					a[cell_i+0] = w
					row_w += w
					col_i++
				}
				cell_i = cmd_next_sibling_i(a, cell_i)
			}
			row_w += max(0, col_i-1) * a[row_i+FLEX_GAP]
			row_w = max(row_w, a[row_i+0]) + spacings(a, row_i, 0)
			a[row_i+2] = row_w
			a[i+2] = max(a[i+2], row_w)
		}
		row_i = cmd_next_sibling_i(a, row_i)
	}

}

measure[CMD_V_ALIGNED] = ct_stack_push
measure_end[CMD_V_ALIGNED] = function(a, i, axis) {
	if (axis == 0)
		align_tabstops(a, i)
	ct_measure_end(a, i, axis)
}

position[CMD_V_ALIGNED] = function(a, i, axis, sx, sw) {
	if (axis) {
		position_flex(a, i, axis, sx, sw)
	} else {
		sx = inner_x(a, i, axis, align_x(a, i, axis, sx, sw))
		sw = inner_w(a, i, axis, align_w(a, i, axis, sw))
		a[i+0] = sx
		a[i+2] = sw
		let row_i = cmd_next_i(a, i)
		while (a[row_i-1] != CMD_END) {
			if (a[row_i-1] == CMD_H) {
				position_flex(a, row_i, axis, sx, sw, 0)
			} else {
				let position_f = position[a[row_i-1]]
				if (position_f)
					position_f(a, row_i, axis, sx, sw)
			}
			row_i = cmd_next_sibling_i(a, row_i)
		}
	}
}

translate[CMD_V_ALIGNED] = translate_ct
hittest[CMD_V_ALIGNED] = hit_flex
is_flex_child[CMD_V_ALIGNED] = true

//// BOX ---------------------------------------------------------------------


//	ui.box (fr=0) -> i
// empty box used as an empty place in v_aligned or to reserve space.
ui.box_widget('box', {
	create: function(cmd, fr) {
		let i = ui_cmd_box_begin(cmd, fr ?? 0, 's', 's')
		ui_cmd_box_end(i)
		return i
	},
})

//// STACK -------------------------------------------------------------------

// a box container that paints its children one on top of the other.
//
// ui.stack (id=, fr=1, align='s', valign='s', hidden=false, fixed=false, clip=false)

const STACK_ID    = BOX_CT_ARGS+0
const STACK_FLAGS = BOX_CT_ARGS+1

const STACK_HIDDEN = 1 // children take up space but they're not drawn.
const STACK_FIXED  = 2 // children don't take up space, they overflow.
const STACK_CLIP   = 4 // clip drawing and hit testing to the content box.

const CMD_STACK = cmd_ct('stack')
id_i[CMD_STACK] = STACK_ID

ui.stack = function(id, fr, align, valign, hidden, fixed, clip) {
	let i = ui_cmd_box_ct_begin(CMD_STACK, fr, align, valign)
	a[n++] = id || ''
	a[n++] =
		(hidden ? STACK_HIDDEN : 0) |
		(fixed  ? STACK_FIXED  : 0) |
		(clip   ? STACK_CLIP   : 0)
	ui_cmd_box_ct_end(i)
	return i
}

measure[CMD_STACK] = ct_stack_push

measure_end[CMD_STACK] = function(a, i, axis) {
	if (a[i+STACK_FLAGS] & STACK_FIXED)
		a[i+2+axis] = 0
	ct_measure_end(a, i, axis)
}

function position_stacked(a, i, axis, sx, sw) {
	let x = inner_x(a, i, axis, align_x(a, i, axis, sx, sw))
	let w = inner_w(a, i, axis, align_w(a, i, axis, sw))
	a[i+0+axis] = x
	a[i+2+axis] = w
	position_children_stacked(a, i, axis, x, w)
}
position[CMD_STACK] = position_stacked
is_flex_child[CMD_STACK] = true

ui.end_stack = function() { ui.end(CMD_STACK) }

translate[CMD_STACK] = function(a, i, dx, dy) {
	if (!(a[i+STACK_FLAGS] & STACK_CLIP))
		return translate_ct(a, i, dx, dy)
	let x = a[i+0] + dx
	let y = a[i+1] + dy
	a[i+0] = x
	a[i+1] = y
	let viewport_x10 = viewport_x1
	let viewport_y10 = viewport_y1
	let viewport_x20 = viewport_x2
	let viewport_y20 = viewport_y2
	viewport_x1 = max(viewport_x1, x)
	viewport_y1 = max(viewport_y1, y)
	viewport_x2 = min(viewport_x2, x + a[i+2])
	viewport_y2 = min(viewport_y2, y + a[i+3])
	translate_children(a, i, dx, dy)
	viewport_x1 = viewport_x10
	viewport_y1 = viewport_y10
	viewport_x2 = viewport_x20
	viewport_y2 = viewport_y20
}

register[CMD_STACK] = function(a, i) {
	return !!(a[i+STACK_FLAGS] & STACK_HIDDEN)
}

draw[CMD_STACK] = function(a, i) {
	if (a[i+STACK_FLAGS] & STACK_HIDDEN)
		return true
	if (a[i+STACK_FLAGS] & STACK_CLIP) {
		cx.save()
		cx.beginPath()
		cx.rect(a[i+0], a[i+1], a[i+2], a[i+3])
		cx.clip()
	}
}

draw_end[CMD_STACK] = function(a, i) {
	if (a[i+STACK_FLAGS] & STACK_CLIP)
		cx.restore()
}

hittest[CMD_STACK] = function(a, i, recs) {
	if (a[i+STACK_FLAGS] & STACK_HIDDEN)
		return false
	if (a[i+STACK_FLAGS] & STACK_CLIP)
		if (!hit_rect(a[i+0], a[i+1], a[i+2], a[i+3]))
			return false
	return hit_ct(a, i, recs, a[i+STACK_ID])
}

//// ASPECT BOX --------------------------------------------------------------

//	a box container than keeps a fixed aspect ratio while stretching.
//
// ui.aspect_box  (aspect=1, fr=1, align='s', valign='s')

ui.box_ct_widget('aspect_box', {
	create: function(cmd, aspect, fr, align, valign) {
		let i = ui_cmd_box_ct_begin(cmd, fr, align, valign)
		a[n++] = aspect ?? 1
		ui_cmd_box_ct_end(i)
		return i
	},
	measure: function(a, i, axis) {
		ct_stack_push(a, i)
		let w = a[i+2+axis]
		if (axis) {
			let aspect = a[i+BOX_CT_ARGS+0]
			w = round(a[i+2] / aspect)
		}
		add_ct_min_wh(a, axis, w)
	},
})

//// SCROLLBOX ---------------------------------------------------------------

/*

	ui.scrollbox | ui.sb (id, fr=1,
		overflow_x='auto', overflow_y='auto', align='s', valign='s',
		sx=, sy=, x_id=, y_id=)

	ui.sb_max_wh               (w=0, h=0)  set max w and h (for popups)

	ui.scroll_to_view_next_box ()          scroll to reveal following box
	ui.scroll_to_view_rect     (sb_id, x, y, w, h) scroll to reveal a content area

*/

const SB_OVERFLOW  = BOX_CT_ARGS+0 // overflow x,y
const SB_CW        = BOX_CT_ARGS+2 // content w,h
const SB_ID        = BOX_CT_ARGS+4
const SB_SX        = BOX_CT_ARGS+5 // scroll x,y
const SB_STATE     = BOX_CT_ARGS+7
const SB_SCROLL_ID = BOX_CT_ARGS+8 // x_id,y_id: state ids for sync'ed scrollboxes
const SB_MAX_W     = BOX_CT_ARGS+10 // max w,h

const SB_OVERFLOW_AUTO       = 0
const SB_OVERFLOW_AUTO_HOVER = 1 // like auto but only shows on hover
const SB_OVERFLOW_HIDE       = 2
const SB_OVERFLOW_SCROLL     = 3
const SB_OVERFLOW_CONTAIN    = 4 // expand to fit content, like a stack.
const SB_OVERFLOW_INFINITE   = 5 // special mode for the infinite calendar.

function parse_sb_overflow(s) {
	if (isnum(s)) return s
	if (s == null   || s == 'auto'      ) return SB_OVERFLOW_AUTO
	if (               s == 'auto-hover') return SB_OVERFLOW_AUTO_HOVER
	if (s === false || s == 'hide'      ) return SB_OVERFLOW_HIDE
	if (s === true  || s == 'scroll'    ) return SB_OVERFLOW_SCROLL
	if (               s == 'contain'   ) return SB_OVERFLOW_CONTAIN
	if (               s == 'infinite'  ) return SB_OVERFLOW_INFINITE
	assert(false, 'invalid overflow ', s)
}

const CMD_SCROLLBOX = cmd_ct('scrollbox')
id_i[CMD_SCROLLBOX] = SB_ID

let next_sb_max_w, next_sb_max_h

ui.sb_max_wh = function(w, h) {
	next_sb_max_w = w
	next_sb_max_h = h
}

ui.scrollbox = function(
	id, fr, overflow_x, overflow_y, align, valign, sx, sy, x_id, y_id
) {

	overflow_x = parse_sb_overflow(overflow_x)
	overflow_y = parse_sb_overflow(overflow_y)

	assert(id, 'id required for scrollbox')

	ui.state(id)
	let xstate = ui.state(x_id ?? id)
	let ystate = ui.state(y_id ?? id)
	if (sx != null) xstate.scroll_x = sx
	if (sy != null) ystate.scroll_y = sy
	ui.keep_focus(id+'.scrollbar0')
	ui.keep_focus(id+'.scrollbar1')

	let i = ui_cmd_box_ct_begin(CMD_SCROLLBOX, fr, align, valign)
	a[n++] = overflow_x
	a[n++] = overflow_y
	a[n++] = 0; a[n++] = 0 // content w, h
	a[n++] = id
	a[n++] = 0; a[n++] = 0 // computed scroll x, y
	a[n++] = 0 // state
	a[n++] = x_id
	a[n++] = y_id
	a[n++] = next_sb_max_w ?? 0
	a[n++] = next_sb_max_h ?? 0
	next_sb_max_w = null
	next_sb_max_h = null
	ui_cmd_box_ct_end(i)

	return i
}
ui.sb = ui.scrollbox

ui.end_scrollbox = function() { ui.end(CMD_SCROLLBOX) }
ui.end_sb = ui.end_scrollbox

measure[CMD_SCROLLBOX] = ct_stack_push

measure_end[CMD_SCROLLBOX] = function(a, i, axis) {
	let user_min_w = a[i+0+axis]
	let co_min_w   = a[i+2+axis] // content min_w
	let overflow = a[i+SB_OVERFLOW+axis]
	let contain = overflow == SB_OVERFLOW_CONTAIN
	let max_w = contain ? 1/0 : a[i+SB_MAX_W+axis]
	let sb_min_w = max(min(co_min_w, max_w), user_min_w) // scrollbox min_w
	sb_min_w += spacings(a, i, axis)
	a[i+SB_CW+axis] = co_min_w
	a[i+2+axis] = sb_min_w
	add_ct_min_wh(a, axis, sb_min_w)
}

// NOTE: scrolling is done later in the translation phase.
position[CMD_SCROLLBOX] = function(a, i, axis, sx, sw) {
	let x = inner_x(a, i, axis, align_x(a, i, axis, sx, sw))
	let w = inner_w(a, i, axis, align_w(a, i, axis, sw))
	a[i+0+axis] = x
	a[i+2+axis] = w
	let content_w = a[i+SB_CW+axis]
	position_children_stacked(a, i, axis, x, max(content_w, w))
	// compute scrollbox offsets in position phase, not in translate phase
	// because shared scrollbox offsets in x_id/y_id can be updated by later
	// scrollboxes, and we can't do that translate (can't re-translate).
	if (axis)
		settle_scrollbox(a, i)
}
is_flex_child[CMD_SCROLLBOX] = true

// box scroll-to-view box. from box2d.lua.
function scroll_offsets_to_view_rect(x, y, w, h, pw, ph, sx, sy) {
	let min_sx = -x
	let min_sy = -y
	let max_sx = max(min_sx, -(x + w - pw))
	let max_sy = max(min_sy, -(y + h - ph))
	return [
		-clamp(-sx, min_sx, max_sx),
		-clamp(-sy, min_sy, max_sy)
	]
}

function settle_scrollbox(a, i) {

	let w  = a[i+2]
	let h  = a[i+3]
	let cw = a[i+SB_CW+0]
	let ch = a[i+SB_CW+1]
	let id = a[i+SB_ID]
	let x_id = a[i+SB_SCROLL_ID+0]
	let y_id = a[i+SB_SCROLL_ID+1]
	let xstate = ui.state_of(x_id ?? id)
	let ystate = ui.state_of(y_id ?? id)
	let sx = xstate.scroll_x ?? 0
	let sy = ystate.scroll_y ?? 0

	let infinite_x = a[i+SB_OVERFLOW+0] == SB_OVERFLOW_INFINITE
	let infinite_y = a[i+SB_OVERFLOW+1] == SB_OVERFLOW_INFINITE

	if (infinite_x) {
		cw = w * 4
		a[i+SB_CW+0] = cw
	}
	if (infinite_y) {
		ch = h * 4
		a[i+SB_CW+1] = ch
	} else if (sb_bar_visible(a[i+SB_OVERFLOW+0], w, cw)) {
		// the horizontal bar overlays the viewport: let the last row scroll
		// above it.
		ch += ui.scrollbar_thickness * dpr
		a[i+SB_CW+1] = ch
	}

	let sx0 = sx
	let sy0 = sy
	if (!infinite_x) sx = max(0, min(sx, cw - w))
	if (!infinite_y) sy = max(0, min(sy, ch - h))
	if (sx != sx0) xstate.scroll_x = sx
	if (sy != sy0) ystate.scroll_y = sy

	let psx = sx / (cw - w)
	let psy = sy / (ch - h)

	// scroll to view an inner box
	let box = ui.state_of(id, 'scroll_to_view')
	if (box) {
		let [bx, by, bw, bh] = box
		;[sx, sy] = scroll_offsets_to_view_rect(bx, by, bw, bh, w, h, sx, sy)
		xstate.scroll_x = sx
		ystate.scroll_y = sy
		ui.state_of(id).scroll_to_view = null
	}

	// scroll to view the box asked for by ui.scroll_to_view_next_box().
	// the index range check rejects a request left by a sibling scrollbox.
	let j = scroll_to_view_i // requested box
	if (j > i && j < i + a[i+BOX_CT_NEXT_SIB_I]) {
		let px1 = a[j+PX1+0]
		let py1 = a[j+PX1+1]
		let px2 = a[j+PX2+0]
		let py2 = a[j+PX2+1]
		let bx = a[j+0] - a[i+0] // marked box coords, relative to the contents
		let by = a[j+1] - a[i+1]
		bx -= px1
		by -= py1
		let bw = a[j+2] + px1 + px2
		let bh = a[j+3] + py1 + py2
		;[sx, sy] = scroll_offsets_to_view_rect(
			bx, by, bw, bh, w, h, sx, sy)
		xstate.scroll_x = sx
		ystate.scroll_y = sy
		// mark this scrollbox as scroll-to-view from here on, so that its
		// parent scrollbox if any reveals it in turn.
		scroll_to_view_i = i
	}

	// only setting these for scrollbar_rect().
	a[i+SB_SX+0] = sx
	a[i+SB_SX+1] = sy

	let hit_state = 0
	for (let axis = 0; axis < 2; axis++) {

		let [visible, tx, ty, tw, th, bx, by, bw, bh] =
			scrollbar_rect(a, i, axis)

		let sbar_id = id+'.scrollbar'+axis

		// wheel scrolling
		if (axis && ui.wheel_dy && hovers(id) && !ui.pressed && (visible || y_id)) {
			sy = sy + ui.wheel_dy
			if (!infinite_y)
				sy = max(0, min(sy, ch - h))
			ystate.scroll_y = sy
		}
		if (!visible)
			continue

		// drag-scrolling
		let cs = captured(sbar_id)
		let hs
		if (cs) {
			if (axis == 0) {
				if (ui.click) // the hit phase captured it this frame
					cs.psx0 = cs.jump_ps ?? psx
				let psx0 = cs.psx0
				let dpsx = (ui.mx - ui.mx0) / (bw - tw)
				sx = round((psx0 + dpsx) * (cw - w))
				if (!infinite_x)
					sx = max(0, min(sx, cw - w))
				xstate.scroll_x = sx
			} else {
				if (ui.click) // the hit phase captured it this frame
					cs.psy0 = cs.jump_ps ?? psy
				let psy0 = cs.psy0
				let dpsy = (ui.my - ui.my0) / (bh - th)
				sy = round((psy0 + dpsy) * (ch - h))
				if (!infinite_y)
					sy = max(0, min(sy, ch - h))
				ystate.scroll_y = sy
			}
		} else {
			hs = hit(sbar_id)
			if (!hs)
				continue
		}

		// bits 0..1 = horiz state; bits 2..3 = vert. state.
		hit_state |= (cs ? 2 : hs ? 1 : 0) << (2 * axis)
	}
	a[i+SB_STATE] = hit_state

}

translate[CMD_SCROLLBOX] = function(a, i, dx, dy) {

	let x  = a[i+0] + dx
	let y  = a[i+1] + dy
	let w  = a[i+2]
	let h  = a[i+3]
	let cw = a[i+SB_CW+0]
	let ch = a[i+SB_CW+1]
	let id = a[i+SB_ID]
	let x_id = a[i+SB_SCROLL_ID+0] ?? id
	let y_id = a[i+SB_SCROLL_ID+1] ?? id
	let sx = ui.state_of(x_id, 'scroll_x') ?? 0
	let sy = ui.state_of(y_id, 'scroll_y') ?? 0

	let infinite_x = a[i+SB_OVERFLOW+0] == SB_OVERFLOW_INFINITE
	let infinite_y = a[i+SB_OVERFLOW+1] == SB_OVERFLOW_INFINITE

	if (!infinite_x) sx = max(0, min(sx, cw - w))
	if (!infinite_y) sy = max(0, min(sy, ch - h))

	a[i+0] = x
	a[i+1] = y
	a[i+SB_SX+0] = sx
	a[i+SB_SX+1] = sy

	let viewport_x10 = viewport_x1
	let viewport_y10 = viewport_y1
	let viewport_x20 = viewport_x2
	let viewport_y20 = viewport_y2
	viewport_x1 = max(viewport_x1, x)
	viewport_y1 = max(viewport_y1, y)
	viewport_x2 = min(viewport_x2, x + w)
	viewport_y2 = min(viewport_y2, y + h)

	translate_children(a, i, dx - sx, dy - sy)

	viewport_x1 = viewport_x10
	viewport_y1 = viewport_y10
	viewport_x2 = viewport_x20
	viewport_y2 = viewport_y20

}

const CMD_SCROLL_TO_VIEW = cmd('scroll_to_view')

// scroll_to_view_next_box() -> reveal the box recorded next, in every
//    scrollbox that contains it, innermost first. call it right before
//    recording the box.
// scroll_to_view_rect(scrollbox_id, x, y, w, h) -> reveal a rect of that
//    scrollbox's contents. the rect is in contents coords.
// a later request replaces an earlier one, so a widget can request an inner
// box after focusable() already requested the widget's own box.
ui.scroll_to_view_next_box = function() {
	scroll_to_view_next = true
}

ui.scroll_to_view_rect = function(scrollbox_id, x, y, w, h) {
	ui.state(scrollbox_id).scroll_to_view = [x, y, w, h]
}

// box to scroll-to-view: set in position phase when
// scroll_to_view_next_box() is called and later read by its scrollbox in the
// same position phase.
let scroll_to_view_i

position[CMD_SCROLL_TO_VIEW] = function(a, i, axis) {
	if (axis)
		scroll_to_view_i = i + a[i+0]
}

draw[CMD_SCROLLBOX] = function(a, i) {

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]

	cx.save()
	cx.beginPath()
	cx.rect(x, y, w, h)
	cx.clip()
}

ui.scrollbar_thickness = 14
ui.scrollbar_thickness_active = 14

function sb_bar_visible(overflow, w, cw) {
	return w / cw < 1 && (
			   overflow == SB_OVERFLOW_SCROLL
			|| overflow == SB_OVERFLOW_AUTO
			|| overflow == SB_OVERFLOW_AUTO_HOVER
			|| overflow == SB_OVERFLOW_INFINITE
		)
}

let scrollbar_rect; {
let r = [false, 0, 0, 0, 0, 0, 0, 0, 0]
scrollbar_rect = function(a, i, axis, state) {
	let x  = a[i+0]
	let y  = a[i+1]
	let w  = a[i+2]
	let h  = a[i+3]
	let cw = a[i+SB_CW+0]
	let ch = a[i+SB_CW+1]
	let sx = a[i+SB_SX+0]
	let sy = a[i+SB_SX+1]
	let overflow_x = a[i+SB_OVERFLOW+0]
	let overflow_y = a[i+SB_OVERFLOW+1]
	if (overflow_x == SB_OVERFLOW_INFINITE) sx = (cw - w) / 2
	if (overflow_y == SB_OVERFLOW_INFINITE) sy = (ch - h) / 2
	sx = max(0, min(sx, cw - w))
	sy = max(0, min(sy, ch - h))
	let psx = sx / (cw - w)
	let psy = sy / (ch - h)
	let pw = w / cw
	let ph = h / ch
	let thickness = ui.scrollbar_thickness * dpr
	let thickness_active = state ? ui.scrollbar_thickness_active * dpr : thickness
	let visible, tx, ty, tw, th, bx, by, bw, bh
	let h_visible = sb_bar_visible(overflow_x, w, cw)
	let v_visible = sb_bar_visible(overflow_y, h, ch)
	let both_visible = h_visible && v_visible && 1 || 0
	let bar_min_len = round(2 * font_size_normal)
	if (axis == 0) {
		visible = h_visible
		if (visible) {
			bw = w - both_visible * thickness
			bh = thickness_active
			bx = 0
			by = h - bh
			tw = max(min(bar_min_len, bw), pw * bw)
			th = thickness_active
			tx = psx * (bw - tw)
			ty = h - th
		}
	} else {
		visible = v_visible
		if (visible) {
			bh = h - both_visible * thickness
			bw = thickness_active
			bx = w - bw
			by = 0
			th = max(min(bar_min_len, bh), ph * bh)
			tw = thickness_active
			ty = psy * (bh - th)
			tx = w - tw
		}
	}
	r[0] = visible
	r[1] = x + tx
	r[2] = y + ty
	r[3] = tw
	r[4] = th
	r[5] = x + bx
	r[6] = y + by
	r[7] = bw
	r[8] = bh
	return r
}
}

draw_end[CMD_SCROLLBOX] = function(a, i) {

	cx.restore()

	for (let axis = 0; axis < 2; axis++) {

		let state = (a[i+SB_STATE] >> (2 * axis)) & 3
		state = state == 2 && STATE_ACTIVE + STATE_HOVER || state && 'hover' || null

		let [visible, tx, ty, tw, th, bx, by, bw, bh] =
			scrollbar_rect(a, i, axis, state)

		if (!visible)
			continue

		if (!state && a[i+SB_OVERFLOW+axis] == SB_OVERFLOW_AUTO_HOVER)
			continue

		// draw the track
		cx.beginPath()
		cx.rect(bx, by, bw, bh)
		cx.fillStyle = color_css('scrollbar', state)
		cx.fill()

		// draw the thumb
		let m = 3 * dpr
		cx.beginPath()
		cx.roundRect(tx + m, ty + m, tw - 2*m, th - 2*m, 1000)
		cx.fillStyle = color_css('scrollbar-thumb', state)
		cx.fill()

	}
}

hittest[CMD_SCROLLBOX] = function(a, i, recs) {
	let id = a[i+SB_ID]

	// fast-test the outer box since we're clipping the contents.
	if (!hit_box(a, i))
		return

	// test the scrollbars
	for (let axis = 0; axis < 2; axis++) {
		let [visible, tx, ty, tw, th, bx, by, bw, bh] =
			scrollbar_rect(a, i, axis, 'hover')
		if (!visible)
			continue
		if (!hit_rect(bx, by, bw, bh))
			continue
		let hs = set_hit(id+'.scrollbar'+axis)
		if (!hit_rect(tx, ty, tw, th))
			hs.jump_ps = axis
				? clamp((ui.my - by - th / 2) / (bh - th), 0, 1)
				: clamp((ui.mx - bx - tw / 2) / (bw - tw), 0, 1)
		set_hit(id)
		return true
	}

	// test the children
	hit_children(a, i, recs)

	set_hit(id)

	return true
}

//// POPUP -------------------------------------------------------------------

/*

	Popups enable layering and anchoring of overlapped content.

	ui.popup     (id=, layer=, target='container', side='t', align='c', flags=,
	              z_index=0, ox=, oy=)

	ui.set_z_index (a, i, z_index)  set popup order within its layer
	ui.popup_max_w () -> w          read the maximum popup width

*/

/* TODO: a popup's target must be a box of the popup's own recording, so a
box in a frame's recording, which is built later during layout, cannot be the
target of a popup built outside the frame. Because of that, ui_grid.js builds
a second box over the focused cell for the context menu opened by key. Remove
that box once a box in a frame's recording can be such a target. */

const POPUP_START             = 0
const POPUP_END               = 1
const POPUP_CENTER            = 2
const POPUP_ANCHOR_MASK       = 3
const POPUP_SIDE_LR           = 4
const POPUP_SIDE_TB           = 8
const POPUP_SIDE_INNER        = 16
const POPUP_STRETCH           = 32
const POPUP_SIDE_LEFT         = POPUP_SIDE_LR + POPUP_START
const POPUP_SIDE_RIGHT        = POPUP_SIDE_LR + POPUP_END
const POPUP_SIDE_TOP          = POPUP_SIDE_TB + POPUP_START
const POPUP_SIDE_BOTTOM       = POPUP_SIDE_TB + POPUP_END
const POPUP_SIDE_INNER_LEFT   = POPUP_SIDE_INNER + POPUP_SIDE_LEFT
const POPUP_SIDE_INNER_RIGHT  = POPUP_SIDE_INNER + POPUP_SIDE_RIGHT
const POPUP_SIDE_INNER_TOP    = POPUP_SIDE_INNER + POPUP_SIDE_TOP
const POPUP_SIDE_INNER_BOTTOM = POPUP_SIDE_INNER + POPUP_SIDE_BOTTOM
const POPUP_SIDE_INNER_CENTER =
	POPUP_SIDE_INNER + POPUP_SIDE_LR + POPUP_CENTER

let parsed_stretch = 0
function popup_parse_stretch(s) {
	parsed_stretch = POPUP_STRETCH
	if (s.endsWith('-stretch'))
		return s.slice(0, -8)
	if (s.length > 1 && s.endsWith('s'))
		return s.slice(0, -1)
	parsed_stretch = 0
	return s
}

function popup_parse_side_name(s) {
	if (s == '['           ) return POPUP_SIDE_LEFT
	if (s == ']'           ) return POPUP_SIDE_RIGHT
	if (s == 'l'           ) return POPUP_SIDE_LEFT
	if (s == 'r'           ) return POPUP_SIDE_RIGHT
	if (s == 't'           ) return POPUP_SIDE_TOP
	if (s == 'b'           ) return POPUP_SIDE_BOTTOM
	if (s == 'ic'          ) return POPUP_SIDE_INNER_CENTER
	if (s == 'il'          ) return POPUP_SIDE_INNER_LEFT
	if (s == 'ir'          ) return POPUP_SIDE_INNER_RIGHT
	if (s == 'it'          ) return POPUP_SIDE_INNER_TOP
	if (s == 'ib'          ) return POPUP_SIDE_INNER_BOTTOM
	if (s == 'left'        ) return POPUP_SIDE_LEFT
	if (s == 'right'       ) return POPUP_SIDE_RIGHT
	if (s == 'top'         ) return POPUP_SIDE_TOP
	if (s == 'bottom'      ) return POPUP_SIDE_BOTTOM
	if (s == 'inner-center') return POPUP_SIDE_INNER_CENTER
	if (s == 'inner-left'  ) return POPUP_SIDE_INNER_LEFT
	if (s == 'inner-right' ) return POPUP_SIDE_INNER_RIGHT
	if (s == 'inner-top'   ) return POPUP_SIDE_INNER_TOP
	if (s == 'inner-bottom') return POPUP_SIDE_INNER_BOTTOM
	assert(false, 'invalid popup side ', s)
}

function popup_parse_side(s) {
	let side = isnum(s) ? s : popup_parse_side_name(popup_parse_stretch(s))
	assert(!parsed_stretch || (side & POPUP_SIDE_INNER),
		'stretch on an outer side ', s)
	return side + parsed_stretch
}

function popup_parse_align_name(s) {
	if (s == 'c'      ) return POPUP_CENTER
	if (s == '['      ) return POPUP_START
	if (s == ']'      ) return POPUP_END
	if (s == 'center' ) return POPUP_CENTER
	if (s == 'start'  ) return POPUP_START
	if (s == 'end'    ) return POPUP_END
	assert(false, 'invalid align ', s)
}

function popup_parse_align(s) {
	if (isnum(s)) return s
	if (s == '[]'     ) s = '[s'
	if (s == 's'      ) s = '[s'
	if (s == 'stretch') s = 'start-stretch'
	return popup_parse_align_name(popup_parse_stretch(s)) + parsed_stretch
}

const POPUP_FIT_CHANGE_SIDE = 1
const POPUP_FIT_CONSTRAIN   = 2
const POPUP_SOLID           = 4 // hit popup's rect even when no child was hit
const POPUP_HOVER_PARENT    = 8 // propagate hit to parents

function popup_parse_flags(s) {
	if (isnum(s)) return s
	return (
		(s.includes('change_side' ) ? POPUP_FIT_CHANGE_SIDE : 0) |
		(s.includes('constrain'   ) ? POPUP_FIT_CONSTRAIN   : 0) |
		(s.includes('solid'       ) ? POPUP_SOLID           : 0) |
		(s.includes('hover_parent') ? POPUP_HOVER_PARENT    : 0)
	)
}

const POPUP_ID         = FR      // because fr is not used
const POPUP_SIDE       = ALIGN   // because align is not used
const POPUP_ALIGN      = ALIGN+1 // because valign is not used
const POPUP_LAYER_NAME = BOX_CT_ARGS+0 // establishes the layer band
const POPUP_Z_INDEX    = BOX_CT_ARGS+1 // z_index in its layer band
const POPUP_TARGET_I   = BOX_CT_ARGS+2
const POPUP_FLAGS      = BOX_CT_ARGS+3
const POPUP_SIDE_REAL  = BOX_CT_ARGS+4
const POPUP_OX         = BOX_CT_ARGS+5 // offset x,y from where side+align put it

const CMD_POPUP = cmd_ct('popup')

// ox, oy shift the popup from its final position, in screen direction.
// margins put a gap between the popup and its target.
ui.popup = function(
	id, layer, target, side, align, flags, z_index, ox, oy
) {
	layer = layer ? assert(layer_map[layer]) : layer_base
	let target_i = target == 'screen' ? 0
		: !target || target == 'container' ? ui.ct_i()
		: assert(num(target), 'invalid target ', target)
	side  = popup_parse_side  (side  ?? 't')
	align = popup_parse_align (align ?? 'c')
	flags = popup_parse_flags (flags ?? '')

	if (id)
		ui.state(id)

	// the hit phase gives a solid popup the clicks that land on its own box,
	// so a click on its padding must not clear the focus from its contents.
	if (id && (flags & POPUP_SOLID))
		ui.keep_focus(id)

	let i = ui_cmd_box_ct_begin(CMD_POPUP,
		null, // fr -> id
		null, // align -> side
		null, // valign -> align
	)
	// BOX_CT_ARGS+0
	a[n++] = layer.name; a[n++] = z_index ?? 0
	a[n++] = target_i; a[n++] = flags
	a[n++] = side // side_real
	a[n++] = ox ?? 0; a[n++] = oy ?? 0
	ui_cmd_box_ct_end(i)
	if (target_i)
		a[i+POPUP_TARGET_I] -= i // make relative
	a[i+POPUP_ID   ] = id
	a[i+POPUP_SIDE ] = side
	a[i+POPUP_ALIGN] = align
	return i
}
ui.end_popup = function() { ui.end(CMD_POPUP) }

function set_z_index(a, i, z_index) {
	assert(a[i-1] == CMD_POPUP)
	a[i+POPUP_Z_INDEX] = z_index
}
ui.set_z_index = set_z_index

measure[CMD_POPUP] = ct_stack_push

measure_end[CMD_POPUP] = function(a, i, axis) {
	a[i+2+axis] = max(a[i+2+axis], a[i+0+axis]) // apply own min_w|h
	a[i+2+axis] += spacings(a, i, axis)
	// popups don't affect their target's layout so no add_ct_min_wh() call.
}

let screen_margin = 10

ui.popup_max_w = () => screen_w - 2 * screen_margin

// NOTE: popup positioning is done later in the translation phase.
// NOTE: sw is always 0 because popups have fr=0, so we don't use it.
position[CMD_POPUP] = function(a, i, axis, sx, sw) {

	let target_i = a[i+POPUP_TARGET_I]
	let side     = a[i+POPUP_SIDE]
	let align    = a[i+POPUP_ALIGN]
	if (target_i) target_i += i // make absolute
	let side_axis = (side & POPUP_SIDE_LR) ? 0 : 1
	if ((axis == side_axis ? side : align) & POPUP_STRETCH) {
		if (!target_i) {
			a[i+2+axis] = axis ? screen_h : screen_w
		} else {
			// stretch to the target's border rect, which is the rect that
			// the popup is placed against in the translate phase.
			let ct_w = a[target_i+2+axis]
				+ a[target_i+PX1+axis]
				+ a[target_i+PX2+axis]
			a[i+2+axis] = max(a[i+2+axis], ct_w)
		}
	}

	let w = inner_w(a, i, axis, a[i+2+axis])
	a[i+2+axis] = w

	// a popup's children are positioned from 0 here, so a scroll-to-view
	// request can't cross into the popup: revealing a box inside it means
	// revealing the box it is targeted at, which the popup follows. an
	// untargeted popup is placed against the screen: drop the request.
	let sv_i = scroll_to_view_i // marked box outside this popup
	scroll_to_view_i = null
	position_children_stacked(a, i, axis, 0, w)
	scroll_to_view_i = scroll_to_view_i ? target_i : sv_i
}

{
let tx1, ty1, tx2, ty2

// a popup's target rect is the target's border rect.
function get_popup_target_rect(a, i) {

	let ct_i = a[i+POPUP_TARGET_I]

	if (!ct_i) {

		tx1 = 0
		ty1 = 0
		tx2 = screen_w
		ty2 = screen_h

	} else {

		ct_i += i // make absolute

		let px1 = a[ct_i+PX1+0]
		let py1 = a[ct_i+PX1+1]
		let px2 = a[ct_i+PX2+0]
		let py2 = a[ct_i+PX2+1]

		tx1 = a[ct_i+0] - px1
		ty1 = a[ct_i+1] - py1
		tx2 = a[ct_i+2] + tx1 + px1 + px2
		ty2 = a[ct_i+3] + ty1 + py1 + py2

	}

}

function popup_axis_pos(anchor, is_inner, t1, t2, size) {
	if (anchor == POPUP_START)
		return is_inner ? t1 : t1 - size
	if (anchor == POPUP_END)
		return is_inner ? t2 - size : t2
	return t1 + round((t2 - t1 - size) / 2)
}

let x, y
function position_popup(w, h, side, align) {

	let side_anchor  = side  & POPUP_ANCHOR_MASK
	let align_anchor = align & POPUP_ANCHOR_MASK
	let is_inner = side & POPUP_SIDE_INNER

	if (side & POPUP_SIDE_LR) {
		x = popup_axis_pos(side_anchor, is_inner, tx1, tx2, w)
		y = popup_axis_pos(align_anchor, true, ty1, ty2, h)
	} else {
		x = popup_axis_pos(align_anchor, true, tx1, tx2, w)
		y = popup_axis_pos(side_anchor, is_inner, ty1, ty2, h)
	}

}

translate[CMD_POPUP] = function(a, i) {

	let bw = screen_w
	let bh = screen_h

	get_popup_target_rect(a, i)

	let spx   = spacings(a, i, 0)
	let spy   = spacings(a, i, 1)
	let w     = a[i+2+0] + spx
	let h     = a[i+2+1] + spy
	let side  = a[i+POPUP_SIDE]
	let align = a[i+POPUP_ALIGN]
	let flags = a[i+POPUP_FLAGS]

	position_popup(w, h, side, align)

	if (flags & POPUP_FIT_CHANGE_SIDE) {

		// if popup doesn't fit the screen, first try to change its side
		// or alignment and rebuild, and if that doesn't work, its offset.

		let d = screen_margin
		let out_x1 = x < d
		let out_y1 = y < d
		let out_x2 = x + w > (bw - d)
		let out_y2 = y + h > (bh - d)

		let side0 = side
		let anchor = side & POPUP_ANCHOR_MASK
		let is_inner = side & POPUP_SIDE_INNER
		if (anchor != POPUP_CENTER) {
			let is_start_edge = is_inner
				? anchor == POPUP_END
				: anchor == POPUP_START
			let out = (side & POPUP_SIDE_LR)
				? (is_start_edge ? out_x1 : out_x2)
				: (is_start_edge ? out_y1 : out_y2)
			if (out)
				side ^= 1
		}

		if (side != side0) {
			position_popup(w, h, side, align)
			a[i+POPUP_SIDE_REAL] = side
		}

		let id = a[i+POPUP_ID]
		if (id) {
			let s = ui.state_of(id)
			if (side != (s.side ?? side0))
				ui.rebuild('popup_side')
			s.side = side
		}

	}

	// step from the margin rect to the border rect, which is the rect that
	// the user sees and thus the one to keep on screen. the popup's own
	// offset moves it, its margins are the gap left around it.
	x += a[i+POPUP_OX+0] + a[i+MX1+0]
	y += a[i+POPUP_OX+1] + a[i+MX1+1]

	// if nothing else works, adjust the offset to fit the screen.
	if (flags & POPUP_FIT_CONSTRAIN) {
		let d = screen_margin
		let border_w = w - a[i+MX1+0] - a[i+MX2+0]
		let border_h = h - a[i+MX1+1] - a[i+MX2+1]
		let ox1 = min(0, x - d)
		let oy1 = min(0, y - d)
		let ox2 = max(0, x + border_w - (bw - d))
		let oy2 = max(0, y + border_h - (bh - d))
		let cdx = ox1 ? ox1 : ox2 // constrain correction
		let cdy = oy1 ? oy1 : oy2
		x -= cdx
		y -= cdy
		// publish the offset that fits, so that a widget that keeps its
		// popup's offset keeps one that it can actually be placed at.
		let id = a[i+POPUP_ID]
		if (id) {
			ui.state_of(id).ox = a[i+POPUP_OX+0] - cdx
			ui.state_of(id).oy = a[i+POPUP_OX+1] - cdy
		}
	}

	x += a[i+PX1+0]
	y += a[i+PX1+1]

	a[i+0] = x
	a[i+1] = y

	let viewport_x10 = viewport_x1
	let viewport_y10 = viewport_y1
	let viewport_x20 = viewport_x2
	let viewport_y20 = viewport_y2
	viewport_x1 = 0
	viewport_y1 = 0
	viewport_x2 = screen_w
	viewport_y2 = screen_h

	translate_children(a, i, x, y)

	viewport_x1 = viewport_x10
	viewport_y1 = viewport_y10
	viewport_x2 = viewport_x20
	viewport_y2 = viewport_y20

}

let out = [0, 0, 0, 0]
ui.popup_target_rect = function(a, i) {
	get_popup_target_rect(a, i)
	out[0] = tx1
	out[1] = ty1
	out[2] = tx2
	out[3] = ty2
	return out
}

}

register[CMD_END] = function(a, end_i) {
	let ct_i = end_i+a[end_i]
	if (
		cur_popups.popup_rec == a &&
		cur_popups.popup_i == ct_i
	)
		cur_popups = cur_popups.parent_popups
}

register[CMD_POPUP] = function(a, i, rec_i) {
	let layer_name = a[i+POPUP_LAYER_NAME]
	let layer = layer_map[layer_name]
	a[i+POPUP_LAYER_NAME] = 0
	let z_index = a[i+POPUP_Z_INDEX]
	assert(z_index >= 0 && z_index < z_index_band,
		'z_index out of range: ', z_index)
	let inner_popups = layer.modal ? popups_freelist.alloc() : null
	add_popup(layer.root ? root_popups : cur_popups,
		layer.z_index * z_index_band + z_index,
		rec_i, i, inner_popups)
	if (inner_popups) {
		// hack: although inner_popus is serialized, its properties are not
		// because it's an array, so we can use it to hold state that stays local.
		inner_popups.parent_popups = cur_popups
		inner_popups.popup_i = i
		inner_popups.popup_rec = a
		cur_popups = inner_popups
	}
}

draw[CMD_POPUP] = function(a, i) {
	if (a != cur_popup_rec || i != cur_popup_ct_i)
		return true
}

hittest[CMD_POPUP] = function(a, i, recs) {
	if (a != cur_popup_rec || i != cur_popup_ct_i)
		return
	let solid = a[i+POPUP_FLAGS] & POPUP_SOLID
	if (hit_children(a, i, recs)) {
		set_hit(a[i+POPUP_ID])
		return true
	}
	if (solid && hit_box(a, i)) {
		set_hit(a[i+POPUP_ID])
		return true
	}
}

//// TOOLTIP SHAPE -----------------------------------------------------------

function tooltip_tip_cut_center(x1, x2, align, r, d) {
	if (align == POPUP_START)
		return x1+r + d/2
	else if (align == POPUP_END)
		return x2-r - d/2
	else if (align == POPUP_CENTER)
		return x2-r - (x2-x1-2*r)/2
}
function tooltip_path(cx, x1, y1, x2, y2, side, tx, ty, b1x, b1y, b2x, b2y, r, d) {
	cx.beginPath()
	// left side
	cx.moveTo(x1, y2-r)
	if (side == POPUP_SIDE_RIGHT) {
		cx.lineTo(x1, b2y)
		cx.lineTo(tx, ty)
		cx.lineTo(x1, b1y)
	}
	cx.lineTo(x1, y1+r); if (r) cx.arcTo(x1, y1, x1+r, y1, r)
	// top side
	if (side == POPUP_SIDE_BOTTOM) {
		cx.lineTo(b1x, y1)
		cx.lineTo(tx, ty)
		cx.lineTo(b2x, y1)
	}
	cx.lineTo(x2-r, y1); if (r) cx.arcTo(x2, y1, x2, y1+r, r)
	// right side
	if (side	== POPUP_SIDE_LEFT) {
		cx.lineTo(x2, b1y)
		cx.lineTo(tx, ty)
		cx.lineTo(x2, b2y)
	}
	cx.lineTo(x2, y2-r); if (r) cx.arcTo(x2, y2, x2-r, y2, r)
	// bottom side
	if (side == POPUP_SIDE_TOP) {
		cx.lineTo(b2x, y2)
		cx.lineTo(tx, ty)
		cx.lineTo(b1x, y2)
	}
	cx.lineTo(x1+r, y2); if (r) cx.arcTo(x1, y2, x1, y2-r, r)
}

const BB_TOOLTIP_CT_I = 0

const CMD_BB_TOOLTIP = cmd('bb_tooltip')

ui.bb_tooltip = function(
	bg_color, bg_color_state, border_color, border_color_state, border_radius
) {
	let ct_i = ui.ct_i()
	let rel_ct_i = ui.rel_ct_i()
	assert(a[ct_i-1] == CMD_POPUP, 'bb_tooltip container must be a popup')
	let i = ui_cmd_begin(CMD_BB_TOOLTIP)
	a[n++] = rel_ct_i
	a[n++] = bg_color ?? 0
	a[n++] = parse_state(bg_color_state)
	a[n++] = border_color ?? 0
	a[n++] = parse_state(border_color_state)
	a[n++] = round((border_radius ?? 0) * 128)
	ui_cmd_end(i)
	return i
}

draw[CMD_BB_TOOLTIP] = function(a, i) {
	let ct_i = i+a[i+BB_TOOLTIP_CT_I]

	let px1 = a[ct_i+PX1+0]
	let py1 = a[ct_i+PX1+1]
	let px2 = a[ct_i+PX2+0]
	let py2 = a[ct_i+PX2+1]
	let x   = a[ct_i+0] - px1
	let y   = a[ct_i+1] - py1
	let w   = a[ct_i+2] + px1 + px2
	let h   = a[ct_i+3] + py1 + py2

	let bg_color           = a[i+1]
	let bg_color_state     = a[i+2]
	let border_color       = a[i+3]
	let border_color_state = a[i+4]
	let r                  = a[i+5] / 128 // border radius

	let side  = a[ct_i+POPUP_SIDE_REAL] & ~POPUP_STRETCH
	let align = a[ct_i+POPUP_ALIGN] & POPUP_ANCHOR_MASK

	let T = POPUP_SIDE_TOP
	let B = POPUP_SIDE_BOTTOM
	let L = POPUP_SIDE_LEFT
	let R = POPUP_SIDE_RIGHT
	let S = POPUP_START
	let E = POPUP_END

	let m = ui.sp2() // margin away from the target's corners.
	let d = ui.sp2() // tooltip's tip base width.

	// find tooltip tip's tip point.
	let [tx1, ty1, tx2, ty2] = ui.popup_target_rect(a, ct_i)
	let tx, ty
	if (side == T && align == S) {
		tx = tx1 + m
		ty = ty1
	} else if (side == L && align == S) {
		tx = tx1
		ty = ty1 + m
	} else if (side == T && align == E) {
		tx = tx2 - m
		ty = ty1
	} else if (side == R && align == S) {
		tx = tx2
		ty = ty1 + m
	} else if (side == B && align == S) {
		tx = tx1 + m
		ty = ty2
	} else if (side == L && align == E) {
		tx = tx1
		ty = ty2 - m
	} else if (side == B && align == E) {
		tx = tx2 - m
		ty = ty2
	} else if (side == R && align == E) {
		tx = tx2
		ty = ty2 - m
	} else if (align == POPUP_CENTER) {
		if (side & POPUP_SIDE_TB) {
			tx = tx1 + (tx2 - tx1) / 2
			ty = side == T ? ty1 : ty2
		} else {
			ty = ty1 + (ty2 - ty1) / 2
			tx = side == L ? tx1 : tx2
		}
	}

	tx += a[ct_i+POPUP_OX+0]
	ty += a[ct_i+POPUP_OX+1]

	// find tooltip tip's base points.
	let bx, by // tip's center point between its two base points.
	let b1x, b1y
	let b2x, b2y
	let x1 = x
	let y1 = y
	let x2 = x1 + w
	let y2 = y1 + h
	if (side & POPUP_SIDE_LR) {
		bx = side == L ? x2 : x1
		by = clamp(ty, y1+r + d/2, y2-r - d/2)
		b1x = bx
		b2x = bx
		b1y = by - d/2
		b2y = by + d/2
	} else {
		by = side == T ? y2 : y1
		bx = clamp(tx, x1+r + d/2, x2-r - d/2)
		b1y = by
		b2y = by
		b1x = bx - d/2
		b2x = bx + d/2
	}

	// align tooltip tip's tip point to its base' center point.
	if (side & POPUP_SIDE_LR) {
		ty = clamp(by, ty1+d, ty2-d)
	} else {
		tx = clamp(bx, tx1+d, tx2-d)
	}

	// in case `m` was too big...
	tx = clamp(tx, tx1, tx2)
	ty = clamp(ty, ty1, ty2)
	if (side == T)
		ty = max(ty, y2)
	else if (side == B)
		ty = min(ty, y1)
	else if (side == L)
		tx = max(tx, x2)
	else if (side == R)
		tx = min(tx, x1)

	if (bg_color) {
		set_bg_color(bg_color, bg_color_state)
		tooltip_path(cx, x, y, x + w, y + h,
			side, tx, ty, b1x, b1y, b2x, b2y, r, d)
		cx.fill()
	}
	if (cur_shadow)
		reset_shadow()
	if (border_color) {
		cx.strokeStyle = color_css(border_color, border_color_state)
		cx.lineCap = 'square'
		tooltip_path(cx, x + .5, y + .5, x + w - .5, y + h - .5,
			side, tx, ty, b1x, b1y, b2x, b2y, r, d)
		cx.stroke()
		cx.lineCap = 'butt'
	}

}

//// POINTER TOOLTIP ---------------------------------------------------------

/*

	ui.pointer_tooltip (text, delay=.2)

	Show `text` under the pointer once the pointer rests for `delay` seconds.
	Call it on every frame while the text applies. Hidden on pointer move.

*/

let pointer_tooltip_mx = null // pointer position at its last move
let pointer_tooltip_my = null
let pointer_tooltip_t0 = 0 // clock() at the pointer's last move
let pointer_tooltip_after = timer(animate) // frame for the end of the delay

ui.pointer_tooltip = function(text, delay) {
	if (ui.mx == null)
		return
	if (ui.mx != pointer_tooltip_mx || ui.my != pointer_tooltip_my) {
		pointer_tooltip_mx = ui.mx
		pointer_tooltip_my = ui.my
		pointer_tooltip_t0 = clock()
	}
	if (!text)
		return
	let wait = pointer_tooltip_t0 + (delay ?? .2) - clock()
	if (wait > 0) {
		pointer_tooltip_after(wait)
		return
	}
	ui.p(ui.sp2(), ui.sp())
	ui.popup('', 'tooltip', 'screen', 'it', '[', 'constrain', null,
		ui.mx, ui.my + ui.em(1.5))
		ui.nohit()
		ui.bb('info', null, 1, 'light', null, ui.sp05())
		ui.text('', text)
	ui.end_popup()
}

//// TOASTER -----------------------------------------------------------------

/*

	ui.toast   (text, kind='error')  add a message; kind: 'error', 'warn', 'info'
	ui.toaster ()                    show the messages; call it on every frame

	Messages are stacked at the bottom-right of the screen. Each message is
	removed after 3 to 10 seconds depending on its length, unless the user
	clicks it, in which case only its close button removes it.

*/

let toasts = [] // [{id, text, kind, expire_time}]; expire_time null: clicked
let toast_id_n = 0 // last message number, for message ids
let toast_after = timer(animate) // frame for the earliest expiry

ui.toast = function(text, kind) {
	toasts.push({
		id: 'toast.' + ++toast_id_n,
		text: text,
		kind: kind ?? 'error',
		expire_time: clock() + clamp(text.length * .07, 3, 10),
	})
	animate()
}

ui.toaster = function() {
	let t = clock()
	let next_expire_time = 1/0
	let j = 0
	for (let toast of toasts) {
		if (ui.button_clicked(toast.id+'.close'))
			continue
		if (toast.expire_time != null && t >= toast.expire_time)
			continue
		if (ui.click && ui.hovers(toast.id))
			toast.expire_time = null
		if (toast.expire_time != null)
			next_expire_time = min(next_expire_time, toast.expire_time)
		toasts[j++] = toast
	}
	toasts.length = j
	toast_after(next_expire_time < 1/0 ? next_expire_time - t : null)
	if (!j)
		return
	ui.m(ui.sp2())
	ui.popup('', 'tooltip', 'screen', 'it', 'c')
		ui.v(0, ui.sp())
		for (let toast of toasts) {
			ui.stack(toast.id)
				ui.shadow('tooltip')
				ui.bb(toast.kind, null, 1, 'light', null, ui.sp1())
				ui.p(ui.sp2())
				ui.h(1, ui.sp())
					ui.text_wrapped(toast.id+'.text', toast.text, 1, 'l', 'c', ui.em(30))
					ui.bare_button(toast.id+'.close', 'x', null, 0, 'r', 't')
				ui.end_h()
			ui.end_stack()
		}
		ui.end_v()
	ui.end_popup()
}

//// BOX SHADOW --------------------------------------------------------------

/*

SHADOW DEFINITIONS

	ui.shadow_def   (theme, name, x, y, blur, h, s, L, a=1, inset=)

DRAWING PHASE

	ui.shadow       (name)   set the box shadow
	ui.reset_shadow ()       clear the drawing shadow

*/

ui.shadow_def = function(theme_name, name, x, y, blur, h, s, L, a, inset) {
	themes[theme_name].shadow[name] = [
		x, y, blur,
		hsl(h, s, L, a), h, s, L, a, inset
	]
}

//             theme    name        x   y  bl  h  s  L  a
// ---------------------------------------------------------------------------
ui.shadow_def('light', 'tooltip' ,  2,  2,  9, 0, 0, 0, 0.26)
ui.shadow_def('light', 'toolbox' ,  1,  1,  4, 0, 0, 0, 0.66)
ui.shadow_def('light', 'input'   ,  1,  1,  2, 0, 0, 0, 0.66)
ui.shadow_def('light', 'menu'    ,  0,  5, 16, 0, 0, 0, 0.20)
ui.shadow_def('light', 'button'  ,  1,  1,  2, 0, 0, 0, 0.66)
ui.shadow_def('light', 'thumb'   ,  0,  0,  2, 0, 0, 0, 0.66)
ui.shadow_def('light', 'modal'   ,  2,  5, 10, 0, 0, 0, 0.53)
ui.shadow_def('light', 'picker'  ,  0,  5, 10, 0, 0, 0, 0.13) // large fuzzy shadow

ui.shadow_def('dark' , 'tooltip' ,  2,  2,  9, 0, 0, 0, 0.26)
ui.shadow_def('dark' , 'toolbox' ,  1,  1,  9, 0, 0, 0, 1.00)
ui.shadow_def('dark' , 'input'   ,  1,  1,  4, 0, 0, 0, 0.66)
ui.shadow_def('dark' , 'menu'    ,  1,  1,  9, 0, 0, 0, 1.00)
ui.shadow_def('dark' , 'button'  ,  1,  1,  4, 0, 0, 0, 0.66)
ui.shadow_def('dark' , 'thumb'   ,  1,  1,  3, 0, 0, 0, 0.66)
ui.shadow_def('dark' , 'modal'   ,  2,  5, 10, 0, 0, 0, 0.53)
ui.shadow_def('dark' , 'picker'  ,  0,  2, 15, 0, 0, 0, 0.80)

//             theme    name            x   y  bl  h  s  L  a     inset
// ---------------------------------------------------------------------------
ui.shadow_def('light', 'button-active', 2,  3,  8, 0, 0, 0, 0.26, true)
ui.shadow_def('dark' , 'button-active', 1,  3,  8, 0, 0, 0, 0.66, true)

const CMD_SHADOW = cmd('shadow')

ui.shadow = function(s) {
	assert(isstr(s))
	let i = ui_cmd_begin(CMD_SHADOW)
	a[n++] = s
	ui_cmd_end(i)
}

const SHADOW_INSET = 8

let cur_shadow

function set_drop_shadow(st) {
	cx.shadowOffsetX = st[0]
	cx.shadowOffsetY = st[1]
	cx.shadowBlur    = st[2]
	cx.shadowColor   = st[3]
}

function set_shadow(s) {
	let st = cur_theme.shadow[s]
	if (!st)
		return reset_shadow()
	assert(!st[SHADOW_INSET], 'inset shadow outside bb: ', s)
	set_drop_shadow(st)
	cur_shadow = st
}

function reset_shadow() {
	cx.shadowBlur    = 0
	cx.shadowOffsetX = 0
	cx.shadowOffsetY = 0
	cur_shadow = null
}

ui.set_shadow = set_shadow
ui.reset_shadow = reset_shadow

draw[CMD_SHADOW] = function(a, i) {
	let s = a[i+0]
	let st = cur_theme.shadow[s]
	if (!st)
		return reset_shadow()
	if (!st[SHADOW_INSET])
		set_drop_shadow(st)
	cur_shadow = st
}

function draw_inset_shadow(st, x, y, w, h, sides, r) {
	let m = st[2] + max(abs(st[0]), abs(st[1])) + 1
	cx.save()
	bg_path(cx, x, y, x + w, y + h, sides, r)
	cx.clip()
	bg_path(cx, x, y, x + w, y + h, sides, r)
	cx.rect(x - m, y - m, w + 2*m, h + 2*m)
	set_drop_shadow(st)
	cx.fillStyle = '#000'
	cx.fill('evenodd')
	cx.restore()
}

//// BACKGROUND & BORDER -----------------------------------------------------

/*

	ui.bb     (bg_color=, bg_color_state=,
	           border_sides=, border_color=, border_color_state=,
	           border_radius=, border_dash=)
	ui.bg     (bg_color=, bg_color_state=)
	ui.border (border_sides=true, border_color=, border_color_state=,
	           border_radius=, border_dash=)

*/

const BORDER_SIDE_T = 1
const BORDER_SIDE_R = 2
const BORDER_SIDE_B = 4
const BORDER_SIDE_L = 8
const BORDER_SIDE_ALL = 15

function parse_border_sides(s) {
	if (!s) // 0, null, undefined
		return 0
	if (s == true || s == 'all') // true, 1, 'all'
		return BORDER_SIDE_ALL
	let b = (
		(s.includes('l') ? BORDER_SIDE_L : 0) |
		(s.includes('r') ? BORDER_SIDE_R : 0) |
		(s.includes('t') ? BORDER_SIDE_T : 0) |
		(s.includes('b') ? BORDER_SIDE_B : 0)
	)
	if (s.startsWith('-')) // exclude: '-b' means all sides except bottom
		b = ~b & BORDER_SIDE_ALL
	return b
}

const BB_CT_I = 0

const CMD_BB = cmd('bb') // border-background

let border_dashes = {
	dots   : [1, 1],
	dashes : [2, 6],
}

ui.bb = function(
	bg_color, bg_color_state,
	border_sides, border_color, border_color_state, border_radius, border_dash
) {
	if (border_dash)
		assert(border_dashes[border_dash], 'invalid border dash ', border_dash)
	let i = ui_cmd_begin(CMD_BB)
	a[n++] = ui.ct_i() - i
	a[n++] = bg_color ?? 0
	a[n++] = parse_state(bg_color_state)
	a[n++] = parse_border_sides(border_sides)
	a[n++] = border_color ?? 0
	a[n++] = parse_state(border_color_state)
	a[n++] = round((border_radius ?? 0) * 128)
	a[n++] = border_dash ?? null
	ui_cmd_end(i)
}
ui.bg = function(bg_color, bg_color_state) {
	return ui.bb(bg_color, bg_color_state)
}
ui.border = function(
	border_sides, border_color, border_color_state, border_radius, border_dash
) {
	return ui.bb(null, null, border_sides ?? true, border_color,
		border_color_state, border_radius, border_dash)
}

let border_paths
{
function T  (cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y1); cx.lineTo(x2, y1) }
function R  (cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y1); cx.lineTo(x2, y2) }
function B  (cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y2); cx.lineTo(x1, y2) }
function L  (cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y2); cx.lineTo(x1, y1) }
function TB (cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y1); cx.lineTo(x2, y1); cx.moveTo(x2, y2); cx.lineTo(x1, y2) }
function RL (cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y1); cx.lineTo(x2, y2); cx.moveTo(x1, y2); cx.lineTo(x1, y1) }
function TR (cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y1); cx.lineTo(x2-r, y1); if (r) cx.arcTo(x2, y1, x2, y1+r, r); cx.lineTo(x2, y2) }
function RB (cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y1); cx.lineTo(x2, y2-r); if (r) cx.arcTo(x2, y2, x2-r, y2, r); cx.lineTo(x1, y2) }
function BL (cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y2); cx.lineTo(x1+r, y2); if (r) cx.arcTo(x1, y2, x1, y2-r, r); cx.lineTo(x1, y1) }
function LT (cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y2); cx.lineTo(x1, y1+r); if (r) cx.arcTo(x1, y1, x1+r, y1, r); cx.lineTo(x2, y1) }
function TRB(cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y1); cx.lineTo(x2-r, y1); if (r) cx.arcTo(x2, y1, x2, y1+r, r); cx.lineTo(x2, y2-r); if (r) cx.arcTo(x2, y2, x2-r, y2, r); cx.lineTo(x1, y2) }
function RBL(cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y1); cx.lineTo(x2, y2-r); if (r) cx.arcTo(x2, y2, x2-r, y2, r); cx.lineTo(x1+r, y2); if (r) cx.arcTo(x1, y2, x1, y2-r, r); cx.lineTo(x1, y1) }
function BLT(cx, x1, y1, x2, y2, r) { cx.moveTo(x2, y2); cx.lineTo(x1+r, y2); if (r) cx.arcTo(x1, y2, x1, y2-r, r); cx.lineTo(x1, y1+r); if (r) cx.arcTo(x1, y1, x1+r, y1, r); cx.lineTo(x2, y1) }
function LTR(cx, x1, y1, x2, y2, r) { cx.moveTo(x1, y2); cx.lineTo(x1, y1+r); if (r) cx.arcTo(x1, y1, x1+r, y1, r); cx.lineTo(x2-r, y1); if (r) cx.arcTo(x2, y1, x2, y1+r, r); cx.lineTo(x2, y2) }

border_paths = [noop, T, R, TR, B, TB, RB, TRB, L, LT, RL, LTR, BL, BLT, RBL]
}

let c2d = CanvasRenderingContext2D.prototype
if (!c2d.roundRect) { // Firefox doesn't have it
	c2d.roundRect = function(x1, y1, w, h, r) {
		let x2 = x1 + w
		let y2 = y1 + h
		r = min(r, round(min(w, h) / 2))
		cx.moveTo(x2-r, y1); if (r) cx.arcTo(x2, y1, x2, y1+r, r)
		cx.lineTo(x2, y2-r); if (r) cx.arcTo(x2, y2, x2-r, y2, r)
		cx.lineTo(x1+r, y2); if (r) cx.arcTo(x1, y2, x1, y2-r, r)
		cx.lineTo(x1, y1+r); if (r) cx.arcTo(x1, y1, x1+r, y1, r)
		cx.closePath()
	}
}

function bg_path(cx, x1, y1, x2, y2, sides, r) {
	cx.beginPath()
	if (sides == BORDER_SIDE_ALL) {
		if (!r)
			cx.rect(x1, y1, x2-x1, y2-y1)
		else
			cx.roundRect(x1, y1, x2-x1, y2-y1, r)
	} else {
		r = min(r, round(min(x2-x1, y2-y1) / 2))
		let rlb = (sides & BORDER_SIDE_L) && (sides & BORDER_SIDE_B) && r || 0
		let rlt = (sides & BORDER_SIDE_L) && (sides & BORDER_SIDE_T) && r || 0
		let rrt = (sides & BORDER_SIDE_R) && (sides & BORDER_SIDE_T) && r || 0
		let rrb = (sides & BORDER_SIDE_R) && (sides & BORDER_SIDE_B) && r || 0
		cx.moveTo(x1, y2-rlb);
		cx.lineTo(x1, y1+rlt); if (rlt) cx.arcTo(x1, y1, x1+rlt, y1, rlt);
		cx.lineTo(x2-rrt, y1); if (rrt) cx.arcTo(x2, y1, x2, y1+rrt, rrt);
		cx.lineTo(x2, y2-rrb); if (rrb) cx.arcTo(x2, y2, x2-rrb, y2, rrb);
		cx.lineTo(x1+rlb, y2); if (rlb) cx.arcTo(x1, y2, x1, y2-rlb, rlb);
	}
}

function border_path(cx, x1, y1, x2, y2, sides, r) {
	cx.beginPath()
	if (sides == BORDER_SIDE_ALL)
		if (!r)
			cx.rect(x1, y1, x2-x1, y2-y1)
		else
			cx.roundRect(x1, y1, x2-x1, y2-y1, r)
	else {
		r = min(r, round(min(x2-x1, y2-y1) / 2))
		border_paths[sides](cx, x1, y1, x2, y2, r)
	}
}

draw[CMD_BB] = function(a, i) {
	let ct_i = i+a[i+BB_CT_I]

	let px1 = a[ct_i+PX1+0]
	let py1 = a[ct_i+PX1+1]
	let px2 = a[ct_i+PX2+0]
	let py2 = a[ct_i+PX2+1]

	let x = a[ct_i+0] - px1
	let y = a[ct_i+1] - py1
	let w = a[ct_i+2] + px1 + px2
	let h = a[ct_i+3] + py1 + py2

	let bg_color           = a[i+1]
	let bg_color_state     = a[i+2]
	let border_sides       = a[i+3]
	let border_color       = a[i+4]
	let border_color_state = a[i+5]
	let border_radius      = a[i+6] / 128
	let border_dash        = a[i+7]

	if (bg_color) {
		set_bg_color(bg_color, bg_color_state)
		bg_path(cx, x, y, x + w, y + h, border_sides, border_radius)
		cx.fill()
		if (cur_shadow?.[SHADOW_INSET])
			draw_inset_shadow(cur_shadow, x, y, w, h, border_sides, border_radius)
	}
	if (cur_shadow)
		reset_shadow()
	if (border_sides && border_color) {
		cx.strokeStyle = color_css(border_color, border_color_state)
		cx.lineCap = 'square'
		border_path(cx, x+.5, y+.5, x+w-.5, y+h-.5, border_sides, border_radius)
		if (border_dash)
			cx.setLineDash(border_dashes[border_dash])
		cx.stroke()
		cx.lineCap = 'butt'
		if (border_dash)
			cx.setLineDash(empty_array)
	}
}

hittest[CMD_BB] = function(a, i) {
	let bg_color = a[i+1]
	if (!bg_color)
		return
	let ct_i = i+a[i+BB_CT_I]
	if (hit_box(a, ct_i)) {
		return true
	}
}

//// FOCUS RING --------------------------------------------------------------

//	draw focus ring as an overlay popup if id is keyboard-focused.
ui.focus_ring = function(id) {
	if (!ui.focused_by_key)
		return
	if (id && !ui.focused(id))
		return
	ui.m(-2)
	ui.popup('', 'overlay', null, 'ics', 's')
		ui.bb(null, null, 1, 'max')
	ui.end_popup()
}

//// TEXT PROPERTIES ---------------------------------------------------------

/*

FONT DEFINITIONS

	ui.load_font         (name, url, desc=)  load a font
	ui.font_alias        (alias, name)       alias a loaded font

USER API, affects only the next ui.text() call.

	ui.color             (color=, color_state=)
	ui.repeat_color      ()         set the last ui.color() again

	ui.font              (font=)    set the next text font

	ui.font_weight       (weight=)  set the next text font weight
	ui.bold              ()         use bold text
	ui.nobold            ()         use normal text weight
	ui.font_style        (style=)   'normal' or 'italic' for the next text

	ui.font_size         (size=1)   set the next text font size
	ui.default_font_size (size=1)   set font size if unset
	ui.xsmall            ()         use extra small text
	ui.small             ()         use small text
	ui.smaller           ()         use smaller text
	ui.large             ()         use large text
	ui.xlarge            ()         use extra large text

	ui.line_gap          (gap=0.5)  set spacing between text lines

*/

ui.font_size_normal = 13
ui.default_font  = 'Arial'

let text_flags = 0
let text_color, text_color_state
let text_font, text_font_size, text_font_weight, text_font_style, text_line_gap

function text_flags_check() {
	assert(!text_flags, 'text property set with no ui.text() after it')
}

ui.color = function(s, state) {
	text_color = s
	text_color_state = parse_state(state)
	text_flags &= ~(TEXT_COLOR | TEXT_COLOR_STATE)
	if (s && s != 'text')
		text_flags |= TEXT_COLOR
	if (state)
		text_flags |= TEXT_COLOR_STATE
}

// hack to set the text color again for anothe rui.text() call when you don't
// know the actual color set last time.
ui.repeat_color = function() {
	if (text_color && text_color != 'text')
		text_flags |= TEXT_COLOR
	if (text_color_state)
		text_flags |= TEXT_COLOR_STATE
}

// ui.font() looks this up first; a name that's not in here is used as-is.
let font_aliases = obj()

ui.font_alias = function(alias, font) {
	font_aliases[alias] = font
}

ui.font = function(s) {
	s = font_aliases[s] ?? s
	text_font = s
	text_flags &= ~TEXT_FONT
	if (s && s != default_font)
		text_flags |= TEXT_FONT
}

let font_size_normal // set in reset_screen()

ui.font_size = function(x) {
	text_font_size = font_size_normal * x
	text_flags &= ~TEXT_FONT_SIZE
	if (x != null && x != 1)
		text_flags |= TEXT_FONT_SIZE
}
ui.default_font_size = function(x) {
	if (text_font_size != null) return
	ui.font_size(x)
}

ui.xsmall  = function() { ui.font_size(.72   ) }
ui.small   = function() { ui.font_size(.8125 ) }
ui.smaller = function() { ui.font_size(.875  ) }
ui.large   = function() { ui.font_size(1.125 ) }
ui.xlarge  = function() { ui.font_size(1.5   ) }

ui.font_weight = function(s) {
	text_font_weight = s
	text_flags &= ~TEXT_FONT_WEIGHT
	if (s && s != 'normal')
		text_flags |= TEXT_FONT_WEIGHT
}
ui.bold   = function() { ui.font_weight('bold') }
ui.nobold = function() { ui.font_weight('normal') }

ui.font_style = function(s) {
	text_font_style = s
	text_flags &= ~TEXT_FONT_STYLE
	if (s && s != 'normal')
		text_flags |= TEXT_FONT_STYLE
}

ui.line_gap = function(s) {
	text_line_gap = s
	text_flags &= ~TEXT_LINE_GAP
	if (s != null && s != 0.5)
		text_flags |= TEXT_LINE_GAP
}

let default_font
let default_font_str
let last_font_str

let cur_color, cur_color_state, cur_font, cur_font_size, cur_font_weight
let cur_font_style, cur_line_gap

function read_text_args(a, i, flags) {
	let arg_i = i+TEXT_ARGS_I
	cur_color       = flags & TEXT_COLOR       ? a[arg_i++] : 'text'
	cur_color_state = flags & TEXT_COLOR_STATE ? a[arg_i++] : null
	cur_font        = flags & TEXT_FONT        ? a[arg_i++] : default_font
	cur_font_size   = flags & TEXT_FONT_SIZE   ? a[arg_i++] : font_size_normal
	cur_font_weight = flags & TEXT_FONT_WEIGHT ? a[arg_i++] : 'normal'
	cur_font_style  = flags & TEXT_FONT_STYLE  ? a[arg_i++] : 'normal'
	cur_line_gap    = flags & TEXT_LINE_GAP    ? a[arg_i++] : 0.5
	return arg_i
}

function set_text_font() {
	let s = cur_font_style + ' ' + cur_font_weight
		+ ' ' + cur_font_size + 'px ' + cur_font
	if (s == last_font_str) return
	last_font_str = s
	cx.font = s
}

function reset_text_font() {
	if (last_font_str == default_font_str) return
	last_font_str = default_font_str
	cx.font = default_font_str
}

//// INPUT VALUE -------------------------------------------------------------

/*

USER API

	ui.value             (id) -> v | undefined  valid value or keep_valid fallback
	ui.input_value       (id) -> v | undefined   current value, valid or not
	ui.interaction_value (id) -> v | undefined   user input this pass

SAVED INPUTS DEFINITIONS

	ui.saved_value_def        (id, default, field)  define a saved value
	ui.saved_value            (id) -> v | undefined  read the accepted value
	ui.set_saved_value        (id, v) -> valid?     attempt to save a value
	ui.saved_value_validation (id) -> out          latest validation results

WIDGET API

	ui.input_field           (id) -> field | undefined
	ui.set_interaction_value (id, state, v)
	ui.set_value             (id, state, v=, field=)

INVARIANTS

- there are 5 sources of values for an input:
	- caller: value arg to input widget, validated when it or the field changes.
	- saved: value from saved_state (saved inputs only), validated on load.
	- current interaction: returned over the caller value, validated on change.
	- past interaction: kept in input, returned when caller value is undefined.
	- default: from saved_value_def, or null.
- ui.value() returns undefined when invalid, or the last valid value when
  field.keep_valid is true.
- ui.interaction_value() gives the value from current interaction, valid or not,
  or undefined when not interacted in this build pass, so it's an edge event.
- reading the value runs the input's update callback. this gives updated
  interaction value but can't give a caller's value supplied later. so when
  the caller owns the value, readers must get it from the owner too!
- DOM text handlers validate browser edits between frames.
- saved values have their own validator and result independent of the input.
- the code saves only valid values to saved state.
- inputs keep invalid edits even when app code updates the saved value.
- input keeps s.revert_value to revert on Escape. dropdown inputs set it when
  the picker opens.

*/

// returns what the input holds, including invalid edits.
ui.input_value = function(id, s = ui.state_of(id)) {
	if (s?.interaction_value !== undefined)
		return s.interaction_value
	else
		return s?.input_value
}

ui.value = function(id) {
	let s = ui.state_of(id)
	return s?.validation?.failed
		? s.field.keep_valid ? s.last_valid_value : undefined
		: ui.input_value(id, s)
}

ui.interaction_value = function(id) {
	return ui.state_of(id, 'interaction_value')
}

// validate input value if changed and and save it if valid.
function set_interaction_value(id, s, value) {
	s.interaction_value = value
	if (value !== undefined && s.field) {
		if (value !== s.input_value)
			s.field.validator.validate(value, s.validation)
		if (s.field.keep_valid && !s.validation.failed)
			s.last_valid_value = value
		if (saved_values.has(id))
			ui.set_saved_value(id, value)
	}
}
ui.set_interaction_value = set_interaction_value

function set_value(id, s, value, field) {
	let value0 = s.input_value
	let saved_value = saved_values.get(id)
	if (saved_value) {
		assert(!field || field == saved_value.field,
			'saved value has a different field: ', id)
		field = saved_value.field
	}
	let is_input = s.interaction_value !== undefined
	if (is_input) {
		value = s.interaction_value
	} else {
		if (saved_value) {
			value = s.validation?.failed && value0 !== undefined
				? value0 : saved_value.value
		} else if (value === undefined || field?.keep_valid
				&& field == s.field && s.validation.failed
				&& value === s.last_valid_value) {
			value = value0 ?? null
		}
		if (value !== value0)
			s.revert_value = value
	}
	s.input_value = value
	let field0 = s.field
	s.field = field // input's field, or nothing
	if (field) {
		if (field != field0) { // field changed: remake validator's output object.
			s.validation = field.validator.create_output()
			s.last_valid_value = undefined
		}
		if (field != field0 || !is_input && value !== value0)
			field.validator.validate(value, s.validation)
		if (field.keep_valid && !s.validation.failed)
			s.last_valid_value = value
	}
	return value
}
ui.set_value = set_value

function copy_input_value(field, v) {
	if (v != null)
		copy_to_clipboard(field ? field.to_input(v) : String(v))
}

/// saved values

let saved_values = map() // {id -> {default_value, field, validation, value}}

ui.saved_value_def = function(id, default_value, field) {
	assert(!saved_values.has(id), 'saved value already defined: ', id)
	assert(field, 'saved value field required: ', id)
	let saved_value = {
		default_value: default_value,
		field: field,
		validation: field.validator.create_output(),
		value: undefined,
	}
	saved_values.set(id, saved_value)
	load_saved_value(id, saved_value)
}

function load_saved_value(id, saved_value) {
	let value = ui.saved_state[id]?.value
	if (value === undefined)
		value = saved_value.default_value
	let out = saved_value.validation // output for the loaded value
	let is_valid = saved_value.field.validator.validate(value, out)
	saved_value.value = is_valid ? out.value : undefined
}

ui.saved_value = function(id) {
	ui.state_of(id)
	let saved_value = saved_values.get(id)
	assert(saved_value, 'saved value not defined: ', id)
	return saved_value.value
}

ui.saved_value_validation = function(id) {
	ui.state_of(id)
	let saved_value = saved_values.get(id)
	assert(saved_value, 'saved value not defined: ', id)
	return saved_value.validation
}

ui.set_saved_value = function(id, value) {
	let saved_value = saved_values.get(id)
	assert(saved_value, 'saved value not defined: ', id)
	let out = saved_value.validation // output for the attempted value
	let is_valid = saved_value.field.validator.validate(value, out)
	if (is_valid) {
		saved_value.value = out.value
		ui.save_state(id, 'value', out.value)
	}
	return is_valid
}

function input_field(id) {
	return saved_values.get(id)?.field ?? ui.state_of(id, 'field')
}
ui.input_field = input_field

//// TEXT BOX ----------------------------------------------------------------

/*

TEXT BOXES

	ui.text          (id, v=, fr=1, align='l', valign='c', max_w=-1, wrap=, field=, readonly=)
	ui.text_editable (id, v=, fr=1, align='l', valign='c', max_w=-1, field=, readonly=)
	ui.text_lines    (id, v=, fr=1, align='l', valign='c', max_w=-1)
	ui.text_wrapped  (id, v=, fr=1, align='l', valign='c', max_w=-1)

	ui.heading (size, s=, align='l')  draw a heading
	ui.h1      (s=, align='l')        draw a level 1 heading
	ui.h2      (s=, align='l')        draw a level 2 heading

TEXT STATE

	ui.mark_text      (i1, i2, bg=)  put a bg behind [i1,i2) of the next text
	ui.select_text    (id, i, len)   place the caret in an editable text
	ui.text_selection (id, from_end=, wanted=) -> [i, len]

TEXT HELPERS

	ui.measure_text   (s) -> {w:, asc:, dsc:, {actual|font}BoundingBox{Ascent|Descent|Left|Right}:, }
	ui.line_h         () -> h    height of a line of text in the normal font

*/

const TEXT_ASC        = BOX_ARGS+0
const TEXT_DSC        = BOX_ARGS+1
const TEXT_X          = BOX_ARGS+2
const TEXT_W          = BOX_ARGS+3
const TEXT_H          = BOX_ARGS+4
const TEXT_ID         = BOX_ARGS+5
const TEXT_S          = BOX_ARGS+6
const TEXT_FLAGS      = BOX_ARGS+7
const TEXT_ARGS_I     = BOX_ARGS+8

// TEXT_FLAGS BITS
const TEXT_WRAP_LINE      = 2**0
const TEXT_WRAP_WORD      = 2**1
const TEXT_EDITABLE       = 2**2
const TEXT_FOCUSED        = 2**3
const TEXT_FOCUSED_BY_KEY = 2**4
const TEXT_MARKED         = 2**5
const TEXT_READONLY       = 2**6
const TEXT_ALIGN_RIGHT    = 2**7
const TEXT_ALIGN_CENTER   = 2**8
const TEXT_COLOR          = 2**9
const TEXT_COLOR_STATE    = 2**10
const TEXT_FONT           = 2**11
const TEXT_FONT_SIZE      = 2**12
const TEXT_FONT_WEIGHT    = 2**13
const TEXT_LINE_GAP       = 2**14
const TEXT_CLIPPED        = 2**15
const TEXT_FONT_STYLE     = 2**16

const TEXT_FONT_FLAGS = TEXT_FONT | TEXT_FONT_SIZE | TEXT_FONT_WEIGHT
	| TEXT_FONT_STYLE

const CMD_TEXT = cmd('text')
id_i[CMD_TEXT] = TEXT_ID

// draw a background behind [i1, i2) of the next text, to show a match or a
// selection. bg defaults to the `search` background style.
let mark_i1, mark_i2, mark_bg
ui.mark_text = function(i1, i2, bg) {
	mark_i1 = i1
	mark_i2 = i2
	mark_bg = bg
	text_flags &= ~TEXT_MARKED
	if (i1 != null && i2 > i1)
		text_flags |= TEXT_MARKED
}

function editable_text_update(id, s) {
	s.interaction_value = undefined
}

// max_w : clip text beyond max_w. makes sense when w is not given.
// ui.min_wh(w, h): fixate box w/h, clip text beyond it; default is measured
// text w/h.
// so by default text has dynamic w, and you can first cap it then fixate it.
ui.text = function(
	id, value, fr, align, valign, max_w, wrap, field, readonly
) {
	let text
	if (field) { // editable
		let s = ui.state(id, editable_text_update)
		s.text_id = id // id of the text box
		ui.focusable(id)
		let value0 = s.input_value
		let field0 = s.field
		value = set_value(id, s, repl(value, '', null), field)
		if (s.text === undefined || s.interaction_value === undefined
				&& (value !== value0 || field != field0))
			s.text = value == null ? '' : field.to_input(value)
		text = s.text
	} else {
		text = String(value ?? '')
	}
	wrap = wrap == 'line' ? TEXT_WRAP_LINE : wrap == 'word' ? TEXT_WRAP_WORD : 0
	if (wrap == TEXT_WRAP_LINE) {
		if (text.includes('\n'))
			text = text.split('\n')
	} else if (wrap == TEXT_WRAP_WORD) {
		ui.state(id)
		text = word_wrapper(id, text)
	}
	let box_align = parse_text_align(align ?? 'l')
	let text_align = 0
	if (box_align == 'sr') {
		box_align = 's'
		text_align = TEXT_ALIGN_RIGHT
	} else if (box_align == 'sc') {
		box_align = 's'
		text_align = TEXT_ALIGN_CENTER
	} else {
		if (box_align == ALIGN_END)
			text_align = TEXT_ALIGN_RIGHT
		else if (box_align == ALIGN_CENTER)
			text_align = TEXT_ALIGN_CENTER
	}
	next_min_w ??= -1 // -1=auto
	next_min_h ??= -1 // -1=auto
	let i = ui_cmd_box_begin(CMD_TEXT, fr ?? 1, box_align, valign ?? 'c')
	a[n++] = 0 // ascent
	a[n++] = 0 // descent
	a[n++] = 0 // text_x
	a[n++] = max_w ?? -1 // -1=inf
	a[n++] = 0 // text_h
	a[n++] = id
	a[n++] = text
	a[n++] = wrap // flags
		| text_align
		| (field ? TEXT_EDITABLE : 0)
		| ((readonly ?? field?.readonly) ? TEXT_READONLY : 0)
		| (ui.focused(id) ? TEXT_FOCUSED : 0)
		| (ui.focused(id) && ui.focused_by_key ? TEXT_FOCUSED_BY_KEY : 0)
		| text_flags
	if (text_flags & TEXT_COLOR)
		a[n++] = text_color
	if (text_flags & TEXT_COLOR_STATE)
		a[n++] = text_color_state
	if (text_flags & TEXT_FONT)
		a[n++] = text_font
	if (text_flags & TEXT_FONT_SIZE)
		a[n++] = text_font_size
	if (text_flags & TEXT_FONT_WEIGHT)
		a[n++] = text_font_weight
	if (text_flags & TEXT_FONT_STYLE)
		a[n++] = text_font_style
	if (text_flags & TEXT_LINE_GAP)
		a[n++] = text_line_gap
	if (field)
		a[n++] = field.input_type
	if (text_flags & TEXT_MARKED) {
		a[n++] = mark_i1
		a[n++] = mark_i2
		a[n++] = mark_bg ?? 'search'
	}
	ui_cmd_box_end(i)
	if (field && ui.focused(id))
		ui.measure_viewport(id+'.viewport')
	text_flags = 0
	text_font_size = null

	return field ? ui.value(id) : text
}
ui.text_editable = function(
	id, value, fr, align, valign, max_w, field, readonly
) {
	field ??= input_field(id) ?? ui.create_field()
	return ui.text(id, value, fr, align, valign, max_w, null, field, readonly)
}
ui.text_lines = function(id, s, fr, align, valign, max_w) {
	return ui.text(id, s, fr, align, valign, max_w, 'line')
}
ui.text_wrapped = function(id, s, fr, align, valign, max_w) {
	return ui.text(id, s, fr, align, valign, max_w, 'word')
}
ui.heading = function(font_size, s, align) {
	ui.font_size(font_size)
	ui.bold()
	ui.color('heading')
	ui.text('', s, 0, align)
}
ui.h1 = (s, align) => ui.heading(2.00, s, align)
ui.h2 = (s, align) => ui.heading(1.75, s, align)

function see(m) {
	let t = {}
	for (let k in m)
		if (typeof(m[k]) != 'function')
			t[k] = m[k]
	return t
}

let measure_text; {
let tm = map()
measure_text = function(s) {
	let fm = tm.get(cx.font)
	if (!fm) { fm = map(); tm.set(cx.font, fm) }
	let m = fm.get(s)
	if (!m) {
		// metrics depend on the baseline, which draw code may have changed;
		// the cache holds them for the alphabetic baseline that layout uses.
		let baseline0 = cx.textBaseline
		cx.textBaseline = 'alphabetic'
		m = cx.measureText(s)
		cx.textBaseline = baseline0
		fm.set(s, m)
		if (m.fontBoundingBoxAscent == null) { // Firefox < 116
			m.fontBoundingBoxAscent  = 1.3 * m.actualBoundingBoxAscent
			m.fontBoundingBoxDescent = 1.3 * m.actualBoundingBoxDescent
		}
	}
	m._build_no = build_no
	return m
}
ui.measure_text = measure_text

ui.line_h = function() {
	let m = measure_text('')
	return ceil(m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)
}

runevery(60 * 2, function() {
	let n = 0
	for (let fm of tm.values()) {
		for (let [s, m] of fm) {
			if (build_no - m._build_no > 60 * 60 * 4) {
				fm.delete(s)
				n++
			}
		}
	}
	if (n)
		debug('gc text measure ', n)
})

document.fonts.addEventListener('loadingdone', function(ev) {

	// page was already rendered with missing fonts even though we preloaded all fonts.
	for (let font of ev.target) {
		let suffix = ' '+font.family
		for (let [font_spec, fm] of tm) {
			if (font_spec.endsWith(suffix))
				tm.delete(font_spec)
		}
	}

	// this is needed for when the debugger is open in Chrome and Firefox,
	// whether you preload fonts or not.
	animate()
})

}

function create_word_wrapper() {

	let s
	let words  = [] // [word1,...]
	let widths = [] // [w1,...]
	let lines  = [] // [line1_i,line1_w,...]
	let sp_w // width of a single space character.
	let ww = {lines: lines, words: words, widths: widths}

	ww.set_text = function(s1) {
		s1 = s1.trim()
		if (s1 == s)
			return
		ww.clear()
		s = s1
	}

	// skip spaces, advancing i1 to the first non-space char and i2
	// to first space char after that, or to 1/0 if no space char was found.
	let i1
	function skip_spaces(s) {
		while (1) {
			let i3 = s.indexOf(' ' , i1); if (i3 == i1) { i1++; continue; }
			let i4 = s.indexOf('\n', i1); if (i4 == i1) { i1++; continue; }
			let i5 = s.indexOf('\r', i1); if (i5 == i1) { i1++; continue; }
			let i6 = s.indexOf('\t', i1); if (i6 == i1) { i1++; continue; }
			return min(
				i3 == -1 ? 1/0 : i3,
				i4 == -1 ? 1/0 : i4,
				i5 == -1 ? 1/0 : i5,
				i6 == -1 ? 1/0 : i6,
			)
		}
	}
	let last_font
	ww.measure = function() {
		if (cx.font == last_font)
			return
		last_font = cx.font
		let m = measure_text(' ')
		sp_w = m.width
		ww.sp_w = sp_w
		ww.asc = m.fontBoundingBoxAscent
		ww.dsc = m.fontBoundingBoxDescent
		if (!s) {
			ww.w = 0
			ww.h = ceil(ww.asc + ww.dsc)
			return
		}
		i1 = 0
		while (i1 < 1/0) {
			let i2 = skip_spaces(s)
			let word = s.substring(i1, i2)
			words.push(word)
			i1 = i2
		}
		ww.min_w = 0
		ww.line_w = (words.length - 1) * sp_w // width of the text on one line
		for (let s of words) {
			let m = measure_text(s)
			widths.push(m.width)
			ww.min_w = max(ww.min_w, m.width)
			ww.line_w += m.width
		}
	}

	let last_ct_w, last_line_gap
	ww.wrap = function(ct_w, gap) {
		if (!s)
			return
		if (ct_w == last_ct_w && gap == last_line_gap)
			return
		last_ct_w = ct_w
		last_line_gap = gap
		lines.length = 0
		let line_w = 0
		let max_line_w = 0
		let line_i = 0
		let sep_w = 0
		for (let i = 0, n = widths.length; i <= n; i++) {
			let w = i < n ? widths[i] : 0
			if (i == n || (i > line_i && ceil(line_w + sep_w + w) > ct_w)) {
				line_w = ceil(line_w)
				max_line_w = max(max_line_w, line_w)
				lines.push(line_i)
				lines.push(line_w)
				line_w = 0
				sep_w = 0
				line_i = i
			}
			line_w += sep_w + w
			sep_w = sp_w
		}
		let line_count = lines.length / 2
		ww.w = ceil(max_line_w)
		ww.h = line_count * ceil(ww.asc + ww.dsc)
			+ (line_count-1) * round(gap)
	}

	ww.clear = function() {
		s = null
		words .length = 0
		widths.length = 0
		lines .length = 0
		last_font = null
		last_ct_w = null
		last_line_gap = null
	}

	return ww
}

function word_wrapper(id, text) {
	let s = ui.state(id)
	let ww = s.ww
	if (!ww) {
		ww = create_word_wrapper()
		s.ww = ww
	}
	ww.set_text(text)
	return ww
}

measure[CMD_TEXT] = function(a, i, axis) {
	let flags = a[i+TEXT_FLAGS]
	if (axis == 0) {
		let arg_i = read_text_args(a, i, flags)
		let input_type = flags & TEXT_EDITABLE ? a[arg_i] : null
		if (flags & TEXT_FONT_FLAGS)
			set_text_font()
		if (flags & TEXT_WRAP_WORD) {
			// word-wrapping is the reason for splitting the layouting algorithm
			// into interlaced per-axis measuring and positioning phases.
			let ww = a[i+TEXT_S]
			ww.measure()
			let w = a[i+0]
			let max_w = a[i+TEXT_W]
			if (w == -1)
				w = max_w != -1 ? ceil(ww.line_w) : ww.min_w
			if (max_w != -1)
				w = min(max_w, w)
			a[i+2] = w // min_w = w
			a[i+TEXT_ASC] = round(ww.asc)
			a[i+TEXT_DSC] = round(ww.dsc)
		} else {
			// measure everything once on the x-axis phase.
			let s = a[i+TEXT_S]
			let asc
			let dsc
			let text_w
			let text_h
			if (isstr(s)) { // single-line
				let is_password = input_type == 'password'
				let m = measure_text(is_password ? '\u{2022}' : s)
				asc = m.fontBoundingBoxAscent
				dsc = m.fontBoundingBoxDescent
				text_w = ceil(is_password ? m.width * s.length : m.width)
				text_h = ceil(asc+dsc)
			} else { // multi-line, pre-wrapped
				text_w = 0
				text_h = 0
				for (let ss of s) {
					let m = measure_text(ss)
					asc = m.fontBoundingBoxAscent
					dsc = m.fontBoundingBoxDescent
					text_w = max(text_w, ceil(m.width))
					text_h += ceil(asc+dsc)
				}
				text_h += (s.length-1) * round(cur_line_gap * cur_font_size)
			}
			let w = a[i+0]
			let h = a[i+1]
			let max_w = a[i+TEXT_W]
			if (h == -1) h = text_h
			if (w == -1) w = text_w
			if (max_w != -1)
				w = min(max_w, w)
			a[i+2] = w // min_w = w
			a[i+3] = h // min_h = h
			a[i+TEXT_ASC] = round(asc)
			a[i+TEXT_DSC] = round(dsc)
			a[i+TEXT_W] = text_w + spacings(a, i, 0)
			a[i+TEXT_H] = text_h + spacings(a, i, 1)
		}
		if (flags & TEXT_FONT_FLAGS)
			reset_text_font()
	} else if (flags & TEXT_WRAP_WORD) {
		let ww = a[i+TEXT_S]
		let h = a[i+1]
		if (h == -1)
			h = ww.h
		a[i+3] = h // min_h = h
		a[i+TEXT_H] = ww.h + spacings(a, i, 1)
	}
	a[i+2+axis] += spacings(a, i, axis)
	let w = a[i+2+axis]
	add_ct_min_wh(a, axis, w)
}

position[CMD_TEXT] = function(a, i, axis, sx, sw) {
	if (axis == 0) {
		let flags = a[i+TEXT_FLAGS]
		if (flags & TEXT_WRAP_WORD) {
			read_text_args(a, i, flags)
			let ww = a[i+TEXT_S]
			let max_w = a[i+TEXT_W]
			let wrap_w = sw - spacings(a, i, 0)
			if (max_w != -1)
				wrap_w = min(wrap_w, max_w)
			ww.wrap(wrap_w, cur_line_gap * cur_font_size)
			a[i+2] = ww.w + spacings(a, i, 0)
		} else {
			a[i+2] = a[i+TEXT_W] // we're positioning text_w, not w!
		}
		a[i+TEXT_FLAGS] = flags | (a[i+2] > sw ? TEXT_CLIPPED : 0)
		// store the segment we might have to clip the text to.
		a[i+TEXT_X] = sx + a[i+MX1] + a[i+PX1]
		a[i+TEXT_W] = sw - spacings(a, i, 0)
	} else {
		a[i+3] = a[i+TEXT_H] // we're positioning text_h, not h!
	}
	let x = inner_x(a, i, axis, align_x(a, i, axis, sx, sw))
	let w = inner_w(a, i, axis, align_w(a, i, axis, sw))
	a[i+0+axis] = x
	a[i+2+axis] = w
}
is_flex_child[CMD_TEXT] = true

translate[CMD_TEXT] = function(a, i, dx, dy) {
	a[i+0] += dx
	a[i+1] += dy
	a[i+TEXT_X] += dx
}

let prev_drawn_focused_input
let drawn_focused_input
let drawn_focused_by_key

/// selecting text -----------------------------------------------------------

// A selection is (i, len): i is both caret position and selection anchor:
// i >= 0 from the left, i < 0 from the right; -1 is 1 char past the last char.
// len runs from i to the right: 0 = empty selection; 1/0 = select all.

// request to place the caret. takes effect on the next frame.
function set_text_selection(s, i, len) {
	s.sel_i = i
	s.sel_len = len
	s.sel_pending = true
}

ui.select_text = function(id, i, len) {
	set_text_selection(ui.state(id), i, len)
}

function text_selection(s, n, from_end) {
	let a = s.anchor ?? 0 // the end it was made from
	let c = s.caret  ?? 0 // the end it was dragged to
	let i1 = min(a, c)
	let i2 = max(a, c)
	return [(i1 != i2 ? c < a : from_end) ? i1 - n - 1 : i1, i2 - i1]
}

ui.text_selection = function(id, from_end, wanted) {
	let s = ui.state_of(id)
	if (!s)
		return [from_end ? -1 : 0, 0]
	// pass the range through a text too short for it without shortening it.
	if (wanted && s.sel_i != null)
		return [s.sel_i, s.sel_len]
	return text_selection(s, (s.text ?? '').length, from_end)
}

function forget_selection(s) {
	s.sel_i = null
	s.sel_len = null
	s.sel_pending = false
}

// ctrl+A means select-all, including on a future text of a different length,
// so make ui.text_selection(wanted) infinite length. the browser selects the
// text itself, and the selectionchange that fires after this must not be taken
// for a user event, so record the pair read_input_sel() will report for it.
function remember_select_all(input) {
	let s = ui.state_of(input._ui_id)
	if (!s) return
	s.sel_i = 0
	s.sel_len = 1/0
	s.sel_pending = false
	s.anchor = 0
	s.caret = input.value.length
}

function apply_select_text(input) {
	let s = ui.state_of(input._ui_id)
	if (!s?.sel_pending)
		return
	s.sel_pending = false
	let n = input.value.length
	let i = s.sel_i
	// -1 is past the last char, so the count from the right is off by one.
	let i1 = clamp(i >= 0 ? i : n + i + 1, 0, n)
	let i2 = clamp(i1 + (s.sel_len ?? 0), i1, n)
	// a negative i counts from the right, which is the end the selection was
	// dragged towards, which is where the caret goes.
	let backward = i >= 0
	input.setSelectionRange(i1, i2, backward ? 'backward' : 'forward')
	read_input_sel(s, input)
}

/// input DOM elements -------------------------------------------------------

function clip_dom_element(el, x, y, w, h, viewport) {
	let clip_l = viewport ? max(0, viewport.x - x) / screen_dpr : 0
	let clip_t = viewport ? max(0, viewport.y - y) / screen_dpr : 0
	let clip_r = viewport ? max(0, x + w - viewport.x - viewport.w) / screen_dpr : 0
	let clip_b = viewport ? max(0, y + h - viewport.y - viewport.h) / screen_dpr : 0
	if (
		el._ui_clip_l != clip_l ||
		el._ui_clip_t != clip_t ||
		el._ui_clip_r != clip_r ||
		el._ui_clip_b != clip_b
	) {
		el.style.clipPath = clip_l || clip_t || clip_r || clip_b
			? 'inset('
				+clip_t+'px '
				+clip_r+'px '
				+clip_b+'px '
				+clip_l+'px)'
			: 'none'
		el._ui_clip_l = clip_l
		el._ui_clip_t = clip_t
		el._ui_clip_r = clip_r
		el._ui_clip_b = clip_b
	}
}

// move the DOM focus to where the frame put it:
// 1) same input focused (do nothing)
// 2) diff input focused by key (focus it, and select all of it by default)
// 3) diff input focused by click (do nothing: the click placed the caret)
// 4) no input focused (focus back the canvas).
function sync_dom_focus() {
	let input = drawn_focused_input
	let input0 = prev_drawn_focused_input
	prev_drawn_focused_input = input
	if (input) {
		if (document.activeElement != input)
			input.focus({preventScroll: true})
		if (input != input0 && drawn_focused_by_key) {
			let s = ui.state_of(input._ui_id)
			if (!input._ui_ss_ids && !s.sel_pending)
				set_text_selection(s, 0, 1/0)
		}
	} else if (input != input0 && document.activeElement == input0) {
		canvas.focus()
	}
}

// give the focused input the selection asked for. can be asked for on any
// frame, not only when the focus moves.
function sync_dom_selection() {
	let input = drawn_focused_input
	if (!input || input._ui_ss_ids)
		return
	if (ui.keydown('a') && ui.keypressed('ctrl'))
		remember_select_all(input)
	apply_select_text(input)
}

function input_free(s, id) {
	let input = s.input
	// canvas.focus() below blurs the input: don't report that blur back.
	input.removeEventListener('blur',
		input._ui_ss_ids ? remote_input_blur : input_blur)
	if (input == prev_drawn_focused_input) {
		prev_drawn_focused_input = null
		canvas.focus()
	}
	input.remove()
}

function input_focus(ev) {
	ui.focus(this._ui_id)
	animate()
}

function input_blur(ev) {
	// deactivating the window blurs the input, but focus didn't move.
	if (!document.hasFocus())
		return
	if (ui.focused_id == this._ui_id && !screen.contains(ev.relatedTarget))
		ui.focus(null)
	animate()
}

// anchor = selection start, caret = selection end; equal = no selection.
function read_input_sel(t, input) {
	let backward = input.selectionDirection == 'backward'
	let anchor = backward ? input.selectionEnd   : input.selectionStart
	let caret  = backward ? input.selectionStart : input.selectionEnd
	let changed = anchor != t.anchor || caret != t.caret
	t.anchor = anchor
	t.caret = caret
	return changed
}

function set_text_input_value(id, s, text) {
	s.text = text
	let input_value = repl(text, '', null)
	let out = s.validation
	s.field.validator.validate(input_value, out)
	s.interaction_value = out.parse_failed ? input_value : out.value
	if (s.field.keep_valid && !out.failed)
		s.last_valid_value = s.interaction_value
	if (saved_values.has(id))
		ui.set_saved_value(id, input_value)
}

function input_deletes_text(ev) {
	return ev.inputType == 'deleteContentBackward'
		|| ev.inputType == 'deleteContentForward'
}

function input_before_delete(ev) {
	if (!input_deletes_text(ev))
		return
	let s = ui.state_of(this._ui_id)
	if (!s) return
	let changed = read_input_sel(s, this)
	if (s.anchor == s.caret) {
		forget_selection(s)
		return
	}
	// Save the range for the next cell before the browser collapses it.
	if (s.sel_i == null || changed)
		[s.sel_i, s.sel_len] = text_selection(s, this.value.length)
	else if (s.sel_len == 1/0)
		s.sel_len = abs(s.anchor - s.caret)
	s.sel_pending = false
}

function input_text_changed(ev) {
	let s = ui.state_of(this._ui_id)
	if (!s) return
	set_text_input_value(this._ui_id, s, this.value)
	read_input_sel(s, this)
	if (!input_deletes_text(ev))
		forget_selection(s)
	animate()
}

function input_selection_changed() {
	let s = ui.state_of(this._ui_id)
	if (!s) return
	if (read_input_sel(s, this))
		forget_selection(s)
	animate()
}

function remote_input_focus() {
	// focus the shared screen that shows this input so that keys start being
	// forwarded and the frame's focused flag is honored. clicking the input is
	// what focuses the screen; the screen doesn't have to be focused first.
	ui.focus(this._ui_ss_ids[0])
	remote_input_send(this, {input: this._ui_id, event: 'focus'})
	animate()
}

function remote_input_blur(ev) {
	// deactivating the window blurs the input, but focus didn't move.
	if (!document.hasFocus())
		return
	if (ui.focused_id == this._ui_ss_ids[0]
			&& !screen.contains(ev.relatedTarget))
		ui.focus(null)
	animate()
}

// numbers each edit sent out; frames echo the last one applied.
let edit_n = 0

function remote_input_send_edit(input, t) {
	t.input = input._ui_id
	t.event = 'input'
	t.value = input.value
	t.n = input._ui_n = ++edit_n
	remote_input_send(input, t)
}

function remote_input_text_changed() {
	let t = {}
	read_input_sel(t, this)
	remote_input_send_edit(this, t)
}

function remote_input_selection_changed() {
	let t = {}
	read_input_sel(t, this)
	// setting a selection fires this too, reporting the positions it just
	// set: that one moved nothing, so there is nothing to send.
	if (t.anchor == this._ui_anchor && t.caret == this._ui_caret)
		return
	remote_input_send_edit(this, t)
}

function document_selection_changed() {
	let input = document.activeElement
	if (!input?._ui_id)
		return
	if (input._ui_ss_ids)
		remote_input_selection_changed.call(input)
	else
		input_selection_changed.call(input)
}

document.addEventListener('selectionchange', document_selection_changed)

// send on the outermost screen's connection; the other ids are the route.
function remote_input_send(input, t) {
	let ids = input._ui_ss_ids
	if (ids.length > 1)
		t.ss_ids = ids.slice(1)
	ui.state_of(ids[0], 'con').send(json(t))
}

ui.process_shared_screen_input = function(p, t) {
	if (t.ss_ids?.length) {
		// clicking a remote input never reaches a canvas, so focus and blur
		// must apply to every screen on the route, not just to the input.
		let id = t.ss_ids.shift()
		if (t.event == 'focus') {
			ui.focus(id)
			animate()
		}
		ui.state_of(id, 'con').send(json(t))
	} else if (t.event == 'pointer_state') {
		assign(p, t)
		p.activate()
		animate()
	} else if (t.event == 'key_state') {
		p.key_state.clear()
		for (let key of t.keys)
			p.key_state.add(key)
		animate()
	} else if (t.event == 'key') {
		apply_key_event(p, t.key_event)
	} else if (t.event == 'focus') {
		ui.focus(t.input)
		animate()
	} else if (t.event == 'input') {
		let s = ui.state_of(t.input)
		if (!s) return
		set_text_input_value(t.input, s, t.value)
		s.anchor = t.anchor
		s.caret = t.caret
		applied_edit_n = t.n
		animate()
	} else {
		assert(false, 'invalid shared screen input event')
	}
}

// a remote input is wired to send edits instead of applying them. keys need
// no wiring: the document listeners catch them wherever they land.
function input_create(id, input_type) {
	let s = ui.render_state(id)
	let input = s.input
	if (!input) {
		let remote = ss_ids.length > 0
		input = document.createElement('input')
		input._ui_id = id
		input._ui_n = 0
		if (remote)
			input._ui_ss_ids = [...ss_ids]
		if (input_type)
			input.setAttribute('type', input_type)
		input.classList.add('ui-input')
		input.addEventListener('focus', remote ? remote_input_focus : input_focus)
		input.addEventListener('blur' , remote ? remote_input_blur  : input_blur )
		if (!remote)
			input.addEventListener('beforeinput', input_before_delete)
		input.addEventListener('input', remote
			? remote_input_text_changed : input_text_changed)
		screen.appendChild(input)
		s.input = input
		s.free = input_free
	}
	return input
}

/// text drawing and hit-testing ---------------------------------------------

draw[CMD_TEXT] = function(a, i) {

	let x          = a[i+0]
	let y          = a[i+1]
	let w          = a[i+2]
	let h          = a[i+3]
	let s          = a[i+TEXT_S]
	let asc        = a[i+TEXT_ASC]
	let dsc        = a[i+TEXT_DSC]
	let sx         = a[i+TEXT_X]
	let sw         = a[i+TEXT_W]
	let id         = a[i+TEXT_ID]
	let flags      = a[i+TEXT_FLAGS]
	let editable = flags & TEXT_EDITABLE
	let readonly = !!(flags & TEXT_READONLY)
	let focused  = flags & TEXT_FOCUSED
	let by_key   = flags & TEXT_FOCUSED_BY_KEY
	if (ss_ids.length)
		focused = focused && ss_focused

	let arg_i = read_text_args(a, i, flags)
	let input_type = editable ? a[arg_i++] : null
	let color = color_css(cur_color,
		(readonly ? STATE_READONLY : 0) | cur_color_state)

	if (editable) {
		let input = input_create(id, input_type)
		if (input.readOnly != readonly)
			input.readOnly = readonly

		let css_align = flags & TEXT_ALIGN_RIGHT ? 'right'
			: flags & TEXT_ALIGN_CENTER ? 'center' : 'left'
		let px1 = a[i+PX1+0]
		let px2 = a[i+PX2+0]
		let py1 = a[i+PX1+1]
		let py2 = a[i+PX2+1]
		let css_x   = (sx - px1) / screen_dpr
		let css_y   = (y  - py1) / screen_dpr
		let css_w   = (sw + px1 + px2) / screen_dpr
		let css_h   = (a[i+3] + py1 + py2) / screen_dpr
		let css_lh  = a[i+3] / screen_dpr
		let css_px1 = px1 / screen_dpr
		let css_px2 = px2 / screen_dpr
		let css_py1 = py1 / screen_dpr
		let css_py2 = py2 / screen_dpr
		let css_font_size = cur_font_size / screen_dpr
		let css_opacity = focused ? '1' : '0'
		let viewport = focused ? state_map.get(id+'.viewport') : null
		clip_dom_element(input,
			sx - px1,
			y - py1,
			sw + px1 + px2,
			h  + py1 + py2,
			viewport)
		if (
			document.activeElement != input ||
			(ss_frame?.n ?? 0) >= input._ui_n
		) {
			if (input.value != s) {
				input.value = s
				if (input._ui_ss_ids) {
					let backward = input.selectionDirection == 'backward'
					input._ui_anchor = backward ? input.selectionEnd : input.selectionStart
					input._ui_caret  = backward ? input.selectionStart : input.selectionEnd
				} else {
					let ts = ui.local_state(id)
					if (ts)
						read_input_sel(ts, input)
				}
			}
			let anchor = ss_frame?.anchor
			let caret  = ss_frame?.caret
			if (
				focused && anchor != null
				&& (anchor != input._ui_anchor || caret != input._ui_caret)
			) {
				input.setSelectionRange(min(anchor, caret), max(anchor, caret),
					anchor > caret ? 'backward' : 'forward')
				input._ui_anchor = anchor
				input._ui_caret = caret
			}
		}
		if (  input._ui_font        != cur_font
			|| input._ui_font_weight != cur_font_weight
			|| input._ui_font_style  != cur_font_style
			|| input._ui_font_size   != css_font_size
		) {
			input.style.fontFamily = cur_font
			input.style.fontWeight = cur_font_weight
			input.style.fontStyle  = cur_font_style
			input.style.fontSize   = css_font_size+'px'
			input._ui_font        = cur_font
			input._ui_font_weight = cur_font_weight
			input._ui_font_style  = cur_font_style
			input._ui_font_size   = css_font_size
		}
		if (  input._ui_x != css_x
			|| input._ui_y != css_y
			|| input._ui_w != css_w
			|| input._ui_h != css_h
			|| input._ui_px1 != css_px1
			|| input._ui_px2 != css_px2
			|| input._ui_py1 != css_py1
			|| input._ui_py2 != css_py2
		) {
			input.style.left          = css_x+'px'
			input.style.top           = css_y+'px'
			input.style.width         = css_w+'px'
			input.style.height        = css_h+'px'
			input.style.lineHeight    = css_lh+'px'
			input.style.paddingLeft   = css_px1+'px'
			input.style.paddingRight  = css_px2+'px'
			input.style.paddingTop    = css_py1+'px'
			input.style.paddingBottom = css_py2+'px'
			input._ui_x = css_x
			input._ui_y = css_y
			input._ui_w = css_w
			input._ui_h = css_h
			input._ui_px1 = css_px1
			input._ui_px2 = css_px2
			input._ui_py1 = css_py1
			input._ui_py2 = css_py2
		}
		if (input.style.textAlign != css_align)
			input.style.textAlign = css_align
		if (input.style.opacity != css_opacity)
			input.style.opacity = css_opacity

		if (focused) {
			drawn_focused_input = input
			drawn_focused_by_key = by_key
			if (input._ui_color != color) {
				input.style.color = color
				input._ui_color = color
			}
			return
		}
	}

	if (input_type == 'password')
		s = '\u{2022}'.repeat(s.length)

	if (flags & TEXT_FONT_FLAGS)
		set_text_font()

	let clip = flags & TEXT_CLIPPED

	if (clip) {
		let h = a[i+3]
		cx.save()
		cx.beginPath()
		cx.rect(sx, y, sw, h)
		cx.clip()
	}

	let anchor_x
	if (flags & TEXT_ALIGN_RIGHT) {
		cx.textAlign = 'right'
		anchor_x = sx + sw
	} else if (flags & TEXT_ALIGN_CENTER) {
		cx.textAlign = 'center'
		anchor_x = sx + sw / 2
	} else {
		cx.textAlign = 'left'
		anchor_x = x
	}

	if (isstr(s)) {

		cx.fillStyle = color
		cx.fillText(s, anchor_x, y + asc)

		// the background covers the text drawn under it, so the marked part
		// can be redrawn on it without the two antialiased edges blending.
		if (flags & TEXT_MARKED) {
			let i1 = a[arg_i+0]
			let i2 = a[arg_i+1]
			let mark_s = s.slice(i1, i2)
			let text_x
			if (flags & TEXT_ALIGN_RIGHT)
				text_x = anchor_x - measure_text(s).width
			else if (flags & TEXT_ALIGN_CENTER)
				text_x = anchor_x - measure_text(s).width / 2
			else
				text_x = anchor_x
			let mark_x = text_x + measure_text(s.slice(0, i1)).width
			let bg = color_obj(a[arg_i+2])
			cx.fillStyle = bg[0]
			cx.fillRect(mark_x, y, measure_text(mark_s).width, asc + dsc)
			cx.fillStyle = color_css('text')
			cx.textAlign = 'left'
			cx.fillText(mark_s, mark_x, y + asc)
		}

	} else if (flags & TEXT_WRAP_LINE) {

		cx.fillStyle = color

		for (let ss of s) {
			cx.fillText(ss, anchor_x, y + asc)
			y += asc + dsc + round(cur_line_gap * cur_font_size)
		}

	} else if (flags & TEXT_WRAP_WORD) {

		cx.fillStyle = color
		cx.textAlign = 'left'

		let x0 = x
		let ww = s

		for (let k = 0, n = ww.lines.length; k < n; k += 2) {

			let i1     = ww.lines[k]
			let line_w = ww.lines[k+1]
			let i2     = ww.lines[k+2] ?? ww.words.length

			let x
			if (flags & TEXT_ALIGN_RIGHT)
				x = x0 + w - line_w
			else if (flags & TEXT_ALIGN_CENTER)
				x = x0 + round((w - line_w) / 2)
			else
				x = x0

			for (let i = i1; i < i2; i++) {
				let s1 = ww.words [i]
				let w1 = ww.widths[i]
				cx.fillText(s1, x, y + asc)
				x += w1 + ww.sp_w
			}

			y += asc + dsc + round(cur_line_gap * cur_font_size)
		}
	}

	if (clip)
		cx.restore()

	if (flags & TEXT_FONT_FLAGS)
		reset_text_font()

}

hittest[CMD_TEXT] = function(a, i) {
	if (hit_box(a, i)) {
		if ((a[i+TEXT_FLAGS] & TEXT_CLIPPED)
				&& !hit_rect(a[i+TEXT_X], a[i+1], a[i+TEXT_W], a[i+3]))
			return
		if (a[i+TEXT_FLAGS] & TEXT_EDITABLE)
			ui.set_cursor('text')
		set_hit(a[i+TEXT_ID])
		return true
	}
}

//// ICONS -------------------------------------------------------------------

/*

	ui.icon_def (name, font, text)  define an icon
	ui.get_icon (name) -> [font, text]  an icon's definition

	ui.icon     (id, name, fr=1, align='l', valign='c', max_w=-1)

	ui.icon_text (icon=, text, fr=0, align=, valign=, max_w=)

		an icon followed by a text, both in the color of the last ui.color().
		with no icon it draws only the text, and with text '' only the icon.

*/

// text is a codepoint, or the icon's name for a font that ligates names:
// material icons ligates, tabler and font awesome don't.
let icons = obj() // {name -> [font, text]}

ui.icon_def = function(name, font, text) {
	icons[name] = [font, text]
}

ui.get_icon = function(name) {
	return assert(icons[name], 'unknown icon ', name)
}

ui.icon = function(id, name, fr, align, valign, max_w) {
	let [font, text] = assert(icons[name], 'unknown icon ', name)
	ui.font(font)
	ui.text(id, text, fr, align, valign, max_w)
}

ui.icon_text = function(icon, text, fr, align, valign, max_w) {
	let has_text = !icon || text !== ''
	ui.h(fr ?? 0, ui.sp1(), align, valign)
		if (icon) {
			ui.icon('', icon, 0, align, 'c')
			if (has_text)
				ui.repeat_color()
		}
		if (has_text)
			ui.text('', text, 1, align, 'c', max_w)
	ui.end_h()
}

//// FRAME -------------------------------------------------------------------

/*

A frame sits inside a scrollbox. You give it its dimensions so that the
scrollbox knows how to scroll it, but you don't build its content there.
Instead, you pass it a callback and you build the content in the callback.
The engine calls your callback when it can tell you the frame viewport so
that you can build only the content that is visible and skip building the
content that is not in the frame. The grid and the code edit widgets use
frames to scroll long content at constant speed.

	ui.frame (on_measure, on_build, fr=1, align='s', valign='s', ...args)

	ui.FRAME_ARGS_I -> first frame callback argument offset

*/

const FRAME_ON_MEASURE  = BOX_ARGS+0
const FRAME_ON_BUILD    = BOX_ARGS+1
const FRAME_CT_I        = BOX_ARGS+2
const FRAME_REC_I       = BOX_ARGS+3
const FRAME_STATE_SCOPE = BOX_ARGS+4
const FRAME_ARGS_I      = BOX_ARGS+5

ui.FRAME_ARGS_I = FRAME_ARGS_I

let frame_make_ms = 0

let frame = {}

frame.create = function(
	cmd, on_measure, on_build, fr, align, valign, ...args
) {

	let ct_i = ui.ct_i()
	let rel_ct_i = ui.rel_ct_i()
	assert(a[ct_i-1] == CMD_SCROLLBOX, 'frame is not inside a scrollbox')

	return ui.cmd_box(cmd, fr, align, valign,
		on_measure, on_build,
		rel_ct_i,
		null, // rec_i, unset (0 is the main record)
		cur_state_scope,
		...args
	)

}

frame.measure = function(a, i, axis) {
	let on_measure = a[i+FRAME_ON_MEASURE]
	let min_w = on_measure(axis)
	if (min_w != null)
		add_ct_min_wh(a, axis, min_w)
	box_measure(a, i, axis)
}

frame.translate = function(a, i, dx, dy) {

	assert(a[i+FRAME_REC_I] == null, 'frame re-entered')

	a[i+0] += dx
	a[i+1] += dy

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]

	let ct_i = i+a[i+FRAME_CT_I]
	let cx = a[ct_i+0]
	let cy = a[ct_i+1]
	let cw = a[ct_i+2]
	let ch = a[ct_i+3]

	let on_build = a[i+FRAME_ON_BUILD]
	let t0 = clock_ms()
	let a0 = begin_rec()
	is_building = true
		a[i+FRAME_REC_I] = rec_i
		ui.stack()
			let scope0 = cur_state_scope
			cur_state_scope = a[i+FRAME_STATE_SCOPE]
			on_build(a, i, x, y, w, h, cx, cy, cw, ch)
			cur_state_scope = scope0
			reset_spacings()
			ui.end_stack()
		frame_end_check()
	is_building = false
	let a1 = end_rec(a0)
	frame_make_ms += clock_ms() - t0

	layout_rec(a1, x, y, w, h)

	// clear build-only references before serializing the recording.
	a[i+FRAME_ON_MEASURE] = null
	a[i+FRAME_ON_BUILD] = null
	a.fill(null, i + FRAME_STATE_SCOPE, cmd_arg_end_i(a, i))

}

frame.register = function(a, i, parent_rec_i) {
	let rec_i = a[i+FRAME_REC_I]
	let a1 = recs[rec_i] // child recording
	a1.parent_rec_i = parent_rec_i // parent recording index
	a1.parent_cmd_i = i // owning command index
	register_rec(a1, rec_i)
}

frame.draw = function(a, i, recs) {
	let rec_i = a[i+FRAME_REC_I]
	let a1 = recs[rec_i]
	draw_cmd(a1, 2, recs)
}

frame.hit = function(a, i, recs) {
	let rec_i = a[i+FRAME_REC_I]
	let a1 = recs[rec_i]
	let hit_f = hittest[a1[1]]
	return hit_f && !a.nohit_set?.has(i) && hit_f(a1, 2, recs)
}

ui.box_widget('frame', frame)

//// REC BOX -----------------------------------------------------------------

/*

A box that you can add content to before placing it in the layout, or you
can place it and add content later, decoupling build order from layout order.

	ui.create_rec_box () -> rec_i    create a rec box

	ui.rec_box  (rec_i, fr=1, align='s', valign='s')    place a rec box

	ui.open_rec_box   (rec_i)    begin writing to a rec box
	ui.close_rec_box  ()         stop writing to the rec box

You can call open_rec_box / close_rec_box multiple times to add more content
and you can open a container in an open/close session and close it in another.

*/

const REC_BOX_REC_I = BOX_ARGS+0

ui.create_rec_box = function() {
	let a1 = rec()
	a1.n = 0
	recs.push(a1)
	return recs.length - 1
}

ui.open_rec_box = function(rec_i) {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	let a1 = recs[rec_i]
	assert(a1 != a && !rec_stack.includes(a1),
		'rec ', rec_i, ' is already open')
	rec_stack.push(a, n, ct_stack)
	a = a1
	n = a1.n
	ct_stack = a1.ct_stack
}

ui.close_rec_box = function() {
	assert(!scroll_to_view_next, 'focusable widget recorded no box')
	a.n = n
	ct_stack = rec_stack.pop()
	n = rec_stack.pop()
	a = rec_stack.pop()
}

let rec_box = {}

rec_box.create = function(cmd, rec_i, fr, align, valign) {
	let i = ui_cmd_box_begin(cmd, fr, align, valign)
	a[n++] = rec_i
	ui_cmd_box_end(i)
	return i
}

rec_box.measure = function(a, i, axis) {
	let rec_i = a[i+REC_BOX_REC_I]
	let a1 = recs[rec_i]
	assert(a1.n && cmd_next_sibling_i(a1, 2) == a1.n + 2,
		'rec ', rec_i, ' must hold one closed top-level box')
	let ct_stack0 = ct_stack
	ct_stack = a1.ct_stack
	measure_rec(a1, axis)
	ct_stack = ct_stack0
	a[i+2+axis] = a1[2+2+axis]
	box_measure(a, i, axis)
}

rec_box.position = function(a, i, axis, sx, sw) {
	box_position(a, i, axis, sx, sw)
	let sv_i = scroll_to_view_i
	scroll_to_view_i = null
	position_rec(recs[a[i+REC_BOX_REC_I]], axis, a[i+2+axis])
	scroll_to_view_i = scroll_to_view_i ? i : sv_i
}

rec_box.translate = function(a, i, dx, dy) {
	box_translate(a, i, dx, dy)
	translate_rec(recs[a[i+REC_BOX_REC_I]], a[i+0], a[i+1])
}

rec_box.register = function(a, i, parent_rec_i) {
	let rec_i = a[i+REC_BOX_REC_I]
	let a1 = recs[rec_i] // child recording
	a1.parent_rec_i = parent_rec_i // parent recording index
	a1.parent_cmd_i = i // owning command index
	register_rec(a1, rec_i)
}

rec_box.draw = function(a, i, recs) {
	draw_cmd(recs[a[i+REC_BOX_REC_I]], 2, recs)
}

rec_box.hit = function(a, i, recs) {
	let a1 = recs[a[i+REC_BOX_REC_I]]
	let hit_f = hittest[a1[1]]
	return hit_f && !a.nohit_set?.has(i) && hit_f(a1, 2, recs)
}

ui.box_widget('rec_box', rec_box)

//// FRAME SERIALIZATION -----------------------------------------------------

/// frame packing

// id of this machine, sent with every frame; ss.draw() checks it for cycles.
let screen_id = floor(random() * 1e15)

// number of the last remote edit applied; sent back with every frame.
let applied_edit_n = 0

let tenc = new TextEncoder()
let frame_mbps = 0
let frame_compression = 0
let frame_packed_size = 0
async function pack_frame_json() {

	for (let a1 of recs)
		a1.length = a1.n
	let s = json({
		v: ui.VERSION,
		id: screen_id,
		w: screen_w,
		h: screen_h,
		dpr: screen_dpr,
		font_size_normal: font_size_normal,
		mx: ui.local_pointer.mx,
		my: ui.local_pointer.my,
		n: applied_edit_n,
		// not ui.state(): it would run the widget's update callback here.
		anchor: state_map.get(ui.focused_id)?.anchor,
		caret: state_map.get(ui.focused_id)?.caret,
		recs: recs,
		popups: root_popups,
	})
	let b = tenc.encode(s)

	let cs = new CompressionStream('gzip')
	let writer = cs.writable.getWriter()
	writer.write(b)
	writer.close()
	let cb = await new Response(cs.readable).arrayBuffer()

	frame_mbps = (60 * cb.byteLength * 8) / (1024 * 1024) // Mbps @ 60fps
	frame_compression = (cb.byteLength / b.byteLength) * 100
	frame_packed_size = cb.byteLength

	return cb
}
let pack_frame = pack_frame_json
ui.pack_frame = pack_frame

/// frame unpacking

async function decompress_frame(cb) {
	let dcs = new DecompressionStream('gzip')
	let writer = dcs.writable.getWriter()
	writer.write(cb)
	writer.close()
	return await new Response(dcs.readable).arrayBuffer()
}

let tdec = new TextDecoder()
async function unpack_frame_json(ab) {
	let t = json_arg(tdec.decode(ab))
	assert(t.v == ui.VERSION, 'wrong version ', t.v)
	return t
}

async function unpack_frame(cb) {
	let ab = await decompress_frame(cb)
	let t = await unpack_frame_json(ab)
	return t
}
ui.unpack_frame = unpack_frame

//// SHARED SCREEN -----------------------------------------------------------

//	ui.shared_screen  (id, answer_con, fr=1, align='s', valign='s')

let SS_ID    = BOX_ARGS+0
let SS_FRAME = BOX_ARGS+1
let SS_STATE = BOX_ARGS+2

let SS_FOCUSED = 1

let ss = {}

ss.ID = SS_ID

function ss_send_pointer(s, mx, my) {
	let p = s.sent_pointer
	let inside   = mx != null
	let pressed  = inside && ui.pressed
	let click    = inside && ui.click
	let clickup  = inside && ui.clickup
	let dblclick = inside && ui.dblclick
	let tripleclick = inside && ui.tripleclick
	let wheel_dy = inside ? ui.wheel_dy : 0
	let trackpad = inside && ui.trackpad
	if (
		mx       == p.mx       &&
		my       == p.my       &&
		pressed  == p.pressed  &&
		click    == p.click    &&
		clickup  == p.clickup  &&
		dblclick == p.dblclick &&
		tripleclick == p.tripleclick &&
		wheel_dy == p.wheel_dy &&
		trackpad == p.trackpad
	)
		return
	p.mx       = mx
	p.my       = my
	p.pressed  = pressed
	p.click    = click
	p.clickup  = clickup
	p.dblclick = dblclick
	p.tripleclick = tripleclick
	p.wheel_dy = wheel_dy
	p.trackpad = trackpad
	s.con.send(json(p))
}

function ss_free(s) {
	ss_send_pointer(s, null, null)
	if (s.sent_keys?.size)
		s.con.send(json({event: 'key_state', keys: []}))
}

function ss_update(id, s) {
	let keys = ui.focused(id) ? ui.pointer.key_state : empty_set
	if (!s.sent_keys || !set_equals(s.sent_keys, keys)) {
		s.sent_keys = set(keys)
		s.con.send(json({event: 'key_state', keys: [...keys]}))
	}
	if (ui.focused(id)) {
		for (let ev of ui.key_events)
			s.con.send(json({event: 'key', key_event: ev}))
		ui.capture_keys()
	}
}

ss.create = function(cmd, id, answer_con, fr, align, valign) {

	ui.state(id)
	ui.focusable(id)
	ui.capture_tab(id)
	ui.capture_enter(id)
	ui.capture_escape(id)
	ui.measure(id)
	let s = ui.state(id, ss_update)
	if (s.con != answer_con) {
		if (s.con)
			ss_free(s)
		s.con = answer_con
		s.sent_keys = null
		// sent as-is, so it carries the event tag along with the state.
		s.sent_pointer = {event: 'pointer_state'}
		s.free = ss_free
		answer_con.recv = async function(cb) {
			answer_con.frame = await unpack_frame(cb)
			animate()
		}
	}

	let hs = captured_or_hit(id)
	let mx = answer_con.frame && hs && ui.mx != null ? ui.mx - s.x : null
	let my = answer_con.frame && hs && ui.my != null ? ui.my - s.y : null
	ss_send_pointer(s, mx, my)

	let i = ui_cmd_box_begin(cmd, fr, align, valign)
	a[n++] = id
	a[n++] = answer_con.frame
	// The renderer needs this to decide if nested DOM inputs can be active.
	a[n++] = ui.focused(id) ? SS_FOCUSED : 0
	ui_cmd_box_end(i)
	return i

}

ss.measure = function(a, i, axis) {
	let t = a[i+SS_FRAME]
	a[i+2+axis] = max(a[i+2+axis], a[i+0+axis])
	a[i+2+axis] += spacings(a, i, axis) + ((axis ? t?.h : t?.w) ?? 0)
	let min_w = a[i+2+axis]
	add_ct_min_wh(a, axis, min_w)
}

ss.hit = function(a, i) {
	if (!a[i+SS_FRAME])
		return
	let id = a[i+SS_ID]
	if (hit_rect(a[i+0], a[i+1], a[i+2], a[i+3])) {
		set_hit(id)
		return true
	}
}

let ss_ids = [] // attached to remote DOM inputs for routing through nested shared screens.
let ss_frame // frame to draw, null for this machine's own; see draw[CMD_TEXT].
let ss_screen_ids = [screen_id] // screens to draw. a repeat means a cycle.
// A remote input is active only if every shared screen containing it is focused.
let ss_focused = true
ss.draw = function(a, i) {
	let t = a[i+SS_FRAME]
	if (!t) return
	let id = a[i+SS_ID]
	if (ss_screen_ids.includes(t.id)) {
		let err = 'shared screen cycle'
		let m = measure_text(err)
		let asc = m.actualBoundingBoxAscent
		let dsc = m.actualBoundingBoxDescent
		cx.fillStyle = color_css('button-danger')
		cx.textAlign = 'center'
		cx.fillText(err, a[i+0] + a[i+2] / 2, a[i+1] + (a[i+3] + asc - dsc) / 2)
		return
	}
	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]
	let ss_focused0 = ss_focused
	let ss_frame0 = ss_frame
	let dpr0 = dpr
	let font_size_normal0 = font_size_normal
	ss_ids.push(id)
	ss_screen_ids.push(t.id)
	ss_frame = t
	ss_focused = ss_focused0 && (a[i+SS_STATE] & SS_FOCUSED)
	dpr = t.dpr
	font_size_normal = t.font_size_normal
	// the frame can be bigger than the box the layout gave us, and only what's
	// inside the box is hit-tested by ss.hit.
	cx.save()
	cx.beginPath()
	cx.rect(x, y, w, h)
	cx.clip()
	cx.translate(x, y)
	let s = ui.render_state(id)
	if (!s.render_state_map) {
		s.render_state_map = create_render_state_map()
		s.free = function(s) {
			for (let [id, s1] of s.render_state_map)
				if (s1.free)
					s1.free(s1, id)
		}
	}
	draw_frame(t.recs, t.popups, s.render_state_map)
	draw_pointer(t, 0, 0)
	cx.restore()
	ss_ids.pop()
	ss_screen_ids.pop()
	ss_frame = ss_frame0
	ss_focused = ss_focused0
	dpr = dpr0
	font_size_normal = font_size_normal0

}

ui.box_widget('shared_screen', ss)

//// DRAG POINT --------------------------------------------------------------

//	ui.drag_point (id, x, y, color='red')

{
let ARGS  = 2+2+8+1
let COLOR = ARGS+0
let ID    = ARGS+1
let out = [0, 0, null]
ui.widget('drag_point', {
	ID: ID,
	create: function(cmd, id, x, y, color) {
		color ??= 'red'
		ui.state(id)
		ui.state_init(id, 'x', x)
		ui.state_init(id, 'y', y)
		x = ui.state_of(id, 'x')
		y = ui.state_of(id, 'y')
		let cs = ui.drag(id)
		if (cs) {
			if (cs.dragging) {
				x += cs.dx
				y += cs.dy
			}
			if (cs.drop) {
				ui.state(id).x = x
				ui.state(id).y = y
			}
		}

		// NOTE: we're making it a zero-sized box because it's freely movable.
		let i = ui_cmd_begin(cmd)
		a[n++] = x
		a[n++] = y
		a[n++] = 0; a[n++] = 0 // w, h
		a[n++] = 0; a[n++] = 0; a[n++] = 0; a[n++] = 0 // p
		a[n++] = 0; a[n++] = 0; a[n++] = 0; a[n++] = 0 // m
		a[n++] = 0 // fr
		a[n++] = color
		a[n++] = id
		ui_cmd_end(i)
		out[0] = x
		out[1] = y
		out[2] = i
		return out
	},
	position: function(a, i, axis, sx, sw) {
		a[i+0+axis] += sx
	},
	translate: function(a, i, dx, dy) {
		a[i+0] += dx
		a[i+1] += dy
	},
	draw: function(a, i) {
		let r = 5
		let x     = a[i+0]
		let y     = a[i+1]
		let color = a[i+COLOR]
		cx.fillStyle = color
		cx.beginPath()
		cx.rect(x-r, y-r, 2*r, 2*r)
		cx.fill()
	},
	hit: function(a, i) {
		let r = 5
		let x  = a[i+0]
		let y  = a[i+1]
		let id = a[i+ID]
		if (hit_rect(x-r, y-r, 2*r, 2*r)) {
			set_hit(id)
			return true
		}
	},
})
}

//// ACTION LIST -------------------------------------------------------------

/*

	ui.action_list      (defs) -> {name -> action}  register action definitions
	ui.actions -> {name -> action}
	ui.action_enabled   (action, target_id) -> ?
	ui.action_checked   (action, target_id) -> ?
	ui.action_requested (target_id, action) -> ?
	ui.run_actions      (target_id) -> ?
	ui.action_item      (id, action, target_id) -> menu_item

*/

let action_defs = obj() // {name -> action}
let shortcut_actions = obj() // {full key -> action}
let action_bindings = map() // {control id -> action binding}
let requested_action = null // action requested in this pass
let requested_target_id = null // target of this pass's action request
let requested_enabled = null // whether the target accepted the request

ui.action_list = function(defs) {
	for (let name in defs) {
		let action = defs[name] // shared command definition
		assert(!action_defs[name], 'action already defined: ', name)
		if (action.shortcut) {
			assert(!shortcut_actions[action.shortcut],
				'shortcut already assigned: ', action.shortcut)
			shortcut_actions[action.shortcut] = action
			ui.capture_keydown(action.shortcut)
		}
		action.name = name
		action_defs[name] = action
	}
	return action_defs
}

ui.actions = ui.action_list({}) // {name -> action}

function get_action(action) {
	return assert(isstr(action) ? action_defs[action] : action,
		'unknown action: ', action)
}

ui.action_enabled = function(action, target_id) {
	let enabled = get_action(action).enabled // boolean or target query
	return isfunc(enabled) ? enabled(target_id) : enabled ?? true
}

ui.action_checked = function(action, target_id) {
	let checked = get_action(action).checked // boolean or target query
	return isfunc(checked) ? checked(target_id) : checked ?? null
}

ui.action_requested = function(target_id, action) {
	if (requested_target_id != target_id
		|| requested_action != get_action(action))
		return false
	ui.state_of(target_id)
	if (requested_enabled == null)
		requested_enabled = !!ui.action_enabled(action, target_id)
	return requested_enabled
}

ui.run_actions = function(target_id) {
	if (!requested_action
		|| !ui.action_requested(target_id, requested_action))
		return false
	assert(requested_action.on_execute,
		'action has no on_execute: ', requested_action.name)(target_id)
	return true
}

function bind_action(id, action, target_id, is_menu) {
	assert(is_building, 'action binding outside build')
	assert(target_id, 'action target id required')
	action = get_action(action)
	let binding = action_bindings.get(id) // control's retained binding
	if (!binding) {
		binding = {id: id} // action control and resolved presentation
		action_bindings.set(id, binding)
	}
	binding.action = action
	binding.target_id = target_id
	binding.is_menu = is_menu
	binding.menu_id = null
	binding.build_no = build_no
	binding.disabled = !ui.action_enabled(action, target_id)
	binding.checked = ui.action_checked(action, target_id)
	return binding
}

ui.action_item = function(id, action, target_id) {
	let binding = bind_action(id, action, target_id, true) // menu item
	action = binding.action
	binding.label = action.label
	binding.icon = action.icon
	binding.shortcut = action.shortcut
	return binding
}

function dispatch_actions() {
	if (action_bindings.size) {
		for (let binding of action_bindings.values()) {
			if (binding.build_no != build_no - 1) {
				action_bindings.delete(binding.id)
				continue
			}
			if (requested_action)
				continue
			let picked // whether this control requested its action
			if (binding.is_menu) {
				picked = binding.menu_id && ui.menu_picked(binding.menu_id) == binding
			} else {
				picked = ui.button_clicked(binding.id) && !binding.disabled
			}
			if (picked) {
				requested_action = binding.action
				requested_target_id = binding.target_id
			}
		}
	}
	if (!requested_action) {
		let ev = ui.key_events[0] // key event, if any
		let action = ev && ev[0] == 'down' && shortcut_actions[ev[1]]
		if (action && (action.global || ui.focused_id)) {
			requested_action = action
			requested_target_id = action.global ? null : ui.focused_id
			ui.capture_keys()
		}
	}
	if (requested_action?.global) {
		let action = requested_action
		requested_action = null
		requested_target_id = null
		if (ui.action_enabled(action, null))
			action.on_execute(null)
	}
}

function build_action_hint(id, action) {
	if (!action.hint || !hovers(id))
		return
	ui.popup(id+'.hint', 'tooltip', null, 'b', '[',
		'change_side constrain')
		ui.bb_tooltip('info', null, 'light', null, ui.sp05())
		ui.text('', action.hint)
	ui.end_popup()
}

//// BUTTON ------------------------------------------------------------------

/*

BUILD

	ui.button  ui.btn (id, icon=, text=, fr=0, align='l', valign='c', style='button', readonly=) -> ?
	ui.primary_button (id, icon=, text=, fr=0, align='l', valign='c', readonly=) -> ?
	ui.bare_button    (id, icon=, text=, fr=0, align='l', valign='c', readonly=) -> ?

STATE

	ui.button_clicked (id) -> ?    check whether the button was clicked in this pass

BUTTON PARTS

	ui.button_stack     (id, fr=0, align='l', valign='c')
	ui.button_bb        (style='button', state)  draw the button background
	ui.button_text      (s, state)               draw button text
	ui.button_icon      (icon, state)            draw a button icon

*/

ui.color_def('*', 'button-text', 'normal'   , 'text', 'active')
ui.color_def('*', 'button-text', 'readonly' , 'text', 'readonly')

ui.color_def('light', 'button-danger', 'normal', 0, 0.54, 0.43)
ui.color_def('dark' , 'button-danger', 'normal', 0, 0.54, 0.43)

ui.color_def('*'    , 'button'        , '*'        , 'bg1')
ui.color_def('*'    , 'button-primary', '*'        , 'link')
ui.color_def('light', 'button'        , 'readonly' , 0, 0, 0.90)
ui.color_def('dark' , 'button'        , 'readonly' , 0, 0, 0.18)
ui.color_def('light', 'button-primary', 'readonly' , 0, 0, 0.90)
ui.color_def('dark' , 'button-primary', 'readonly' , 0, 0, 0.18)

// NOTE: the button is activated only if the mouse button was released while
// over the button, and only if it was pressed while over the button, even
// though the mouse _is_ captured.

ui.button_stack = function(id, fr, align, valign) {
	ui.focusable(id)
	ui.keep_focus(id)
	next_min_h ??= ui.input_h()
	ui.stack(id, fr ?? 0, align ?? 'l', valign ?? 'c')
	ui.focus_ring(id)
}

function button_update(id, s) {
	let cs = captured(id)
	let hs = hit(id)
	let focused = ui.focused(id)
	if (s.pressed_key && (!focused
		|| !ui.keypressed(s.pressed_key) && !ui.keyup(s.pressed_key)))
		s.pressed_key = null
	let state
	if (clicked_button_id == id) {
		state = 'click'
	} else if (focused && (ui.keydown('enter') || ui.keydown(' '))) {
		s.pressed_key = ui.keydown('enter') ? 'enter' : ' '
		if (s.pressed_key == 'enter')
			ui.capture_keys()
		state = 'active'
	} else if (focused && s.pressed_key && ui.keyup(s.pressed_key)) {
		if (s.pressed_key == 'enter')
			ui.capture_keys()
		s.pressed_key = null
		state = 'click'
	} else {
		state = cs && hs ? ui.clickup ? 'click' : 'active'
			: hs ? 'hover' : focused ? 'focused' : null
	}
	s.state = state
	if (state == 'click')
		ui.rebuild('click')
}

ui.button_bb = function(style, state) {
	state = repl(state, 'click', 'hover')
	style = style ?? 'button'
	if (!style) // means no border
		return
	ui.shadow(state == 'active' ? 'button-active' : 'button')
	let radius = ui.sp05()
	let bg_state = repl(state, 'focused', null)
	ui.bb(style, bg_state, 1, 'intense', null, radius)
}

ui.button_text = function(s, state) {
	state = repl(state, 'click', 'hover')
	ui.bold()
	ui.color('button-text', state)
	ui.text('', s, 0, 'c', 'c')
}

ui.button_icon = function(icon, state) {
	let [icon_font, icon_text] = icons[icon]
	if (!icon_text)
		warn_once('unknown icon ', icon)
	state = repl(state, 'click', 'hover')
	ui.font(icon_font)
	ui.default_font_size(1.5)
	ui.color('text', state)
	next_min_w ??= ui.em(1.5) // force w
	ui.text('', icon_text, 0, 'c')
}

ui.end_button_stack = function(state) {
	ui.end_stack()
	return state == 'click'
}

ui.button_clicked = function(id) {
	return ui.state_of(id, 'state') == 'click'
}

ui.button = function(
	id, icon, text, fr, align, valign, style, readonly, tooltip
) {
	let action = isobject(icon) ? icon : null // optional command definition
	let binding // retained action binding, when bound
	if (action) {
		binding = bind_action(id, action, text, false)
		icon = binding.checked ? 'check' : action.icon
		text = action.label
		binding.disabled = !!readonly || binding.disabled
		readonly = binding.disabled
	}
	next_min_w ??= ui.em(2)
	ui.button_stack(id, fr, align, valign)
	let s = ui.state(id, button_update) // button widget state
	if (hit(id))
		ui.set_tooltip(tooltip)
	if (!readonly)
		ui.capture_enter(id)
	let state = readonly ? 'readonly' : s.state
	ui.button_bb(style, state)
	if (icon) {
		if (!text) {
			ui.button_icon(icon, state)
		} else {
			ui.ph(ui.sp2())
			ui.h(0, ui.sp1(), 'c')
				ui.button_icon(icon, state)
				ui.button_text(text, state)
			ui.end_h()
		}
	} else {
		ui.ph(ui.sp2())
		ui.button_text(text, state)
	}
	if (action)
		build_action_hint(id, action)
	return ui.end_button_stack(state)
}

ui.primary_button = function(id, icon, s, fr, align, valign, readonly, tooltip) {
	return ui.button(id, icon, s, fr, align, valign,
		'button-primary', readonly, tooltip)
}

ui.bare_button = function(id, icon, text, fr, align, valign, readonly, tooltip) {
	return ui.button(id, icon, text, fr, align, valign, '', readonly, tooltip)
}

ui.btn = ui.button
ui.pri_btn = ui.primary_button

//// POPUP STATE -------------------------------------------------------------

/*

	ui.set_popup_open (s, open, canceled=) -> changed
	ui.popup_update (s, toggle=, close=, canceled=, focus_id=, outside_id=) -> toggled

USGE
	- init s.open to false when building the widget.
	- call ui.popup_update() once from the update callback.
	- omit focus_id or outside_id to skip the corresponding dismissal check.
	- ui.popup_update() returns true when it applies the toggle request.

BEAHVIOR
	- publishes  s.open, s.opened, s.closed, s.canceled edge state.
	- closes on Escape within the supplied focus scope (and sets s.canceled).
	- closes when clicking outside the container and its nested popups.
	- callers manage focus and dropdown selection separately.

*/

function set_popup_open(s, open, canceled) {
	if (!!s.open == !!open)
		return false
	s.open = open
	if (open) {
		s.opened = true
	} else {
		s.closed = true
		s.canceled = !!canceled
	}
	return true
}
ui.set_popup_open = set_popup_open

function popup_update(s, toggle, close, canceled, focus_id, outside_id) {
	s.opened = false
	s.closed = false
	s.canceled = false
	let escape = s.open && focus_id && ui.keydown('escape')
		&& ui.focus_inside(focus_id)
	let click_outside = s.open && outside_id && ui.clicked_outside(outside_id)
	if (escape)
		ui.capture_keys()
	if (close || escape || click_outside) {
		set_popup_open(s, false, canceled || escape)
	} else if (toggle) {
		set_popup_open(s, !s.open, canceled)
		return true
	}
	return false
}
ui.popup_update = popup_update

//// POPUP BUTTON ------------------------------------------------------------

/*

	if (ui.popup_button(id, icon, text, align='l', valign='c', side='b',
			popup_align='[')) {
		... popup contents ...
		ui.end_popup_button(id)
	}

	- closing with Escape or the close button restores focus to id+'.button'.

*/

function popup_button_update(id, s) {
	let button_id = id+'.button'
	let enter = ui.focused(button_id)
		&& (ui.keydown('enter') || ui.keydown(' '))
	let toggle = clicked(button_id) || enter
	let cancel = ui.button_clicked(id+'.cancel')
	if (enter)
		ui.capture_keys()
	if (popup_update(s, toggle, cancel, cancel, id, id)) {
		if (s.closed)
			ui.focus(button_id)
	}
	if (s.opened)
		ui.focus_first(id+'.picker')
}

ui.popup_button = function(id, icon, text, align, valign, side, popup_align) {
	let s = ui.state(id, popup_button_update)
	s.open ??= false
	if (s.closed && s.canceled)
		ui.focus(id+'.button')
	ui.focus_group(s.open, null, id)
	ui.stack(id, 0, align ?? 'l', valign ?? 'c')
		ui.button(id+'.button', icon, text)
		if (!s.open) {
			ui.end_stack()
			ui.end_focus_group()
			return false
		}
		ui.m(ui.sp1())
		ui.p(ui.sp1())
		ui.popup(id+'.popup', 'open', null, side ?? 'b',
			popup_align ?? '[', 'constrain change_side solid')
			ui.bb_tooltip('bg2', null, 'light', null, ui.sp05())
			ui.focus_group(false, null, id+'.picker')
			ui.stack()
				ui.large()
				ui.focus_group(false, 1)
					ui.bare_button(id+'.cancel', 'x', null, 0, 'r', 't')
				ui.end_focus_group()
				ui.p(ui.sp4())
				ui.v(0, ui.sp4())
	return true
}

ui.end_popup_button = function(id) {
				ui.end_v()
			ui.end_stack()
			ui.end_focus_group()
		ui.end_popup()
	ui.end_stack()
	ui.end_focus_group()
}

//// HELP LINES --------------------------------------------------------------

/*

	ui.help_lines(['Section', '', 'Key: Description', ...])

	- a line without ':' is a section title; '' is an empty line.

*/

ui.help_lines = function(lines) {
	ui.v_aligned(0)
		for (let line of lines) {
			let ci = line.indexOf(':')
			let t = ci == -1 ? line : null
			let key = !t ? line.slice(0, ci).trim() : ''
			let desc = !t ? line.slice(ci+2).trim() : ''
			if (t) {
					ui.bold()
					ui.color('text')
					ui.font_size(1.25)
					ui.text('', t, 0, 'l', 'c')
			} else {
				ui.pv(ui.sp025())
				ui.h(0, ui.sp4())
					ui.bold()
					ui.color('text', 'active')
					ui.text('', key, 0, 'l', 'c')
					ui.nobold()
					ui.color('text')
					ui.text('', desc, 0, 'l', 'c')
				ui.end_h()
			}
		}
	ui.end_v_aligned()
}

//// HIT EDGE ----------------------------------------------------------------

// a hit edge is a hit area stretched around a vert/horiz edge.
function hit_v_edge(id, hit_dx) {
	let hit_distance = ui.sp1()
	// hack: the native ew-resize cursor icon reads visually left-skewed,
	// so shift the hit area right without moving the rendered line.
	hit_dx ??= 0
	hit_dx *= dpr
	ui.min_w(hit_distance)
	ui.popup(id, null, null, 'il', 's', 'solid hover_parent',
		null, -hit_distance / 2 + hit_dx)
		ui.ml(-hit_dx)
		ui.stack('', 1, 's', 's')
}
function end_hit_v_edge() {
		ui.end_stack()
	ui.end_popup()
}

function hit_h_edge(id, hit_dx) {
	let hit_distance = ui.sp1()
	hit_dx ??= 0
	hit_dx *= dpr
	ui.min_h(hit_distance)
	ui.popup(id, null, null, 'it', 's', 'solid hover_parent',
		null, null, -hit_distance / 2 + hit_dx)
		ui.mt(-hit_dx)
		ui.stack('', 1, 's', 's')
}
function end_hit_h_edge() {
		ui.end_stack()
	ui.end_popup()
}

//// SPLIT -------------------------------------------------------------------

/*

	ui.hsplit  (id, size=, unit='fr', fixed_side=1, split_fr=1, gap=0, align='s', valign='s')
	ui.vsplit  (id, size=, unit='fr', fixed_side=1, split_fr=1, gap=0, align='s', valign='s')
	ui.hvsplit (hv, id, size=, unit='fr', fixed_side=1, split_fr=1, gap=0, align='s', valign='s')
	ui.splitter ()  begin the second split pane

*/

let split_stack = []

function split_stack_check() {
	assert(!split_stack.length, 'split not closed')
}

function split(hv, id, size, unit, fixed_side,
	split_fr, gap, align, valign,
) {

	let splitter_w = 1

	fixed_side ??= 1
	assert(fixed_side == 1 || fixed_side == 2)

	let horiz = hv == 'h'
	let W = horiz ? 'w' : 'h' // measured/main-axis size prop
	let cs = ui.drag_or_hit(id, horiz ? 'x' : 'y')
	let s = ui.state(id)
	let measured_wh = (cs?.dragging ? cs[W] : null) ?? s[W]
	let max_size = (measured_wh ?? 1/0) - splitter_w
	assert(!unit || unit == 'px' || unit == 'fr')
	let fixed = unit == 'px'
	let snap_px = fixed ? 50 * dpr : 50
	if (fixed && measured_wh == null)
		ui.rebuild('measure') // needed or `collapsed` may start out wrong and stay wrong.
	if (s.size != null) {
		size = s.size
	} else {
		let saved_size = ui.saved_state[id]?.size
		if (saved_size != null)
			size = saved_size == 'inf' ? 1/0 : saved_size
	}
	let side_fr  = fixed ? 0 : (size ?? 0.5) // fr/px of the fixed_side pane
	let side_min = fixed ? (size ?? 0) * dpr : 0
	if (cs?.dragging) {
		if (cs.drag)
			cs[W] = s[W]
		let size_px = fixed ? side_min : round(side_fr * max_size)
		if (fixed && side_min == 1/0)
			size_px = max_size
		let delta = horiz ? cs.dx : cs.dy
		size_px += fixed_side == 2 ? -delta : delta // side 2 shrinks as the splitter moves toward it
		if (size_px < snap_px)
			size_px = 0
		else if (size_px > max_size - snap_px)
			size_px = max_size
		size_px = min(size_px, max_size)
		if (fixed)
			side_min = size_px
		else
			side_fr = size_px / max_size
		if (cs.drop) {
			s.size = fixed
				? side_min != 0 && side_min == max_size ? 1/0 : side_min / dpr
				: side_fr
			ui.save_state(id, 'size', s.size == 1/0 ? 'inf' : s.size)
		}
	}

	ui.hv(hv, split_fr, gap, align, valign)

	if (cs)
		ui.set_cursor(horiz ? 'col-resize' : 'row-resize')
	ui.measure(id)

	let other_side = 3 - fixed_side
	let collapsed_side = null
	if (fixed ? side_min == 0 : side_fr == 0)
		collapsed_side = fixed_side
	else if (fixed ? side_min == 1/0 || side_min == max_size : side_fr == 1)
		collapsed_side = other_side

	let other_fr = fixed ? 1 : 1 - side_fr
	if (fixed && collapsed_side == other_side) {
		side_fr = 1
		side_min = 0
		other_fr = 0
	}

	let [fr1, min1, fr2, min2] = fixed_side == 1
		? [side_fr, side_min, other_fr, 0]
		: [other_fr, 0, side_fr, side_min]

	split_stack.push(hv, id, collapsed_side, fr2, min2)

	ui.min_wh(horiz ? min1 : null, horiz ? null : min1)
	ui.sb(id+'.scrollbox1', fr1)

	return size
}

// bias split edge hit area towards the right/bottom because the left/top side
// usually contains a scrollbar and the split hit area  is on top so it
// interferes with that scrollbar.
let split_edge_hit_bias = 3
let split_thumb_hit_w = 4

ui.splitter = function() {

	ui.end_sb()

	let n = split_stack.length
	let hv             = split_stack[n-5]
	let id             = split_stack[n-4]
	let collapsed_side = split_stack[n-3]
	let fr2            = split_stack[n-2]
	let min2           = split_stack[n-1]
	let horiz = hv == 'h'
	let st = captured_or_hit(id) ? 'hover' : null

	let splitter_w = collapsed_side ? 0 : 1
	ui.min_wh(horiz ? splitter_w : null, horiz ? null : splitter_w)
	ui.stack('', 0, horiz ? 'l' : 's', horiz ? 's' : 't')
		if (collapsed_side) {
			let hit_w = split_thumb_hit_w * dpr
			let popup_offset = collapsed_side == 1 ? -hit_w : hit_w
			let popup_side = horiz
				? (collapsed_side == 1 ? 'il' : 'ir')
				: (collapsed_side == 1 ? 'it' : 'ib')
			let thumb_thickness = ui.sp2() + hit_w
			let thumb_length = 2*ui.sp8()
			ui.popup('', 'overlay', null, popup_side, 'c', 'hover_parent', null,
				horiz ? popup_offset : 0, horiz ? 0 : popup_offset)
				ui.min_wh(
					horiz ? thumb_thickness : thumb_length,
					horiz ? thumb_length : thumb_thickness)
				ui.stack(id, 1, 'c', 'c')
					ui[horiz ? 'mh' : 'mv'](
						collapsed_side == 1 ? hit_w : 0,
						collapsed_side == 1 ? 0 : hit_w)
					ui.stack('', 1, 's', 's')
						ui.bg('bg2', st)
					ui.end_stack()
				ui.end_stack()
			ui.end_popup()
		} else if (horiz) {
			ui.border('l', 'intense', st)
			hit_v_edge(id, split_edge_hit_bias)
			end_hit_v_edge()
		} else {
			ui.border('t', 'intense', st)
			hit_h_edge(id, split_edge_hit_bias)
			end_hit_h_edge()
		}
	ui.end_stack()

	ui.min_wh(horiz ? min2 : null, horiz ? null : min2)
	ui.sb(id+'.scrollbox2', fr2)
}

function end_split() {

	ui.end_sb()

	let hv = split_stack[split_stack.length-5]
	if (hv == 'h')
		ui.end_h()
	else
		ui.end_v()
	split_stack.length -= 5

}

ui.hsplit = function(...args) { return split('h', ...args) }
ui.vsplit = function(...args) { return split('v', ...args) }
ui.hvsplit = split

ui.end_hsplit = end_split
ui.end_vsplit = end_split
ui.end_hvsplit = end_split

//// SECTION -----------------------------------------------------------------

// collapsible section:
//	ui.begin_section (id, title=) -> ?
ui.begin_section = function(id, title) {
	let s = ui.state(id)
	if (ui.clicked(id))
		s.open = !s.open
	ui.v()
		ui.stack(id)
			ui.h()
				ui.icon('', 'chevron')
				ui.text('', title)
			ui.end_h()
		ui.end_stack()
	return s.open
}

ui.end_section = function() {
	ui.end_v()
}

//// MENU --------------------------------------------------------------------

/*

Menu keeps opened state and builds nothing while the menu is closed.
pass want_open = true to open it. the menu then opens at the pointer, or
next to its container when side is given, and focuses itself. to get the
focus back after the menu closes, call ui.focus() when the menu is not open
and ui.focus_inside(id) is true.

pass want_open = 'keyboard' to open at keyboard_target, a box command
index supplied on each build while the menu is open.

BUILD

	let picked_id = ui.menu(id, items, want_open, side, align, keyboard_target)
		items: [{id:, label:, [items:], [checked:], [disabled:]} | null, ...]
		-> id of the item picked in this pass, or null

	ui.menu             (id, items, want_open=, side=, align=, keyboard_target=)
	ui.menu_button      (id, icon=, text=, items, fr=0, align='l', valign='c', style='button', readonly=) -> picked_id
	ui.bare_menu_button (id, icon=, text=, items, fr=0, align='l', valign='c', readonly=) -> picked_id
	ui.menu_bar         (id, fr=1, gap=0, align='s', valign='s')


STATE

	ui.set_menu_open    (id, open)  open or close a menu
	ui.menu_open        (id) -> ?   check whether the menu is open
	ui.menu_picked      (id) -> item|null   item picked in this pass
	ui.menu_closed      (id) -> t|f   whether the menu closed in this pass

*/

// -> index of the next enabled item after item i (d = 1) or before it
// (d = -1), or of the first or last one when i is null. returns i at the
// ends.
function next_menu_item_i(items, i, d) {
	let j = i ?? (d > 0 ? -1 : items.length) // item index
	for (j += d; j >= 0 && j < items.length; j += d)
		if (items[j] && !items[j].disabled)
			return j
	return i
}

// sets ui.state(id).picked_id in the pass in which an item was picked, and
// ui.state(id).picked_checked to the new checked state of a checked item.
// escape, click outside the menu and its submenus: close.
function menu_update(id, s) {
	s.picked_id = null
	s.picked_item = null // the item picked in this pass, or null
	s.picked_checked = null
	s.closed = false // the menu closed in this pass
	s.hl_moved_by_key = false
	if (!s.open)
		return
	let focused = ui.focused(id)
	let escape = focused && ui.keydown('escape')
	if (escape)
		ui.capture_keys()
	// every box of the menu has an id starting with id+'.'.
	let is_outside = !hovers(id) && hit_match(id+'.') == null
	if (escape || (ui.click || ui.rightclick) && is_outside) {
		s.open = false
		s.closed = true
		return
	}
	let hl_is = s.hl_is
	if (ui.hit_leave(id+'.popup.0'))
		hl_is.length = 0
	let key_level = max(0, // level navigated by keys
		hl_is.length - (hl_is.at(-1) == null ? 2 : 1))
	let picked_item
	let want_close

	// walk the open levels: the menu and the submenus of highlighted items.
	let level_items = s.items // items of the open menu at level
	for (let level = 0; level_items; level++) {
		for (let i = 0; i < level_items.length; i++) {
			let item = level_items[i]
			if (!item)
				continue
			let item_id = id+'.item.'+item.id
			// pointer moved onto this item: highlight it, open its submenu.
			if (ui.hit_enter(item_id)) {
				hl_is.length = level + 1
				hl_is[level] = i
				if (item.items?.length && !item.disabled)
					hl_is.push(null)
			}
			if (clicked(item_id)
				&& !item.disabled && !item.items?.length
			) {
				picked_item = item
				want_close = item.checked == null
			}
		}
		if (focused && level == key_level) {
			let hl_i = hl_is[level] // highlighted item index
			let hl_item = level_items[hl_i]
			let is_hl_enabled = hl_item && !hl_item.disabled
			let d =
				ui.keydown('arrowdown') &&  1 ||
				ui.keydown('arrowup'  ) && -1 || 0
			if (d) {
				hl_is.length = level + 1
				hl_is[level] = next_menu_item_i(level_items, hl_i, d)
				s.hl_moved_by_key = true
				ui.capture_keys()
			} else if (is_hl_enabled && hl_item.items?.length
				&& (ui.keydown('arrowright') || ui.keydown('enter'))
			) {
				hl_is[level+1] = next_menu_item_i(hl_item.items, null, 1)
				s.hl_moved_by_key = true
				ui.capture_keys()
			} else if (level > 0 && ui.keydown('arrowleft')) {
				hl_is.length = level
				ui.capture_keys()
			} else if (is_hl_enabled && ui.keydown('enter')) {
				picked_item = hl_item
				want_close = true
				ui.capture_keys()
			} else if (is_hl_enabled && hl_item.checked != null
				&& ui.keydown(' ')
			) {
				picked_item = hl_item
			}
		}
		let open_item = hl_is.length > level + 1
			? level_items[hl_is[level]] : null
		level_items = open_item && !open_item.disabled
			? open_item.items : null
	}
	if (picked_item) {
		s.picked_id = picked_item.id
		s.picked_item = picked_item
		if (picked_item.checked != null)
			s.picked_checked = !picked_item.checked
	}
	if (want_close) {
		s.open = false
		s.closed = true
	}
}

function set_menu_open(id, s, open, open_by_key) {
	if (!!s.open == !!open)
		return
	s.open = open
	if (open) {
		s.open_by_key = !!open_by_key
		s.hl_is.length = 0
		s.x = ui.mx // pointer position when opened
		s.y = ui.my
		ui.focus(id)
	} else {
		s.closed = true
	}
}

ui.set_menu_open = function(id, open) {
	let s = ui.state_of(id)
	assert(s, 'set_menu_open(): menu not built: ', id)
	set_menu_open(id, s, open)
}

ui.menu_open = function(id) {
	return ui.state_of(id, 'open')
}

ui.menu_picked = function(id) {
	return ui.state_of(id, 'picked_item')
}

ui.menu_closed = function(id) {
	return ui.state_of(id, 'closed')
}

ui.menu =function(id, items, want_open, side, align, keyboard_target) {

		let s = ui.state(id, menu_update)
		s.items = items
		s.hl_is ??= [] // highlighted items indices, per submenu level
		if (want_open)
			set_menu_open(id, s, true, want_open == 'keyboard')
		if (!s.open)
			return s.picked_id
		let hl_is = s.hl_is

		function menu(level, items, side, align) {
			let radius = 0 // ui.sp()
			let flags = 'constrain change_side solid'
			if (level)
				flags += ' hover_parent'
			// one popup id per level: the popup keeps its side on its state.
			let popup_id = id+'.popup.'+level
			if (!level && s.open_by_key)
				ui.popup(popup_id, 'open', keyboard_target,
					side ?? 'b', align ?? '[', flags)
			else if (!level && !side)
				ui.popup(popup_id, 'open', 'screen', 'it', '[', flags, null,
					s.x, s.y)
			else
				ui.popup(popup_id, 'open', null, side, align, flags)
			ui.shadow('menu')
			ui.bb('bg1', null, 1, 'light', null, radius)
			ui.p(1)
			if (!level) {
				ui.focus_group(true, null, id)
				ui.focusable(id)
			}
			ui.sb_max_wh(null, screen_h - 2 * screen_margin)
			ui.sb(id+'.sb.'+level, 0, 'contain')
			ui.v()
			let i = 0
			for (let item of items) {
				if (!item) { // separator
					ui.mv(ui.sp())
					ui.min_h(1)
					ui.stack('', 0)
						ui.border('t', 'intense')
					ui.end_stack()
					i++
					continue
				}
				let first = i == 0
				let last = i == items.length-1
				let item_id = id+'.item.'+item.id
				if (item.action)
					item.menu_id = id
				let is_hl = hl_is[level] == i && !item.disabled
				let open = is_hl && hl_is.length > level + 1
				if (is_hl && s.hl_moved_by_key)
					ui.scroll_to_view_next_box()
				ui.stack(item_id)
					ui.pl(ui.em(1))
					ui.pr(ui.em(1))
					ui.pt(ui.sp2())
					ui.pb(ui.sp2() + (first ? 1 : 0))
					ui.bb(
						is_hl ? 'item' : 'bg1',
						is_hl ? 'focused item-selected item-focused' : null,
						first ? 'ltr' : last ? 'lbr' : '', null, null, radius)
					ui.h(1, ui.sp2())
						// check mark column, in the space left of the label.
						ui.min_w(ui.em(2) - ui.sp2())
						ui.stack('', 0, 'l', 'c')
							if (item.checked || item.icon) {
								if (item.disabled || (item.checked === false && item.icon))
									ui.color('text', 'readonly')
								ui.icon('', item.checked && !item.icon ? 'check' : item.icon)
							}
						ui.end_stack()
						if (item.disabled)
							ui.color('text', 'readonly')
						ui.text('', item.label, 1)
						if (item.shortcut) {
							ui.color('label', item.disabled ? 'readonly' : null)
							ui.text('', item.shortcut, 0)
						}
						if (item.items?.length) {
							ui.pl(ui.sp2())
							ui.stack('', 0)
								ui.color('label')
								ui.icon('', 'caret-right')
							ui.end_stack()
							if (open) {
								ui.m(-ui.sp(), -1)
								menu(level + 1, item.items, 'r', '[')
							}
						}
					ui.end_h()
					if (item.action)
						build_action_hint(item_id, item.action)
				ui.end_stack()
				i++
			}
			ui.end_v()
			ui.end_sb()
			if (!level)
				ui.end_focus_group()
			ui.end_popup()
		}
		menu(0, items, side, align)
		return s.picked_id
}

let open_menu_bars = [] // [menu bar id, ...] while building

ui.menu_button = function(
	id, icon, text, items, fr, align, valign, style, readonly
) {
	let menu_id = id+'.menu' // menu widget id
	let open = ui.menu_open(menu_id) // whether the menu is open
	let enter = !readonly && ui.focused(id)
		&& (ui.keydown('enter') || ui.keydown(' '))
	let toggle = !readonly && clicked(id) || enter
	let want_open = !readonly && ui.focused(id) // whether to open this menu
		&& ui.state_of(open_menu_bars.at(-1), 'want_open_menu')
	if (!readonly && ui.hit_enter(id)
		&& ui.focus_inside(open_menu_bars.at(-1))) {
		let s = ui.state_of(ui.focused_id) // focused widget state
		want_open = want_open || s?.update == menu_update && s.open
	}
	if (enter)
		ui.capture_keys()
	if (toggle)
		ui.set_menu_open(menu_id, !open)
	else if (open && !ui.focus_inside(id))
		ui.set_menu_open(menu_id, false)
	else if (want_open)
		ui.set_menu_open(menu_id, true)
	ui.focus_group(false, null, id)
	ui.stack(menu_id, fr ?? 0, align ?? 'l', valign ?? 'c')
		ui.button(id, icon, text, 1, 's', null, style, readonly)
		let picked_id = ui.menu(menu_id, items, false, 'b', '[')
		if (!ui.menu_open(menu_id) && ui.focus_inside(menu_id))
			ui.focus(id)
	ui.end_stack()
	ui.end_focus_group()
	return picked_id
}

ui.bare_menu_button = function(
	id, icon, text, items, fr, align, valign, readonly
) {
	return ui.menu_button(id, icon, text, items, fr, align, valign,
		'', readonly)
}

function menu_bar_update(id, s) {
	s.want_open_menu = false // open the focused menu button after navigation
	if (ui.click) {
		let group_i = focus_group_map.get(id) // focus group index
		if (group_i != null) {
			let end_i = focus_group_end(group_i) // focus group end index
			for (let hit_id of hit_state_map.keys()) {
				if (!clicked(hit_id))
					continue
				let i = focus_find(hit_id) // focusable index
				if (i == null || i <= group_i || i >= end_i)
					continue
				if (!ui.focus_inside(hit_id))
					ui.focus(hit_id)
				break
			}
		}
	} else if ((ui.keydown('arrowleft') || ui.keydown('arrowright'))
		&& ui.focus_inside(id)) {
		ui.state_of(ui.focused_id)
		let is_back = ui.keydown('arrowleft') // move to the previous item
		if (is_back || ui.keydown('arrowright')) {
			let group_i = focus_group_map.get(id) // menu bar group index
			let i0 = focus_find(ui.focused_id) // current focus record index
			let parent_i = focus_group_of(i0) // parent focus group index
			while (parent_i != group_i) {
				i0 = parent_i
				parent_i = focus_group_of(i0)
			}
			let i = next_focusable_after(group_i, i0, is_back) // focusable index
			if (i != null) {
				ui.focus(focusables[i+FOCUSABLE_ID], true)
				s.want_open_menu = true
				ui.capture_keys()
			}
		}
	}
}

ui.menu_bar = function(id, fr, gap, align, valign) {
	ui.state(id, menu_bar_update)
	open_menu_bars.push(id)
	ui.h(fr, gap, align, valign)
	ui.focus_group(false, null, id)
}

ui.end_menu_bar = function() {
	ui.end_focus_group()
	ui.end_h()
	open_menu_bars.pop()
}

//// LIST --------------------------------------------------------------------

/*

	ui.list  ui.hlist  ui.hvlist  (
		id, items, value=, field=, fr=1, align='s', valign='t', readonly=, opt=
	) -> value

		opt: {item_align, item_valign, item_fr, max_w,
	      item_pad_l, item_pad_r, item_pad_y, item_h, item_gap,
	      item_bg_color, item_color, build_item, build_value}

	ui.bare_list (id, items, value=, field=, fr=1, align='s', valign='t',
		readonly=, opt=) -> value

		a ui.list with no item backgrounds and a check mark before each
		selected item.

*/

function valid_list_index(i, items) {
	return items.length ? clamp(i, 0, items.length-1) : null
}

function next_list_item(items, item, d) {
	if (d == 1/0)
		return items.length ? items[items.length-1] : null
	let i = items.indexOf(item)
	i = i >= 0 ? i + d : d >= 0 ? 0 : items.length-1
	i = valid_list_index(i, items)
	return i != null ? items[i] : null
}

function pick_list_item(field, value, item) {
	if (field?.is_values)
		return field.toggle_item(value, item)
	if (field?.click_deselects && !field.not_null && item === value)
		return null
	return item
}

function list_update(id, s) {
	s.interaction_value = undefined
	if (s.readonly) {
		s.focused_item_changed = false
		s.picked = false
		return
	}
	let items = s.items
	let field = s.field
	let is_multi = field?.is_values
	let value = s.input_value
	let focused = ui.focused(id)
	let focused_item0 = s.focused_item
	let focused_item = focused_item0
	let d = 0
	if (focused) {
		let next_key = s.hv == 'h' ? 'arrowright' : 'arrowdown'
		let prev_key = s.hv == 'h' ? 'arrowleft'  : 'arrowup'
	 	d = (
				ui.keydown('home'  ) && -1/0 ||
				ui.keydown('end'   ) &&  1/0 ||
				ui.keydown(prev_key) &&   -1 ||
				ui.keydown(next_key) &&    1
			) || 0
		let page_direction = s.hv == 'v' && (
				ui.keydown('pageup'  ) && -1 ||
				ui.keydown('pagedown') &&  1
			) || 0
		if (page_direction) {
			d = page_direction
			if (items.length) {
				let viewport_h = ui.state_of(id+'.viewport', 'h')
				let row_h = (s.h + s.item_gap) / items.length
				d *= max(1, floor(viewport_h / row_h))
			}
		}
	}
	let focused_item_changed = d && 'key'
	let value_changed
	if (d) {
		focused_item = next_list_item(items, focused_item, d)
		if (!is_multi) {
			value = focused_item
			value_changed = 'key'
		}
		ui.capture_keys()
	}
	if (focused && items.includes(focused_item) && ui.keydown(' ')) {
		value = pick_list_item(field, value, focused_item)
		value_changed = 'key'
	}
	if (!field?.not_null && focused && ui.keydown('delete')) {
		value = null
		value_changed = 'key'
	}
	let i = 0
	for (let item of items) {
		let item_id = id+'.'+i
		if (clicked(item_id)) {
			ui.focus(id)
			focused_item = item
			focused_item_changed = 'click'
			value = pick_list_item(field, value, item)
			value_changed = 'click'
		}
		i++
	}
	s.focused_item_changed = focused_item0 !== focused_item
		? focused_item_changed : false
	s.focused_item = focused_item
	let has_enter = value != null && ui.focused(id)
		&& ui.keydown('enter')
	s.picked = !is_multi && value_changed == 'click' || !!has_enter
	if (has_enter)
		ui.capture_keys()
	set_interaction_value(id, s, value_changed ? value : undefined)
}
function build_list_value(value, field, fr, align, valign, max_w) {
	ui.text('', field ? field.to_text(value) : value,
		fr, align, valign, max_w)
}

ui.list_item = function(item, field, opt, state, align, sides) {
	let has_bg = state & (STATE_ITEM_FOCUSED | STATE_ITEM_SELECTED)
	let bg = opt?.item_bg_color ?? (has_bg ? 'item' : 'bg')
	ui.bb(bg, state, sides, null, null, ui.sp05())
	ui.color(opt?.item_color ?? 'text', state)
	let build_value = opt?.build_value ?? field?.build_value ?? build_list_value
	build_value(item, field, 0, align, opt?.item_valign ?? 'c', opt?.max_w)
}

ui.bare_list_item = function(item, field, opt, state, align) {
	let color = opt?.item_color ?? 'text'
	// check mark column: blank for unselected items.
	ui.h(1, ui.sp2())
		ui.min_w(ui.em(2) - ui.sp2())
		ui.stack('', 0, 'l', 'c')
			if (state & STATE_ITEM_SELECTED) {
				ui.color(color, state)
				ui.icon('', 'check')
			}
		ui.end_stack()
		ui.color(color, state)
		let build_value = opt?.build_value ?? field?.build_value ?? build_list_value
		build_value(item, field, 1, align, opt?.item_valign ?? 'c', opt?.max_w)
	ui.end_h()
}

function hvlist(hv, id, items, value, field,
	fr, align, valign, readonly, opt, build_item
) {
	field ??= input_field(id)
	build_item = opt?.build_item ?? build_item ?? ui.list_item
	hv = hv || 'v'
	assert(hv == 'v' || hv == 'h')
	readonly ??= field?.readonly
	let s = ui.state(id)
	s.items = items
	s.readonly = readonly
	s.hv = hv
	ui.state(id, list_update)
	value = set_value(id, s, value, field)
	let is_multi = field?.is_values
	let focused_item = s.focused_item
	if (!is_multi && items.includes(value))
		focused_item = value
	else if (!items.includes(focused_item))
		focused_item = is_multi
			? items.find(item => field.has_item(value, item)) ?? items[0]
			: null
	s.focused_item = focused_item
	ui.focusable(id)
	let list_focused = ui.focused(id)
	// reveal the focused item on tab-focusing the list and on arrow keys.
	// a clicked item is excepted to avoid shifting it under the mouse pointer.
	let reveal_fi = ui.focusing(id) || s.focused_item_changed == 'key'
	ui.hv(hv, fr, opt?.item_gap,
		align  ?? (hv == 'v' ? 's' : 'l'),
		valign ?? (hv == 'v' ? 't' : 'c'))
	if (!readonly && hv == 'v') {
		s.item_gap = opt?.item_gap ?? 0 // for page navigation
		ui.measure(id)
		ui.measure_viewport(id+'.viewport')
	}
	let i = 0
	for (let item of items) {
		let item_id = id+'.'+i
		ui.p(
			opt?.item_pad_l ?? ui.sp(),
			opt?.item_pad_y ?? ui.sp05(),
			opt?.item_pad_r ?? opt?.item_pad_l ?? ui.sp())
		if (item === focused_item && reveal_fi)
			ui.scroll_to_view_next_box()
		ui.min_h(opt?.item_h)
		ui.stack(item_id, opt?.item_fr, 's', hv == 'v' ? 't' : 's')
			let item_focused = item === focused_item
			let item_selected = is_multi
				? field.has_item(value, item) : item === value
			let item_text_color_state =
				(readonly ? STATE_READONLY : 0)
				| (!readonly && hit(item_id) ? STATE_HOVER : 0)
			let item_color_state = item_text_color_state
				| (list_focused && (item_focused || item_selected)
					? STATE_FOCUSED : 0)
				| (item_focused ? STATE_ITEM_FOCUSED : 0)
				| (item_selected ? STATE_ITEM_SELECTED : 0)
			// TODO: remove this rounded corners hack
			let sides = !opt?.item_gap ? null
				: items.length == 1 ? true
				: !i ? '-r' : i == items.length-1 ? '-l' : null
			let align = opt?.item_align ?? field?.align ?? (hv == 'v' ? 'l' : 'c')
			build_item(item, field, opt, item_color_state, align, sides)
			if (item_focused)
				ui.focus_ring(id)
		ui.end_stack()
		i++
	}
	ui.end()
	return ui.value(id)
}
ui.hvlist = hvlist
ui.list  = hvlist.bind(null, 'v')
ui.hlist = hvlist.bind(null, 'h')

ui.bare_list = function(
	id, items, value, field, fr, align, valign, readonly, opt
) {
	return hvlist('v', id, items, value, field,
		fr, align, valign, readonly, opt, ui.bare_list_item)
}

//// LABEL -------------------------------------------------------------------

// A clickable text that focuses an input.
//
//	ui.label (for_id, s=, fr=1, align='l', valign='c')
//
ui.label = function(for_id, s, fr, align, valign) {
	let id = for_id+'.label'
	ui.color('text', hit(id) ? 'hover' : null)
	ui.text(id, s, fr, align ?? 'l', valign ?? 'c')
}

//// ERROR_LABEL -------------------------------------------------------------

// Show input validation results / errors.
//
//	ui.error_label (for_id, mode='first_error', fr=1, align='l', valign='c')

function input_errors(id) {
	let s = ui.state_of(id+'.field_input')
	if (s?.nav)
		return (s.ri != null && s.nav.cell_errors[s.field.fi]?.[s.ri])
			|| empty_array
	return ui.state_of(id, 'validation')?.results ?? empty_array
}

ui.error_label = function(for_id, mode, fr, align, valign, results) {
	mode ??= 'first_error'
	ui.v(fr, ui.sp05(), align ?? 'l', valign ?? 'c')
	let text_n = 0
	for (let result of results ?? input_errors(for_id)) {
		let is_shown = mode == 'all' ? true
			: mode == 'all_checked' ? result.checked
			: result.failed && (mode == 'all_errors' || !text_n)
		if (!is_shown)
			continue
		ui.h(0, ui.sp05(), 's', 'c')
			if (result.failed) {
				ui.color('error-text')
				ui.text_w(ui.em())
				ui.icon('', 'x', 0, 'c', 'c', ui.em())
			} else if (result.checked) {
				ui.color('green-text')
				ui.text_w(ui.em())
				ui.icon('', 'check', 0, 'c', 'c', ui.em())
			} else {
				ui.min_wh(ui.em(), ui.em())
				ui.box()
			}
			ui.small()
			ui.color(result.failed ? 'error-text'
				: result.checked ? 'text' : 'text')
			let err = result.failed ? result.error : result.rule_text
			ui.text('', err, 0, 's', 'c')
		ui.end_h()
		text_n++
	}
	if (!text_n) {
		ui.min_h(ui.line_h())
		ui.box()
	}
	ui.end_v()
}

ui.error_popup = function(id, anchor_i, dropdown_id) {
	let side = 'b'
	// keep off the open picker, which is placed below the anchor when there's room.
	if (dropdown_id != null && ui.dropdown_open(dropdown_id)) {
		let picker_side = ui.state_of(dropdown_id+'.popup', 'side')
		side = picker_side == POPUP_SIDE_TOP ? 'b' : 't'
	}
	ui.mv(ui.sp())
	ui.p(ui.sp2(), ui.sp())
	ui.popup(id, 'tooltip', anchor_i, side, '[', 'change_side constrain')
	ui.bb_tooltip('bg1', null, 'intense', 'focused', ui.sp05())
}

//// INPUT -------------------------------------------------------------------

/*

TEXT INPUTS

	ui.input          (id, v=, field=, fr=1, align='s', valign='c', text_align='s', no_box=, readonly=) -> v
	ui.password_input (id, v=, field=, fr=1, align='s', valign='c', text_align='s', no_box=, readonly=) -> v

*/

ui.input_h_em = 2
ui.input_h_thin_em = 1.5 // thin pill-shaped inputs
ui.input_h = thin => ui.em(thin ? ui.input_h_thin_em : ui.input_h_em)
ui.input_min_w_em = 10
ui.input_max_w_em = 12
ui.input_max_popup_w_em = 24

let input_pad_x_em = 0.5
let input_pad_y_em = 0.5

ui.input = function(id, value, field, fr, align, valign, text_align, no_box,
	readonly) {
	field ??= input_field(id)
	if (clicked(id+'.label')) {
		ui.focus(id)
		ui.select_text(id, 0, 1/0)
	}
	readonly ??= field?.readonly
	let focused = ui.focused(id)
	let text_w = next_min_w ?? ui.em(ui.input_min_w_em)
	next_min_w = null
	if (!no_box) {
		ui.default_min_h(ui.input_h())
		ui.stack('', fr ?? 1, align ?? 's', valign ?? 'c')
		let state =
			(readonly ? STATE_READONLY : 0)
			| (focused ? STATE_FOCUSED : 0)
		ui.shadow('input')
		ui.bb('input', state, 1, 'intense', state)
		ui.ph(ui.em(input_pad_x_em))
		ui.color('text', state)
	}
	ui.text_w(text_w)
	value = ui.text_editable(id, value, no_box ? fr : 1,
		text_align ?? 's', 'c', null, field, readonly)
	if (!no_box)
		ui.end_stack()
	return value
}

ui.password_input = function(
	id, value, field, fr, align, valign, text_align, no_box, readonly
) {
	field ??= input_field(id) ?? ui.create_field({type: 'password'})
	return ui.input(id, value, field, fr, align, valign, text_align, no_box,
		readonly)
}

//// APPLY INPUT -------------------------------------------------------------

/*

Apply button for any input. Publishes the input's value under its own id but
only when pressing the Apply button. Good for slow ops that can't run on each
keystroke or slider move but are wired to react to input changes like nav
param inputs that would refresh a grid on every keystroke.

	ui.apply_input (id, input_id, v=, field=, fr=0, align='l', valign='c', readonly=) -> v

Make a focus group around the input and the apply button and inside it call:

	ui.default_button(id+'.apply')

*/

function apply_input_update(id, s) {
	s.interaction_value = undefined
	if (s.readonly)
		return
	if (!ui.button_clicked(id+'.apply'))
		return
	let value = ui.value(s.input_id)
	if (value === undefined)
		return
	set_interaction_value(id, s, value)
}

ui.apply_input = function(id, input_id, value, field, fr, align, valign,
	readonly) {
	let s = ui.state(id, apply_input_update) // applied value and validation
	field ??= input_field(id) ?? input_field(input_id)
	readonly ??= field?.readonly
	s.input_id = input_id // target input id
	s.readonly = readonly
	set_value(id, s, value, field)
	let no_value = ui.value(input_id) === undefined
	let no_apply = readonly || no_value
	ui.button(id+'.apply', 'check', S('apply', 'Apply'),
		fr, align, valign, null, no_apply)
	return ui.value(id)
}

//// NUM_SLIDER --------------------------------------------------------------

// ui.num_slider (id, v=, field=, fr=1, align='s', valign='c', readonly=) -> v

function num_slider_update(id, s) {

	s.interaction_value = undefined

	let input_id = id+'.input'
	let field = s.field

	if (clicked(id+'.label')) {
		if (s.readonly) {
			ui.focus(input_id)
			ui.select_text(input_id, 0, 1/0)
		} else {
			ui.focus(id)
		}
	}
	if (ui.focused(id) && ui.keydown('ctrl c'))
		copy_input_value(field, s.input_value)
	if (s.readonly)
		return

	let from = field.slider_min ?? field.min ?? 0
	let to = field.slider_max ?? field.max ?? 1
	let p_min = slider_p(field.min ?? from, from, to)
	let p_max = slider_p(field.max ?? to, from, to)
	let focused = ui.focused(s.editing ? input_id : id)
	if (focused
		&& (ui.keydown('f2') || ui.keydown('enter') || ui.dblclicked(id))
	) {
		s.editing = !s.editing
		if (s.editing) {
			ui.select_text(input_id, 0, 1/0)
			ui.focus(input_id)
		} else {
			ui.focus(id)
		}
		ui.capture_keys()
	} else if (s.editing && focused && ui.keydown('escape')) {
		s.editing = false
		ui.focus(id)
		ui.capture_keys()
	} else if (s.editing && !focused) {
		s.editing = false
	}

	let interaction_value = ui.interaction_value(input_id)

	if (!s.editing) {
		let cs = ui.drag(id+'.handle')
		let d = focused &&
			(ui.keydown('arrowright') && 1 ||
				ui.keydown('arrowleft') && -1)
		if (d)
			ui.capture_keys()
		let input_value
		if (cs?.cancel) {
			interaction_value = cs.value0
		} else if (cs) {
			if (cs.drag) {
				let p = clamp(slider_p(s.input_value, from, to), p_min, p_max)
				cs.x0 = lerp(p, 0, 1, 0, s.w)
				cs.value0 = s.input_value
				ui.focus(id)
			}
			let p = clamp((cs.x0 + cs.dx) / s.w, p_min, p_max)
			input_value = lerp(p, 0, 1, from, to)
		} else if (d) {
			let p = clamp(slider_p(s.input_value, from, to)
				+ d * (ui.keypressed('shift') ? .01 : .1), p_min, p_max)
			input_value = lerp(p, 0, 1, from, to)
		} else if (focused && ui.keydown('delete')) {
			input_value = null
		}
		if (input_value !== undefined)
			interaction_value = snap_slider_value(input_value, field, from, to)
		if (hit(id+'.handle') || cs)
			ui.set_cursor('ew-resize')
	}
	set_interaction_value(id, s, interaction_value)
}
ui.num_slider = function(id, value, field, fr, align, valign, readonly) {
	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({
		type: 'number',
		min: 0,
		max: 1,
		decimals: 2,
	})
	readonly ??= field.readonly
	s.readonly = readonly
	let from = field.slider_min ?? field.min ?? 0
	let to = field.slider_max ?? field.max ?? 1
	s = ui.state(id, num_slider_update)
	value = set_value(id, s, value, field)

	let p_min = slider_p(field.min ?? from, from, to)
	let p_max = slider_p(field.max ?? to, from, to)
	let p = clamp(slider_p(value, from, to), p_min, p_max)
	let input_id = id+'.input'
	let show_input = s.editing || readonly
	let focused = ui.focused(show_input ? input_id : id)
	ui.focus_group(false, null, id) // make default_button work!
	if (!show_input)
		ui.focusable(id)
	if (!readonly) {
		ui.capture_enter(s.editing ? input_id : id)
		if (s.editing)
			ui.capture_escape(input_id)
	}

	fr ??= 1
	align ??= 's'
	valign ??= 'c'
	let min_w = next_min_w ?? ui.em(ui.input_min_w_em)
	next_min_w = null

	let text = field.to_text(value)

	ui.default_min_h(ui.input_h())
	ui.stack(id, fr, align, valign)
		let state =
			(readonly ? STATE_READONLY : 0)
			| (focused ? STATE_FOCUSED : 0)
		ui.shadow('input')
		ui.bb('input', state, 1, 'intense', state)
		ui.p(1)
		ui.h(0, 0, 's', 's')
			ui.stack('', p_min, 's', 's')
			ui.end_stack()
			ui.stack('', p - p_min, 's', 's')
				ui.bb('bg3', readonly ? 'readonly' : null)
			ui.end_stack()
			ui.stack('', 1 - p, 's', 's')
				if (!show_input) {
					hit_v_edge(id+'.handle')
					end_hit_v_edge()
				}
			ui.end_stack()
		ui.end_h()
		ui.ph(ui.em(input_pad_x_em))
		ui.color('text', state)
		ui.text_w(min_w)
		if (show_input)
			ui.text_editable(input_id, value, 1, 'sr', 'c', null, field,
				readonly)
		else
			ui.text('', text, 1, 'sr', 'c')
		ui.measure(id)
	ui.end_stack()
	ui.end_focus_group()

	return ui.value(id)
}

//// SLIDER ------------------------------------------------------------------

// ui.slider (id, v=, field=, fr=1, align='s', valign='c', readonly=) -> v

function compute_step_and_range(
	wanted_n, min, max, scale_base, scales, min_step
) {
	scale_base = scale_base || 10
	scales = scales || [1, 2, 2.5, 5]
	let d = max - min
	let min_scale_exp = floor((d ? logbase(d, scale_base) : 0) - 2)
	let max_scale_exp = floor((d ? logbase(d, scale_base) : 0) + 2)
	let n0, step
	for (let scale_exp = min_scale_exp; scale_exp <= max_scale_exp; scale_exp++) {
		for (let scale of scales) {
			let step1 = scale_base ** scale_exp * scale
			let n = d / step1
			if (n0 == null || abs(n - wanted_n) < n0) {
				if (floor(step1 / min_step) == step1 / min_step) {
					n0 = n
					step = step1
				}
			}
		}
	}
	min = ceil  (min / step) * step
	max = floor (max / step) * step
	return [step, min, max]
}

let SLIDER_ID         = BOX_ARGS+0
let SLIDER_MIN        = BOX_ARGS+1 // display range slider_min, not min
let SLIDER_MAX        = BOX_ARGS+2 // display range slider_max, not max
let SLIDER_DECIMALS   = BOX_ARGS+3
let SLIDER_P          = BOX_ARGS+4 // progress
let SLIDER_FIELD_MIN  = BOX_ARGS+5
let SLIDER_FIELD_MAX  = BOX_ARGS+6
let SLIDER_MARKERS    = BOX_ARGS+7
let SLIDER_SCALE_BASE = BOX_ARGS+8
let SLIDER_SCALES     = BOX_ARGS+9
let SLIDER_SCALE      = BOX_ARGS+10
let SLIDER_STATE      = BOX_ARGS+11

let SLIDER_HOVER          = 1
let SLIDER_FOCUSED        = 2
let SLIDER_FOCUSED_BY_KEY = 4
let SLIDER_READONLY       = 8

ui.slider_mark_w_em = 2
ui.slider_thumb_r_em = .6
ui.slider_shaft_h_em = 0.2

let slider = {ID: SLIDER_ID}

function slider_p(value, from, to) {
	return isnum(value) ? clamp(lerp(value, from, to, 0, 1), 0, 1) : .5
}

function snap_slider_value(value, field, from, to) {
	if (value != null) {
		let step = field.scale * 10**-(field.decimals ?? 2)
		value = round(value / step) * step
		value = clamp(value, field.min ?? from, field.max ?? to)
	}
	return value
}

function slider_update(id, s) {

	s.interaction_value = undefined

	if (clicked(id+'.label'))
		ui.focus(id)

	let field = s.field
	if (ui.focused(id) && ui.keydown('ctrl c'))
		copy_input_value(field, s.input_value)
	if (s.readonly)
		return
	let slider_min = field.slider_min ?? field.min ?? 0
	let slider_max = field.slider_max ?? field.max ?? 1
	let p_min = slider_p(field.min ?? slider_min, slider_min, slider_max)
	let p_max = slider_p(field.max ?? slider_max, slider_min, slider_max)
	let track_x = (s.x ?? 0) + s.pad_x
	let track_w = (s.w ?? 0) - 2*s.pad_x

	let cs = captured(id)
	let focused = ui.focused(id)
	let d = focused &&
		(ui.keydown('arrowright') && 1 || ui.keydown('arrowleft') && -1)
	if (d)
		ui.capture_keys()
	let value

	if (cs) {
		if (ui.click) // the hit phase captured it this frame
			cs.value0 = s.input_value
		let p = clamp((ui.mx - track_x) / track_w, p_min, p_max)
		value = lerp(p, 0, 1, slider_min, slider_max)
	} else if (d) {
		let p = slider_p(s.input_value, slider_min, slider_max)
			+ d * (ui.keypressed('shift') ? .01 : .1)
		value = lerp(clamp(p, p_min, p_max), 0, 1,
			slider_min, slider_max)
	} else if (!field.not_null && focused && ui.keydown('delete')) {
		value = null
	}
	if (cs?.cancel)
		set_interaction_value(id, s, cs.value0)
	else if (value !== undefined)
		set_interaction_value(id, s,
			snap_slider_value(value, field, slider_min, slider_max))
}
slider.create = function(cmd, id, value, field, fr, align, valign, readonly) {

	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({
		type: 'number',
		min: 0,
		max: 1,
		decimals: 2,
	})
	readonly ??= field.readonly
	s.readonly = readonly
	ui.focusable(id)

	let slider_min = field.slider_min ?? field.min ?? 0
	let slider_max = field.slider_max ?? field.max ?? 1
	let decimals = field.decimals ?? 2
	let markers = (field.slider_markers ?? true) ? 1 : 0
	let scale_base = field.slider_scale_base ?? 10
	let scales = field.slider_scales ?? 0

	fr ??= 1
	align ??= 's'
	valign ??= 'c'
	let min_w = next_min_w ?? ui.em(ui.input_min_w_em)
	let min_h = next_min_h ?? ui.em((markers ? 2.8 : 1.2))
	next_min_w = null
	next_min_h = null

	let pad_x = markers ? ui.sp8() : ui.sp2()

	s.pad_x = pad_x
	ui.state(id, slider_update)
	value = set_value(id, s, value, field)

	let p_min = slider_p(field.min ?? slider_min, slider_min, slider_max)
	let p_max = slider_p(field.max ?? slider_max, slider_min, slider_max)
	let p = clamp(slider_p(value, slider_min, slider_max), p_min, p_max)
	let hs = !readonly && hit(id)
	let cs = !readonly && captured(id)
	let focused = ui.focused(id)

	ui.stack()

		ui.p(pad_x, ui.sp05())
		ui.min_wh(min_w, min_h)
		let i = ui_cmd_box_begin(cmd, fr, align, valign)
		a[n++] = id
		a[n++] = slider_min
		a[n++] = slider_max
		a[n++] = decimals
		a[n++] = round(p * 32767)
		a[n++] = field.min ?? slider_min
		a[n++] = field.max ?? slider_max
		a[n++] = markers
		a[n++] = scale_base ?? 10
		a[n++] = scales ?? 0
		a[n++] = field.scale
		a[n++] = (hs ? SLIDER_HOVER : 0)
			| (focused ? SLIDER_FOCUSED : 0)
			| (focused && ui.focused_by_key ? SLIDER_FOCUSED_BY_KEY : 0)
			| (readonly ? SLIDER_READONLY : 0)
		ui_cmd_box_end(i)

		ui.measure(id)

	ui.end_stack()

	if (!markers && (hs || cs) && isnum(value)) {
		ui.m(ui.sp2())
		ui.p(ui.sp2(), ui.sp())
		let track_w = (s.w ?? 0) - 2*pad_x
		let ox = round((p - .5) * track_w)
		ui.popup(id+'.popup', 'tooltip', i,
				't', 'c', 'change_side constrain', null, ox)
			ui.bb_tooltip('info', null, 'light', null, ui.sp05())
			ui.text('', field.to_text(value))
		ui.end_popup()
	}

	return ui.value(id)
}

slider.draw = function(a, i) {

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]

	let slider_min = a[i+SLIDER_MIN]
	let slider_max = a[i+SLIDER_MAX]
	let field_min  = a[i+SLIDER_FIELD_MIN]
	let field_max  = a[i+SLIDER_FIELD_MAX]
	let scale      = a[i+SLIDER_SCALE]
	let decimals   = a[i+SLIDER_DECIMALS]
	let min_step = scale * 10**-decimals

	let p       = a[i+SLIDER_P] / 32767
	let p_min   = slider_p(field_min, slider_min, slider_max)
	let markers = a[i+SLIDER_MARKERS]
	let state   = a[i+SLIDER_STATE]
	let readonly = state & SLIDER_READONLY
	let hs      = !readonly && state & SLIDER_HOVER
	let focused = state & SLIDER_FOCUSED
	let by_key  = state & SLIDER_FOCUSED_BY_KEY
	let color_state = STATE_ITEM_SELECTED |
		(readonly ? STATE_READONLY : hs ? STATE_HOVER : 0)

	let shaft_h = round(ui.em(ui.slider_shaft_h_em))
	let r = round(shaft_h / 2) // shaft corner radius
	let thumb_r = ui.em(ui.slider_thumb_r_em)
	let margin_x = 0

	y += h - r - thumb_r
	x += margin_x
	w -= 2 * margin_x

	let thumb_cx = x + p * w
	let thumb_cy = y + r

	// draw shaft bg
	bg_path(cx, x - r, y, x + w + r, y + 2*r, BORDER_SIDE_ALL, 1000)
	cx.fillStyle = color_css('bg2', color_state)
	cx.fill()

	// draw snapping dots
	if (min_step / (slider_max - slider_min) * w > 8 * dpr) {
		let v1 = max(field_min, slider_min)
		let v2 = min(field_max, slider_max)
		let k1 = floor(v1 / min_step) + 1
		let k2 = ceil(v2 / min_step) - 1
		cx.beginPath()
		for (let k = k1 - 1; k <= k2 + 1; k++) {
			let v = k < k1 ? v1 : k > k2 ? v2 : k * min_step
			let dot_x = x + lerp(v, slider_min, slider_max, 0, w)
			cx.moveTo(dot_x + shaft_h, thumb_cy)
			cx.arc(dot_x, thumb_cy, .75 * dpr, 0, 2 * PI)
		}
		cx.fillStyle = color_css('thumb')
		cx.fill()
	}

	// draw hot shaft
	bg_path(cx, x + p_min * w - r, y, thumb_cx, y + 2*r, BORDER_SIDE_ALL, 1000)
	cx.fillStyle = color_css('toggle', color_state)
	cx.fill()

	// draw shaft border
	bg_path(cx, x + .5 - r, y + .5, x + w - .5 + r, y + 2*r - .5, BORDER_SIDE_ALL, 1000)
	cx.strokeStyle = color_css('light')
	cx.stroke()

	// draw focus ring under thumb
	if (focused) {
		let color = color_obj('item', 'item-focused item-selected focused')
		cx.fillStyle = hsl_adjust(color, 1, 1, 1, .5)
		cx.beginPath()
		cx.arc(thumb_cx, thumb_cy, thumb_r * 2, 0, 2 * PI)
		cx.fill()
		if (by_key) {
			cx.beginPath()
			cx.arc(thumb_cx, thumb_cy, thumb_r * 2 - 2, 0, 2 * PI)
			cx.strokeStyle = color_css('max')
			cx.stroke()
		}
	}

	// draw thumb
	cx.fillStyle = color_css('toggle', color_state)
	set_shadow('button')
	cx.beginPath()
	cx.arc(thumb_cx, thumb_cy, thumb_r, 0, 2 * PI)
	cx.fill()
	reset_shadow()

	if (markers) {

		let scale_base = a[i+SLIDER_SCALE_BASE]
		let scales     = a[i+SLIDER_SCALES]

		let max_n = floor(w / ui.em(ui.slider_mark_w_em))
		let [step, min, max] = compute_step_and_range(
			max_n, slider_min, slider_max, scale_base, scales, min_step)

		let color = color_obj('label')
		cx.textAlign = 'center'
		let m = measure_text(' ')
		let asc = m.fontBoundingBoxAscent
		let dsc = m.fontBoundingBoxDescent
		let x0 = x

		let v = lerp(p, 0, 1, slider_min, slider_max)
		let vx = round(x0 + lerp(v, slider_min, slider_max, 0, w)) + .5

		for (let v = min; v <= max; v += step) {
			let x = round(x0 + lerp(v, slider_min, slider_max, 0, w)) + .5

			// shadow markers that are too close to the current value.
			let alpha = clamp(abs(vx - x) / ui.em(3) - .7, 0, 1)

			let c = hsl_adjust(color, 1, 1, 1, alpha)
			cx.fillStyle  = c
			cx.strokeStyle = c

			cx.beginPath()
			cx.moveTo(x, round(y - ui.em(1.0)) + .5)
			cx.lineTo(x, round(y - ui.em(0.6)) + .5)
			cx.stroke()

			let s = dec(v / scale, decimals)
			cx.fillText(s, x, y - ui.em(1.2)) //  - asc - dsc)
		}

		// show a marker for the current value
		{
			let x = vx
			cx.fillStyle   = color_css('text')
			cx.strokeStyle = color_css('text')

			cx.beginPath()
			cx.moveTo(x, round(y - ui.em(1.0)) + .5)
			cx.lineTo(x, round(y - ui.em(0.6)) + .5)
			cx.stroke()

			let s = dec(v / scale, decimals)
			cx.fillText(s, x, y - ui.em(1.2)) //  - asc - dsc)
		}

	}

}

ui.box_widget('slider', slider)

//// TOGGLE ------------------------------------------------------------------

// ui.toggle (id, on=, field=, fr=0, align='l', valign='c', readonly=) -> on

let TOGGLE_ID    = BOX_ARGS+0
let TOGGLE_STATE = BOX_ARGS+1

let TOGGLE_ON      = 1
let TOGGLE_HOVER   = 2
let TOGGLE_FOCUSED = 4
let TOGGLE_READONLY = 8
let TOGGLE_NULL    = 16

ui.capture_keydown(' ')

// pill shape shared by toggle's own body and its larger focus ring.
function toggle_path(cx, x, y, w, h) {
	cx.beginPath()
	cx.roundRect(x, y, w, h, 1000)
}

let toggle = {}

function toggle_update(id, s) {
	s.interaction_value = undefined
	let interaction_value
	if (clicked(id+'.label'))
		ui.focus(id)
	if (s.readonly)
		return
	let hs = hit(id) || hit(id+'.label')
	let focused = ui.focused(id)
	if ((hs && ui.click) || (focused && ui.keydown(' ')))
		interaction_value = !s.input_value
	else if (!s.field.not_null && focused && ui.keydown('delete'))
		interaction_value = null
	set_interaction_value(id, s, interaction_value)
}

function set_toggle_state(id, on, field, readonly) {
	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({type: 'bool'})
	readonly ??= field.readonly
	s.readonly = readonly
	s = ui.state(id, toggle_update)
	set_value(id, s, on, field)
	return s
}

function toggle_create(
	cmd, id, on, field, fr, align, valign, readonly
) {
	let s = set_toggle_state(id, on, field, readonly)
	ui.focusable(id)
	on = s.input_value
	readonly = s.readonly
	let hs = hit(id) || hit(id+'.label')
	let focused = ui.focused(id)
	let i = ui_cmd_box_begin(cmd, fr ?? 0, align ?? 'l', valign ?? 'c')
	a[n++] = id
	a[n++] = (on ? TOGGLE_ON : 0) | (on == null ? TOGGLE_NULL : 0) |
		(hs ? TOGGLE_HOVER : 0) |
		(focused && ui.focused_by_key ? TOGGLE_FOCUSED : 0) |
		(readonly ? TOGGLE_READONLY : 0)
	ui_cmd_box_end(i)
	return ui.value(id)
}

toggle.create = function(
	cmd, id, on, field, fr, align, valign, readonly
) {
	next_min_w ??= ui.em(2.25)
	next_min_h ??= ui.em(1.25)
	return toggle_create(cmd, id, on, field, fr, align, valign, readonly)
}
toggle.ID = TOGGLE_ID

toggle.draw = function(a, i) {

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]
	let flags = a[i+TOGGLE_STATE]
	let on = flags & TOGGLE_ON
	let readonly = flags & TOGGLE_READONLY
	let hs = !readonly && flags & TOGGLE_HOVER
	let focused = flags & TOGGLE_FOCUSED

	// focus ring
	if (focused) {
		let m = 3
		toggle_path(cx, x - m, y - m, w + 2*m, h + 2*m)
		cx.strokeStyle = color_css('max', null)
		cx.lineWidth = 1
		cx.stroke()
	}

	// button
	toggle_path(cx, x, y, w, h)
	let state =
		(on ? STATE_ITEM_SELECTED : 0) |
		(hs ? STATE_HOVER         : 0) |
		(readonly ? STATE_READONLY : 0)
	cx.fillStyle = color_css('toggle', state)
	cx.fill()

	// little border because unchecked box it's hard to see
	cx.strokeStyle = color_css('intense')
	cx.stroke()


	// thumb
	cx.beginPath()
	let cx1 = on ? x + w - h / 2 : x + h / 2
	let cy1 = y + h / 2
	cx.arc(cx1, cy1, h * .35, 0, 2 * PI)
	cx.closePath()
	set_shadow('thumb')
	cx.fillStyle = color_css('thumb',
		readonly ? STATE_READONLY : hs ? STATE_HOVER : 0)
	cx.fill()
	reset_shadow()

}

ui.box_widget('toggle', toggle)

//// CHECKBOX ----------------------------------------------------------------

/*

	ui.checkbox      (id, on=, field=, fr=0, align='l', valign='c', readonly=) -> on
	ui.toggle_button (id, on=, text=, field=, fr=0, align='l', valign='c', readonly=) -> on

*/

let checkbox = {...toggle}

checkbox.create = function(
	cmd, id, on, field, fr, align, valign, readonly
) {
	next_min_w ??= ui.em(1.2)
	next_min_h ??= ui.em(1.2)
	return toggle_create(cmd, id, on, field, fr, align, valign,
		readonly)
}

checkbox.draw = function(a, i) {

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]
	let flags = a[i+TOGGLE_STATE]
	let on = flags & TOGGLE_ON
	let is_null = flags & TOGGLE_NULL
	let readonly = flags & TOGGLE_READONLY
	let hs = !readonly && flags & TOGGLE_HOVER
	let focused = flags & TOGGLE_FOCUSED

	let state =
		(on ? STATE_ITEM_SELECTED : 0) |
		(hs ? STATE_HOVER         : 0) |
		(readonly ? STATE_READONLY : 0)

	// focus ring
	if (focused) {
		let m = 3
		cx.beginPath()
		cx.roundRect(x - m, y - m, w + 2*m, h + 2*m, 1 + m * dpr)
		cx.strokeStyle = color_css('max', null)
		cx.lineWidth = 1
		cx.stroke()
	}

	cx.save()
	cx.translate(x, y)

	// check box
	cx.beginPath()
	cx.roundRect(0, 0, w, h, 2.5 * dpr)
	cx.fillStyle = color_css('toggle', state)
	cx.fill()

	cx.translate(0.5, 0.5)

	// check mark or question mark
	if (on || is_null) {
		cx.beginPath()
		cx.scale(dpr, dpr)
		if (on) { // draw a check shape
			cx.moveTo( 3,  8)
			cx.lineTo( 5, 10)
			cx.lineTo(11,  3)
		} else if (is_null) { // draw a "?"
			cx.moveTo(4, 5)
			cx.bezierCurveTo(4, 2, 10, 2, 10, 5)
			cx.bezierCurveTo(10, 7, 7, 7, 7, 9)
		}
		let color = color_css('thumb',
			(readonly ? STATE_READONLY : 0)
			| (hs ? STATE_HOVER : 0))
		cx.strokeStyle = color
		cx.fillStyle = color
		cx.lineWidth = 2
		cx.lineCap = 'round'
		cx.lineJoin = 'round'
		set_shadow('thumb')
		cx.stroke()
		if (is_null) { // draw the "?" dot
			cx.beginPath()
			cx.arc(7, 11, 1, 0, 2 * PI)
			cx.fill()
		}
	} else {
		// little border because unchecked box it's hard to see
		cx.beginPath()
		cx.roundRect(0, 0, w-1, h-1, 2.5 * dpr)
		cx.strokeStyle = color_css('intense', state)
		cx.stroke()
	}

	cx.restore()

}

ui.box_widget('checkbox', checkbox)

ui.toggle_button = function(
	id, on, text, field, fr, align, valign, readonly
) {
	ui.mv(ui.sp025()) // make it match other inputs
	ui.p(ui.sp(), ui.sp05())
	next_min_h ??= 0
	ui.button_stack(id, fr, align, valign)
	let s = set_toggle_state(id, on, field, readonly)
	let state =
		(s.readonly ? STATE_READONLY : 0)
		| (!s.readonly && hit(id) ? STATE_HOVER : 0)
		| (ui.focused(id) ? STATE_FOCUSED : 0)
		| (s.input_value ? STATE_ITEM_SELECTED : 0)
	ui.bb('toggle', state, 'all', null, null, ui.sp05())
	ui.color('toggle-text', state)
	ui.text('', text, 0, 'c', 'c')
	ui.end_stack()
	return ui.value(id)
}

//// RADIO -------------------------------------------------------------------

/*

	ui.radio_group     (id, value=, field=, readonly=) -> value
	ui.radio           (id, own_val, fr=0, align='c', valign='c')

	ui.radio_list      (id, items, value=, field=, fr=1, align='s', valign='c', hv='v', readonly=) -> value

*/

let radio = {...checkbox}

let radio_group_stack = []

function radio_group_update(group_id, s) {
	s.interaction_value = undefined
	let del = !s.field.not_null && ui.keydown('delete')
	if (!ui.click && !ui.keydown(' ') && !del)
		return
	let id = ui.click ? ui.captured_id : ui.focused_id
	let is_label = ui.click && id?.endsWith('.label')
	if (is_label)
		id = id.slice(0, -6)
	let radio_s = ui.state_of(id)
	if (radio_s?.radio_group_id != group_id)
		return
	if (is_label)
		ui.focus(id)
	if (s.readonly)
		return
	set_interaction_value(group_id, s, del ? null : radio_s.own_val)
}
ui.radio_group = function(group_id, value, field, readonly) {
	let s = ui.state(group_id)
	field ??= input_field(group_id) ?? ui.create_field({})
	s.readonly = readonly ?? field.readonly
	s = ui.state(group_id, radio_group_update)
	set_value(group_id, s, value, field)
	radio_group_stack.push(group_id)
	return ui.value(group_id)
}
ui.end_radio_group = function() {
	radio_group_stack.pop()
}

radio.create = function(cmd,
	id, own_val,
	fr, align, valign
) {
	let group_id = radio_group_stack.at(-1)
	let s = ui.state(id)
	s.radio_group_id = group_id
	s.own_val = own_val
	ui.focusable(id)
	let readonly = ui.state_of(group_id, 'readonly')
	let selected = own_val === ui.input_value(group_id)
	let hs = hit(id) || hit(id+'.label')
	let focused = ui.focused(id)
	next_min_w ??= ui.em(1.5)
	next_min_h ??= ui.em(1.5)
	let i = ui_cmd_box_begin(cmd, fr ?? 0, align ?? 'c', valign ?? 'c')
	a[n++] = id
	a[n++] = (selected ? TOGGLE_ON : 0) | (hs ? TOGGLE_HOVER : 0) |
		(focused && ui.focused_by_key ? TOGGLE_FOCUSED : 0) |
		(readonly ? TOGGLE_READONLY : 0)
	ui_cmd_box_end(i)
}

radio.draw = function(a, i) {

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]
	let flags = a[i+TOGGLE_STATE]
	let on = flags & TOGGLE_ON
	let readonly = flags & TOGGLE_READONLY
	let hs = !readonly && flags & TOGGLE_HOVER
	let focused = flags & TOGGLE_FOCUSED

	let cx1 = x + w / 2
	let cy1 = y + h / 2

	// focus ring
	if (focused) {
		cx.beginPath()
		cx.arc(cx1, cy1, h * .5 + 3, 0, 2 * PI)
		cx.strokeStyle = color_css('max', null)
		cx.lineWidth = 1
		cx.stroke()
	}

	// button
	cx.beginPath()
	cx.arc(cx1, cy1, h * .4, 0, 2 * PI)
	cx.fillStyle = color_css('toggle',
		(on ? STATE_ITEM_SELECTED : hs ? STATE_HOVER : 0) |
		(readonly ? STATE_READONLY : 0))
	cx.fill()

	// bullet
	if (on) {
		cx.beginPath()
		cx.arc(cx1, cy1, h * (on ? .2 : 0), 0, 2 * PI)
		cx.closePath()
		set_shadow('thumb')
		cx.fillStyle = color_css('thumb',
			readonly ? STATE_READONLY : hs ? STATE_HOVER : 0)
		cx.fill()
		reset_shadow()
	}

}

ui.box_widget('radio', radio)

ui.radio_list = function(
	id, items, value, field, fr, align, valign, hv, readonly
) {
	field ??= input_field(id)
	value = ui.radio_group(id, value, field, readonly)
	ui.hv(hv ?? 'v', fr ?? 1, ui.sp2(), align ?? 's', valign ?? 'c')
	let i = 0
	for (let item of items) {
		let radio_id = id+'.'+i
		ui.h(0, ui.sp(), 'l', 'c')
			ui.radio(radio_id, item)
			ui.label(radio_id, field ? field.to_text(item) : item)
		ui.end_h()
		i++
	}
	ui.end()
	ui.end_radio_group()
	return value
}

//// DROPDOWN ----------------------------------------------------------------

/*

	While the picker is up, tab cycles inside the dropdown: its box and its
	picker, so put whatever the control is made of inside the box.

	Opening focuses the picker. Closing focuses nothing: the caller that
	wants the focus back calls ui.focus() when the picker is closed and

BUILD

	let open = ui.dropdown (id, update=, want_open=, fr=1, align='s', valign='c', no_box=, state=, thin=)
		... the value ...
	ui.dropdown_picker (id, side=, align=, yoffset=, min_w=, min_h=)
		if (open)
			... the picker, under id+'.picker' ...

STATE

	ui.set_dropdown_open (id, open)       open or close a dropdown
	ui.dropdown_open     (id) -> ?        check whether the picker is open
	ui.dropdown_opened   (id) -> ?        check whether the picker just opened
	ui.dropdown_closed   (id) -> ?        check whether the picker just closed
	ui.dropdown_picked   (id) -> ?        check whether the user picked a value
	ui.dropdown_canceled (id) -> ?        check whether the picker was canceled
	ui.dropdown_update   (id, s, disabled=, picked=)   update dropdown state
	ui.focus_inside      (id+'.picker')

*/

function set_dropdown_open(id, s, open, picked, canceled) {
	if (!set_popup_open(s, open, canceled))
		return
	if (open) {
		ui.focus_first(id+'.picker')
	} else {
		s.picked = !!picked
	}
}

ui.set_dropdown_open = function(id, open) {
	let s = ui.state_of(id)
	assert(s, 'set_dropdown_open(): dropdown not built: ', id)
	if (s.open == null) // not a dropdown
		return
	set_dropdown_open(id, s, open)
}

ui.dropdown_open = function(id) {
	return ui.state_of(id, 'open') // undefined if not a dropdown
}

ui.dropdown_opened = function(id) {
	return !!ui.state_of(id, 'opened')
}

ui.dropdown_closed = function(id) {
	return !!ui.state_of(id, 'closed')
}

ui.dropdown_picked = function(id) {
	return !!ui.state_of(id, 'picked')
}

ui.dropdown_canceled = function(id) {
	return !!ui.state_of(id, 'canceled')
}

// sets ui.state(id).opened, .closed, .picked and .canceled in the pass in
// which the dropdown opened or closed. responds to ui.set_dropdown_open() and
// to a click on the picker's id+'.pick' and id+'.cancel' buttons. sets
// ui.state(id).open.
ui.dropdown_update = function(id, s, disabled, picked) {

	s.picked = false

	if (disabled) {
		popup_update(s, false, true)
		return
	}

	let picker_id = id+'.picker'
	let popup_id = id+'.popup'
	let pick_button_id = id+'.pick'
	let cancel_button_id = id+'.cancel'
	let open = s.open

	if (clicked(id+'.label'))
		ui.focus(id)

	let click = clicked(id)
	// id is the dropbox or the grid cell
	picked = ui.dropdown_picked(picker_id)
		|| ui.button_clicked(pick_button_id) || picked
	let cancel = ui.button_clicked(cancel_button_id)

	let enter = ui.focused(id) && ui.keydown('enter')
	let f2 = open && ui.keydown('f2') && ui.focus_inside(picker_id)

	let toggle = click || enter || cancel || f2
	if (popup_update(s, toggle, picked, cancel, picker_id, popup_id)) {
		if (enter || f2)
			ui.capture_keys()
	}
	if (s.opened)
		ui.focus_first(picker_id)
	if (s.closed)
		s.picked = !!picked
}

// opened by ui.set_dropdown_open().
ui.dropdown = function(id, update, want_open, fr, align, valign, no_box,
	state, thin) {

	let min_w = next_min_w
	next_min_w = null

	let s = ui.state(id, update)
	if (!s.update)
		ui.state(id, ui.dropdown_update)
	s.open ??= false
	if (want_open)
		set_dropdown_open(id, s, true)
	let open = s.open
	if (!s.readonly)
		ui.capture_enter(id)

	let box_pad_x = no_box ? 0 : thin ? ui.sp() : ui.em(input_pad_x_em)
	s.pad_l = px1 + box_pad_x
	s.pad_r = px2 + box_pad_x
	let pad_t = py1
	let pad_b = py2
	ui.p(0)

	if (!no_box)
		ui.default_min_h(ui.input_h(thin))
	if (thin)
		ui.mv(ui.sp025()) // make it match other inputs
	ui.v(fr ?? 1, 0, align ?? 's', valign ?? (no_box ? 's' : 'c'))

		ui.focus_group(open, null, id)
		ui.stack(id)
		if (thin) {
			ui.bb('toggle', state, 'all', null, null, ui.sp05())
		} else if (!no_box) {
			ui.shadow('input')
			ui.bb('input', state, 1, 'intense', state)
		}
		ui.p(s.pad_l, pad_t, s.pad_r, pad_b)
		ui.min_w(min_w)

	return open
}

ui.dropdown_picker = function(id, side, align, gap, min_w, min_h) {
	ui.end_stack()
	if (ui.dropdown_open(id)) {
		// both sides: the side facing the editor changes when the popup flips.
		ui.mv(gap ?? 0)
		ui.popup(id+'.popup', 'open', null, side ?? 'it', align ?? 's',
			'constrain change_side solid')
		ui.shadow('picker')
		ui.bb('input') // background only: end_dropdown() draws the border
		ui.focus_group(false, null, id+'.picker')
		ui.min_wh(min_w, min_h)
		ui.stack()
	}
}

ui.end_dropdown = function(id) {
	if (ui.dropdown_open(id)) {
		ui.end_stack()
		ui.end_focus_group()
		// last, so that the picker's item backgrounds don't paint over it.
		ui.bb(null, null, 1, 'intense')
		ui.end_popup()
	}
	ui.end_focus_group()
	ui.end_v()
}

//// LIST_DROPDOWN -----------------------------------------------------------

/*

	ui.list_dropdown        (id, items, value=, field=, fr=1, align='s', valign='c', text_align='l', max_w=, no_box=, readonly=, want_open=, opt=) -> value
	ui.list_dropdown_inline (id, items, value=, field=, fr=0, align='l', valign='c', text_align='l', max_w=) -> value

	ui.draw_value_row       (value, field=, edge_inset, chevron_w, max_w=, align='l',
	                         build_value=, clear_id=, open=, color=, state=)

*/

let chevron_margin_em = 0.55 // chevron <-> box edge distance
let chevron_gap_em = 0.3 // value text <-> chevron distance

function draw_chevron(chevron_w, side, chevron_mx, open) {
	if (side == 'r')
		ui.mr(chevron_mx)
	else
		ui.ml(chevron_mx)
	ui.min_w(chevron_w)
	ui.stack('', 0)
		ui.repeat_color()
		ui.icon('', open ? 'chevron-up' : 'chevron-down', 0, side, 'c')
	ui.end_stack()
}

function draw_dropdown_clear(id, color, state) {
	let hovered = hit(id)
	if (hovered)
		ui.set_cursor('pointer')
	ui.color(color, hovered ? 'hover' : state)
	ui.icon(id, 'x', 0, 'c', 'c')
}

function draw_value_row(
	value, field, edge_inset, chevron_w, max_w, align, build_value, clear_id, open,
	color, state
) {
	let chevron_mx = ui.em(chevron_margin_em) - edge_inset
	ui.h(0, ui.em(chevron_gap_em))
		ui.color(color, state)
		if (align == 'r') {
			draw_chevron(chevron_w, 'l', chevron_mx, open)
			if (clear_id)
				draw_dropdown_clear(clear_id, color, state)
			ui.color(color, state)
		}
		let build = value == null ? build_list_value : build_value ?? build_list_value
		build(value, value == null ? null : field, 1, align, 'c',
			max_w ?? ui.em(ui.input_max_w_em))
		if (align == 'l') {
			if (clear_id)
				draw_dropdown_clear(clear_id, color, state)
			ui.color(color, state)
			draw_chevron(chevron_w, 'r', chevron_mx, open)
		}
	ui.end_h()
}
ui.draw_value_row = draw_value_row

function list_dropdown_update(id, s) {

	s.interaction_value = undefined
	let interaction_value
	if (ui.focused(id) && ui.keydown('ctrl c'))
		copy_input_value(s.field, s.input_value)
	let readonly = s.readonly

	let picker_id = id+'.picker'
	let items = s.items
	let is_multi = s.field?.is_values

	let clear = !readonly && !s.field?.not_null && clicked(id+'.clear')
	ui.dropdown_update(id, s, readonly, clear)

	if (clear) {
		set_interaction_value(id, s, null)
		return
	}

	if (s.closed) {
		if (!is_multi)
			interaction_value = s.picked
				? ui.input_value(picker_id) : s.revert_value
		else if (s.canceled)
			interaction_value = s.revert_value
	}

	if (readonly) {
		set_interaction_value(id, s, interaction_value)
		return
	}

	let picker_value = ui.interaction_value(picker_id)
	if (picker_value !== undefined)
		interaction_value = picker_value

	if (!s.field?.not_null && ui.keydown('delete')
		&& (ui.focused(id) || ui.focus_inside(id)))
		interaction_value = null

	// arrow keys move the selection with the list closed.
	if (!is_multi && !s.open && ui.focused(id)) {
		let d = ui.keydown('arrowup') && -1 || ui.keydown('arrowdown') && 1 || 0
		if (d)
			interaction_value = next_list_item(items, s.input_value, d)
	}
	set_interaction_value(id, s, interaction_value)
}

ui.list_dropdown = function(
	id, items, value, field, fr, align, valign, text_align, max_w, no_box,
		readonly, want_open, opt
) {

	field ??= input_field(id)

	let picker_id = id+'.picker'

	let chevron_w = ui.em(1)
	text_align = parse_align(text_align ?? 'l') == ALIGN_END ? 'r' : 'l'

	ui.focusable(id)
	readonly ??= field?.readonly
	let s = ui.state(id)
	s.items = items
	s.readonly = readonly
	let thin = opt?.thin
	value = set_value(id, s, value, field)
	let state =
		(readonly ? STATE_READONLY : 0)
		| (ui.focused(id) ? STATE_FOCUSED : 0)
		| (thin && !readonly && hit(id) ? STATE_HOVER : 0)
		| (thin && value != null ? STATE_ITEM_SELECTED : 0)
	if (!thin)
		ui.default_min_w(ui.em(ui.input_min_w_em))
	let open = ui.dropdown(id, list_dropdown_update, want_open && !readonly,
		fr, align, valign, no_box, state, thin)
	if (ui.dropdown_opened(id))
		s.revert_value = s.input_value

	if (!open && ui.focus_inside(picker_id))
		ui.focus(id)

	let clear_id = !readonly && !field?.not_null && s.input_value != null
		? id+'.clear' : null
		draw_value_row(value, field, text_align == 'l' ? s.pad_r : s.pad_l,
			chevron_w, max_w ?? ui.em(ui.input_max_w_em), text_align,
			opt?.build_value ?? field?.build_value, clear_id, open,
			thin ? 'toggle-text' : 'text', state)

	ui.dropdown_picker(id, 'b', text_align == 'r' ? ']s' : 's', ui.sp05())

		if (open) {
			let is_popup_above = ui.state_of(id+'.popup', 'side')
				== POPUP_SIDE_TOP
			let resizer_id = id+'.resizer'
			let picker_max_h = ui.em(16)
			ui.stack('', 1, 's', 's')
				ui.sb_max_wh(null,
					ui.state_of(resizer_id, 'h') ?? picker_max_h)
				ui.scrollbox(picker_id+'.sb', 1, 'contain', 'auto', 's', 's')
					let picker_opt = s.picker_opt ??= {} // picker list options
					picker_opt.item_align = text_align
					picker_opt.max_w = max_w ?? ui.em(ui.input_max_popup_w_em)
					picker_opt.item_pad_l = s.pad_l
					picker_opt.item_pad_r = s.pad_r
					picker_opt.item_pad_y = ui.em(input_pad_y_em)
					picker_opt.build_item = opt?.build_item
					picker_opt.build_value = opt?.build_value ?? field?.build_value
					let build_list = field?.is_values ? ui.bare_list : ui.list
					build_list(picker_id, items, value, field, 0, 's', 's',
						readonly, picker_opt)
				ui.end_scrollbox()
				ui.resizer(resizer_id, is_popup_above ? 't' : 'b',
					null, picker_max_h)
			ui.end_stack()
		}

	ui.end_dropdown(id)

	return ui.value(id)
}

// dropdowns have fixed w by default that aligns with inputs.
// these inline dropdowns have dynamic width for use inline inside text.
ui.list_dropdown_inline = function(id, items, value, field,
	fr, align, valign, text_align, max_w) {
	ui.min_w(-1)
	return ui.list_dropdown(id, items, value, field, fr ?? 0, align ?? 'l', valign,
		text_align, max_w)
}

/*

	ui.enum_input  (id, value=, field, fr=1, align='s', valign='c', text_align='l', max_w=, no_box=, readonly=, want_open=, opt=) -> value
	ui.enum_toggle (id, value=, field, fr=0, align='l', valign='c', readonly=) -> value

*/

ui.enum_input = function(
	id, value, field, fr, align, valign, text_align, max_w, no_box,
	readonly, want_open, opt
) {
	field ??= input_field(id)
	return ui.list_dropdown(id, field.enum_items(), value, field, fr, align,
		valign, text_align, max_w, no_box, readonly, want_open, opt)
}

let thin_dropdown_opt = {thin: true}

ui.enum_toggle = function(
	id, value, field, fr, align, valign, readonly
) {
	field ??= input_field(id)
	let items = field.enum_items()
	if (field.max_items != null && items.length > field.max_items)
		return ui.list_dropdown(id, items, value, field, fr ?? 0, align ?? 'l',
			valign, null, null, null, readonly, null, thin_dropdown_opt)
	ui.mv(ui.sp025()) // make it match other inputs
	let s = ui.state(id)
	s.enum_toggle_opt ??= { // options for the enum toggle list
		item_align: 'c', item_valign: 'c', item_fr: 1,
		item_gap: 2, item_pad_y: 0,
		item_bg_color: 'toggle', item_color: 'toggle-text',
	}
	s.enum_toggle_opt.item_h = ui.input_h(true)
	return ui.hlist(id, items, value, field,
		fr ?? 0, align ?? 'l', valign ?? 'c', readonly, s.enum_toggle_opt)
}

//// CALENDAR ----------------------------------------------------------------

// ui.calendar (id, sel_day=, ranges=, fr=1, align='s', valign='s') -> sel_day

function on_calendar_frame(a, i, x, y, w, h, vx, vy, view_w, view_h) {

	let id     = a[i+FRAME_ARGS_I+0]
	let ranges = a[i+FRAME_ARGS_I+1]

	let cell_w = snap(ui.em(2.5), 2)
	let cell_h = snap(ui.em(2.5), 2)

	let now = time()
	let start_week = week(now)

	// break down scroll offset into start week and relative scroll offset.
	let sy = vy - y
	let sy_weeks_f = sy / cell_h
	let sy_weeks = floor(sy_weeks_f)
	let rel_sy = floor((sy_weeks_f - sy_weeks) * cell_h)
	let week0 = week(start_week, sy_weeks)

	let today = day(now)

	// align UTC-today to local-today.
	let today_local = day(now, 0, true)
	if (month_day_of(today_local, true) != month_day_of(today))
		today = day(today, today_local < today ? -1 : 1)

	let sel_day = ui.value(id)
	let hit_day = ui.hovers(id) && num(ui.hit_match(id+'.day.'))

	let calendar_focused = ui.focused(id)

	ui.mt(sy - rel_sy)
	ui.v(0)
	let d_days = -7
	let visible_weeks = floor(view_h / cell_h)
	for (let week_i = -1; week_i <= visible_weeks; week_i++) {
		ui.h(0)
		for (let weekday = 0; weekday < 7; weekday++) {
			let d = day(week0, d_days)
			let n = floor(1 + days(d - month(d)))
			let m = month_of(d)

			ui.min_wh(cell_w, cell_h)
			ui.stack(id+'.day.'+d, 0, 'l', 't')

				if (d == sel_day) {

					ui.bb('item', calendar_focused
						? 'item-focused item-selected focused'
						: 'item-focused item-selected'
					)

					if (calendar_focused)
						ui.focus_ring()

				} else if (m % 2) {
					ui.bb('alt')
				}
				//ui.bb('bg2', null, 'ltb', 'intense', null, 1/0)
				ui.pr(ui.em(0.65))
				ui.color('text', d == hit_day ? 'active' : null)
				ui.text('', n+'', 0, 'r', 'c')
				if (n == 1) {
					ui.mt(ui.em(1.5))
					ui.xsmall()
					ui.color('marker')
					let s = month_name(d).toUpperCase()
					ui.text('', s, 0, 'c', 'c')
				} else if (n == 2 && m == 1) {
					ui.mt(ui.em(1.5))
					ui.xsmall()
					ui.color('marker')
					let s = ' ' + year_of(d)
					ui.text('', s, 0, 'c', 'c')
				}
				if (d == today) {
					ui.mb(ui.em(1.5))
					ui.xsmall()
					ui.color('marker')
					let s = S('today', 'today').toUpperCase()
					ui.text('', s, 0, 'c', 'c')
				}
			ui.end_stack()

			d_days++
		}
		ui.end_h()
	}
	ui.end_v()
}

function calendar_update(id, s) {

	s.interaction_value = undefined

	let ranges = s.ranges
	let h = s.h ?? 0

	let sel_day = s.input_value

	let year_value = ui.interaction_value(id+'.year' )
	let month_value = ui.interaction_value(id+'.month')
	if (year_value !== undefined || month_value !== undefined) {
		let d = sel_day ?? day(time())
		let y = year_value ?? year_of(d)
		let m = month_value != null
			? months.indexOf(month_value) + 1 : month_of(d)
		let last_month_day = month_day_of(month(time(y, m, 1), 1) - 1)
		sel_day = time(y, m, min(month_day_of(d), last_month_day))
		s.interaction_value = sel_day
	}

	let hit_day = num(ui.hit_match(id+'.day.'))
	let clicked_day
	if (hit_day) {
		let cs = ui.drag(id+'.day.'+hit_day)
		// the press sets the day and the release fires the pick, so that an
		// editor built around the calendar reads the new day on a frame
		// where its dropdown is still open.
		if (cs) {
			if (cs.drag) {
				ui.focus(id)
				sel_day = hit_day
				s.interaction_value = sel_day
			}
			if (cs.drop)
				clicked_day = true
		}
	}

	if (ui.focused(id) && ui.keys_down()) {
		let mode = 'day'
		let focused_range
		let ctrl  = ui.keypressed('ctrl')
		let shift = ui.keypressed('shift')
		if (mode == 'ranges' && ui.keydown('delete')) {
			if (focused_range) {
				if (!e.can_remove_range(focused_range))
					return
				remove_value(ranges, focused_range)
				focused_range = null
				ranges_changed(ev)
				sort_ranges()
				return false
			}
		}

		if (ui.keydown('delete')) {
			sel_day = null
			s.interaction_value = null
			ui.capture_keys()
		} else if (ctrl && (ui.keydown('arrowup') || ui.keydown('arrowdown'))) {
			let sy = s.scroll_y ?? 0
			s.scroll_y = sy + (ui.keydown('arrowup') ? -1 : 1) * h / 2
			ui.capture_keys()
		} else if (ui.keydown('pageup') || ui.keydown('pagedown')) {
			let sy = s.scroll_y ?? 0
			s.scroll_y = sy + (ui.keydown('pageup') ? -1 : 1) * h
			ui.capture_keys()
		} else if (!ctrl && (
				ui.keydown('arrowdown') || ui.keydown('arrowup') ||
				ui.keydown('arrowleft') || ui.keydown('arrowright')
			)
		) {
			let ddays = (ui.keydown('arrowup') || ui.keydown('arrowdown') ? 7 : 1)
				* ((ui.keydown('arrowdown') || ui.keydown('arrowright') ? 1 : -1))

			if (mode == 'day') {
				sel_day = day(sel_day ?? time(), ddays)
				s.interaction_value = sel_day
				ui.capture_keys()
			} else if (focused_range && e.can_change_range(focused_range)) {
				let r = focused_range
				let min_range = e.min_range - 24 * 3600
				let max_range = e.max_range - 24 * 3600
				let d0 = r[0]
				let d1 = r[1]
				let days = d1 - d0
				if (!shift) { // move
					d0 = day(d0, ddays)
					d1 = d0 + days
				} else { // resize
					d1 = day(d1, ddays)
				}
				days = clamp(d1 - d0, min_range, max_range)
				r[0] = d0
				r[1] = d0 + days
				ranges_changed(ev)
				sort_ranges()
				e.scroll_to_view_range(r[0], r[1], 0)
				return false
			}
		}

		if (0 && ui.keydown('tab')) {
			if (e.focus_next_range(shift)) {
				ui.capture_keys()
				return false // prevent tabbing out on internal focusing
			}
			e.focus_range(null)
		}
	}

	let picked_by_key = sel_day != null && ui.focused(id) && ui.keydown('enter')
	let picked = clicked_day || picked_by_key
	s.picked = !!picked
	if (picked && picked_by_key)
		ui.capture_keys()
}

let months = []
for (let i = 0; i < 12; i ++)
	months[i] = month_name(time(2000, i+1, 1))

ui.calendar = function(id, sel_day, ranges, fr, align, valign) {

	let min_w = next_min_w
	let min_h = next_min_h
	next_min_w = null
	next_min_h = null

	ui.focusable(id)
	let s = ui.state(id)
	s.ranges = ranges
	let day0 = s.input_value
	ui.state(id, calendar_update)
	sel_day = set_value(id, s, sel_day)

	let h = s.h ?? 0
	let cell_w = snap(ui.em(2.5), 2)
	let cell_h = snap(ui.em(2.5), 2)
	let cells_w = cell_w * 7

	if (day0 !== sel_day && sel_day != null) {
		let weeks_from_this_week = days(week(sel_day) - week(time())) / 7
		ui.scroll_to_view_rect(id, 0,
			(weeks_from_this_week + 1) * cell_h,
			cells_w, cell_h)
	}

	ui.h(fr)

		let shown_day = sel_day ?? day(time())
		let shown_year = year_of(shown_day)
		let this_year = year_of(time())
		let year0 = (shown_year >= this_year - 6 && shown_year <= this_year + 5)
			? this_year - 6 : shown_year - 6
		if (s.year0 != year0) {
			let years = s.years ?? []
			for (let i = 0; i < 12; i++)
				years[i] = year0 + i
			s.years = years
			s.year0 = year0
		}
		ui.min_w(ui.em(6))
		ui.list(id+'.year', s.years, shown_year, null, 0)
		ui.min_w(ui.em(6))
		ui.list(id+'.month', months, months[month_of(shown_day) - 1], null, 0)

		ui.min_wh(min_w, min_h ?? cell_h * 6)
		ui.v(0, 0, align, valign)

			let now = time()
			let week0 = week(now)

			// week days header
			ui.h(0)
			ui.bb('bg1', null, 'b', 'intense')
			for (let weekday = 0; weekday < 7; weekday++) {
				let s = weekday_name(day(week0, weekday), 'short', lang()).slice(0, 1).toUpperCase()
				ui.min_wh(cell_w, cell_h)
				ui.stack('', 0)
					ui.pr(em(1))
					ui.text('', s, 0, 'r', 'c')
				ui.end_stack()
			}
			ui.end_h()

			// days in virtual scrollbox
			ui.scrollbox(id, 1, null, 'infinite')
			ui.measure(id)
				ui.bb('bg0')
				ui.frame(noop, on_calendar_frame, 1, null, null,
					id, ranges,
			)
			ui.end_scrollbox()

		ui.end_v()

	ui.end_h()

	return ui.value(id)
}

//// DATE INPUT --------------------------------------------------------------

// ui.date_input (id, v=, field=, fr=1, align='s', valign='c', text_align='r', no_box=,
//    readonly=, want_open=) -> v

// the calendar shows calendar days (UTC midnight). A date field's value is
// a calendar day too; values of other time fields are instants shown in local time.
function value_day(field, v) {
	if (!isnum(v))
		return null
	if (field.type == 'date')
		return day(v)
	return time(year_of(v, true), month_of(v, true), month_day_of(v, true))
}

function day_value(field, d) {
	if (d == null || field.type == 'date')
		return d
	return time(year_of(d), month_of(d), month_day_of(d), 0, 0, 0, true)
}

function date_input_update(id, s) {

	s.interaction_value = undefined
	let interaction_value
	let readonly = s.readonly

	let picker_id = id+'.picker'
	let input_id = id+'.input'

	ui.dropdown_update(id, s, readonly)

	if (!readonly && ui.focused(input_id)) {
		if (ui.keydown('f2') || ui.keydown('enter')) {
			ui.set_dropdown_open(id, !ui.dropdown_open(id))
			ui.capture_keys()
		} else if (ui.keydown('escape') && ui.dropdown_open(id)) {
			set_dropdown_open(id, s, false, false, true)
			ui.capture_keys()
		}
	}

	if (ui.dropdown_closed(id))
		interaction_value = ui.dropdown_picked(id)
			? day_value(s.field, ui.input_value(picker_id)) : s.revert_value

	if (readonly) {
		set_interaction_value(id, s, interaction_value)
		return
	}

	let value = ui.interaction_value(input_id)
	if (value !== undefined)
		interaction_value = value

	value = ui.interaction_value(picker_id)
	if (value !== undefined)
		interaction_value = day_value(s.field, value)

	set_interaction_value(id, s, interaction_value)
}

ui.date_input = function(
	id, v, field, fr, align, valign, text_align, no_box, readonly, want_open
) {

	let picker_id = id+'.picker'
	let input_id = id+'.input'

	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({type: 'date'})
	readonly ??= field.readonly
	s.readonly = readonly
	s.text_id = input_id // id of the text box
	ui.state(id, date_input_update)

	if (clicked(id+'.label')) {
		ui.focus(input_id)
		ui.select_text(input_id, 0, 1/0)
	}
	if (!readonly)
		ui.capture_enter(input_id)

	let focused = ui.focused(input_id)
	let state =
		(readonly ? STATE_READONLY : 0)
		| (focused ? STATE_FOCUSED : 0)
	ui.default_min_w(ui.em(ui.input_min_w_em))
	let open = ui.dropdown(id, null, want_open && !readonly, fr, align, valign,
		no_box, state)
	if (!open && ui.focus_inside(picker_id))
		ui.focus(input_id)

	let opened = ui.dropdown_opened(id)
	if (ui.dropdown_picked(id)) {
		ui.focus(input_id)
		ui.select_text(input_id, 0, 1/0)
	}

	let value = set_value(id, s, v, field)
	if (opened)
		s.revert_value = s.input_value

	let input_align = parse_text_align(text_align ?? 'r', true)

		ui.stack(input_id)
			ui.h(0, ui.sp05())
				ui.color('text', state)
				ui.icon(id, 'calendar', 0, 'l', 'c')
				ui.color('text', state)
				ui.text_editable(input_id, value, 1,
					input_align, 'c', null, field, readonly)
			ui.end_h()
		ui.end_stack()

	ui.dropdown_picker(id, 'b', 'cs', ui.sp05(),
		null, ui.state_of(id+'.resizer', 'h'))

		if (open) {
			let sel_day = value_day(field, value)
			if (opened) {
				let day0 = sel_day ?? day(time())
				ui.state(picker_id).scroll_y =
					days(week(day0) - week(time())) / 7
					* snap(ui.em(2.5), 2)
			}
			ui.calendar(picker_id, sel_day, null)
			ui.resizer(id+'.resizer', 'b')
		}

	ui.end_dropdown(id)

	return ui.value(id)
}

//// IMAGE -------------------------------------------------------------------

// ui.img (src, fr=1, align='s', valign='s', max_min_h=0, id=, zoom=1,
//   zoom_x=.5, zoom_y=.5)

function create_image(src, data) { // called from async callback!
	let image = new Image()
	image.src = data
	image.onload = function() {
		let s = ui.state_of(src)
		if (!s) return
		s.image = image
		s.data = data
		s.loading = false
		animate() // rebuild() won't work as we're not in ui.main() here!
	}
}

let img = {}

img.create = function(cmd, src, fr, align, valign, max_min_h, id, zoom, zoom_x,
	zoom_y
) {

	if (id)
		ui.state(id)

	// TODO: check expire time and refetch on a timer.
	// TODO: check etag and refetch on a timer.
	let s = ui.state(src)
	let data = s.data
	if (!data && !s.loading) {
		s.loading = true
		if (src.startsWith('data:')) {
			create_image(src, src)
		} else {
			get(src, function(blob) {
				let reader = new FileReader()
				reader.onloadend = function() {
					create_image(src, reader.result)
				}
				reader.readAsDataURL(blob)
			}, null, {response_type: 'blob'})
		}
	}

	let i = ui_cmd_box_begin(cmd, fr, align, valign)
	a[n++] = src
	a[n++] = max_min_h ?? 0 // -1=inf
	a[n++] = data ?? ''
	a[n++] = id ?? ''
	a[n++] = zoom ?? 1
	a[n++] = zoom_x ?? .5
	a[n++] = zoom_y ?? .5
	ui_cmd_box_end(i)

	return i

}

img.measure = function(a, i, axis) {
	if (axis == 0) return // can't impose a width (min_w still works)

	let sw        = a[i+2]
	let src       = a[i+BOX_ARGS+0]
	let max_min_h = a[i+BOX_ARGS+1]

	let image = ui.state_of(src, 'image')
	if (!image?.complete) return
	let iw = image.width
	let ih = image.height
	if (!iw || !ih) return

	let max_h = (ih / iw) * sw // max h for max w that fits
	let min_h = min(max_h, repl(max_min_h, -1, 1/0))
	let user_min_h = a[i+0+1]
	a[i+0+1] = max(user_min_h, min_h)
	box_measure(a, i, axis)
}

img.position = function(a, i, axis, sx, sw) {
	if (axis == 0) {
		// can't compute x,w until we know min_h, so keep the outer slot.
		a[i+0+0] = sx
		a[i+2+0] = sw
	} else {
		let sy = sx
		let sh = sw
		sx            = a[i+0+0]
		sw            = a[i+2+0]
		let min_h     = a[i+0+1]
		let src       = a[i+BOX_ARGS+0]
		let max_min_h = a[i+BOX_ARGS+1]

		let image = ui.state_of(src, 'image')
		if (!image?.complete) return
		let iw = image.width
		let ih = image.height
		if (!iw || !ih) return

		// fit image into the available space preserving aspect ratio.
		// align_x() and align_w() take sizes with spacings.
		let cw = inner_w(a, i, 0, sw)
		let ch = inner_w(a, i, 1, sh)
		if (iw / ih > cw / ch) {
			a[i+2+0] = cw
			a[i+2+1] = cw * ih / iw
		} else {
			a[i+2+0] = ch * iw / ih
			a[i+2+1] = ch
		}
		a[i+2+0] += spacings(a, i, 0)
		a[i+2+1] += spacings(a, i, 1)

		// NOTE: 'stretch' align doesn't make sense with fitted images.
		a[i+0+0] = inner_x(a, i, 0, align_x(a, i, 0, sx, sw))
		a[i+2+0] = inner_w(a, i, 0, align_w(a, i, 0, sw))
		a[i+0+1] = inner_x(a, i, 1, align_x(a, i, 1, sy, sh))
		a[i+2+1] = inner_w(a, i, 1, align_w(a, i, 1, sh))

		let zoom   = a[i+BOX_ARGS+4]
		let zoom_x = a[i+BOX_ARGS+5]
		let zoom_y = a[i+BOX_ARGS+6]
		let w = a[i+2+0] * zoom
		let h = a[i+2+1] * zoom
		a[i+0+0] += a[i+2+0] / 2 - zoom_x * w
		a[i+0+1] += a[i+2+1] / 2 - zoom_y * h
		a[i+2+0] = w
		a[i+2+1] = h
	}
}

// x, y are screen coordinates only after the translate phase, so the rect is
// written at register time.
img.register = function(a, i) {
	let id = a[i+BOX_ARGS+3]
	if (!id)
		return
	let image = ui.state_of(a[i+BOX_ARGS+0], 'image')
	let is_drawn = !!(image?.complete && image.width && image.height)
	let s = ui.state_of(id)
	s.x = a[i+0]
	s.y = a[i+1]
	s.w = is_drawn ? a[i+2] : 0
	s.h = is_drawn ? a[i+3] : 0
}

img.draw = function(a, i) {

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]

	let src  = a[i+BOX_ARGS+0]
	let data = a[i+BOX_ARGS+2]

	let image = ui.local_state(src, 'image')
	if (!image) { // frame came from another machine: decode the bytes here
		let s = ui.render_state(src)
		image = s.image
		if (data && !image) { // have data but no image (remote image)
			image = new Image()
			image.onload = function() {
				animate()
			}
			image.src = data
			s.image = image
		}
	}
	if (!image?.complete) return
	if (!w || !h) return

	cx.drawImage(image, x, y, w, h)
}

ui.box_widget('img', img)

//// FILE INPUT --------------------------------------------------------------

// ui.file_input (id, v=, field=, fr=1, align='s', valign='c', no_box=,
//   readonly=) -> v
//
// v is made by field.value_from_file() from a picked file, and drawn by
// field.build(). The upload and download buttons show on hover. The upload
// button and Enter are handled by field.update_nav_input(), which puts the
// picked files into the input's nav.
//
// ui.set_file_input_value (id, v)
//
// set v as the value of the file input id, as if it was picked.

// ui.pick_files (accept, on_files(files), multiple=true)
//
// open the file dialog for one or more files of the MIME types in accept,
// the same as the accept attribute of <input type=file>, and call
// on_files() with the picked files, in the dialog's order. With multiple
// false, only one file can be picked.

// ui.file_data_url (file) -> Promise(data URL)

// ui.image_from_file (file, thumb_size, max_size) -> Promise(img)
//
// make an image {file, thumb, mime, w, h, time, name} from a file:
//   file  : the image as a data URL: the picked file if it's a JPEG, PNG, WebP
//           or GIF at most max_size pixels on its longest side, or else
//           a JPEG made from it at most max_size pixels on its longest side
//   thumb : JPEG thumbnail as a data URL, at most thumb_size pixels on its
//           longest side
//   mime  : the MIME type of file
//   w, h  : the size of file in pixels
//   time  : the time the photo was taken, or the file's modified time
//   name  : the picked file's name

let hidden_file_input // hidden <input type=file> shared by all file pickers
let on_files_picked // fn(files) given to the last pick_files() call

// MIME types of the files that are uploaded as they are.
let kept_image_types = {
	'image/jpeg': true, 'image/png': true, 'image/webp': true, 'image/gif': true,
}

// size of bmp shrunk to at most size pixels on its longest side.
function image_fit_wh(bmp, size) {
	let scale = min(1, size / max(bmp.width, bmp.height))
	return [max(1, round(bmp.width * scale)), max(1, round(bmp.height * scale))]
}

// draw bmp at most size pixels on its longest side and encode it as a JPEG
// data URL.
function image_data_url(bmp, size) {
	let [w, h] = image_fit_wh(bmp, size)
	let canvas = document.createElement('canvas')
	canvas.width  = w
	canvas.height = h
	canvas.getContext('2d').drawImage(bmp, 0, 0, w, h)
	return canvas.toDataURL('image/jpeg', .85)
}

function file_data_url(file) {
	return new Promise(function(resolve, reject) {
		let reader = new FileReader()
		reader.onload  = () => resolve(reader.result)
		reader.onerror = () => reject(reader.error)
		reader.readAsDataURL(file)
	})
}
ui.file_data_url = file_data_url

// find the entry of a tag in a TIFF IFD.
function tiff_ifd_entry(dv, ifd, tag, le) {
	let n = dv.getUint16(ifd, le)
	for (let i = 0; i < n; i++) {
		let entry = ifd + 2 + i * 12
		if (dv.getUint16(entry, le) == tag)
			return entry
	}
	return null
}

// EXIF DateTimeOriginal of a JPEG file in seconds, read as the browser's
// local time, or null if the file has none.
function jpeg_exif_time(buf) {
	let dv = new DataView(buf)
	if (dv.getUint16(0) != 0xFFD8) // not a JPEG
		return null
	let p = 2
	while (p + 10 <= dv.byteLength) {
		let marker = dv.getUint16(p)
		if (marker == 0xFFDA) // start of the image data
			return null
		if (marker == 0xFFE1 && dv.getUint32(p + 4) == 0x45786966) { // Exif
			let tiff = p + 10 // TIFF header
			let le = dv.getUint16(tiff) == 0x4949 // 'II': little endian
			let ifd0 = tiff + dv.getUint32(tiff + 4, le)
			let entry = tiff_ifd_entry(dv, ifd0, 0x8769, le) // Exif IFD pointer
			if (entry == null)
				return null
			let exif_ifd = tiff + dv.getUint32(entry + 8, le)
			entry = tiff_ifd_entry(dv, exif_ifd, 0x9003, le) // DateTimeOriginal
			if (entry == null)
				return null
			// 'YYYY:MM:DD HH:MM:SS' -> 'YYYY-MM-DDTHH:MM:SS', which
			// Date.parse() reads as local time.
			let s = String.fromCharCode(...new Uint8Array(buf,
				tiff + dv.getUint32(entry + 8, le), 19))
			let ms = Date.parse(s.slice(0, 4)+'-'+s.slice(5, 7)+'-'+s.slice(8, 10)
				+'T'+s.slice(11))
			return ms == ms ? ms / 1000 : null // NaN when blank
		}
		p += 2 + dv.getUint16(p + 2)
	}
	return null
}

// EXIF DateTimeOriginal of a JPEG file, or its modified time.
function image_file_time(file, buf) {
	let t
	try {
		t = jpeg_exif_time(buf)
	} catch (err) {
		// the image is kept even if its EXIF block is broken.
		t = null
	}
	return t ?? file.lastModified / 1000
}

ui.image_from_file = function(file, thumb_size, max_size) {
	return Promise.all([createImageBitmap(file),
			file.slice(0, 64 * 1024).arrayBuffer()]) // EXIF is at the start
		.then(function([bmp, buf]) {
			let is_kept = kept_image_types[file.type]
				&& max(bmp.width, bmp.height) <= max_size
			let file_url = is_kept ? file_data_url(file)
				: image_data_url(bmp, max_size)
			// a kept file is at most max_size, so this is its size too.
			let [w, h] = image_fit_wh(bmp, max_size)
			let img = {
				thumb: image_data_url(bmp, thumb_size),
				mime: is_kept ? file.type : 'image/jpeg',
				w: w,
				h: h,
				time: image_file_time(file, buf),
				name: file.name,
			}
			bmp.close()
			return Promise.all([file_url, img])
		})
		.then(function([file_url, img]) {
			img.file = file_url
			return img
		})
}

function hidden_file_input_changed() {
	let files = Array.from(this.files)
	this.value = '' // so that picking the same file again fires change
	on_files_picked(files)
}

ui.pick_files = function(accept, on_files, multiple) {
	if (!hidden_file_input) {
		hidden_file_input = document.createElement('input')
		hidden_file_input.setAttribute('type', 'file')
		hidden_file_input.addEventListener('change', hidden_file_input_changed)
	}
	hidden_file_input.multiple = multiple ?? true
	hidden_file_input.accept = accept ?? ''
	on_files_picked = on_files
	hidden_file_input.click()
}

// ui.copy_image (data_url_promise, text)
//
// put an image into the clipboard as a PNG, the only image type browsers
// accept there, with text as its text. Call it on a key press: the browser
// allows the write only then, so a slow load is passed as a promise.
ui.copy_image = function(data_url_promise, text) {
	let png_promise = data_url_promise
		.then(data_url => fetch(data_url))
		.then(res => res.blob())
		.then(blob => createImageBitmap(blob))
		.then(function(bmp) {
			let canvas = document.createElement('canvas')
			canvas.width  = bmp.width
			canvas.height = bmp.height
			canvas.getContext('2d').drawImage(bmp, 0, 0)
			bmp.close()
			return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
		})
	navigator.clipboard.write([new ClipboardItem({
		'image/png': png_promise,
		'text/plain': new Blob([text], {type: 'text/plain'}),
	})])
}

ui.set_file_input_value = function(id, v) {
	// like a text box's DOM handler: state_of() runs the update for
	// the next frame now, so the value is not cleared before the
	// frame reads it.
	let s = ui.state_of(id)
	if (!s)
		return
	set_interaction_value(id, s, v)
	animate()
}

function download_file(url, name) {
	let a = document.createElement('a')
	a.href = url
	a.download = name
	a.click()
}

function file_input_update(id, s) {
	s.interaction_value = undefined
	let interaction_value
	if (ui.button_clicked(id+'.download'))
		download_file(s.field.file_url(s.input_value), s.input_value.name)
	if (s.readonly)
		return
	if (ui.focused(id) && ui.keydown('delete'))
		interaction_value = null
	set_interaction_value(id, s, interaction_value)
}

// field.build() options of file inputs.
let file_input_build_opt = {fg: null, align: 'center', full_width: false,
	readonly: false}

ui.file_input = function(id, value, field, fr, align, valign, no_box,
	readonly) {
	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({type: 'file'})
	readonly ??= field.readonly
	s.readonly = readonly
	s = ui.state(id, file_input_update)

	value = set_value(id, s, value, field)

	ui.focusable(id)
	if (!readonly)
		ui.capture_enter(id)
	ui.default_min_h(no_box || field.h == null ? ui.input_h() : ui.em(field.h))
	ui.stack(id, fr ?? 1, align ?? 's', valign ?? 'c')
		if (!no_box) {
			let state =
				(readonly ? STATE_READONLY : 0)
				| (ui.focused(id) ? STATE_FOCUSED : 0)
			ui.shadow('input')
			ui.bb('input', state, 1, 'intense', state)
		}
		if (value != null) {
			file_input_build_opt.readonly = readonly
			field.build(value, file_input_build_opt)
		}
		let can_download = value?.file != null || value?.file_name != null
		if (ui.hovers(id) && (!readonly || can_download)) {
			// hovering the buttons keeps the input hovered.
			ui.popup(id+'.popup', null, null, 'ic', 'c', 'hover_parent')
				ui.h(0, ui.sp05())
					if (!readonly)
						ui.button(id+'.upload', 'upload', '', 0, null, null, 'smoke')
					if (can_download)
						ui.button(id+'.download', 'download', '', 0, null, null,
							'smoke')
				ui.end_h()
			ui.end_popup()
		}
	ui.end_stack()

	return ui.value(id)
}

//// IMAGE_DATA --------------------------------------------------------------

// get multiple stable raster surfaces for a widget to draw on and blit
//
// ui.image_data (id, key, w, h) -> image_data

ui.image_data = function(id, key, w, h) {
	let s = ui.render_state(id)
	let idata = s[key]
	if (!idata
		|| s[key+'.w'] != w
		|| s[key+'.h'] != h
	) {
		idata = cx.createImageData(w, h)
		s[key] = idata
		s[key+'.w'] = w
		s[key+'.h'] = h
	}
	return idata
}

//// VIDEO -------------------------------------------------------------------

// ui.video (id, stream=, fr=1, align='s', valign='s') -> i

let video_widget = {} // {method -> function}

video_widget.create = function(cmd, id, stream, fr, align, valign) {

	let s = ui.state(id)
	if (!s.video) {
		let video = document.createElement('video') // muted decoder
		video.autoplay = true
		video.muted = true
		video.playsInline = true
		video.onloadeddata = animate
		video.onresize = animate
		s.video = video // decoder for the borrowed stream
		s.playback_error = null // playback error text or null
		s.video_frame_request = null // pending video frame callback handle
		s.on_video_frame = function() { // () -> request a UI frame
			s.video_frame_request = null
			animate()
		}
		ui.on_free(id, function() {
			if (s.video_frame_rewquest != null)
				video.cancelVideoFrameCallback(s.video_frame_request)
			video.onloadeddata = null
			video.onresize = null
			video.pause()
			video.srcObject = null
		})
	}
	if (s.video.srcObject != stream) {
		s.video.srcObject = stream
		s.playback_error = null
		if (stream) {
			s.video.play().then(function() {
				animate()
			}, function(error) {
				if (s.video.srcObject != stream) return
				s.playback_error = error.name+': '+error.message
				animate()
			})
		}
	}

	let i = ui_cmd_box_begin(cmd, fr, align, valign) // command index
	a[n++] = id
	ui_cmd_box_end(i)
	return i

}

video_widget.draw = function(a, i) {

	let id = a[i+BOX_ARGS+0]
	let s = ui.local_state(id)
	if (!s) return
	let video = s.video
	if (video.readyState < 2) return

	let x = a[i+0]
	let y = a[i+1]
	let w = a[i+2]
	let h = a[i+3]
	let video_w = video.videoWidth
	let video_h = video.videoHeight
	if (!w || !h || !video_w || !video_h) return

	let scale = min(w / video_w, h / video_h)
	video_w *= scale
	video_h *= scale
	x += (w - video_w) / 2
	y += (h - video_h) / 2
	cx.drawImage(video, x, y, video_w, video_h)

	if (s.video_frame_request == null)
		s.video_frame_request = video.requestVideoFrameCallback(s.on_video_frame)

}

ui.box_widget('video', video_widget)

//// COLOR PICKER ------------------------------------------------------------

/*

	ui.color_picker (id, hex=, field=) -> hex    edit a color
	ui.hue_slider (id, value=, hue=, sat=, fr=0, align='s', valign='s') -> value
	ui.sat_slider (id, value=, hue=, sat=, fr=0, align='s', valign='s') -> value
	ui.lum_slider (id, value=, hue=, sat=, fr=0, align='s', valign='s') -> value

*/

const GRADIENT_SLIDER_ID      = BOX_ARGS+0
const GRADIENT_SLIDER_HUE     = BOX_ARGS+1
const GRADIENT_SLIDER_SAT     = BOX_ARGS+2
const GRADIENT_SLIDER_HIT_P   = BOX_ARGS+3
const GRADIENT_SLIDER_VALUE_P = BOX_ARGS+4

function make_gradient_draw_fn(draw_pixel) {
	return function(idata, hue, sat) {
		if (idata.ready && idata.hue == hue && idata.sat == sat)
			return
		let data = idata.data
		let w = idata.width
		let h = idata.height
		for (let y = 0; y < h; y++) {
			for (let x = 0; x < w; x++) {
				let fraction = lerp(x, 0, w-1, 0, 1)
				draw_pixel(data, (y * w + x) * 4, fraction, hue, sat)
			}
		}
		idata.ready = true
		idata.hue = hue
		idata.sat = sat
	}
}
function draw_hue_pixel(data, pixel_i, fraction) {
	hsl_to_rgb_out(data, pixel_i, fraction * 360, 1, .5)
}
function draw_sat_pixel(data, pixel_i, fraction, hue) {
	hsl_to_rgb_out(data, pixel_i, hue, fraction, .5)
}
function draw_lum_pixel(data, pixel_i, fraction, hue, sat) {
	hsl_to_rgb_out(data, pixel_i, hue, sat, fraction)
}
let draw_hue_gradient = make_gradient_draw_fn(draw_hue_pixel)
let draw_sat_gradient = make_gradient_draw_fn(draw_sat_pixel)
let draw_lum_gradient = make_gradient_draw_fn(draw_lum_pixel)

function draw_gradient_cursor(x, y, w, h, p, alpha) {
	if (p == null)
		return
	let cursor_x = round(x + p * (w-1)) + .5
	let cursor_w = ui.sp05()
	let cursor_h = ui.sp05()
	cx.fillStyle = alpha_adjust(color_obj('text'), alpha)
	cx.beginPath()
	cx.moveTo(cursor_x, y)
	cx.lineTo(cursor_x-cursor_w, y-cursor_h)
	cx.lineTo(cursor_x+cursor_w, y-cursor_h)
	cx.closePath()
	cx.moveTo(cursor_x, y+h+1)
	cx.lineTo(cursor_x-cursor_w, y+h+cursor_h+1)
	cx.lineTo(cursor_x+cursor_w, y+h+cursor_h+1)
	cx.closePath()
	cx.fill()
}

function gradient_slider(draw_gradient, name, max_value, key_step,
	shift_key_step, display_decimals
) {

	function slider_p(value) {
		return isnum(value) ? clamp(value / max_value, 0, 1) : .5
	}

	function slider_value(p) {
		return lerp(clamp(p, 0, 1), 0, 1, 0, max_value)
	}

	function is_slider_value(value) {
		return isnum(value) && value >= 0 && value <= max_value
	}

	function update(id, s) {

		s.interaction_value = undefined
		let interaction_value
		if (ui.clicked(id+'.label'))
			ui.focus(id)

		let cs = ui.drag(id, 'x')
		if (cs) {
			if (cs.drag) {
				cs.value0 = s.input_value
				ui.focus(id)
			}
			if (cs.cancel)
				interaction_value = cs.value0
			else if (cs.dragging)
				interaction_value = slider_value(
					cs.p + cs.dx / (cs.w-1))
		}

		if (ui.focused(id)) {
			let step = ui.keydown('arrowright') && 1
				|| ui.keydown('arrowleft') && -1
			if (step) {
				let value = is_slider_value(s.input_value)
					? s.input_value : s.valid_value ?? max_value / 2
				let d = ui.keypressed('shift') ? shift_key_step : key_step
				interaction_value = slider_value((value + d * step) / max_value)
				ui.capture_keys()
			} else if (ui.keydown('delete')) {
				interaction_value = null
			}
		}

		let text = ui.interaction_value(id+'.input')
		if (text !== undefined)
			interaction_value = text
		set_interaction_value(id, s, interaction_value)
	}

	ui.box_widget(name, {

		ID: GRADIENT_SLIDER_ID,

		create: function(cmd, id, value, hue, sat, fr, align, valign) {
			let min_h = next_min_h
			let s = ui.state(id)
			let field = input_field(id) ?? ui.create_field({
				type: 'number',
				min: 0,
				max: max_value,
				decimals: display_decimals,
			})
			s = ui.state(id, update)
			let prev_value = s.input_value
			value = set_value(id, s, value, field)
			if (is_slider_value(value))
				s.valid_value = value

			let input_id = id+'.input'
			let has_box_input = ui.interaction_value(input_id) !== undefined
			let text // value for the box, or nothing: the box keeps its own
			if ((!has_box_input && value !== prev_value)
					|| !ui.state_of(input_id))
				text = value == null || !isnum(value)
					? value : dec(value, display_decimals)

			let hit_p = ui.hit(id, 'p')
			let value_p = slider_p(
				is_slider_value(value) ? value : s.valid_value)

			ui.h(fr ?? 0, ui.sp1(), align, valign)
				ui.focus_group(false, null, id)
					ui.focusable(id)
					ui.stack()
						ui.min_wh(ui.em(6), max(min_h ?? 0, ui.em(1.5)))
						let i = ui_cmd_box_begin(cmd, null, null, 'c')
						a[n++] = id
						a[n++] = hue
						a[n++] = sat
						a[n++] = hit_p
						a[n++] = value_p
						ui_cmd_box_end(i)
						if (ui.focused(id))
							ui.focus_ring()
					ui.end_stack()
					ui.min_w(ui.em(3))
					ui.input(input_id, text, field, 0, null, null, 'sr')
				ui.end_focus_group()
			ui.end_h()
			return ui.value(id)
		},

		draw: function(a, i) {
			let id      = a[i+GRADIENT_SLIDER_ID]
			let hue     = a[i+GRADIENT_SLIDER_HUE]
			let sat     = a[i+GRADIENT_SLIDER_SAT]
			let hit_p   = a[i+GRADIENT_SLIDER_HIT_P]
			let value_p = a[i+GRADIENT_SLIDER_VALUE_P]

			let x = a[i+0]
			let y = a[i+1]
			let w = a[i+2]
			let h = a[i+3]

			let idata = ui.image_data(id, name, w, h)
			draw_gradient(idata, hue, sat)
			cx.putImageData(idata, x, y)

			draw_gradient_cursor(x, y, w, h, value_p, 1)
		},

		hit: function(a, i) {
			let id = a[i+GRADIENT_SLIDER_ID]
			let x = a[i+0]
			let y = a[i+1]
			let w = a[i+2]
			let h = a[i+3]
			let hs = ui.hit_rect(x, y, w, h) && ui.set_hit(id)
			if (hs) {
				hs.p = clamp(lerp(ui.mx-x, 0, w-1, 0, 1), 0, 1)
				hs.w = w
				return true
			}
		},

	})
}
gradient_slider(draw_hue_gradient, 'hue_slider', 360, 30, 1, 0)
gradient_slider(draw_sat_gradient, 'sat_slider', 1, .1, .01, 2)
gradient_slider(draw_lum_gradient, 'lum_slider', 1, .1, .01, 2)

function is_color_component(value, max_value) {
	return isnum(value) && value >= 0 && value <= max_value
}

function get_color_component_value(id, value, want_reset) {
	if (want_reset)
		return value
	let v = ui.input_value(id)
	return v !== undefined ? v : value
}

function color_picker_update(id, s) {
	s.interaction_value = undefined
	let interaction_value

	let hue_s = ui.state_of(id+'.hue')
	let sat_s = ui.state_of(id+'.sat')
	let lum_s = ui.state_of(id+'.lum')
	let hue = hue_s?.interaction_value
	let sat = sat_s?.interaction_value
	let lum = lum_s?.interaction_value
	if (hue !== undefined || sat !== undefined || lum !== undefined) {
		let input_hue = hue !== undefined ? hue : hue_s?.valid_value
		let input_sat = sat !== undefined ? sat : sat_s?.valid_value
		let input_lum = lum !== undefined ? lum : lum_s?.valid_value
		if (is_color_component(input_hue, 360)
			&& is_color_component(input_sat, 1)
			&& is_color_component(input_lum, 1)
		) {
			interaction_value = hsl_to_rgb_hex(input_hue, input_sat, input_lum)
		} else {
			interaction_value = s.input_value
		}
	}

	let text = ui.interaction_value(id+'.hex')
	if (text !== undefined)
		interaction_value = text
	set_interaction_value(id, s, interaction_value)
}

ui.color_picker = function(id, hex, field) {
	let hue_id = id+'.hue'
	let sat_id = id+'.sat'
	let lum_id = id+'.lum'
	let hex_id = id+'.hex'
	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({type: 'color'})
	s = ui.state(id, color_picker_update)
	let prev_hex = s.input_value
	let has_input_value = s.interaction_value !== undefined
	let value = set_value(id, s, hex, field)
	let has_caller_value_change = !has_input_value && value !== prev_hex

	let hue_s = ui.state_of(hue_id)
	let sat_s = ui.state_of(sat_id)
	let lum_s = ui.state_of(lum_id)
	let hex_input_value = ui.interaction_value(hex_id)
	let want_reset = !hue_s || has_caller_value_change
		|| hex_input_value !== undefined
			&& field.from_input(hex_input_value) !== undefined
	let hue = hue_s?.valid_value
	let sat = sat_s?.valid_value
	let lum = lum_s?.valid_value
	if (want_reset)
		[hue, sat, lum] = hex_to_hsl(
			field.from_input(value) !== undefined ? value : '#808080')
	let hue_value = get_color_component_value(hue_id, hue, want_reset)
	let sat_value = get_color_component_value(sat_id, sat, want_reset)
	let lum_value = get_color_component_value(lum_id, lum, want_reset)
	let gradient_hue = is_color_component(hue_value, 360)
		? hue_value : hue
	let gradient_sat = is_color_component(sat_value, 1)
		? sat_value : sat

	let has_box_input = hex_input_value !== undefined
	let text // value for the box, or nothing: the box keeps its own
	if ((!has_box_input && value !== prev_hex) || !ui.state_of(hex_id))
		text = value

	ui.v_aligned(1, ui.sp2())
		ui.h(0, ui.sp1(), 's', 'c')
			ui.label(hue_id, 'Hue', 0)
			ui.hue_slider(hue_id, hue_value, null, null, 1)
		ui.end_h()
		ui.h(0, ui.sp1(), 's', 'c')
			ui.label(sat_id, 'Saturation', 0)
			ui.sat_slider(sat_id, sat_value, gradient_hue, null, 1)
		ui.end_h()
		ui.h(0, ui.sp1(), 's', 'c')
			ui.label(lum_id, 'Luminosity', 0)
			ui.lum_slider(lum_id, lum_value, gradient_hue, gradient_sat, 1)
		ui.end_h()
		ui.h(0, ui.sp1(), 's', 'c')
			ui.label(hex_id, 'HEX', 0)
			ui.input(hex_id, text, field)
		ui.end_h()
	ui.end_v_aligned()

	return ui.value(id)
}

function color_input_update(id, s) {
	s.interaction_value = undefined
	let interaction_value
	if (ui.focused(id) && ui.keydown('ctrl c'))
		copy_input_value(s.field, s.input_value)
	let readonly = s.readonly

	ui.dropdown_update(id, s, readonly)

	let picker_id = id+'.picker'
	if (ui.dropdown_closed(id)) {
		interaction_value = ui.dropdown_picked(id)
			? ui.input_value(picker_id) : s.revert_value
	} else if (!readonly) {
		let picker_value = ui.interaction_value(picker_id)
		if (picker_value !== undefined)
			interaction_value = picker_value
	}

	if (!readonly && ui.focused(id) && ui.keydown('delete'))
		interaction_value = null
	set_interaction_value(id, s, interaction_value)
}

ui.color_swatch_margin_em = 0.5 // swatch <-> cell edge distance

// ui.color_input (id, v=, field=, fr=1, align='s', valign='c', no_box=, readonly=, want_open=) -> v
//
ui.color_input = function(id, value, field, fr, align, valign, no_box,
	readonly, want_open) {
	let picker_id = id+'.picker'
	let s = ui.state(id)
	field ??= input_field(id) ?? ui.create_field({type: 'color'})
	readonly ??= field.readonly
	s.readonly = readonly
	s = ui.state(id, color_input_update)

	ui.focusable(id)
	let state =
		(readonly ? STATE_READONLY : 0)
		| (ui.focused(id) ? STATE_FOCUSED : 0)
	ui.default_min_w(ui.em(ui.input_min_w_em))
	let open = ui.dropdown(id, null, want_open && !readonly, fr, align, valign,
		no_box, state)
	if (!open && ui.focus_inside(picker_id))
		ui.focus(id)

	value = set_value(id, s, value, field)
	if (ui.dropdown_opened(id))
		s.revert_value = s.input_value

		ui.stack('', 1, 's', 's')
			if (no_box)
				ui.m(ui.em(ui.color_swatch_margin_em))
			else
				ui.min_h(ui.line_h())
			ui.stack('', 1, 's', no_box ? 's' : 'c')
				if (field.from_input(value) !== undefined)
					ui.bb(':'+value)
			ui.end_stack()
		ui.end_stack()

	ui.dropdown_picker(id, 'b', '[', ui.sp05(),
		ui.state_of(id+'.resizer', 'w') ?? ui.em(22))

		if (open) {
			ui.p(ui.sp2())
			ui.v(0, ui.sp1())
				ui.color_picker(picker_id, value, field)
				ui.h(0, ui.sp05(), 'r')
					ui.default_button(id+'.pick')
					ui.primary_button(id+'.pick', '', S('pick', 'Pick'))
					ui.button(id+'.cancel', '', S('cancel', 'Cancel'))
				ui.end_h()
			ui.end_v()
			ui.resizer(id+'.resizer', 'r')
		}

	ui.end_dropdown(id)

	return ui.value(id)
}

//// FIELD_INPUT & NAV_INPUT -------------------------------------------------

/*

field_input builds a field's control with its label and a status icon: an x
for a validation error, a check mark for a modified cell. nav_input builds
the control for a cell of a nav, and an empty readonly text box when there
is no row.

	ui.field_input (id, v=, opt=, fr=1, align='s', valign='c') -> v  edit a field with label and status
	ui.nav_input   (id, opt, fr=1, align='s', valign='c') -> v      edit a nav cell with label and status
	ui.build_input (id, value=, opt, control, readonly=) -> value

opt:

	field      : field_input: the field to edit.
	readonly   : field_input: whether the control is readonly (field.readonly).
	nav, col   : nav_input: the nav and the column to edit.
	ri         : nav_input: the row to edit (nav.focused_ri), null for none.
	control    : the control to build: field.control, or 'lookup_input'.
	label_pos  : 't|top | l|left | lr|left-right-align | hide', field.label_pos.
	errors     : 'tooltip' (default): show errors in a tooltip while focused.
	error_mode : 'first_error', 'all_errors' (default), 'all_checked', 'all'.
	text_align : input, password_input, date_input, enum_input, list_dropdown.
	min_w      : min width.
	min_h      : min height.
	max_w      : max width: enum_input, list_dropdown.
	items      : list_dropdown, radio_list: the items (field.enum_items()).
	hv         : radio_list: 'h'|'v'.
	pad_l      : left padding.
	pad_r      : right padding.
	no_box     : no box, for inline grid editing.
	open       : open the dropdown (for dropdowns obviously).

*/

// builds the control under `id`; nav_input reads what the user made of it
// with ui.interaction_value(id).
ui.build_input = function(id, value, opt, control, readonly) {
	ui.min_w(opt.min_w)
	if (opt.min_h != null)
		ui.min_h(opt.min_h)
	if (control == 'input') {
		value = ui.input(id, value, this, null, null, null,
			opt.text_align ?? this.align, opt.no_box, readonly)
	} else if (control == 'password_input') {
		value = ui.password_input(id, value, this, null, null, null, opt.text_align,
			opt.no_box, readonly)
	} else if (control == 'code_edit') {
		value = ui.code_edit(id, value, this, opt, readonly)
	} else if (control == 'floor_editor') {
		value = ui.floor_editor(id, value, this, opt, readonly)
	} else if (control == 'checkbox') {
		value = ui.checkbox(id, value, this, null, null, null, readonly)
	} else if (control == 'toggle') {
		value = ui.toggle(id, value, this, null, null, null, readonly)
	} else if (control == 'toggle_button') {
		value = ui.toggle_button(id, value, this.label, this, null, null, null,
			readonly)
	} else if (control == 'date_input') {
		value = ui.date_input(id, value, this, null, null, null,
			opt.text_align ?? this.align, opt.no_box, readonly, opt.open)
	} else if (control == 'color_input') {
		value = ui.color_input(id, value, this, null, null, null, opt.no_box,
			readonly, opt.open)
	} else if (control == 'file_input') {
		value = ui.file_input(id, value, this, null, null, null, opt.no_box,
			readonly)
	} else if (control == 'lookup_input') {
		value = ui.lookup_input(id, value, this, null, null, null, opt.no_box,
			readonly, opt.open)
	} else if (control == 'enum_input') {
		value = ui.enum_input(id, value, this, null, null, null, opt.text_align,
			opt.max_w, opt.no_box, readonly, opt.open, opt)
	} else if (control == 'enum_toggle') {
		value = ui.enum_toggle(id, value, this, null, null, null, readonly)
	} else if (control == 'list_dropdown') {
		value = ui.list_dropdown(id, opt.items ?? this.enum_items(), value,
			this, null, null, null, opt.text_align, opt.max_w, opt.no_box, readonly,
			opt.open, opt)
	} else if (control == 'radio_list') {
		value = ui.radio_list(id, opt.items ?? this.enum_items(), value, this,
			null, 'l', null, opt.hv, readonly)
	} else if (control == 'num_slider') {
		value = ui.num_slider(id, value, this, null, null, null, readonly)
	} else if (control == 'slider') {
		value = ui.slider(id, value, this, null, null, null, readonly)
	} else {
		assert(false, 'unknown input control: ', control)
	}
	return value
}

let readonly_text_field

function build_input_row(id, value, opt, is_bound, fr, align, valign) {
	opt ??= empty
	fr ??= 1
	align ??= 's'
	valign ??= 'c'

	let s = ui.state(id+'.field_input')
	let nav = is_bound ? opt.nav : null
	let field = is_bound ? nav?.all_fields_map[opt.col]
		: opt.field ?? input_field(id)
	let ri = is_bound && field
		? (opt.ri === undefined ? nav.focused_ri : opt.ri) : null
	s.nav = nav
	s.ri = ri
	s.field = field

	let focus_id = id+'.focus_group'
	if (ri != null) {
		ui.state_of(id)
		if (ui.focus_inside(focus_id) && ui.keydown('escape')) {
			nav.revert_cell(ri, field.fi)
			ui.capture_keys()
		}
		value = nav.cell_input_val(ri, field.fi)
	}

	let control = field && (opt.control ?? field.control)
	let is_bool_control = control == 'checkbox' || control == 'toggle'
		|| control == 'toggle_button'

	let label_pos = opt.label_pos ?? field?.label_pos
	let is_label_top = label_pos == 't' || label_pos == 'top'
	let is_label_r_aligned = label_pos == 'lr'
		|| label_pos == 'left-right-align'
	let is_label_left = label_pos == 'l' || label_pos == 'left'
		|| is_label_r_aligned
	assert(label_pos == null || label_pos == 'hide'
		|| is_label_top || is_label_left, 'invalid label_pos ', label_pos)
	let has_outer_ct = is_label_left || is_label_top || is_bool_control
	let gap = is_bool_control ? ui.sp2() : ui.sp05()
	if (has_outer_ct) {
		let hv = is_label_left ? 'h' : 'v'
		let label_gap = is_label_left ? ui.sp2() : ui.sp05()
		if (control == 'toggle')
			ui.default_min_h(ui.input_h())
		ui.hv(hv, fr, label_gap, align, valign)
		if (is_bool_control) {
			if (is_label_left) {
				if (control == 'toggle')
					ui.label(id, field.label, 0,
						is_label_r_aligned ? 'r' : 'l', 'c')
				else
					ui.box()
			}
		} else {
			ui.label(id, field?.label, 0, is_label_r_aligned ? 'r' : 'l', 'c')
		}
		ui.h(1, gap, 's', 's')
	} else {
		ui.h(fr, gap, align, valign)
	}
	if (control == 'toggle' && !is_label_left)
		ui.label(id, field.label, 1, 'l', 'c')
	let box_i = ui.stack('', is_bool_control ? 0 : 1, 's', 's')

	if (opt.pad_l != null || opt.pad_r != null)
		ui.p(opt.pad_l ?? 0, 0, opt.pad_r ?? 0, 0)

		ui.focus_group(null, null, focus_id)
		// with no row there's no value to show: an empty text box stands in for
		// whatever control the field type would build.
		if (is_bound && ri == null) {
			readonly_text_field ??= ui.create_field({readonly: true})
			ui.min_w(opt.min_w)
			if (opt.min_h != null)
				ui.min_h(opt.min_h)
			value = ui.input(id, null, readonly_text_field)
		} else {
			let readonly = ri != null
				? !nav.can_change_val(ri, field.fi)
				: opt.readonly ?? field.readonly
			value = field.build_input(id, value, opt, control, readonly)
		}
		if (ri != null) {
			let input_value = ui.interaction_value(id)
			if (input_value !== undefined)
				nav.set_cell_val(ri, field.fi, input_value, {input: nav})
			field.update_nav_input(nav, ri, id)
			value = nav.cell_input_val(ri, field.fi)
		}
		ui.end_focus_group()

		let has_error = is_bound
			? ri != null && nav.cell_has_errors(ri, field.fi)
			: ui.state_of(id, 'validation').failed
		let is_modified = ri != null && nav.is_cell_modified(ri, field.fi)
		let status_id = id+'.status'
		if (has_error && (opt.errors ?? 'tooltip') == 'tooltip'
			&& (ui.focus_inside(focus_id) || hovers(status_id))) {
			ui.error_popup(id+'.error', box_i, id)
				ui.error_label(id, opt.error_mode ?? 'all_errors')
			ui.end_popup()
		}

	ui.end_stack()
	if (control == 'checkbox')
		ui.label(id, field.label, 1, 'l', 'c')
	ui.pl(ui.sp05())
	if (has_error) {
		ui.color('error-text')
		ui.text_w(ui.em(1))
		ui.icon(status_id, 'x', 0, 'c')
	} else if (is_modified) {
		ui.color('green-text')
		ui.text_w(ui.em(1))
		ui.icon(status_id, 'check', 0, 'c')
	} else {
		ui.min_w(ui.em(1))
		ui.box()
	}
	ui.end_h()
	if (has_outer_ct)
		ui.end()

	if (opt.errors == 'label') {
		ui.h(0, ui.sp2(), 'l')
			if (is_label_left)
				ui.box()
			ui.error_label(id, opt.error_mode ?? 'all_errors')
		ui.end_h()
	}

	return is_bound && has_error ? undefined : value
}

ui.field_input = function(id, value, opt, fr, align, valign) {
	return build_input_row(id, value, opt, false, fr, align, valign)
}

ui.nav_input = function(id, opt, fr, align, valign) {
	return build_input_row(id, null, opt, true, fr, align, valign)
}

//// MASTER TOGGLE BAR -----------------------------------------------------

ui.begin_master_toggle_bar = function(in_dock) {
	if (in_dock) {
		ui.open_tab_strip()
		ui.pr(ui.sp1())
		ui.h(0, ui.sp1(), 'r', 'c')
	} else {
		ui.p(ui.sp2(), ui.sp05())
		ui.h(0, ui.sp1(), 's', 'c')
		ui.bb('bg0', null, 'b', 'intense')
	}
}

ui.end_master_toggle_bar = function(in_dock) {
	ui.end_h()
	if (in_dock)
		ui.close_tab_strip()
}

ui.master_toggle_bar = function(id, param, rowset_name, auto_bind, label,
	domain, is_file
) {
	if (!ui.has_master_toggle(rowset_name, domain, id, is_file))
		return
	let in_dock = ui.in_dock_tab()
	ui.begin_master_toggle_bar(in_dock)
		let master = ui.master_toggle(id, param, rowset_name, auto_bind, label,
			domain, is_file)
	ui.end_master_toggle_bar(in_dock)
	if (master)
		ui.mark_follows_source(master.nav.id)
	return master
}

//// NAV_EDITOR: a widget that owns and edits a one-row detail nav -----------

function is_nav_editor_changed(s) {
	return s.nav.modified_n > 0 || !!s.def.is_value_changed?.(s.input_id)
}

function nav_editor_update(id, s) {
	let nav = s.nav

	// ctrl+r: drop the edits and reload the nav. ui_grid.js captures it from
	// the browser.
	if (nav.ready && ui.focus_inside(id) && ui.keydown('ctrl r')) {
		nav.revert_changes()
		let ri = nav.focused_ri
		if (ri != null) {
			let def = s.def
			let key = nav.cell_input_val(ri, nav.all_fields_map[def.key_col].fi)
			let value = nav.cell_input_val(ri, nav.all_fields_map[def.value_col].fi)
			def.revert_value?.(id+'.editor.'+key, value)
		}
		nav.reload()
		return
	}

	let ri = nav.focused_ri
	if (ri == null)
		return
	let def = s.def
	let key = nav.cell_input_val(ri, nav.all_fields_map[def.key_col].fi)
	let input_id = id+'.editor.'+key
	let save = nav.ready && !s.readonly
		&& ui.focus_inside(id) && ui.keydown('ctrl s')
	if (save)
		def.update_value?.(input_id)
	let value = ui.interaction_value(input_id)
	if (value !== undefined)
		nav.set_cell_val(ri, nav.all_fields_map[def.value_col].fi, value,
			{input: nav})
	if (save)
		nav.save()
}

ui.nav_editor = function(id, opt, def) {
	let s = ui.state(id, nav_editor_update)
	if (!s.nav) {
		s.def = def // {rowset_name, key_col, value_col, ...}
		s.input_id = null // id of the last built widget
		s.nav = ui.nav(id, {
			rowset_name: def.rowset_name,
			...opt,
			can_lose_edits: () => is_nav_editor_changed(s),
		})
		ui.on_free(id, s.nav.free)
	}
	let readonly = opt?.readonly
	s.readonly = readonly
	let nav = s.nav
	nav.can_change_rows = !readonly && (opt?.can_change_rows ?? true)
	nav.check_dependencies()
	if (is_nav_editor_changed(s))
		ui.mark_tab_modified()
	let ri = nav.focused_ri
	let key = ri != null ? nav.cell_input_val(ri,
		nav.all_fields_map[def.key_col].fi) : null

	let input_id = id+'.editor.'+key
	if (ri != null && input_id != s.input_id
		&& ui.focus_inside(s.input_id+'.focus_group'))
		ui.focus(input_id)

	ui.focus_group(false, null, id)
	ui.v(1, ui.sp())
		if (ui.has_master_toggles(nav))
			ui.master_toggle_bar(id, def.key_col, null, true, def.label,
				nav.master_domains[def.key_col])
		if (nav.load_error)
			ui.text('', nav.load_error, 0)
		let row_error = ri != null && nav.row_errors[ri]?.[0]?.error
		if (row_error)
			ui.text('', row_error, 0)
		if (ri != null) {
			let field = nav.all_fields_map[def.value_col]
			ui.focus_group(null, null, input_id+'.focus_group')
				def.build(input_id, nav.cell_input_val(ri, field.fi), field,
					!nav.can_change_val(ri, field.fi), key, nav, ri)
			ui.end_focus_group()
			s.input_id = input_id
		} else {
			ui.text('', def.empty_text, 1, 'c', 'c')
		}
	ui.end_v()
	ui.end_focus_group()
	return nav
}

//// FILE_VIEWER: the file of the focused row of a master nav ----------------

const text_mimes = { // {mime -> true}: text files besides text/*
	'application/json': true,
	'application/xml': true,
	'application/javascript': true,
}

const code_edit_opt = {lang: null} // ui.code_edit() reads it during the call

const cursor_left  = 'url(cursors/cursor_left.svg) 16 16, w-resize'
const cursor_right = 'url(cursors/cursor_right.svg) 16 16, e-resize'
const cursor_close = 'url(cursors/cursor_close.svg) 16 16, pointer'

ui.file_viewer = function(id) {
	let s = ui.state(id)
	s.zoom ??= 1 // image zoom, 1 = fitted
	s.zoom_x ??= .5 // image x at the box center, as a fraction of the image width
	s.zoom_y ??= .5 // image y at the box center, as a fraction of the image height
	ui.v(1, ui.sp())
		let master = ui.master_toggle_bar(id, 'file', null, true, 'File', null, true)
		let nav = master?.nav
		let content_id = id+'.content'
		let modal_id = id+'.modal'
		let menu_id = id+'.menu'
		// the click with which the user closes the menu is ignored.
		let is_clicked = ui.clicked(content_id) && !ui.menu_closed(menu_id)
		let want_menu = ui.rightclicked(content_id)
		if (nav && ui.focused(content_id)) {
			let rows = ui.keydown('arrowleft') && -1 || ui.keydown('arrowright') && 1
			if (rows)
				nav.move_focus(true, true, rows, 0, {input: nav})
		}
		// clicks on the open modal: close it on the top third of the content box,
		// else step rows on the left and right halves of the screen.
		if (ui.state_of(modal_id, 'open')) {
			if (ui.hit(content_id) && !want_menu && !ui.menu_open(menu_id)) {
				if (ui.my < s.y + s.h / 3) {
					ui.set_cursor(cursor_close)
					if (is_clicked)
						ui.set_modal_open(modal_id, false)
				} else {
					let rows = ui.mx < screen_w / 2 ? -1 : 1
					ui.set_cursor(rows < 0 ? cursor_left : cursor_right)
					if (nav && is_clicked)
						nav.move_focus(true, true, rows, 0, {input: nav})
				}
			}
		} else if (is_clicked) {
			ui.set_modal_open(modal_id, true)
		}
		// zoom on wheel, keeping the image point under the pointer in place.
		let image_id = id+'.image'
		let image_rect = ui.state_of(image_id) // {x, y, w, h} of the drawn image
		if (ui.wheel_dy && ui.hit(content_id) && image_rect?.w) {
			let mx_image = (ui.mx - image_rect.x) / image_rect.w
			let my_image = (ui.my - image_rect.y) / image_rect.h
			let zoom1 = max(1, s.zoom * 1.2 ** -(ui.wheel_dy / ui.em(7)))
			if (zoom1 == 1) {
				s.zoom_x = .5
				s.zoom_y = .5
			} else {
				s.zoom_x = mx_image - (mx_image - s.zoom_x) * s.zoom / zoom1
				s.zoom_y = my_image - (my_image - s.zoom_y) * s.zoom / zoom1
			}
			s.zoom = zoom1
		}
		let ri = nav?.focused_ri
		let field = nav?.all_fields_map[master.cols]
		let v = ri != null ? nav.cell_input_val(ri, field.fi) : null
		if (want_menu) {
			s.menu_items = [
				{id: 'replace', label: 'Replace', icon: 'replace',
					disabled: !(ri != null && nav.can_change_val(ri, field.fi))},
				{id: 'download', label: 'Download', icon: 'download',
					disabled: v?.file == null && v?.file_name == null},
			] // built when the user opens the menu
		}
		let picked_id = ui.menu_picked(menu_id)?.id
		if (picked_id == 'replace')
			ui.pick_files(field.accept,
				files => nav.upload_files(ri, field.fi, files), false)
		else if (picked_id == 'download')
			download_file(field.file_url(v), v.name)
		if (!ui.menu_open(menu_id) && ui.focus_inside(menu_id))
			ui.focus(content_id)
		let title = '' // modal title, built only while the modal is open
		if (v && ui.state_of(modal_id, 'open')) {
			title = v.name
			if (v.w != null)
				title += '  '+v.w+' x '+v.h
			if (v.time != null)
				title += '  '+format_date(v.time, null, 'm', true)
		}
		// the content is built in the modal while it is open, else in the pane.
		let is_modal_open = ui.modal(modal_id, title)
		if (is_modal_open)
			ui.min_wh(screen_w * .9, screen_h * .9)
		ui.focusable(content_id)
		ui.stack(content_id, 1, null, null, null, null, true)
			ui.measure(id) // content box rect -> s.x, s.y, s.w, s.h
			// a value is only {name} while its file is read: see set_file_cells().
			if (v == null) {
				if (!is_modal_open)
					ui.text('', 'Select a file', 1, 'c', 'c')
			} else if (v.mime?.startsWith('image/')) {
				ui.capture_ctrl_wheel(content_id)
				ui.img(field.file_url(v), 1, 'c', 'c', null, image_id,
					s.zoom, s.zoom_x, s.zoom_y)
			} else if (v.mime?.startsWith('text/') || text_mimes[v.mime]) {
				let url = field.file_url(v)
				if (url != s.text_url) {
					s.text_url = url // url of the shown text file
					s.text = null // its text, once loaded
					s.lang = v.name.match(/\.([^./]+)$/)?.[1].toLowerCase() // its language
					nav.load_file(field, v)
						.then(data_url => fetch(data_url))
						.then(res => res.text())
						.then(function(text) {
							let s1 = ui.state_of(id)
							if (s1?.text_url != url)
								return
							s1.text = text
							animate() // rebuild() has no effect outside ui.main()
						})
				}
				if (s.text != null) {
					code_edit_opt.lang = s.lang
					ui.code_edit(id+'.text', s.text, null, code_edit_opt, true)
				}
			} else {
				ui.text('', v.name, 1, 'c', 'c')
			}
			ui.menu(menu_id, s.menu_items, want_menu)
		ui.end_stack()
		if (is_modal_open)
			ui.end_modal()
	ui.end_v()
}

ui.views.file_viewer = {
	label: 'File viewer', icon: 'eye', category: 'Tools',
	build: function(id) { ui.file_viewer(id+'.widget') },
}

//// POLYLINE ----------------------------------------------------------------

/*

	ui.polyline (id, points, closed=,
	             fill_color=, fill_color_state=,
	             stroke_color=, stroke_color_state=, line_width=1)

*/

function set_points(cx, x0, y0, a, pi1, pi2, closed, offset) {
	cx.beginPath()
	let x = a[pi1+0] + offset
	let y = a[pi1+1] + offset
	cx.moveTo(x0 + x, y0 + y)
	for (let i = pi1 + 2; i < pi2; i += 2) {
		let x = a[i+0] + offset
		let y = a[i+1] + offset
		cx.lineTo(x0 + x, y0 + y)
	}
	if (closed)
		cx.closePath()
}

let POLYLINE_STROKE_COLOR       = 5
let POLYLINE_STROKE_COLOR_STATE = 6
let POLYLINE_LINE_WIDTH         = 7
let POLYLINE_POINTS             = 8

ui.widget('polyline', {
	create: function(cmd,
			id, points, closed,
			fill_color, fill_color_state,
			stroke_color, stroke_color_state,
			line_width,
	) {
		if (isstr(points))
			points = points.split(/\s+/).map(num)
		assert(points.length % 2 == 0, 'invalid point array')
		if (!points.length)
			return
		let i = ui_cmd_begin(cmd)
		a[n++] = id
		a[n++] = ui.ct_i() - i
		a[n++] = (closed ?? 0) ? 1 : 0
		a[n++] = fill_color   ?? 0
		a[n++] = parse_state(fill_color_state  )
		a[n++] = stroke_color ?? 0
		a[n++] = parse_state(stroke_color_state)
		a[n++] = line_width ?? 1
		for (let j = 0; j < points.length; j++)
			a[n++] = points[j]
		ui_cmd_end(i)
		return i
	},
	measure: function(a, i, axis) {
		if (axis == 0) {
			let stroke_color = a[i+POLYLINE_STROKE_COLOR]
			let line_width   = a[i+POLYLINE_LINE_WIDTH]
			let pi1 = i+POLYLINE_POINTS
			let pi2 = cmd_arg_end_i(a, i)
			let x1 =  1/0
			let y1 =  1/0
			let x2 = -1/0
			let y2 = -1/0
			for (let i = pi1; i < pi2; i += 2) {
				let x = a[i+0]
				let y = a[i+1]
				x1 = min(x1, x)
				y1 = min(y1, y)
				x2 = max(x2, x)
				y2 = max(y2, y)
			}
			if (stroke_color) {
				let hlw = line_width / 2
				x1 -= hlw
				y1 -= hlw
				x2 += hlw
				y2 += hlw
			}
			add_ct_min_wh(a, 0, (x2-x1) * dpr)
			add_ct_min_wh(a, 1, (y2-y1) * dpr)
		}
	},
	draw: function(a, i) {
		let pi1 = i+POLYLINE_POINTS
		let pi2 = cmd_arg_end_i(a, i)
		let ct_i = i+a[i+1]
		let x0 = a[ct_i+0]
		let y0 = a[ct_i+1]
		let closed             = a[i+2]
		let fill_color         = a[i+3]
		let fill_color_state   = a[i+4]
		let stroke_color       = a[i+POLYLINE_STROKE_COLOR]
		let stroke_color_state = a[i+POLYLINE_STROKE_COLOR_STATE]
		let line_width         = a[i+POLYLINE_LINE_WIDTH]
		cx.save()
		cx.translate(x0, y0)
		cx.scale(dpr, dpr)
		if (fill_color) {
			set_points(cx, 0, 0, a, pi1, pi2, closed, 0)
			cx.fillStyle = color_css(fill_color, fill_color_state)
			cx.fill()
		}
		if (stroke_color) {
			set_points(cx, 0, 0, a, pi1, pi2, closed, line_width / 2)
			cx.strokeStyle = color_css(stroke_color, stroke_color_state)
			cx.lineWidth = line_width
			cx.stroke()
			cx.lineWidth = 1
		}
		cx.restore()
	},
	hit: function(a, i) {
		let id = a[i+0]
		if (!id)
			return
		let ct_i = i+a[i+1]
		let x0 = a[ct_i+0]
		let y0 = a[ct_i+1]
		let closed = a[i+2]
		let pi1 = i+POLYLINE_POINTS
		let pi2 = cmd_arg_end_i(a, i)
		set_points(cx, x0, y0, a, pi1, pi2, closed)
		if (cx.isPointInPath(ui.mx, ui.my)) {
			set_hit(id)
			return true
		}
	},
})

//// BG_DOTS -----------------------------------------------------------------

// background animation with randomly connected dots.
// ui.bg_dots (id, speed=1) -> i

{
let dot_density = 1 // per 100px^2 surface
let max_distance = 320 // between two dots

function point_distance(p1, p2) {
	let dx = abs(p1.x - p2.x)
	let dy = abs(p1.y - p2.y)
	return Math.sqrt(dx**2 + dy**2)
}

function random(min, max) {
	return Math.random() * (max - min) + min
}

function coinflip(a, b) {
	return Math.random() > 0.5 ? a : b
}

ui.widget('bg_dots', {

	create: function(cmd, id, speed) {
		assert(id, 'id required')
		let i = ui_cmd_begin(cmd)
		a[n++] = id
		a[n++] = ui.ct_i() - i
		a[n++] = round((speed ?? 1) * 1024)
		ui_cmd_end(i)
		return i
	},

	draw: function(a, i) {

		let id    = a[i+0]
		let ct_i  = i+a[i+1]
		let speed = a[i+2] / 1024

		let x = a[ct_i+0]
		let y = a[ct_i+1]
		let w = a[ct_i+2]
		let h = a[ct_i+3]

		let dot_num = round(w * h / 10000 * dot_density)

		if (!dot_num)
			return

		let s = ui.render_state(id)
		let dots = s.dots
		if (!dots) {
			dots = []
			s.dots = dots

			dots.mouse_dot = {}
			dots.push(dots.mouse_dot)
		}

		for (let i = dots.length; i < dot_num+1; i++) {
			let t = {}
			let d = max_distance
			t.x  = random(-d, w+d)
			t.y  = random(-d, h+d)
			t.vx = random(0.1, 1) * coinflip(1, -1)
			t.vy = random(0.1, 1) * coinflip(1, -1)
			dots.push(t)
		}
		dots.length = dot_num+1

		dots.mouse_dot.x = (ui.mx ?? -1000) - x
		dots.mouse_dot.y = (ui.my ?? -1000) - y

		cx.save()

		cx.translate(x, y)

		cx.beginPath()
		cx.rect(0, 0, w, h)
		cx.clip()

		cx.fillStyle = hsl_adjust(color_obj('label'), 1, 1, 0.5, 1)
		for (let t of dots) {
			if (t != dots.mouse_dot) {
				cx.beginPath()
				cx.arc(t.x, t.y, 2, 0, Math.PI*2, true)
				cx.closePath()
				cx.fill()
			}
		}

		let color = color_obj('label')
		cx.lineWidth = 0.8
		for (let i = 0; i < dots.length; i++) {
			for (let j = i+1; j < dots.length; j++) {
				let t1 = dots[i]
				let t2 = dots[j]
				let dp = point_distance(t1, t2) / max_distance
				if (dp < 1) {
					let alpha = (1 - dp) / 2
					cx.strokeStyle = hsl_adjust(color, 1, 1, 0.5, alpha)
					cx.beginPath()
					cx.moveTo(t1.x, t1.y)
					cx.lineTo(t2.x, t2.y)
					cx.stroke()
				}
			}
		}
		cx.lineWidth = 1

		if (speed)
			for (let t of dots) {
				if (t != dots.mouse_dot) {
					t.x += t.vx * speed
					t.y += t.vy * speed
					let d = max_distance
					if (!(t.x > -d && t.x < w+d && t.y > -d && t.y < h+d)) { // dead
						if (coinflip(0, 1)) {
							t.x = random  (-d, w+d)
							t.y = coinflip(-d, h+d)
						} else {
							t.x = coinflip(-d, w+d)
							t.y = random  (-d, h+d)
						}
						t.vx = random(0.1, 1) * (t.x > w / 2 ? -1 : 1)
						t.vy = random(0.1, 1) * (t.y > h / 2 ? -1 : 1)
					}
				}
			}

		cx.restore()

		animate()
	},

})
}

//// FRAME GRAPHS ------------------------------------------------------------

ui.frame_graphs = {}
function frame_graph(name, color, unit, decimals, min, max, duration) {
	let n = 60 * (duration ?? 2)
	let va = []
	let mf = 10**decimals
	let g = {i: 0, n: n, color: color, unit: unit, min: min, max: max, decimals: decimals, mf: mf,
		values: va}
	for (let i = 0; i < n; i++)
		va[i] = min
	g.push = function(v) {
		va[g.i] = round(v * mf)
		g.i = (g.i + 1) % n
	}
	ui.frame_graphs[name] = g
}
function frame_graph_push(name, v) {
	ui.frame_graphs[name].push(v)
}
ui.frame_graph_push = frame_graph_push

frame_graph('frame_delta_time' , '#666', 'ms'  , 1, 0,  2/60 * 1000)
frame_graph('frame_time'       , '#fff', 'ms'  , 1, 0,  2/60 * 1000)
frame_graph('frame_make_time'  , '#0f0', 'ms'  , 1, 0,  2/60 * 1000)
frame_graph('frame_layout_time', '#00f', 'ms'  , 1, 0,  2/60 * 1000)
frame_graph('frame_draw_time'  , '#f00', 'ms'  , 1, 0,  2/60 * 1000)
frame_graph('frame_hit_time'   , '#f0f', 'ms'  , 1, 0,  2/60 * 1000)

let overlapped_frame_graphs = []
for (let name in ui.frame_graphs) {
	let g = ui.frame_graphs[name]
	if (g.color)
		overlapped_frame_graphs.push(g)
}

function draw_graph(x0, y0, w, h, g, with_agg) {

	cx.save()

	let min =  1/0
	let max = -1/0
	let sum = 0
	let avg = 0

	cx.beginPath()
	cx.rect(x0, y0, w, h)
	cx.clip()

	cx.beginPath()
	let step = Math.max(1, round((g.n / w) * 2))
	let i0 = step - g.i % step
	let n = 0
	for (let i = 0; i < g.n; i += step) {
		let v = g.values[(g.i+i0+i) % g.n] / g.mf
		min = Math.min(min, v)
		max = Math.max(max, v)
		sum += v
		n++
		let x = x0 + lerp(i0+i, 0, g.n, 0, w + step)
		let y = y0 + lerp(v, g.min, g.max, h, 0)
		if (!i)
			cx.moveTo(x, y)
		else
			cx.lineTo(x, y)
	}
	avg = sum / n
	cx.strokeStyle = g.color ?? color_css('link')
	cx.stroke()

	if (with_agg) {

		cx.fillStyle = color_css('label')
		let y1 = y0 + ui.em()
		let x1 = x0 + ui.sp()
		cx.font = 'normal ' + (font_size_normal * .75) + 'px ' + default_font
		cx.textAlign = 'left'
		let y = y1
		let x = x1
		cx.fillText('min', x, y); y += ui.em()
		cx.fillText('max', x, y); y += ui.em()
		cx.fillText('avg', x, y)
		y = y1
		x = x1 + ui.em(6)
		let d = g.decimals
		cx.textAlign = 'right'
		cx.fillText(dec(min, d)+g.unit, x, y); y += ui.em()
		cx.fillText(dec(max, d)+g.unit, x, y); y += ui.em()
		cx.fillText(dec(avg, d)+g.unit, x, y)

	}

	cx.restore()

}

ui.box_widget('frame_graph_overlapped', {
	create: function(cmd, fr, align, valign) {
		let i = ui_cmd_box_begin(cmd, fr, align, valign)
		a[n++] = overlapped_frame_graphs
		ui_cmd_box_end(i)
	},
	draw: function(a, i) {
		let x0 = a[i+0]
		let y0 = a[i+1]
		let w  = a[i+2]
		let h  = a[i+3]
		let graphs = a[i+BOX_ARGS+0]
		for (let g of graphs)
			draw_graph(x0, y0, w, h, g, false)
	},
})

ui.box_widget('frame_graph', {
	create: function(cmd, name, fr, align, valign) {
		let i = ui_cmd_box_begin(cmd, fr, align, valign)
		a[n++] = name
		a[n++] = ui.frame_graphs[name]
		ui_cmd_box_end(i)
	},
	draw: function(a, i) {
		let x0 = a[i+0]
		let y0 = a[i+1]
		let w  = a[i+2]
		let h  = a[i+3]
		let g    = a[i+BOX_ARGS+1]
		if (!g) return
		draw_graph(x0, y0, w, h, g, true)
	},
})

//// LIVE_MOVE_MIXIN ---------------------------------------------------------

// live-move list element pattern.

// usage:
//	  ui.live_move_mixin (e=) -> e   add list movement methods
// implements:
//   move_element_start(move_i, move_n, i1, i2[, x1, x2])
//   move_element_update(elem_x)
//   move_element_update_dx(elem_dx)
//   move_element_stop() -> over_i
// uses:
//   movable_element_size(elem_i) -> w
//   set_movable_element_pos(i, x, moving)
//
ui.live_move_mixin = function(e) {

	e = e || {}

	let move_i1, move_i2, i1, i2, i1x, i2x, offsetx
	let move_x0, move_x, over_i, over_p, over_x
	let sizes

	e.move_element_start = function(move_i, move_n, _i1, _i2, _i1x, _i2x, _offsetx) {
		move_n = move_n ?? 1
		move_i1 = move_i
		move_i2 = move_i + move_n
		move_x = null
		over_i = null
		over_x = null
		i1  = _i1
		i2  = _i2
		i1x = _i1x
		i2x = _i2x
		offsetx = _offsetx || 0
		sizes = []
		for (let i = i1; i < i2; i++)
			sizes[i] = e.movable_element_size(i)
		if (i1x == null) {
			i1x = 0
			for (let i = 0; i < i1; i++)
				i1x += e.movable_element_size(i)
			i2x = i1x
			for (let i = i1; i < i2; i++) {
				if (i < move_i1 || i >= move_i2)
					i2x += sizes[i]
			}
		}
		move_x0 = 0
		for (let i = i1; i < move_i; i++)
			move_x0 += sizes[i]
		e.x0 = move_x0
		e.move_element_update_dx(0)
	}

	e.move_element_stop = function() {
		set_moving_element_pos(over_x, false)
		return over_i
	}

	function hit_test(elem_x) {
		let x = i1x
		let x0 = i1x
		let last_over_i = over_i
		let new_over_i, new_over_p
		for (let i = i1; i < i2; i++) {
			if (i < move_i1 || i >= move_i2) { // skip moving elements
				let w = sizes[i]
				let x1 = x + w / 2
				if (elem_x < x1) {
					new_over_i = i
					new_over_p = lerp(elem_x, x0, x1, 0, 1)
					over_i = new_over_i
					over_p = new_over_p
					return new_over_i != last_over_i
				}
				x += w
				x0 = x1
			}
		}
		new_over_i = i2
		let x1 = i2x
		new_over_p = lerp(elem_x, x0, x1, 0, 1)
		over_i = new_over_i
		over_p = new_over_p
		return new_over_i != last_over_i
	}

 	// `[i1..i2)` index generator with `[move_i1..move_i2)` elements moved.
	function each_index(f) {
		if (over_i < move_i1) { // moving upwards
			for (let i = i1     ; i < over_i ; i++) f(i)
			for (let i = move_i1; i < move_i2; i++) f(i, true)
			for (let i = over_i ; i < move_i1; i++) f(i)
			for (let i = move_i2; i < i2     ; i++) f(i)
		} else {
			for (let i = i1     ; i < move_i1; i++) f(i)
			for (let i = move_i2; i < over_i ; i++) f(i)
			for (let i = move_i1; i < move_i2; i++) f(i, true)
			for (let i = over_i ; i <  i2    ; i++) f(i)
		}
	}

	function set_moving_element_pos(x, moving, vi) {
		for (let i = move_i1; i < move_i2; i++) {
			e.set_movable_element_pos(i, x != null ? offsetx + x : null, moving, vi)
			x += sizes[i]
			if (vi != null)
				vi++
		}
	}

	e.move_element_update = function(elem_x) {
		elem_x = elem_x != null ? clamp(elem_x, i1x, i2x) : null
		if (elem_x == move_x)
			return
		move_x = elem_x
		e.move_x = move_x
		if (hit_test(move_x ?? 1/0)) { // first time always hits because over_i is null
			e.over_i = over_i
			e.over_p = over_p
			let x = i1x
			over_x = null
			let vi = 0 // visual index
			let mx = move_x
			each_index(function(i, moving) {
				if (moving) {
					over_x = over_x ?? x
					e.set_movable_element_pos(i, mx != null ? offsetx + mx : null, true, vi)
					if (mx != null)
						mx += sizes[i]
				} else {
					e.set_movable_element_pos(i, offsetx + x, false, vi)
				}
				x += sizes[i]
				vi++
			})
		} else {
			set_moving_element_pos(move_x, true)
		}
	}

	e.move_element_update_dx = function(elem_dx) {
		e.move_element_update(move_x0 + elem_dx)
	}

	return e
}

//// DOCK --------------------------------------------------------------------

/*

	ui.dock  (id, layout, on_build_tab, opt=)   build a dock layout
	  tab.live               : t|f      build unselected tab hidden for layout
	  tablist.vertical_tabs  : t|f      stack tabs beside the pane
	  opt.tabs_side           : 't'|'b'  tab strip side (default 't')
	  opt.can_add_remove_tabs : t|f      allow add/remove tabs
	  opt.can_move_tabs       : t|f      reorder (default can_add_remove_tabs)
	  opt.can_change_layout   : t|f      allow docking tabs anywhere
	  opt.save_layout         : t|f      restore/save layout (default true)
	  opt.strip_max_w         : w        grow horizontal strip up to w
	ui.set_dock_tab   (id, tab_id, props)   update tab properties
	ui.remove_dock_tab (id, tab_id)          remove a dock tab
	ui.select_dock_tab (id, tab_id)          select a dock tab
	ui.dock_closed_containers (id) -> items  closed containers, as menu items with layout
	ui.restore_dock_container (id, tab_id, closed_tab_id)
	  show a closed container in tab tab_id and forget it as closed
TAB STRIP REC BOX
	ui.open_tab_strip  ()                    begin recording tab strip content
	ui.close_tab_strip ()                    stop recording tab strip content
	ui.in_dock_tab     () -> t|f             inside a dock tab's build
	ui.set_current_tab_title (title, icon=)  set enclosing dock tab's title
FROZEN & HOT STATE
	ui.can_follow_source (source_id) -> t|f  false when an enclosing dock tab
	  that doesn't enclose source_id is frozen
	ui.mark_follows_source (source_id)       mark hot the enclosing dock tabs
	  that don't enclose source_id
	ui.freeze_current_tab (source_id) -> t|f freeze the enclosing dock tab
	  if it doesn't enclose source_id and its dock can add tabs, and add an
	  unfrozen copy after it
MODIFIED STATE
	ui.mark_tab_modified ()                  mark modified the enclosing dock tabs

*/

function tabbox(
	id, s, tab, is_selected, is_hover, has_close_button, vertical_tabs,
	move_area
) {
	let title = tab.title ?? 'New Tab'
	let box_id = id+'.tabbox.'+tab.id
	ui.focusable(box_id)
	ui.keep_focus(box_id)
	ui.capture_enter(box_id)
	ui.stack(box_id)
	ui.measure(box_id)
	ui.focus_ring(box_id)
	let state = is_hover && !is_selected ? 'hover' : null
	let border_sides
	if (move_area !== undefined && move_area != 'strip')
		border_sides = 1
	else if (vertical_tabs)
		border_sides = is_selected ? 'b' : s.is_strip_bottom ? 'bl' : 'br'
	else
		border_sides = is_selected ? 'r' : s.is_strip_bottom ? 'tr' : 'br'
	ui.bb(is_selected ? 'bg' : 'bg1', state, border_sides, 'intense')
	ui.ph(ui.em(vertical_tabs ? .75 : 1.5), ui.em(.25))
	ui.pv(ui.em(0.65))
   ui.min_h(ui.line_h())
	ui.h(0, ui.sp())
		if (tab.icon)
			ui.icon('', tab.icon, 0)
		let can_edit_title = !!tab.layout || tab.can_edit_title
		let is_starting_edit = can_edit_title && ui.dblclicked(box_id)
		if (can_edit_title && (is_starting_edit || s.edit_tab_id == tab.id)) {
			let text_id = id+'.tabtitle.'+tab.id
			if (is_starting_edit) {
				s.edit_tab_id = tab.id // tab whose title is being edited
				ui.select_text(text_id, 0, 1/0)
				ui.focus(text_id)
			}
			let value = is_starting_edit ? title : undefined
			ui.text_editable(text_id, value, 0)
			ui.capture_enter(text_id)
			ui.capture_escape(text_id)
		} else {
			if (tab.hot)
				ui.font_style('italic')
			ui.text('', title)
		}
		ui.min_w(ui.em(1.55))
		ui.stack('', 0)
		if (has_close_button) {
			ui.font_size(0.85)
			ui.min_wh(0, 0)
			// using id+'.tabclose' instead of uid+'.tabbox.close'
			// because that prefix is for ui.dock() drag state.
			ui.bare_button(id+'.tabclose.'+tab.id, 'x', '')
		} else if (tab.modified) {
			ui.font_size(0.6)
			ui.color('green-text')
			ui.icon('', 'circle-filled', 1, 'c', 'c')
		}
		ui.end_stack()
	ui.end_h()
	ui.end_stack()
}

function tab_gap(size, vertical_tabs) {
	if (vertical_tabs)
		ui.min_h(size)
	else
		ui.min_w(size)
	// scroll the strip to show where the dragged tab would drop.
	ui.scroll_to_view_next_box()
	ui.stack('', 0)
	ui.bb('bg2')
	ui.end_stack()
}

function tab_strip(
	id, s, tablist, tablist_id, selected_tab, cs, added_tab_id, opt,
	orientation_changed
) {
	let reveal_selected = orientation_changed || !ui.state_of(tablist_id)
	let vertical_tabs = tablist.vertical_tabs
	let hv = vertical_tabs ? 'v' : 'h'
	let tabs = tablist.tabs
	let is_moving = cs?.moved // the user is dragging a tab of this dock
	let strip_id = tablist_id+'.strip'
	ui.stack(strip_id, 0)
	ui.measure(strip_id)
	if (is_moving && cs.src_tablist == tablist)
		draw_dock_drag(id, s, cs)
	let border_side = vertical_tabs ? s.is_strip_bottom ? 'l' : 'r' : 'b'
	ui.bb('bg1', null, border_side, 'intense')
	let skip_tab = is_moving && cs.src_tablist == tablist // dragged tab
		? tabs[cs.tab_i] : null
	// gap_i counts only the tabs that the strip draws, so not skip_tab.
	let gap_i = is_moving && cs.drop_tablist == tablist && cs.drop_area == 'strip'
		? cs.drop_insert_i : null
	let gap_size = gap_i != null
		? ui.state_of(id+'.tabbox.'
			+cs.src_tablist.tabs[cs.tab_i].id, vertical_tabs ? 'h' : 'w')
		: null
	ui.hv(hv, 1, 0, 's', 's')
	if (!vertical_tabs)
		ui.sb_max_wh(opt.strip_max_w)
	ui.sb(tablist_id, 1, vertical_tabs ? 'contain' : 'auto-hover',
		vertical_tabs ? 'auto-hover' : 'contain')
	ui.hv(hv, 0, 0, vertical_tabs ? 's' : 'l', 't')
	ui.measure(tablist_id+'.tabs')
	let drawn_n = 0 // number of tabs drawn so far
	for (let tab_i = 0, n = tabs.length; tab_i < n; tab_i++) {
		let tab = tabs[tab_i]
		if (tab == skip_tab)
			continue
		if (drawn_n == gap_i)
			tab_gap(gap_size, vertical_tabs)
		let box_id = id+'.tabbox.'+tab.id
		// pointer on the close button: hit() answers for it, not for the tab.
		let is_selected = tab == selected_tab
		let is_hover = hit(id+'.tabclose.'+tab.id) || captured_or_hit(box_id)
		let has_close_button = tab.close_button && s.can_add_remove_tabs
			&& is_hover && !is_moving
		if (tab.id == added_tab_id || reveal_selected && is_selected)
			ui.scroll_to_view_next_box()
		tabbox(id, s, tab, is_selected, is_hover, has_close_button,
			vertical_tabs)
		drawn_n++
	}
	if (drawn_n == gap_i)
		tab_gap(gap_size, vertical_tabs)
	// Reserve space for the strip even when it has no tabs.
	if (vertical_tabs) {
		ui.min_w(ui.line_h())
	} else {
		ui.pv(ui.em(0.65))
		ui.min_h(ui.line_h())
	}
	ui.box()
	ui.end_hv()
	ui.end_sb()
	if (s.can_add_remove_tabs) {
		ui.font_size(1)
		ui.ph(ui.sp())
		ui.bare_button(tablist_id+'.plus', 'plus', '')
	}
	ui.hv(hv, 0, 0, vertical_tabs ? 's' : 'r', vertical_tabs ? 'b' : 'c')
	ui.rec_box(tab_strip_rec_i, 0)
	if (opt.on_build_strip)
		opt.on_build_strip(tablist_id, selected_tab, tablist, s.root)
	ui.end_hv()
	ui.end_hv()
	ui.end_stack()
}

/*
Copy a layout: assign unique stable keys for ids, remove empty tablists and
replace single-branch splits, and select the first tab when the selected tab
from the layout is missing.
layout: one of:
	{tabs: [{id, title, ...}, ...], selected_tab_id: tab_id, vertical_tabs}, or
	{split: 'h'|'v', size, unit, fixed_side, side1: node, side2: node}
*/
function create_dock_layout(s, layout) {

	// empty tablist: remove it.
	// split with one side missing: replace it with the other side.
	function add_node(layout_node) {
		let key = s.next_key++
		if (layout_node.split) {
			let side1 = add_node(layout_node.side1)
			let side2 = add_node(layout_node.side2)
			if (!side1 || !side2)
				return side1 ?? side2
			return {
				key: key,
				split: layout_node.split,
				size: layout_node.size,
				unit: layout_node.unit,
				fixed_side: layout_node.fixed_side,
				side1: side1,
				side2: side2,
			}
		}
		let tabs = layout_node.tabs.map(function(tab) {
			tab = assign({}, tab)
			if (tab.layout)
				tab.layout = create_dock_layout(s, tab.layout)
			return tab
		})
		if (!tabs.length)
			return null
		let selected_tab = tabs.find(tab => tab.id == layout_node.selected_tab_id)
		return {
			key: key,
			tabs: tabs,
			selected_tab_id: (selected_tab ?? tabs[0]).id,
			vertical_tabs: layout_node.vertical_tabs,
		}
	}

	// no tabs at all: an empty root tablist, whose strip shows only the "+".
	return add_node(layout)
		?? {
			key: s.next_key++,
			tabs: [],
			selected_tab_id: null,
			vertical_tabs: layout.vertical_tabs,
		}
}

function walk_dock_tablists(
	node, on_tablist, arg1, arg2, is_visible, skip_tab
) {
	if (node.split) {
		return (
			walk_dock_tablists(
				node.side1, on_tablist, arg1, arg2, is_visible, skip_tab) ||
			walk_dock_tablists(
				node.side2, on_tablist, arg1, arg2, is_visible, skip_tab)
		)
	} else {
		for (let tab of node.tabs) {
			if (!tab.layout) continue
			if (tab == skip_tab) continue
			if (is_visible && tab.id != node.selected_tab_id) continue
			let ret = walk_dock_tablists(
				tab.layout, on_tablist, arg1, arg2, is_visible, skip_tab)
			if (ret)
				return ret
		}
		return on_tablist(node, arg1, arg2)
	}
}
function find_dock_tablist(root, tab_id) {
	return walk_dock_tablists(root, find_tablist_with_tab, tab_id)
}
function find_tablist_with_tab(node, tab_id) {
	for (let tab of node.tabs)
		if (tab.id == tab_id)
			return node
	return null
}

function add_tablist_tab_ids(node, tab_ids) {
	for (let tab of node.tabs)
		tab_ids.add(tab.id)
}
function restore_dock_tabs(node, restore_tab) {
	for (let i = 0; i < node.tabs.length; i++)
		node.tabs[i] = restore_tab(node.tabs[i])
}
function add_dock_tab_ids(root, tab_ids) {
	return walk_dock_tablists(root, add_tablist_tab_ids, tab_ids)
}
function new_dock_tab_id(s) {
	let tab_ids = set() // {tab_id}
	add_dock_tab_ids(s.root, tab_ids)
	for (let closed_tab of s.closed_containers) {
		tab_ids.add(closed_tab.id)
		add_dock_tab_ids(closed_tab.layout, tab_ids)
	}
	let tab_n = 1 // number in the id of the new tab
	while (tab_ids.has('tab'+tab_n))
		tab_n++
	return 'tab'+tab_n
}

function serialize_dock_layout(node) {
	if (node.split) {
		return {
			key: node.key,
			split: node.split,
			size: node.size,
			unit: node.unit,
			fixed_side: node.fixed_side,
			side1: serialize_dock_layout(node.side1),
			side2: serialize_dock_layout(node.side2),
		}
	}
	let tabs = []
	for (let tab of node.tabs)
		tabs.push(serialize_dock_tab(tab))
	return {
		key: node.key,
		tabs: tabs,
		selected_tab_id: node.selected_tab_id,
		vertical_tabs: node.vertical_tabs,
	}
}
function serialize_dock_tab(tab) {
	return {
		id: tab.id,
		kind: tab.kind,
		args: tab.args,
		title: tab.title,
		icon: tab.icon,
		close_button: tab.close_button,
		layout: tab.layout ? serialize_dock_layout(tab.layout) : undefined,
		frozen: tab.frozen,
		hot: tab.hot,
		live: tab.live,
	}
}
function serialize_dock_root() {
	return serialize_dock_layout(this)
}

function save_dock_layout(id, s) {
	if (!s.save_layout)
		return
	s.root.toJSON = serialize_dock_root
	ui.save_state(id, 'root', s.root, true)
	ui.save_state(id, 'next_key', s.next_key)
	ui.save_state(id, 'closed_containers', s.closed_containers, true)
}

// copy & paste tabs as JSON text -------------------------------------------

const dock_tab_format = 'sdk-dock-tab-1'

function copy_dock_tab(tab) {
	let clipboard_text = json({
		format: dock_tab_format,
		tab: serialize_dock_tab(tab),
	})
	copy_to_clipboard(clipboard_text)
}

// frozen param vals are not copied, so the pasted tab follows the sources.
function reset_pasted_dock_tab(s, tab, restore_tab) {
	tab.id = new_dock_tab_id(s)
	delete tab.frozen
	delete tab.hot
	return restore_tab ? restore_tab(tab) : tab
}
function reset_pasted_dock_tablist(node, s, restore_tab) {
	for (let i = 0; i < node.tabs.length; i++) {
		let tab_id0 = node.tabs[i].id
		node.tabs[i] = reset_pasted_dock_tab(s, node.tabs[i], restore_tab)
		if (node.selected_tab_id == tab_id0)
			node.selected_tab_id = node.tabs[i].id
	}
}

function paste_dock_tab(s, tablist, menu_tab, restore_tab) {
	navigator.clipboard.readText().then(function(text) {
		let clipboard_data = try_json_arg(text)
		if (clipboard_data?.format != dock_tab_format)
			return
		let tab = reset_pasted_dock_tab(s, clipboard_data.tab, restore_tab)
		if (tab.layout)
			tab.layout = create_dock_layout(s, tab.layout)
		let tab_i = menu_tab
			? tablist.tabs.indexOf(menu_tab) + 1 : tablist.tabs.length
		insert(tablist.tabs, tab_i, tab)
		// nested tabs get new ids only after the tab is in the dock, so that
		// new_dock_tab_id() sees the ids already given to their siblings.
		if (tab.layout)
			walk_dock_tablists(tab.layout, reset_pasted_dock_tablist,
				s, restore_tab)
		tablist.selected_tab_id = tab.id
		save_dock_layout(s.id, s)
		ui.rebuild('dock_tab_pasted')
	}, noop)
}

function find_dock_parent(node, child) {
	if (node.split) {
		if (node.side1 == child || node.side2 == child)
			return node
		return (
			find_dock_parent(node.side1, child) ??
  			find_dock_parent(node.side2, child)
		)
	} else {
		for (let tab of node.tabs) {
			if (tab == child)
				return node
			if (!tab.layout)
				continue
			if (tab.layout == child)
				return tab
			let parent = find_dock_parent(tab.layout, child)
			if (parent)
				return parent
		}
		return null
	}
}

function get_dock_state_scope(scope, prev_dock) {
	for (; scope; scope = scope.parent) {
		if (!scope.dock) continue
		if (scope.dock == prev_dock) continue
		return scope
	}
}

function find_dock_shared_depth(node, tab0, tab1, depth) {
	if (node.split) {
		let found1 = find_dock_shared_depth(node.side1, tab0, tab1, depth + 1)
		if (found1 >= 2) return found1
		let found2 = find_dock_shared_depth(node.side2, tab0, tab1, depth + 1)
		if (found2 >= 2) return found2
		return found1 + found2 == 2 ? 2 + depth : found1 + found2
	}
	let found_n = 0
	for (let tab of node.tabs) {
		let tab_found_n = (tab == tab0 ? 1 : 0) + (tab == tab1 ? 1 : 0)
		if (tab.layout) {
			let found = find_dock_shared_depth(tab.layout, tab0, tab1, depth + 2)
			if (found >= 2) return found
			tab_found_n += found
		}
		if (tab_found_n == 2) return 2 + depth + 1
		found_n += tab_found_n
	}
	return found_n == 2 ? 2 + depth : found_n
}

ui.get_dock_shared_parent_depth = function(id) {
	let scope0 = get_dock_state_scope(cur_state_scope)
	let scope1 = get_dock_state_scope(state_map.get(id)?.state_scope)
	while (scope0) {
		let scope = scope1
		while (scope && scope.dock != scope0.dock)
			scope = get_dock_state_scope(scope.parent, scope.dock)
		if (scope) {
			let found = find_dock_shared_depth(scope.dock.root,
				scope0.dock_tab, scope.dock_tab, 0)
			if (found < 2) return 0
			let depth = found - 2 + 1
			let enclosing_scope = get_dock_state_scope(scope0.parent, scope0.dock)
			while (enclosing_scope) {
				let tab = enclosing_scope.dock_tab
				let tab_found = find_dock_shared_depth(enclosing_scope.dock.root,
					tab, tab, 0)
				if (tab_found < 2) return 0
				depth += tab_found - 2 + 1
				enclosing_scope = get_dock_state_scope(enclosing_scope.parent,
					enclosing_scope.dock)
			}
			return depth
		}
		scope0 = get_dock_state_scope(scope0.parent, scope0.dock)
	}
	return 0
}

// -> 1: tab0 is under node, 2: tab1 is, 3: both are, 7: both are and the
// split that separates them has tab0 on side1 and tab1 on side2.
function find_dock_tab_order(node, tab0, tab1) {
	if (node.split) {
		let found1 = find_dock_tab_order(node.side1, tab0, tab1)
		if (found1 >= 3) return found1
		let found2 = find_dock_tab_order(node.side2, tab0, tab1)
		if (found2 >= 3) return found2
		if (found1 == 1 && found2 == 2) return 7
		return found1 | found2
	}
	let found = 0
	for (let tab of node.tabs) {
		if (tab == tab0) found |= 1
		if (tab == tab1) found |= 2
		if (tab.layout) {
			let layout_found = find_dock_tab_order(tab.layout, tab0, tab1)
			if (layout_found >= 3) return layout_found
			found |= layout_found
		}
	}
	return found
}

// true if id's tab is right of or below the current tab in the split that
// separates them, in the innermost dock that holds both.
ui.is_after_in_dock = function(id) {
	let scope0 = get_dock_state_scope(cur_state_scope)
	let scope1 = get_dock_state_scope(state_map.get(id)?.state_scope)
	while (scope0) {
		let scope = scope1
		while (scope && scope.dock != scope0.dock)
			scope = get_dock_state_scope(scope.parent, scope.dock)
		if (scope)
			return find_dock_tab_order(scope.dock.root,
				scope0.dock_tab, scope.dock_tab) == 7
		scope0 = get_dock_state_scope(scope0.parent, scope0.dock)
	}
	return false
}

// -> root after putting node2 where node1 was
function replace_dock_node(root, node1, node2) {
	if (root == node1)
		return node2
	let parent = find_dock_parent(root, node1)
	if (parent.layout == node1)
		parent.layout = node2
	else if (parent.side1 == node1)
		parent.side1 = node2
	else
		parent.side2 = node2
	return root
}

/*
capture state fields for a dragged tab:
	src_tablist, tab_i, grab_x, grab_y,
	drop_tablist, drop_area, drop_insert_i
	drop_area     : 'strip'|'left'|'right'|'top'|'bottom'|'center'|null
	drop_insert_i : position in drop_tablist's tabs without the dragged tab.
*/

let dock_snap_fr = .5 // snapping range on each side of the strip
let dock_edge_fr = .25 // tab pane edge zone, as a fraction of its w or h

function hit_tablist_strip(node, id, cs) {
	let strip = ui.state_of(id+'.tablist'+node.key+'.strip')
	let snap_x = node.vertical_tabs ? strip.w * dock_snap_fr : 0
	let snap_y = node.vertical_tabs ? 0 : strip.h * dock_snap_fr
	if (!(ui.mx >= strip.x - snap_x && ui.mx < strip.x + strip.w + snap_x
			&& ui.my >= strip.y - snap_y && ui.my < strip.y + strip.h + snap_y))
		return false
	set_strip_drop(id, cs, node)
	return true
}
function hit_tab_strip(root, id, cs) {
	return walk_dock_tablists(root, hit_tablist_strip, id, cs,
		true, cs.src_tablist.tabs[cs.tab_i])
}

function set_strip_drop(id, cs, node) {
	let vertical_tabs = node.vertical_tabs
	let tab_pos = vertical_tabs ? ui.my - cs.grab_y : ui.mx - cs.grab_x
	let size_key = vertical_tabs ? 'h' : 'w'
	// Insert before the first tab whose midpoint is past the dragged tab's
	// leading edge. The tabs are measured after scrolling.
	let pos = ui.state_of(id+'.tablist'+node.key+'.tabs',
		vertical_tabs ? 'y' : 'x')
	let insert_i = 0 // position among the tabs other than the dragged one
	for (let tab_i = 0; tab_i < node.tabs.length; tab_i++) {
		if (node == cs.src_tablist && tab_i == cs.tab_i)
			continue
		let size = ui.state_of(id+'.tabbox.'+node.tabs[tab_i].id, size_key)
		if (tab_pos < pos + size / 2)
			break
		pos += size
		insert_i++
	}
	cs.drop_tablist = node
	cs.drop_area = 'strip'
	cs.drop_insert_i = insert_i
}

function hit_tab_pane(root, id, cs) {
	return walk_dock_tablists(root, hit_tablist_pane, id, cs,
		true, cs.src_tablist.tabs[cs.tab_i])
}

function hit_tablist_pane(node, id, cs) {
	let tab_pane = ui.state_of(id+'.tablist'+node.key+'.pane')
	let fx = (ui.mx - tab_pane.x) / tab_pane.w // pointer x, as a fraction of w
	let fy = (ui.my - tab_pane.y) / tab_pane.h // pointer y, as a fraction of h
	if (!(fx >= 0 && fx < 1 && fy >= 0 && fy < 1))
		return false
	let edge_fr = min(fx, 1 - fx, fy, 1 - fy) // distance to the nearest edge
	let area = !node.tabs.length || edge_fr >= dock_edge_fr ? 'center'
		: edge_fr == fx ? 'left'
		: edge_fr == 1 - fx ? 'right'
		: edge_fr == fy ? 'top'
		: 'bottom'
	// splitting a tablist to put its only tab next to itself: no drop.
	if (area != 'center' && node == cs.src_tablist && node.tabs.length == 1)
		return true
	cs.drop_tablist = node
	cs.drop_area = area
	return true
}

function hit_dock(id, s, cs) {
	cs.drop_tablist = null
	cs.drop_area = null
	cs.drop_insert_i = null
	// fixed layout: the tab can only move along its own strip.
	if (!s.can_change_layout) {
		if (s.can_move_tabs)
			set_strip_drop(id, cs, cs.src_tablist)
		return
	}
	if (!hovers(id)) return // clip to visible dock if dock is in a scrollbox
	if (hit_tab_strip(s.root, id, cs)) return
	if (hit_tab_pane(s.root, id, cs)) return
}

// move the tab to the drop target, or remove it if no area.
function move_dock_tab(
	id, s, src_tablist, tab_i, dst_tablist, area, insert_i
) {

	let tab = src_tablist.tabs.splice(tab_i, 1)[0]
	if (!area) {
		if (tab.layout)
			s.closed_containers.push(serialize_dock_tab(tab))
		let closes_edit_tab = s.edit_tab_id == tab.id
		if (!closes_edit_tab && s.edit_tab_id && tab.layout)
			closes_edit_tab = !!find_dock_tablist(tab.layout, s.edit_tab_id)
		if (closes_edit_tab)
			s.edit_tab_id = null
	}
	if (src_tablist.selected_tab_id == tab.id)
		src_tablist.selected_tab_id = src_tablist.tabs.length
			? src_tablist.tabs[min(tab_i, src_tablist.tabs.length - 1)].id
			: null

	if (area == 'strip') {
		dst_tablist.tabs.splice(insert_i, 0, tab)
		dst_tablist.selected_tab_id = tab.id
	} else if (area == 'center') {
		dst_tablist.tabs.push(tab)
		dst_tablist.selected_tab_id = tab.id
	} else if (area) {
		let tablist = {
			key: s.next_key++,
			tabs: [tab],
			selected_tab_id: tab.id,
		}
		let is_side1 = area == 'left' || area == 'top' // new tablist on side 1
		let split = {
			key: s.next_key++,
			split: area == 'left' || area == 'right' ? 'h' : 'v',
			size: .5,
			unit: 'fr',
			side1: is_side1 ? tablist : dst_tablist,
			side2: is_side1 ? dst_tablist : tablist,
		}
		s.root = replace_dock_node(s.root, dst_tablist, split)
	}

	// empty tablist: replace its parent split, if any, with the other side.
	// empty root: keep it, its strip shows the "+".
	if (!src_tablist.tabs.length && src_tablist != s.root) {
		let parent = find_dock_parent(s.root, src_tablist)
		if (parent.split) {
			let sibling_node = parent.side1 == src_tablist
				? parent.side2 : parent.side1
			s.root = replace_dock_node(s.root, parent, sibling_node)
			if (s.save_layout)
				ui.save_state(id+'.split'+parent.key)
		}
	}
}

function select_focused_dock_tab(node, id, s) {
	for (let tab of node.tabs) {
		if (ui.focused(id+'.tabbox.'+tab.id)) {
			node.selected_tab_id = tab.id
			save_dock_layout(id, s)
			ui.rebuild('dock_tab_selected')
			ui.capture_keys()
			return true
		}
	}
}

function update_tablist_tabs(node, id, s) {
	let close_tab_id = ui.menu_picked(node.menu_id)?.tab_id
	for (let tab_i = 0; tab_i < node.tabs.length; tab_i++) { // tab index
		let tab = node.tabs[tab_i]
		let close = tab.close_button
			? ui.button_clicked(id+'.tabclose.'+tab.id)
			: tab.id == close_tab_id
		if (!close)
			continue
		move_dock_tab(id, s, node, tab_i)
		save_dock_layout(id, s)
		ui.rebuild('dock_tab_removed')
		break
	}
	if (s.can_add_remove_tabs
			&& ui.button_clicked(id+'.tablist'+node.key+'.plus')) {
		let tab_id = new_dock_tab_id(s)
		node.tabs.push({id: tab_id})
		node.selected_tab_id = tab_id
		save_dock_layout(id, s)
		ui.rebuild('dock_tab_added')
		return tab_id
	}
}
function update_dock_tabs(root, id, s) {
	return walk_dock_tablists(root, update_tablist_tabs, id, s, true)
}

function dock_update(id, s) {
	let drag_tab_id = capture_match(id+'.tabbox.') // id of the dragged tab
	let cs = drag_tab_id != null // capture state of the dragged tab
		? captured(id+'.tabbox.'+drag_tab_id) : null
	if (!cs?.moved && ui.keydown('enter'))
		walk_dock_tablists(s.root, select_focused_dock_tab, id, s, true)
	if (s.edit_tab_id != null) {
		let text_id = id+'.tabtitle.'+s.edit_tab_id
		let is_focused = ui.focused(text_id)
		let has_enter = is_focused && ui.keydown('enter')
		let is_outside = ui.click && !ui.hovers(text_id)
		let want_save = has_enter || is_outside
		let want_cancel = is_focused && ui.keydown('escape')
		if (want_save || want_cancel) {
			if (want_save)
				ui.set_tab_title(id, s.edit_tab_id, ui.value(text_id))
			if (!is_outside) {
				ui.focus(id+'.tabbox.'+s.edit_tab_id)
				ui.capture_keys()
			}
			s.edit_tab_id = null
		}
	}
}

/*
Tab properties that the dock reads and writes:
	id     : tab id, unique within the dock, including nested layouts.
	title  : tab title; default 'New Tab'.
	icon   : optional icon shown before the title.
	layout : tab is a container of a nested layout, not an application tab.
	can_edit_title : allow renaming a tab title; default false.
	close_button : show a close button on hover; default false (menu item).
	frozen : all inside navs freeze param vals bound to sources outside the tab.
	hot    : at least one inside nav param is bound to a source outside the tab.
	modified : at least one inside widget holds unsaved edits; not saved.
*/

let tab_strip_rec_i

ui.in_dock_tab = function() {
	return tab_strip_rec_i != null
}

ui.open_tab_strip = function() {
	assert(tab_strip_rec_i != null, 'open_tab_strip() outside a dock tab')
	ui.open_rec_box(tab_strip_rec_i)
}

ui.close_tab_strip = ui.close_rec_box

function dock_tab_panes(
	id, s, node, cs, on_build_tab, added_tab_id, opt
) {
	if (node.split) {
		ui.hvsplit(node.split, id+'.split'+node.key,
			node.size, node.unit, node.fixed_side)
		dock_tab_panes(id, s, node.side1, cs, on_build_tab,
			added_tab_id, opt)
		ui.splitter()
		dock_tab_panes(id, s, node.side2, cs, on_build_tab,
			added_tab_id, opt)
		end_split()
	} else {
		let tablist_id = id+'.tablist'+node.key
		let menu_id = node.menu_id ??= tablist_id+'.strip.menu' // menu widget id
		let want_menu = ui.rightclick && !cs && !!ui.hovers(tablist_id+'.strip')
		let menu_s = ui.state_of(menu_id)
		let picked_id = menu_s?.picked_id
		let orientation_changed = picked_id == 'vertical_tabs'
		if (orientation_changed) {
			node.vertical_tabs = menu_s.picked_checked
			save_dock_layout(id, s)
		}
		if (picked_id == 'copy')
			copy_dock_tab(node.menu_tab)
		else if (picked_id == 'paste')
			paste_dock_tab(s, node, node.menu_tab, opt.restore_tab)
		if (want_menu)
			node.menu_tab = node.tabs.find(tab => ui.hovers(id+'.tabbox.'+tab.id))
		if (want_menu || menu_s?.open) {
			let items = [{
				id: 'vertical_tabs',
				label: 'Vertical tabs',
				icon: 'layout-sidebar',
				checked: !!node.vertical_tabs,
			}]
			if (s.can_add_remove_tabs && node.menu_tab
					&& !node.menu_tab.close_button) {
				items.push({
					id: 'close',
					label: 'Close',
					icon: 'x',
					tab_id: node.menu_tab.id,
				})
			}
			if (node.menu_tab)
				items.push({id: 'copy', label: 'Copy', icon: 'copy'})
			if (s.can_add_remove_tabs)
				items.push({id: 'paste', label: 'Paste', icon: 'clipboard'})
			ui.menu(menu_id, items, want_menu)
		}

		let strip_hv = node.vertical_tabs ? 'v' : 'h'
		let pane_hv = node.vertical_tabs ? 'h' : 'v'
		let tabs = node.tabs
		let selected_tab // selected tab record

		// build selected and live tabs; keep the other scopes.
		for (let tab of tabs)
			if (!selected_tab && tab.id == node.selected_tab_id)
				selected_tab = tab
			else if (!tab.live)
				ui.keep_state_scope(id+'.tab.'+tab.id)

		let tab_strip_rec_i0 = tab_strip_rec_i
		tab_strip_rec_i = ui.create_rec_box()
		ui.open_rec_box(tab_strip_rec_i)
			ui.hv(strip_hv)
		ui.close_rec_box()
		ui.hv(pane_hv, 1, 0, 's', 's')
			if (!s.is_strip_bottom)
				tab_strip(id, s, node, tablist_id, selected_tab, cs,
					added_tab_id, opt, orientation_changed)
			ui.stack('', 1, 's', 's')
			ui.measure(tablist_id+'.pane')
			for (let tab of tabs) {
				let hidden = tab != selected_tab
				if (hidden && !tab.live) {
					// unbuilt tab: keep the enclosing tabs modified.
					if (tab.modified)
						ui.mark_tab_modified()
					continue
				}
				let scope = ui.begin_state_scope(id+'.tab.'+tab.id, hidden)
				scope.dock = s
				scope.dock_tab = tab
				ui.stack('', 1, 's', 's', hidden)
				ui.focus_group(false, null, id+'.tab.'+tab.id)
				if (tab.layout)
					dock_tab_panes(id, s, tab.layout, cs, on_build_tab,
						added_tab_id, opt)
				else
					on_build_tab(tab)
				ui.end_focus_group()
				ui.end_stack()
				ui.end_state_scope()
				let is_hot = scope.hot_build_no == build_no
				if (is_hot != !!tab.hot) {
					tab.hot = is_hot
					save_dock_layout(id, s)
					ui.rebuild('dock_tab_hot')
				}
				let is_modified = scope.modified_build_no == build_no
				if (is_modified != !!tab.modified) {
					tab.modified = is_modified
					ui.rebuild('dock_tab_modified')
				}
			}
			ui.end_stack()
			if (s.is_strip_bottom)
				tab_strip(id, s, node, tablist_id, selected_tab, cs,
					added_tab_id, opt, orientation_changed)
		ui.end_hv()
		ui.open_rec_box(tab_strip_rec_i)
			ui.end_hv()
		ui.close_rec_box()
		tab_strip_rec_i = tab_strip_rec_i0
	}
}

// draw the drop marker and the dragged tab over everything.
function draw_dock_drag(id, s, cs) {

	let tab = cs.src_tablist.tabs[cs.tab_i]
	let x = ui.mx - cs.grab_x // dragged tab's left edge
	let y = ui.my - cs.grab_y // dragged tab's top edge

	let area = cs.drop_area
	let vertical_tabs = cs.src_tablist.vertical_tabs
	if (area == 'strip') {
		let strip = ui.state_of(id+'.tablist'+cs.drop_tablist.key+'.strip')
		vertical_tabs = cs.drop_tablist.vertical_tabs
		x = vertical_tabs ? strip.x : max(strip.x, x)
		y = vertical_tabs ? max(strip.y, y) : strip.y
	} else if (area) {
		let tab_pane = ui.state_of(id+'.tablist'+cs.drop_tablist.key
			+'.pane')
		let mx = tab_pane.x // marker x
		let my = tab_pane.y // marker y
		let mw = area == 'left' || area == 'right'
			? tab_pane.w / 2 : tab_pane.w
		let mh = area == 'top' || area == 'bottom'
			? tab_pane.h / 2 : tab_pane.h
		if (area == 'right' ) mx += mw
		if (area == 'bottom') my += mh
		ui.popup('', 'drag', 'screen', 'it', '[', null, null, mx, my)
		ui.nohit()
			ui.min_wh(mw, mh)
			ui.stack('', 0)
				ui.bb('bg1', null, 1, 'marker')
			ui.end_stack()
		ui.end_popup()
	}

	ui.popup('', 'drag', 'screen', 'it', '[', null, null, x, y)
	ui.nohit()
		tabbox(id, s, tab, tab.id == cs.src_tablist.selected_tab_id,
			true, false, vertical_tabs, area)
	ui.end_popup()
}

ui.dock = function(id, layout, on_build_tab, opt) {

	opt ??= empty
	let s = ui.state(id, dock_update)
	s.id = id
	let tabs_side = opt.tabs_side
	// strip below the pane, for this frame's tabs_side.
	s.is_strip_bottom = tabs_side == 'bottom' || tabs_side == 'b'
	assert(s.is_strip_bottom || tabs_side == null
		|| tabs_side == 'top' || tabs_side == 't',
		'dock ', id, ': invalid tabs_side ', tabs_side)
	s.can_add_remove_tabs = opt.can_add_remove_tabs ?? true
	// drops in own tablist.
	s.can_move_tabs = opt.can_move_tabs ?? s.can_add_remove_tabs
	s.can_change_layout = opt.can_change_layout ?? true // drops elsewhere
	s.save_layout = opt.save_layout ?? true

	if (s.root === undefined) {
		let saved = s.save_layout && ui.saved_state[id]
		if (saved) {
			s.root = saved.root
			s.next_key = saved.next_key // key of the next new node
		} else {
			s.next_key = 0 // key of the next new node
			s.root = create_dock_layout(s, layout)
		}
		s.closed_containers = saved?.closed_containers ?? [] // [saved tab, ...]
		s.root.toJSON = serialize_dock_root
		if (saved && opt.restore_tab) {
			walk_dock_tablists(s.root, restore_dock_tabs, opt.restore_tab)
			save_dock_layout(id, s)
		}
	}

	let drag_tab_id = capture_match(id+'.tabbox.') // id of the dragged tab
	let box_id = drag_tab_id != null ? id+'.tabbox.'+drag_tab_id : null
	let cs = box_id != null ? captured(box_id) : null
	if (cs) {
		let tablist = cs.src_tablist ?? find_dock_tablist(s.root, drag_tab_id)
		let drag_axis = s.can_change_layout ? null
			: !s.can_move_tabs ? 'none' : tablist.vertical_tabs ? 'y' : 'x'
		ui.drag(box_id, drag_axis)
		if (cs.drag) {
			cs.src_tablist = tablist
			cs.tab_i = tablist.tabs.findIndex(tab => tab.id == drag_tab_id)
			cs.grab_x = ui.mx0 - ui.state_of(box_id, 'x')
			cs.grab_y = ui.my0 - ui.state_of(box_id, 'y')
		}
	}
	if (cs?.moved)
		hit_dock(id, s, cs)
	if (cs?.drop) {

		// drop: move tab in layout
		if (cs.drop_area) {
			move_dock_tab(id, s, cs.src_tablist, cs.tab_i,
				cs.drop_tablist, cs.drop_area, cs.drop_insert_i)
			save_dock_layout(id, s)
		}

		// click: select tab. Selecting on drop instead of on pointerdown
		// keeps the selected container visible for dropping into it.
		if (!cs.moved && cs.src_tablist.selected_tab_id != drag_tab_id) {
			cs.src_tablist.selected_tab_id = drag_tab_id
			save_dock_layout(id, s)
		}
		if (!cs.moved || cs.drop_area)
			ui.focus_first(id+'.tab.'+drag_tab_id)

		// ctrl+click: freeze/unfreeze tab
		if (!cs.moved && s.can_add_remove_tabs && ui.keypressed('ctrl')) {
			let tablist = cs.src_tablist
			let tab = tablist.tabs[cs.tab_i] // the ctrl-clicked tab
			if (tab.frozen) {
				tab.frozen = false
				save_dock_layout(id, s)
				ui.rebuild('dock_tab_frozen')
			} else {
				freeze_dock_tab(s, tablist, tab, cs.tab_i)
			}
		}

		cs = null
	}

	let added_tab_id // tab added in this pass
	if (!cs?.moved && s.can_add_remove_tabs)
		added_tab_id = update_dock_tabs(s.root, id, s)

	ui.focus_group(false, null, id)
	ui.stack(id)
		dock_tab_panes(id, s, s.root, cs, on_build_tab,
			added_tab_id, opt)
	ui.end_stack()
	ui.end_focus_group()
}

ui.set_dock_tab = function(id, tab_id, props) {
	let s = ui.state_of(id)
	let tablist = assert(find_dock_tablist(s.root, tab_id),
		'dock ', id, ': no tab ', tab_id)
	let tab = tablist.tabs.find(tab => tab.id == tab_id) // tab record
	assign(tab, props)
	if (props.layout)
		tab.layout = create_dock_layout(s, props.layout)
	save_dock_layout(id, s)
	ui.rebuild('dock_tab_changed')
}

ui.dock_closed_containers = function(id) {
	let s = ui.state_of(id)
	let items = [] // [{id, label, layout}]
	for (let closed_tab of s.closed_containers) {
		items.push({id: closed_tab.id, label: closed_tab.title ?? 'New Tab',
			layout: closed_tab.layout})
	}
	return items
}

ui.restore_dock_container = function(id, tab_id, closed_tab_id) {
	let s = ui.state_of(id)
	let tablist = assert(find_dock_tablist(s.root, tab_id),
		'dock ', id, ': no tab ', tab_id)
	let tab = tablist.tabs.find(tab => tab.id == tab_id) // tab record
	let closed_i = s.closed_containers.findIndex(
		closed_tab => closed_tab.id == closed_tab_id)
	assert(closed_i >= 0, 'dock ', id, ': no closed container ', closed_tab_id)
	let closed_tab = s.closed_containers.splice(closed_i, 1)[0]
	tab.title = closed_tab.title
	tab.icon = closed_tab.icon
	tab.close_button = closed_tab.close_button
	tab.layout = closed_tab.layout
	save_dock_layout(id, s)
	ui.rebuild('dock_tab_changed')
}

function set_dock_tab_title(s, tab, title, icon) {
	if (icon === undefined)
		icon = tab.icon
	if (tab.title == title && tab.icon == icon)
		return
	tab.title = title
	tab.icon = icon
	save_dock_layout(s.id, s)
	ui.rebuild('dock_tab_title')
}

ui.set_tab_title = function(id, tab_id, title, icon) {
	let s = ui.state_of(id) // dock state
	let tablist = assert(find_dock_tablist(s.root, tab_id),
		'dock ', id, ': no tab ', tab_id)
	for (let tab of tablist.tabs) {
		if (tab.id == tab_id) {
			set_dock_tab_title(s, tab, title, icon)
			return
		}
	}
}

ui.set_current_tab_title = function(title, icon) {
	let dock_scope = get_dock_state_scope(cur_state_scope)
	if (!dock_scope) return
	set_dock_tab_title(dock_scope.dock, dock_scope.dock_tab, title, icon)
}

ui.can_follow_source = function(source_id) {
	let source_scope = state_map.get(source_id)?.state_scope
	let scope = get_dock_state_scope(cur_state_scope)
	while (scope) {
		if (scope_contains_scope(scope, source_scope)) return true
		if (scope.dock_tab.frozen) return false
		scope = get_dock_state_scope(scope.parent)
	}
	return true
}

ui.mark_follows_source = function(source_id) {
	let source_scope = state_map.get(source_id)?.state_scope
	let scope = get_dock_state_scope(cur_state_scope)
	while (scope) {
		if (scope_contains_scope(scope, source_scope)) return
		scope.hot_build_no = build_no
		scope = get_dock_state_scope(scope.parent)
	}
}

// freeze tab and insert at copy_i a copy of it that follows the sources.
function freeze_dock_tab(s, tablist, tab, copy_i) {
	tab.frozen = true
	if (!tab.layout) {
		let copy = assign({}, tab) // unfrozen copy that follows the sources
		copy.id = new_dock_tab_id(s)
		delete copy.frozen
		delete copy.modified
		tablist.tabs.splice(copy_i, 0, copy)
	}
	save_dock_layout(s.id, s)
	ui.rebuild('dock_tab_frozen')
}

// the copy goes after the tab: dock_tab_panes() is iterating the tablist.
ui.freeze_current_tab = function(source_id) {
	let scope = get_dock_state_scope(cur_state_scope)
	if (!scope) return false
	let source_scope = state_map.get(source_id)?.state_scope
	if (scope_contains_scope(scope, source_scope)) return false
	let s = scope.dock
	if (!s.can_add_remove_tabs) return false
	let tab = scope.dock_tab
	let tablist = find_dock_tablist(s.root, tab.id)
	freeze_dock_tab(s, tablist, tab, tablist.tabs.indexOf(tab) + 1)
	// the caller marked the tab hot earlier in this build: unmark it.
	scope.hot_build_no = null
	return true
}

ui.mark_tab_modified = function() {
	let scope = get_dock_state_scope(cur_state_scope)
	while (scope) {
		scope.modified_build_no = build_no
		scope = get_dock_state_scope(scope.parent)
	}
}

ui.select_dock_tab = function(id, tab_id) {
	let s = ui.state_of(id)
	let tablist = assert(find_dock_tablist(s.root, tab_id),
		'dock ', id, ': no tab ', tab_id)
	tablist.selected_tab_id = tab_id
	save_dock_layout(id, s)
	ui.rebuild('dock_tab_selected')
}

ui.remove_dock_tab = function(id, tab_id) {
	let s = ui.state_of(id)
	let tablist = assert(find_dock_tablist(s.root, tab_id),
		'dock ', id, ': no tab ', tab_id)
	move_dock_tab(id, s, tablist,
		tablist.tabs.findIndex(tab => tab.id == tab_id))
	save_dock_layout(id, s)
	ui.rebuild('dock_tab_removed')
}

//// TOOLBOX -----------------------------------------------------------------

/*

	ui.begin_toolboxes (tid)  begin toolbox group (the frame has one around ui.main)
	ui.end_toolboxes   ()     end toolbox group

	ui.toolbox (id, title, align='[', valign='t', x0, y0,
		target_i='screen', drag_ids=id+'.title')

*/

let toolbox_stack = []

function toolbox_stack_check() {
	assert(!toolbox_stack.length, 'toolbox not closed')
}

ui.toolbox = function(
	id, title, align, valign, x0, y0, target_i, drag_ids
) {

	ui.state(id)
	align = align || '[' // popup align: ui.popup() parses it
	valign = parse_valign(valign || 't')
	let  align_start  = parse_align(align) == ALIGN_START
	let valign_start  = valign == ALIGN_START
	let valign_center = valign == ALIGN_CENTER
	let tid = assert(toolbox_stack.at(-1), 'begin_toolboxes missing')
	let ts = ui.state(tid)
	if (hovers(id) && ui.click) {
		ts.to_top = id
		ui.tab_into(id)
	}
	let drag_id = drag_ids ?? id+'.title'
	if (isarray(drag_id))
		drag_id = drag_id.includes(ui.captured_id) ? ui.captured_id : null
	let cs = ui.drag(id+'.title') || ui.drag(drag_id)
	if (cs?.drag)
		ui.focus_first(id)
	let s = ui.state(id)
	// ox, oy: offset from the target edges that align and valign anchor the
	// toolbox to, so that it keeps its distance from them when they move.
	// x0, y0 are distances from those edges, the offsets are screen-directed.
	// the popup keeps ox, oy on screen, the drag moves from where the grab
	// found them so that the grabbed point stays under the mouse.
	let saved = ui.saved_state[id]
	let ox = s.ox ?? (saved?.ox != null ? saved.ox * dpr :  align_start ? x0 : -x0)
	let oy = s.oy ?? (saved?.oy != null ? saved.oy * dpr : valign_start ? y0 : -y0)
	if (cs?.drag) { cs.ox0 = ox; cs.oy0 = oy }
	if (cs?.dragging) { ox = cs.ox0 + cs.dx; oy = cs.oy0 + cs.dy }
	if (cs?.drop) {
		ui.save_state(id, 'ox', ox / dpr)
		ui.save_state(id, 'oy', oy / dpr)
	}
	let side = valign_center ? 'ic' : valign_start ? 'it' : 'ib'
	let i = ui.popup(id, 'toolbox', target_i ?? 'screen',
		side, align, 'constrain solid', null,
		ox, oy
	)
		ts.popups.set(id, i)
		ui.focus_group(null, null, id)
		ui.shadow('toolbox')
		ui.bb('bg1', null, 1, 'intense')
		let w = ui.state_of(id+'.resizer', 'w')
		let h = ui.state_of(id+'.resizer', 'h')
		if (w != null) ui.save_state(id, 'w', w / dpr)
		if (h != null) ui.save_state(id, 'h', h / dpr)
		ui.min_wh(
			w ?? (saved?.w != null ? saved.w * dpr : null),
			h ?? (saved?.h != null ? saved.h * dpr : null))
		ui.stack()
			toolbox_stack.push(id, tid)
			ui.v() // title / body split
				if (title != null) {
					ui.state(id+'.title')
					ui.h(0) // title bar
						ui.stack(id+'.title')
							ui.bb('bg3')// , null, 1, null, null, ui.sp075())
							ui.p(ui.sp2(), ui.sp())
							ui.text('', title, 0, 'l')
						ui.end_stack()
					ui.end_h()
				}
}

ui.end_toolbox = function() {
	let id = toolbox_stack.at(-2)
	toolbox_stack.length -= 2
			ui.end_v()
			ui.resizer(id+'.resizer')
		ui.end_stack()
		ui.end_focus_group()
	ui.end_popup()
}

ui.begin_toolboxes = function(tid) {
	assert(tid, 'toolboxes id required')
	attr(ui.state(tid), 'popups', map).clear()
	toolbox_stack.push(tid)
}

ui.end_toolboxes = function() {
	let tid = assert(toolbox_stack.pop(), 'begin_toolboxes missing')
	let s = ui.state(tid)
	let popups = s.popups
	if (!popups.size) return
	let order = attr(s, 'order', array)
	// focus moved into a toolbox this frame: bring that toolbox to front.
	// checked here and not in toolbox() because a toolbox's contents are
	// built after toolbox() returns, and they can focus themselves.
	if (focusing_id != null)
		for (let id of popups.keys())
			if (ui.focus_inside(id))
				s.to_top = id
	let to_top_id = s.to_top
	let prev_top_id = order.at(-1)
	for (let id of order) // remove toolboxes that have been removed
		if (!popups.has(id))
			remove_value(order, id)
	for (let id of popups.keys()) // add toolboxes added this frame
		if (!order.includes(id))
			order.push(id)
	if (to_top_id) {
		let src_i = order.indexOf(to_top_id)
		let dst_i = order.length-1
		if (src_i != dst_i) {
			let o1 = order.join(' ')
			array_move(order, src_i, 1, dst_i)
		}
	}
	if (prev_top_id != order.at(-1) && ui.focus_inside(prev_top_id))
		ui.focus(null)
	s.to_top = null
	let z = 1
	for (let id of order) {
		let popup_i = popups.get(id)
		set_z_index(a, popup_i, z++)
	}
}

//// MODAL -------------------------------------------------------------------

/*

	if (ui.modal (id, title)) {
		... contents ...
		ui.end_modal()
	}
	ui.set_modal_open (id, open, canceled=)  open or close a modal

	- the close button in the title bar and Escape close the modal (canceled).
	- publishes s.open, s.opened, s.closed, s.canceled (see POPUP STATE).

*/

function modal_update(id, s) {
	let cancel = ui.button_clicked(id+'.cancel')
	popup_update(s, false, cancel, cancel)
}

ui.set_modal_open = function(id, open, canceled) {
	let s = ui.state_of(id)
	assert(s, 'set_modal_open(): modal not built: ', id)
	if (set_popup_open(s, open, canceled) && open)
		ui.focus_first(id)
}

ui.modal = function(id, title) {
	let s = ui.state(id, modal_update)
	s.open ??= false
	if (!s.open)
		return false
	ui.popup(id+'.overlay', 'modal', 'screen', 'ics', 's', 'solid')
		ui.bb('smoke')
		ui.toolbox(id, null, 'c', 'c', 0, 0, null, [])
			ui.focus_group(true)
			ui.cancel_button(id+'.cancel')
			ui.h(0)
				ui.stack(id+'.title')
					ui.bb('bg3')
					ui.p(ui.sp2(), ui.sp())
					ui.h(1, ui.sp2(), 's', 'c')
						ui.text('', title, 1, 'l')
						ui.nofocus()
						ui.bare_button(id+'.cancel', 'x', '')
					ui.end_h()
				ui.end_stack()
			ui.end_h()
	return true
}

ui.end_modal = function() {
			ui.end_focus_group()
		ui.end_toolbox()
	ui.end_popup()
}

//// RESIZER -----------------------------------------------------------------

{
// check if a point (x0, y0) is inside rect (x, y, w, h)
// offseted by d1 internally and d2 externally.
function hit(x0, y0, d1, d2, x, y, w, h) {
	x = x - d1
	y = y - d1
	w = w + d1 + d2
	h = h + d1 + d2
	return x0 >= x && x0 <= x + w && y0 >= y && y0 <= y + h
}

function hit_sides(x0, y0, d1, d2, x, y, w, h) {
	if (hit(x0, y0, d1, d2, x, y, 0, 0))
		return 'tl'
	else if (hit(x0, y0, d1, d2, x + w, y, 0, 0))
		return 'tr'
	else if (hit(x0, y0, d1, d2, x, y + h, 0, 0))
		return 'bl'
	else if (hit(x0, y0, d1, d2, x + w, y + h, 0, 0))
		return 'br'
	else if (hit(x0, y0, d1, d2, x, y, w, 0))
		return 't'
	else if (hit(x0, y0, d1, d2, x, y + h, w, 0))
		return 'b'
	else if (hit(x0, y0, d1, d2, x, y, 0, h))
		return 'l'
	else if (hit(x0, y0, d1, d2, x + w, y, 0, h))
		return 'r'
}

let cursors = {
	b  : 'ns-resize',
	r  : 'ew-resize',
	br : 'nwse-resize',
	t  : 'ns-resize',
	l  : 'ew-resize',
	tl : 'nwse-resize',
	tr : 'nesw-resize',
	bl : 'nesw-resize',
}

function resize_side(side, edges) {
	if (!side)
		return
	let has_edge1 = edges.includes(side[0])
	let has_edge2 = side.length > 1 && edges.includes(side[1])
	if (has_edge1 && has_edge2)
		return side
	if (has_edge1)
		return side[0]
	if (has_edge2)
		return side[1]
}

function resizer_update(id, s) {
	let cs = ui.drag_or_hit(id)
	if (!cs)
		return
	if (!cs.dragging)
		ui.set_cursor(cursors[cs.side])
	if (cs.drag) {
		cs.w0 = cs.measured_w
		cs.h0 = cs.measured_h
	}
	if (cs.dragging) {
		let side = cs.side
		ui.set_cursor(cursors[side])
		let dx = s.is_centered ? 2 * cs.dx : cs.dx
		let dy = s.is_centered ? 2 * cs.dy : cs.dy
		if (side.includes('r'))
			s.w = min(cs.w0 + dx, s.max_w ?? 1/0)
		if (side.includes('l'))
			s.w = min(cs.w0 - dx, s.max_w ?? 1/0)
		if (side.includes('b'))
			s.h = min(cs.h0 + dy, s.max_h ?? 1/0)
		if (side.includes('t'))
			s.h = min(cs.h0 - dy, s.max_h ?? 1/0)
	}
}

// resize current container by dragging from the requested edges.
// is_centered: size changes by twice the pointer move.
//
// ui.resizer (id, edges='rb', max_w=, max_h=, is_centered=)
//
ui.widget('resizer', {
	create: function(cmd, id, edges, max_w, max_h, is_centered) {
		let s = ui.state(id, resizer_update)
		s.max_w = max_w
		s.max_h = max_h
		s.is_centered = is_centered
		let i = ui_cmd_begin(cmd)
		a[n++] = ui.ct_i() - i
		a[n++] = id
		a[n++] = edges ?? 'rb'
		ui_cmd_end(i)
		return i
	},
	hit: function(a, i) {

		let ct_i  = i+a[i+0]
		let id    = a[i+1]
		let edges = a[i+2]
		let x = a[ct_i+0]
		let y = a[ct_i+1]
		let w = a[ct_i+2]
		let h = a[ct_i+3]

		let side = resize_side(hit_sides(ui.mx, ui.my, 5, 5, x, y, w, h), edges)
		if (side) {
			let hs = set_hit(id)
			hs.side = side
			hs.measured_x = x
			hs.measured_y = y
			hs.measured_w = w
			hs.measured_h = h
		}

		return !!side

	},
})

}

//// DEBUG -------------------------------------------------------------------

ui.DEBUG_WINDOW ??= true
let debug_packing = false
let debug_toggle_field

ui.action_list({
	debug_window: {
		label: 'Debug',
		shortcut: 'shift f12',
		global: true,
		on_execute: function() {
			window.DEBUG = !window.DEBUG
		},
	},
})

function debug_pack_frame() {
	if (debug_packing)
		return ui.pack_frame().then(ui.unpack_frame)
}

function debug_window() {
	if (!window.DEBUG || !ui.DEBUG_WINDOW)
		return
	if (!debug_toggle_field) {
		debug_toggle_field = ui.create_field({type: 'bool', not_null: true})
		ui.saved_value_def('btn_animate', false, debug_toggle_field)
		ui.saved_value_def('btn_pack', false, debug_toggle_field)
		ui.saved_value_def('btn_graphs', true, debug_toggle_field)
	}
	ui.toolbox('debug_window', 'Debug', ']', 't', ui.sp(), ui.sp())
		ui.min_w(200 * dpr)
		ui.v()
			ui.mv(ui.sp05())
			ui.h(0, ui.sp05())
				if (ui.toggle_button('btn_animate', null, 'animate',
					debug_toggle_field))
					ui.animate()
				debug_packing = ui.toggle_button('btn_pack', null, 'pack',
					debug_toggle_field)
				let graphs = ui.toggle_button('btn_graphs', null, 'graphs',
					debug_toggle_field)
			ui.end_h()
			debug_profile(graphs)
		ui.end_v()
	ui.end_toolbox()
}

function debug_profile(graphs) {
	ui.v()
		ui.stack('', 0)
			ui.bb('bg2')
			ui.p(ui.sp())
			ui.text('', 'PROFILE', 0, 'l')
		ui.end_stack()
		if (graphs) {
			ui.min_h(ui.em(10))
			ui.frame_graph_overlapped(.5)
		}
		ui.p(ui.sp(), ui.sp05())
		ui.h(0, ui.sp())
			ui.color('label')
			ui.text_w(0)
			ui.text('', 'recs_length', 1, 'l', 'c', 1/0)
			ui.color('link')
			ui.text_w(0)
			ui.text('', ui.recs_length+'', 1, 'l', 'c', 1/0)
		ui.end_h()
		ui.p(ui.sp(), ui.sp05())
		ui.h(0, ui.sp())
			ui.color('label')
			ui.text_w(0)
			ui.text('', 'bandwidth', 1, 'l', 'c', 1/0)
			ui.color('link')
			ui.text_w(0)
			ui.text('', dec(frame_mbps, 1)+' Mbit/s', 1, 'l', 'c', 1/0)
		ui.end_h()
		ui.p(ui.sp(), ui.sp05())
		ui.h(0, ui.sp())
			ui.color('label')
			ui.text_w(0)
			ui.text('', 'gzip size', 1, 'l', 'c', 1/0)
			ui.color('link')
			ui.text_w(0)
			ui.text('', dec(frame_compression, 0)+'%', 1, 'l', 'c', 1/0)
		ui.end_h()
		ui.p(ui.sp(), ui.sp05())
		ui.h(0, ui.sp())
			ui.color('label')
			ui.text_w(0)
			ui.text('', 'packed size', 1, 'l', 'c', 1/0)
			ui.color('link')
			ui.text_w(0)
			ui.text('', format_kbytes(frame_packed_size, 1), 1, 'l', 'c', 1/0)
		ui.end_h()
		ui.p(ui.sp(), ui.sp05())
		ui.h(0, ui.sp())
			ui.color('label')
			ui.text_w(0)
			ui.text('', 'state ids', 1, 'l', 'c', 1/0)
			ui.color('link')
			ui.text_w(0)
			ui.text('', state_map.size+'', 1, 'l', 'c', 1/0)
		ui.end_h()
		let state_key_count = 0
		for (let s of state_map.values())
			for (let k in s)
				state_key_count++
		ui.p(ui.sp(), ui.sp05())
		ui.h(0, ui.sp())
			ui.color('label')
			ui.text_w(0)
			ui.text('', 'state keys', 1, 'l', 'c', 1/0)
			ui.color('link')
			ui.text_w(0)
			ui.text('', state_key_count+'', 1, 'l', 'c', 1/0)
		ui.end_h()
	ui.end_v()
}

//// AUTOMATED TESTING API ---------------------------------------------------

// nothing in here is part of the widget API: it exists so that a test can
// drive the ui from code and read back what each frame did.

ui._state_map = state_map

// what the last frame did: _rebuild_for holds the labels of every rebuild
// asked for in it and _frame_drawn whether it drew, which redraw_all() sets.
// a frame draws only when it exits the rebuild loop with nothing more asked
// for, so _frame_drawn false means it gave up with another pass pending.
// _build_no counts build passes, so its delta across a frame is how many
// passes that frame took.
ui._rebuild_for = rebuild_for
ui._build_no = () => build_no

// run one frame now instead of on the next animation frame.
ui._redraw = function() {
	if (raf_id) {
		cancelAnimationFrame(raf_id)
		raf_id = null
	}
	redraw_all()
}

// put the pointer over a widget without knowing where it is on screen. the
// widget must have been laid out in the last frame. the hit phase of the
// next frame then resolves the same chain of ids that it would for a real
// pointer at that spot.
ui._point_at = function(id) {
	for (let k = 0; k < recs.length; k++) {
		let ra = recs[k]
		let i = 2
		while (i < ra.n) {
			let arg_i = id_i[ra[i-1]] // ID arg index
			if (arg_i != null && ra[i+arg_i] === id) {
				let p = ui.local_pointer
				p.mx = ra[i+0] + ra[i+2] / 2
				p.my = ra[i+1] + ra[i+3] / 2
				p.activate()
				return true
			}
			i = cmd_next_i(ra, i)
		}
	}
	return false
}

}()) // module function
