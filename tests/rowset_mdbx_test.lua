require'rowset_mdbx'
require'proc'

local test = setmetatable({}, {__newindex = function(t, k, v)
	rawset(t, k, v)
	rawset(t, #t+1, k)
end})

local function test_file(name)
	return '/tmp/sdk_rowset_mdbx_test_'..name..'_'..uuid()..'.mdb'
end

local function cleanup(file)
	os.remove(file)
	os.remove(file..'-lck')
	os.remove(file..'.changes')
end

local current_db -- db returned by db(), set by with_db()
function db() return current_db end

--the rowset methods in the txns that the rowset's requests open.
local function load_in_txn(rs, ...)
	return rs:atomic('r', rs.load, rs, ...)
end
local function load_row_in_txn(rs, ...)
	return rs:atomic('r', rs.load_row, rs, ...)
end
local function apply_changes_in_txn(rs, ...)
	return rs:atomic('w', rs.apply_changes, rs, ...)
end

--run f(db, file) against a fresh isolated db with table t and its changes
--file open. db() returns that db while f runs.
local function with_db(name, f, schema)
	local file = test_file(name)
	cleanup(file)
	local tdb = mdbx_open(file)
	if schema then
		tdb.schema = schema
		tdb:sync_schema()
	else
		tdb:begin'w'
		tdb:create_table('t', {
			name = 't',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		tdb:commit()
	end
	tdb:open_changes_file(pagesize())
	current_db = tdb
	local ok, err = xpcall(f, debug.traceback, tdb, file)
	current_db = nil
	if tdb.env then tdb:close() end
	cleanup(file)
	assert(ok, err)
end

function test.push_from_other_process()
	with_db('push_from_other_process', function(tdb, file)
		local rs = rowsets.table_t
		prepare_rowsets()
		assert(rs.name == 'table_t')
		local pushes = {} -- {{names = {rowset_name -> true}, txn_id = n}, ...}
		local waiter -- wait_job resumed by the first push
		local push0 = push_rowset_changed_events
		function push_rowset_changed_events(rowset_names, txn_id)
			add(pushes, {names = rowset_names, txn_id = txn_id})
			if waiter then waiter:resume() end
		end
		local code = [[
require'mdbx_schema'
local db = mdbx_open(arg[1])
db:open_changes_file(pagesize())
db:begin'w'
db:insert('t', '{}', {id = 1})
db:insert('t', '{}', {id = 2})
db:commit()
db:close()
]]
		run(function()
			local txn_id0 = tdb:atomic('r', tdb.txn_id, tdb)
			watch_row_changes(tdb)
			local process = exec{
				cmd = {
					exefile(), '-joff', '-lscite', '-e', code,
					'/dev/null', file,
				},
			}
			local exit_code = process:wait(10)
			process:forget()
			assert(exit_code == 0, 'child failed')
			if #pushes == 0 then
				waiter = wait_job()
				waiter:wait(5)
			end
			assert(#pushes == 1, 'no push from the other process')
			assert(pushes[1].names.table_t and pushes[1].txn_id > txn_id0)
			local names, txn_id = changed_rowsets_since(tdb, txn_id0)
			assert(names.table_t and txn_id == pushes[1].txn_id)
			local names1, txn_id1 = changed_rowsets_since(tdb, txn_id)
			assert(next(names1) == nil and txn_id1 == txn_id)
			--closing the db ends the watcher thread.
			tdb:close()
		end)
		push_rowset_changed_events = push0
		rowsets.table_t = nil
	end)
end

function test.prepare_table_rowsets()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.t = {
			id, idpk,
			name, text,
			secret, text, {internal = true},
		}
		tables.pair = {
			a, id,
			b, id, pk('a', 'b'),
		}
		tables.child = {
			id, idpk,
			t_id, id, fk't',
			c1, id,
			c2, id,
		}
		tables.terminal = {
			t_id, id, pk't_id', fk't',
			name, id, fk't',
		}
		add_fk('child', 'c1 c2', 'pair')
	end)
	with_db('prepare_table_rowsets', function(tdb)
		assert(rawget(rowsets,'table_t') == nil)
		assert(rawget(rowsets,'table_child') == nil)
		rowset_attrs.table_t = {can_change_rows = false}
		rowset_attrs.lookup_t = {allow = 'admin', pk = 'id'}
		prepare_table_rowsets()
		rowset_attrs.table_t = nil
		rowset_attrs.lookup_t = nil
		local rs = assert(rawget(rowsets,'table_t'))
		local child_rs = assert(rawget(rowsets,'table_child'))
		assert(rs.name == 'table_t' and rs.fields.secret.internal)
		assert(rs.can_change_rows == false)
		assert(child_rs.name == 'table_child' and child_rs.fields.t_id)
		assert(child_rs.fields.t_id.lookup_rowset_name == 'lookup_t')
		local child_params = load_in_txn(child_rs, {}).params
		local param = child_params.t_id
		assert(param.for_cols == 't_id' and param.lookup_cols == 'id')
		assert(param.lookup_rowset_name == 'table_t')
		assert(param.client_filter == true)
		assert(param.auto_bind == false)
		local pair_param = child_params['c1,c2']
		assert(pair_param.for_cols == 'c1 c2')
		assert(pair_param.lookup_cols == 'a b')
		assert(pair_param.lookup_rowset_name == 'table_pair')
		assert(pair_param.client_filter == true)
		assert(pair_param.auto_bind == false)
		local terminal_params = load_in_txn(rowsets.table_terminal, {}).params
		assert(terminal_params.t_id.auto_bind == true)
		assert(terminal_params.name.auto_bind == false)
		local parent_ids = {} -- {tree row id -> parent id}
		for _, row in ipairs(rowsets.rowsets_tree:load{}.rows) do
			parent_ids[row[1]] = row[2]
		end
		assert(parent_ids.table_child == null)
		assert(parent_ids['table_t/table_child'] == nil)
		assert(parent_ids['table_t/table_terminal'] == 'table_t')
		local lookup = assert(rawget(rowsets,'lookup_t'))
		assert(lookup.internal)
		assert(lookup.allow == 'admin' and lookup.pk[1] == 'id')
		assert(lookup:can_add_row{} == false)
		assert(lookup:can_change_row{} == false)
		assert(lookup:can_remove_row{} == false)
		local terminal = rowsets.lookup_terminal
		terminal:prepare()
		for _, f in ipairs(terminal.fields) do
			assert(not f.lookup_rowset_name)
			assert(not f.lookup_cols and not f.display_col)
		end
		assert(rowsets.table_terminal.fields.t_id.lookup_rowset_name == 'lookup_t')
		assert(rowsets.table_terminal.fields.name.lookup_rowset_name == 'lookup_t')
		prepare_table_rowsets()
		assert(rowsets.table_t == rs and rowsets.table_child == child_rs)
		local listed = {}
		for _, row in ipairs(rowsets.rowsets:load{}.rows) do
			listed[row[1]] = true
		end
		assert(listed.table_t and listed.table_child)
		assert(not listed.lookup_t)
		rowsets.table_t = nil
		rowsets.table_child = nil
		rowsets.table_pair = nil
		rowsets.lookup_t = nil
		rowsets.table_terminal = nil
		rowsets.lookup_terminal = nil
	end, schema)
end

function test.scan_param_settings()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.unit = {unit, idpk}
		tables.detail = {
			id, idpk,
			unit, id, not_null, child_fk'unit',
		}
	end)
	with_db('scan_param_settings', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('unit', '{}', {unit = 1})
			tdb:insert('unit', '{}', {unit = 2})
			tdb:insert('detail', '{}', {id = 1, unit = 1})
			tdb:insert('detail', '{}', {id = 2, unit = 2})
		end)
		scan_rowset('unit_details', {
			pk = 'id',
			params = {
				unit = {
					for_cols = 'unit',
					lookup_rowset_name = 'table_unit',
					lookup_cols = 'unit',
					auto_bind = true,
					accept_many = false,
					min = 1,
				},
			},
			scan = function(db)
				return db:scan('detail/unit', 'unit = :unit')
					:select('id, unit')
			end,
		})
		local rs = rowsets.unit_details
		rs:prepare()
		local res = load_in_txn(rs, {unit = 1}, {rows = true})
		local param = res.params.unit
		assert(param.for_cols == 'unit')
		assert(param.lookup_rowset_name == 'table_unit')
		assert(param.lookup_cols == 'unit')
		assert(param.auto_bind == true and param.accept_many == false)
		assert(param.type == 'number' and param.min == 1)
		assert(param.max == 2^32-1)
		assert(#res.rows == 1 and res.rows[1][1] == 1)
		rowsets.unit_details = nil
		rowsets.lookup_unit = nil
	end, schema)
end

--a fetch on a scan with a param returns the changed rows inside the scan
--for the request's param values, and the others as removed.
function test.changed_rows_with_params()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.t = {
			id, idpk,
		}
		tables.child = {
			id, idpk,
			t_id, id, fk't',
			name, text,
		}
	end)
	with_db('changed_rows_with_params', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('t', '{}', {id = 1})
			tdb:insert('t', '{}', {id = 2})
			tdb:insert('child', '{}', {id = 1, t_id = 1, name = 'a'})
			tdb:insert('child', '{}', {id = 2, t_id = 2, name = 'b'})
		end)
		scan_rowset('children', {
			scan = function(db)
				return db:scan('child/t_id', 't_id = :t_id')
					:select('id, t_id, name')
			end,
			pk = 'id',
		})
		local rs = rowsets.children
		rs:prepare()
		local params = {t_id = 1}
		local res = load_in_txn(rs, params)
		assert(res.can_load_changed_rows)
		local txn_id = res.txn_id

		local function fetch()
			res = {}
			tdb:atomic('r', rs.load_changed_rows, rs, res, params, txn_id)
			assert(not res.reload)
			txn_id = res.txn_id
			local ids = {} -- {id -> true}
			for _, row in ipairs(res.rows) do ids[row[1]] = true end
			local removed_ids = {} -- {id -> true}
			for _, pk in ipairs(res.removed_pks) do removed_ids[pk[1]] = true end
			return ids, removed_ids
		end

		--insert under another master: removed (the nav doesn't have it).
		tdb:atomic('w', tdb.insert, tdb, 'child', '{}',
			{id = 3, t_id = 2, name = 'c'})
		local ids, removed_ids = fetch()
		assert(not next(ids) and removed_ids[3])

		--insert and update under the requested master: rows.
		tdb:atomic('w', function()
			tdb:insert('child', '{}', {id = 4, t_id = 1, name = 'd'})
			tdb:update('child', '{}', {id = 1, name = 'a2'})
		end)
		ids, removed_ids = fetch()
		assert(ids[4] and ids[1] and not next(removed_ids))
		assert(res.rows[1][3] == 'a2' or res.rows[2][3] == 'a2')

		--moved to another master: removed; moved in: row.
		tdb:atomic('w', function()
			tdb:update('child', '{}', {id = 1, t_id = 2})
			tdb:update('child', '{}', {id = 2, t_id = 1})
		end)
		ids, removed_ids = fetch()
		assert(ids[2] and removed_ids[1] and not ids[1])

		--deleted: removed.
		tdb:atomic('w', tdb.del, tdb, 'child', 4)
		ids, removed_ids = fetch()
		assert(removed_ids[4] and not next(ids))

		--without the param the load loads no rows and returns no txn_id;
		--the fetch that follows a push answers no changes and keeps it.
		local res0 = load_in_txn(rs, {})
		assert(#res0.rows == 0 and res0.txn_id == nil)
		tdb:atomic('w', tdb.insert, tdb, 'child', '{}',
			{id = 5, t_id = 1, name = 'e'})
		res = rs:exec_load_changed_rows({}, {since_txn_id = null})
		assert(not res.reload and #res.rows == 0 and #res.removed_pks == 0)
		assert(res.txn_id == null)

		rowsets.children = nil
		rowsets.lookup_t = nil
	end, schema)
end

function test.join_changed_rows()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.team = {id, idpk, name, text}
		tables.player = {id, idpk, team_id, id, ix, name, text}
	end)
	with_db('join_changed_rows', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('team', '{}', {id = 1, name = 'red'})
			tdb:insert('player', '{}', {id = 2, team_id = 1, name = 'a'})
		end)
		scan_rowset('players', {
			pk = 'player_id',
			scan = function(db)
				return db:scan('player/team_id', 'team_id = :team')
					:join'team.id = player.team_id'
					:select'player.id player_id, player.name, team.name team_name'
			end,
		})
		scan_rowset('pairs', {
			pk = 'id',
			scan = function(db)
				return db:scan('player', '', 'a'):join'player@b.id = a.id'
					:select'a.id, b.name'
			end,
		})
		--the child scan reads the outer table, so a player change can affect
		--other players' rows.
		scan_rowset('staffed', {
			pk = 'player_id',
			scan = function(db)
				local p = db:scan('player', '', 'p')
				local t = db:scan('team', {{'id', '=', {scan = p, col = 'team_id'}}})
					:where_has'player@x.team_id = team.id'
				return p:join(t):select'p.id player_id, team.name team_name'
			end,
		})
		local rs = rowsets.players
		rs:prepare()
		rowsets.pairs:prepare()
		rowsets.staffed:prepare()
		local args = {team = 1}
		local since = {since_txn_id = load_in_txn(rs, args).txn_id}
		tdb:atomic('w', function()
			tdb:insert('player', '{}', {id = 3, team_id = 1, name = 'b'})
			tdb:update('player', '{}', {id = 2, team_id = 2})
		end)
		tdb:atomic('w', tdb.update, tdb, 'player', '{}', {id = 3, name = 'c'})
		local res = rs:exec_load_changed_rows(args, since)
		assert(not res.reload and #res.rows == 1 and #res.removed_pks == 1)
		local row = res.rows[1]
		assert(row[1] == 3 and row[2] == 'c' and row[3] == 'red')
		assert(res.removed_pks[1][1] == 2)
		assert(rowsets.pairs:exec_load_changed_rows({}, since).reload)
		assert(rowsets.staffed:exec_load_changed_rows({}, since).reload)
		tdb:atomic('w', tdb.update, tdb, 'team', '{}', {id = 1, name = 'blue'})
		res = rs:exec_load_changed_rows(args, since)
		assert(res.reload and not res.rows and not res.removed_pks)
		rowsets.players = nil
		rowsets.pairs = nil
		rowsets.staffed = nil
	end, schema)
end

function test.join_save()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.person = {id, idpk, boss_id, id, name, text}
	end)
	with_db('join_save', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('person', '{}', {id = 1, name = 'a'})
			tdb:insert('person', '{}', {id = 2, name = 'b'})
			tdb:insert('person', '{}', {id = 3, name = 'c', boss_id = 1})
		end)
		scan_rowset('people', {
			pk = 'person_id',
			scan = function(db)
				local p = db:scan('person', 'id = :id', 'p')
					:filter('name', function(r) return r.name ~= 'd' end)
				local b = db:scan('person', {{'id', '=', {scan = p, col = 'boss_id'}}}, 'b')
					:filter('name', function(r) return r.name ~= 'c' end)
				return p:join(b)
					:filter('b.name', function(r) return r.name ~= 'b' end)
					:select'p.id person_id, p.name, p.boss_id, b.id manager, b.name boss, p.id copy_id'
			end,
		})
		local rs = rowsets.people
		rs:prepare()
		assert(rs.fields.boss.readonly and rs.fields.manager.readonly)
		local function save(op, pk, vals)
			local res = apply_changes_in_txn(rs,
				{rows = {{type = op, pk = pk, values = vals}}}, {})
			return res.rows[1]
		end
		--the pk is selected twice: the row is found by person_id, not copy_id.
		local rt = save('update', {person_id = 3}, {
			name = 'd', boss_id = 2, boss = 'x', manager = 1, copy_id = 2,
		})
		assert(not rt.error and rt.values[1] == 3 and rt.values[2] == 'd')
		assert(rt.values[4] == 2 and rt.values[5] == 'b')
		rt = save('new', nil, {person_id = 4, name = 'e', boss_id = 99})
		assert(rt.remove and not rt.error)
		rt = save('update', {person_id = 3}, {name = 'c', boss_id = 3})
		assert(rt.remove and not rt.error)
		rt = save('update', {person_id = 99}, {name = 'gone'})
		assert(rt.remove and rt.error)
		tdb:atomic('r', function()
			assert(tdb:find('person', 'name', 2) == 'b')
			assert(tdb:find('person', 'boss_id', 3) == 3)
			assert(tdb:find('person', 'boss_id', 4) == 99)
		end)
		rowsets.people = nil
	end, schema)
