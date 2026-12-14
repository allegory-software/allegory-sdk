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
				// rows: [[id, status, pos, amount], ...]
				function make_nav(id, rows, group_by, is_status_readonly) {
					let nav = ui.nav(id)
					let rowset = { // grouped rowset with a pos column
						fields: [
							{name: 'id', type: 'number', not_null: true,
								readonly: true},
							{name: 'status', readonly: is_status_readonly},
							{name: 'pos', type: 'number'},
							{name: 'amount', type: 'number'},
						],
						pk: 'id',
						pos_col: 'pos',
						start_expanded: true,
						rows: rows,
						save: req => ({rows: req.rows.map(() => ({}))}),
					}
					nav.load(rowset)
					nav.set_group_by(group_by)
					return {nav, rowset}
				}
				// -> [[key, id, ...], ...]: each group's key and its rows' ids,
				// in display order.
				function groups(nav, key_col) {
					let key_fi = nav.all_fields_map[key_col].fi
					let id_fi = nav.all_fields_map.id.fi
					let out = []
					for (let i = 0; i < nav.visible_n; i++) {
						let ri = nav.visible_ris[i]
						if (nav.is_group_row(ri))
							out.push([nav.cell_input_val(ri, key_fi)])
						else
							out.at(-1).push(nav.cell_input_val(ri, id_fi))
					}
					return out
				}
				let rows = [
					[1, 'A', 1, 5],
					[2, 'A', 2, 7],
					[3, 'A', 3, 15],
					[4, 'B', 4, 20],
					[5, 'C', 5, 30],
				]
				{
					let {nav, rowset} = make_nav('moves', rows, 'status')
					let r = {} // observed state by step
					let ri = id => nav.lookup('id', [id])
					let status_fi = nav.all_fields_map.status.fi
					let group_a = nav.parent_ri[ri(1)]
					let group_b = nav.parent_ri[ri(4)]
					let group_c = nav.parent_ri[ri(5)]

					r.reorder = nav.move_rows([ri(3)], ri(1), group_a)
					r.after_reorder = groups(nav, 'status')

					r.to_end = nav.move_rows([ri(1)], null, group_b, {input: true})
					r.after_to_end = groups(nav, 'status')
					r.moved_status = nav.cell_input_val(ri(1), status_fi)

					// select from group C's row to row 5, then empty group C.
					let amount_fi = nav.all_fields_map.amount.fi
					nav.focus_cell(group_c, amount_fi)
					nav.focus_cell(ri(5), amount_fi, 'expand')
					r.group_selected = nav.is_cell_selected(group_c, amount_fi)
					r.emptying = nav.move_rows([ri(5)], ri(2), group_a)
					r.after_emptying = groups(nav, 'status')
					r.focused_id = nav.cell_input_val(nav.focused_ri,
						nav.all_fields_map.id.fi)
					r.moved_selected = nav.is_cell_selected(ri(5), amount_fi)

					nav.set_order_by(null)
					r.after_sort = groups(nav, 'status')

					nav.merge_rows({rows: [[4, 'C', 4, 20]]})
					r.after_key_merge = groups(nav, 'status')
					nav.merge_rows({rows: [[6, 'D', 6, 40]]})
					r.after_add_merge = groups(nav, 'status')

					nav.reload_rowset(rowset)
					r.after_reload = groups(nav, 'status')

					nav.revert_row(ri(1))
					r.after_revert_row = groups(nav, 'status')

					nav.revert_changes()
					r.after_revert_all = groups(nav, 'status')
					r.modified_n = nav.modified_n
					results.moves = r
				}
				{
					let {nav} = make_nav('save', rows, 'status')
					let ri = id => nav.lookup('id', [id])
					let status_fi = nav.all_fields_map.status.fi
					nav.move_rows([ri(1)], null, nav.parent_ri[ri(4)])
					let group_ris0 = nav.group_ris
					nav.save()
					results.save = {
						groups: groups(nav, 'status'),
						modified_n: nav.modified_n,
						stored_status: nav.cell_val(ri(1), 'status'),
						kept_groups: nav.group_ris == group_ris0,
					}
				}
				{
					let {nav} = make_nav('range', rows, 'amount/10')
					let ri = id => nav.lookup('id', [id])
					results.range = {
						other_group: nav.move_rows([ri(1)], null,
							nav.parent_ri[ri(3)]),
						reorder: nav.move_rows([ri(2)], ri(1), nav.parent_ri[ri(1)]),
						groups: groups(nav, 'amount'),
					}
				}
				{
					let rows = [[1, 'A', 1, 5], [2, 'B', 2, 7], [3, 'A', 3, 15]]
					let {nav} = make_nav('levels', rows, 'amount/10 > status')
					let ri = id => nav.lookup('id', [id])
					let status_fi = nav.all_fields_map.status.fi
					let amount_fi = nav.all_fields_map.amount.fi
					let range0 = nav.parent_ri[nav.parent_ri[ri(1)]]
					results.levels = {
						to_upper: nav.move_rows([ri(2)], null, range0),
						to_other_range: nav.move_rows([ri(2)], null,
							nav.parent_ri[ri(3)]),
						same_range: nav.move_rows([ri(1)], null, nav.parent_ri[ri(2)]),
						status: nav.cell_input_val(ri(1), status_fi),
						amount: nav.cell_input_val(ri(1), amount_fi),
						groups: groups(nav, 'status'),
					}
				}
				{
					let {nav} = make_nav('readonly', rows, 'status', true)
					let ri = id => nav.lookup('id', [id])
					let group_b = nav.parent_ri[ri(4)]
					results.readonly = {
						user_change: nav.move_rows([ri(1)], null, group_b,
							{input: true}),
						user_reorder: nav.move_rows([ri(2)], ri(1),
							nav.parent_ri[ri(1)], {input: true}),
						app_change: nav.move_rows([ri(1)], null, group_b),
					}
				}
				{
					// the cards' status param takes the statuses selected in a
					// master nav, published under a widget id as a grid does.
					let master_nav = ui.nav('statuses')
					master_nav.load({
						fields: [{name: 'id', not_null: true}],
						pk: 'id',
						rows: [['A'], ['B'], ['C'], ['D']],
					})
					ui.state('statuses_grid').nav = master_nav
					let nav = ui.nav('empty_groups', {
						param_bindings: {status: 'statuses_grid'},
					})
					nav.load({
						fields: [
							{name: 'id', type: 'number', not_null: true},
							{name: 'status'},
							{name: 'pos', type: 'number'},
						],
						pk: 'id', pos_col: 'pos',
						rows: [[1, 'A', 1], [2, 'A', 2], [3, 'B', 3], [4, 'X', 4],
							[5, null, 5]],
						params: {status: {for_cols: 'status'}},
						group_by: 'status',
						start_expanded: true,
						keep_empty_groups: true,
					})
					let ri = id => nav.lookup('id', [id])
					let mri = id => master_nav.lookup('id', [id])
					let master_fi = master_nav.all_fields_map.id.fi
					let r = {} // observed state by step
					master_nav.focus_cell(mri('B'), master_fi)
					master_nav.focus_cell(mri('C'), master_fi, 'expand')
					nav.check_dependencies()
					r.groups = groups(nav, 'status')
					let group_c = nav.group_ris.find(g =>
						nav.cell_val(g, 'status') == 'C')
					r.emptying = nav.move_rows([ri(3)], null, group_c)
					r.after_emptying = groups(nav, 'status')
					master_nav.focus_cell(mri('C'), master_fi)
					master_nav.focus_cell(mri('D'), master_fi, 'expand')
					nav.check_dependencies()
					r.after_param_change = groups(nav, 'status')
					let group_d = nav.group_ris.find(g => nav.cell_val(g, 'status') == 'D')
					let [new_ri] = nav.insert_rows([[6]], group_d, {input: true})
					r.inserted_status = nav.cell_input_val(new_ri, nav.all_fields_map.status.fi)
					r.after_insert = groups(nav, 'status')
					results.empty_groups = r
				}
				resolve(results)
			} catch (error) {
				reject(error)
			}
			ui.main = function() {}
		}
		ui.animate()
	}))
	assert.deepEqual(results.moves, {
		reorder: true,
		after_reorder: [['A', 3, 1, 2], ['B', 4], ['C', 5]],
		to_end: true,
		after_to_end: [['A', 3, 2], ['B', 4, 1], ['C', 5]],
		moved_status: 'B',
		group_selected: true,
		emptying: true,
		after_emptying: [['A', 3, 5, 2], ['B', 4, 1]],
		focused_id: 5,
		moved_selected: true,
		after_sort: [['A', 3, 5, 2], ['B', 4, 1]],
		after_key_merge: [['A', 3, 5, 2], ['B', 1], ['C', 4]],
		after_add_merge: [['A', 3, 5, 2], ['B', 1], ['C', 4], ['D', 6]],
		after_reload: [['A', 3, 5, 2], ['B', 4, 1]],
		after_revert_row: [['A', 3, 5, 1, 2], ['B', 4]],
		after_revert_all: [['A', 1, 2, 3], ['B', 4], ['C', 5]],
		modified_n: 0,
	})
	assert.deepEqual(results.save, {
		groups: [['A', 2, 3], ['B', 4, 1], ['C', 5]],
		modified_n: 0, stored_status: 'B', kept_groups: true,
	})
	assert.deepEqual(results.range, {
		other_group: false, reorder: true,
		groups: [[0, 2, 1], [10, 3], [20, 4], [30, 5]],
	})
	assert.deepEqual(results.levels, {
		to_upper: false, to_other_range: false, same_range: true,
		status: 'B', amount: 5,
		groups: [[null], ['B', 2, 1], [null], ['A', 3]],
	})
	assert.deepEqual(results.readonly, {
		user_change: false, user_reorder: true, app_change: true,
	})
	assert.deepEqual(results.empty_groups, {
		groups: [['B', 3], ['C']],
		emptying: true,
		after_emptying: [['B'], ['C', 3]],
		after_param_change: [['C', 3], ['D']],
		inserted_status: 'D',
		after_insert: [['C', 3], ['D', 6]],
	})
	assert.deepEqual(errors, [])
	console.log('Grouped moves: reorder, change of group, emptied group, '
		+ 'regroup, merge, reload, revert, save, refusals and param groups '
		+ 'passed.')
} finally {
	await browser.close()
	await new Promise(resolve => server.close(resolve))
}
