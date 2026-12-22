require'rowset_mdbx'

local test = setmetatable({}, {__newindex = function(t, k, v)
	rawset(t, k, v)
	rawset(t, #t+1, k)
end})

local function test_file(name)
	return '/tmp/sdk_rowset_members_of_test_'..name..'_'..uuid()..'.mdb'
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
local function apply_changes_in_txn(rs, ...)
	return rs:atomic('w', rs.apply_changes, rs, ...)
end

local function members_of_schema()
	local schema = mdbx_schema()
	schema:import(function()
		import'schema_mdbx'
		tables.grp = {
			grp   , idpk,
			name  , name,
		}
		tables.person = {
			person, idpk,
			name  , name,
		}
		tables.grp_person = {
			members_of(grp, persons),
			grp   , id, not_null, child_fk,
			person, id, not_null, child_fk, pk(grp, person),
		}
	end)
	return schema
end

--run f(db, rs) against a fresh db with three groups, three persons and the
--links g1-p1, g2-p1 and g2-p3. db() returns that db while f runs.
local function with_db(name, f)
	local file = test_file(name)
	cleanup(file)
	local tdb = mdbx_open(file)
	tdb.schema = members_of_schema()
	tdb:sync_schema()
	tdb:open_changes_file(pagesize())
	current_db = tdb
	local ok, err = xpcall(function()
		tdb:atomic('w', function()
			tdb:insert('grp', '{}', {grp = 1, name = 'g1'})
			tdb:insert('grp', '{}', {grp = 2, name = 'g2'})
			tdb:insert('grp', '{}', {grp = 3, name = 'g3'})
			tdb:insert('person', '{}', {person = 1, name = 'p1'})
			tdb:insert('person', '{}', {person = 2, name = 'p2'})
			tdb:insert('person', '{}', {person = 3, name = 'p3'})
			tdb:insert('grp_person', '{}', {grp = 1, person = 1})
			tdb:insert('grp_person', '{}', {grp = 2, person = 1})
			tdb:insert('grp_person', '{}', {grp = 2, person = 3})
		end)
		local rs = rowsets.table_grp
		rs:prepare()
		f(tdb, rs)
	end, debug.traceback)
	current_db = nil
	rowsets.table_grp = nil
	rowsets.lookup_person = nil
	if tdb.env then tdb:close() end
	cleanup(file)
	assert(ok, err)
end

--{grp -> persons} from loading rs.
local function load_persons(rs)
	local t = {}
	local pi = rs.fields.persons.index
	for _, row in ipairs(load_in_txn(rs, {}, {rows = true}).rows) do
		t[row[1]] = row[pi]
	end
	return t
end

local function save(rs, op, pk, values, old_values)
	local res = apply_changes_in_txn(rs,
		{rows = {{type = op, pk = pk, values = values, old_values = old_values}}}, {})
	local rt = res.rows[1]
	assert(not rt.error and not rt.field_errors, rt.error)
	return rt
end

local function ids_text(ids)
	return ids == null and 'null' or cat(ids, ' ')
end

function test.load()
	with_db('load', function(tdb, rs)
		local f = rs.fields.persons
		assert(f.type == 'id_list' and not f.readonly)
		assert(f.lookup_rowset_name == 'lookup_person')
		local persons = load_persons(rs)
		assert(ids_text(persons[1]) == '1')
		assert(ids_text(persons[2]) == '1 3')
		assert(persons[3] == null)
		local col_vals = load_in_txn(rs, {}).col_vals
		assert(ids_text(col_vals[rs.fields.persons.index][2]) == '1 3')
	end)
end

function test.save()
	with_db('save', function(tdb, rs)
		local rt = save(rs, 'update', {grp = 2}, {persons = {2, 3}},
			{persons = {1, 3}})
		assert(ids_text(rt.values[rs.fields.persons.index]) == '2 3')
		save(rs, 'update', {grp = 1}, {persons = null}, {persons = {1}})
		save(rs, 'new', nil, {grp = 4, name = 'g4', persons = {3, 1}})
		--another user added 2 to g3 after this user loaded it without 2.
		tdb:atomic('w', tdb.insert, tdb, 'grp_person', '{}', {grp = 3, person = 2})
		save(rs, 'update', {grp = 3}, {persons = {2, 1}}, {persons = null})
		local persons = load_persons(rs)
		assert(persons[1] == null)
		assert(ids_text(persons[3]) == '1 2')
		assert(ids_text(persons[4]) == '1 3')
	end)
end

--a link row change is sent as its group's row, not as a reload.
function test.load_changed_rows()
	with_db('load_changed_rows', function(tdb, rs)
		local since = {since_txn_id = load_in_txn(rs, {}, {rows = true}).txn_id}
		tdb:atomic('w', function()
			tdb:del('grp_person', 2, 1)
			tdb:insert('grp_person', '{}', {grp = 3, person = 2})
		end)
		local res = rs:exec_load_changed_rows({}, since)
		assert(not res.reload and #res.rows == 2 and #res.removed_pks == 0)
		local persons = {} -- {grp -> persons}
		for _, row in ipairs(res.rows) do
			persons[row[1]] = row[rs.fields.persons.index]
		end
		assert(ids_text(persons[2]) == '3')
		assert(ids_text(persons[3]) == '2')
	end)
end

for _, name in ipairs(test) do
	io.write('test.', name, ' ... ')
	test[name]()
	print'ok'
end
print('ok: '..#test..', failed: 0')