end

function test.join_row_options()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.invoice = {id, idpk, closed, bool}
		tables.line = {id, idpk, invoice_id, id, name, text}
	end)
	with_db('join_row_options', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('invoice', '{}', {id = 1, closed = true})
			tdb:insert('invoice', '{}', {id = 2, closed = false})
			tdb:insert('line', '{}', {id = 1, invoice_id = 1, name = 'a'})
			tdb:insert('line', '{}', {id = 2, invoice_id = 2, name = 'b'})
			tdb:insert('line', '{}', {id = 3, invoice_id = 9, name = 'c'})
		end)
		scan_rowset('lines', {
			pk = 'id',
			readonly_col = 'locked',
			no_remove_col = 'closed',
			field_attrs = {
				locked = {
					compute = function(rs, vals)
						--a number, to check JS truthiness: 0 is unset, 1 is set.
						return vals.closed and vals.name == 'a' and 1 or 0
					end,
				},
			},
			scan = function(db)
				return db:scan('line', '', 'l'):join'invoice@i.id = l.invoice_id'
					:select'l.id, l.invoice_id, l.name, i.closed, i.closed locked'
			end,
		})
		local rs = rowsets.lines
		rs:prepare()
		local rows = load_in_txn(rs, {}, {rows = true}).rows
		assert(rows[1][5] == 1 and rows[2][5] == 0)
		local res = apply_changes_in_txn(rs, {rows = {
			{type = 'update', pk = {id = 1}, values = {
				name = 'x', invoice_id = 2, locked = false, closed = false,
			}},
			{type = 'remove', pk = {id = 1}, values = {closed = false}},
			{type = 'remove', pk = {id = 3}, values = {}},
			{type = 'update', pk = {id = 99}, values = {name = 'x'}},
			{type = 'update', pk = {id = 2}, values = {name = 'a', invoice_id = 1}},
			{type = 'remove', pk = {id = 2}, values = {}},
			{type = 'remove', pk = {id = 98}, values = {}},
		}}, {})
		--rows 1-3: read-only, not removable, and hidden by the join (row 3).
		for i = 1, 3 do assert(res.rows[i].error and not res.rows[i].remove) end
		--rows 4 and 7: deleted by another user.
		for _, i in ipairs{4, 7} do
			assert(not res.rows[i].error and res.rows[i].remove)
		end
		assert(not res.rows[5].error and res.rows[5].values[5] == 1)
		assert(res.rows[6].error and not res.rows[6].remove)
		tdb:atomic('r', function()
			assert(tdb:find('line', 'name', 1) == 'a')
			assert(tdb:find('line', 'invoice_id', 2) == 1)
			assert(tdb:exists('line', 3))
		end)
		rowsets.lines = nil
	end, schema)
