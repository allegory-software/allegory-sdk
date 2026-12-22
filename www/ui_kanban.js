/*

	UI kanban board: a nav grouped by one column,
	shown as one column of cards per group.
	Written by Cosmin Apreutesei. Public Domain.

	ui.kanban(id, nav, col_w=20, [lists_nav])

	The rowset gives card_h and build_card(nav, ri, focus_state). card_h and
	col_w are in em. build_card builds the content of the card of row ri.
	focus_state is the color state bitmask for drawing the focused card or a
	selected card, or null for the other cards. The rowset must
	have start_expanded true. The user drags cards within a column and
	between columns, and toggles a card's selection with ctrl+click. With
	shift+click the selection is expanded within the column. F2, Enter
	or a double click opens the row form of the focused card. With shift+up/down
	the selection is expanded. With Delete the marked selected cards are
	unmarked, or if none is marked, the selected cards are marked for deletion,
	shown with a diagonal line. With Insert a card is added before the focused
	card and the row form is opened. With Escape a new card with no edits is removed. With Ctrl+Z the selected
	cards are reverted. With Ctrl+A the focused card's column is selected, then
	all cards. With Ctrl+S the nav is saved, and with Ctrl+R reloaded.

	Without lists_nav, every group is a column. With lists_nav, the columns are
	the selected rows of lists_nav, in its display order, each showing the group
	keyed by the list's pk. The nav must then be grouped by the column that
	references the lists, with keep_empty_groups and a param for that column
	bound to lists_nav's widget.

*/

