--[[

	MDBX rowsets.
	Written by Cosmin Apreutesei. Public Domain.

API
	scan_rowset       (name, opt) -> rs  rowset over a table scan
	watch_row_changes (db)            push changed rowsets to events clients
	changed_rowsets_since(db, txn_id) -> {rowset_name->true}, txn_id
	push_rowset_changed_events({rowset_name->true}, txn_id)

	rowset.events                     rowset-refresh push-notifications (action)

	rowsets.lookup_TABLE              lookup rowset, created on first access
	rowsets.table_TABLE               full table rowset, created on first access

SCAN ROWSET OPTIONS

	scan     fn(db, param_names) -> scan
	                           required; must end in select(); see COL PARAMS
	pk       'col1 ...'        required; output names, not table cols; when
	                           they are a table's pk, in that table's pk order
	db       fn() -> db        optional; defaults to the app db
	is_lookup bool             optional; omit FK lookup attributes
	on_rows_changed            optional; see LOADING CHANGED ROWS

	plus every rowset.lua property: cols, hide_cols, ro_cols, rw_cols, etc.
	computed_fields fn(db) -> {field,...}
	                           optional; fields with compute() that are not scan
	                           outputs, added after the output cols; called in
	                           a txn.
	A computed field that reads another table sets `source_table` to that
	table and `source_row_key(raw_pk) -> table, raw_pk`, which returns the
	rowset row to report as changed when a row of that table changes.

	Fields come from the scan's output cols. An output col that comes from a
	table col gets its type, label, enum values, bounds and defaults from the
	paper schema. One that doesn't -- an expression, an aggregate -- is
	read-only and untyped.

	Table actions are published as rowset actions if the rowset has table's pk.

COL PARAMS

	A col param is a param with for_cols and without client_filter. A request
	can omit it, and then it doesn't filter. So the scan can take a different
	access path for each set of col params present: the rowset calls
	rs.scan(db, param_names) once per set, with param_names {name -> true},
	keeps that scan, and loads and fetches with it. Every scan must output the
	same cols and read the same tables as the scan for no params, which the
	rowset takes its fields and table deps from.

	Example: table_* rowsets scan the fk's index when the request has the fk
	param, and the whole table when it doesn't.

WRITING

	One table is written: the one whose rows match the rowset's rows
	one-to-one, per the pk. Its cols are writable, every other col is
	read-only. To edit a joined-in table, use that table's own rowset.

	Saving runs in one write transaction with a child transaction per changed
	row, so a failed row rolls back alone.

	When the write table's pk is its auto-inc col alone, the client reserves
	ids before saving new rows (reserve_ids() advances the table's sequence),
	and a new row whose pk is already in the table gets an already_exists
	error.

LOADING CHANGED ROWS

	The client asks for the rows changed since its last load. The rowset reads
	the row change notification records containing the scan's source tables,
	and rebuilds the affected rowset rows if it can. If it can't, it tells the
	client to reload everything.

	For simple scans, the scanner can rebuild the rows itself. For complex
	scans you need to implement rs:on_rows_changed() to avoid full reloads.

	rs:on_rows_changed (changes, param_vals) -> {rows=, removed_pks=} | false

		changes      iter() -> table, pk_val1, ...: the changed source rows,
		             once per change, so a row can come more than once.
		rows         changed and added rows, in field order.
		removed_pks  pks of the rows to remove, in rs.pk order.
		false        the client reloads everything.

]]

require'rowset'
require'mdbx_scan'
require'glue'

local table_rowset_deps = {} -- {db -> {table -> {rowset_name -> true}}}

--a lookup rowset has a one-col key, so fks over several cols have none.
local function fks_by_col(schema)
	local fks = {}
	for _, fk in pairs(schema.fks or empty) do
		if #fk.cols == 1 then fks[fk.cols[1]] = fk end
	end
	return fks
end

--a link table's pk cols are each a single-col fk.
local function is_link_table(schema)
	local fks = fks_by_col(schema)
	for _, col in ipairs(schema.pk) do
		if not fks[col] then return false end
	end
	return true
end

--so the client shows and picks a name instead of a raw fk value.
local function set_fk_lookup_attrs(db, f, fk)
	local lrs_name = 'lookup_'..fk.ref_table
	local lrs = rowsets[lrs_name]
	f.lookup_rowset_name = lrs_name
	f.lookup_cols = fk.ref_cols[1]
	local ref_schema = db:table_schema(fk.ref_table)
	local name_field = ref_schema.fields[lrs.name_col]
	f.icon = ref_schema.icon or name_field and name_field.icon
		or f.icon
	f.w = name_field and name_field.w or f.w
end

local function set_lookup_attrs(db, fields)
	for _, f in ipairs(fields) do
		if f.table then
			local fk = fks_by_col(db:table_schema(f.table))[f.col]
			if fk then
				set_fk_lookup_attrs(db, f, fk)
			end
		end
	end
end

--the fks of a table whose cols are all in the output, each as a col group
--of the output field names with the domain of the referenced table.
local function add_fk_domains(domains, schema, name_of_col)
	for _, fk in pairs(schema.fks or empty) do
		local names = {} -- {fk col index -> field name}
		local has_all_cols = true
		for i, col in ipairs(fk.cols) do
			names[i] = name_of_col[col]
			has_all_cols = has_all_cols and names[i] ~= nil
		end
		if has_all_cols then
			domains[cat(names, ' ')] = fk.ref_table
		end
	end
end

--the one table whose rows match the rowset's rows one-to-one: every pk output
--col comes from it, and together they are exactly its pk.
local function find_write_table(db, out_specs, pk)
	local tbl, member
	local cols = {} -- {col -> position in pk}
	for i, name in ipairs(pk) do
		local spec = assertf(out_specs[name], 'pk col not in output: %s', name)
		if not spec.table or (tbl and spec.table ~= tbl) then return end
		if i > 1 and spec.member ~= member then return end
		tbl = spec.table
		member = spec.member
		cols[spec.col] = i
	end
	local table_pk = db:table_schema(tbl).pk
	if #table_pk ~= #pk then return end
	for _, col in ipairs(table_pk) do
		if not cols[col] then return end
	end
	for i, col in ipairs(table_pk) do
		assertf(cols[col] == i, 'pk cols not in the pk order of table %s', tbl)
	end
	return tbl, member
end

local function atomic(rs, mode, fn, ...)
	return rs.db():atomic(mode, fn, ...)
end

--row change notifications ---------------------------------------------------

--source_row_keys: {table -> f(raw_pk) -> table, raw_pk}: when a row of table
--changes, f returns the rowset row to report as changed.
local function init_load_changed_rows(rs, source_tables, source_row_keys,
	load_scan_changed_rows)

	local pk_decoders -- {table -> fn(raw_pk) -> pk_val1, ...}

	local function load_changed_rows(self, res, param_vals, since_txn_id)
		local db = rs.db()
		res.txn_id = db:txn_id()
		--read the batches while the handler iterates the changes; a gap
		--ends the iteration and the handler's result is discarded.
		local next_batch = db:read_changes(since_txn_id)
		local next_row -- iter() -> table, raw_pk over the current batch
		local has_gap -- a gap was found: the client must reload
		local function next_change()
			while true do
				if next_row then
					local tbl, raw_pk = next_row()
					if tbl then
						local source_row_key = source_row_keys[tbl]
						if source_row_key then tbl, raw_pk = source_row_key(raw_pk) end
						if pk_decoders then
							return tbl, pk_decoders[tbl](raw_pk)
						else
							return tbl, raw_pk
						end
					end
				end
				local txn_id, batch, gap = next_batch()
				if not txn_id then return end
				if gap then
					has_gap = true
					return
				end
				next_row = db:each_row_change(batch, source_tables)
			end
		end
		local changes -- {rows, removed_pks} | false
		if rs.on_rows_changed then
			changes = rs:on_rows_changed(next_change, param_vals)
		else
			changes = load_scan_changed_rows(next_change, param_vals)
		end
		if has_gap or changes == false then
			res.reload = true
			return
		end
		res.rows = changes.rows or {}
		res.removed_pks = changes.removed_pks or {}
	end

	local db = rs.db()
	if rs.on_rows_changed then
		pk_decoders = {}
		for tbl in pairs(source_tables) do
			local schema = db:table_schema(tbl)
			local key_rec = MDBX_val() -- {data, size}, encoded source PK
			local getters = {} -- {key_i -> get()}, source-PK order
			for key_i, col in ipairs(schema.pk) do
				getters[key_i] = db:col_decoder(schema, col,
					nil, key_rec)
			end
			local n = #getters -- pk col count
			local pk_vals = {} -- reused for every row: {val1, ...}
			pk_decoders[tbl] = function(raw_pk)
				key_rec.data, key_rec.size = raw_pk, #raw_pk
				for key_i = 1, n do pk_vals[key_i] = getters[key_i]() end
				return unpack(pk_vals, 1, n)
			end
		end
	end
	if rs.on_rows_changed or load_scan_changed_rows then
		rs.load_changed_rows = load_changed_rows
	end

	for tbl in pairs(source_tables) do
		attr(attr(table_rowset_deps, db), tbl)[rs.name] = true
	end

end

local function scan_rowset_init(rs, opt, ...)

	update(rs, opt, ...)
	if rs.name then update(rs, rowset_attrs[rs.name]) end

	rs.db = rs.db or db
	rs.atomic = atomic
	assert(rs.scan, 'scan missing')
	rs.pk = collect(words(assert(rs.pk, 'pk missing')))
	assert(#rs.pk > 0, 'pk empty')

	local scan     --the prepared scan, built on first use
	local scans_by_params = {} --{'NAME1 NAME2' -> scan}; params sorted; '' for none.
	local row_scan        --unfiltered pk lookup for saves
	local load_scan_row   --pk lookup through the scan for no params
	local load_joined_row --unfiltered joined row for saves
	local write_table, write_member
	local key_names = {}  --{NAME,...} outputs holding write_table's pk
	local key_cols  = {}  --{COL,...}  the pk cols themselves
	local is_seq_pk       --the auto-inc col is the whole pk: ids reservable

	local insert_row, update_row, delete_row, load_row, load_row_by_pk --fw. decl.
	local reserve_ids --fw. decl.
	local changed_rows_loader, load_scan_changed_rows --fw. decl.

	--the scan for the col params present in a request (see COL PARAMS),
	--built on first use. needs a transaction: building a scan resolves its
	--table schema.
	local function scan_for_params(param_vals)
		local names = {} -- {name1, ...}
		local param_names = {} -- {name -> true}
		for name, def in pairs(rs.params) do
			if def.for_cols and not def.client_filter
				and param_vals[name] ~= nil
			then
				add(names, name)
				param_names[name] = true
			end
		end
		sort(names)
		local key = cat(names, ' ')
		local scan = scans_by_params[key]
		if not scan then
			scan = rs.scan(rs.db(), param_names):null_value(null)
			scans_by_params[key] = scan
		end
		return scan
	end

	local function is_write_field(f)
		return f.table == write_table and scan.out_specs[f.name].member == write_member
	end

	--building a scan resolves its table schema, which needs a transaction,
	--so this runs on the first request rather than at load time.
	function rs:do_prepare()
		local db = rs.db()
		--rs.params is not complete yet: the scan for no params adds its args.
		scan = rs.scan(db, empty):null_value(null)
		scans_by_params[''] = scan

		local fields = {}
		for i, name in ipairs(scan.out_cols) do
			local spec = scan.out_specs[name]
			local f
			if spec.table then
				f = db:field_from(spec.table, spec.col, name)
				f.table = spec.table
			else
				f = {readonly = true}
			end
			f.name = name
			fields[i] = f
		end
		rs.fields = fields

		write_table, write_member = find_write_table(db, scan.out_specs, rs.pk)

		for _, f in ipairs(fields) do
			if not is_write_field(f) then f.readonly = true end
		end

		if write_table then
			local schema = db:table_schema(write_table)
			local name_of_col = {}
			for _, f in ipairs(fields) do
				if is_write_field(f) then
					name_of_col[f.col] = f.name
				end
			end
			for i, col in ipairs(schema.pk) do
				key_names[i] = rs.pk[i]
				key_cols[i] = col
			end
			--the client binds params of a domain to the col groups of that domain:
			--the pk, and the fks whose cols are all in the output.
			if not rs.domains then
				rs.domains = {} -- {'COL ...' -> domain}
				add_fk_domains(rs.domains, schema, name_of_col)
				--a pk that is also an fk keeps its own domain.
				rs.domains[cat(key_names, ' ')] = write_table
			end
			local seq_field = schema.autoinc_field
			is_seq_pk = seq_field and #key_cols == 1 and key_cols[1] == seq_field.col
			rs.insert_row = insert_row
			rs.update_row = update_row
			rs.delete_row = delete_row
			if is_seq_pk then rs.reserve_ids = reserve_ids end

			--add table actions to rowset actions.
			if schema.actions then
				rs.actions = extend({}, rs.actions)
				local names = {} -- {action name -> true}
				for _, action in ipairs(rs.actions) do
					names[action.name] = true
				end
				for _, action in ipairs(schema.actions) do
					assertf(not names[action.name],
						'rowset %s: action name taken: %s', rs.name, action.name)
					names[action.name] = true
					local allow = action.allow
					if isfunc(allow) then
						allow = function() return action.allow(rs.db()) end
					end
					add(rs.actions, {
						name = action.name, label = action.label,
						reload = action.reload,
						accept_rows = action.accept_rows,
						allow = allow,
						fn = function(self, pks)
							action.fn(rs.db(), pks)
						end,
					})
				end
			end
		end

		if not rs.is_lookup then
			set_lookup_attrs(db, fields)
		end

		rs.params = rs.params or {} -- {param name -> def}
		for arg, field in pairs(scan.arg_fields) do
			if isstr(arg) then
				rs.params[arg] = update({accept_many = false}, field, rs.params[arg])
			end
		end

		--for a single table, repeat the same output over a pk lookup.
		local member = next(scan.member_scans)
		local outputs = write_table and not next(scan.member_scans, member)
			and {}
		for i, name in ipairs(scan.out_cols) do
			local spec = scan.out_specs[name]
			if outputs and spec.col then
				outputs[i] = {name = name, member = member, col = spec.col}
			else
				outputs = nil
			end
		end
		if outputs then
			local terms = {}
			for i, col in ipairs(key_cols) do
				terms[i] = col..' = :'..key_names[i]
			end
			row_scan = db:scan(write_table, cat(terms, ', '), member)
				:select(outputs):null_value(null)
			rs.load_row_by_pk = load_row_by_pk
		elseif write_table and scan.can_fetch_by_pk and write_member == scan.pk_member then
			local needs_args = false
			for name, inner in pairs(scan.member_scans) do
				if name ~= write_member and next(inner.arg_fields) then
					needs_args = true
					break
				end
			end
			if not needs_args then
				load_joined_row = scan:make_load_row(key_names, true)
				rs.load_row_by_pk = load_row_by_pk
			end
		end

		if load_joined_row or write_table and scan.table and scan.can_fetch_by_pk then
			rs.load_row = load_row
		end

		--the computed fields are not scan outputs, so they come after the
		--loops above that read the scan's out_specs.
		local computed_fields = rs.computed_fields and rs.computed_fields(db) or empty
		extend(fields, computed_fields)

		--changes to the tables of the computed fields are reported too.
		local source_tables   = update({}, scan.source_tables) -- {table -> true}
		local source_row_keys = {} -- {table -> f(raw_pk) -> table, raw_pk}
		for _, f in ipairs(computed_fields) do
			if f.source_table then
				source_tables[f.source_table] = true
				source_row_keys[f.source_table] = f.source_row_key
			end
		end

		init_load_changed_rows(rs, source_tables, source_row_keys,
			not rs.on_rows_changed and changed_rows_loader(scan)
				and load_scan_changed_rows)
	end

	function rs:load_rows(res, param_vals, load_opt)
		local scan = scan_for_params(param_vals)
		if load_opt.rows then
			res.rows = scan:rows_array('[]', param_vals)
		else
			res.col_vals = scan:cols_array(param_vals)
		end
		res.txn_id = rs.db():txn_id()
	end

	--loading changed rows

	local changed_rows_loaders = {} --{scan -> load_changed_rows() | false}

	--the scan's load_changed_rows(), or false if the scan can't fetch.
	--[[local]] function changed_rows_loader(scan)
		local load = changed_rows_loaders[scan]
		if load == nil then
			load = scan:make_load_changed_rows(rs.pk) or false
			changed_rows_loaders[scan] = load
		end
		return load
	end

	--fetch with the scan for the request's col params; for a scan that
	--can't fetch, answer reload.
	--[[local]] function load_scan_changed_rows(changes, param_vals)
		local load = changed_rows_loader(scan_for_params(param_vals))
		if not load then return false end
		return load(changes, param_vals)
	end

	--loading one row

	local function load_one_row(load, pk)
		local pk_vals = {}
		for i, name in ipairs(key_names) do
			pk_vals[i] = pk[name]
		end
		return load(empty, unpack(pk_vals, 1, #key_names))
	end

	--[[local]] function load_row(self, pk)
		load_scan_row = load_scan_row or scan:make_load_row(key_names)
		return load_one_row(load_scan_row, pk)
	end

	--[[local]] function load_row_by_pk(self, pk)
		if load_joined_row then return load_one_row(load_joined_row, pk) end
		local args = {}
		for _, name in ipairs(key_names) do
			args[name] = pk[name]
		end
		return row_scan:first('[]', args)
	end

	local function written_vals(vals)
		local t = {}
		for _, f in ipairs(rs.fields) do
			if is_write_field(f) then
				local v = vals[f.name]
				if v ~= nil then t[f.col] = v end
			end
		end
		return t
	end

	--[[local]] function insert_row(self, vals)
		local t = written_vals(vals)
		for _, name in ipairs(key_names) do
			check_for('row', nil, 'insert', vals[name] ~= nil,
				'pk required: %s', name)
		end
		rs.db():insert(write_table, '{}', t)
	end

	--[[local]] function reserve_ids(self, n)
		local first_id = rs.db():seq(write_table, n) + 1
		local ids = {}
		for i = 1, n do ids[i] = first_id + i - 1 end
		return ids
	end

	--[[local]] function update_row(self, pk, vals)
		local db = rs.db()
		local t = written_vals(vals)
		local keys = {}
		for i, name in ipairs(key_names) do
			keys[i] = pk[name]
			t[key_cols[i]] = keys[i]
		end
		--row deleted by another user: write nothing; reload_row() finds
		--it gone and answers remove.
		if not db:exists(write_table, unpack(keys, 1, #key_names)) then
			return false
		end
		db:update(write_table, '{}', t)
	end

	--[[local]] function delete_row(self, pk)
		local keys = {}
		for i, name in ipairs(key_names) do
			keys[i] = pk[name]
		end
		rs.db():del(write_table, unpack(keys, 1, #key_names))
	end

end

function scan_rowset(name, ...)
	return virtual_rowset(name, scan_rowset_init, ...)
end

--ROW CHANGE PUSH ------------------------------------------------------------

-- -> {rowset_name -> true}, txn_id of the read txn
function changed_rowsets_since(db, since_txn_id)
	local tables = attr(table_rowset_deps, db) -- {table -> rowset_names}
	local rowset_names = {} -- {rowset_name -> true}
	local read_txn_id -- txn_id of the read txn
	db:atomic('r', function()
		for txn_id, batch, gap in db:read_changes(since_txn_id) do
			--gap: the changed tables are unknown, push every rowset.
			if gap then
				for _, names in pairs(tables) do
					update(rowset_names, names)
				end
				break
			end
			for tbl in db:each_row_change(batch, tables) do
				update(rowset_names, tables[tbl])
			end
		end
		read_txn_id = db:txn_id()
	end)
	return rowset_names, read_txn_id
end

--the db owns the thread, so db:close() cancels the thread's wait.
function watch_row_changes(db)
	local th = thread(function()
		local f = inotify() -- woken by each commit, from any process
		f:add_watch(db.file..'.changes', IN_MODIFY)
		local since_txn_id = db:atomic('r', db.txn_id, db) -- last read txn
		while true do
			f:read_event()
			local rowset_names -- {rowset_name -> true}
			rowset_names, since_txn_id = changed_rowsets_since(db, since_txn_id)
			if next(rowset_names) then
				push_rowset_changed_events(rowset_names, since_txn_id)
			end
		end
	end, 'rowset-changes %s', db.file)
	th:setowner(db)
	resume(th)
end

--reload push-notifications --------------------------------------------------

local waiting_events_threads = {} --{thread -> true}
local changed_rowsets = {} --{events_req->{rowset->true}}
local last_txn_id = {} --{events_req->txn_id}; last txn_id pushed to events_req

local function add_changed_rowsets(req, rowsets, txn_id)
	local rt = changed_rowsets[req]
	for rowset_name in pairs(rowsets) do
		rt[rowset_name] = true
	end
	last_txn_id[req] = txn_id
end

function push_rowset_changed_events(rowsets, txn_id)
	for req in pairs(changed_rowsets) do
		add_changed_rowsets(req, rowsets, txn_id)
	end
	for thread in pairs(waiting_events_threads) do
		resume(thread)
	end
end

action('rowset.events', function()
	setheader('cache-control', 'no-cache')
	setconnectionclose()
	setcompress(false)
	local waiting_thread
	local rowsets = {}
	local req = http_request()
	changed_rowsets[req] = rowsets
	local function resume_waiting_thread()
		changed_rowsets[req] = nil
		last_txn_id[req] = nil
		if waiting_thread then
			return resume(waiting_thread, 'closed')
		end
	end
	--when client closes the socket...
	http_request():onfinish(resume_waiting_thread)
	--when we close the socket from another thread...
	http_request().tcp:onclose(resume_waiting_thread)
	--browser sends last-event-id header when it reconnects an EventSource,
	--which is the last txn_id received because we send txn_id as event-id.
	--push the rowsets that changed since.
	local last_event_id = tonumber(headers'last-event-id')
	if last_event_id then
		add_changed_rowsets(req, changed_rowsets_since(db(), last_event_id))
	else
		--a new EventSource gets the current txn_id as its first event-id,
		--so that it can send it back when it reconnects.
		local db = db()
		last_txn_id[req] = db:atomic('r', db.txn_id, db)
	end
	--the first message is sent without waiting: proxies answer 504 to a
	--request whose response headers don't arrive in time.
	while true do
		local t = {}
		local id = last_txn_id[req]
		t[#t+1] = 'id: '..id..'\n'
		for rowset_name in pairs(rowsets) do
			t[#t+1] = 'data: '..rowset_name..'\n'
			rowsets[rowset_name] = nil
		end
		t[#t+1] = '\n'
		local events = concat(t)
		assert(not out_buffering())
		out(events)
		out_flush()
		if isempty(rowsets) then
			local thread = currentthread()
			waiting_events_threads[thread] = true
			waiting_thread = thread
			local action = suspend()
			waiting_events_threads[thread] = nil
			waiting_thread = nil
			if action == 'closed' then
				break
			end
		end
	end
end)

--STARTUP VALIDATION ---------------------------------------------------------

function prepare_table_rowsets()
	for tbl, schema in sortedpairs(db().schema.tables) do
		local name = 'table_'..tbl
		local rs = rowsets[name]
		rs:prepare()
	end
end

--LOOKUP ROWSETS -------------------------------------------------------------

dynamic_rowset('^lookup_(.+)$', function(tbl, name)
	local schema = checkfound(db():atomic('any', function(tbl)
		return db():table_schema(tbl)
	end, tbl))
	local name_col = schema.name_col or schema.fields.name and 'name'
		or #schema.pk == 1 and schema.pk[1]
	local cols = extend({}, schema.pk)
	if name_col then
		local f = schema.fields[name_col]
		if not f then
			name_col = nil --TODO: warn here
		elseif not f.key_index then
			add(cols, name_col)
		end
	end
	if schema.lookup_extra_cols then
		local selected = index(cols)
		for col in words(schema.lookup_extra_cols) do
			if not selected[col] then
				assertf(schema.fields[col],
					'unknown lookup_extra_cols column: %s.%s', tbl, col)
				add(cols, col)
				selected[col] = true
			end
		end
	end
	local sel = cat(cols, ', ')
	return scan_rowset(name, {
		is_lookup = true,
		allow = schema.allow,
		scan = function(db) return db:scan(tbl, ''):select(sel) end,
		pk = cat(schema.pk, ' '),
		name_col = name_col,
		internal = true,
		can_add_rows = false,
		can_change_rows = false,
		can_remove_rows = false,
	})
end)

--TABLE ROWSETS --------------------------------------------------------------

local function upper_word(c) return ' '..c:upper() end

local function table_label(tbl, schema)
	return schema.label
		or tbl:gsub('^%w', string.upper):gsub('_(%w)', upper_word)
end

--[[
the field added by members_of(): the ids of the rows linked to each row.
fk: the link table's fk to the row's table. col: the link table's col with
the linked ids. col_fk: the fk of col. is_fk_col_first: the link table's pk
is (fk_col, col), not (col, fk_col). called in a txn.
when a link row changes, the row that it links to is reported as changed.
on save, the client sends the old ids in old_vals (none for a new row), and
only the added and removed links are written.
]]
local function member_ids_field(name, fk, col, col_fk, is_fk_col_first)
	local db = db()
	local link_tbl = fk.table
	local fk_col   = fk.cols[1]
	local pk_col   = fk.ref_cols[1]
	local ids_scan = db:scan(fk.index.name, fk_col..' = ?'):select(col)
	local row_schema = db:table_schema(fk.ref_table)
	assertf(#row_schema.pk == 1 and row_schema.pk[1] == pk_col,
		'members_of: %s.%s does not reference the pk of %s',
		link_tbl, fk_col, fk.ref_table)
	local link_key = MDBX_val() -- {data, size}, encoded link table pk
	local encode_row_key = db:key_encoder(db:table_schema(link_tbl), {fk_col},
		row_schema, nil, link_key)
	local f = {
		name = name,
		type = 'id_list',
		source_table = link_tbl,
		source_row_key = function(raw_pk)
			link_key.data, link_key.size = raw_pk, #raw_pk
			local _, p, sz = encode_row_key()
			return fk.ref_table, str(p, sz)
		end,
		compute = function(rs, vals)
			local ids = ids_scan:cols_array{vals[pk_col]}[1]
			return ids[1] ~= nil and ids or nil
		end,
		save = function(rs, pk, vals, old_vals)
			local db = rs.db()
			local id = pk[pk_col]
			local ids        = repl(vals[name], null) or empty
			local old_ids    = repl(old_vals[name], null) or empty
			local id_set     = index(ids) -- {id -> i}
			local old_id_set = index(old_ids) -- {id -> i}
			for _, old_id in ipairs(old_ids) do
				if not id_set[old_id] then
					if is_fk_col_first then
						db:del(link_tbl, id, old_id)
					else
						db:del(link_tbl, old_id, id)
					end
				end
			end
			--another user may have added the same link.
			for _, new_id in ipairs(ids) do
				if not old_id_set[new_id] then
					db:upsert(link_tbl, '{}', {
						[fk_col] = id,
						[col] = new_id,
					})
				end
			end
		end,
	}
	set_fk_lookup_attrs(db, f, col_fk)
	return f
end

dynamic_rowset('^table_(.+)$', function(tbl, name)
	local schema = checkfound(db():atomic('any', function(tbl)
		return db():table_schema(tbl)
	end, tbl))

	--the fields added to tbl by members_of() on its link tables.
	local function member_fields(db)
		local fields = {} -- {field1, ...}
		for _, fk in pairs(db:table_schema(tbl).ref_fks or empty) do
			local link_schema = db:table_schema(fk.table)
			local def = link_schema.members_of
			if def and #fk.cols == 1 and fk.cols[1] == def.fk_col then
				local pk = link_schema.pk
				assertf(#pk == 2 and (pk[1] == def.fk_col or pk[2] == def.fk_col),
					'members_of: pk of %s is not %s and one other col',
					fk.table, def.fk_col)
				local is_fk_col_first = pk[1] == def.fk_col
				local col = is_fk_col_first and pk[2] or pk[1]
				add(fields, member_ids_field(def.field_name, fk, col,
					fks_by_col(link_schema)[col], is_fk_col_first))
			end
		end
		return fields
	end

	checkfound(not schema.is_index)
	if schema.members then
		assertf(is_link_table(schema), 'members: `%s` is not a link table', tbl)
		return members_rowset(name, tbl, {
			label = table_label(tbl, schema),
			info = schema.info,
			category = schema.category,
			icon = schema.icon,
			internal = schema.internal,
			allow = schema.allow,
		})
	end
	local params = {}
	local pk_cols = index(schema.pk)
	for name, fk in pairs(schema.fks or empty) do
		local is_fk_on_pk = true
		for _, col in ipairs(fk.cols) do
			is_fk_on_pk = is_fk_on_pk and pk_cols[col] ~= nil
		end
		params[name] = {
			for_cols = cat(fk.cols, ' '),
			lookup_cols = cat(fk.ref_cols, ' '),
			lookup_rowset_name = 'table_'..fk.ref_table,
			domain = fk.ref_table,
			client_filter = true,
			auto_bind = is_fk_on_pk or fk.ondelete == 'cascade',
		}
	end

	--the server filters by the one single-col auto_bind fk, if the table has
	--only one, through that fk's index. the nav filters by the others.
	local server_param -- fk name; false when the table has several
	for name, def in pairs(params) do
		if def.auto_bind and #schema.fks[name].cols == 1 then
			if server_param then
				server_param = false
				break
			end
			server_param = name
		end
	end
	if server_param then
		params[server_param].client_filter = false
	end

	local sel = cat(schema.cols, ', ')
	local name_col = schema.name_col or schema.fields.name and 'name'
	return scan_rowset(name, {
		label = table_label(tbl, schema),
		info = schema.info,
		category = schema.category,
		icon = schema.icon,
		internal = schema.internal,
		allow = schema.allow,
		scan = function(db, param_names)
			if server_param and param_names[server_param] then
				local fk = db:table_schema(tbl).fks[server_param]
				return db:scan(fk.index.name, fk.cols[1]..' in :'..server_param)
					:select(sel)
			end
			return db:scan(tbl, ''):select(sel)
		end,
		pk = cat(schema.pk, ' '),
		params = params,
		computed_fields = member_fields,
		parent_col = schema.parent_col,
		tree_col = schema.parent_col and name_col,
	})
end)

--MEMBERS ROWSETS ------------------------------------------------------------

local function members_rowset_init(rs, link_table, ...)

	rs.allow_unfiltered = false
	update(rs, ...)
	if rs.name then update(rs, rowset_attrs[rs.name]) end
	rs.db = rs.db or db
	rs.atomic = atomic

	local lookups    -- {{key_col=, table=, col=, param=},...} in pk order
	local outputs    -- {{name=, member=, col=},...} in field order
	local scans = {} -- {'1'|'0' per key col's param presence -> scan}

	function rs:do_prepare()
		local db = rs.db()
		local schema = db:table_schema(link_table)

		local fk_names = {} -- {col -> fk name}
		for name, fk in pairs(schema.fks or empty) do
			if #fk.cols == 1 then
				fk_names[fk.cols[1]] = name
			end
		end

		local fields = {}
		outputs = {}
		local function add_field(f, member, col)
			add(fields, f)
			f.index = #fields
			outputs[f.index] = {name = f.name, member = member, col = col}
		end

		add_field({name = '$member', type = 'bool', not_null = true,
			label = 'Member', icon = 'check'}, link_table, schema.pk[1])

		lookups = {}
		local link_name_of_col = {} -- {link table col -> field name}
		rs.params = {}
		for i, col in ipairs(schema.pk) do
			local fk_name = assertf(fk_names[col], 'members: no fk: %s.%s',
				link_table, col)
			local fk = schema.fks[fk_name]
			local lrs = rowsets['lookup_'..fk.ref_table]
			local lookup = {
				key_col = col,
				table = fk.ref_table,
				col = fk.ref_cols[1],
				param = fk_name,
			}
			lookups[i] = lookup
			lookup.name_of_col = {[lookup.col] = col} -- {col -> field name}
			rs.params[lookup.param] = {
				for_cols = col,
				lookup_cols = lookup.col,
				lookup_rowset_name = 'table_'..lookup.table,
				domain = lookup.table,
			}
			local f = update({}, schema.fields[col])
			f.name = col
			f.table = link_table
			link_name_of_col[col] = f.name
			f.readonly = true
			f.hidden = lrs.name_col ~= nil and lrs.name_col ~= lookup.col
			add_field(f, col, lookup.col)
		end

		for _, col in ipairs(schema.cols) do
			if not schema.fields[col].key_index then
				local f = update({}, schema.fields[col])
				f.name = col
				f.table = link_table
				link_name_of_col[col] = f.name
				add_field(f, link_table, col)
			end
		end

		for _, lookup in ipairs(lookups) do
			local lschema = db:table_schema(lookup.table)
			local name_col = rowsets['lookup_'..lookup.table].name_col
			for _, col in ipairs(lschema.cols) do
				if col ~= lookup.col then
					local f = update({}, lschema.fields[col])
					f.name = lookup.key_col..'_'..col
					f.table = lookup.table
					f.readonly = true
					if col ~= name_col then f.hidden = true end
					lookup.name_of_col[col] = f.name
					add_field(f, lookup.key_col, col)
				end
			end
		end

		--the client binds params of a domain to the col groups of that domain:
		--the link table's pk and fks, and the lookup tables' fks, whose cols
		--are all in the output.
		rs.domains = {} -- {'COL ...' -> domain}
		add_fk_domains(rs.domains, schema, link_name_of_col)
		for _, lookup in ipairs(lookups) do
			local lschema = db:table_schema(lookup.table)
			add_fk_domains(rs.domains, lschema, lookup.name_of_col)
		end
		rs.domains[cat(schema.pk, ' ')] = link_table

		set_lookup_attrs(db, fields)

		rs.fields = fields
		rs.pk = cat(schema.pk, ' ')

		local source_tables = {[link_table] = true} -- {table -> true}
		for _, lookup in ipairs(lookups) do
			source_tables[lookup.table] = true
		end
		init_load_changed_rows(rs, source_tables, empty)
	end

	local function create_scan(param_vals)
		local db = rs.db()
		local scan
		local link_path = {}
		for i, lookup in ipairs(lookups) do
			local path = param_vals[lookup.param]
				and {{lookup.col, 'in_list', {arg = lookup.param}}} or ''
			local lookup_scan = db:scan(lookup.table, path, lookup.key_col)
			if scan then
				scan = scan:join(lookup_scan)
			else
				scan = lookup_scan
			end
			link_path[i] = {lookup.key_col, '=',
				{scan = lookup_scan, col = lookup.col}}
		end
		return scan:left_join(db:scan(link_table, link_path, link_table))
			:select(outputs):null_value(null)
	end

	local function read_rows(param_vals)
		local key = ''
		for _, lookup in ipairs(lookups) do
			key = key..(param_vals[lookup.param] and '1' or '0')
		end
		local scan = scans[key]
		if not scan then
			scan = create_scan(param_vals)
			scans[key] = scan
		end
		scan.close()
		local rows = scan:rows_array('[]', param_vals)
		for _, row in ipairs(rows) do
			row[1] = row[1] ~= null
		end
		return rows
	end

	function rs:load_rows(res, param_vals)
		res.rows = read_rows(param_vals)
		res.txn_id = rs.db():txn_id()
	end

	function rs:load_row(pk)
		local param_vals = {}
		for _, lookup in ipairs(lookups) do
			param_vals[lookup.param] = {pk[lookup.key_col]}
		end
		return read_rows(param_vals)[1]
	end

	function rs:update_row(pk, vals)
		local db = rs.db()
		local keys = {}
		for i, lookup in ipairs(lookups) do
			keys[i] = pk[lookup.key_col]
		end
		local member_readonly = rs.fields['$member'].readonly
		if vals['$member'] == false then
			db:del(link_table, unpack(keys, 1, #lookups))
		else
			if member_readonly then
				local exists = db:exists(link_table, unpack(keys, 1, #lookups))
				allow(exists)
			end
			local t = {}
			for i, lookup in ipairs(lookups) do
				t[lookup.key_col] = keys[i]
			end
			for _, f in ipairs(rs.fields) do
				if f.table == link_table then
					local v = vals[f.name]
					if v ~= nil then t[f.col] = v end
				end
			end
			db:upsert(link_table, '{}', t)
		end
	end

	function rs:on_rows_changed(changes, param_vals)
		local db = rs.db()
		local rows = {}
		local seen = {} -- {'KEY1\0KEY2...' -> true}
		local n = #lookups
		local function add_rows(param_vals)
			for _, row in ipairs(read_rows(param_vals)) do
				local k = concat(row, '\0', 2, n + 1)
				if not seen[k] then
					seen[k] = true
					add(rows, row)
				end
			end
		end
		local function is_requested(param, v)
			local vals = param_vals[param]
			return vals == nil or indexof(v, vals) ~= nil
		end
		while true do
			local change = {changes()} -- {table, pk_val1, ...}
			local tbl = change[1]
			if tbl == nil then break end
			if tbl == link_table then
				local key_vals = {} -- {param -> {val}}
				local is_in_params = true
				for i, lookup in ipairs(lookups) do
					local v = change[i + 1]
					is_in_params = is_in_params and is_requested(lookup.param, v)
					key_vals[lookup.param] = {v}
				end
				if is_in_params then add_rows(key_vals) end
			end
			for _, lookup in ipairs(lookups) do
				local id = change[2]
				if tbl == lookup.table and is_requested(lookup.param, id) then
					if not db:exists(lookup.table, id) then return false end
					local narrowed_vals = update({}, param_vals)
					narrowed_vals[lookup.param] = {id}
					add_rows(narrowed_vals)
				end
			end
		end
		return {rows = rows}
	end

end

function members_rowset(name, ...)
	return virtual_rowset(name, members_rowset_init, ...)
end