end

--a rowset over one table loads rows by pk from the write table: a row deleted by
--another user is removed, whatever the row options.
function test.single_table_row_options()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.note = {id, idpk, closed, bool, name, text}
	end)
	with_db('single_table_row_options', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('note', '{}', {id = 1, closed = true, name = 'a'})
			tdb:insert('note', '{}', {id = 2, closed = false, name = 'b'})
		end)
		scan_rowset('notes', {
			pk = 'id',
			readonly_col = 'closed',
			no_remove_col = 'closed',
			scan = function(db)
				return db:scan('note', ''):select'id, closed, name'
			end,
		})
		local rs = rowsets.notes
		rs:prepare()
		local res = apply_changes_in_txn(rs, {rows = {
			{type = 'update', pk = {id = 1}, values = {name = 'x'}},
			{type = 'remove', pk = {id = 1}, values = {}},
			{type = 'update', pk = {id = 99}, values = {name = 'x'}},
			{type = 'remove', pk = {id = 98}, values = {}},
			{type = 'update', pk = {id = 2}, values = {name = 'y'}},
		}}, {})
		for i = 1, 2 do assert(res.rows[i].error and not res.rows[i].remove) end
		for i = 3, 4 do assert(not res.rows[i].error and res.rows[i].remove) end
		assert(not res.rows[5].error and res.rows[5].values[3] == 'y')
		tdb:atomic('r', function()
			assert(tdb:find('note', 'name', 1) == 'a')
			assert(tdb:find('note', 'name', 2) == 'y')
		end)
		rowsets.notes = nil
	end, schema)
