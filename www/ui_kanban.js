/*

	UI kanban board: a nav grouped by one lookup column,
	shown as one column of cards per lookup row.
	Written by Cosmin Apreutesei. Public Domain.

	ui.kanban(id, nav, card_h, build_card, col_w=20)

	card_h and col_w are in em. build_card(ri) builds the content of the card of
	row ri. The nav must be created with start_expanded true. Rows grouped under
	a key that the lookup nav doesn't have are not shown. The user drags cards
	within a column and between columns.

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
	let nav        = a[i+FRAME_ARGS_I+0]
	let vri0       = a[i+FRAME_ARGS_I+1] // first card's index in visible_ris
	let card_n     = a[i+FRAME_ARGS_I+2]
	let card_h     = a[i+FRAME_ARGS_I+3]
	let build_card = a[i+FRAME_ARGS_I+4]
	let cards_id   = a[i+FRAME_ARGS_I+5]
	let cs         = a[i+FRAME_ARGS_I+6] // capture state of a dragged card
	let ris = nav.visible_ris

	// start dragging the pressed card.
	if (cs?.drag && ui.captured_id == cards_id) {
		let k = floor((ui.my0 - y) / card_h)
		cs.ri = ris[vri0 + k]
		cs.k = k
		cs.grab_x = ui.mx0 - x
		cs.grab_y = ui.my0 - y - k * card_h
		cs.card_w = w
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
		ui.stack('', 0, 's', 't', false, true, true)
			build_card(ris[vri0 + j])
		ui.end_stack()
	}
	ui.end_stack()
}

ui.kanban = function(id, nav, card_h, build_card, col_w) {

	nav.check_dependencies()

	if (!nav.ready || !nav.is_grouped) {
		ui.stack('', 1)
		ui.end_stack()
		return
	}

	let field = nav.group_cols[0].field
	let ris = nav.visible_ris
	let n = nav.visible_n
	let card_h_px = ui.em(card_h)
	let col_w_px = ui.em(col_w ?? 20)
	let sp2 = ui.sp2()

	// drop the dragged card into the target found on the previous frame.
	let drag_key = ui.capture_match(id+'.cards.')
	let cs = drag_key != null ? ui.drag(id+'.cards.'+drag_key) : null
	if (cs?.drop) {
		if (cs.moved && cs.group_ri != null)
			nav.move_rows([cs.ri], cs.at_ri, cs.group_ri, {input: true})
		cs = null
	}
	if (cs)
		cs.group_ri = null // set again by the column under the pointer

	ui.sb(id, 0)
		ui.h(0, sp2)

			// a column for each group row in visible_ris, with the rows up to
			// the next group row as its cards.
			let end_vri // visible index of the next group row
			for (let vri = 0; vri < n; vri = end_vri) {
				let group_ri = ris[vri]
				end_vri = vri + 1
				while (end_vri < n && !nav.is_group_row(ris[end_vri]))
					end_vri++

				let key = nav.cell_val(group_ri, field.name)
				if (nav.lookup_val(group_ri, field, key) == null)
					continue

				let card_n = end_vri - vri - 1
				ui.min_w(col_w_px)
				ui.v(0)
					ui.bb('bg1')
					ui.p(sp2)
					ui.h(0)
						nav.build_group_label(group_ri, 0, build_opt)
					ui.end_h()
					ui.sb(id+'.'+key, 1, 'hide', 'auto')
						// while dragging, room for the space in any column.
						ui.min_h((cs?.moved ? card_n + 1 : card_n) * card_h_px)
						ui.frame(noop, on_cards_frame, 1, 's', 't',
							nav, vri + 1, card_n, card_h_px, build_card,
							id+'.cards.'+key, cs)
					ui.end_sb()
				ui.end_v()
			}
			ui.box()
		ui.end_h()
	ui.end_sb()

	if (cs?.moved) {
		let x = ui.mx - cs.grab_x
		let y = ui.my - cs.grab_y
		ui.popup('', 'drag', 'screen', 'it', '[', null, null, x, y)
		ui.nohit()
			ui.min_wh(cs.card_w, card_h_px)
			ui.stack('', 0, 's', 't', false, true, true)
				build_card(cs.ri)
			ui.end_stack()
		ui.end_popup()
	}

}

}()) // module function