(function () {
"use strict"
const ui = window.ui

const {
	floor, ceil, round, min, clamp,
	noop,
} = glue

const FRAME_ARGS_I = ui.FRAME_ARGS_I

let build_opt = {fg: 'text', align: 'l', full_width: true, readonly: true}

// build the cards visible in a column's scrollbox, from the frame's args.
function on_cards_frame(a, i, x, y, w, h, vx, vy, vw, vh) {
	let nav          = a[i+FRAME_ARGS_I+0]
	let vri0         = a[i+FRAME_ARGS_I+1] // first card's index in visible_ris
	let card_n       = a[i+FRAME_ARGS_I+2]
	let card_h       = a[i+FRAME_ARGS_I+3]
	let cards_id     = a[i+FRAME_ARGS_I+4]
	let cs           = a[i+FRAME_ARGS_I+5] // capture state of a dragged card
	let focus_state  = a[i+FRAME_ARGS_I+6] // color state bitmask of the focused card
	let select_state = a[i+FRAME_ARGS_I+7] // color state bitmask of a selected card
	let ris = nav.visible_ris

	// focus the pressed card, or with ctrl toggle its selection, or with shift
	// expand the selection to it within the focused card's column, and start
	// dragging it.
	if (cs?.drag && ui.captured_id == cards_id) {
		let k = floor((ui.my0 - y) / card_h)
		let sp = ui.sp() // the card's margin
		cs.ri = ris[vri0 + k]
		let focused_ri = nav.focused_ri
		let in_focused_col = focused_ri != null
			&& nav.parent_ri[focused_ri] == nav.parent_ri[cs.ri]
		nav.focus_cell(cs.ri, nav.last_focused_fi,
			ui.keypressed('ctrl') ? 'invert_row'
			: ui.keypressed('shift') && in_focused_col ? 'expand' : null)
		cs.k = k
		cs.grab_x = ui.mx0 - (x + sp)
		cs.grab_y = ui.my0 - y - k * card_h
		cs.card_w = w - 2 * sp
	}

	// the dragged card is left out of its column.
	let drag_k = cs?.moved && ui.captured_id == cards_id ? cs.k : null
	let slot_n = drag_k != null ? card_n - 1 : card_n // cards shown

	// target: the slot of the dragged card's top edge, where a space is
	// opened. The dragged card's own slot is no move.
	let space_k // slot of the space
	if (cs?.moved && ui.mx >= x && ui.mx < x + w) {
		space_k = clamp(round((ui.my - cs.grab_y - y) / card_h), 0, slot_n)
		if (space_k != drag_k) {
			let j = drag_k != null && space_k >= drag_k ? space_k + 1 : space_k
			cs.group_ri = ris[vri0 - 1]
			cs.at_ri = j < card_n ? ris[vri0 + j] : null
		}
	}

	let sy = vy - y
	let k1 = floor(sy / card_h)
	let k2 = min(ceil((sy + vh) / card_h), space_k != null ? slot_n + 1 : slot_n)
	ui.stack(cards_id, 1, 's', 's')
	for (let k = k1; k < k2; k++) {
		if (k == space_k)
			continue
		let j = space_k != null && k > space_k ? k - 1 : k // index among shown cards
		if (drag_k != null && j >= drag_k)
			j++
		ui.mh(ui.sp())
		ui.mt(k * card_h)
		ui.min_h(card_h)
		let ri = ris[vri0 + j]
		ui.stack('', 0, 's', 't', false, true, true)
			nav.build_card(nav, ri, ri == nav.focused_ri ? focus_state
				: nav.is_row_selected(ri) ? select_state : null)
			// a card marked for deletion is crossed by a diagonal line.
			if (nav.is_removed(ri)) {
				let dpr = devicePixelRatio
				let card_w = (w - 2 * ui.sp()) / dpr // polyline points are in css px
				ui.polyline('', [0, card_h / dpr, card_w, 0], false, null, null, 'text')
			}
		ui.end_stack()
	}
	ui.end_stack()
}

// -> visible index of the next group row after vri, or visible_n.
function next_group_vri(nav, vri) {
	let ris = nav.visible_ris
	let n = nav.visible_n
	vri++
	while (vri < n && !nav.is_group_row(ris[vri]))
		vri++
	return vri
}

// build the column of the group row at vri: a header and a scrollbox with the
// rows up to the next group row as its cards. On a lists board, the header
// shows the name of the list at list_ri.
// -> visible index of the next group row.
function build_column(id, nav, vri, card_h, col_w, cs, lists_nav, list_ri) {
	let group_ri = nav.visible_ris[vri]
	let end_vri = next_group_vri(nav, vri)

	let key = nav.cell_val(group_ri, nav.group_cols[0].field.name)
	let card_n = end_vri - vri - 1
	let sp2 = ui.sp2()
	let focus_state = ui.parse_state(ui.focused(id)
		? 'item-focused item-selected focused'
		: 'item-focused item-selected')
	let select_state = ui.parse_state(ui.focused(id)
		? 'item-selected focused'
		: 'item-selected')
	ui.min_w(col_w)
	ui.v(0)
		if (lists_nav) // for finding the drop target of a dragged column.
			ui.measure(id+'.col.'+key)
		ui.bb('bg1', null, 1, 'light', null, ui.sp05())
		ui.p(sp2)
		// on a lists board, a press on the header captures it.
		ui.stack(lists_nav ? id+'.header.'+key : '', 0)
			ui.h(0)
				if (lists_nav) {
					let v = lists_nav.cell_val(list_ri, lists_nav.name_field.name)
					ui.bold()
					ui.text('', v, 0, 'l', 'c')
				} else {
					nav.build_group_label(group_ri, 0, build_opt)
				}
			ui.end_h()
		ui.end_stack()
		ui.sb(id+'.'+key, 1, 'hide', 'auto-hover')
			// while dragging, room for the space in any column.
			ui.min_h((cs?.moved ? card_n + 1 : card_n) * card_h)
			ui.frame(noop, on_cards_frame, 1, 's', 't',
				nav, vri + 1, card_n, card_h,
				id+'.cards.'+key, cs, focus_state, select_state)
		ui.end_sb()
	ui.end_v()
	return end_vri
}

// -> the group row of the column of the list at list_ri, or null if the list
// is not selected or has no group.
function list_group_ri(lists_nav, list_ri, pk_name, nav) {
	if (!lists_nav.is_row_selected(list_ri))
		return null
	return nav.top_group_ri(lists_nav.cell_val(list_ri, pk_name))
}

// focus the card up or down from the focused card in its column, or the card
// at the same height on screen in the next column left or right that has
// cards.
function focus_card_by_key(id, nav, card_h, field, lists_nav) {
	let rows = ui.keydown('arrowup') && -1 || ui.keydown('arrowdown') && 1
	let cols = ui.keydown('arrowleft') && -1 || ui.keydown('arrowright') && 1
	let ri = nav.focused_ri
	if (!(rows || cols) || ri == null || nav.is_group_row(ri))
		return
	let ris = nav.visible_ris
	let vri = nav.visible_i[ri] + rows
	if (vri >= nav.visible_n || nav.is_group_row(ris[vri])) // past the column
		return
	// with shift+up/down, the selection is expanded within the column.
	let select = rows && ui.keypressed('shift') ? 'expand' : null
	let group_ri = nav.parent_ri[ri]
	let group_vri = nav.visible_i[group_ri]
	if (cols) {
		let key = nav.cell_val(group_ri, field.name)
		let sy = ui.state_of(id+'.'+key, 'scroll_y') ?? 0
		let y = (vri - group_vri - 1) * card_h - sy + card_h / 2 // card's middle

		// the board's columns in order: the group rows in visible_ris, or the
		// lists nav's visible rows that have a group.
		let pk_name = lists_nav?.pk_fields[0].name
		let seq_ris = lists_nav ? lists_nav.visible_ris : ris
		let seq_n = lists_nav ? lists_nav.visible_n : nav.visible_n
		let i = group_vri
		if (lists_nav) {
			i = 0
			while (i < seq_n
				&& list_group_ri(lists_nav, seq_ris[i], pk_name, nav) != group_ri)
				i++
			if (i == seq_n) // the card's list is not shown
				return
		}
		for (i += cols; i >= 0 && i < seq_n; i += cols) {
			let seq_ri = seq_ris[i]
			let group_ri1 = lists_nav ? list_group_ri(lists_nav, seq_ri, pk_name, nav)
				: nav.is_group_row(seq_ri) ? seq_ri : null
			if (group_ri1 == null)
				continue
			let group_vri1 = nav.visible_i[group_ri1]
			let card_n = next_group_vri(nav, group_vri1) - group_vri1 - 1
			if (!card_n)
				continue
			let key1 = nav.cell_val(group_ri1, field.name)
			let sy1 = ui.state_of(id+'.'+key1, 'scroll_y') ?? 0
			vri = group_vri1 + 1 + clamp(floor((y + sy1) / card_h), 0, card_n - 1)
			break
		}
		if (i < 0 || i >= seq_n)
			return
	}
	nav.focus_cell(ris[vri], nav.last_focused_fi, select)
}

function create_kanban(id) {

	let e = {}

	let nav // the nav of the last build
	let lists_nav // the lists nav of the last build, or null
	let cs = null // capture state of a dragged card
	let col_cs = null // capture state of a dragged column
	let reveal_group_ri = null // group row of the column to scroll into view
	let focus_change_no // the nav's last focus change scrolled to

	/// update ----------------------------------------------------------------

	// react to the user's input on the board, with the navs of the last build.
	e.update = function() {

		cs = null
		col_cs = null
		reveal_group_ri = null
		if (!nav.ready || !nav.is_grouped)
			return

		let field = nav.group_cols[0].field
		let card_h_px = ui.em(nav.card_h)

		let drag_key = ui.capture_match(id+'.cards.')
		let drag_id = drag_key != null ? id+'.cards.'+drag_key : null
		let was_moved = ui.captured(drag_id)?.moved
		cs = drag_id != null ? ui.drag(drag_id) : null
		if (cs?.moved && !was_moved) {
			let reason = nav.row_move_disabled_reason()
			if (reason != null) {
				ui.toast(reason)
				cs.cancel = true
				cs = null
			}
		}

		// drop the dragged card into the target found on the previous frame.
		if (cs?.drop) {
			if (cs.moved && cs.group_ri != null)
				nav.move_rows([cs.ri], cs.at_ri, cs.group_ri, {input: true})
			cs = null
		}
		if (cs)
			cs.group_ri = null // set again by the column under the pointer

		// move the dragged column's list to the target found on the previous
		// frame.
		let col_key = lists_nav ? ui.capture_match(id+'.header.') : null
		col_cs = col_key != null ? ui.drag(id+'.header.'+col_key, 'x') : null
		if (col_cs?.drop) {
			if (col_cs.moved && col_cs.is_move)
				lists_nav.move_rows([col_cs.list_ri], col_cs.at_ri,
					lists_nav.parent_ri[col_cs.list_ri], {input: true})
			col_cs = null
		}

		if (ui.focused(id))
			focus_card_by_key(id, nav, card_h_px, field, lists_nav)

		// F2 or Enter: open the row form of the focused card.
		if (ui.focused(id) && (ui.keydown('f2') || ui.keydown('enter')))
			ui.open_row_form(nav, id)

		// double click on a card: open the row form of the card focused on the
		// first click.
		if (ui.dblclick && ui.hit_match(id+'.cards.') != null)
			ui.open_row_form(nav, id)

		// Delete: unmark the marked selected cards, or if none is marked, mark
		// the selected cards for deletion.
		if (ui.focused(id) && ui.keydown('delete') && !ui.keypressed('shift')
			&& !nav.undelete_selected_rows({input: true})) {
			let ris = [] // selected rows
			nav.each_selected_row(ri => ris.push(ri))
			nav.remove_rows(ris, 'delete', {input: true, refocus: true})
		}

		// Insert: add a card before the focused card and open the row form here.
		if (ui.focused(id) && ui.keydown('insert')
			&& nav.insert_rows([null], nav.focused_ri, {input: true, focus_it: true}).length
			&& nav.row_form?.owner_id != id)
			ui.open_row_form(nav, id)

		if (ui.focused(id) && ui.keydown('ctrl s'))
			nav.save()

		if (ui.focused(id) && ui.keydown('ctrl r'))
			nav.reload()

		// Ctrl+Z: revert the selected cards.
		if (ui.focused(id) && ui.keydown('ctrl z'))
			nav.revert_selected_cells({input: true, refocus: true})

		// Ctrl+A: select the focused card's column, or all cards if it is
		// selected already.
		if (ui.focused(id) && ui.keydown('ctrl a')) {
			if (nav.are_siblings_selected())
				nav.select_all_cells()
			else
				nav.select_sibling_cells()
		}

		// Escape: remove the focused card if it is new and has no edits. Escape
		// belongs to the board, as in the grid, so no cancel button is clicked.
		ui.capture_escape(id)
		let focused_ri = nav.focused_ri
		if (ui.focused(id) && ui.keydown('escape') && focused_ri != null
			&& nav.is_new(focused_ri) && !nav.is_row_edited(focused_ri))
			nav.remove_rows([focused_ri], 'delete', {input: true, refocus: true})

		// when the nav's focus changed, the focused card is scrolled into view
		// in its column, and the column on the board when built.
		if (focus_change_no != nav.focus_change_no) {
			focus_change_no = nav.focus_change_no
			let ri = nav.focused_ri
			if (ri != null && !nav.is_group_row(ri)) {
				let group_ri = nav.parent_ri[ri]
				let key = nav.cell_val(group_ri, field.name)
				let k = nav.visible_i[ri] - nav.visible_i[group_ri] - 1 // card index
				ui.scroll_to_view_rect(id+'.'+key, 0, k * card_h_px, 0, card_h_px)
				reveal_group_ri = group_ri
			}
		}

	}

	/// build -----------------------------------------------------------------

	e.build = function(id, nav1, col_w, lists_nav1) {

		nav = nav1
		lists_nav = lists_nav1
		nav.check_dependencies()

		// one focusable for the board; the focused card is the nav's focused row.
		ui.focusable(id)

		if (!nav.ready || !nav.is_grouped) {
			ui.stack('', 1)
			ui.end_stack()
			return
		}

		let n = nav.visible_n
		let card_h_px = ui.em(nav.card_h)
		let col_w_px = ui.em(col_w ?? 20)
		let sp2 = ui.sp2()

		let board_i = ui.stack(id, 0)
		ui.sb(id+'.board', 0)
			ui.m(ui.sp1())
			ui.h(0, sp2)

			if (lists_nav) {

				// a column for each selected list that has a group, in the
				// lists nav's display order. A list selected while the cards
				// reload, or a new list, has no group yet.
				let pk_name = lists_nav.pk_fields[0].name
				let list_n = lists_nav.visible_n
				let list_ris = lists_nav.visible_ris
				ui.measure(id+'.cols') // for the dragged column's target

				let col_k = 0 // columns built
				let col_x = ui.state_of(id+'.cols', 'x') // next column's x, no space
				let space_k // slot of the space among the columns built
				for (let i = 0; i < list_n; i++) {
					let list_ri = list_ris[i]
					let group_ri = list_group_ri(lists_nav, list_ri, pk_name, nav)
					if (group_ri == null)
						continue
					let key = lists_nav.cell_val(list_ri, pk_name)

					// start dragging the pressed column, from its last frame's
					// rect.
					if (col_cs?.drag && ui.captured_id == id+'.header.'+key) {
						let col_s = ui.state_of(id+'.col.'+key)
						col_cs.list_ri = list_ri
						col_cs.grab_x = ui.mx0 - col_s.x
						col_cs.y = col_s.y
						col_cs.col_w = col_s.w
						col_cs.h = col_s.h
						col_cs.col_k = col_k // its slot, which is no move
					}

					// the dragged column is left out. The space is placed
					// before the first column whose middle is past the dragged
					// column's left edge. Positions are summed from the last
					// frame's widths because the columns were shifted by the
					// last frame's space.
					if (col_cs?.moved) {
						if (list_ri == col_cs.list_ri)
							continue
						let w = ui.state_of(id+'.col.'+key, 'w')
						if (space_k == null && ui.mx - col_cs.grab_x < col_x + w / 2) {
							space_k = col_k
							col_cs.at_ri = list_ri
							ui.min_w(col_cs.col_w)
							ui.box()
						}
						col_x += w + sp2
					}

					if (group_ri == reveal_group_ri)
						ui.scroll_to_view_next_box()
					build_column(id, nav, nav.visible_i[group_ri], card_h_px,
						col_w_px, cs, lists_nav, list_ri)
					col_k++
				}
				if (col_cs?.moved) {
					if (space_k == null) { // after the last column
						space_k = col_k
						col_cs.at_ri = null
						ui.min_w(col_cs.col_w)
						ui.box()
					}
					col_cs.is_move = space_k != col_cs.col_k
				}

			} else {

				// a column for each group row in visible_ris.
				let vri = 0
				while (vri < n) {
					if (nav.visible_ris[vri] == reveal_group_ri)
						ui.scroll_to_view_next_box()
					vri = build_column(id, nav, vri, card_h_px, col_w_px, cs)
				}

			}
				ui.box()
			ui.end_h()
		ui.end_sb()
		ui.end_stack()

		if (cs?.moved) {
			let x = ui.mx - cs.grab_x
			let y = ui.my - cs.grab_y
			ui.popup('', 'drag', 'screen', 'it', '[', null, null, x, y)
			ui.nohit()
				ui.min_wh(cs.card_w, card_h_px)
				ui.stack('', 0, 's', 't', false, true, true)
					nav.build_card(nav, cs.ri)
				ui.end_stack()
			ui.end_popup()
		}

		// the dragged column, moving along x only, at its size on the press
		// frame.
		if (col_cs?.moved) {
			let x = ui.mx - col_cs.grab_x
			let key = lists_nav.cell_val(col_cs.list_ri, lists_nav.pk_fields[0].name)
			let group_ri = nav.top_group_ri(key)
			ui.popup('', 'drag', 'screen', 'it', '[', null, null, x, col_cs.y)
			ui.nohit()
				ui.min_h(col_cs.h)
				build_column(id, nav, nav.visible_i[group_ri], card_h_px,
					col_cs.col_w, null, lists_nav, col_cs.list_ri)
			ui.end_popup()
		}

		ui.row_form(nav, id, board_i)

	}

	return e
}

ui.kanban = ui.stateful_widget(create_kanban)

//// COLOR TAGS --------------------------------------------------------------

let lookup_vals = [] // the vals of ln.lookup() in build_color_tags()

// field.build() for an id_list field: the name of each id in a box filled
// with the color in the lookup row's col field.color_col, or with a light
// border if the row has no color. Without opt, return the names as text.
ui.build_color_tags = function(v, opt) {
	if (!opt)
		return this.to_text(v)
	build_color_tag_boxes(this, v, opt.fr, opt.align)
	return true
}

// field.build_value() for an id_list field: the boxes of build_color_tags()
// for a list of ids, the name as text for a single id.
ui.build_color_tags_value = function(v, field, fr, align, valign, max_w) {
	if (isarray(v))
		build_color_tag_boxes(field, v, fr, align)
	else
		ui.text('', field.to_text(v), fr, align, valign, max_w)
}

function build_color_tag_boxes(field, v, fr, align) {
	let ln = field.lookup_nav
	let name_field = ln.ready && ui.lookup_name_field(field, ln)
	let val_field = name_field && ui.lookup_val_field(field, ln)
	let color_field = val_field && ln.all_fields_map[field.color_col]
	ui.color('text', 'active')
	ui.h(fr ?? 0, ui.sp(), align, 'c')
		for (let i = 0; i < v.length; i++) {
			let id = v[i]
			let ln_ri = null
			if (val_field) {
				lookup_vals[0] = id
				ln_ri = ln.lookup(val_field.name, lookup_vals)
			}
			let s = ui.lookup_row_name_text(ln, ln_ri, name_field, id)
			let color = ln_ri != null && color_field
				? ln.cell_input_val(ln_ri, color_field.fi) : null
			ui.p(ui.sp(), 0)
			ui.stack('', 0)
				if (color != null)
					ui.bb(':' + color, null, 1, null, null, ui.sp05())
				else
					ui.bb(null, null, 1, 'light', null, ui.sp05())
				ui.repeat_color()
				ui.text('', s, 0, align, 'c')
			ui.end_stack()
		}
	ui.end_h()
}

}()) // module function