end

--one row and the changed rows of a rowset over a filtered scan are loaded by
--pk: a row rejected by the filter or by the scan's exact key is not loaded,
--and is sent as removed.
function test.filtered_rowset_rows_by_pk()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.doc = {
			id, idpk,
			owner, id,
			name, text,
		}
	end)
	with_db('filtered_rowset_rows_by_pk', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('doc', '{}', {id = 1, owner = 1, name = 'a'})
			tdb:insert('doc', '{}', {id = 2, owner = 2, name = 'b'})
			tdb:insert('doc', '{}', {id = 3, owner = 1, name = 'c'})
		end)
		local function is_owned(row) return row.owner == 1 end
		scan_rowset('docs', {
			scan = function(db)
				return db:scan('doc', ''):filter('owner', is_owned)
					:select('id, owner, name')
			end,
			pk = 'id',
		})
		scan_rowset('doc', {
			scan = function(db)
				return db:scan('doc', 'id = :id'):filter('owner', is_owned)
					:select('id, owner, name')
			end,
			pk = 'id',
		})
		local rs = rowsets.docs
		rs:prepare()
		assert(load_row_in_txn(rs, {id = 1})[3] == 'a')
		assert(load_row_in_txn(rs, {id = 2}) == nil)
		local res = load_in_txn(rs, {})
		assert(#res.col_vals[1] == 2 and res.can_load_changed_rows)
		local doc_rs = rowsets.doc
		doc_rs:prepare()
		local doc_res = load_in_txn(doc_rs, {id = 1})
		assert(#doc_res.col_vals[1] == 1 and doc_res.can_load_changed_rows)

		tdb:atomic('w', function()
			tdb:update('doc', '{}', {id = 1, name = 'a2'})
			tdb:update('doc', '{}', {id = 2, name = 'b2'})
			tdb:update('doc', '{}', {id = 3, name = 'c2'})
		end)
		local function fetch(rs, params, txn_id)
			local res = {}
			tdb:atomic('r', rs.load_changed_rows, rs, res, params, txn_id)
			assert(not res.reload)
			local names = {} -- {id -> name}
			for _, row in ipairs(res.rows) do names[row[1]] = row[3] end
			local removed_ids = {} -- {id -> true}
			for _, pk in ipairs(res.removed_pks) do removed_ids[pk[1]] = true end
			return names, removed_ids
		end
		local names, removed_ids = fetch(rs, {}, res.txn_id)
		assert(names[1] == 'a2' and names[3] == 'c2' and not names[2])
		assert(removed_ids[2] and not removed_ids[1] and not removed_ids[3])
		names, removed_ids = fetch(doc_rs, {id = 1}, doc_res.txn_id)
		assert(names[1] == 'a2' and not names[2] and not names[3])
		assert(removed_ids[2] and removed_ids[3] and not removed_ids[1])

		rowsets.docs = nil
		rowsets.doc = nil
	end, schema)
end

--a table rowset filters by its one auto_bind fk param on the server, through
--the fk's index, and fetches by it; without the param it loads every row.
function test.table_rowset_server_param()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.t = {
			id, idpk,
		}
		tables.part = {
			id, idpk,
			t_id, id, not_null, child_fk't',
			other_t_id, id, fk't',
			name, text,
		}
	end)
	with_db('table_rowset_server_param', function(tdb)
		tdb:atomic('w', function()
			tdb:insert('t', '{}', {id = 1})
			tdb:insert('t', '{}', {id = 2})
			tdb:insert('part', '{}', {id = 1, t_id = 1, name = 'a'})
			tdb:insert('part', '{}', {id = 2, t_id = 2, name = 'b'})
		end)
		local rs = rowsets.table_part
		rs:prepare()
		local params = load_in_txn(rs, {}).params
		assert(params.t_id.client_filter == false)
		assert(params.other_t_id.client_filter == true)

		local function ids(rows)
			local t = {}
			for _, row in ipairs(rows) do add(t, row[1]) end
			sort(t)
			return cat(t, ',')
		end
		local res = load_in_txn(rs, {t_id = {1}}, {rows = true})
		assert(ids(res.rows) == '1')
		assert(res.can_load_changed_rows)
		local txn_id = res.txn_id
		assert(ids(load_in_txn(rs, {}, {rows = true}).rows) == '1,2')
		assert(ids(load_in_txn(rs, {t_id = {1, 2}}, {rows = true}).rows) == '1,2')

		--insert under the other master: removed; moved in: row.
		tdb:atomic('w', function()
			tdb:insert('part', '{}', {id = 3, t_id = 2, name = 'c'})
			tdb:update('part', '{}', {id = 2, t_id = 1})
		end)
		res = {}
		tdb:atomic('r', rs.load_changed_rows, rs, res, {t_id = {1}}, txn_id)
		assert(not res.reload)
		assert(ids(res.rows) == '2')
		assert(#res.removed_pks == 1 and res.removed_pks[1][1] == 3)

		rowsets.table_part = nil
		rowsets.lookup_t = nil
		rowsets.table_t = nil
	end, schema)
end

--table flags `internal` and info'...' reach the table and members rowsets;
--`internal` stays a field flag too.
function test.table_flags_internal_info()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.grp = {
			internal, info'Groups text',
			grp, idpk,
			secret, text, internal,
		}
		tables.person = {person, idpk}
		tables.grp_person = {
			internal, icon'users', members,
			grp   , id, not_null, child_fk,
			person, id, not_null, child_fk, pk(grp, person),
		}
	end)
	with_db('table_flags_internal_info', function(tdb)
		rowset_attrs.table_grp_person = {allow_unfiltered = true}
		prepare_table_rowsets()
		rowset_attrs.table_grp_person = nil
		local rs = rowsets.table_grp
		assert(rs.internal and rs.info == 'Groups text')
		assert(rs.fields.secret.internal and not rs.fields.grp.internal)
		assert(load_in_txn(rs, {}).info == 'Groups text')
		assert(not rowsets.table_person.internal)
		assert(rowsets.table_grp_person.internal)
		assert(rowsets.table_grp_person.label == 'Grp Person')
		assert(rowsets.table_grp_person.icon == 'users')
		assert(rowsets.table_grp_person.allow_unfiltered == true)
		local listed = {} -- {rowset_name -> label}
		for _, row in ipairs(rowsets.rowsets:load{}.rows) do
			listed[row[1]] = row[2]
		end
		assert(listed.table_person == 'Person')
		assert(listed.rowsets == 'Rowsets')
		assert(not listed.table_grp and not listed.table_grp_person)
		local names = {'table_grp', 'table_person', 'table_grp_person',
			'lookup_grp', 'lookup_person'}
		for _, name in ipairs(names) do
			rowsets[name] = nil
		end
	end, schema)
