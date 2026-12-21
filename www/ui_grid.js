/*

	UI editable virtual tree grid.
	Written by Cosmin Apreutesei. Public Domain.

*/

(function () {
"use strict"
const ui = window.ui

const {
	pr,
	round, min, max, floor, ceil, abs, clamp,
	array_move, assign, obj, empty_obj,
	noop, words,
	S, PI,
} = glue

const {
	cx,
} = ui

ui.GRID_FAST_PATH = true

const agg_symbols = { // {agg -> symbol}, before group row values
	sum: '\u{3a3}',
	avg: '~',
	min: '\u{2193}',
	max: '\u{2191}',
	count: '#',
}

const agg_menu = [ // [[agg, label, icon], ...] in menu order; agg null: none
	['sum'  , 'Sum'    , 'sum'       ],
	['avg'  , 'Average', 'tilde'     ],
	['min'  , 'Min'    , 'arrow-down'],
	['max'  , 'Max'    , 'arrow-up'  ],
	['count', 'Count'  , 'hash'      ],
	[null   , 'None'   , 'sum-off'   ],
]

const group_steps = [ // [[label, range expression], ...] for time columns
	['Day'    , '/day/1'  ],
	['Week'   , '/week/1' ],
	['Month'  , '/month/1'],
	['Quarter', '/month/3'],
	['Year'   , '/year/1' ],
	['None'   , ''        ],
]

// menu items for grouping field by each step, with the item for checked_col_expr
// checked.
function group_step_items(id, field, checked_col_expr) {
	let items = []
	for (let [label, range_expr] of group_steps) {
		let col_expr = field.name + range_expr
		items.push({
			id: id + '.' + col_expr,
			label: label,
			col_expr: col_expr,
			checked: col_expr == checked_col_expr,
		})
	}
	return items
}

// group row cell text: the aggregate's symbol, then the value, or '?' for null.
// A count is a number of rows, so it is shown without the column's format.
function agg_text(agg, field, v) {
	let s = v == null ? '?' : agg == 'count' ? String(v) : field.to_text(v)
	return agg_symbols[agg] + ' ' + s
}

ui.capture_keydown('f1') // browser: help -> grid: key help
ui.capture_keydown('ctrl r') // browser: reload page -> grid: reload rowset
ui.capture_keydown('ctrl s') // browser: save page -> grid: save
ui.capture_keydown('contextmenu', 'canvas')

//// CELL DOTS ---------------------------------------------------------------

const dot_r = 3
const dot_inset = 3

function draw_cell_dot(x, y, w, dot_state, theme) {
	cx.fillStyle = ui.color_css('item', dot_state, theme)
	cx.beginPath()
	cx.arc(x + w - dot_inset - dot_r, y + dot_inset + dot_r, dot_r, 0, 2 * PI)
	cx.fill()
}

ui.widget('grid_cell_dot', {
	create: function(cmd, dot_state) {
		let i = ui.cmd_begin(cmd)
		ui.cmd_add_arg(ui.ct_i() - i)
		ui.cmd_add_arg(dot_state)
		ui.cmd_end(i)
		return i
	},
	draw: function(a, i) {
		let box_i = i + a[i+0]
		draw_cell_dot(a[box_i+0], a[box_i+1], a[box_i+2], a[i+1])
	},
})

//// FAST GRID CELLS ---------------------------------------------------------

// draw all the visible cells of one field in a single command.
// each cell gets (bg, bg_state, fg, text, dot_state).
ui.widget('fast_grid_cells', {
	create: function(cmd, x0, y0, w, cell_h, cell_dx, cell_dy,
		pad, align, baseline, n
	) {
		let i = ui.cmd_begin(cmd)
		ui.cmd_add_arg(x0)
		ui.cmd_add_arg(y0)
		ui.cmd_add_arg(w)
		ui.cmd_add_arg(cell_h)
		ui.cmd_add_arg(cell_dx)
		ui.cmd_add_arg(cell_dy)
		ui.cmd_add_arg(pad)
		ui.cmd_add_arg(align)
		ui.cmd_add_arg(baseline)
		ui.cmd_add_arg(n)
		return i
	},
	translate: function(a, i, dx, dy) {
		a[i+0] += dx
		a[i+1] += dy
	},
	draw: function(a, i) {
		let x0       = a[i+0]
		let y0       = a[i+1]
		let w        = a[i+2]
		let cell_h   = a[i+3]
		let cell_dx  = a[i+4]
		let cell_dy  = a[i+5]
		let pad      = a[i+6]
		let align    = a[i+7]
		let baseline = a[i+8]
		let n        = a[i+9]

		// backgrounds and borders, which span the whole cell and so
		// have to be drawn before the text clip narrows it to the padding.
		let k = i + 10
		for (let ri = 0; ri < n; ri++) {
			let bg   = a[k+0]
			let bgs  = a[k+1]
			let dot_state = a[k+4]
			k += 5
			let x = x0 + ri * cell_dx
			let y = y0 + ri * cell_dy
			let fg_theme
			if (bg) {
				let c = ui.color_obj(bg, bgs)
				let dark = c[5] ?? c[3] < .5
				fg_theme = dark ? 'dark' : 'light'
				cx.fillStyle = c[0]
				cx.fillRect(x, y, w, cell_h)
			}
			cx.strokeStyle = ui.color_css('light', null, fg_theme)
			cx.beginPath()
			cx.moveTo(x, y + cell_h - .5)
			cx.lineTo(x + w, y + cell_h - .5)
			cx.stroke()
			if (dot_state)
				draw_cell_dot(x, y, w, dot_state, fg_theme)
		}

		// text, cut at the padded box like ui.text() cuts it in a slow cell.
		let has_one_clip = cell_dx == 0
		if (has_one_clip) {
			cx.save()
			cx.beginPath()
			cx.rect(x0 + pad, y0, w - 2 * pad, n * cell_h)
			cx.clip()
		}

		cx.textAlign = align
		let anchor_dx =
			align == 'right' ? w - pad :
			align == 'center' ? w / 2 :
			pad
		k = i + 10
		for (let ri = 0; ri < n; ri++) {
			let bg   = a[k+0]
			let bgs  = a[k+1]
			let fg   = a[k+2]
			let text = a[k+3]
			k += 5
			if (text) {
				let x = x0 + ri * cell_dx
				let y = y0 + ri * cell_dy
				let fg_theme
				if (bg) {
					let c = ui.color_obj(bg, bgs)
					fg_theme = (c[5] ?? c[3] < .5) ? 'dark' : 'light'
				}
				cx.fillStyle = ui.color_css(fg, null, fg_theme)
				if (has_one_clip) {
					cx.fillText(text, x + anchor_dx, y + baseline)
				} else {
					cx.save()
					cx.beginPath()
					cx.rect(x + pad, y, w - 2 * pad, cell_h)
					cx.clip()
					cx.fillText(text, x + anchor_dx, y + baseline)
					cx.restore()
				}
			}
		}
		if (has_one_clip)
			cx.restore()
	},
})

//// HELP --------------------------------------------------------------------

function make_help_lines(horiz) {
	return [
		'Move',
		'',
		'\u2190\u2191\u2192\u2193: Move between cells',
		'PgUp/PgDn: Jump page',
		'Home/End: Jump to beginning / end',
		'',
		'Select',
		'',
		'Shift+\u2190\u2191\u2192\u2193: Select range',
		'Shift+Click: Select range',
		'Ctrl+Click: Select / unselect cell',
		'Ctrl+A: Select all cells',
		'',
		'Edit',
		'',
		'Enter: Edit mode on/off',
		'F2: Vertical edit mode on/off',
		'Shift+F2: Edit row in a form',
		'Ctrl+Enter: Quick-edit mode on/off',
		'Ctrl+\u2190\u2191\u2192\u2193: Quick-edit mode move',
		'Esc: End the edit, or remove an unedited new row',
		'Ctrl+Z: Revert selected cells',
		'Delete: Empty the cells',
		horiz
			? 'Space: Toggle checkbox / expand tree node'
			: 'Space: Toggle checkbox',
		'',
		'Add & Remove Rows',
		'',
		'Shift+Insert: Insert row',
		horiz
			? '\u2193 on last row: Add row'
			: '\u2192 on last row: Add row',
		'Insert, Ctrl+Insert: Insert a copy of the focused row',
		'Shift+Delete: Delete/undelete selected rows',
		'',
		'Copy & Paste',
		'',
		'Ctrl+C: Copy selected cells',
		'Ctrl+V: Paste from the focused cell',
		'Ctrl+S: Save',
		'',
		'Quick Search',
		'',
		horiz
			? 'Just type: Search in column'
			: 'Just type: Search in row',
	]
}
let horiz_help_lines    = make_help_lines(true)
let vertical_help_lines = make_help_lines(false)

let number_filter_help_lines = [
	'Number & Date Filter',
	'',
	'n: Equal to n (a number or a date)',
	'a..b: From a to b',
	'>n >=n <n <=n: Compare with n',
	'!filter: Negate the filter',
	'Invalid filter: Shows no rows',
]

let text_filter_help_lines = [
	'Text Filter',
	'',
	'text: Contains text',
	'^text: Starts with text',
	'text$: Ends with text',
	'=text: Equal to text',
	'=: Empty',
	'~text: Contains text, with ^ and $ taken literally',
	'!filter: Negate the filter',
	'Letter case: Ignored',
]

function build_help(id, target_i, help_lines) {
	ui.m(ui.sp2())
	ui.p(ui.sp4())
	ui.popup(id+'.help', 'overlay', target_i, 'b', '[',
		'change_side constrain')
		ui.bb_tooltip('bg2', null, 'light', null, ui.sp05())
		ui.help_lines(help_lines)
	ui.end_popup()
}

//// ROW FORM ----------------------------------------------------------------

function group_form_fields(fields, attr, order) {
	let groups = new Map()
	for (let field of fields) {
		let name = field[attr] ?? ''
		let group = groups.get(name)
		if (!group) {
			group = {name: name, fields: []}
			groups.set(name, group)
		}
		group.fields.push(field)
	}
	let ordered_groups = []
	for (let name of words(order ?? '')) {
		let group = groups.get(name)
		if (group) {
			ordered_groups.push(group)
			groups.delete(name)
		}
	}
	let unnamed_group = groups.get('')
	groups.delete('')
	for (let group of groups.values())
		ordered_groups.push(group)
	if (unnamed_group)
		ordered_groups.push(unnamed_group)
	return ordered_groups
}

// open the form of nav e for its focused row, built by the widget owner_id,
// unless there is no focused row or no field of it can be changed.
// A nav has one form, stored in e.row_form.
ui.open_row_form = function(e, owner_id) {
	if (e.focused_ri == null)
		return
	let row_form_id = e.id+'.row_form'
	let fields = e.all_fields.filter(field =>
		!field.internal && !field.is_group_field
		&& (!field.readonly || field.section || field.tab))
	if (!fields.some(field => e.can_change_val(e.focused_ri, field.fi)))
		return
	e.exit_edit()
	let tabs = group_form_fields(fields, 'tab', e.tabs)
	for (let tab of tabs) {
		tab.id = row_form_id+'.tab.'+tab.name
		tab.sections = group_form_fields(tab.fields, 'section', e.sections)
		for (let section of tab.sections)
			section.inputs = section.fields.map(field => {
				let input = {
					id: row_form_id+'.input.'+field.name,
					nav: e, col: field.name, label_pos: 'left',
				}
				if (field.control == 'code_edit') {
					input.min_w = ui.em(ui.input_min_w_em)
					input.min_h = 5 * round(ui.em(1) * 1.5) + 1
					input.fr = 1
				}
				return input
			})
		if (tab.fields.length == 1 && tab.fields[0].control == 'code_edit') {
			let input = tab.sections[0].inputs[0]
			input.label_pos = 'top'
			input.errors = 'label'
			tab.code_edit_input = input // built alone, filling the tab
		}
	}
	let layout = {
		tabs: tabs.map(tab => ({
			id: tab.id, title: tab.name || S('other', 'Other'), live: true,
		})),
	}
	let drag_ids = []
	for (let tab of tabs)
		drag_ids.push(tab.id+'.surface', tab.id+'.inputs')
	let row_form = {
		fields: e.all_fields, tabs: tabs, layout: layout, drag_ids: drag_ids,
		focused_id: null,
		owner_id: owner_id,
		build_tab: function(dock_tab) { // ui.dock()'s on_build_tab
			build_row_form_tab(e, row_form, dock_tab)
		},
	}
	e.row_form = row_form
	ui.focus_first(row_form_id)
}

function build_row_form_tab(e, row_form, dock_tab) {
	let tab = row_form.tabs.find(tab => tab.id == dock_tab.id)
	ui.stack(tab.id+'.surface', 1, 's', 's')
		if (tab.code_edit_input) {
			let input = tab.code_edit_input
			ui.p(ui.sp4())
			ui.v(1, ui.sp05(), 's', 's') // nav_input() adds the error label after the input
				ui.nav_input(input.id, input, 1, 's', 's')
			ui.end_v()
			ui.end_stack()
			return
		}
		ui.sb_max_wh(ui.em(36), ui.em(30))
		ui.p(ui.sp4())
		ui.sb(tab.id+'.inputs', 1, 'auto', 'auto')
			ui.min_w(ui.em(20))
			ui.pv(ui.sp1()) // make room for input shadow
			ui.v_aligned(0, ui.sp2(), 's', 's')
				ui.h(0)
					ui.min_w(ui.em(10))
					ui.box()
				ui.end_h()
				for (let section of tab.sections) {
					if (section.name || tab.sections.length > 1) {
						ui.color('faint')
						ui.xlarge()
						ui.text('', section.name || S('other', 'Other'))
					}
					for (let input of section.inputs)
						ui.nav_input(input.id, input, input.fr ?? 0, 's',
							input.fr ? 's' : 't')
				}
			ui.end_v_aligned()
		ui.end_sb()
	ui.end_stack()
}

// build the form of nav e over target_i if the widget owner_id opened it.
// On close, focus owner_id.
ui.row_form = function(e, owner_id, target_i) {
	let row_form = e.row_form
	if (row_form?.owner_id != owner_id)
		return
	if (e.focused_ri == null || row_form.fields != e.all_fields) {
		e.row_form = null
		return
	}

	let row_form_id = e.id+'.row_form'
	let tabs = row_form.tabs
	let prev, next, copy, save, cancel
	let title = e.label
	if (e.name_field)
		title += ' '+e.cell_text(e.focused_ri, e.name_field.fi)
	else
		for (let field of e.pk_fields)
			title += ' '+e.cell_text(e.focused_ri, field.fi)
	ui.toolbox(row_form_id, title, 'c', 'c', 0, 0, target_i, row_form.drag_ids)
		let has_focus = ui.focus_inside(row_form_id)
		if (has_focus)
			row_form.focused_id = ui.focused_id
		else if (row_form.focused_id && ui.click
			&& row_form.drag_ids.includes(ui.captured_id))
			ui.focus(row_form.focused_id)
		if (has_focus) {
			if (ui.keydown('alt arrowup')) {
				prev = true
				ui.capture_keys()
			} else if (ui.keydown('alt arrowdown')) {
				next = true
				ui.capture_keys()
			} else if (ui.keydown('ctrl shift insert')) {
				copy = true
				ui.capture_keys()
			}
		}
		ui.focus_group(false)
			ui.v(1, ui.sp2(), 's', 's')
				if (tabs.length > 1)
					ui.dock(row_form_id+'.dock', row_form.layout,
						row_form.build_tab, {
							can_add_remove_tabs: false,
							can_change_layout: false,
							save_layout: false,
							strip_max_w: ui.em(60),
						})
				else if (tabs.length)
					build_row_form_tab(e, row_form, tabs[0])
				ui.ph(ui.sp2())
				ui.pb(ui.sp2())
				ui.h(0, ui.sp1(), 's')
					prev = ui.button(row_form_id+'.prev',
						'chevron-left', S('prev', 'Prev'),
						null, null, null, null, false, 'Alt+Up') || prev
					next = ui.button(row_form_id+'.next',
						'chevron-right', S('next', 'Next'),
						null, null, null, null, false, 'Alt+Down') || next
					copy = ui.button(row_form_id+'.copy',
						'copy-plus', S('copy', 'Copy'),
						null, null, null, null,
						!(e.can_add_rows && e.rowset_can_add_rows),
						'Insert') || copy
					ui.box(1)
					ui.default_button(row_form_id+'.save')
					ui.cancel_button(row_form_id+'.cancel')
					save = ui.primary_button(row_form_id+'.save',
						'device-floppy', S('save', 'Save'),
						null, null, null, !e.rowset_name || !e.modified_n)
					cancel = ui.button(row_form_id+'.cancel',
						'x', S('cancel', 'Cancel'))
				ui.end_h()
			ui.end_v()
		ui.end_focus_group()
	ui.end_toolbox()

	if (prev || next)
		e.move_focus(true, true, prev ? -1 : 1, 0,
			{input: e, must_move: true})

	if (copy)
		e.insert_rows([e.copy_row_vals(e.focused_ri)], e.focused_ri,
			{input: e, focus_it: true})

	if (save || cancel) {
		if (save)
			e.save()
		else
			e.revert_row(e.focused_ri)
		ui.focus(owner_id)
		e.row_form = null
	}
}

//// GRID --------------------------------------------------------------------

const fill_handle_w = 6 // side of the selection's fill handle square

function init(id, e) {

	/// config ----------------------------------------------------------------

	e.cell_border_v_width = 0
	e.cell_border_h_width = 1

	e.auto_expand       ??= false  // expand cells instead of scrollboxing them
	e.header_align      ??= 'l'
	e.group_bar_visible ??= 'auto' // auto | always | no
	e.filter_bar_visible = ui.saved_state[id]?.filter_bar_visible
		?? e.filter_bar_visible ?? false
	e.stretch_cols = ui.saved_state[id]?.stretch_cols
		?? e.stretch_cols ?? false

	e.row_w    = ui.saved_state[id]?.row_w    ?? 12 // in em units
	e.header_w = ui.saved_state[id]?.header_w ?? 10 // in em units

	/// state -----------------------------------------------------------------

	// layout
	let horiz = !e.vertical_layout

	// context-sensitive thus set on each frame
	let sp1
	let sp2
	let font_size
	let indent_w // tree indent per depth level
	let cells_w
	let cells_h
	let viewport_w
	let cell_h
	let row_w // vertical layout
	let header_w // vertical layout
	let header_h
	let gcol_w
	let gcol_h
	let gcol_gap
	// cells-view-height-sensitive thus set on frame callback
	let page_row_count = 1

	// mouse state
	let ps
	let gcol_mover
	let hit_zone // col_divider, header_divider, row_divider, col, gcol, cell,
		// fill_handle
	let drag_op  // col_move, col_group, row_move
	let hit_vri // index in visible_ris
	let hit_vfi // index in visible_fields
	let hit_gcol // hit column in group bar
	let hit_indent
	let clicked_indent
	let row_move_state

	function reset_mouse_state() {
		hit_zone = null
		hit_vri = null
		hit_vfi = null
		hit_gcol = null
		hit_indent = null
		ps = null
		drag_op = null
		gcol_mover = null
		row_move_state = null
	}

	// keyboard state
	let focused, shift, ctrl
	let keydown = key => focused && ui.keydown(key)

	// inline editing state
	let edit_ri = null // edited row, or null when no editor is built
	let edit_field = null // edited field
	let editor_id = null // id of the editor widget
	let editor_text_id = null // id of the built editor's text box, or null
	let want_dropdown_open = false // open the editor's dropdown when built
	let want_editor_focus = false // focus the editor when built
	let editor_opt = {
		no_box: true, min_w: null, text_align: null, open: false,
	} // build_input() opt for the cell editor

	// scroll state
	let sel_change_no = e.sel_change_no // nav's stamp at the end of update()
	let focus_change_no = e.focus_change_no // nav's last focus change scrolled to
	let scroll_to_vri = e.focused_vri()
	let scroll_to_vfi = e.focused_vfi()

	// help state
	let help_open
	let filter_help_field

	// context menu state
	let menu_id = id+'.menu' // menu widget id
	let want_menu // open the menu this pass: true at the pointer, 'keyboard'
	let menu_items = null // menu commands, including null separators
	let menu_field = null // column of the right-clicked header
	let is_menu_gcol = false // the menu is for a group bar column

	// param state
	let param_bar_vals = obj() // {param name -> value typed in the param bar}

	// cells state
	let CS = {}
	// field.build() options, rewritten for each cell.
	let build_opt = {fg: null, align: null, full_width: false, readonly: false}

	/// helpers ---------------------------------------------------------------

	function focused_field() {
		return e.focused_fi != null ? e.all_fields[e.focused_fi] : null
	}

	e.scroll_to_cell = function(vri, vfi) {
		scroll_to_vri = vri
		scroll_to_vfi = vfi
	}

	function toggle_collapsed(ri, recursive) {
		e.set_collapsed(selected_ris(), !e.is_collapsed(ri), recursive)
	}

	function selected_ris() {
		let ris = []
		e.each_selected_row(ri => ris.push(ri))
		return ris
	}

	/// row move --------------------------------------------------------------

	// -> true if ri is selected together with other rows.
	function is_multi_row_selected(ri) {
		if (!e.is_row_selected(ri))
			return false
		for (let vri = 0; vri < e.visible_n; vri++) {
			let ri1 = e.visible_ris[vri]
			if (ri1 != ri && e.is_row_selected(ri1))
				return true
		}
		return false
	}

	// -> the state of moving the selected rows with their visible subtrees,
	// or null if the selected rows are not consecutive siblings.
	function start_row_move() {
		let n = e.visible_n
		let vri1 = 0
		while (vri1 < n && !e.is_row_selected(e.visible_ris[vri1]))
			vri1++
		if (vri1 == n)
			return null
		let depth = e.depth[e.visible_ris[vri1]]
		let parent_ri = e.parent_ri[e.visible_ris[vri1]]

		// take the selected siblings up to the first unselected row,
		// with their descendants.
		let ris = []
		let vri2 = vri1
		while (vri2 < n) {
			let ri = e.visible_ris[vri2]
			if (e.depth[ri] <= depth) {
				if (e.parent_ri[ri] != parent_ri || !e.is_row_selected(ri))
					break
				ris.push(ri)
			}
			vri2++
		}

		// no selected row may follow them.
		for (let vri = vri2; vri < n; vri++)
			if (e.is_row_selected(e.visible_ris[vri]))
				return null

		let cells = ui.state(id+'.cells')
		let size = horiz ? cell_h : row_w
		let press_pos = horiz ? ui.my0 - cells.y : ui.mx0 - cells.x
		let indent_x = indent_offset(depth)
		return {
			ris: ris, // the selected rows that move
			vri1: vri1, // first moving row
			vri2: vri2, // the row after the last moving row
			grab_pos: press_pos - vri1 * size, // pointer from the moving rows
			edge: vri1 * size, // start of the moving rows along the row axis
			drop_i: vri1, // index in the other rows before which they go
			hit_parent_ri: parent_ri, // parent at the drop spot
			indent_x: indent_x, // indent of the selected rows
			hit_indent_x: indent_x, // indent at the drop spot
		}
	}

	// Find the drop spot from the pointer: the gap between two of the other
	// rows and, in tree view, the depth from the pointer's travel across the
	// rows. Move the rows there on drop.
	function update_row_move() {
		let s = row_move_state
		let cells = ui.state(id+'.cells')
		let size = horiz ? cell_h : row_w
		let pos = horiz ? ui.my - cells.y : ui.mx - cells.x // the pointer
		let k = s.vri2 - s.vri1 // number of moving rows
		let other_n = e.visible_n - k // number of other rows
		s.edge = clamp(pos - s.grab_pos, 0, other_n * size)
		let drop_i = round(s.edge / size)

		// the other rows before and after the drop spot.
		let above_vri = drop_i - 1 < s.vri1 ? drop_i - 1 : drop_i - 1 + k
		let below_vri = drop_i < s.vri1 ? drop_i : drop_i + k
		let above_ri = drop_i > 0 ? e.visible_ris[above_vri] : null
		let below_ri = drop_i < other_n ? e.visible_ris[below_vri] : null

		// the depth from the pointer's travel, from the depth of the row below
		// to one level under the row above.
		let depth0 = e.depth[s.ris[0]] // depth of the moving rows
		let depth = e.is_tree ? depth0 + round(ps.dx / indent_w) : depth0
		let min_depth = below_ri != null ? e.depth[below_ri] : 0
		let max_depth = above_ri != null ? e.depth[above_ri] + 1 : 0
		depth = clamp(depth, min_depth, max_depth)

		// the parent: the row above or its ancestor at one level up.
		let parent_ri
		if (above_ri == null) {
			parent_ri = below_ri != null ? e.parent_ri[below_ri] : null
		} else if (depth > e.depth[above_ri]) {
			parent_ri = above_ri
		} else {
			let ri = above_ri
			while (e.depth[ri] > depth)
				ri = e.parent_ri[ri]
			parent_ri = e.parent_ri[ri]
		}
		let at_ri = below_ri != null && e.parent_ri[below_ri] == parent_ri
			? below_ri : null

		let old_parent_ri = e.parent_ri[s.ris[0]]
		let is_same_spot = drop_i == s.vri1 && parent_ri == old_parent_ri
		let can_drop = other_n > 0 && !is_same_spot
			&& e.can_actually_move_rows(s.ris, parent_ri)
		if (!can_drop) {
			drop_i = s.vri1
			depth = depth0
			parent_ri = old_parent_ri
		}
		s.drop_i = drop_i
		s.hit_parent_ri = parent_ri
		s.hit_indent_x = indent_offset(depth)

		if (ps.drop) {
			if (can_drop)
				e.move_rows(s.ris, at_ri, parent_ri, {input: e})
			drag_op = null
			row_move_state = null
			return
		}

		e.scroll_to_cell(clamp(floor(pos / size), 0, e.visible_n - 1), null)
		ui.set_cursor('grabbing')
	}

	function delete_rows(ris) {
		let can_remove = false
		for (let ri of ris)
			if (e.can_remove_row(ri)) {
				can_remove = true
				break
			}
		if (!can_remove)
			return false
		e.remove_rows(ris, 'delete', {input: e, refocus: true})
		return true
	}

	// -> true if the row has an editable visible cell and every editable
	// visible cell is null.
	function is_empty_row(ri) {
		let has_editable = false
		for (let field of e.visible_fields) {
			let fi = field.fi
			if (!e.can_change_val(ri, fi))
				continue
			if (e.cell_input_val(ri, fi) != null)
				return false
			has_editable = true
		}
		return has_editable
	}

	// upload the picked files into field's column: see e.upload_files().
	function upload_files(field) {
		let ri = e.focused_ri
		ui.pick_files(field.accept, files => e.upload_files(ri, field.fi, files, true))
	}

	/// context menu ----------------------------------------------------------

	function update_menu_items() {

		let ri = e.focused_ri // focused row index
		let field = focused_field() // focused field, or null
		let has_cell = ri != null && field != null // focused cell exists
		let can_remove = false // a selected row may be removed
		let has_removed = false // a selected row marked for deletion
		let can_clear = false // a selected cell can be changed
		let can_revert = false // a selected cell has an edit
		let has_blank_new = false // a selected new row holds no edited values
		e.each_selected_row(ri => {
			can_remove ||= e.can_remove_row(ri)
			has_removed ||= e.is_removed(ri)
			has_blank_new ||= e.is_blank_new_row(ri)
			if (!e.is_picker && (!can_clear || !can_revert)) {
				for (let field of e.visible_fields) {
					if (!e.is_cell_selected(ri, field.fi))
						continue
					can_clear ||= e.can_change_val(ri, field.fi)
					can_revert ||= e.is_cell_modified(ri, field.fi)
					if (can_clear && can_revert)
						break
				}
			}
		})

		let items = [] // menu commands, including null separators

		if (menu_field) {
			let can_sort = e.can_sort_rows && menu_field.sortable // sort allowed

			items.push(
				{id: 'sort_asc', label: 'Sort ascending',
					icon: 'sort-ascending', disabled: !can_sort},
				{id: 'sort_desc', label: 'Sort descending',
					icon: 'sort-descending', disabled: !can_sort},
				{id: 'sort_remove', label: 'Remove from sort',
					disabled: !can_sort || menu_field.sort_i == null},
				null)

			if (is_menu_gcol) {
				// group bar column: grouping items only.
				items.push(
					{id: 'ungroup_col', label: 'Ungroup this column'},
					{id: 'ungroup_all', label: 'Ungroup all',
						icon: 'layers-off'})
				if (menu_field.is_time) {
					let col_expr // menu_field's expression in group_by
					for (let gcol of e.group_cols)
						if (gcol.field == menu_field)
							col_expr = gcol.col_expr
					items.push({
						id: 'group_steps',
						label: 'Step',
						icon: 'calendar',
						items: group_step_items('group_step', menu_field, col_expr),
					})
				}
				items.push(null)
			} else {
				// header column.
				let step_items = null // time columns: one item per step
				if (menu_field.is_time)
					step_items = group_step_items('group_col', menu_field)
				items.push({
					id: 'group_col',
					label: 'Group by this column',
					col_expr: menu_field.name,
					disabled: !menu_field.groupable,
					items: step_items,
				})
				if (e.is_grouped) {
					items.push({id: 'ungroup_all', label: 'Ungroup all',
						icon: 'layers-off'})
					let agg = e.col_agg(menu_field)
					let agg_items = []
					for (let [item_agg, label, icon] of agg_menu) {
						agg_items.push({
							id: 'agg_' + (item_agg ?? 'none'),
							agg: item_agg,
							label: label,
							icon: icon,
							checked: item_agg == agg,
						})
					}
					items.push({
						id: 'agg',
						label: 'Aggregate',
						icon: 'sum',
						disabled: !e.can_aggregate(menu_field),
						items: agg_items,
					})
				}
				items.push(null)

				if (menu_field.is_file && !e.is_picker)
					items.push({id: 'upload_files',
						label: (menu_field.type == 'image'
							? 'Upload images to ' : 'Upload files to ')
							+ menu_field.label + ' column',
						icon: 'file-plus',
						disabled: !(e.can_add_rows && e.rowset_can_add_rows)
							&& menu_field.readonly},
						null)

				let column_items = [] // column visibility menu items
				for (let field of e.all_fields) {
					if (field.internal || field.is_group_field)
						continue
					let is_group_col = false // column used for grouping
					if (e.is_grouped)
						for (let gcol of e.group_cols)
							if (gcol.field == field) {
								is_group_col = true
								break
							}
					column_items.push({
						id: 'col_' + field.name,
						field: field,
						label: field.label,
						checked: field.vfi != null,
						disabled: is_group_col,
					})
				}
				items.push(
					{id: 'columns', label: 'Show/Hide columns',
						items: column_items},
					{id: 'hide_col', label: 'Hide this column', icon: 'eye-off'},
					{id: 'stretch_cols', label: 'Stretch columns',
						checked: e.stretch_cols, disabled: !horiz},
					{id: 'vertical_layout', label: 'Vertical layout',
						icon: 'layout-rows', checked: e.vertical_layout},
					null,
					{id: 'filter_bar', label: 'Show filter bar', icon: 'filter',
						checked: e.filter_bar_visible, disabled: !e.can_filter()},
					{id: 'clear_filters', label: 'Clear column filters',
						icon: 'filter-off', disabled: !e.can_filter()
							|| !e.all_fields.some(field => field.filter)},
					null)
			}

		} else {
			// data cell.
			if (has_cell)
				items.push(
					{id: 'copy_cells', label: 'Copy selected cells', icon: 'copy'},
					{id: 'edit_cell', label: 'Edit cell', icon: 'pencil',
						disabled: e.is_picker || !e.can_change_val(ri, field.fi)},
					{id: 'revert_cell', label: 'Revert cell',
						icon: 'arrow-back-up',
						disabled: e.is_picker || !e.is_cell_modified(ri, field.fi)},
					null)

			items.push(
				{id: 'select_all', label: 'Select all', icon: 'select-all',
					disabled: !e.visible_n},
				{id: 'select_all_siblings', label: 'Select all siblings',
					icon: 'layers-selected', disabled: ri == null},
				{id: 'revert_selected', label: 'Revert selected cells',
					icon: 'arrow-back-up',
					disabled: !can_revert && !has_removed && !has_blank_new},
				{id: 'set_null', label: 'Set selected cells to null',
					icon: 'eraser', disabled: !can_clear},
				null)

			if (e.can_be_tree)
				items.push({id: 'flat', label: 'Flat view', icon: 'list',
					checked: !!e.flat, disabled: e.is_grouped || e.vertical_layout})
			if (e.can_be_tree || e.is_grouped)
				items.push(
					{id: 'expand_subtree', icon: 'square-plus',
						label: ri != null ? 'Expand subtree' : 'Expand all',
						disabled: !e.is_tree && !e.is_grouped},
					{id: 'collapse_subtree', icon: 'square-minus-2',
						label: ri != null ? 'Collapse subtree' : 'Collapse all',
						disabled: !e.is_tree && !e.is_grouped},
					null)

			if (!e.is_picker) {
				items.push(
					{id: 'insert_row_above', label: 'Insert row above',
						icon: 'row-insert-top',
						disabled: !(e.can_add_rows && e.rowset_can_add_rows)},
					{id: 'insert_row_below', label: 'Insert row below',
						icon: 'row-insert-bottom',
						disabled: !(e.can_add_rows && e.rowset_can_add_rows)})
				if (field && field.is_file)
					items.push({id: 'upload_files',
						label: (field.type == 'image'
							? 'Upload images to ' : 'Upload files to ')
							+ field.label + ' column',
						icon: 'file-plus',
						disabled: !(e.can_add_rows && e.rowset_can_add_rows)
							&& field.readonly})
				items.push(
					{id: 'delete_rows', label: 'Delete selected rows',
						icon: 'trash', disabled: !can_remove},
					{id: 'undelete_rows', label: 'Undelete selected rows',
						icon: 'trash-off', disabled: !has_removed},
					null,
					{id: 'save', label: 'Save changes', icon: 'device-floppy',
						disabled: !e.rowset_name || !e.modified_n},
					null)
			}

			let action_items = [] // the rowset's custom action menu items
			let pk_n = e.selected_server_ris().length // number of rows sent to actions
			for (let action of e.actions) {
				let accept_rows = action.accept_rows
				let can_exec = accept_rows == 0
					|| (accept_rows == 1 ? pk_n == 1 : pk_n > 0)
				action_items.push({id: 'action_' + action.name,
					action: action, label: action.label, disabled: !can_exec})
			}
			if (action_items.length)
				items.push({id: 'actions', label: 'Actions', items: action_items,
					disabled: e.has_pending_request()}, null)
		}

		items.push(
			{id: 'help', label: 'Keyboard help', icon: 'help'})

		menu_items = items
	}

	// group by col_expr: from the group bar, replace field's expression; from
	// the header, add field as a new level.
	function set_group_col_expr(field, col_expr) {
		let group_cols
		if (is_menu_gcol) {
			group_cols = []
			for (let gcol of e.group_cols)
				group_cols.push(gcol.field != field ? gcol : {
					field: gcol.field,
					col_expr: col_expr,
					group_level: gcol.group_level,
				})
		} else {
			group_cols = [...e.group_cols, {
				field: field,
				col_expr: col_expr,
				group_level: (e.group_cols.at(-1)?.group_level ?? -1) + 1,
			}]
		}
		e.set_group_cols(group_cols, {input: e})
	}

	function update_menu_pick() {
		let picked_item = ui.menu_picked(menu_id)
		if (!picked_item)
			return

		let ri = e.focused_ri
		let field = focused_field()
		switch (picked_item.id) {
			case 'expand_subtree':
				e.set_collapsed(ri == null ? null : selected_ris(), false, true)
				break
			case 'collapse_subtree':
				e.set_collapsed(ri == null ? null : selected_ris(), true, true)
				break
			case 'sort_asc':
			case 'sort_desc':
			case 'sort_remove':
				e.set_order_by_dir(menu_field,
					picked_item.id == 'sort_asc' ? 'asc'
					: picked_item.id == 'sort_desc' ? 'desc' : false,
					true, {input: e})
				break
			case 'group_col':
				set_group_col_expr(menu_field, picked_item.col_expr)
				break
			case 'ungroup_col':
				e.ungroup_col(menu_field, null, {input: e})
				break
			case 'ungroup_all':
				e.set_group_cols([], {input: e})
				break
			case 'agg_sum':
			case 'agg_avg':
			case 'agg_min':
			case 'agg_max':
			case 'agg_count':
			case 'agg_none':
				e.set_col_agg(menu_field, picked_item.agg, {input: e})
				break
			case 'hide_col':
				e.showhide_field(menu_field, false, null, {input: e})
				break
			case 'copy_cells':
				e.copy_cells()
				break
			case 'edit_cell':
				e.enter_edit()
				break
			case 'revert_cell':
				e.revert_cell(ri, field.fi)
				break
			case 'select_all':
				e.select_all_cells()
				break
			case 'select_all_siblings':
				e.select_sibling_cells()
				break
			case 'revert_selected':
				e.revert_selected_cells({input: e, refocus: true})
				break
			case 'set_null':
				e.set_null_selected_cells({input: e})
				break
			case 'insert_row_above':
				e.insert_rows([null], ri, {input: e, focus_it: true})
				break
			case 'insert_row_below':
				e.insert_rows([null], ri,
					{input: e, focus_it: true, after: true})
				break
			case 'upload_files':
				upload_files(menu_field || field)
				break
			case 'delete_rows':
				delete_rows(selected_ris())
				break
			case 'undelete_rows':
				e.undelete_selected_rows({input: e})
				break
			case 'save':
				e.save()
				break
			case 'stretch_cols':
				e.stretch_cols = ui.state_of(menu_id, 'picked_checked')
				ui.save_state(id, 'stretch_cols', e.stretch_cols)
				break
			case 'vertical_layout':
				e.set_vertical_layout(ui.state_of(menu_id, 'picked_checked'))
				horiz = !e.vertical_layout
				break
			case 'filter_bar':
				e.filter_bar_visible = ui.state_of(menu_id, 'picked_checked')
				ui.save_state(id, 'filter_bar_visible', e.filter_bar_visible)
				break
			case 'clear_filters':
				e.clear_col_filters()
				break
			case 'flat':
				e.set_flat(ui.state_of(menu_id, 'picked_checked'))
				break
			case 'help':
				help_open = true
				break
			default:
				if (picked_item.action)
					e.exec_action(picked_item.action)
				else if (picked_item.col_expr != null) // step items
					set_group_col_expr(menu_field, picked_item.col_expr)
				else if (picked_item.field)
					e.showhide_field(picked_item.field,
						ui.state_of(menu_id, 'picked_checked'),
						e.focused_vfi(), {input: e})
		}
		if (ui.menu_open(menu_id))
			update_menu_items()
	}

	function update_menu() {
		update_menu_pick()
		if (!ui.menu_open(menu_id)
			&& ui.focus_inside(menu_id)
		)
			ui.focus(id)
	}

	function update_menu_target() {
		let open_by_key = ui.focused(id) && ui.keydown('contextmenu')
		let rightclick_cell = ui.rightclicked(id+'.cells') && hit_zone == 'cell'
		if (rightclick_cell) {
			let ri = e.visible_ris[hit_vri]
			let field = e.visible_fields[hit_vfi]
			if (!e.has_extra_selection(e.focused_ri, e.focused_fi)
				&& e.can_focus_cell(ri, field.fi)
			)
				e.focus_cell(ri, field.fi)
		}
		let rightclick_empty = ui.rightclicked(id+'.cells_scrollbox')
		want_menu = rightclick_cell || rightclick_empty
			|| ui.rightclicked(id+'.header') && e.visible_fields[hit_vfi] != null
		if (hit_zone == 'gcol' && ui.rightclicked(id+'.gcol.'+hit_gcol))
			want_menu = true
		if (open_by_key) {
			want_menu = 'keyboard'
			e.scroll_to_cell(e.focused_vri(), e.focused_vfi())
		}
		if (want_menu) {
			menu_field = open_by_key || rightclick_cell || rightclick_empty
				? null : hit_zone == 'gcol'
				? e.all_fields_map[hit_gcol] : e.visible_fields[hit_vfi]
			is_menu_gcol = !open_by_key && hit_zone == 'gcol'
			update_menu_items()
		}
	}

	/// editing ---------------------------------------------------------------

	function edit_text_selection() {
		let field = focused_field()
		if (!field.has_editor)
			return [e.edit_sel_i, e.edit_sel_len]
		if (!editor_text_id)
			return [0, 1/0]
		return ui.text_selection(editor_text_id,
			e.field_align(field) == 'right', true)
	}

	function caret_at_edge(d) {
		if (!editor_text_id)
			return true
		if (edit_text_selection()[1] == 1/0) // select-all
			return true
		let [i, len] = ui.text_selection(editor_text_id, d > 0)
		return !len && i == (d < 0 ? 0 : -1)
	}

	function is_editor_focused() {
		return editor_id != null
			&& (ui.focused(editor_id) || ui.focus_inside(editor_id))
	}

	// Return true if we built an editor for the cell being edited.
	function is_edit_built() {
		return edit_ri != null && e.editing
			&& e.focused_ri == edit_ri && focused_field() == edit_field
	}

	// Close the previous editor when the nav ends an edit or starts editing
	// another cell. Focus the new editor only if the grid or the previous
	// editor had focus.
	function sync_editor() {
		let ri = e.editing ? e.focused_ri : null
		let field = e.editing ? focused_field() : null
		if (ri == edit_ri && field == edit_field)
			return
		let had_focus = is_editor_focused()
		if (edit_field?.has_editor && ui.dropdown_open(editor_id))
			ui.set_dropdown_open(editor_id, false)
		edit_ri = ri
		edit_field = field
		editor_id = field
			? (field.lookup_rowset_name || field.type) + '.editor' : null
		editor_text_id = null
		want_dropdown_open = !!field?.has_editor && e.edit_open_popup
		if (field?.has_editor && (ui.focused(id) || had_focus)) {
			// Request focus when we build the editor later in this pass.
			want_editor_focus = true
		} else if (had_focus) {
			// Return focus to the grid only if the old editor still had it.
			ui.focus(id)
		}
	}

	// cross: move along the other axis than the advance_on_enter axis.
	function advance_edit(cross, d) {
		let by_row = (e.advance_on_enter == 'next_row') != cross
		let opt = {input: e, sel_i: 0, sel_len: 1/0,
			must_move: true, enter_edit: true, advance_on_exit: true,
			open_popup: true}
		if (by_row)
			return e.move_focus(true, true, d, 0, opt)
		else
			return e.focus_next_cell(d, opt)
	}

	// an edit that enter started is only exited by it; one started by F2 or
	// by a click moves on. exit first: nowhere to move to still ends it.
	function end_edit_like_enter(cross, d) {
		if (!e.advance_on_exit || e.exit_edit_on_enter) {
			e.exit_edit()
		} else if (e.advance_on_enter) {
			if (!advance_edit(cross, d))
				e.exit_edit()
		}
	}

	/// column header ---------------------------------------------------------

	function get_header_icon_w(field) {
		return field.icon ? font_size : 0
	}

	function col_min_w(field) {
		return max(field.min_w * font_size, get_header_icon_w(field))
	}

	function sort_icon(field) {
		return field.sort_i == null ? null
			: field.sort_desc ? 'sort-descending' : 'sort-ascending'
	}

	function get_col_w(field) {
		let w = ps?.dragging && hit_zone == 'col_divider'
			&& hit_vfi == field.vfi
			? ps.w0 + ps.dx : e.get_col_w(field) * font_size
		return clamp(w, col_min_w(field), field.max_w * font_size)
	}

	function stretch_columns() {
		let padding_w = 2 * sp2
		let spare_w = viewport_w - cells_w
		let wanted_w = 0
		for (let field of e.visible_fields)
			if (field._w < field.max_w * font_size + padding_w)
				wanted_w += field._w
		while (spare_w > 0 && wanted_w) {
			let scale = 1 + spare_w / wanted_w
			spare_w = 0
			wanted_w = 0

			for (let field of e.visible_fields) {
				let max_w = field.max_w * font_size + padding_w
				if (field._w >= max_w)
					continue
				let w = field._w * scale
				field._w = min(w, max_w)
				spare_w += w - field._w
				if (field._w < max_w)
					wanted_w += field._w
			}
		}
	}

	function clamp_vertical_w(w) {
		return clamp(w, 2 * font_size, 50 * font_size)
	}

	function update_header() {
		for (let field of e.visible_fields) {
			let icon_id = id+'.sort_icon.'+field.name
			ps = ui.drag_or_hit(icon_id)
			if (ps) {
				hit_zone = 'sort_icon'
				hit_vfi = field.vfi
				ui.set_cursor('pointer')
				if (ps.drag)
					e.set_order_by_dir(field, 'toggle', shift, {input: e})
				break
			}
		}

		// hover or drag on on column header
		if (!hit_zone) {
			ps = ui.drag_or_hit(id+'.header')
			if (ps && (ps.drag || !ps.dragging)) {
				if (horiz) {
					let x0 = ui.state(id+'.header').x
					for (let field of e.visible_fields) {
						let x = field._x + x0
						let w = field._w
						if (ui.mx >= x + w - 5 && ui.mx <= x + w + 5) {
							hit_zone = 'col_divider'
							hit_vfi = field.vfi
							break
						} else if (ui.mx >= x && ui.mx <= x + w) {
							hit_zone = 'col'
							hit_vfi = field.vfi
							if (ps.drag)
								ps.grab_dx = ui.mx - x0 - field._x
							break
						}
					}
				} else {
					let s = ui.state(id+'.header')
					let x0 = s.x
					let y0 = s.y
					if (ui.mx >= x0 + header_w - 5) {
						hit_zone = 'header_divider'
					} else {
						for (let field of e.visible_fields) {
							let y = field._y + y0
							if (ui.my >= y && ui.my <= y + field._h) {
								hit_zone = 'col'
								hit_vfi = field.vfi
								if (ps.drag)
									ps.grab_dy = ui.my - y0 - field._y
								break
							}
						}
					}
				}
				ps.zone = hit_zone
				ps.field_index = hit_vfi
			} else if (ps?.dragging) {
				hit_zone = ps.zone
				hit_vfi   = ps.field_index
				drag_op  = ps.op
			}
		}

		// column drag horizontally (vertically in vertical layout)
		// => start column move
		if (hit_zone == 'col' && !drag_op && ps.dragging && !ps.drop
			&& (horiz
				? ps.moved == 'l' || ps.moved == 'r'
				: ps.moved == 't' || ps.moved == 'b')
			&& e.visible_fields[hit_vfi].movable
		) {

			drag_op = 'col_move'
			ps.op = drag_op
		}

		// column move
		if (drag_op == 'col_move') {

			let edge // leading edge of the moving column
			if (horiz) {
				let x0 = ui.state(id+'.header').x
				edge = ui.mx - x0 - ps.grab_dx
			} else {
				let y0 = ui.state(id+'.header').y
				edge = ui.my - y0 - ps.grab_dy
			}

			// the moving column goes before the first other column whose middle
			// is past its leading edge. the columns from there on make room for it.
			let fields = e.visible_fields
			let n = fields.length
			let pos_k  = horiz ? '_x' : '_y'
			let size_k = horiz ? '_w' : '_h'
			let moving_field = fields[hit_vfi]
			let vfi1 = fields[0].is_group_field ? 1 : 0 // first movable field
			let pos1 = vfi1 ? fields[0][size_k] : 0 // its position
			let pos = pos1 // position among the other columns
			let over_vfi = n // field to move before
			for (let vfi = vfi1; vfi < n; vfi++) {
				if (vfi == hit_vfi)
					continue
				let field = fields[vfi]
				let size = field[size_k]
				if (over_vfi == n && edge < pos + size / 2)
					over_vfi = vfi
				field[pos_k] = over_vfi == n ? pos : pos + moving_field[size_k]
				pos += size
			}
			moving_field[pos_k] = clamp(edge, pos1, pos)

			e.scroll_to_cell(null, hit_vfi)

			if (ps.drop) {
				e.move_field(moving_field, fields[over_vfi], {input: e})

				// reset drag state but preserve hover state
				drag_op = null
			}

		}
	}

	function build_header_label(field, align, max_w, fg) {
		if (field.icon) {
			ui.h(1, sp1, align, 'c')
				ui.min_w(font_size)
				ui.color(fg)
				ui.icon('', field.icon, 0, 'c', 'c')
				ui.color(fg)
				ui.text('', field.label, 1, align, 'c', max_w == null
					? null : max(0, max_w - get_header_icon_w(field)))
			ui.end_h()
		} else {
			ui.color(fg)
			ui.text('', field.label, 1, align, 'c', max_w)
		}
	}

	function build_header_cell(field, noclip) {
		let w, h
		if (horiz) {
			ui.m(field._x, 0, 0, 0)
			w = field._w
			h = header_h
		} else {
			ui.m(0, field._y, 0, 0)
			w = header_w
			h = field._h
		}
		ui.min_wh(w, h)
		ui.stack('', 0, 'l', 't', false, true, true)

			let col_move  = drag_op == 'col_move'  && hit_vfi == field.vfi
			let col_group = drag_op == 'col_group' && hit_gcol == field.name

			ui.bg(col_move ? 'bg2' : col_group ? 'bg0' : 'bg1')

			ui.p(sp2, 0)
			ui.h(1, sp1)

				let max_min_w = noclip ? null : max(0, w - 2 * sp2)
				let dir = sort_icon(field)
				let align, is_right_aligned
				if (horiz) {
					align = e.field_align(field)
					is_right_aligned = align == 'right'
				} else {
					align = e.header_align
					is_right_aligned = align == 'r'
				}

				build_header_label(field, align, max_min_w, col_group ? 'faint' : null)

				if (dir) {
					ui.color(col_group ? 'faint' : 'label')
					ui.icon(id+'.sort_icon.'+field.name, dir, 0)
				}

			ui.end_h()

			ui.border(col_move ? (horiz ? 'blr' : 'tbr') : 'br', 'intense')

		ui.end_stack()
	}

	function build_header(header_overflow) {
		if (horiz)
			ui.scrollbox(id+'.header', 0,
				header_overflow, 'contain',
				null, null, null, null, id+'.cells_scrollbox')
		else
			ui.scrollbox(id+'.header', 0,
				'contain', header_overflow,
				null, null, null, null, null, id+'.cells_scrollbox')

			ui.stack(id+'.header')
			ui.measure(id+'.header')

				let col_move = drag_op == 'col_move'

				for (let field of e.visible_fields) {
					if (col_move && hit_vfi === field.vfi)
						continue
					build_header_cell(field)
				}
				if (col_move) {
					let field = e.visible_fields[hit_vfi]
					build_header_cell(field)
				}

				// group column drop arrows

				if (gcol_mover?.drop_pos != null) {
					let x = e.visible_fields[gcol_mover.drop_pos]?._x ?? cells_w
					ui.ml(x)
					ui.min_h(header_h)
					ui.stack('', 0, 'l', 't')
						ui.popup('', 'overlay', null, 't', 'c')
							ui.color('marker')
							ui.icon('', 'arrow-down')
						ui.end_popup()
						ui.popup('', 'overlay', null, 'b', 'c')
							ui.color('marker')
							ui.icon('', 'arrow-up')
						ui.end_popup()
					ui.end_stack()
				}

			ui.end_stack()

		ui.end_scrollbox()
	}

	/// group bar -------------------------------------------------------------

	function group_bar_h() {
		let sp2 = ui.sp2()
		let levels = e.group_cols.at(-1)?.group_level ?? 0
		return 2 * sp2 + gcol_h + levels * sp2 + 2
	}

	// visual index of a group-bar column while the dragged one is at mover.vi.
	function gcol_vi(mover, gcol) {
		if (gcol == mover.col_def)
			return mover.vi
		let i = gcol.group_i
		if (i > mover.col_def.group_i) // after the dragged column
			i--
		return i < mover.vi ? i : i + 1
	}

	function update_group_bar() {
		// drag column vertically towards group-bar => column move to group
		let col_group_start
		if (horiz && hit_zone == 'col' && !drag_op && ps.dragging && !ps.drop
			&& (ui.hovers(id+'.group_bar') || ps.moved == 't')
			&& e.visible_fields[hit_vfi].groupable
		) {
			col_group_start = true
			drag_op = 'col_group'
			ps.op = drag_op
		}

		// hover or drag group-bar column
		if (!hit_zone) {
			for (let gcol of e.group_cols) {
				let col = gcol.field.name
				let icon_id = id+'.sort_icon.'+col
				ps = ui.drag_or_hit(icon_id)
				if (ps) {
					hit_zone = 'sort_icon'
					hit_gcol = col
					ui.set_cursor('pointer')
					if (ps.drag)
						e.set_order_by_dir(gcol.field, 'toggle', shift, {input: e})
					break
				}
				// hit group column
				let col_id = id+'.gcol.'+col
				ui.state(col_id)
				ps = ui.drag_or_hit(col_id)
				if (ps) {
					hit_zone = 'gcol'
					hit_gcol = col
					if (ui.dblclicked(col_id))
						e.ungroup_col(gcol.field, null, {input: e})
					break
				}
			}
		}

		if (drag_op == 'col_group')
			hit_gcol = e.visible_fields[hit_vfi].name

		// move group-bar column OR drag header column over the group-bar
		if (hit_zone == 'gcol' || drag_op == 'col_group') {

			let gcol_move_start = hit_zone == 'gcol' && ps.moved
				&& !ps.mover && !ps.drop
			let start = gcol_move_start || col_group_start
			let mover

			if (start) {

				gcol_mover = {}
				mover = gcol_mover
				ps.mover = gcol_mover

				mover.gcols = e.group_cols.slice()

				if (gcol_move_start) {

					mover.col_def = mover.gcols.find(gcol => gcol.field.name == hit_gcol)

					let x = mover.col_def.group_i * (gcol_w + 1)
					let y = mover.col_def.group_level * sp2
					mover.x0 = x
					mover.y0 = y

				} else if (col_group_start) {

					let field = e.all_fields_map[hit_gcol]
					let last_gcol = e.group_cols.at(-1)
					mover.col_def = {
						field: field,
						col_expr: hit_gcol,
						group_level: last_gcol ? last_gcol.group_level + 1 : 0,
						group_i: mover.gcols.length,
					}
					mover.gcols.push(mover.col_def)

					let hs = ui.state(id+'.header')
					let hx = hs.x
					let hy = hs.y
					let group_bar_was_visible = !(e.group_bar_visible == 'auto' && !e.group_cols.length)
					mover.x0 = field._x - sp2
					mover.y0 = group_bar_was_visible ? group_bar_h() : 0

				}

				// compute the allowed level ranges that the dragged column is
				// allowed to move vertically in each horizontal position that
				// it finds itself in (since it can move in both directions).
				// these ranges remain fixed while the col is moving.
				mover.levels = []
				mover.min_levels = []
				mover.max_levels = []
				let last_level = 0
				let i = 0
				for (let gcol of mover.gcols) {
					let level = gcol.group_level
					mover.levels    [i] = level
					mover.min_levels[i] = level
					mover.max_levels[i] = level
					if (level != last_level) {
						mover.min_levels[i]--
						if (i > 0)
							mover.max_levels[i-1]++
					} else if (i > 0 && i == mover.gcols.length-1) {
						mover.max_levels[i]++
					}
					last_level = level
					i++
				}

			} else {
				gcol_mover = ps.mover
				mover = gcol_mover
			}

			if (mover) {

				// drag column over the group-by header or over the grid's column header.
				let mx = mover.x0 + ps.dx
				let last_vi = mover.gcols.length - 1
				let vi = clamp(round(mx / (gcol_w + gcol_gap)), 0, last_vi)
				let level = mover.levels[vi]
				let min_level = mover.min_levels[vi]
				let max_level = mover.max_levels[vi]
				let my = mover.y0 + ps.dy
				level = clamp(round(my / sp2), min_level, max_level)
				let min_y = min_level * sp2 - ui.sp4()
				let max_y = max_level * sp2 + ui.sp4()
				let min_x = (-0.5) * (gcol_w + gcol_gap)
				let max_x = 1/0
				mover.drop_level = null
				mover.drop_pos = null
				if (
					my >= min_y && my <= max_y &&
					mx >= min_x && mx <= max_x &&
					ui.hovers(id+'.group_bar')
				) { // move
					mover.drop_level = level
					mover.vi = vi // visual index of the dragged column
				} else {
					mover.vi = last_vi // visual index of the dragged column
					if (drag_op != 'col_group') { // put back in grid
						if (ui.hovers(id+'.header')) {
							let hx = ui.state(id+'.header').x
							for (let field of e.visible_fields) {
								let x = field._x + hx
								let w = field._w
								let d = w / 2
								let is_last = field.vfi == e.visible_fields.length-1
								if (ui.mx >= x && ui.mx <= x + d && !field.is_group_field) {
									mover.drop_pos = field.vfi
									break
								} else if (ui.mx >= x + w - d && (is_last || ui.mx <= x + w)) {
									mover.drop_pos = field.vfi+1
									break
								}
							}
						}
					}
				}

				if (ps.drop) {

					if (mover.drop_level != null) { // move it between other group columns

						// create a temp array with the dragged column moved to its new position.
						let a = []
						for (let gcol of mover.gcols) {
							let vi = gcol_vi(mover, gcol)
							let level = gcol == mover.col_def ? mover.drop_level : mover.levels[vi]
							a.push({col_expr: gcol.col_expr, group_level: level})
						}
						array_move(a, mover.col_def.group_i, 1, mover.vi)
						e.set_group_cols(a, {input: e})

					} else if (mover.drop_pos != null) { // put it back in grid

						e.ungroup_col(mover.col_def.field,
							e.visible_fields[mover.drop_pos], {input: e})

					}

					// reset drag state but preserve hover state
					gcol_mover = null
					drag_op = null

				}

			}

		}
	}

	function build_group_bar() {
		if (horiz && (
			e.group_bar_visible == 'always'
			|| e.group_bar_visible == 'auto' && e.group_cols.length
			|| drag_op == 'col_group'
		)) {

			ui.min_h(group_bar_h())
			let group_bar_i = ui.sb(id+'.group_bar', 0, 'hide', 'hide', 's', 't')
				ui.bb('bg2', null, 'b', 'light')

				let mover = gcol_mover
				let can_group = !mover || e.can_set_group_cols(mover.gcols)

				for (let gcol of mover?.gcols ?? e.group_cols) {

					let col = gcol.field.name
					let x = gcol.group_i * (gcol_w + 1)
					let y = gcol.group_level * sp2
					let w = gcol_w
					let h = gcol_h

					if (mover) {
						let vi = gcol_vi(mover, gcol)
						let level = col == hit_gcol ? mover.drop_level : mover.levels[vi]
						x = vi * (gcol_w + gcol_gap)
						y = level * sp2
						if (col == hit_gcol) {
							if (mover.drop_level == null) {
								// dragging outside the columns area
								x = mover.x0 + ps.dx
								y = mover.y0 + ps.dy
							} else {
								if (can_group) {
									let place_x = vi * (w + 1)
									ui.m(sp2 + place_x - 1, sp2 + y - 1, 0, 0)
									ui.min_wh(w + 2, h + 2)
									ui.stack('', 0, 'l', 't')
										ui.border(1, 'marker', null, 0, 'dashes')
									ui.end_stack()
								}
								x = mover.x0 + ps.dx
								y = mover.y0 + ps.dy
							}
						}
					}

					let moving = mover && col == hit_gcol
					if (moving) {
						ui.popup(id+'.moving_gcol_popup', 'drag', group_bar_i, 'il', '[')
						ui.nohit()
					}

					let col_id = id+'.gcol.'+col
					let field = gcol.field
					ui.m(sp2 + x, sp2 + y, 0, 0)
					ui.min_wh(w, h)
					ui.stack(col_id, 1, 'l', 't', false, true)
						let bgs = hit_gcol == col && (
							!ps.dragging || ps.drop ? 'hover'
							: hit_zone != 'sort_icon' ? 'active' : 'hover'
							) || null
						ui.bb(moving ? 'smoke' : 'bg1', bgs, 1, 'intense')
						ui.p(sp2, ui.sp075())
						ui.h(1, sp1, 's', 'c')

							let dir = sort_icon(field)
							let label_w = w - 2 * sp2
							if (field.icon)
								label_w -= sp1
							if (dir)
								label_w -= font_size + sp1
							build_header_label(field, 'l', max(0, label_w))
							if (dir) {
								ui.color('label')
								ui.icon(id+'.sort_icon.'+col, dir, 0)
							}
						ui.end_h()
					ui.end_stack()

					if (moving)
						ui.end_popup()

				}

				if (!can_group) {
					ui.m(sp2)
					ui.color('error-text')
					ui.text('', S('group_pending_changes',
						'Save or discard pending changes before grouping'),
						0, 'l', 'c')
				}

			ui.end_sb()

		}
	}

	/// filter bar ------------------------------------------------------------

	function filter_box_id(field) {
		return id+'.filter.'+field.name
	}

	function update_filter_bar() {
		let filter_focused_field = null
		if (e.filter_bar_visible && e.can_filter())
			for (let field of e.visible_fields) {
				let filter_text = ui.interaction_value(filter_box_id(field))
				if (filter_text !== undefined)
					e.set_col_filter(field.fi, filter_text)
				if (ui.focused(filter_box_id(field)))
					filter_focused_field = field
			}
		if (filter_focused_field != filter_help_field || ui.click)
			filter_help_field = null
		if (filter_focused_field && ui.keydown('f1')) {
			filter_help_field = filter_help_field ? null : filter_focused_field
			ui.capture_keys()
		} else if (filter_help_field && ui.keydown('escape')) {
			filter_help_field = null
			ui.capture_keys()
		}
	}

	function build_filter_cell(field) {
		if (horiz) {
			ui.m(field._x, 0, 0, 0)
			ui.min_w(field._w)
		} else {
			ui.m(0, field._y, 0, 0)
			ui.min_wh(header_w, field._h)
		}
		let cell_i = ui.stack('', 0, 'l', 't')
			if (field == filter_help_field)
				build_help(id+'.filter', cell_i,
					field.filter_field.is_number_filter
						? number_filter_help_lines : text_filter_help_lines)
			let input_id = filter_box_id(field)
			let filter_field = field.filter_field
			let focused = ui.focused(input_id)
			let state = focused ? 'focused' : null
			ui.bb(focused ? 'input' : 'bg0', state, 0, 'faint')
			ui.ph(ui.em(0.5))
			filter_field.build_input(input_id, field.filter,
				{min_w: 0, min_h: cell_h, no_box: true},
				filter_field.control)
			if (ui.state_of(input_id, 'validation').failed && ui.focused(input_id)) {
				ui.error_popup(input_id+'.error', cell_i)
					ui.error_label(input_id, 'all_errors')
				ui.end_popup()
			}
		ui.end_stack()
	}

	function build_filter_bar(header_overflow) {
		if (e.filter_bar_visible && e.can_filter()) {
			if (horiz)
				ui.scrollbox(id+'.filter_bar', 0,
					header_overflow, 'contain',
					null, null, null, null, id+'.cells_scrollbox')
			else
				ui.scrollbox(id+'.filter_bar', 0,
					'contain', header_overflow,
					null, null, null, null, null, id+'.cells_scrollbox')

				ui.stack('')
					for (let field of e.visible_fields)
						build_filter_cell(field)
				ui.end_stack()

			ui.end_scrollbox()
		}
	}

	/// parameter bar ---------------------------------------------------------

	function has_param_inputs() {
		for (let field of e.param_bar_fields)
			if (!e.param_sources[field.name])
				return true
		return false
	}

	function build_master_toggles() {
		let frozen_vals = ui.saved_state[e.id+'.frozen_params'] ?? empty_obj
		for (let param in e.master_domains) {
			if (param in frozen_vals)
				continue
			let def = e.params[param]
			ui.master_toggle(id, param, null, def.auto_bind, def.label ?? param,
				e.master_domains[param])
		}
	}

	// param bar: the master toggles outside a dock tab, an input for each
	// param that no binding fills, and a reload button that applies the
	// values typed in the inputs.
	function build_param_bar(has_inputs, has_master_toggles) {
		ui.begin_master_toggle_bar(false)
			if (has_master_toggles)
				build_master_toggles()
			let has_invalid = false // a param input holds an invalid value
			for (let field of e.param_bar_fields) {
				let name = field.name
				if (e.param_sources[name])
					continue
				let param_id = id+'.param.'+name
				if (!(name in param_bar_vals))
					param_bar_vals[name] = e.param_bar_val(name)
				if (ui.field_input(param_id, param_bar_vals[name],
						{field: field, label_pos: 'left'}, 0, 'l') === undefined)
					has_invalid = true
				// user's value this pass, or nothing
				let v = ui.interaction_value(param_id)
				if (v !== undefined)
					param_bar_vals[name] = v
			}
			if (has_inputs)
				if (ui.button(id+'.param_reload', 'reload', null, null,
						null, null, null, has_invalid))
					e.set_param_bar_vals(param_bar_vals)
		ui.end_master_toggle_bar(false)
	}

	/// cells -----------------------------------------------------------------

	function quicksearch_fi() {
		return e.focused_fi
			?? (e.quicksearch_col != null
				? e.all_fields_map[e.quicksearch_col] : e.name_field)?.fi
			?? null
	}

	function field_has_indent(field) {
		return field == e.tree_field
	}

	function indent_offset(indent) {
		return floor(font_size * 1.5 + indent_w * indent)
	}

	let cell_rect
	{
	let r = [0, 0, 0, 0]
	// a null vri or vfi gives no position and size along that axis.
	cell_rect = function(vri, vfi) {
		let field = e.visible_fields[vfi]
		let x, y, w, h
		if (horiz) {
			x = field?._x
			y = vri != null ? vri * cell_h : null
			w = field?._w
			h = cell_h
		} else {
			x = vri != null ? vri * row_w : null
			y = field?._y
			w = row_w
			h = field?._h
		}
		r[0] = x
		r[1] = y
		r[2] = w
		r[3] = h
		return r
	}
	}

	function has_fill_handle() {
		return focused && !e.editing && !e.is_picker && e.sel_rect() != null
	}

	// -> the only visible file field, or null. files dropped on the empty
	// space or pasted with no focused cell go into it, in new rows.
	function single_file_field() {
		if (e.is_picker || e.is_grouped || !(e.can_add_rows && e.rowset_can_add_rows))
			return null
		let file_field = null
		for (let field of e.visible_fields) {
			if (!field.is_file)
				continue
			if (file_field)
				return null
			file_field = field
		}
		return file_field
	}

	// -> [ri, field, accepted_files] for the files dragged over or dropped at
	// the mouse: the hit file cell, or no row and single_file_field() on the
	// empty space. -> nothing when no field there takes any of the files.
	function files_target(files) {
		let ri = null
		let field
		if (hit_zone == 'cell') {
			if (e.is_picker)
				return
			ri = e.visible_ris[hit_vri]
			field = e.visible_fields[hit_vfi]
			if (!field.is_file)
				return
		} else if (ui.hit(id+'.cells_scrollbox')) {
			field = single_file_field()
			if (!field)
				return
		} else {
			return
		}
		let accepted_files = field.accepted_files(files)
		if (!accepted_files.length)
			return
		return [ri, field, accepted_files]
	}

	function cell_state(ri, field, vri, build_stage) {
		let fi = field.fi
		let input_val = e.cell_input_val(ri, fi)

		let grid_focused = focused
		let row_focused = e.focused_ri == ri
		let field_focused = e.focused_fi == fi
		let cell_focused = row_focused && (!e.cell_select_mode || field_focused)
		let disabled = !e.can_focus_cell(ri, fi)
		let is_new = e.is_new(ri)
		let cell_invalid = e.cell_has_errors(ri, fi) || !!e.row_errors[ri]
		let modified = e.is_cell_modified(ri, fi)
		let is_null = input_val == null
		let is_empty = input_val === ''
		let selected = e.is_cell_selected(ri, fi)
		let editing = edit_ri == ri && edit_field == field
		let readonly = !e.can_change_val(ri, fi)

		let bg, bgs

		if (build_stage == 'col_move' || build_stage == 'row_move')
			bg = 'bg2'
		else if (build_stage == 'col_group')
			bg = 'bg0'
		if (editing) {
			bg = 'input'
			bgs = 'focused'
		} else if (cell_focused) {
			bg = 'item'
			if (selected)
				bgs = grid_focused
					? 'item-focused item-selected focused'
					: 'item-focused item-selected'
			else
				bgs = grid_focused
					? 'item-focused focused'
					: 'item-selected'
		} else if (selected) {
			bg = 'item'
			bgs = grid_focused ? 'item-selected focused' : 'item-selected'
			if (grid_focused && readonly)
				bgs = 'item-selected focused readonly'
		} else if (row_focused) {
			bg = 'row'
			bgs = grid_focused ? 'item-focused focused' : 'item-focused'
			if (readonly)
				bgs = grid_focused
					? 'item-focused focused readonly'
					: 'item-focused readonly'
		}
		if (!bg) {
			if (e.is_group_row(ri))
				bg = null
			else if ((vri & 1) == 0)
				bg = 'alt'
			else
				bg = 'bg'
			if (bg && readonly)
				bgs = 'readonly'
		}

		let fg
		if (build_stage == 'col_group')
			fg = 'faint'
		else if (cell_invalid)
			fg = 'error-text'
		else if (is_null || is_empty || disabled)
			fg = 'label'
		else if (field.text_color)
			fg = field.text_color(e, ri, input_val)
		else
			fg = 'text'

		CS.input_val = input_val
		CS.bg = bg
		CS.bgs = bgs
		CS.dot_state = field.is_group_field ? null // holds no row data
			: cell_invalid ? 'item-error'
			: is_new ? (modified ? 'new modified' : 'new')
			: modified ? 'modified' : null
		CS.fg = fg
		CS.editing = editing
		CS.is_null = is_null
		CS.is_empty = is_empty
		CS.row_focused = row_focused
		CS.field_focused = field_focused
		CS.cell_focused = cell_focused
		return CS
	}

	function build_cell_at(a, ri, field, vri, vfi, x, y, w, h, build_stage) {

		let cs = cell_state(ri, field, vri, build_stage)
		let input_val = cs.input_val
		let bg = cs.bg, bgs = cs.bgs, fg = cs.fg, editing = cs.editing
		let dot_state = cs.dot_state
		let row_focused = cs.row_focused
		let field_focused = cs.field_focused

		let hovering = hit_zone == 'cell' && hit_vri == vri && hit_vfi == vfi
		let align = e.field_align(field)
		// the editor's picker can have focus while the grid doesn't.
		let full_width = !build_stage
			&& ((row_focused && field_focused
				&& (focused || is_editor_focused())) || hovering)
			&& (align == 'left' || !field_has_indent(field))

		let indent_x = 0
		let collapsed
		let has_children
		if (field_has_indent(field)) {
			indent_x = indent_offset(e.depth[ri])
			has_children = e.has_children(ri)
			if (has_children)
				collapsed = e.is_collapsed(ri)
			let s = row_move_state
			if (s) {
				// show minus sign on adopting parent.
				if (ri == s.hit_parent_ri && collapsed == null)
					collapsed = false

				// shift indent on moving rows so it gets under the adopting parent.
				if (build_stage == 'row_move')
					indent_x += s.hit_indent_x - s.indent_x
			}
		}

		let sp2 = ui.sp2()
		let cell_pad = field.no_cell_pad ? 0 : sp2 // left and right padding
		let pad_l = cell_pad + indent_x
		let pad_r = cell_pad

		ui.m(x, y, 0, 0)
		ui.min_wh(w, h)
		let cell_i = ui.stack('', 0, 'l', 't', false, full_width)
			if (full_width) {
				ui.min_wh(w, h)
				ui.stack('', 0, align, 't')
			}
			ui.bb(bg, bgs,
				build_stage == 'col_move' ? (horiz ? 'lrb' : 'tb') : 'b', 'light')
			if (help_open && !build_stage && row_focused && field_focused)
				build_help(id, cell_i,
					horiz ? horiz_help_lines : vertical_help_lines)

			if (has_children) {
				ui.p(indent_x - sp2, 0, sp2, 0)
				ui.color(fg)
				ui.icon('', collapsed ? 'square-plus' : 'square-minus-2')
			}

			if (!editing || build_stage || !field.has_editor) {
				ui.p(pad_l, 0, pad_r, 0)
				if (row_focused && e.quicksearch_text
					&& field.fi == quicksearch_fi())
					ui.mark_text(0, e.quicksearch_text.length)
				build_opt.fg = fg
				build_opt.align = align
				build_opt.full_width = full_width
				build_opt.readonly = !e.can_change_val(ri, field.fi)
				let agg = e.is_group_row(ri) ? e.col_agg(field) : null
				if (field.is_group_field && e.is_group_row(ri)) {
					build_opt.readonly = true
					build_opt.full_width = true
					ui.h(0, 0, align, 's')
						e.build_group_label(ri, e.depth[ri], build_opt)
					ui.end_h()
				} else if (agg) {
					field.build_text(agg_text(agg, field, input_val), build_opt)
				} else {
					e.build_val(ri, field, input_val, build_opt)
				}
				ui.p(0) // build_val() builds nothing for a value with no text!
			}

			if (editing && !build_stage && field.has_editor) {
				ui.focus_group(true, null, editor_id)
				ui.p(pad_l, 0, pad_r, 0)
				editor_opt.min_w = w - pad_l - pad_r
				editor_opt.text_align = align
				editor_opt.open = want_dropdown_open
				field.build_input(editor_id, input_val ?? null,
					editor_opt, field.control)
				editor_text_id = ui.state_of(editor_id, 'text_id') ?? null
				want_dropdown_open = false
				if (want_editor_focus) {
					if (editor_text_id)
						ui.select_text(editor_text_id, e.edit_sel_i, e.edit_sel_len)
					if (!ui.dropdown_opened(editor_id))
						ui.focus(editor_text_id ?? editor_id, true)
					want_editor_focus = false
				}
				ui.end_focus_group()
			}

			ui.p(0)
			if (dot_state)
				ui.grid_cell_dot(dot_state)
			if (full_width)
				ui.end_stack()
			if (
				!build_stage && (focused || is_editor_focused())
				&& row_focused && field_focused
			) {
				let cell_errors = e.cell_errors[field.fi]?.[ri]
				let row_errors = e.row_errors[ri]
				if (cell_errors || row_errors) {
					ui.error_popup(id+'.error', cell_i, editor_id)
						if (cell_errors)
							ui.error_label(null, 'all_errors', 0, null, null, cell_errors)
						if (row_errors)
							ui.error_label(null, 'all_errors', 0, null, null, row_errors)
					ui.end_popup()
				}
			}
		ui.end_stack()

	}

	function build_cell(a, vri, vfi, build_stage) {
		let [x, y, w, h] = cell_rect(vri, vfi)
		let ri    = e.visible_ris[vri]
		let field = e.visible_fields[vfi]
		build_cell_at(a, ri, field, vri, vfi, x, y, w, h, build_stage)
	}

	// a 1px line through the middle of a row.
	function build_row_strike_line(x, y, w, h) {
		if (horiz) {
			ui.m(x, y + floor(h / 2), 0, 0)
			ui.min_wh(w, 1)
		} else {
			ui.m(x + floor(w / 2), y, 0, 0)
			ui.min_wh(1, h)
		}
		ui.stack('', 0, 'l', 't')
			ui.bb('text')
		ui.end_stack()
	}

	function build_dashed_rect(x, y, w, h) {
		ui.m(x, y, 0, 0)
		ui.min_wh(w, h)
		ui.stack('', 0, 'l', 't')
			ui.border(1, 'marker', null, 0, 'dashes')
		ui.end_stack()
	}

	// shift: offset of the rows along the row axis, in pixels.
	function build_cells_range(a, x0, y0, ris, vri1, vri2, vfi1, vfi2,
		build_stage, shift = 0
	) {

		let hit_cell, foc_cell, foc_vri, foc_vfi

		if (!build_stage) {

			foc_vri = e.focused_vri()
			foc_vfi = e.focused_vfi()

			hit_cell = hit_zone == 'cell'
				&& hit_vri >= vri1 && hit_vri <= vri2
				&& hit_vfi >= vfi1 && hit_vfi <= vfi2

			foc_cell = foc_vri != null && foc_vfi != null

			// when foc_cell and hit_cell are the same, don't build them twice.
			if (foc_cell && hit_cell && hit_vri == foc_vri && hit_vfi == foc_vfi)
				foc_cell = null

			// field index for highlighting the quicksearch text, or null
			let qs_fi = e.quicksearch_text ? quicksearch_fi() : null

			for (let vfi = vfi1; vfi < vfi2; vfi++) {
				let field = e.visible_fields[vfi]
				if (field._fast_build == null)
					field._fast_build = field.build == ui.all_field_types.build
						&& !field.lookup_nav && !field.null_lookup_col
				field._fast_now = ui.GRID_FAST_PATH
					&& field._fast_build
					&& !field_has_indent(field)
					&& vfi != hit_vfi
					&& vfi != foc_vfi
					&& field.fi != qs_fi
			}
		}

		let skip_moving_col = drag_op == 'col_move' && build_stage == 'col'

		for (let vri = vri1; vri < vri2; vri++) {

			let ri = ris[vri]

			let rx, ry, rw, rh
			if (horiz) {
				rx = x0
				ry = vri * cell_h + shift
				rw = cells_w
				rh = cell_h
			} else {
				rx = vri * row_w + shift
				ry = y0
				rw = row_w
				rh = cells_h
			}

			let row_is_foc = foc_cell && foc_vri == vri
			let row_is_hit = hit_cell && hit_vri == vri

			for (let vfi = vfi1; vfi < vfi2; vfi++) {
				if (skip_moving_col && hit_vfi == vfi)
					continue
				if (row_is_hit && hit_vfi == vfi)
					continue
				if (row_is_foc && foc_vfi == vfi)
					continue

				let field = e.visible_fields[vfi]

				if (!build_stage && field._fast_now)
					continue

				let x = horiz ? field._x : rx
				let y = horiz ? ry : field._y
				let w = horiz ? field._w : rw
				let h = horiz ? cell_h : field._h

				build_cell_at(a, ri, field, vri, vfi, x, y, w, h, build_stage)
			}

		}

		if (!build_stage) {
			let m = ui.measure_text('M')
			let text_h = ceil(m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)
			for (let vfi = vfi1; vfi < vfi2; vfi++) {
				let field = e.visible_fields[vfi]
				if (!field._fast_now)
					continue
				let align = field.align || 'left'
				let h = horiz ? cell_h : field._h
				let baseline = max(0, round((h - text_h) / 2))
					+ round(m.fontBoundingBoxAscent)
				let agg = e.col_agg(field) // aggregate shown in group rows, or null
				let cmd_i = horiz
					? ui.fast_grid_cells(field._x, vri1 * cell_h, field._w, cell_h,
						0, cell_h, sp2, align, baseline, vri2 - vri1)
					: ui.fast_grid_cells(vri1 * row_w, field._y, row_w, field._h,
						row_w, 0, sp2, align, baseline, vri2 - vri1)
				for (let vri = vri1; vri < vri2; vri++) {
					let ri = ris[vri]
					let cs = cell_state(ri, field, vri, build_stage)
					let fg = cs.fg
					let text
					if (agg && e.is_group_row(ri)) {
						text = agg_text(agg, field, cs.input_val)
					} else if (cs.is_null) {
						text = field.null_text ?? ''
					} else if (cs.is_empty) {
						text = field.empty_text ?? ''
					} else {
						text = field.to_text(cs.input_val)
					}
					ui.cmd_add_arg(cs.bg)
					ui.cmd_add_arg(cs.bgs)
					ui.cmd_add_arg(fg)
					ui.cmd_add_arg(text)
					ui.cmd_add_arg(cs.dot_state)
				}
				ui.cmd_end(cmd_i)
			}
		}

		if (foc_cell
			&& foc_vri >= vri1 && foc_vri < vri2
			&& foc_vfi >= vfi1 && foc_vfi <= vfi2
		) {
			build_cell(a, foc_vri, foc_vfi, build_stage)
		}

		// hit_cell can overlap foc_cell, so we build it after it.
		if (hit_cell
			&& hit_vri >= vri1 && hit_vri < vri2
			&& hit_vfi >= vfi1 && hit_vfi <= vfi2
		) {
			build_cell(a, hit_vri, hit_vfi, build_stage)
		}

		// strike rows marked for deletion after all their cells, so that no
		// cell background covers the line.
		for (let vri = vri1; vri < vri2; vri++) {
			if (!e.is_removed(ris[vri]))
				continue
			if (horiz)
				build_row_strike_line(x0, vri * cell_h + shift, cells_w, cell_h)
			else
				build_row_strike_line(vri * row_w + shift, y0, row_w, cells_h)
		}

		// fill handle and the outline of the cells that the drag fills,
		// over all cells.
		if (!build_stage && has_fill_handle()) {
			let [vri1, vri2, vfi1, vfi2] = e.sel_rect()
			let [x1, y1] = cell_rect(vri1, vfi1)
			if (hit_zone == 'fill_handle' && hit_vri != null) {
				let [x2, y2, w2, h2] = cell_rect(hit_vri, vfi2)
				build_dashed_rect(x1, y1, x2 + w2 - x1, y2 + h2 - y1)
			}
			let [x, y, w, h] = cell_rect(vri2, vfi2)
			let fh_w = round(fill_handle_w * devicePixelRatio)
			// the hit box is twice the square, to make the square easier to hit.
			ui.m(x + w - fh_w, y + h - fh_w, 0, 0)
			ui.min_wh(2 * fh_w, 2 * fh_w)
			ui.stack(id+'.fill_handle', 0, 'l', 't')
				ui.min_wh(fh_w, fh_w)
				ui.stack('', 0, 'c', 'c')
					ui.bb('toggle', 'item-selected', 1, 'light')
				ui.end_stack()
			ui.end_stack()
		}

		// outline of the cells that get the files dragged over the grid.
		let drag_target = !build_stage && ui.dragging_files
			? files_target(ui.dragging_files) : null
		if (drag_target) {
			let [ri, field, files] = drag_target
			let [file_ris, at_ri, insert_n] = e.upload_ris(ri, field.fi, files.length)
			for (let file_ri of file_ris) {
				let vri = e.visible_i[file_ri]
				if (vri < vri1 || vri >= vri2)
					continue
				let [x, y, w, h] = cell_rect(vri, field.vfi)
				build_dashed_rect(x, y, w, h)
			}
			// new rows are outlined only when they go after the last row: with
			// no at_ri, or after at_ri's parent ending at the last row.
			let is_at_end = insert_n
				&& (at_ri == null || e.last_vri_in_parent(at_ri) == e.visible_n - 1)
			if (is_at_end) {
				let [x, y, w, h] = cell_rect(e.visible_n, field.vfi)
				if (horiz)
					build_dashed_rect(x, y, w, h * insert_n)
				else
					build_dashed_rect(x, y, w * insert_n, h)
			}
		}

	}

	// build the rows r1..r2-1 shifted by shift pixels along the row axis,
	// only those that show in the rows in view, vri1..vri2-1.
	function build_shifted_rows(a, x, y, r1, r2, shift,
		vri1, vri2, vfi1, vfi2, build_stage
	) {
		let size = horiz ? cell_h : row_w
		r1 = max(r1, vri1 - ceil(shift / size))
		r2 = min(r2, vri2 - floor(shift / size))
		if (!(r1 < r2)) return
		build_cells_range(a, x, y, e.visible_ris,
			r1, r2, vfi1, vfi2, build_stage, shift)
	}

	function on_cellview_frame(a, _i, x, y, w, h, vx, vy, vw, vh) {

		if (viewport_w != vw) {
			viewport_w = vw
			if (horiz && e.stretch_cols)
				ui.rebuild('grid_viewport_width_changed')
		}

		let sx = vx - x
		let sy = vy - y

		// find the visible row range

		let rn // number of rows fully or partially in the viewport.
		let vri1, vri2 // visible row range.
		if (horiz) {
			page_row_count = floor(vh / cell_h)
			vri1 = floor(sy / cell_h)
		} else {
			page_row_count = floor(vw / row_w)
			vri1 = floor(sx / row_w)
		}
		rn = page_row_count + 2 // 2 is right, think it!
		vri2 = vri1 + rn
		vri1 = max(0, min(vri1, e.visible_n - 1))
		vri2 = max(0, min(vri2, e.visible_n))

		// find the visible field range

		let vfi1, vfi2 // visible field range.
		if (horiz) {
			for (let field of e.visible_fields) {
				let fx = field._x + x
				let fw = field._w
				if (vfi1 == null && fx + fw >= vx)
					vfi1 = field.vfi
				if (vfi2 == null && fx > vx + vw)
					vfi2 = field.vfi
			}
		} else {
			for (let field of e.visible_fields) {
				let fy = field._y + y
				if (vfi1 == null && fy + field._h >= vy)
					vfi1 = field.vfi
				if (vfi2 == null && fy > vy + vh)
					vfi2 = field.vfi
			}
		}
		vfi2 = vfi2 ?? e.visible_fields.length

		let bx = e.cell_border_v_width
		let by = e.cell_border_h_width

		// build cells

		// fixed: outlines past the last row must not grow the box, or they take
		// the hit from the empty space below the rows.
		ui.stack(id+'.cells', 1, 's', 's', false, true)
		ui.measure(id+'.cells')

		x = bx + sx
		y = by + sy

		if (drag_op == 'row_move') {
			// build fixed rows first and moving rows above them. The fixed rows
			// after the moving rows move up into their place, and the fixed rows
			// from the drop spot on move down to make room for them.
			let s = row_move_state
			let m1 = s.vri1
			let m2 = s.vri2
			let d = s.drop_i
			let k = m2 - m1 // number of moving rows
			let size = horiz ? cell_h : row_w
			let n = e.visible_n
			build_shifted_rows(a, x, y, 0, min(m1, d), 0,
				vri1, vri2, vfi1, vfi2, 'row')
			build_shifted_rows(a, x, y, d, m1, k * size,
				vri1, vri2, vfi1, vfi2, 'row')
			build_shifted_rows(a, x, y, m2, d + k, -k * size,
				vri1, vri2, vfi1, vfi2, 'row')
			build_shifted_rows(a, x, y, max(m2, d + k), n, 0,
				vri1, vri2, vfi1, vfi2, 'row')
			build_shifted_rows(a, x, y, m1, m2, s.edge - m1 * size,
				vri1, vri2, vfi1, vfi2, 'row_move')
		} else if (drag_op == 'col_move' || drag_op == 'col_group') {
			// build fixed cols first and moving cols above them.
			build_cells_range(a, x, y, e.visible_ris, vri1, vri2, vfi1, vfi2, 'col')
			build_cells_range(a, x, y, e.visible_ris, vri1, vri2,	hit_vfi, hit_vfi + 1, drag_op)
		} else {
			build_cells_range(a, x, y, e.visible_ris, vri1, vri2, vfi1, vfi2)
		}

		ui.end_stack()

	}

	/// update ----------------------------------------------------------------

	e.update = function(_, s) {

		s.picked = false
		s.clicked_ri = null // row of the cell clicked this pass
		s.interaction_value = undefined
		if (!e.ready)
			return
		let has_input = false

		/// keyboard state
		focused = ui.focused(id) || ui.focused(editor_text_id || editor_id)
		ui.capture_enter(id)
		ui.capture_escape(id)
		shift = ui.keypressed('shift')
		ctrl  = ui.keypressed('ctrl')

		let grid_cols =
			keydown(horiz ? 'arrowleft'  : 'arrowup'  ) && -1 ||
			keydown(horiz ? 'arrowright' : 'arrowdown') &&  1

		let grid_rows =
			keydown(horiz ? 'arrowup'   : 'arrowleft' ) && -1 ||
			keydown(horiz ? 'arrowdown' : 'arrowright') &&  1 ||
			(ctrl && (keydown('home') || keydown('pageup'  ))) && -1/0 ||
			(ctrl && (keydown('end' ) || keydown('pagedown'))) &&  1/0

		if ((grid_cols || grid_rows) && is_edit_built() && edit_field.has_editor) {
			let can_move = e.auto_jump_cells && !shift
			let caret_dir = horiz ? grid_cols : grid_rows
			if (can_move && caret_dir)
				can_move = ctrl && caret_at_edge(caret_dir)
			if (!can_move) {
				grid_cols = null
				grid_rows = null
			}
		}
		let grid_enter = ctrl && keydown('enter')

		// capture arrows before a drodpown editor takes them to change cell value.
		if (grid_cols || grid_rows || grid_enter)
			ui.capture_keys()

		/// editor value

		if (is_edit_built()) {
			let value = ui.interaction_value(editor_id)
			if (value !== undefined)
				e.set_cell_val(edit_ri, edit_field.fi, value, {input: e})
			edit_field.update_nav_input(e, edit_ri, editor_id)
		}

		if (e.load_error || e.needs_reload) {
			e.exit_edit()
			e.row_form = null
			want_menu = false
			if (ui.menu_open(menu_id))
				ui.set_menu_open(menu_id, false)
			return
		}

		/// filter bar

		update_filter_bar()

		if (e.editing
				&& !ui.focused(editor_id)
				&& !ui.focus_inside(id+'.cells')
			)
			e.exit_edit()

		/// help and context menu

		if (ui.click)
			help_open = false
		update_menu()

		/// mouse input --------------------------------------------------------

		reset_mouse_state()

		update_header()

		if (hit_zone == 'col' && !ps.dragging) {
			let field = e.visible_fields[hit_vfi]
			ui.set_tooltip(field.info ?? field.label)
		}

		update_group_bar()

		if (hit_zone == 'gcol' && !ps.dragging) {
			let field = e.all_fields_map[hit_gcol]
			ui.set_tooltip(field.info ?? field.label)
		}

		if (drag_op == 'col_group')
			ui.set_cursor('grabbing')
		else if (drag_op == 'col_move')
			ui.set_cursor('grabbing')

		if (!hit_zone) {
			ps = ui.drag_or_hit(id+'.fill_handle')
			if (ps)
				hit_zone = 'fill_handle'
		}

		// check hover/drag on cell view

		if (!hit_zone) {
			ps = ui.drag_or_hit(id+'.cells')
			let is_cell_release = ps?.drop && !ps.zone // released, not a divider
			if (ps && (ps.drag || !ps.dragging || is_cell_release)) {
				let s = ui.state(id+'.cells')
				let x0 = s.x
				let y0 = s.y
				let divider_zone = null
				if (!horiz && !is_cell_release) {
					let header_x2 = ui.state(id+'.header').x + header_w
					if (ui.mx <= header_x2 + 5)
						divider_zone = 'header_divider'
					else if (abs(ui.mx - (x0 + row_w)) <= 5)
						divider_zone = 'row_divider'
				}
				ps.zone = divider_zone
				hit_zone = divider_zone
				let ri
				if (!hit_zone) {
					hit_vri = horiz
						? floor((ui.my - y0) / cell_h)
						: floor((ui.mx - x0) / row_w)
					if (hit_vri < e.visible_n)
						ri = e.visible_ris[hit_vri]
				}
				if (ri != null) {
					for (let vfi = 0; vfi < e.visible_fields.length; vfi++) {
						let [x1, y1, w, h] = cell_rect(hit_vri, vfi)
						let hit_dx = ui.mx - x1 - x0
						let hit_dy = ui.my - y1 - y0
						let is_hit = horiz
							? hit_dx >= 0 && hit_dx <= w
							: hit_dy >= 0 && hit_dy <= h
						if (is_hit) {
							let field = e.visible_fields[vfi]
							hit_zone = 'cell'
							hit_vfi = vfi
							hit_indent = false
							if (field_has_indent(field)) {
								if (e.has_children(ri)) {
									let indent_x = indent_offset(e.depth[ri])
									hit_indent = hit_dx <= indent_x + ui.sp2()
								}
							}
							break
						}
					}
				}
			} else if (ps?.dragging && ps.zone) {
				hit_zone = ps.zone
			}

			// cells dragged along the row axis: start moving the selected rows.
			let is_row_axis_drag = horiz
				? ps?.moved == 't' || ps?.moved == 'b'
				: ps?.moved == 'l' || ps?.moved == 'r'
			if (is_row_axis_drag && !ps.zone && !ps.op && !ps.drop && !ps.cancel) {
				ps.op = 'row_move'
				let reason = e.row_move_disabled_reason()
				ps.row_move = reason == null ? start_row_move() : null
				if (!ps.row_move) {
					ui.toast(reason ?? S('row_move_selection',
						'Select consecutive sibling rows to move them.'))
					ps.cancel = true
				}
			}
			if (ps?.row_move && !ps.cancel) {
				drag_op = 'row_move'
				row_move_state = ps.row_move
				update_row_move()
			}
		}

		update_menu_target()

		// column resize
		if (hit_zone == 'col_divider') {
			let field = e.visible_fields[hit_vfi]
			if (ps.drag)
				ps.w0 = e.get_col_w(field) * font_size
			if (ps.drop && e.save_col_w(field, get_col_w(field) / font_size))
				ui.rebuild('col_w_changed')
			ui.set_cursor('col-resize')
		} else if (hit_zone == 'header_divider') {
			if (ps.drag)
				ps.w0 = e.header_w * font_size
			if (ps.cancel)
				e.header_w = ps.w0 / font_size
			else if (ps.dragging)
				e.header_w = clamp_vertical_w(ps.w0 + ps.dx) / font_size
			if (ps.drop)
				ui.save_state(id, 'header_w', e.header_w)
			ui.set_cursor('col-resize')
		} else if (hit_zone == 'row_divider') {
			if (ps.drag)
				ps.w0 = e.row_w * font_size
			if (ps.cancel)
				e.row_w = ps.w0 / font_size
			else if (ps.dragging)
				e.row_w = clamp_vertical_w(ps.w0 + ps.dx) / font_size
			if (ps.drop)
				ui.save_state(id, 'row_w', e.row_w)
			ui.set_cursor('col-resize')
		} else if (hit_zone == 'fill_handle') {
			if (ps.dragging && !ps.cancel && has_fill_handle()) {
				let [, vri2, , vfi2] = e.sel_rect()
				let fill_vri = vri2 // last row to fill
				if (ps.moved) {
					let s = ui.state(id+'.cells')
					let mouse_vri = horiz
						? floor((ui.my - s.y) / cell_h)
						: floor((ui.mx - s.x) / row_w)
					fill_vri = clamp(mouse_vri, vri2, e.visible_n - 1)
					e.scroll_to_cell(fill_vri, vfi2)
				}
				if (ps.drop) {
					e.fill_cells(fill_vri, {input: e})
				} else {
					hit_vri = fill_vri
				}
			}
			ui.set_cursor('crosshair')
		}

		// put the files dropped on the grid into their file cells.
		let drop_target = ui.dropped_files ? files_target(ui.dropped_files) : null
		if (drop_target) {
			let [ri, field, files] = drop_target
			e.upload_files(ri, field.fi, files)
		}

		// a press on a row of a multi-row selection keeps the selection so that
		// the user can drag it. The click is done on release without a drag.
		if (hit_zone == 'cell' && ps.drag) {
			ps.is_click_deferred = !ctrl && !shift
				&& is_multi_row_selected(e.visible_ris[hit_vri])
		}
		let is_click = ps?.is_click_deferred
			? ps.drop && !ps.moved && !ps.cancel
			: ps?.drag
		if (hit_zone == 'cell' && is_click) {

			let ri = e.visible_ris[hit_vri]
			let field = e.visible_fields[hit_vfi]

			s.clicked_ri = ri
			clicked_indent = hit_indent

			let already_on_it =
				ri == e.focused_ri &&
				field.fi == e.focused_fi

			// a clickable cell acts on the click instead of opening an editor.
			let click = !hit_indent && !ctrl && !shift
				&& !(e.editing && field.has_editor && already_on_it)
				&& e.cell_clickable(ri, field.fi)

			if (!already_on_it)
				e.exit_edit()

			if (e.move_focus(ri, field.fi, 0, 0, {
				must_not_move_col: true,
				must_not_move_row: true,
				enter_edit: !hit_indent
					&& !ctrl && !shift && !click
					&& (e.enter_edit_on_click
						|| (e.enter_edit_on_click_focused && already_on_it)),
				focus_non_editable_if_not_found: true,
				sel_i: 0, sel_len: 1/0,
				select: hit_indent ? null
					: shift ? 'expand' : ctrl ? 'invert' : null,
				input: e,
			})) {
				has_input = true
				if (hit_indent)
					toggle_collapsed(ri)
				if (e.is_picker && !hit_indent)
					s.picked = true
				if (click)
					e.do_cell_click(ri, field.fi, {input: e})
			}

		}

		if (ui.dblclicked(id+'.cells') && hit_zone == 'cell'
			&& !clicked_indent && focused_field()?.has_editor)
			e.enter_edit()

		// fill down to the end of the last row's parent or group.
		if (ui.dblclicked(id+'.fill_handle') && has_fill_handle()) {
			let [, vri2] = e.sel_rect()
			let to_vri = e.last_vri_in_parent(e.visible_ris[vri2])
			e.fill_cells(to_vri, {input: e})
		}

		/// keyboard input -----------------------------------------------------

		if (ui.key_events.length || grid_cols || grid_rows || grid_enter)
			if ((function() {

		let ri = e.focused_ri
		let field = focused_field()
		let clickable_cell = ri != null && field && e.cell_clickable(ri, field.fi)
		let has_editor = is_edit_built() && edit_field.has_editor

		if (keydown('f1'))
			return false

		// same-row field navigation.
		if (grid_cols) {

			let all
			if (!horiz) {
				all = true
			} else if (is_edit_built()) {
				all = edit_text_selection()[1] == 1/0
			} else {
				all = ctrl
			}

			has_input = true
			if (e.focus_next_cell(grid_cols, {
				sel_i: all ? 0 : grid_cols > 0 ? 0 : -1,
				sel_len: all ? 1/0 : 0,
				select: shift ? 'expand' : null,
				enter_edit: ctrl,
				input: e,
			}))
				return false

		}

		let rows = grid_rows
		if      (keydown('pageup'  )) rows = -(ctrl ? 1/0 : page_row_count)
		else if (keydown('pagedown')) rows =  (ctrl ? 1/0 : page_row_count)
		else if (keydown('home'    )) rows = -1/0
		else if (keydown('end'     )) rows =  1/0
		let move_rows = rows
		if (rows) {
			if (grid_cols || grid_rows || !has_editor) {
				move_rows = true
			} else {
				move_rows = e.auto_jump_cells && !shift
				if (move_rows && !horiz)
					move_rows = ctrl && caret_at_edge(rows)
			}
		}

		// insert with the arrow down key on the last focusable row.
		if (move_rows && grid_rows == 1 && !shift) {
			if (e.is_last_row_focused()
				&& e.insert_rows([null], null, {input: e, focus_it: true}).length)
				return false
		}

		// remove last row with the arrow up key if not edited.
		if (move_rows && grid_rows == -1) {
			if (e.is_last_row_focused() && ri != null) {
				if (e.is_new(ri) && !e.is_row_edited(ri)) {
					let editing = e.editing
					e.remove_rows([ri], 'delete', {input: e, refocus: true})
					if (e.focused_ri != ri) {
						if (editing)
							e.enter_edit()
						return false
					}
				}
			}
		}

		// row navigation.
		if (move_rows) {

			let [sel_i, sel_len] = is_edit_built() && horiz
				? edit_text_selection() : [0, 1/0]

			has_input = true
			if (e.move_focus(true, true, rows, 0, {
				sel_i: sel_i,
				sel_len: sel_len,
				select: shift ? 'expand' : null,
				enter_edit: ctrl,
				input: e,
			}))
				return false

		}

		// F2: enter edit mode, or toggle the dropdown of the edit in progress
		if (keydown('f2')) {
			if (shift && !ctrl) {
				if (!e.is_picker)
					ui.open_row_form(e, id)
			} else if (is_edit_built())
				ui.set_dropdown_open(editor_id, !ui.dropdown_open(editor_id))
			else
				e.enter_edit({advance_on_exit: true})
			return false
		}

		// Enter: toggle edit mode, and navigate on exit
		if (grid_enter || keydown('enter')) {
			// with a single match, Enter does what it does without quicksearch.
			if (e.quicksearch_text) {
				let ri1 = e.quicksearch(e.quicksearch_text, quicksearch_fi(),
					shift ? -1 : 1)
				if (ri1 != ri) {
					has_input = true
					return false
				}
			}
			if (e.is_picker) {
				has_input = true
				s.picked = true
				return false
			} else if (!e.editing) {
				e.enter_edit({open_popup: !ctrl})
				return false
			} else {
				end_edit_like_enter(ctrl, shift ? -1 : 1)
				return false
			}
		}

		// Esc: close help, clear quick search, end the edit or remove the
		// focused row if it is new and has no edits.
		if (keydown('escape')) {
			if (help_open)
				return false // help_open is cleared below
			if (e.quicksearch_text) {
				e.quicksearch('')
				return false
			}
			if (e.editing && e.exit_edit_on_escape) {
				e.exit_edit()
				return false
			}
			if (!e.editing && !e.is_picker && ri != null
				&& e.is_new(ri) && !e.is_row_edited(ri)
				&& delete_rows([ri]))
				return false
		}

		// Shift+Insert: insert row. Insert, Ctrl+Insert: insert a copy of the row.
		if (keydown('insert')) {
			let vals = null // add an empty row

			if (!shift && ri != null) // copy the row without its primary key
				vals = e.copy_row_vals(ri)

			if (e.insert_rows([vals], ri, {input: e, focus_it: true}).length)
				return false
		}

		if (keydown('delete')) {

			if (e.is_picker) {
				s.interaction_value = null
				return false
			}

			// Shift+Delete: delete/undelete selected rows. Delete: set selected
			// cells to null.
			if (!ctrl && !e.editing) {
				if (shift) {
					if (e.undelete_selected_rows({input: e}))
						return false
					if (delete_rows(selected_ris()))
						return false
				} else {
					// rows emptied by this press are removed on the next press.
					let empty_ris = [] // selected rows with no values
					e.each_selected_row(ri => {
						if (is_empty_row(ri))
							empty_ris.push(ri)
					})
					e.set_null_selected_cells({input: e})
					if (empty_ris.length)
						delete_rows(empty_ris)
					return false
				}
			}

		}

		if (!has_editor && keydown(' ') && !e.quicksearch_text) {
			if (ri != null && (!e.cell_select_mode || field == e.tree_field))
				toggle_collapsed(ri, shift)
			else if (clickable_cell)
				e.do_cell_click(ri, field.fi, {input: e})
			return false
		}

		// Ctrl+A: select the focused row's siblings, or all cells if they are
		// selected already.
		if (!e.editing && ctrl && keydown('a')) {
			if (e.are_siblings_selected())
				e.select_all_cells()
			else
				e.select_sibling_cells()
			return false
		}

		if (!e.editing && !e.is_picker && keydown('ctrl z')) {
			e.revert_selected_cells({input: e, refocus: true})
			return false
		}

		if (!e.editing && keydown('backspace')) {
			if (e.quicksearch_text) {
				has_input = true
				e.quicksearch(e.quicksearch_text.slice(0, -1), quicksearch_fi())
			}
			return false
		}

		if (ctrl && keydown('s')) {
			e.exit_edit()
			e.save()
			return false
		}

		if (ctrl && keydown('r')) {
			e.reload()
			return false
		}

		if (!e.editing) {
			if (ctrl && keydown('x')) {
				return false
			} else if (!e.is_picker && keydown('paste')) {
				let fi = e.focused_ri != null ? e.focused_fi : single_file_field()?.fi
				e.paste_cells(ui.clipboard_text, ui.clipboard_data,
					ui.clipboard_files, e.focused_ri, fi)
				return false
			}
		}

		// printable chars search. while editing they belong to the editor.
		let typed = focused && !e.editing && ui.key_chars()
		if (typed) {
			has_input = true
			let qs_fi = quicksearch_fi()
			if (qs_fi != null)
				e.quicksearch(e.quicksearch_text + typed, qs_fi)
			return false
		}

		})() === false) { // if (ui.key_events.length) ...
			help_open = keydown('f1') && !help_open
			ui.capture_keys()
		}

		if (e.is_picker && has_input)
			s.interaction_value = e.focused_ri

		// disabled: the file open dialog of a file input unfocuses the window,
		// and exiting the edit would remove the input before the file is picked.
		//if (!ui.window_focused() || ui.window_focusing)
		//	e.exit_edit()

		// if editing with an editor:
		// - exit edit when a value is picked from the editor's dropdown, or
		// when the dropdown of an editor with no text box is closed.
		// - on advance_on_exit + advance_on_enter + pick, move to next cell.
		// the grid builds the editor later in this frame, so until then the
		// editor's state is that of the cell that the edit came from: the
		// grid must not read the editor on the frame that it moves the edit
		// to another cell.
		if (is_edit_built() && edit_field.has_editor) {
			if (ui.dropdown_picked(editor_id)) {
				let advance = e.advance_on_exit && e.advance_on_enter
				e.exit_edit()
				if (advance)
					advance_edit(false, 1)
			} else if (ui.dropdown_closed(editor_id) && !editor_text_id) {
				e.exit_edit()
			} else if (ui.dropdown_canceled(editor_id) && e.exit_edit_on_escape) {
				e.exit_edit()
			}
		}

		sync_editor()

		// readers see the changes made so far: rebuild only for later ones.
		sel_change_no = e.sel_change_no

	}

	/// build -----------------------------------------------------------------

	e.build = function(id, opt, fr, align, valign) {

		e.check_dependencies()
		if (e.modified_n > 0)
			ui.mark_tab_modified()

		if (!e.ready) {
			let errors = e.load_errors()
			let text = errors.length ? errors.join('\n')
				: S('loading', 'loading...')
			ui.stack(id, fr, align, valign)
				ui.v(0, ui.sp2(), 'c', 'c')
					ui.text('', text, 0, 'c', 'c', null, 'line')
					if (errors.length) {
						let reload_text = S('reload', 'Reload')
						if (ui.button(id+'.reload', 'reload', reload_text, 0, 'c'))
							e.reload()
					}
				ui.end_v()
			ui.end_stack()
			return
		}

		let value
		if (e.is_picker) {
			value = ui.set_value(id, ui.state(id), opt.value) // ri or null
			if (value != e.focused_ri)
				e.focus_cell(value, e.last_focused_fi)
		}

		// Check again because app code may start or end an edit after update().
		sync_editor()

		/// layout

		sp1 = ui.sp1()
		sp2 = ui.sp2()
		font_size = ui.em(1)
		indent_w = font_size * 1.2
		cell_h = ui.input_h()
		row_w    = clamp_vertical_w(e.row_w    * font_size) + 2 * sp2
		header_w = clamp_vertical_w(e.header_w * font_size) + 2 * sp2
		header_h = cell_h
		gcol_w = ui.em(6) // group-bar column width
		gcol_h = ui.line_h() + 2 * ui.sp075()
		gcol_gap = 1

		ui.focusable(id)

		/// field layout

		cells_w = 0
		cells_h = 0
		if (horiz) {
			for (let field of e.visible_fields) {
				let w = get_col_w(field)
				let cw = w + 2 * sp2
				field._w = cw
				cells_w += cw
			}
			if (e.stretch_cols && viewport_w > cells_w)
				stretch_columns()
			cells_w = 0
			let x = 0
			for (let field of e.visible_fields) {
				let x1 = x + field._w
				if (drag_op != 'col_move')
					field._x = cells_w
				field._w = round(x1) - cells_w
				cells_w += field._w
				x = x1
			}
			cells_h = e.visible_n * cell_h
		} else {
			for (let field of e.visible_fields) {
				if (drag_op != 'col_move')
					field._y = cells_h
				field._h = field.h != null ? round(field.h * font_size) : cell_h
				cells_h += field._h
			}
			cells_w = e.visible_n * row_w
		}

		/// scrolling

		if (focus_change_no != e.focus_change_no) {
			focus_change_no = e.focus_change_no
			e.scroll_to_cell(e.focused_vri(), e.focused_vfi())
			ui.rebuild('focused_cell_changed')
		}
		if (sel_change_no != e.sel_change_no) {
			sel_change_no = e.sel_change_no
			ui.rebuild('rows_changed')
		}
		// a null vri or vfi keeps the scroll along that axis.
		if (scroll_to_vri != null || scroll_to_vfi != null) {
			let vri = scroll_to_vri
			let vfi = scroll_to_vfi
			let has_row = vri == null || vri < e.visible_n
			let has_field = vfi == null || e.visible_fields[vfi]
			if (has_row && has_field) {
				let [x, y, w, h] = cell_rect(vri, vfi)
				ui.scroll_to_view_rect(id+'.cells_scrollbox', x, y, w, h)
			}
			scroll_to_vri = null
			scroll_to_vfi = null
		}

		/// grid ---------------------------------------------------------------

		let grid_i = ui.stack(id, fr, align, valign)
		let has_master_toggles = ui.has_master_toggles(e)
		if (ui.in_dock_tab() && has_master_toggles) {
			ui.begin_master_toggle_bar(true)
				build_master_toggles()
			ui.end_master_toggle_bar(true)
		}
		ui.v(1, 0, 's', 's')

			let has_inputs = has_param_inputs()
			let has_bar_toggles = !ui.in_dock_tab() && has_master_toggles
			if (has_inputs || has_bar_toggles)
				build_param_bar(has_inputs, has_bar_toggles)

		ui.hv(horiz ? 'v' : 'h', 1, 0, 's', 's')

			/// group bar

			build_group_bar()

			/// column header

			let header_overflow = e.auto_expand ? 'contain' : 'hide'
			build_header(header_overflow)

			/// filter bar

			build_filter_bar(header_overflow)

			// so that focus_inside() answers for a picker's own widgets.
			ui.focus_group(null, null, id+'.cells')

			/// cells frame

			let overflow = e.auto_expand ? 'contain' : 'auto'
			let resizer_id = id+'.resizer'
			let menu_target_i // box that the menu opened by key anchors to
			let want_menu_target = want_menu == 'keyboard'
				|| ui.menu_open(menu_id)
					&& ui.state_of(menu_id, 'open_by_key')
			ui.stack('', 1, 's', 's')
				ui.sb_max_wh(
					ui.state_of(resizer_id, 'w') ?? opt.max_w,
					ui.state_of(resizer_id, 'h') ?? opt.max_h)
				ui.scrollbox(id+'.cells_scrollbox', 1, overflow, overflow,
					's', 's')
					ui.min_wh(cells_w, cells_h)
					ui.frame(noop, on_cellview_frame, 0, 'l', 't')
					// WORKAROUND: a popup's target must be a box of the popup's
					// own recording, and the cells are built later, during
					// layout, in the frame's recording. So while the menu is
					// open by key, a second box is built here over the focused
					// cell or row for the menu to anchor to. See the TODO in
					// the POPUP section of ui.js.
					let foc_vri = e.focused_vri()
					let foc_vfi = e.focused_vfi()
					if (want_menu_target && foc_vri != null) {
						if (foc_vfi != null) {
							let [x, y, w, h] = cell_rect(foc_vri, foc_vfi)
							ui.m(x, y, 0, 0)
							ui.min_wh(w, h)
						} else if (horiz) {
							ui.m(0, foc_vri * cell_h, 0, 0)
							ui.min_wh(cells_w, cell_h)
						} else {
							ui.m(foc_vri * row_w, 0, 0, 0)
							ui.min_wh(row_w, cells_h)
						}
						menu_target_i = ui.stack('', 0, 'l', 't')
						ui.end_stack()
					}
				ui.end_scrollbox()
				// no focused row: the cells' top-left corner.
				if (want_menu_target && menu_target_i == null) {
					menu_target_i = ui.stack('', 0, 'l', 't')
					ui.end_stack()
				}
				if (opt.resizable)
					ui.resizer(resizer_id, null, opt.max_w, opt.max_h)
				// request progress bar over the top of the cells.
				let progress_p = e.request_progress()
				if (progress_p !== undefined) {
					let bar_fr = progress_p ?? .25 // size unknown: fixed width
					ui.min_h(4)
					ui.h(1, 0, 's', 't')
						ui.stack('', bar_fr)
							ui.bb('progress')
						ui.end_stack()
						ui.stack('', 1 - bar_fr)
						ui.end_stack()
					ui.end_h()
				}
				// message for an empty grid that takes files.
				let empty_file_field = !e.visible_n ? single_file_field() : null
				if (empty_file_field) {
					let msg = empty_file_field.type == 'image'
						? S('drag_images_here',
							'Drag images here or click here and paste them with Ctrl+V')
						: S('drag_files_here',
							'Drag files here or click here and paste them with Ctrl+V')
					ui.text_wrapped(id+'.empty_msg', msg, 0, 'sc', 'c')
					// files dropped on the message go to the empty space under it.
					ui.nohit(ui.last_i())
				}
			ui.end_stack()

			ui.end_focus_group()

			ui.menu(menu_id, menu_items, want_menu, null, null, menu_target_i)

		ui.end_hv()
		ui.end_v()

		/// smoke screen: a slow or failed request or rows that need a reload

		if (e.request_is_slow()) {
			ui.stack(id+'.slow_smoke', 1, 's', 's')
				ui.bb('smoke')
				ui.v(0, ui.sp2(), 'c', 'c')
					ui.text('', S('might_be_offline', 'I think we might be offline.'),
						0, 'c', 'c', null, 'line')
					if (ui.button(id+'.abort_request', 'wifi-off',
							S('cancel', 'Cancel'), 0, 'c'))
						e.abort_request()
				ui.end_v()
			ui.end_stack()
		} else if (e.load_error || e.needs_reload) {
			let smoke_id = id+'.smoke'
			if (ui.clicked(smoke_id))
				e.reload()
			let text = e.load_error
				? e.load_error+'\n'+S('click_to_reload', 'Click to reload.')
				: S('rows_changed_reload',
					'The rows changed on the server.\nClick to reload.')
			ui.stack(smoke_id, 1, 's', 's')
				ui.bb('smoke')
				ui.text('', text, 0, 'c', 'c', null, 'line')
			ui.end_stack()
		} else if (e.missing_params_text) {
			ui.stack('', 1, 's', 's')
				ui.text('', e.missing_params_text, 0, 'c', 'c', null, 'line')
			ui.end_stack()
		}

		ui.end_stack()

		ui.row_form(e, id, grid_i)

		return value

	}

	/// picker filter focus ---------------------------------------------------

	// a picker's grid is created when its dropdown opens: focus the first
	// column filter that has text, with its text selected.
	if (e.is_picker && e.ready && e.filter_bar_visible && e.can_filter())
		for (let field of e.visible_fields)
			if (field.filter != null) {
				let input_id = filter_box_id(field)
				if (field.filter_field.control == 'input')
					ui.select_text(input_id, 0, 1/0)
				ui.focus(input_id, true)
				break
			}

}

function create_grid(id, opt) {
	let nav = opt.nav
	if (!nav) {
		nav = ui.nav(id, opt)
		ui.on_free(id, nav.free)
	}
	init(id, nav)
	let s = ui.state(id)
	s.nav = nav // the grid's nav
	s.on_copy = function(ev) {
		if (nav.ready && !nav.editing)
			nav.copy_cells(ev)
	}
	return nav
}
ui.grid = ui.stateful_widget(create_grid)

}()) // module function
