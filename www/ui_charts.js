/*

	Charts of a grouped nav's aggregates.
	Written by Cosmin Apreutesei. Public Domain.

	ui.chart(id, nav, fr=1, align='s', valign='s')

	Draws the aggregates that the nav shows in its group rows: one series per
	parent group per aggregated column, one category per group of the last
	grouping level. Pie and stack show the top-level groups of the first
	aggregated column. The user picks the shape, which is saved under id.

SHAPES

	column bar line line_dots area area_dots pie stack

*/

(function () {
"use strict"
const ui = window.ui

const {
	round, min, max, floor, ceil, abs, logbase, dec, words, empty_array,
	S, PI,
} = glue

const {
	cx,
} = ui

// categorical palette, assigned to series in this order.
ui.color_def('light', 'series1', null, 212, 0.75, 0.51)
ui.color_def('light', 'series2', null,  20, 0.90, 0.57)
ui.color_def('light', 'series3', null, 168, 1.00, 0.36)
ui.color_def('light', 'series4', null,  41, 1.00, 0.47)
ui.color_def('light', 'series5', null, 336, 0.77, 0.72)
ui.color_def('light', 'series6', null, 130, 1.00, 0.27)
ui.color_def('light', 'series7', null, 252, 0.72, 0.59)
ui.color_def('light', 'series8', null, 360, 0.81, 0.60)
ui.color_def('dark' , 'series1', null, 211, 0.84, 0.56)
ui.color_def('dark' , 'series2', null,  20, 0.80, 0.52)
ui.color_def('dark' , 'series3', null, 169, 1.00, 0.33)
ui.color_def('dark' , 'series4', null,  40, 0.95, 0.42)
ui.color_def('dark' , 'series5', null, 335, 0.72, 0.59)
ui.color_def('dark' , 'series6', null, 129, 0.89, 0.36)
ui.color_def('dark' , 'series7', null, 250, 0.76, 0.73)
ui.color_def('dark' , 'series8', null, 360, 0.77, 0.65)

const series_colors = words('series1 series2 series3 series4 series5 series6 '
	+ 'series7 series8')
const max_series_n = series_colors.length // series past this are not drawn
const max_slice_n = max_series_n + 1 // slices drawn, with Other
const other_fr = .05 // pie and stack: slices under this fraction go to Other
const default_scales = [1, 2, 2.5, 5] // value-axis steps, times powers of 10
const bar_gap = 2 // between the bars of a category
const dot_r = 4 // line dot radius
const crosshair_dash = [3, 2]

const shapes = words('column bar line line_dots area area_dots pie stack')
const shape_labels = {
	column    : S('chart_column'   , 'Column'),
	bar       : S('chart_bar'      , 'Bar'),
	line      : S('chart_line'     , 'Line'),
	line_dots : S('chart_line_dots', 'Line with dots'),
	area      : S('chart_area'     , 'Area'),
	area_dots : S('chart_area_dots', 'Area with dots'),
	pie       : S('chart_pie'      , 'Pie'),
	stack     : S('chart_stack'    , 'Stack'),
}

// -> the step between value-axis ticks giving closest to tick_n ticks over
// range d, on a multiple of the smallest step field displays. field null:
// integers.
function value_step(tick_n, d, field) {
	let base = field?.scale_base ?? 10
	let scales = field?.scales ?? default_scales
	let unit = 1 // smallest step; 0: any
	if (field)
		unit = field.decimals != null ? field.scale * 10 ** -field.decimals : 0
	let exp0 = floor(logbase(d, base))
	let step = unit
	let best_dn = 1/0 // distance from tick_n
	for (let exp = exp0 - 2; exp <= exp0 + 2; exp++) {
		for (let scale of scales) {
			let step1 = base ** exp * scale
			let unit_n = unit ? step1 / unit : 0
			if (abs(unit_n - round(unit_n)) > 1e-9)
				continue
			let dn = abs(d / step1 - tick_n)
			if (dn < best_dn) {
				best_dn = dn
				step = step1
			}
		}
	}
	return step
}

// -> text of an aggregate value, '?' for no value.
function value_text(value_col, v) {
	if (v == null)
		return '?'
	return value_col.agg == 'count' ? String(v) : value_col.field.to_text(v)
}

// -> fields display values the same way. null displays integers.
function is_same_format(field1, field2) {
	if (field1 == field2)
		return true
	return !!field1 && !!field2
		&& field1.type == field2.type
		&& field1.decimals == field2.decimals
		&& field1.scale == field2.scale
}

const CHART_ID = ui.BOX_ARGS
const CHART_DATA = CHART_ID+1
const CMD_CHART_BOX = ui.box_widget('chart_box', {
	ID: CHART_ID,
	draw: function(a, i) {
		let id = a[i+CHART_ID]
		let e = ui.local_state(id, 'e')
		let data = a[i+CHART_DATA]
		if (e) {
			e.draw(a[i+0], a[i+1], a[i+2], a[i+3], data)
		} else {
			let s = ui.render_state(id)
			s.chart ??= create_chart_renderer()
			s.chart.draw(a[i+0], a[i+1], a[i+2], a[i+3], data)
		}
	},
	hit: function(a, i) {
		if (!ui.hit_box(a, i))
			return
		let id = a[i+CHART_ID]
		let hs = ui.set_hit(id)
		ui.state_of(id, 'e').hit(hs, ui.mx, ui.my)
		return true
	},
})

function create_chart(id) {
	let e = {}
	let renderer = create_chart_renderer()

	let shape = ui.saved_state[id]?.shape ?? 'column'

	let shape_items = [] // [{id: shape, label:, checked:}, ...]
	for (let shape1 of shapes)
		shape_items.push({
			id: shape1,
			label: shape_labels[shape1],
			checked: shape1 == shape,
		})
	let menu_items = [{
		id: 'chart_type',
		label: S('chart_type', 'Chart type'),
		items: shape_items,
	}]

	// structure, rebuilt when the nav regroups or changes aggregates.
	let group_ris = null // nav.group_ris the structure was built from
	let agg_cols = null // nav.agg_cols the structure was built from
	let value_cols = [] // [{field:, agg:}, ...]: agg_cols minus grouping columns
	let axis_field = null // field displaying the value axis; null: integers
	let x_labels = [] // group label by category, in key order
	let series = [] // [{label:, ri:, ris:, value_col:, vals:}, ...]
	let more_text = null // legend text for the series not drawn, or null
	let top_ris = [] // top-level groups, for pie and stack
	let top_labels = [] // group label by top-level group
	let top_vals = null // Float64Array: first value column by top-level group

	// selection, rebuilt when the nav's selection changes.
	let sel_change_no = null // nav.sel_change_no sel_group_ris was built from
	let sel_group_ris = new Set() // selected groups and groups of selected data rows

	// pie and stack slices, per frame.
	let slice_top_is = new Int32Array(max_slice_n) // index in top_ris; -1: Other
	let slice_vals = new Float64Array(max_slice_n) // value by slice
	let slice_n = 0
	let slice_total = 0 // sum of the slice values

	// hover, from the hit phase.
	let hit_x_i = null // category under the pointer
	let hit_series_i = null // column or bar under the pointer
	let hit_slice_i = null // slice under the pointer
	let hit_legend_i = null // legend entry under the pointer

	let xy_data
	let slice_data

	/// structure and values

	function update_structure(nav) {
		group_ris = nav.group_ris
		agg_cols = nav.agg_cols
		value_cols = []
		axis_field = null
		x_labels = []
		series = []
		more_text = null
		top_ris = []
		top_labels = []
		if (!nav.is_grouped)
			return

		// skip grouping columns: their group cells hold the keys.
		let leaf_level = nav.group_cols.at(-1).group_level
		let key_fields = new Set() // all grouping fields
		let leaf_fields = [] // grouping fields of the last level
		for (let gcol of nav.group_cols) {
			key_fields.add(gcol.field)
			if (gcol.group_level == leaf_level)
				leaf_fields.push(gcol.field)
		}
		for (let agg_col of agg_cols)
			if (!key_fields.has(agg_col.field))
				value_cols.push(agg_col)
		if (!value_cols.length)
			return

		// one axis format if all value columns display values the same way.
		let col0 = value_cols[0]
		axis_field = col0.agg == 'count' ? null : col0.field
		for (let col of value_cols) {
			let field = col.agg == 'count' ? null : col.field
			if (!is_same_format(field, axis_field)) {
				axis_field = null
				break
			}
		}

		// -> order of two last-level groups by their keys, like the grid's.
		function compare_leaves(ri1, ri2) {
			for (let field of leaf_fields) {
				let vals = nav.col_vals[field.fi]
				let storage = field.col_storage
				let r = storage.compare_cell(vals, ri1, storage.get(vals, ri2), field)
				if (r)
					return field.sort_desc ? -r : r
			}
			return 0
		}

		// categories: the keys of all last-level groups, sorted, without
		// duplicates.
		let leaf_ris = [] // last-level groups
		for (let ri of group_ris)
			if (nav.depth[ri] == leaf_level)
				leaf_ris.push(ri)
		leaf_ris.sort(compare_leaves)
		let x_is = new Map() // {last-level group -> category index}
		for (let i = 0; i < leaf_ris.length; i++) {
			let ri = leaf_ris[i]
			if (!i || compare_leaves(leaf_ris[i - 1], ri))
				x_labels.push(nav.cell_val(ri, '$group'))
			x_is.set(ri, x_labels.length - 1)
		}
		let x_n = x_labels.length

		// the parents of the last-level groups, in key order, each with its
		// group by category.
		let parents = [] // [{label:, ri:, ris:}, ...]
		let parent_map = new Map() // {parent ri -> parent}
		for (let ri of group_ris) {
			if (nav.depth[ri] != leaf_level)
				continue
			let p = nav.parent_ri[ri]
			let parent = parent_map.get(p)
			if (!parent) {
				// labels of the parent and of its parents, top level first.
				let label = ''
				let k = p // group at level
				for (let level = 0; level < leaf_level; level++) {
					let s = nav.cell_val(k, '$group')
					label = level ? s + ' / ' + label : s
					k = nav.parent_ri[k]
				}
				parent = {
					label: label,
					ri: leaf_level ? p : -1, // parent group; -1: none
					ris: new Int32Array(x_n).fill(-1), // group by category; -1: none
				}
				parent_map.set(p, parent)
				parents.push(parent)
			}
			parent.ris[x_is.get(ri)] = ri
		}

		for (let parent of parents) {
			for (let value_col of value_cols) {
				let label = parent.label
				if (!leaf_level)
					label = value_col.field.label
				else if (value_cols.length > 1)
					label = parent.label + ' / ' + value_col.field.label
				series.push({
					label: label,
					ri: parent.ri,
					ris: parent.ris,
					value_col: value_col,
					vals: new Array(x_n), // value by category; null: none
				})
			}
		}
		if (series.length > max_series_n)
			more_text = S('chart_more', '+{0} more', series.length - max_series_n)

		for (let ri of group_ris) {
			if (nav.depth[ri])
				continue
			top_ris.push(ri)
			top_labels.push(nav.cell_val(ri, '$group'))
		}
		top_vals = new Float64Array(top_ris.length)
	}

	// -> the group's aggregate, null for a group without rows passing the
	// filters or without a value.
	function group_val(nav, ri, field) {
		if (ri == -1 || !nav.has_pass_desc(ri))
			return null
		return nav.cell_val(ri, field.name)
	}

	function update_vals(nav) {
		for (let s of series) {
			let field = s.value_col.field
			for (let x_i = 0; x_i < s.vals.length; x_i++)
				s.vals[x_i] = group_val(nav, s.ris[x_i], field)
		}
	}

	// Add the top-level groups as slices, and the ones not in the palette or
	// under other_fr to an Other slice. Skip groups without a positive value.
	function update_slices(nav) {
		let field = value_cols[0].field
		slice_total = 0
		for (let i = 0; i < top_ris.length; i++) {
			let v = group_val(nav, top_ris[i], field)
			top_vals[i] = v
			if (v > 0)
				slice_total += v
		}
		slice_n = 0
		let other_val = 0
		for (let i = 0; i < top_ris.length; i++) {
			let v = top_vals[i]
			if (!(v > 0))
				continue
			if (i < max_series_n && v / slice_total >= other_fr) {
				slice_top_is[slice_n] = i
				slice_vals[slice_n] = v
				slice_n++
			} else {
				other_val += v
			}
		}
		if (other_val) {
			slice_top_is[slice_n] = -1
			slice_vals[slice_n] = other_val
			slice_n++
		}
	}

	function slice_label(k) {
		let top_i = slice_top_is[k]
		return top_i == -1 ? S('chart_other', 'Other') : top_labels[top_i]
	}

	function slice_color(k) {
		let top_i = slice_top_is[k]
		return top_i == -1 ? 'faint' : series_colors[top_i]
	}

	function percent_text(k) {
		return dec(slice_vals[k] / slice_total * 100, 0) + '%'
	}

	/// selection

	// -> the group or one of its parents is selected in the nav, or the group
	// has a selected data row.
	function is_group_selected(nav, ri) {
		if (ri == -1)
			return false
		for (let level = nav.depth[ri]; level >= 0; level--) {
			if (sel_group_ris.has(ri))
				return true
			ri = nav.parent_ri[ri]
		}
		return false
	}

	// -> the group of slice k, or -1 for Other.
	function slice_ri(k) {
		let top_i = slice_top_is[k]
		return top_i == -1 ? -1 : top_ris[top_i]
	}

	// -> the group of legend entry k, or -1 for none.
	function legend_ri(k) {
		return shape == 'pie' || shape == 'stack' ? slice_ri(k) : series[k].ri
	}

	// focus the group of the clicked column, bar, slice or legend entry in
	// the nav.
	function focus_clicked_group(nav) {
		let ri = -1
		if (hit_legend_i != null) {
			ri = legend_ri(hit_legend_i)
		} else if (hit_slice_i != null) {
			ri = slice_ri(hit_slice_i)
		} else if (hit_series_i != null) {
			let s = series[hit_series_i]
			let v = s.vals[hit_x_i]
			if (v != null) // a column is drawn
				ri = s.ris[hit_x_i]
		}
		if (ri == -1)
			return
		nav.expand_to_view_row(ri)
		nav.move_focus(ri, true, 0, 0, {
			select: ui.keypressed('ctrl') ? 'invert' : null,
		})
	}

	/// build

	function chart_data(nav, legend_state) {
		let has_selection = sel_group_ris.size > 0
		let data
		if (shape == 'pie' || shape == 'stack') {
			data = slice_data ??= {slices: []}
			data.slices.length = slice_n
			for (let k = 0; k < slice_n; k++) {
				let s = data.slices[k] ??= {}
				s.label = slice_label(k) + ' ' + percent_text(k)
				s.fraction = slice_vals[k] / slice_total
				s.color = slice_color(k)
				s.selected = is_group_selected(nav, slice_ri(k))
			}
		} else {
			data = xy_data ??= {series: [], axis: {labels: []}}
			data.x_labels = x_labels
			data.more_text = more_text
			let n = min(series.length, max_series_n)
			data.series.length = n
			for (let k = 0; k < n; k++) {
				let {label, vals, ri, ris} = series[k]
				let s = data.series[k] ??= {selected: []}
				s.label = label
				s.vals = vals
				s.legend_selected = is_group_selected(nav, ri)
				let selected = s.selected
				selected.length = has_selection ? vals.length : 0
				for (let x_i = 0; x_i < selected.length; x_i++)
					selected[x_i] = vals[x_i] != null && is_group_selected(nav, ris[x_i])
			}
		}
		data.shape = shape
		data.has_selection = has_selection
		data.hit_x_i = hit_x_i
		data.hit_legend_i = hit_legend_i
		data.legend_state = legend_state
		return data
	}

	function tooltip_text() {
		if (shape == 'pie' || shape == 'stack') {
			if (hit_slice_i == null)
				return
			let k = hit_slice_i
			let s = value_text(value_cols[0], slice_vals[k])
			return slice_label(k) + ': ' + s + ' (' + percent_text(k) + ')'
		}
		if (hit_x_i == null)
			return
		let x_label = x_labels[hit_x_i]
		if (shape == 'column' || shape == 'bar') {
			if (hit_series_i == null)
				return
			let s = series[hit_series_i]
			let v = s.vals[hit_x_i]
			return s.label + '\n' + x_label + ': ' + value_text(s.value_col, v)
		}
		let text = x_label
		let n = min(series.length, max_series_n)
		for (let k = 0; k < n; k++) {
			let s = series[k]
			let v = s.vals[hit_x_i]
			text += '\n' + s.label + ': ' + value_text(s.value_col, v)
		}
		return text
	}

	function build_tooltip() {
		let text = tooltip_text()
		if (!text)
			return
		ui.p(ui.sp2(), ui.sp())
		ui.popup('', 'tooltip', 'screen', 'it', '[', 'constrain', null,
			ui.mx, ui.my + ui.em(1.5))
			ui.nohit()
			ui.bb('info', null, 1, 'light', null, ui.sp05())
			ui.text_lines('', text)
		ui.end_popup()
	}

	e.build = function(id, nav, fr, align, valign) {
		ui.state(id)
		// hit indices are of another structure or shape.
		let is_stale = false
		if (nav.ready && (nav.group_ris != group_ris || nav.agg_cols != agg_cols)) {
			update_structure(nav)
			is_stale = true
		}
		let has_data = nav.ready && x_labels.length && value_cols.length

		let menu_id = id+'.menu'
		let shape1 = ui.menu_picked(menu_id)?.id
		if (shape1 != null && shape1 != shape) {
			shape = shape1
			ui.save_state(id, 'shape', shape)
			is_stale = true
			for (let item of shape_items)
				item.checked = item.id == shape
		}

		ui.v(fr, ui.sp(), align, valign)
			if (has_data) {
				if (shape == 'pie' || shape == 'stack')
					update_slices(nav)
				else
					update_vals(nav)
				if (nav.sel_change_no != sel_change_no) {
					sel_change_no = nav.sel_change_no
					sel_group_ris.clear()
					nav.each_selected_row(ri =>
						sel_group_ris.add(nav.is_group_row(ri) ? ri : nav.parent_ri[ri]))
				}
				let hs = !is_stale ? ui.hit(id) : null
				hit_x_i = hs?.x_i ?? null
				hit_series_i = hs?.series_i ?? null
				hit_slice_i = hs?.slice_i ?? null
				hit_legend_i = hs?.legend_i ?? null
				let legend_state = hit_legend_i == null ? null
					: ui.captured(id) ? 'active' : 'hover'
				if (ui.clicked(id))
					focus_clicked_group(nav)
				ui.cmd_box(CMD_CHART_BOX, 1, 's', 's', id, chart_data(nav, legend_state))
				ui.menu(menu_id, menu_items, ui.rightclicked(id))
			} else {
				let text = S('chart_empty',
					'Group the rows and choose an aggregate for a column.')
				ui.text('', text, 1, 'c', 'c')
			}
		ui.end_v()

		if (has_data)
			build_tooltip()
	}

	e.draw = function(x, y, w, h, data) {
		renderer.draw(x, y, w, h, data, axis_field)
	}

	e.hit = function(hs, mx, my) {
		renderer.hit(hs, mx, my, shape, x_labels.length, slice_n, legend_ri)
	}

	return e
}

function create_chart_renderer() {
	let e = {}

	// geometry of the last draw, for hit testing.
	let legend_rects = new Float64Array(4 * max_slice_n) // [x, y, w, h] by entry
	let legend_n = 0 // legend entries with a series or slice
	let legend_x = 0 // next legend entry position
	let legend_y = 0
	let is_bar = false // categories on the vertical axis
	let plot_x = 0 // plot area, or stack bar
	let plot_y = 0
	let plot_w = 0
	let plot_h = 0
	let band = 0 // category size along the category axis
	let val_min = 0 // value at the start of the value axis
	let val_scale = 0 // pixels per value unit
	let drawn_n = 0 // series drawn
	let bar_w = 0 // column or bar size along the category axis
	let bars_w = 0 // size of a category's columns or bars, with gaps
	let pie_x = 0 // pie center
	let pie_y = 0
	let pie_r = 0
	let slice_ends = new Float64Array(max_slice_n) // fraction at each slice's end
	let label_ys = new Float64Array(max_series_n) // line label y by series
	let label_ks = new Int32Array(max_series_n) // series with a line label, by y

	/// draw

	function draw_legend_entry(text, color, x, w, line_h, data, selected) {
		let sw = ui.em(.75) // swatch size
		let sp = ui.sp()
		let text_w = ui.measure_text(text).width
		let entry_w = (color ? sw + sp : 0) + text_w
		if (legend_x > x && legend_x + entry_w > x + w) {
			legend_x = x
			legend_y += line_h
		}
		let text_x = legend_x
		let state = null // text color state
		if (color) {
			let k = legend_n++
			let j = 4 * k
			legend_rects[j+0] = legend_x
			legend_rects[j+1] = legend_y
			legend_rects[j+2] = entry_w
			legend_rects[j+3] = line_h
			if (selected) {
				let p = ui.sp05()
				cx.fillStyle = ui.color_css('item', 'item-selected')
				cx.fillRect(legend_x - p, legend_y, entry_w + 2 * p, line_h)
			}
			if (k == data.hit_legend_i)
				state = data.legend_state
			cx.fillStyle = ui.color_css(color)
			cx.fillRect(legend_x, legend_y + round((line_h - sw) / 2), sw, sw)
			text_x += sw + sp
		}
		cx.fillStyle = ui.color_css('text', state)
		cx.textAlign = 'left'
		cx.fillText(text, text_x, legend_y + line_h / 2)
		legend_x += entry_w + ui.em()
	}

	// -> height of the legend.
	function draw_legend(x, y, w, line_h, data) {
		legend_n = 0
		legend_x = x
		legend_y = y
		if (data.slices) {
			for (let s of data.slices)
				draw_legend_entry(s.label, s.color, x, w, line_h, data, s.selected)
		} else {
			for (let k = 0; k < data.series.length; k++) {
				let s = data.series[k]
				draw_legend_entry(s.label, series_colors[k], x, w, line_h,
					data, s.legend_selected)
			}
			if (data.more_text)
				draw_legend_entry(data.more_text, null, x, w, line_h, data, false)
		}
		return legend_y - y + line_h + ui.sp()
	}

	function draw_pie(x, y, w, h, data) {
		pie_x = x + w / 2
		pie_y = y + h / 2
		pie_r = max(0, floor(min(w, h) / 2) - 2)
		cx.lineWidth = 2
		cx.strokeStyle = ui.color_css('bg')
		let a0 = -PI / 2 // angle of the slice start, from north
		let fr = 0 // fraction at the slice end
		for (let k = 0; k < data.slices.length; k++) {
			let s = data.slices[k]
			fr += s.fraction
			slice_ends[k] = fr
			let a1 = -PI / 2 + fr * 2 * PI
			cx.beginPath()
			cx.moveTo(pie_x, pie_y)
			cx.arc(pie_x, pie_y, pie_r, a0, a1)
			cx.closePath()
			cx.globalAlpha = data.has_selection && !s.selected ? .3 : 1
			cx.fillStyle = ui.color_css(s.color)
			cx.fill()
			cx.globalAlpha = 1
			cx.stroke()
			a0 = a1
		}
	}

	function draw_stack(x, y, w, h, data) {
		plot_x = x
		plot_y = y
		plot_w = w
		plot_h = min(h, ui.em(3))
		let slices = data.slices
		let fr0 = 0 // fraction at the slice start
		for (let k = 0; k < slices.length; k++) {
			let s = slices[k]
			let fr1 = fr0 + s.fraction
			slice_ends[k] = fr1
			let x1 = round(x + fr0 * w)
			let x2 = round(x + fr1 * w) - (k < slices.length - 1 ? bar_gap : 0)
			cx.globalAlpha = data.has_selection && !s.selected ? .3 : 1
			cx.fillStyle = ui.color_css(s.color)
			cx.fillRect(x1, y, max(0, x2 - x1), plot_h)
			fr0 = fr1
		}
		cx.globalAlpha = 1
	}

	// position of a point of category x_i and value v.
	function point_x(x_i, v) {
		if (is_bar)
			return plot_x + (v - val_min) * val_scale
		return plot_x + (x_i + .5) * band
	}
	function point_y(x_i, v) {
		if (is_bar)
			return plot_y + (x_i + .5) * band
		return plot_y + plot_h - (v - val_min) * val_scale
	}

	// ringed dot of the given color; the caller sets the ring's stroke.
	function draw_ringed_dot(px, py, color) {
		cx.fillStyle = ui.color_css(color)
		cx.beginPath()
		cx.arc(px, py, dot_r, 0, 2 * PI)
		cx.fill()
		cx.stroke()
	}

	function update_value_axis(axis, series, tick_n, field) {
		// value range, with 0 for the baseline.
		let v_min = 0
		let v_max = 0
		for (let s of series) {
			for (let v of s.vals) {
				if (v == null)
					continue
				v_min = min(v_min, v)
				v_max = max(v_max, v)
			}
		}
		if (v_min == v_max)
			v_max = 1

		let step = value_step(tick_n, v_max - v_min, field)
		let axis_min = floor(v_min / step) * step
		let tick_count = round((ceil(v_max / step) * step - axis_min) / step)
		let labels = axis.labels
		for (let j = 0; j <= tick_count; j++) {
			let v = axis_min + j * step
			labels[j] = field ? field.to_text(v) : String(v)
		}
		labels.length = tick_count + 1
		axis.min = axis_min
		axis.step = step
	}

	function draw_xy(x, y, w, h, line_h, data, axis_field) {
		let {shape, series, x_labels, hit_x_i, has_selection} = data
		is_bar = shape == 'bar'
		let is_columns = is_bar || shape == 'column'
		let is_area = shape == 'area' || shape == 'area_dots'
		let has_dots = shape == 'line_dots' || shape == 'area_dots'
		let sp = ui.sp()
		let em = ui.em()
		let x_n = x_labels.length
		drawn_n = series.length

		// sizes around the plot: category labels left of the bars, value labels
		// left of the columns, room for the last value label right of the bars,
		// series labels right of the lines.
		let cat_label_w = 0
		if (is_bar) {
			for (let s of x_labels)
				cat_label_w = max(cat_label_w, ui.measure_text(s).width)
			cat_label_w = min(ceil(cat_label_w), floor(w / 3))
		}
		let series_label_w = 0
		if (!is_columns) {
			for (let k = 0; k < drawn_n; k++)
				series_label_w = max(series_label_w, ui.measure_text(series[k].label).width)
			series_label_w = min(ceil(series_label_w), floor(w / 3))
		}
		let pad_left = is_bar ? cat_label_w + sp : 0
		let pad_right = is_bar ? em * 1.5 : is_columns ? sp : series_label_w + 2 * sp
		plot_y = y + round(line_h / 2)
		plot_h = y + h - line_h - sp - plot_y

		// value-axis ticks.
		if (axis_field !== undefined) {
			let val_len = is_bar ? w - pad_left - pad_right : plot_h
			let tick_n = max(1, round(val_len / (is_bar ? em * 6 : em * 3)))
			update_value_axis(data.axis, series, tick_n, axis_field)
		}
		let {step, labels} = data.axis
		val_min = data.axis.min
		if (!is_bar) {
			let val_label_w = 0
			for (let s of labels)
				val_label_w = max(val_label_w, ui.measure_text(s).width)
			pad_left = ceil(val_label_w) + sp
		}
		plot_x = x + pad_left
		plot_w = w - pad_left - pad_right
		if (plot_w < 1 || plot_h < 1) {
			plot_w = 0
			plot_h = 0
			return
		}
		val_scale = (is_bar ? plot_w : plot_h) / ((labels.length - 1) * step)
		band = (is_bar ? plot_h : plot_w) / x_n

		// gridlines and value labels.
		let text_color = ui.color_css('text')
		cx.lineWidth = 1
		cx.strokeStyle = ui.color_css('light')
		cx.fillStyle = text_color
		cx.textAlign = is_bar ? 'center' : 'right'
		cx.beginPath()
		for (let j = 0; j < labels.length; j++) {
			let v = val_min + j * step
			let s = labels[j]
			if (is_bar) {
				let gx = round(point_x(0, v)) + .5
				cx.moveTo(gx, plot_y)
				cx.lineTo(gx, plot_y + plot_h)
				cx.fillText(s, gx, plot_y + plot_h + sp + line_h / 2)
			} else {
				let gy = round(point_y(0, v)) + .5
				cx.moveTo(plot_x, gy)
				cx.lineTo(plot_x + plot_w, gy)
				cx.fillText(s, plot_x - sp, gy)
			}
		}
		cx.stroke()

		// baseline at 0.
		let base_x = round(point_x(0, 0)) + .5
		let base_y = round(point_y(0, 0)) + .5
		cx.strokeStyle = ui.color_css('faint')
		cx.beginPath()
		if (is_bar) {
			cx.moveTo(base_x, plot_y)
			cx.lineTo(base_x, plot_y + plot_h)
		} else {
			cx.moveTo(plot_x, base_y)
			cx.lineTo(plot_x + plot_w, base_y)
		}
		cx.stroke()

		// category labels, skipping the ones overlapping the previous one.
		cx.textAlign = is_bar ? 'right' : 'center'
		let last_end = -1/0 // end of the last label along the category axis
		for (let x_i = 0; x_i < x_n; x_i++) {
			let s = x_labels[x_i]
			let c = (x_i + .5) * band // category center along the category axis
			let text_w = is_bar ? line_h : ui.measure_text(s).width
			if (c - text_w / 2 < last_end + sp)
				continue
			if (is_bar)
				cx.fillText(s, plot_x - sp, plot_y + c)
			else
				cx.fillText(s, plot_x + c, plot_y + plot_h + sp + line_h / 2)
			last_end = c + text_w / 2
		}

		if (is_columns) {
			let bars_space = band * .7 - bar_gap * (drawn_n - 1)
			bar_w = max(1, floor(bars_space / drawn_n))
			bars_w = drawn_n * bar_w + bar_gap * (drawn_n - 1)
			let base = -val_min * val_scale // baseline along the value axis
			for (let k = 0; k < drawn_n; k++) {
				let s = series[k]
				let vals = s.vals
				cx.fillStyle = ui.color_css(series_colors[k])
				for (let x_i = 0; x_i < x_n; x_i++) {
					let v = vals[x_i]
					if (v == null)
						continue
					let is_dim = has_selection && !s.selected[x_i]
					cx.globalAlpha = is_dim ? .3 : 1
					// bar start along the category axis, and its extent along the
					// value axis.
					let c = (x_i + .5) * band - bars_w / 2 + k * (bar_w + bar_gap)
					let o = (v - val_min) * val_scale
					let o1 = round(min(base, o))
					let len = round(max(base, o)) - o1
					if (is_bar)
						cx.fillRect(plot_x + o1, round(plot_y + c), len, bar_w)
					else
						cx.fillRect(round(plot_x + c), plot_y + plot_h - o1 - len, bar_w, len)
				}
			}
			cx.globalAlpha = 1
			return
		}

		cx.lineWidth = 2
		cx.lineJoin = 'round'
		for (let k = 0; k < drawn_n; k++) {
			let {vals, selected} = series[k]
			let alpha = has_selection && !selected.includes(true) ? .3 : 1
			let color = ui.color_css(series_colors[k])
			cx.fillStyle = color
			cx.strokeStyle = color

			// area: one shape per run of values, down to the baseline.
			if (is_area) {
				cx.beginPath()
				let run_x = null // x of the run's last point; null: no run
				for (let x_i = 0; x_i < x_n; x_i++) {
					let v = vals[x_i]
					if (v == null) {
						if (run_x != null) {
							cx.lineTo(run_x, base_y)
							cx.closePath()
							run_x = null
						}
						continue
					}
					let px = point_x(x_i, v)
					if (run_x == null)
						cx.moveTo(px, base_y)
					cx.lineTo(px, point_y(x_i, v))
					run_x = px
				}
				if (run_x != null) {
					cx.lineTo(run_x, base_y)
					cx.closePath()
				}
				cx.globalAlpha = alpha * .25
				cx.fill()
			}

			// line, broken where values are missing.
			cx.beginPath()
			let has_run = false
			for (let x_i = 0; x_i < x_n; x_i++) {
				let v = vals[x_i]
				if (v == null) {
					has_run = false
					continue
				}
				if (has_run)
					cx.lineTo(point_x(x_i, v), point_y(x_i, v))
				else
					cx.moveTo(point_x(x_i, v), point_y(x_i, v))
				has_run = true
			}
			cx.globalAlpha = alpha
			cx.stroke()

			if (has_dots) {
				cx.beginPath()
				for (let x_i = 0; x_i < x_n; x_i++) {
					let v = vals[x_i]
					if (v == null)
						continue
					let px = point_x(x_i, v)
					let py = point_y(x_i, v)
					cx.moveTo(px + dot_r, py)
					cx.arc(px, py, dot_r, 0, 2 * PI)
				}
				cx.fill()
			}
		}
		cx.globalAlpha = 1

		// ringed dot on each selected point.
		if (has_selection) {
			cx.strokeStyle = ui.color_css('bg')
			for (let k = 0; k < drawn_n; k++) {
				let s = series[k]
				for (let x_i = 0; x_i < x_n; x_i++) {
					let v = s.vals[x_i]
					if (!s.selected[x_i])
						continue
					draw_ringed_dot(point_x(x_i, v), point_y(x_i, v), series_colors[k])
				}
			}
		}

		// series labels right of the plot at the y of each line's last point,
		// sorted by y and moved down off the label above.
		let label_n = 0
		for (let k = 0; k < drawn_n; k++) {
			let vals = series[k].vals
			let x_i = x_n - 1
			while (x_i >= 0 && vals[x_i] == null)
				x_i--
			if (x_i < 0)
				continue
			label_ys[k] = point_y(x_i, vals[x_i])
			let j = label_n++
			while (j > 0 && label_ys[label_ks[j - 1]] > label_ys[k]) {
				label_ks[j] = label_ks[j - 1]
				j--
			}
			label_ks[j] = k
		}
		cx.textAlign = 'left'
		let label_x = plot_x + plot_w + sp
		let label_y = -1/0 // y of the label above
		for (let j = 0; j < label_n; j++) {
			let k = label_ks[j]
			label_y = max(label_ys[k], label_y + line_h)
			cx.globalAlpha = has_selection && !series[k].selected.includes(true) ? .3 : 1
			cx.fillStyle = ui.color_css(series_colors[k])
			cx.fillText(series[k].label, label_x, label_y)
		}
		cx.globalAlpha = 1

		// crosshair on the hovered category, with a ringed dot on each value.
		if (hit_x_i != null) {
			let hx = round(point_x(hit_x_i, 0)) + .5
			cx.lineWidth = 1
			cx.strokeStyle = text_color
			cx.setLineDash(crosshair_dash)
			cx.beginPath()
			cx.moveTo(hx, plot_y)
			cx.lineTo(hx, plot_y + plot_h)
			cx.stroke()
			cx.setLineDash(empty_array)
			cx.lineWidth = 2
			cx.strokeStyle = ui.color_css('bg')
			for (let k = 0; k < drawn_n; k++) {
				let v = series[k].vals[hit_x_i]
				if (v == null)
					continue
				draw_ringed_dot(hx, point_y(hit_x_i, v), series_colors[k])
			}
		}
	}

	e.draw = function(x, y, w, h, data, axis_field) {
		let line_h = ui.line_h()
		cx.save()
		cx.beginPath()
		cx.rect(x, y, w, h)
		cx.clip()
		cx.textBaseline = 'middle'
		let legend_h = draw_legend(x, y, w, line_h, data)
		let y1 = y + legend_h
		let h1 = h - legend_h
		if (data.shape == 'pie')
			draw_pie(x, y1, w, h1, data)
		else if (data.shape == 'stack')
			draw_stack(x, y1, w, h1, data)
		else
			draw_xy(x, y1, w, h1, line_h, data, axis_field)
		cx.restore()
	}

	/// hit

	// -> slice at fraction fr of the pie or stack.
	function slice_at(fr, slice_n) {
		for (let k = 0; k < slice_n; k++)
			if (fr < slice_ends[k])
				return k
		return slice_n ? slice_n - 1 : null
	}

	e.hit = function(hs, mx, my, shape, x_n, slice_n, legend_ri) {
		for (let k = 0; k < legend_n; k++) {
			let j = 4 * k
			let lx = legend_rects[j+0]
			let ly = legend_rects[j+1]
			if (mx >= lx && mx < lx + legend_rects[j+2]
				&& my >= ly && my < ly + legend_rects[j+3]
			) {
				if (legend_ri(k) != -1) // entry with a group to focus
					hs.legend_i = k
				return
			}
		}
		if (shape == 'pie') {
			let dx = mx - pie_x
			let dy = my - pie_y
			if (dx * dx + dy * dy > pie_r * pie_r)
				return
			// fraction of the turn from north, clockwise.
			let fr = (Math.atan2(dy, dx) / (2 * PI) + 1.25) % 1
			hs.slice_i = slice_at(fr, slice_n)
			return
		}
		let in_plot = mx >= plot_x && mx < plot_x + plot_w
			&& my >= plot_y && my < plot_y + plot_h
		if (!in_plot)
			return
		if (shape == 'stack') {
			hs.slice_i = slice_at((mx - plot_x) / plot_w, slice_n)
			return
		}
		let c = is_bar ? my - plot_y : mx - plot_x // along the category axis
		let x_i = min(floor(c / band), x_n - 1)
		hs.x_i = x_i
		if (shape == 'column' || shape == 'bar') {
			let o = c - (x_i + .5) * band + bars_w / 2 // from the first bar's start
			let k = floor(o / (bar_w + bar_gap))
			if (k >= 0 && k < drawn_n)
				hs.series_i = k
		}
	}

	return e
}

ui.chart = ui.stateful_widget(create_chart)

ui.views.chart = {
	label: 'Chart', icon: 'chart-bar', category: 'Tools',
	build: function(id) {
		let chart_id = id+'.widget'
		ui.m(ui.sp4())
		ui.v(1, ui.sp())
			let master = ui.master_toggle_bar(chart_id, 'nav', null, true, 'Grid')
			if (master)
				ui.chart(chart_id, master.nav)
			else
				ui.text('', 'Select a grid', 1, 'c', 'c')
		ui.end_v()
	},
}

}()) // module function
