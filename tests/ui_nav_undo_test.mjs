// Undo and redo of user edits, pastes, inserts, deletes, undeletes and moves.
import {chromium} from '/usr/local/lib/node_modules/playwright/index.mjs'
import http from 'node:http'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = http.createServer(async (req, res) => {
	try {
		if (req.url == '/probe.html') {
			res.setHeader('Content-Type', 'text/html')
			res.end('<!doctype html><script src="glue.js" global></script>'
				+ '<script src="ui.js"></script>'
				+ '<script src="ui_field.js"></script>'
				+ '<script src="ui_nav.js"></script>'
				+ '<script>ui.main = function() {}</script>')
		} else {
			res.setHeader('Content-Type', 'application/javascript')
			res.end(await fs.readFile(new URL('../www'+req.url, import.meta.url)))
		}
	} catch {
		res.writeHead(404).end()
	}
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({channel: 'chrome', headless: true})
try {
	const page = await browser.newPage()
	const errors = [] // browser error messages
	page.on('pageerror', error => errors.push(error.message))
	await page.goto(`http://127.0.0.1:${server.address().port}/probe.html`)
	await page.waitForFunction(() => ui._frame_drawn)
	const results = await page.evaluate(() => new Promise((resolve, reject) => {
		ui.main = function() {
			try {
				const results = {} // case name -> observed nav state
				function make_nav(id, opt, rowset_opt) {
					let nav = ui.nav(id, opt)
					let rowset = assign({
						fields: [
							{name: 'id', type: 'number'},
							{name: 'parent_id', type: 'number'},
							{name: 'pos', type: 'number'},
							{name: 'text'},
						],
						pk: 'id',
						rows: [
							[1, null, 1, 'a'],
							[2, null, 2, 'b'],
							[3, null, 3, 'c'],
							[4, 1, 4, 'd'],
						],
					}, rowset_opt)
					nav.load(rowset)
					return nav
				}
				const input = nav => ({input: nav})
				function ids(nav) {
					let fi = nav.all_fields_map.id.fi
					let text_fi = nav.all_fields_map.text.fi
					return Array.from(nav.visible_ris.slice(0, nav.visible_n),
						ri => nav.cell_input_val(ri, fi)
							?? nav.cell_input_val(ri, text_fi))
				}
				function text(nav, id) {
					let ri = nav.lookup('id', [id])
					return nav.cell_input_val(ri, nav.all_fields_map.text.fi)
				}

				// cell edits; undo writes over a programmatic set.
				{
					let nav = make_nav('cells')
					let text_fi = nav.all_fields_map.text.fi
					let ri1 = nav.lookup('id', [1])
					let ri2 = nav.lookup('id', [2])
					nav.set_cell_val(ri1, text_fi, 'a1', input(nav))
					nav.set_cell_val(ri2, text_fi, 'b1', input(nav))
					nav.set_cell_val(ri2, text_fi, 'b2') // not recorded
					let undo1 = nav.undo() // undoes b1 over b2
					let after_undo = [text(nav, 1), text(nav, 2)]
					let redo1 = nav.redo()
					let after_redo = [text(nav, 1), text(nav, 2)]
					nav.undo()
					nav.undo()
					results.cells = {
						undo1, after_undo, redo1, after_redo,
						after_undo2: [text(nav, 1), text(nav, 2)],
						undo_none: nav.undo(),
					}
				}

				// undo after a save turns the saved value into a pending edit.
				{
					let nav = make_nav('save', null, {
						save: ({rows}) => ({rows: rows.map(() => ({}))}),
					})
					let text_fi = nav.all_fields_map.text.fi
					let ri1 = nav.lookup('id', [1])
					nav.set_cell_val(ri1, text_fi, 'a1', input(nav))
					nav.save()
					let modified_saved = nav.modified_n
					nav.undo()
					results.save = {
						modified_saved, text1: text(nav, 1),
						is_modified: nav.is_cell_modified(ri1, text_fi),
						modified_n: nav.modified_n,
					}
				}

				// a revert is undoable; a canceled edit keeps the redo stack.
				{
					let nav = make_nav('revert')
					let text_fi = nav.all_fields_map.text.fi
					let ri1 = nav.lookup('id', [1])
					nav.set_cell_val(ri1, text_fi, 'a1', input(nav))
					nav.revert_cell(ri1, text_fi, input(nav))
					let text_reverted = text(nav, 1)
					nav.undo()
					let text_undo = text(nav, 1)
					nav.undo()
					nav.focus_cell(ri1, text_fi)
					nav.enter_edit()
					nav.set_cell_val(ri1, text_fi, 'typed', input(nav))
					nav.exit_edit({cancel: true})
					let text_canceled = text(nav, 1)
					let redo = nav.redo()
					let text_redo = text(nav, 1)
					nav.enter_edit()
					nav.set_cell_val(ri1, text_fi, 'typed', input(nav))
					nav.set_cell_val(ri1, text_fi, 'typed2', input(nav))
					nav.exit_edit()
					nav.undo() // the whole edit session
					results.revert = {
						text_reverted, text_undo, text_canceled, redo, text_redo,
						text_session_undo: text(nav, 1),
						redo_none: nav.redo() && nav.redo() && nav.redo(),
					}
				}

				// insert, edit the new row, then undo both and redo both.
				{
					let nav = make_nav('insert')
					let text_fi = nav.all_fields_map.text.fi
					let ri3 = nav.lookup('id', [3])
					let [ri] = nav.insert_rows([[10, null, null, 'new']], ri3,
						input(nav))
					nav.set_cell_val(ri, text_fi, 'typed', input(nav))
					let ids0 = ids(nav)
					nav.undo()
					let text_undo = text(nav, 10)
					nav.undo()
					let ids_undo = ids(nav)
					nav.redo()
					let ids_redo = ids(nav)
					let text_redo1 = text(nav, 10)
					nav.redo()
					results.insert = {
						ids0, text_undo, ids_undo, ids_redo, text_redo1,
						text_redo2: text(nav, 10), modified_n: nav.modified_n,
					}
				}

				// delete an edited new row, then bring it back in its place.
				{
					let nav = make_nav('delete_new')
					let text_fi = nav.all_fields_map.text.fi
					let ri2 = nav.lookup('id', [2])
					let [ri] = nav.insert_rows([[10, null, null, 'new']], ri2,
						input(nav))
					nav.set_cell_val(ri, text_fi, 'typed', input(nav))
					nav.remove_rows([ri], 'delete', input(nav))
					let ids_deleted = ids(nav)
					nav.undo()
					let ids_undo = ids(nav)
					let text_undo = text(nav, 10)
					nav.undo() // the edit, on the row created again
					let text_undo2 = text(nav, 10)
					nav.redo()
					nav.redo()
					results.delete_new = {
						ids_deleted, ids_undo, text_undo, text_undo2,
						ids_redo: ids(nav),
					}
				}

				// delete and undelete a saved row.
				{
					let nav = make_nav('delete_saved')
					let ri2 = nav.lookup('id', [2])
					nav.remove_rows([ri2], 'delete', input(nav))
					let removed = nav.is_removed(ri2)
					nav.remove_rows([ri2], 'undelete', input(nav))
					let undeleted = nav.is_removed(ri2)
					nav.undo()
					let undo1 = nav.is_removed(ri2)
					nav.undo()
					let undo2 = nav.is_removed(ri2)
					nav.redo()
					results.delete_saved = {
						removed, undeleted, undo1, undo2,
						redo1: nav.is_removed(ri2), modified_n: nav.modified_n,
					}
				}

				// removing an untouched inserted row leaves no history.
				{
					let nav = make_nav('pair')
					let text_fi = nav.all_fields_map.text.fi
					let ri1 = nav.lookup('id', [1])
					nav.set_cell_val(ri1, text_fi, 'a1', input(nav))
					let [ri] = nav.insert_rows([null], null, input(nav))
					nav.remove_rows([ri], 'delete', input(nav))
					let ids_removed = ids(nav)
					let redo = nav.redo()
					nav.undo() // the edit of row 1
					results.pair = {
						ids_removed, redo, text1: text(nav, 1), ids: ids(nav),
						undo_none: nav.undo(),
					}
				}

				// insert after save is committed: undo leaves the row.
				{
					let nav = make_nav('saved_insert', null, {
						save: ({rows}) => ({rows: rows.map(() => ({}))}),
					})
					nav.insert_rows([[10, null, null, 'new']], null, input(nav))
					nav.save()
					results.saved_insert = {
						undo: nav.undo(), ids: ids(nav),
					}
				}

				// paste past the last row inserts rows; one undo removes them.
				{
					let nav = make_nav('paste')
					let ri3 = nav.lookup('id', [3])
					nav.focus_cell(ri3, nav.all_fields_map.text.fi)
					let ids0 = ids(nav)
					nav.paste_cells('x\ny\nz\nw')
					let ids_pasted = ids(nav)
					nav.undo()
					let ids_undo = ids(nav)
					let text3 = text(nav, 3)
					nav.redo()
					results.paste = {
						ids0, ids_pasted, ids_undo, text3, ids_redo: ids(nav),
					}
				}

				// move with a pos column.
				{
					let nav = make_nav('move_pos', null, {pos_col: 'pos'})
					let ri3 = nav.lookup('id', [3])
					let ri1 = nav.lookup('id', [1])
					let moved = nav.move_rows([ri3], ri1, nav.parent_ri[ri1],
						input(nav))
					let ids_moved = ids(nav)
					nav.undo()
					let ids_undo = ids(nav)
					let modified_undo = nav.modified_n
					nav.redo()
					results.move_pos = {
						moved, ids_moved, ids_undo, modified_undo,
						ids_redo: ids(nav),
					}
				}

				// parent change in a tree without a pos column.
				{
					let nav = make_nav('move_tree', {can_change_parent: true}, {
						fields: [
							{name: 'id', type: 'number', readonly: true},
							{name: 'parent_id', type: 'number'},
							{name: 'pos', type: 'number'},
							{name: 'text'},
						],
						id_col: 'id', parent_col: 'parent_id', can_add_rows: false,
					})
					let id_fi = nav.all_fields_map.id.fi
					let tree_ids = () => Array.from(nav.tree_ris.slice(0, nav.tree_n),
						ri => nav.cell_input_val(ri, id_fi))
					let ri2 = nav.lookup('id', [2])
					let ri3 = nav.lookup('id', [3])
					let ids0 = tree_ids()
					let moved = nav.move_rows([ri2], null, ri3, input(nav))
					let parent_moved = nav.parent_ri[ri2] == ri3
					nav.undo()
					let ids_undo = tree_ids()
					let parent_undo = nav.parent_ri[ri2]
					nav.redo()
					results.move_tree = {
						ids0, moved, parent_moved, ids_undo, parent_undo,
						parent_redo: nav.parent_ri[ri2] == ri3,
					}
				}
				resolve(results)
			} catch (err) {
				reject(err.stack)
			}
		}
		ui.animate()
	}))
	assert.deepEqual(errors, [])
	const r = results

	assert.equal(r.cells.undo1, true)
	assert.deepEqual(r.cells.after_undo, ['a1', 'b'])
	assert.equal(r.cells.redo1, true)
	assert.deepEqual(r.cells.after_redo, ['a1', 'b1'])
	assert.deepEqual(r.cells.after_undo2, ['a', 'b'])
	assert.equal(r.cells.undo_none, false)

	assert.deepEqual(r.save, {
		modified_saved: 0, text1: 'a', is_modified: true, modified_n: 1,
	})

	assert.deepEqual(r.revert, {
		text_reverted: 'a', text_undo: 'a1', text_canceled: 'a', redo: true,
		text_redo: 'a1', text_session_undo: 'a1', redo_none: false,
	})

	assert.deepEqual(r.insert.ids0, [1, 2, 10, 3, 4])
	assert.equal(r.insert.text_undo, 'new')
	assert.deepEqual(r.insert.ids_undo, [1, 2, 3, 4])
	assert.deepEqual(r.insert.ids_redo, [1, 2, 10, 3, 4])
	assert.equal(r.insert.text_redo1, 'new')
	assert.equal(r.insert.text_redo2, 'typed')
	assert.equal(r.insert.modified_n, 1)

	assert.deepEqual(r.delete_new.ids_deleted, [1, 2, 3, 4])
	assert.deepEqual(r.delete_new.ids_undo, [1, 10, 2, 3, 4])
	assert.equal(r.delete_new.text_undo, 'typed')
	assert.equal(r.delete_new.text_undo2, 'new')
	assert.deepEqual(r.delete_new.ids_redo, [1, 2, 3, 4])

	assert.deepEqual(r.delete_saved, {
		removed: true, undeleted: false, undo1: true, undo2: false,
		redo1: true, modified_n: 1,
	})

	assert.deepEqual(r.pair.ids_removed, [1, 2, 3, 4])
	assert.equal(r.pair.redo, false)
	assert.equal(r.pair.text1, 'a')
	assert.deepEqual(r.pair.ids, [1, 2, 3, 4])
	assert.equal(r.pair.undo_none, false)

	assert.equal(r.saved_insert.undo, true)
	assert.deepEqual(r.saved_insert.ids, [1, 2, 3, 4, 10])

	assert.deepEqual(r.paste.ids0, [1, 2, 3, 4])
	assert.equal(r.paste.ids_pasted.length, 6)
	assert.deepEqual(r.paste.ids_undo, [1, 2, 3, 4])
	assert.equal(r.paste.text3, 'c')
	assert.deepEqual(r.paste.ids_redo, r.paste.ids_pasted)

	assert.equal(r.move_pos.moved, true)
	assert.deepEqual(r.move_pos.ids_moved, [3, 1, 2, 4])
	assert.deepEqual(r.move_pos.ids_undo, [1, 2, 3, 4])
	assert.equal(r.move_pos.modified_undo, 0)
	assert.deepEqual(r.move_pos.ids_redo, [3, 1, 2, 4])

	assert.equal(r.move_tree.moved, true)
	assert.equal(r.move_tree.parent_moved, true)
	assert.deepEqual(r.move_tree.ids0, [1, 4, 2, 3])
	// without a pos column, undo restores the parent, not the sibling order.
	assert.deepEqual(r.move_tree.ids_undo, [1, 4, 3, 2])
	assert.equal(r.move_tree.parent_undo, 0xffffffff)
	assert.equal(r.move_tree.parent_redo, true)

	console.log('Undo: cells, inserts, new and saved row deletes, undeletes,'
		+ ' insert-remove pairs, saved inserts, saves, reverts, edit sessions,'
		+ ' pastes and moves passed.')
} finally {
	await browser.close()
	server.close()
}