end

function test.file_fields_upload_and_paste()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.doc = {id, idpk, f, file}
	end)
	local files_dir
	with_db('file_fields_upload_and_paste', function(tdb, file)
		files_dir = mdbx_files_dir(file)
		scan_rowset('docs', {
			db = function() return tdb end,
			pk = 'id',
			scan = function(db)
				return db:scan('doc', '', 'd'):select'd.id, d.f'
			end,
		})
		local rs = rowsets.docs
		rs:prepare()
		local function save_row(op, vals, pk)
			local res = rs:exec_save({}, {changes = {rows = {
				{type = op, pk = pk, values = vals},
			}}})
			assert(not res.rows[1].error, res.rows[1].error)
			return tdb:atomic('r', tdb.find, tdb, 'doc', 'f', vals.id or pk.id)
		end
		local v1 = save_row('new', {id = 1, f = {name = 'a.txt', mime = 'text/plain',
			file = 'data:text/plain;base64,'..base64_encode'hello'}})
		assert(v1.name == 'a.txt' and not v1.file)
		assert(load(tdb:file_path(v1.file_name)) == 'hello')
		assert(v1.file_name:find'%.txt$')
		local v2 = save_row('new', {id = 2, f = {name = 'a.txt', mime = 'text/plain',
			file_name = v1.file_name, src_cell = {rowset = 'docs', field = 'f', pk = {1}}}})
		assert(v2.file_name ~= v1.file_name and not v2.src_cell)
		assert(load(tdb:file_path(v2.file_name)) == 'hello')
		--reject a paste when the source cell holds a different file.
		assert(not pcall(save_row, 'new', {id = 3, f = {name = 'a.txt',
			mime = 'text/plain', file_name = v2.file_name,
			src_cell = {rowset = 'docs', field = 'f', pk = {1}}}}))
		assert(not tdb:atomic('r', tdb.exists, tdb, 'doc', 3))
		--ignore a bare file name from the client.
		local v3 = save_row('update', {f = {name = 'b.txt',
			mime = 'text/plain', file_name = v1.file_name}}, {id = 2})
		assert(v3.file_name == v2.file_name and v3.name == 'a.txt')

		local dst_dir
		with_db('file_fields_paste_destination', function(dst_db, dst_file)
			dst_dir = mdbx_files_dir(dst_file)
			scan_rowset('pasted_docs', {pk = 'id', scan = rs.scan})
			local dst_rs = rowsets.pasted_docs
			dst_rs:prepare()
			local vals = {id = 1, f = {
				name = 'a.txt', mime = 'text/plain', file_name = v1.file_name,
				src_cell = {rowset = 'docs', field = 'f', pk = {1}},
			}}
			local changes = {rows = {{type = 'new', values = vals}}}
			local res = dst_rs:exec_save({}, {changes = changes})
			assert(not res.rows[1].error, res.rows[1].error)
			local v = dst_db:atomic('r', dst_db.find, dst_db, 'doc', 'f', 1)
			assert(load(dst_db:file_path(v.file_name)) == 'hello')
			assert(not exists(tdb:file_path(v.file_name)))
			rowsets.pasted_docs = nil
		end, schema)
		rm_rf(dst_dir)
		rowsets.docs = nil
	end, schema)
	rm_rf(files_dir)
end

local name = ...
if name == 'rowset_mdbx_test' then name = nil end
local tests = name and {name} or test
local n_ok, n_fail = 0, 0
for _, k in ipairs(tests) do
	io.write('test.'..k..' ... ')
	io.flush()
	local ok, err = xpcall(test[k], debug.traceback)
	if ok then
		print'ok'
		n_ok = n_ok + 1
	else
		print'FAILED'
		print(err)
		n_fail = n_fail + 1
		break
	end
end
print(('ok: %d, failed: %d'):format(n_ok, n_fail))
if n_fail > 0 then os.exit(1) end
