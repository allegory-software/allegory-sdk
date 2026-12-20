require'mdbx_schema'

local test = setmetatable({}, {__newindex = function(t, k, v)
	rawset(t, k, v)
	rawset(t, #t+1, k)
end})

local function test_file(name)
	return '/tmp/sdk_mdbx_schema_test_'..name..'_'..uuid()..'.mdb'
end

local function cleanup(file)
	os.remove(file)
	os.remove(file..'-lck')
	os.remove(file..'.changes')
end

--run f(db, file) against a fresh isolated db.
local function with_db(name, f)
	local file = test_file(name)
	cleanup(file)
	local db = mdbx_open(file)
	local ok, err = xpcall(f, debug.traceback, db, file)
	if db.env then db:close() end
	cleanup(file)
	assert(ok, err)
end

--populate via build(db), close, reopen (so schema is loaded from $schema),
--then verify via check(db).
local function with_db_reopen(name, build, check)
	local file = test_file(name)
	cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		build(db)
		db:close()
		db = mdbx_open(file)
		check(db)
		db:close()
	end, debug.traceback)
	cleanup(file)
	assert(ok, err)
end

--deep-equal for scalars, strings and array tables (treats nil == nil).
local function valeq(a, b)
	if istab(a) and istab(b) then
		if #a ~= #b then return false end
		for i=1,#a do if a[i] ~= b[i] then return false end end
		return true
	end
	return a == b
end

local function S(v) --printable form for assert messages.
	if istab(v) then return '{'..cat(imap(v, tostring), ',')..'}' end
	return tostring(v)
end

local function try_mutation(db, f, ...)
	return catch('row field', db.atomic, db, 'w', f, db, ...)
end

local function try_schema(db, f, ...)
	return catch('schema', db.atomic, db, 'w', f, db, ...)
end

local function check_row_error(err, event, tab, message)
	assert(iserror(err, 'row'), tostring(err))
	assert(err.event == event, tostring(err.event))
	assert(err.table == tab, tostring(err.table))
	if message then assert(err.message == message, tostring(err.message)) end
end

local function is_row_error(err, message)
	return iserror(err, 'row')
		and (not message or err.message:find(message, 1, true))
end

--schema-graph consistency invariants, checked against the persisted $schema
--catalog (reloaded fresh). meant to catch DDL that leaves the schema in a
--half-updated state. invariants:
--  * catalog <-> $schema: every live table has a $schema row and vice-versa;
--  * every index table is in its value table's runtime index graph;
--  * runtime indexes cover every `ixs` declaration and fk index link;
--  * fk <-> ref_fks are bidirectionally consistent (and ref_table matches).
local function assert_consistent(db, ctx)
	ctx = ctx and (ctx..': ') or ''
	local function E(cond, msg) assert(cond, ctx..msg) end
	local tables = {} --live tables from the catalog, minus the $schema meta table.
	for name in db:each_table() do
		if name ~= '$schema' then tables[name] = true end
	end
	if db:table_exists'$schema' then --every $schema row must map to a live table.
		for _, k, k_sz in db:each_raw'$schema' do
			local tname = str(k, k_sz)
			E(tables[tname], '$schema row with no table: '..tname)
		end
	end
	for name in pairs(tables) do
		local is_ix = name:find('/', 1, true) ~= nil
		local sch = db:load_table_schema(name)
		E(sch, 'table with no $schema: '..name)
		if is_ix then
			E(sch.is_index, 'index $schema not is_index: '..name)
			local vt = sch.val_table
			E(vt and tables[vt], 'index val_table missing: '..name)
			local v = db:load_table_schema(vt)
			E(v.indexes and v.indexes[name],
				'index missing from value table runtime graph: '..name)
		else
			local live = {}
			for _, ix in ipairs(sch.indexes or {}) do
				E(ix.val_table == name, 'index val_table mismatch: '..ix.name)
				E(sch.indexes[ix.name] == ix, 'index missing from name map: '..ix.name)
				E(tables[ix.name], 'missing index table: '..ix.name..' (for '..name..')')
				E(not live[ix.name], 'duplicate runtime index: '..ix.name)
				live[ix.name] = true
			end
			for ix_name in pairs(sch.ixs or {}) do
				E(live[ix_name], 'declared index missing from runtime graph: '..ix_name)
			end
			for fk_name, fk in pairs(sch.fks or {}) do
				E(fk.index and live[fk.index.name],
					'fk index missing from runtime graph: '..name..'/'..fk_name)
				E(sch.indexes[fk.index.name] == fk.index,
					'fk index differs from runtime name map: '..name..'/'..fk_name)
			end
			if sch.fks then --forward: each fk has a reverse ref on its parent.
				for fkn, fk in pairs(sch.fks) do
					local p = db:load_table_schema(fk.ref_table)
					E(p, 'fk parent missing: '..fk.ref_table..' (fk '..fkn..')')
					E(p.ref_fks and p.ref_fks[name..'/'..fkn],
						'fk has no reverse ref: '..name..'/'..fkn)
				end
			end
			if sch.ref_fks then --back: each reverse ref maps to a live child fk.
				for key in pairs(sch.ref_fks) do
					local tbl, fk_name = key:match'^([^/]+)/(.+)$'
					local c = db:load_table_schema(tbl)
					E(c and c.fks and c.fks[fk_name], 'dangling ref_fks: '..key)
					E(c.fks[fk_name].ref_table == name, 'ref_fks target mismatch: '..key)
				end
			end
		end
	end
end

-- numeric keys and values ---------------------------------------------------

--ascending value lists per type, as exact-typed cdata so encode/decode is
--checked with exact == (no FP/precision surprises). lists are sorted ascending.
local num_vals = {
	u8  = {0, 1, 2, 0xff},
	u16 = {0, 1, 2, 0xffff},
	u32 = {0, 1, 2, 0xffffffff},
	i8  = {-128, -2, -1, 0, 1, 2, 127},
	i16 = {-32768, -2, -1, 0, 1, 2, 32767},
	i32 = {-2147483648, -2, -1, 0, 1, 2, 2147483647},
	f32 = {cast('float', -1e9), -2, -1, cast('float', -0.5), 0, cast('float', 0.5), 1, 2, cast('float', 1e9)},
	f64 = {-1e15, -2, -1, -0.5, 0, 0.5, 1, 2, 1e15},
}

--single numeric key + two numeric vals at fixed offsets, asc and desc.
--checks: value round-trip and key ordering for every scalar type.
function test.numeric_keys_and_values()
	with_db('numeric_keys_and_values', function(db)
		db:begin'w'
		for typ in words'u8 u16 u32 i8 i16 i32 f32 f64' do
			local ct = ctype(typ)
			local vals = imap(num_vals[typ], function(v) return ct(v) end)
			for order in words'asc desc' do
				local name = typ..':'..order
				local desc = order == 'desc'
				db:create_table(name, {
					name = name,
					fields = {
						{col = 'k' , mdbx_type = typ, not_null = true},
						{col = 'v1', mdbx_type = typ},
						{col = 'v2', mdbx_type = typ},
					},
					pk = {'k', desc = {desc}},
				})
				local recs = imap(vals, function(v) return {v, v, v} end)
				db:put_records(name, '[k v1 v2]', recs)

				local exp = extend({}, vals)
				if desc then reverse(exp) end
				local i = 0
				for cur, k, v1, v2 in db:each(name) do
					i = i + 1
					assertf(k  == exp[i], '%s.k[%d]: %s ~= %s' , name, i, S(k ), S(exp[i]))
					assertf(v1 == exp[i], '%s.v1[%d]: %s ~= %s', name, i, S(v1), S(exp[i]))
					assertf(v2 == exp[i], '%s.v2[%d]: %s ~= %s', name, i, S(v2), S(exp[i]))
				end
				assertf(i == #exp, '%s: row count %d ~= %d', name, i, #exp)
			end
		end
		db:commit()
	end)
end

--bool key + two bool vals, asc and desc. checks round-trip (false/true) and ordering.
function test.bool_keys_and_values()
	with_db('bool_keys_and_values', function(db)
		db:begin'w'
		local vals = {false, true}
		for order in words'asc desc' do
			local name = 'bool:'..order
			local desc = order == 'desc'
			db:create_table(name, {
				name = name,
				fields = {
					{col = 'k' , mdbx_type = 'bool', not_null = true},
					{col = 'v1', mdbx_type = 'bool'},
					{col = 'v2', mdbx_type = 'bool'},
				},
				pk = {'k', desc = {desc}},
			})
			local recs = imap(vals, function(v) return {v, v, v} end)
			db:put_records(name, '[k v1 v2]', recs)

			local exp = extend({}, vals)
			if desc then reverse(exp) end
			local i = 0
			for cur, k, v1, v2 in db:each(name) do
				i = i + 1
				assertf(k  == exp[i], '%s.k[%d]: %s ~= %s' , name, i, S(k ), S(exp[i]))
				assertf(v1 == exp[i], '%s.v1[%d]: %s ~= %s', name, i, S(v1), S(exp[i]))
				assertf(v2 == exp[i], '%s.v2[%d]: %s ~= %s', name, i, S(v2), S(exp[i]))
			end
			assertf(i == #exp, '%s: row count %d ~= %d', name, i, #exp)
		end
		db:commit()
	end)
end

-- varsize keys --------------------------------------------------------------

--single utf8 varsize key + varsize val at a fixed offset, asc and desc.
function test.varsize_key_single()
	with_db('varsize_key_single', function(db)
		db:begin'w'
		for order in words'asc desc' do
			local name = 'vk1:'..order
			local desc = order == 'desc'
			db:create_table(name, {
				name = name,
				fields = {
					{col = 's', mdbx_type = 'utf8', maxlen = 100, nozero = true, not_null = true},
					{col = 'v', mdbx_type = 'utf8', maxlen = 100},
				},
				pk = {'s', desc = {desc}},
			})
			local t = {{'a','b'}, {'bb',nil}, {'aa','bb'}, {'b',nil}}
			db:put_records(name, '[]', t)
			sort(t, function(r1, r2)
				if desc then return r2[1] < r1[1] else return r1[1] < r2[1] end
			end)
			local i = 0
			for cur, row in db:each(name, '[]') do
				i = i + 1
				assertf(row[1] == t[i][1], '%s.s[%d]: %s ~= %s', name, i, S(row[1]), S(t[i][1]))
				assertf(row[2] == t[i][2], '%s.v[%d]: %s ~= %s', name, i, S(row[2]), S(t[i][2]))
			end
			assertf(i == #t, '%s: row count %d ~= %d', name, i, #t)
		end
		db:commit()
	end)
end

--composite utf8 varsize key (2 cols) + 2 varsize vals at dyn offsets, with
--nulls. checks ordering for all asc/desc combos, dyn-offset val layout, nulls.
function test.varsize_key_composite()
	with_db('varsize_key_composite', function(db)
		db:begin'w'
		for o1 in words'asc desc' do
		for o2 in words'asc desc' do
			local name = ('vk2:%s:%s'):format(o1, o2)
			local s1_desc = o1 == 'desc'
			local s2_desc = o2 == 'desc'
			db:create_table(name, {
				name = name,
				fields = {
					{col = 's1', mdbx_type = 'utf8', maxlen = 100, nozero = true, not_null = true},
					{col = 's2', mdbx_type = 'utf8', maxlen = 100, nozero = true, not_null = true},
					{col = 's3', mdbx_type = 'utf8', maxlen = 100},
					{col = 's4', mdbx_type = 'utf8', maxlen = 100},
				},
				pk = {'s1', 's2', desc = {s1_desc, s2_desc}},
			})
			local t = {
				{'a' , 'b'  , 'a' , nil },
				{'a' , 'a'  , 'a' , 'a' },
				{'a' , 'aaa', 'a' , 'aaa'},
				{'a' , 'bbb', 'a' , nil },
				{'aa', 'a'  , 'aa', 'a' },
				{'aa', 'b'  , 'aa', nil },
				{'bb', 'a'  , nil , 'a' },
				{'bb', 'aa' , nil , 'aa'},
				{'bb', 'bb' , nil , nil },
				{'aa', 'bb' , 'aa', nil },
				{'b' , 'a'  , nil , 'a' },
				{''  , 'a'  , ''  , 'a' },
				{'a' , ''   , 'a' , ''  },
				{'xx', 'y'  , 'z' , 'zz'},
			}
			db:put_records(name, t)
			sort(t, function(r1, r2)
				local c1; if s1_desc then c1 = r2[1] < r1[1] else c1 = r1[1] < r2[1] end
				local c2; if s2_desc then c2 = r2[2] < r1[2] else c2 = r1[2] < r2[2] end
				if r1[1] == r2[1] then return c2 else return c1 end
			end)
			local i = 0
			for cur, s1, s2, s3, s4 in db:each(name) do
				i = i + 1
				assert(db:is_null(name, 's3', s1, s2) == (s3 == nil))
				assert(db:is_null(name, 's4', s1, s2) == (s4 == nil))
				assertf(valeq(s1, t[i][1]), '%s.s1[%d]: %s ~= %s', name, i, S(s1), S(t[i][1]))
				assertf(valeq(s2, t[i][2]), '%s.s2[%d]: %s ~= %s', name, i, S(s2), S(t[i][2]))
				assertf(valeq(s3, t[i][3]), '%s.s3[%d]: %s ~= %s', name, i, S(s3), S(t[i][3]))
				assertf(valeq(s4, t[i][4]), '%s.s4[%d]: %s ~= %s', name, i, S(s4), S(t[i][4]))
			end
			assertf(i == #t, '%s: row count %d ~= %d', name, i, #t)
			--spot-check a point lookup of dyn-offset vals.
			local s3, s4 = db:find(name, 's3 s4', 'xx', 'y')
			assert(s3 == 'z' and s4 == 'zz')
		end
		end
		db:commit()
	end)
end

-- value layout edge cases ---------------------------------------------------

function test.binary_schema_types()
	local sc = mdbx_schema()
	sc:import(function()
		import'schema_mdbx'
		tables.t = {
			id, idpk,
			payload, binary,
			digest, hash(4),
		}
	end)
	local payload = sc.tables.t.fields.payload
	local digest = sc.tables.t.fields.digest
	assert(payload.mdbx_type == 'binary')
	assert(payload.to_text('\0\xff', payload) == '00ff')
	assert(digest.mdbx_type == 'binary')
	assert(digest.fixed and digest.maxlen == 4)
end

--binary is an opaque byte string, including embedded zeroes.
function test.binary_value()
	with_db_reopen('binary_value', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'b' , mdbx_type = 'binary', maxlen = 4},
				{col = 'h' , mdbx_type = 'binary', maxlen = 4, fixed = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, b = '\0\1\xfe\xff', h = 'hash'})
		db:insert('t', '{}', {id = 2, b = '', h = '\0\0\0\0'})
		assert(db:find('t', 'b', 1) == '\0\1\xfe\xff')
		assert(db:find('t', 'b', 2) == '')
		assert(db:find('t', 'h', 2) == '\0\0\0\0')
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.b.mdbx_type == 'binary')
		assert(db:find('t', 'b', 1) == '\0\1\xfe\xff')
		db:commit()
	end)
end

--fixed-size array placed (by col order) between two varsize vals.
--regression guard for the val-field sort bug (fixed-size col must not land
--in the dynamic-offset region and break the offset chain).
function test.fixed_array_value()
	with_db('fixed_array_value', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 's1', mdbx_type = 'utf8', maxlen = 8},
				{col = 'a' , mdbx_type = 'u8'  , maxlen = 4, fixed = true},
				{col = 's2', mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, s1 = 'hello', a = {10,20,30,40}, s2 = 'world'})
		local r = db:find('t', '{s1 a s2}', 1)
		assert(r.s1 == 'hello', S(r.s1))
		assert(r.s2 == 'world', S(r.s2))
		assert(valeq(r.a, {10,20,30,40}), S(r.a))
		db:commit()
	end)
end

--variable-size (non-utf8) array value: round-trip, empty, and max-len.
function test.varsize_array_value()
	with_db('varsize_array_value', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'a' , mdbx_type = 'u16', maxlen = 4},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, a = {100, 200, 300}})
		db:insert('t', '{}', {id = 2, a = {}})
		db:insert('t', '{}', {id = 3, a = {1,2,3,4}})
		assert(valeq(db:find('t', 'a', 1), {100,200,300}), S(db:find('t','a',1)))
		assert(valeq(db:find('t', 'a', 2), {}), S(db:find('t','a',2)))
		assert(valeq(db:find('t', 'a', 3), {1,2,3,4}), S(db:find('t','a',3)))
		db:commit()
	end)
end

--nullable scalar value: null and non-null + is_null().
function test.nullable_scalar_value()
	with_db('nullable_scalar_value', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'num', mdbx_type = 'i32'},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, num = -7})
		db:insert('t', '{}', {id = 2, num = nil})
		assert(db:find('t', 'num', 1) == -7)
		assert(db:is_null('t', 'num', 1) == false)
		assert(db:find('t', 'num', 2) == nil)
		assert(db:is_null('t', 'num', 2) == true)
		db:commit()
	end)
end

--fixed scalar + several varsize vals with interleaved nulls: exercises the
--dynamic-offset chain when some dyn-offset values are null.
function test.mixed_layout_nulls()
	with_db('mixed_layout_nulls', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'num', mdbx_type = 'i16'},
				{col = 's1' , mdbx_type = 'utf8', maxlen = 16},
				{col = 's2' , mdbx_type = 'utf8', maxlen = 16},
				{col = 's3' , mdbx_type = 'utf8', maxlen = 16},
			},
			pk = {'id'},
		})
		local rows = {
			{id=1, num=5  , s1='aa' , s2='bb' , s3='cc' },
			{id=2, num=nil, s1='a'  , s2=nil  , s3='ccc'},
			{id=3, num=9  , s1=nil  , s2='bbb', s3=nil  },
			{id=4, num=nil, s1=nil  , s2=nil  , s3=nil  },
		}
		for _,r in ipairs(rows) do db:insert('t', '{}', r) end
		for _,r in ipairs(rows) do
			local g = db:find('t', '{num s1 s2 s3}', r.id)
			for _,col in ipairs{'num','s1','s2','s3'} do
				assertf(valeq(g[col], r[col]), 'id=%d %s: %s ~= %s',
					r.id, col, S(g[col]), S(r[col]))
			end
		end
		db:commit()
	end)
end

--table with no val fields (only pk): insert/exists/each must work.
function test.only_pk_table()
	with_db('only_pk_table', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1})
		db:insert('t', '{}', {id = 2})
		assert(db:exists('t', 1))
		assert(not db:exists('t', 3))
		local n = 0
		for cur, id in db:each('t') do n = n + 1; assert(id == n) end
		assert(n == 2)
		db:commit()
	end)
end

--table with a single varsize val field: exercises schema_val_add_start where
--the first (and only) val col must be at a fixed offset.
function test.single_varsize_value()
	with_db('single_varsize_value', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 's' , mdbx_type = 'utf8', maxlen = 32},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, s = ''})
		db:insert('t', '{}', {id = 2, s = 'hi'})
		assert(db:find('t', 's', 1) == '')
		assert(db:find('t', 's', 2) == 'hi')
		db:commit()
	end)
end

--field validation errors raise structured field errors.
function test.truncation_errors()
	with_db('truncation_errors', function(db)
		db:begin'w'
		local function check_err(err, event, tab, col, msg)
			assert(iserror(err, 'field'), tostring(err))
			assert(err.event == event, tostring(err.event))
			assert(err.table == tab, tostring(err.table))
			assert(err.col == col, tostring(err.col))
			assert(err.message == msg, tostring(err.message))
		end
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 's' , mdbx_type = 'utf8', maxlen = 4},
			},
			pk = {'id'},
		})
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 1, s = 'abcdefgh'})
		assert(not ok)
		check_err(err, 'insert', 't', 's', 'too_long')

		db:create_table('tk', {
			name = 'tk',
			fields = {
				{col = 'k', mdbx_type = 'utf8', maxlen = 4, nozero = true, not_null = true},
				{col = 'v', mdbx_type = 'utf8', maxlen = 4},
			},
			pk = {'k'},
		})
		ok, err = try_mutation(db, db.insert,
			'tk', '{}', {k = 'abcde', v = 'x'})
		assert(not ok)
		check_err(err, 'insert', 'tk', 'k', 'too_long')
		db:insert('tk', '{}', {k = 'abcd', v = 'x'})
		ok, err = try_mutation(db, db.find, 'tk', 'v', 'abcde')
		assert(not ok)
		check_err(err, 'get', 'tk', 'k', 'too_long')

		ok, err = try_mutation(db, db.insert, 'tk', '{}', {v = 'x'})
		assert(not ok)
		check_err(err, 'insert', 'tk', 'k', 'null_key')

		db:create_table('tv', {
			name = 'tv',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'utf8', maxlen = 4, not_null = true},
			},
			pk = {'id'},
		})
		ok, err = try_mutation(db, db.insert, 'tv', '{}', {id = 1})
		assert(not ok)
		check_err(err, 'insert', 'tv', 'v', 'not_null')
		db:commit()
	end)
end

--unwrapped row and field failures abort the current transaction before raising.
function test.direct_mutation_errors_abort_transaction()
	with_db('direct_mutation_errors_abort_transaction', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'utf8', maxlen = 4, nozero = true, not_null = true},
			{col = 'v' , mdbx_type = 'utf8', maxlen = 4},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 'one', v = '1'})
		db:commit()

		db:begin'w'
		db:insert('t', '{}', {id = 'two', v = '2'})
		local ok, err = catch('row', db.insert, db,
			't', '{}', {id = 'one', v = 'x'})
		assert(not ok)
		check_row_error(err, 'insert', 't', 'already_exists')
		assert(err.target == db)
		assert(db.txn == nil)

		db:begin'r'
		assert(not db:exists('t', 'two'))
		db:commit()

		db:begin'w'
		db:insert('t', '{}', {id = 'two', v = '2'})
		ok, err = catch('field', db.insert, db,
			't', '{}', {id = 'bad', v = 'too long'})
		assert(not ok and iserror(err, 'field'), tostring(err))
		assert(db.txn == nil)

		db:begin'r'
		assert(not db:exists('t', 'two'))
		ok, err = catch('field', db.find, db, 't', 'v', 'oversize')
		assert(not ok and iserror(err, 'field'), tostring(err))
		assert(db.txn == nil)
	end)
end

--nozero is a persisted field contract; declared fields reject zero elements.
function test.nozero_field()
	with_db_reopen('nozero_field', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32' , not_null = true},
				{col = 's' , mdbx_type = 'utf8', maxlen = 8, nozero = true},
				{col = 'a' , mdbx_type = 'u8'  , maxlen = 4, nozero = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, s = 'abc', a = {1,2,3}})
		db:commit()
	end, function(db)
		db:begin'w'
		local function check_err(err, event, col, msg)
			assert(iserror(err, 'field'), tostring(err))
			assert(err.event == event, tostring(err.event))
			assert(err.table == 't', tostring(err.table))
			assert(err.col == col, tostring(err.col))
			assert(err.message == msg, tostring(err.message))
		end
		local r = db:find('t', '{s a}', 1)
		assert(r.s == 'abc', S(r.s))
		assert(valeq(r.a, {1,2,3}), S(r.a))

		local ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 2, s = 'a\0b', a = {1,2}})
		assert(not ok)
		check_err(err, 'insert', 's', 'zero')

		ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 3, s = 'abc', a = {1,0,2}})
		assert(not ok)
		check_err(err, 'insert', 'a', 'zero')

		db:commit()
	end)
end

--nozero only applies to arrays and strings, so a scalar field declaring it is
--rejected when the table is layouted.
function test.nozero_needs_maxlen()
	with_db('nozero_needs_maxlen', function(db)
		db:begin'w'
		local ok, err = pcall(function()
			db:create_table('t', {
				name = 't',
				fields = {
					{col = 'id', mdbx_type = 'u32', not_null = true},
					{col = 'v' , mdbx_type = 'u32', nozero = true},
				},
				pk = {'id'},
			})
		end)
		assert(not ok)
		assert(tostring(err):find('nozero needs maxlen: t.v', 1, true), tostring(err))
		db:commit()
	end)
end

--adding nozero re-encodes every record, so stored zero elements are rejected
--and the alter rolls back with the old schema and rows intact.
function test.alter_adds_nozero_rechecks_data()
	with_db('alter_adds_nozero_rechecks_data', function(db)
		db:begin'w'

		--val col: rewritten in place.
		db:create_table('v', {name = 'v', fields = {
			{col = 'id', mdbx_type = 'u32' , not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 8},
		}, pk = {'id'}})
		db:insert('v', '{}', {id = 1, s = 'ab'})
		db:insert('v', '{}', {id = 2, s = 'a\0b'})
		local ok, err = try_schema(db, db.alter_table, 'v', {name = 'v', fields = {
			{col = 'id', mdbx_type = 'u32' , not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 8, nozero = true},
		}, pk = {'id'}})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 't_alter' and err.table == 'v', tostring(err))
		assert(err.col == 's', tostring(err.col))
		assert(err.message == 'zero', tostring(err.message))
		local _, schema = db:dbi_schema'v'
		assert(schema.fields.s.nozero == nil)
		assert(db:find('v', 's', 1) == 'ab', S(db:find('v', 's', 1)))
		assert(db:find('v', 's', 2) == 'a\0b', S(db:find('v', 's', 2)))

		--key col: rewritten through a temp table.
		db:create_table('k', {name = 'k', fields = {
			{col = 'a', mdbx_type = 'u8', maxlen = 4, fixed = true, not_null = true},
			{col = 'n', mdbx_type = 'u32'},
		}, pk = {'a'}})
		db:insert('k', '{}', {a = {1,2,3,4}, n = 10})
		db:insert('k', '{}', {a = {1,0,2,3}, n = 20})
		ok, err = try_schema(db, db.alter_table, 'k', {name = 'k', fields = {
			{col = 'a', mdbx_type = 'u8', maxlen = 4, fixed = true, not_null = true,
				nozero = true},
			{col = 'n', mdbx_type = 'u32'},
		}, pk = {'a'}})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 't_alter' and err.table == 'k', tostring(err))
		assert(err.col == 'a', tostring(err.col))
		assert(err.message == 'zero', tostring(err.message))
		local _, schema = db:dbi_schema'k'
		assert(schema.fields.a.nozero == nil)
		assert(num(db:find('k', 'n', {1,2,3,4})) == 10)
		assert(num(db:find('k', 'n', {1,0,2,3})) == 20)
		for name in db:each_table() do
			assert(not name:starts'$alter/', name)
		end
		db:commit()
	end)
end

--create + reopen so the schema is reconstructed from $schema (loaded path),
--then read back scalar, fixed-size and varsize values.
function test.reopen_roundtrip()
	with_db_reopen('reopen_roundtrip', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'num', mdbx_type = 'i32'},
				{col = 'a'  , mdbx_type = 'u8'  , maxlen = 3, fixed = true},
				{col = 's'  , mdbx_type = 'utf8', maxlen = 16},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, num = -3, a = {7,8,9}, s = 'hello'})
		db:commit()
	end, function(db)
		db:begin'r'
		local r = db:find('t', '{num a s}', 1)
		assert(r.num == -3, S(r.num))
		assert(valeq(r.a, {7,8,9}), S(r.a))
		assert(r.s == 'hello', S(r.s))
		db:commit()
	end)
end

-- composite key ordering ----------------------------------------------------

--composite fixed-size key (signed primary + unsigned secondary), all asc/desc
--combos: exercises sign-flip, byte-swap, per-field descending invert and
--field ordering in concatenated fixed keys.
function test.composite_fixed_keys()
	with_db('composite_fixed_keys', function(db)
		db:begin'w'
		for oa in words'asc desc' do
		for ob in words'asc desc' do
			local name = ('cfk:%s:%s'):format(oa, ob)
			local da, db_ = oa == 'desc', ob == 'desc'
			db:create_table(name, {
				name = name,
				fields = {
					{col = 'a', mdbx_type = 'i32', not_null = true},
					{col = 'b', mdbx_type = 'u16', not_null = true},
				},
				pk = {'a', 'b', desc = {da, db_}},
			})
			local rows = {{-2,1}, {-2,7}, {3,1}, {3,2}, {0,5}, {-2,0}}
			db:put_records(name, '[a b]', rows)
			local exp = extend({}, rows)
			sort(exp, function(r1, r2)
				local c1; if da  then c1 = r2[1] < r1[1] else c1 = r1[1] < r2[1] end
				local c2; if db_ then c2 = r2[2] < r1[2] else c2 = r1[2] < r2[2] end
				if r1[1] == r2[1] then return c2 else return c1 end
			end)
			local i = 0
			for cur, a, b in db:each(name) do
				i = i + 1
				assertf(num(a) == exp[i][1] and num(b) == exp[i][2],
					'%s row %d: (%s,%s) ~= (%s,%s)', name, i,
					S(a), S(b), S(exp[i][1]), S(exp[i][2]))
			end
			assertf(i == #rows, '%s: count %d ~= %d', name, i, #rows)
		end
		end
		db:commit()
	end)
end

--composite mixed fixed+varsize key (u32 then utf8): fixed field at a fixed
--offset, varsize field 0-terminated after it; ordering is (a, b) lexicographic.
function test.composite_mixed_keys()
	with_db('composite_mixed_keys', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'a', mdbx_type = 'u32' , not_null = true},
				{col = 'b', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
				{col = 'v', mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'a', 'b'},
		})
		local rows = {
			{a=2, b='b' , v='2b' },
			{a=1, b='bb', v='1bb'},
			{a=1, b='a' , v='1a' },
			{a=2, b='a' , v='2a' },
			{a=1, b='aa', v='1aa'},
		}
		for _,r in ipairs(rows) do db:insert('t', '{}', r) end
		local exp = {{1,'a'}, {1,'aa'}, {1,'bb'}, {2,'a'}, {2,'b'}}
		local i = 0
		for cur, a, b, v in db:each('t') do
			i = i + 1
			assertf(num(a) == exp[i][1] and b == exp[i][2],
				'row %d: (%s,%s)', i, S(a), S(b))
		end
		assert(i == #rows)
		assert(db:find('t', 'v', 1, 'aa') == '1aa')
		db:commit()
	end)
end

--varsize keys must be declared nozero, so embedded \0 errors instead of
--truncating to a different key.
function test.key_embedded_zero_error()
	with_db('key_embedded_zero_error', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'k', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
				{col = 'v', mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'k'},
		})
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {k = 'a\0b', v = 'first'})
		assert(not ok)
		assert(iserror(err, 'field'), tostring(err))
		assert(err.event == 'insert' and err.table == 't' and err.col == 'k'
			and err.message == 'zero', tostring(err))
		ok, err = try_mutation(db, db.find, 't', 'v', 'a\0c')
		assert(not ok)
		assert(iserror(err, 'field'), tostring(err))
		assert(err.event == 'get' and err.table == 't' and err.col == 'k'
			and err.message == 'zero', tostring(err))
		local n = 0
		for cur, k in db:each('t') do n = n + 1 end
		assert(n == 0)
		db:commit()
	end)
end

--fixed-size array as a key field: round-trip, ordering, and reopen.
function test.fixed_array_key()
	with_db_reopen('fixed_array_key', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'a', mdbx_type = 'u8', maxlen = 4, fixed = true, not_null = true},
				{col = 'v', mdbx_type = 'u32'},
			},
			pk = {'a'},
		})
		db:insert('t', '{}', {a = {1,2,3,4}, v = 10})
		db:insert('t', '{}', {a = {1,0,0,0}, v = 20})
		db:insert('t', '{}', {a = {1,2,0,0}, v = 30})
		db:commit()
	end, function(db)
		db:begin'r'
		assert(num(db:find('t', 'v', {1,2,3,4})) == 10)
		assert(num(db:find('t', 'v', {1,0,0,0})) == 20)
		assert(num(db:find('t', 'v', {1,2,0,0})) == 30)
		local exp = {{1,0,0,0}, {1,2,0,0}, {1,2,3,4}}
		local i = 0
		for cur, a, v in db:each('t') do
			i = i + 1
			assert(valeq(a, exp[i]), S(a)..' ~= '..S(exp[i]))
		end
		assert(i == 3)
		db:commit()
	end)
end

--composite key with a fixed u16 array + scalar, asc and desc: exercises
--byte-swap encoding on multi-byte fixed array key fields.
function test.fixed_array_key_composite()
	with_db('fixed_array_key_composite', function(db)
		db:begin'w'
		for order in words'asc desc' do
			local name = 'pk2:'..order
			local desc = order == 'desc'
			db:create_table(name, {
				name = name,
				fields = {
					{col = 'a', mdbx_type = 'u16', maxlen = 2, fixed = true, not_null = true},
					{col = 'b', mdbx_type = 'u32', not_null = true},
					{col = 'v', mdbx_type = 'u32'},
				},
				pk = {'a', 'b', desc = {desc, false}},
			})
			local rows = {
				{a = {1,0}, b = 1, v = 10},
				{a = {1,2}, b = 1, v = 20},
				{a = {1,0}, b = 5, v = 30},
				{a = {2,0}, b = 1, v = 40},
			}
			for _, r in ipairs(rows) do
				db:insert(name, '{}', r)
			end
			local exp
			if not desc then
				exp = {
					{{1,0}, 1, 10},
					{{1,0}, 5, 30},
					{{1,2}, 1, 20},
					{{2,0}, 1, 40},
				}
			else
				exp = {
					{{2,0}, 1, 40},
					{{1,2}, 1, 20},
					{{1,0}, 1, 10},
					{{1,0}, 5, 30},
				}
			end
			local i = 0
			for cur, a, b, v in db:each(name) do
				i = i + 1
				assert(valeq(a, exp[i][1]), name..' a['..i..']: '..S(a)..' ~= '..S(exp[i][1]))
				assert(num(b) == exp[i][2], name..' b['..i..']: '..S(b)..' ~= '..S(exp[i][2]))
			end
			assert(i == #exp, name..' count: '..i..' ~= '..#exp)
			--point lookup through composite key
			local r = db:find(name, 'v', {1,2}, 1)
			assert(num(r) == 20, S(r))
		end
		db:commit()
	end)
end

function test.ai_ci_collation()
	local file = test_file('ai_ci_collation'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		--ai_ci unique index: case/accent collision is rejected.
		db:create_table('u', {name = 'u', fields = {
			{col = 'id'   , mdbx_type = 'u32', not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 32, nozero = true, not_null = true,
				mdbx_collation = 'utf8_ai_ci'},
		}, pk = {'id'}})
		db:add_index('u', {'email', is_unique = true})
		db:insert('u', '{}', {id = 1, email = 'José@x'})
		assert(try_mutation(db, db.insert, 'u', '{}', {id = 2, email = 'JOSE@X'}) == false) --folds equal
		assert(num((db:must_find('u/email', '{}', 'jose@x')).id) == 1) --ai_ci index lookup
		db:commit(); db:close()
		--persists across reopen: ai_ci index folding still works.
		db = mdbx_open(file); db:begin'w'
		assert(try_mutation(db, db.insert, 'u', '{}', {id = 3, email = 'JOSÉ@X'}) == false) --folds equal
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

-- update / upsert -----------------------------------------------------------

--update of an existing row: partial updates preserve unlisted cols, multiple
--cols map by name (not by given position), null sets null vs nil skips, and a
--missing row returns false,'not_found'. upsert inserts when missing.
function test.update_and_upsert()
	with_db('update_and_upsert', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'a' , mdbx_type = 'i32'},
				{col = 'b' , mdbx_type = 'utf8', maxlen = 8},
				{col = 'c' , mdbx_type = 'u16'},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, a = 10, b = 'x', c = 5})

		--partial update preserves unlisted cols
		db:update('t', '{}', {id = 1, a = 20})
		local g = db:find('t', '{a b c}', 1)
		assert(num(g.a) == 20 and g.b == 'x' and num(g.c) == 5,
			('%s,%s,%s'):format(S(g.a), S(g.b), S(g.c)))

		--update multiple cols (name mapping must be correct, not positional)
		db:update('t', '{}', {id = 1, b = 'y', c = 9})
		g = db:find('t', '{a b c}', 1)
		assert(num(g.a) == 20 and g.b == 'y' and num(g.c) == 9)

		--null sets a value to null; nil would skip
		db:update('t', '{}', {id = 1, a = null})
		assert(db:find('t', 'a', 1) == nil)
		assert(db:is_null('t', 'a', 1) == true)
		g = db:find('t', '{b c}', 1)
		assert(g.b == 'y' and num(g.c) == 9) --others preserved

		--update a missing row -> false,'not_found'
		local ok, err = try_mutation(db, db.update, 't', '{}', {id = 2, a = 1})
		assert(not ok)
		check_row_error(err, 'update', 't', 'not_found')

		--upsert inserts when missing
		db:upsert('t', '{}', {id = 2, a = 7, b = 'u', c = 1})
		g = db:find('t', '{a b c}', 2)
		assert(num(g.a) == 7 and g.b == 'u' and num(g.c) == 1)

		--upsert updates when existing (partial preserve)
		db:upsert('t', '{}', {id = 2, b = 'uu'})
		g = db:find('t', '{a b c}', 2)
		assert(num(g.a) == 7 and g.b == 'uu' and num(g.c) == 1)

		db:commit()
	end)
end

--db:update and cur:update are the same write: starting from equal rows and
--given the same cols, both leave the row and the index in the same state.
function test.update_paths_agree()
	with_db('update_paths_agree', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32' , not_null = true},
			{col = 'a' , mdbx_type = 'u32' , default_expr = '7'},
			{col = 'b' , mdbx_type = 'utf8', maxlen = 8, nozero = true},
		}, pk = {'id'}})
		local _, _, ix = db:add_index('t', {'b'})
		--reset rows 1 and 2 to the same values, update row 1 with db_f() and
		--row 2 with cur_f(cur), then assert both rows hold `a` and `b`.
		local function both(what, db_f, cur_f, a, b)
			db:upsert('t', '{}', {id = 1, a = 1, b = 'x'})
			db:upsert('t', '{}', {id = 2, a = 1, b = 'x'})
			db_f()
			local cur = db:cursor't'
			assert(cur:try_find(nil, 2))
			cur_f(cur)
			cur:close()
			for _, id in ipairs{1, 2} do
				local r = db:find('t', '{a b}', id)
				assert(num(r.a) == a and r.b == b,
					('%s %d: %s,%s'):format(what, id, S(r.a), S(r.b)))
			end
		end
		both('partial update',
			function() db:update('t', '{}', {id = 1, b = 'y'}) end,
			function(cur) cur:update('{}', {b = 'y'}) end, 1, 'y')
		both('no val cols given',
			function() db:update('t', '{}', {id = 1}) end,
			function(cur) cur:update('{}', {}) end, 1, 'x')
		both('explicit null on a col with a default',
			function() db:update('t', '{}', {id = 1, a = null}) end,
			function(cur) cur:update('{}', {a = null}) end, nil, 'x')
		both('indexed col',
			function() db:update('t', '{}', {id = 1, b = 'z'}) end,
			function(cur) cur:update('{}', {b = 'z'}) end, 1, 'z')
		local n = 0
		for _ in db:each_raw(ix) do n = n + 1 end
		assert(n == 2, n)
		assert(not db:try_find(ix, nil, 'x'))
		assert(not db:try_find(ix, nil, 'y'))
		db:commit()
	end)
end

-- delete --------------------------------------------------------------------

--del removes a row by pk, leaving others intact; deleting a missing row is a
--successful no-op.
function test.delete()
	with_db('delete', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, v = 'a'})
		db:insert('t', '{}', {id = 2, v = 'b'})
		db:insert('t', '{}', {id = 3, v = 'c'})
		assert(db:del('t', 2) == true)
		assert(not db:exists('t', 2))
		assert(db:exists('t', 1) and db:exists('t', 3))
		assert(db:find('t', 'v', 2) == nil)
		local ids = {}
		for cur, id in db:each('t') do add(ids, num(id)) end
		assert(#ids == 2 and ids[1] == 1 and ids[2] == 3)
		assert(db:del('t', 2) == false)
		db:commit()

		db:begin'w'
		local ok, err = catch('schema', db.del, db, 'missing', 1)
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 't_open' and err.table == 'missing', tostring(err))
		assert(err.message == 'not_found', tostring(err.message))
		assert(not db.txn)
	end)
end

-- cursors -------------------------------------------------------------------

--reverse iteration must honor the requested val_cols (regression: the reverse
--iterators didn't set cur.val_cols, so they ignored it).
function test.each_reverse_val_cols()
	with_db('each_reverse_val_cols', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'a' , mdbx_type = 'i32'},
				{col = 'b' , mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, a = 10, b = 'x'})
		db:insert('t', '{}', {id = 2, a = 20, b = 'y'})
		db:insert('t', '{}', {id = 3, a = 30, b = 'z'})
		--each_reverse returns key cols + requested val cols: (cur, id, b)
		local got = {}
		for cur, id, b in db:each_reverse('t', 'b') do add(got, b) end
		assert(#got == 3 and got[1] == 'z' and got[2] == 'y' and got[3] == 'x',
			cat(imap(got, tostring), ','))
		db:commit()
	end)
end

--cursor positioned then updated; update returns true on success and writes.
function test.cursor_update()
	with_db('cursor_update', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'a' , mdbx_type = 'i32'},
				{col = 'b' , mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, a = 10, b = 'x'})
		db:insert('t', '{}', {id = 2, a = 20, b = 'y'})
		--full update (all val cols)
		local cur = db:cursor('t', 'w')
		assert(cur:try_find(nil, 2)) --position on id=2
		assert(cur:update('{a b}', {a = 99, b = 'YY'}) == true)
		cur:close()
		local g = db:find('t', '{a b}', 2)
		assert(num(g.a) == 99 and g.b == 'YY', ('%s,%s'):format(S(g.a), S(g.b)))
		--partial update preserves the unlisted col
		cur = db:cursor('t', 'w')
		assert(cur:try_find(nil, 1)) --position on id=1
		assert(cur:update('b', 'ZZ') == true)
		cur:close()
		g = db:find('t', '{a b}', 1)
		assert(num(g.a) == 10 and g.b == 'ZZ', ('%s,%s'):format(S(g.a), S(g.b)))
		db:commit()
	end)
end

function test.update_shrinking_varsize_preserves_key()
	with_db_reopen('update_shrinking_varsize_preserves_key', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 8},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, s = 'aa'})
		db:insert('t', '{}', {id = 2, s = 'aa'})
		db:update('t', '{}', {id = 1, s = 'b'})
		local cur = db:cursor('t', 'w')
		assert(cur:try_find(nil, 2))
		assert(cur:update('s', 'b'))
		cur:close()
		db:commit()
	end, function(db)
		db:begin'r'
		assert(db:find('t', 's', 1) == 'b')
		assert(db:find('t', 's', 2) == 'b')
		assert(not db:exists('t', 4))
		db:commit()
	end)
end

--cur:update enforces fks like db:update does: a value naming no parent row is
--rejected and the row stays as it was.
function test.cur_update_checks_fks()
	with_db('cur_update_checks_fks', function(db)
		db:atomic('w', function()
			db:create_table('parent', {name = 'parent',
				fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
				pk = {'id'}})
			db:create_table('child', {name = 'child', fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32'},
			}, pk = {'id'}})
			db:add_fk{table = 'child', cols = {'pid'},
				ref_table = 'parent', ref_cols = {'id'}}
			db:insert('parent', '{}', {id = 1})
			db:insert('parent', '{}', {id = 2})
			db:insert('child', '{}', {id = 10, pid = 1})
		end)
		local function cur_update(db, ...)
			local cur = db:cursor'child'
			assert(cur:try_find(nil, 10))
			cur:update(...)
			cur:close()
		end
		local ok, err = try_mutation(db, cur_update, '{}', {pid = 99})
		assert(not ok and is_row_error(err, 'fk'), tostring(err))
		assert(err.event == 'c_update', tostring(err.event))
		db:atomic('r', function()
			assert(num(db:find('child', 'pid', 10)) == 1)
		end)
		db:atomic('w', function() cur_update(db, '{}', {pid = 2}) end)
		db:atomic('r', function()
			assert(num(db:find('child', 'pid', 10)) == 2)
		end)
		--a null fk col names no parent, so the check is skipped.
		db:atomic('w', function() cur_update(db, '{}', {pid = null}) end)
		db:atomic('r', function()
			assert(db:is_null('child', 'pid', 10) == true)
		end)
	end)
end

-- schema validation ---------------------------------------------------------

--a stored schema validated against a matching paper schema passes; an explicit
--open with a diverging schema aborts its transaction and raises `schema`.
function test.validate_schema()
	local file = test_file('validate_schema')
	cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'i32'},
			},
			pk = {'id'},
		})
		db:commit(); db:close()

		--matching paper schema -> validates ok
		db = mdbx_open(file)
		db.schema = {tables = {}}
		db.schema.tables.t = {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'i32'},
			},
			pk = {'id'},
		}
		db:begin()
		assert(db:dbi_schema('t'))
		db:commit(); db:close()

		--an existing raw table cannot be adopted by supplying a paper schema.
		db = mdbx_open(file)
		db:begin'w'
		db:create_table_raw('raw', 0)
		db:commit(); db:close()

		db = mdbx_open(file)
		db.schema = {tables = {}}
		db.schema.tables.raw = {
			name = 'raw',
			fields = {
				{col = 'id', mdbx_type = 'utf8', maxlen = 8,
					nozero = true, not_null = true},
			},
			pk = {'id'},
		}
		db:begin()
		local ok, e = catch('schema', db.dbi_schema, db, 'raw')
		assert(not ok and iserror(e, 'schema'), tostring(e))
		assert(e.event == 't_open' and e.table == 'raw', tostring(e))
		assert(e.message == 'trying to open a raw table with a schema', tostring(e.message))
		assert(db.txn == nil)
		db:close()

		--diverging paper schema (v: i32 -> utf8) -> schema error + abort
		db = mdbx_open(file)
		db.schema = {tables = {}}
		db.schema.tables.t = {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		}
		db:begin()
		ok, e = catch('schema', db.dbi_schema, db, 't')
		assert(not ok and iserror(e, 'schema'), tostring(e))
		assert(e.event == 't_open' and e.table == 't', tostring(e))
		assert(e.message:find('schema mismatch', 1, true), tostring(e.message))
		assert(db.txn == nil)
		db:close()
	end, debug.traceback)
	cleanup(file)
	assert(ok, err)
end

function test.validate_schema_fks()
	local function make_schema(case_name)
		local sc = mdbx_schema()
		local parent_key = case_name == 'ref_cols' and 'code' or 'id'
		local parent_table = case_name == 'ref_table' and 'node' or 'parent'
		local ondelete = case_name == 'ondelete' and 'cascade' or nil
		sc:import(function()
			import'schema_mdbx'
			tables.parent = {
				id   , id, not_null,
				code , id, not_null, pk(parent_key),
			}
			if case_name == 'cols_desc' then
				tables.parent.pk.desc[1] = true
			end
			tables.node = {
				id        , idpk,
				parent_id , id,
			}
			if case_name == 'auto_increment_missing' then
				tables.node.fields.id.auto_increment = nil
			end
			if case_name ~= 'missing' and case_name ~= 'refs_missing' then
				add_fk('node', 'parent_id', parent_table, ondelete)
			end
		end)
		return sc
	end
	for _, case_name in ipairs{
		'matching', 'missing', 'extra', 'ondelete',
		'ref_table', 'ref_cols', 'cols_desc',
		'auto_increment_missing', 'auto_increment_extra',
		'refs_missing',
	} do
		with_db_reopen('validate_schema_fks_'..case_name,
			function(db)
				local stored_case = 'matching'
				if case_name == 'extra' then
					stored_case = 'missing'
				elseif case_name == 'auto_increment_extra' then
					stored_case = 'auto_increment_missing'
				end
				db.schema = make_schema(stored_case)
				db:sync_schema()
			end,
			function(db)
				db.schema = make_schema(case_name)
				local table_name = case_name:find('^refs_')
					and 'parent' or 'node'
				db:begin'r'
				local ok, err = catch('schema', db.dbi_schema, db, table_name)
				if case_name == 'matching' then
					assert(ok, tostring(err))
					db:commit()
				else
					assert(not ok and iserror(err, 'schema'), case_name)
					assert(err.event == 't_open' and err.table == 'node')
					local attr_name = case_name:find('^auto_increment')
						and 'auto_increment' or 'fks'
					assert(err.message:find(attr_name, 1, true), err.message)
					assert(db.txn == nil)
				end
			end)
	end
end

-- keyability rules ----------------------------------------------------------

function test.keyability_rules()
	with_db('keyability_rules', function(db)
		db:begin'w'
		local ok, err = pcall(function()
			db:create_table('bad_pk', {
				name = 'bad_pk',
				fields = {
					{col = 's', mdbx_type = 'utf8', maxlen = 8, not_null = true},
				},
				pk = {'s'},
			})
		end)
		assert(not ok)
		assert(tostring(err):find('varsize key col must be nozero', 1, true), tostring(err))

		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32' , not_null = true},
				{col = 's' , mdbx_type = 'utf8', maxlen = 8},
				{col = 'nz', mdbx_type = 'utf8', maxlen = 8, nozero = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, s = 'a', nz = 'a'})
		db:insert('t', '{}', {id = 2, s = 'b', nz = 'b'})

		ok, err = try_schema(db, db.add_index, 't', {'s'})
		assert(not ok)
		assert(iserror(err, 'schema'), tostring(err))
		assert(err.message:find('varsize key col must be nozero', 1, true), tostring(err))

		ok, err = db:add_index('t', {'nz'})
		assert(ok, tostring(err))
		db:commit()
	end)
end

-- indexes -------------------------------------------------------------------

--unique index: dup detection on create, dup insert rejected, lookup through
--the index, delete frees the key, drop allows dups again.
function test.unique_index()
	with_db('unique_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
				{col = 'name' , mdbx_type = 'utf8', maxlen = 16},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, email = 'a@x', name = 'A'})
		db:insert('t', '{}', {id = 2, email = 'b@x', name = 'B'})
		db:insert('t', '{}', {id = 3, email = 'a@x', name = 'C'}) --dup email of id 1

		--adding a unique index fails while a duplicate exists
		local ix_tbl = 't/email'
		local ok, err = try_schema(db, db.add_index,
			't', {'email', is_unique = true})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.message == 'duplicate_key', tostring(err.message))
		assert(not db:table_exists(ix_tbl))

		--remove the dup, then it builds
		db:del('t', 3)
		assert(db:add_index('t', {'email', is_unique = true}))
		assert(db:table_exists(ix_tbl))

		--inserting a row with an existing email now fails (and rolls back)
		assert(try_mutation(db, db.insert, 't', '{}', {id = 4, email = 'a@x', name = 'D'}) == false)
		assert(not db:exists('t', 4))

		--lookup through the index
		local r = db:must_find(ix_tbl, '{}', 'b@x')
		assert(num(r.id) == 2 and r.name == 'B', S(r.name))

		--delete frees the unique index key (reinsert with same email works)
		db:del('t', 1)
		assert(try_mutation(db, db.insert, 't', '{}', {id = 5, email = 'a@x', name = 'E'}))

		--drop the index: duplicates allowed again
		db:drop_index(ix_tbl)
		assert(try_mutation(db, db.insert, 't', '{}', {id = 6, email = 'a@x', name = 'F'}))
		db:commit()
	end)
end

--unique index on a nullable col: null keys repeat, non-null keys don't,
--updating into and out of null keeps both rules, and del needs a real key.
function test.nullable_unique_index()
	with_db('nullable_unique_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true},
				{col = 'name' , mdbx_type = 'utf8', maxlen = 16},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, email = 'a@x', name = 'A'})
		db:insert('t', '{}', {id = 2, name = 'B'}) --null email
		db:insert('t', '{}', {id = 3, name = 'C'}) --null email again

		--the repeated null email doesn't stop the index from building
		local ix_tbl = 't/email'
		assert(db:add_index('t', {'email', is_unique = true}))
		assert(db:table_exists(ix_tbl))

		--more null emails are fine
		assert(try_mutation(db, db.insert, 't', '{}', {id = 4, name = 'D'}))

		--a repeated non-null email is still rejected
		assert(try_mutation(db, db.insert, 't', '{}',
			{id = 5, email = 'a@x', name = 'E'}) == false)
		assert(not db:exists('t', 5))

		--lookup through the index still finds the non-null key
		local r = db:must_find(ix_tbl, '{}', 'a@x')
		assert(num(r.id) == 1 and r.name == 'A', S(r.name))

		--update into null frees the email for someone else
		db:update('t', '{}', {id = 1, email = null})
		assert(try_mutation(db, db.insert, 't', '{}',
			{id = 6, email = 'a@x', name = 'F'}))

		--update out of null hits the check
		assert(try_mutation(db, db.update, 't', '{}',
			{id = 2, email = 'a@x'}) == false)

		--every null-email row survived
		for _, id in ipairs{1, 2, 3, 4} do
			assert(db:is_null('t', 'email', id), id)
		end

		--del through the index needs a key that names one row
		db:del(ix_tbl, 'a@x')
		assert(not db:exists('t', 6))
		local ok, err = pcall(db.del, db, ix_tbl, nil)
		assert(not ok)
		assert(tostring(err):find('null index key', 1, true), tostring(err))
		db:commit()
	end)
end

--a fk's non-unique index promotes to unique in place: repeated null keys
--don't block the promotion, a repeated non-null key does.
function test.nullable_unique_index_promotion()
	with_db('nullable_unique_index_promotion', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32'},
			},
			pk = {'id'},
		})
		db:insert('parent', '{}', {id = 1})
		--add_fk builds a non-unique index on the nullable fk col.
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('child', '{}', {id = 1, pid = 1})
		db:insert('child', '{}', {id = 2}) --null pid
		db:insert('child', '{}', {id = 3}) --null pid again
		db:insert('child', '{}', {id = 4, pid = 1}) --dup pid

		local ok, err = try_schema(db, db.add_index,
			'child', {'pid', is_unique = true})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.message == 'duplicate_key', tostring(err.message))

		--remove the dup pid: the repeated null pids don't stop the promotion
		db:del('child', 4)
		assert(db:add_index('child', {'pid', is_unique = true}))
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 5}))
		assert(try_mutation(db, db.insert, 'child', '{}',
			{id = 6, pid = 1}) == false)
		db:commit()
	end)
end

function test.drop_last_index_clears_index_state()
	with_db_reopen('drop_last_index_clears_index_state', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'u32'},
			},
			pk = {'id'},
		})
		local _, _, ix = db:add_index('t', {'v'})
		db:drop_index(ix)
		local _, schema = db:dbi_schema't'
		assert(not schema.ixs and not schema.indexes)
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(not schema.ixs and not schema.indexes)
		db:commit()
	end)
end

--non-unique (DUPSORT) index: multiple rows per index key, iteration walks all
--of them in (key, pk) order, and delete removes only the deleted row's entry.
function test.non_unique_index()
	with_db('non_unique_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'  , mdbx_type = 'u32' , not_null = true},
				{col = 'cat' , mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
				{col = 'name', mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, cat = 'a', name = 'one'})
		db:insert('t', '{}', {id = 2, cat = 'a', name = 'two'})
		db:insert('t', '{}', {id = 3, cat = 'b', name = 'three'})
		db:insert('t', '{}', {id = 4, cat = 'a', name = 'four'})

		local ok, err, ix_tbl = db:add_index('t', {'cat'})
		assert(ok, S(err))

		--iterate: cat 'a' rows (ids 1,2,4) then cat 'b' (id 3)
		local names = {}
		for cur, t in db:each(ix_tbl, '{}') do add(names, t.name) end
		assert(#names == 4 and names[1] == 'one' and names[2] == 'two'
			and names[3] == 'four' and names[4] == 'three', cat(names, ','))

		--delete a row in cat 'a': only its index entry is removed
		db:del('t', 2)
		names = {}
		for cur, t in db:each(ix_tbl, '{}') do add(names, t.name) end
		assert(#names == 3 and names[1] == 'one' and names[2] == 'four'
			and names[3] == 'three', cat(names, ','))

		--update a row's indexed value: it moves index groups
		db:update('t', '{}', {id = 1, cat = 'b'})
		names = {}
		for cur, t in db:each(ix_tbl, '{}') do add(names, t.name) end
		--now cat 'a': id 4 (four); cat 'b': ids 1,3 (one, three)
		assert(#names == 3 and names[1] == 'four' and names[2] == 'one'
			and names[3] == 'three', cat(names, ','))
		db:commit()
	end)
end

--nullable non-unique indexes encode null as an ordered index key value and
--maintain entries across update/delete.
function test.nullable_non_unique_index()
	with_db('nullable_non_unique_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32' , not_null = true},
				{col = 's' , mdbx_type = 'utf8', maxlen = 8, nozero = true},
				{col = 'n' , mdbx_type = 'i32'},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, s = nil, n = nil})
		db:insert('t', '{}', {id = 2, s = 'b', n = 0})
		db:insert('t', '{}', {id = 3, s = '', n = -1})
		db:insert('t', '{}', {id = 4, s = nil, n = 5})

		local ok, err, ix_s = db:add_index('t', {'s'})
		assert(ok, tostring(err))
		local function ids(ix)
			local t = {}
			for cur, r in db:each(ix, '{}') do add(t, num(r.id)) end
			return t
		end
		assert(valeq(ids(ix_s), {1,4,3,2}), cat(ids(ix_s), ','))
		local r = db:must_find(ix_s, '{}', null)
		assert(num(r.id) == 1 and r.s == nil, S(r.id))
		r = db:must_find(ix_s, '{}', '')
		assert(num(r.id) == 3 and r.s == '', S(r.id))

		db:update('t', '{}', {id = 1, s = 'c'})
		assert(valeq(ids(ix_s), {4,3,2,1}), cat(ids(ix_s), ','))
		db:del('t', 4)
		assert(valeq(ids(ix_s), {3,2,1}), cat(ids(ix_s), ','))

		local _,_,ix_n = db:add_index('t', {'n'})
		assert(valeq(ids(ix_n), {1,3,2}), cat(ids(ix_n), ','))
		r = db:must_find(ix_n, '{}', null)
		assert(num(r.id) == 1 and r.n == nil, S(r.id))
		r = db:must_find(ix_n, '{}', -1)
		assert(num(r.id) == 3 and num(r.n) == -1, S(r.id))
		db:commit()
	end)
end

--composite nullable indexes must walk nullable key fields correctly, and
--descending nullable keys put nulls after non-null values.
function test.nullable_composite_index()
	with_db('nullable_composite_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32' , not_null = true},
				{col = 's' , mdbx_type = 'utf8', maxlen = 8, nozero = true},
				{col = 'n' , mdbx_type = 'i32'},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, s = nil, n = nil})
		db:insert('t', '{}', {id = 2, s = nil, n = 1})
		db:insert('t', '{}', {id = 3, s = '' , n = nil})
		db:insert('t', '{}', {id = 4, s = 'a', n = -1})
		db:insert('t', '{}', {id = 5, s = 'a', n = nil})

		local function ids(ix)
			local t = {}
			for cur, r in db:each(ix, '{}') do add(t, num(r.id)) end
			return t
		end

		local ok, err, ix = db:add_index('t', {'s', 'n'})
		assert(ok, tostring(err))
		assert(valeq(ids(ix), {1,2,3,5,4}), cat(ids(ix), ','))
		local r = db:must_find(ix, '{}', null, null)
		assert(num(r.id) == 1, S(r.id))
		r = db:must_find(ix, '{}', 'a', null)
		assert(num(r.id) == 5, S(r.id))

		ok, err, ix = db:add_index('t', {'s', desc = {true}})
		assert(ok, tostring(err))
		assert(valeq(ids(ix), {4,5,3,1,2}), cat(ids(ix), ','))
		r = db:must_find(ix, '{}', null)
		assert(num(r.id) == 1 and r.s == nil, S(r.id))
		db:commit()
	end)
end

--structured writes never create an internal transaction, including writes to
--uniquely indexed tables.
function test.structured_writes_have_no_internal_txn()
	with_db('structured_writes_have_no_internal_txn', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'cat'  , mdbx_type = 'utf8', maxlen = 8 , nozero = true, not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		local function count_begins(f)
			local n = 0
			local real = db.begin
			db.begin = function(self, ...) n = n + 1; return real(self, ...) end
			f()
			db.begin = nil
			return n
		end
		--no index
		assert(count_begins(function()
			db:insert('t', '{}', {id = 1, cat = 'a', email = 'a@x'}) end) == 0)
		--non-unique index
		db:add_index('t', {'cat'})
		assert(count_begins(function()
			db:insert('t', '{}', {id = 2, cat = 'a', email = 'b@x'}) end) == 0)
		--unique index
		db:add_index('t', {'email', is_unique = true})
		assert(count_begins(function()
			db:insert('t', '{}', {id = 3, cat = 'a', email = 'c@x'}) end) == 0)
		db:commit()
	end)
end

--a later unique-index failure rolls back the row and an earlier non-unique index
--update inside atomic(), and leaves the outer transaction usable.
function test.try_put_multi_index_rollback()
	with_db('try_put_multi_index_rollback', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'cat'  , mdbx_type = 'utf8', maxlen = 8 , nozero = true, not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		local _,_,ix_cat = db:add_index('t', {'cat'})
		local _,_,ix_email = db:add_index('t', {'email', is_unique = true})
		db:insert('t', '{}', {id = 1, cat = 'a', email = 'a@x'})
		db:insert('t', '{}', {id = 2, cat = 'b', email = 'b@x'})
		local outer_txn = db.txn

		local ok, err = try_mutation(db, db.update, 't', '{}', {id = 2, cat = 'c', email = 'a@x'})
		assert(not ok)
		check_row_error(err, 'update', 't', 'already_exists')
		assert(db.txn == outer_txn, 'failed atomic update changed the outer txn')
		local r = db:find('t', '{cat email}', 2)
		assert(r.cat == 'b' and r.email == 'b@x', ('%s,%s'):format(S(r.cat), S(r.email)))
		assert(not db:try_find(ix_cat, nil, 'c'))
		assert(num((db:must_find(ix_cat, '{}', 'b')).id) == 2)
		assert(num((db:must_find(ix_email, '{}', 'a@x')).id) == 1)
		assert(num((db:must_find(ix_email, '{}', 'b@x')).id) == 2)

		db:insert('t', '{}', {id = 3, cat = 'c', email = 'c@x'})
		assert(db.txn == outer_txn and db:exists('t', 3))
		db:commit()
	end)
end

--unique conflicts are atomic for update and both upsert branches (existing and
--new rows).
function test.try_put_unique_conflict_matrix()
	with_db('try_put_unique_conflict_matrix', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
				{col = 'name' , mdbx_type = 'utf8', maxlen = 16},
			},
			pk = {'id'},
		})
		local _,_,ix = db:add_index('t', {'email', is_unique = true})
		db:insert('t', '{}', {id = 1, email = 'a@x', name = 'A'})
		db:insert('t', '{}', {id = 2, email = 'b@x', name = 'B'})

		local function assert_unchanged()
			local r = db:find('t', '{email name}', 2)
			assert(r.email == 'b@x' and r.name == 'B', ('%s,%s'):format(S(r.email), S(r.name)))
			assert(num((db:must_find(ix, '{}', 'a@x')).id) == 1)
			assert(num((db:must_find(ix, '{}', 'b@x')).id) == 2)
		end

		local ok, err = try_mutation(db, db.update, 't', '{}', {id = 2, email = 'a@x', name = 'U'})
		assert(not ok)
		check_row_error(err, 'update', 't', 'already_exists')
		assert_unchanged()

		ok, err = try_mutation(db, db.upsert,
			't', '{}', {id = 2, email = 'a@x', name = 'UE'})
		assert(not ok)
		check_row_error(err, 'upsert', 't', 'already_exists')
		assert_unchanged()

		ok, err = try_mutation(db, db.upsert,
			't', '{}', {id = 3, email = 'a@x', name = 'UN'})
		assert(not ok and not db:exists('t', 3))
		check_row_error(err, 'upsert', 't', 'already_exists')
		assert_unchanged()
		db:commit()
	end)
end

--updating only a non-indexed value takes the unchanged-key path for every index:
--the row changes but no index record is deleted or inserted.
function test.try_put_unchanged_index_keys()
	with_db('try_put_unchanged_index_keys', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'cat'  , mdbx_type = 'utf8', maxlen = 8 , nozero = true, not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
				{col = 'name' , mdbx_type = 'utf8', maxlen = 16},
			},
			pk = {'id'},
		})
		local _,_,ix_cat = db:add_index('t', {'cat'})
		local _,_,ix_email = db:add_index('t', {'email', is_unique = true})
		db:insert('t', '{}', {id = 1, cat = 'a', email = 'a@x', name = 'A'})
		local cat_dbi = db:dbi_schema(ix_cat)
		local email_dbi = db:dbi_schema(ix_email)
		local index_writes = 0
		local try_del_raw = db.try_del_raw
		local try_put_raw = db.try_put_raw
		db.try_del_raw = function(self, tab, ...)
			if tab == cat_dbi or tab == email_dbi then index_writes = index_writes + 1 end
			return try_del_raw(self, tab, ...)
		end
		db.try_put_raw = function(self, tab, ...)
			if tab == cat_dbi or tab == email_dbi then index_writes = index_writes + 1 end
			return try_put_raw(self, tab, ...)
		end
		db:update('t', '{}', {id = 1, name = 'AA'})
		db.try_del_raw = nil
		db.try_put_raw = nil

		assert(index_writes == 0, index_writes)
		assert(db:find('t', 'name', 1) == 'AA')
		assert(num((db:must_find(ix_cat, '{}', 'a')).id) == 1)
		assert(num((db:must_find(ix_email, '{}', 'a@x')).id) == 1)
		db:commit()
	end)
end

--atomic() catches early failures on a uniquely indexed table and leaves the
--outer transaction and original row usable.
function test.try_put_slow_path_early_exits()
	with_db('try_put_slow_path_early_exits', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		db:add_index('t', {'email', is_unique = true})
		db:insert('t', '{}', {id = 1, email = 'a@x'})
		local outer_txn = db.txn

		local ok, err = try_mutation(db, db.insert, 't', '{}', {id = 1, email = 'b@x'})
		assert(not ok and db.txn == outer_txn)
		check_row_error(err, 'insert', 't', 'already_exists')
		assert(db:find('t', 'email', 1) == 'a@x')

		ok, err = try_mutation(db, db.update, 't', '{}', {id = 99, email = 'z@x'})
		assert(not ok and db.txn == outer_txn)
		check_row_error(err, 'update', 't', 'not_found')

		db:insert('t', '{}', {id = 2, email = 'b@x'})
		assert(db.txn == outer_txn and db:exists('t', 2))
		db:commit()
	end)
end

--update and both upsert branches accept scalar, positional-table, and
--named-table column formats with the corresponding merge semantics.
function test.try_put_cols_formats()
	with_db('try_put_cols_formats', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'k', mdbx_type = 'u32', not_null = true},
				{col = 'a', mdbx_type = 'u32'},
				{col = 'b', mdbx_type = 'u32'},
				{col = 'c', mdbx_type = 'u32'},
			},
			pk = {'k'},
		})
		local function assert_row(k, a, b, c)
			local r = db:find('t', '{a b c}', k)
			local function eq(v, n)
				return n == nil and v == nil or v ~= nil and num(v) == n
			end
			assert(eq(r.a, a) and eq(r.b, b) and eq(r.c, c),
				('%s: %s,%s,%s'):format(k, S(r.a), S(r.b), S(r.c)))
		end
		db:insert('t', '{}', {k = 1, a = 10, b = 11, c = 12})
		db:insert('t', '{}', {k = 2, a = 20, b = 21, c = 22})
		db:insert('t', '{}', {k = 3, a = 30, b = 31, c = 32})

		db:update('t', 'k a', 1, 101)
		db:update('t', '[k b]', {2, 202})
		db:update('t', '{k c}', {k = 3, c = 303})
		assert_row(1, 101, 11, 12)
		assert_row(2, 20, 202, 22)
		assert_row(3, 30, 31, 303)

		db:upsert('t', 'k b', 1, 102)
		db:upsert('t', '[k c]', {2, 203})
		db:upsert('t', '{k a}', {k = 3, a = 301})
		assert_row(1, 101, 102, 12)
		assert_row(2, 20, 202, 203)
		assert_row(3, 301, 31, 303)

		db:upsert('t', 'k a b c', 7, 701, 702, 703)
		db:upsert('t', '[k a b c]', {8, 801, 802, 803})
		db:upsert('t', '{}', {k = 9, a = 901, b = 902, c = 903})
		assert_row(7, 701, 702, 703)
		assert_row(8, 801, 802, 803)
		assert_row(9, 901, 902, 903)
		db:commit()
	end)
end

--cursor update of an indexed column must maintain the index (non-unique).
function test.cursor_update_maintains_index()
	with_db('cursor_update_maintains_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'  , mdbx_type = 'u32' , not_null = true},
				{col = 'cat' , mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
				{col = 'name', mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, cat = 'a', name = 'one'})
		db:insert('t', '{}', {id = 2, cat = 'b', name = 'two'})
		local _,_,ix = db:add_index('t', {'cat'})
		local cur = db:cursor('t', 'w')
		assert(cur:try_find(nil, 1))
		assert(cur:update('cat', 'b')) --move id 1 from cat 'a' to cat 'b'
		cur:close()
		local names = {}
		for c, t in db:each(ix, '{}') do add(names, t.name) end
		assert(#names == 2 and names[1] == 'one' and names[2] == 'two', cat(names, ','))
		db:commit()
	end)
end

function test.cursor_is_null()
	with_db('cursor_is_null', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'  , mdbx_type = 'u32' , not_null = true},
				{col = 'tag' , mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
				{col = 'note', mdbx_type = 'utf8', maxlen = 8},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, tag = 'a', note = null})
		db:insert('t', '{}', {id = 2, tag = 'b', note = 'two'})
		local _,_,ix = db:add_index('t', {'tag'})

		local cur = db:cursor('t')
		local is_null, err = cur:is_null'note'
		assert(is_null and err == 'not_found')
		assert(cur:try_find(nil, 1))
		assert(cur:is_null'note')
		assert(cur:try_find(nil, 2))
		assert(not cur:is_null'note')
		cur:close()

		cur = db:cursor(ix)
		assert(cur:first())
		assert(cur:is_null'note')
		assert(cur:next())
		assert(not cur:is_null'note')
		cur:close()

		assert(db:is_null(ix, 'note', 'a'))
		assert(not db:is_null(ix, 'note', 'b'))
		local is_null, err = db:is_null(ix, 'note', 'missing')
		assert(is_null and err == 'not_found')
		db:commit()
	end)
end

function test.cursor_update_through_index()
	with_db('cursor_update_through_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'  , mdbx_type = 'u32' , not_null = true},
				{col = 'cat' , mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
				{col = 'name', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, cat = 'a', name = 'one'})
		db:insert('t', '{}', {id = 2, cat = 'b', name = 'two'})
		local _,_,ix = db:add_index('t', {'cat'})
		local _,_,ux = db:add_index('t', {'name', is_unique = true})

		local cur = db:cursor(ix)
		local id = cur:first()
		assert(num(id) == 1)
		assert(cur:update('name', 'uno'))
		assert(cur:update('cat', 'c'))
		local rec = cur:current('{}')
		assert(num(rec.id) == 1 and rec.cat == 'c')
		cur:close()

		assert(db:find('t', 'name', 1) == 'uno')
		assert(db:find('t', 'cat', 1) == 'c')
		assert(not db:try_find(ix, nil, 'a'))
		assert(num(db:must_find(ix, '{}', 'c').id) == 1)

		cur = db:cursor(ux)
		assert(cur:try_find(nil, 'two'))
		assert(cur:update('name', 'dos'))
		rec = cur:current('{}')
		assert(num(rec.id) == 2 and rec.name == 'dos')
		cur:close()
		assert(not db:try_find(ux, nil, 'two'))
		assert(num(db:must_find(ux, '{}', 'dos').id) == 2)

		local ok, err = catch('row field', db.atomic, db, 'w', function()
			local cur = db:cursor(ux)
			assert(cur:try_find(nil, 'dos'))
			cur:update('name', 'uno')
		end)
		assert(not ok)
		check_row_error(err, 'c_update', 't', 'already_exists')
		assert(db:find('t', 'name', 2) == 'dos')
		db:commit()
	end)
end

--cursor updates maintain unique indexes, and atomic() rolls back a conflict
--detected after the base row was changed.
function test.cursor_update_unique_index()
	with_db('cursor_update_unique_index', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, email = 'a@x'})
		db:insert('t', '{}', {id = 2, email = 'b@x'})
		local _,_,ix = db:add_index('t', {'email', is_unique = true})
		local cur = db:cursor('t', 'w')
		assert(cur:try_find(nil, 1))
		assert(cur:update('email', 'c@x'))
		cur:close()
		assert(num(db:must_find(ix, '{}', 'c@x').id) == 1)
		assert(not db:try_find(ix, nil, 'a@x')) --old index key gone

		local ok, err = catch('row field', db.atomic, db, 'w', function()
			local cur = db:cursor('t', 'w')
			assert(cur:try_find(nil, 2))
			cur:update('email', 'c@x')
		end)
		assert(not ok)
		check_row_error(err, 'c_update', 't', 'already_exists')
		assert(db:find('t', 'email', 2) == 'b@x')
		assert(num(db:must_find(ix, '{}', 'c@x').id) == 1)
		assert(num(db:must_find(ix, '{}', 'b@x').id) == 2)

		ok, err = catch('row field', db.atomic, db, 'w', function()
			db:cursor('t', 'w'):update('email', 'd@x')
		end)
		assert(not ok)
		check_row_error(err, 'c_update', 't', 'not_found')
		db:commit()
	end)
end

--updating an indexed column for every row mid-iteration: the iterating cursor
--must survive the per-row delegated writes and the index must end consistent.
function test.cursor_update_during_iteration()
	with_db('cursor_update_during_iteration', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32' , not_null = true},
				{col = 'tag', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		for i = 1, 4 do db:insert('t', '{}', {id = i, tag = 'a'}) end
		local _,_,ix = db:add_index('t', {'tag'})
		for cur, id in db:each('t') do
			cur:update('tag', 'b'..num(id))
		end
		local tags = {}
		for cur, t in db:each('t', '{tag}') do add(tags, t.tag) end
		assert(#tags == 4 and tags[1] == 'b1' and tags[2] == 'b2'
			and tags[3] == 'b3' and tags[4] == 'b4', cat(tags, ','))
		local n = 0
		for cur, t in db:each(ix, '{}') do n = n + 1 end
		assert(n == 4, n)
		db:commit()
	end)
end

function test.cursor_delete_maintains_indexes()
	with_db('cursor_delete_maintains_indexes', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32' , not_null = true},
				{col = 'tag', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, tag = 'a'})
		db:insert('t', '{}', {id = 2, tag = 'a'})
		db:insert('t', '{}', {id = 3, tag = 'b'})
		local _,_,ix = db:add_index('t', {'tag'})

		local cur = db:cursor('t')
		assert(cur:try_find(nil, 3))
		cur:del()
		cur:close()
		assert(not db:exists('t', 3))
		assert(not db:try_find(ix, nil, 'b'))

		cur = db:cursor(ix)
		local id = cur:first()
		assert(num(id) == 1, id)
		cur:del()
		cur:close()
		assert(not db:exists('t', 1))
		assert(num(db:must_find(ix, '{}', 'a').id) == 2)

		local ok, err = catch('row field', db.atomic, db, 'w', function()
			db:cursor('t'):del()
		end)
		assert(not ok)
		check_row_error(err, 'c_del', 't', 'not_found')
		db:commit()
	end)
end

--an index table stores base row pks, not value records, so a write addressed
--to one has nothing to write: encoding an index row yields an empty value
--record that replaces the pk the entry holds, and the entry then resolves to
--no row. cur:update reaches the base row instead, so writes must too or be
--refused.
function test.write_through_index_rejected()
	with_db('write_through_index_rejected', function(db)
		db:atomic('w', function()
			--a varsize pk makes the index non-DUPFIXED, so mdbx's own size
			--check does not stand in for the missing guard.
			db:create_table('t', {name = 't', fields = {
				{col = 'code', mdbx_type = 'utf8', maxlen = 8, nozero = true,
				 not_null = true},
				{col = 'v'   , mdbx_type = 'u32'},
			}, pk = {'code'}})
			db:add_index('t', {'v'})
			db:insert('t', '{}', {code = 'aa', v = 10})
			db:insert('t', '{}', {code = 'bb', v = 20})
		end)
		for _, m in ipairs{'update', 'upsert', 'insert'} do
			local ok, err = pcall(db.atomic, db, 'w', function()
				db[m](db, 't/v', '{}', {v = 10})
			end)
			assert(not ok, m)
			assert(tostring(err):find('cannot write through an index: t/v',
				1, true), tostring(err))
		end
		db:atomic('r', function()
			assert(db:must_find('t/v', '{}', 10).code == 'aa')
			assert(db:must_find('t/v', '{}', 20).code == 'bb')
		end)
	end)
end

--a cursor on a non-unique index names one entry, so updating through it
--reaches that entry's row and leaves the other rows under the same key alone.
--(db:del refuses a non-unique index because a key there names no single row.)
function test.cur_update_through_non_unique_index()
	with_db('cur_update_through_non_unique_index', function(db)
		db:atomic('w', function()
			db:create_table('t', {name = 't', fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'u32', not_null = true},
				{col = 'w' , mdbx_type = 'u32'},
			}, pk = {'id'}})
			db:add_index('t', {'v'})
			db:insert('t', '{}', {id = 1, v = 10, w = 1})
			db:insert('t', '{}', {id = 2, v = 10, w = 2})
		end)
		db:atomic('w', function()
			local cur = db:cursor't/v'
			assert(cur:try_find(nil, 10))
			cur:update('w', 99)
			cur:close()
		end)
		db:atomic('r', function()
			assert(num(db:find('t', 'w', 1)) == 99)
			assert(num(db:find('t', 'w', 2)) == 2)
		end)
	end)
end

function test.cursor_delete_during_iteration()
	with_db('cursor_delete_during_iteration', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32' , not_null = true},
				{col = 'tag', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		for i = 1, 4 do db:insert('t', '{}', {id = i, tag = 'a'}) end
		local _,_,ix = db:add_index('t', {'tag'})

		local n = 0
		for cur in db:each('t') do
			assert(cur:del())
			n = n + 1
		end
		assert(n == 4, n)
		assert(not db:try_find(ix, nil, 'a'))

		for i = 1, 4 do db:insert('t', '{}', {id = i, tag = 'a'}) end
		n = 0
		for cur in db:each(ix) do
			assert(cur:del())
			n = n + 1
		end
		assert(n == 4, n)
		for i = 1, 4 do assert(not db:exists('t', i)) end
		db:commit()
	end)
end

function test.cursor_delete_enforces_fks()
	with_db('cursor_delete_enforces_fks', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})

		local ok, err = catch('row field', db.atomic, db, 'w', function()
			local cur = db:cursor('parent')
			assert(cur:try_find(nil, 1))
			cur:del()
		end)
		assert(not ok)
		check_row_error(err, 'del', 'parent')
		assert(db:exists('parent', 1))
		assert(db:exists('child', 10))
		db:commit()
	end)
end

function test.delete_through_indexes()
	with_db('delete_through_indexes', function(db)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'part' , mdbx_type = 'u32' , not_null = true},
				{col = 'cat'  , mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
				{col = 'grp'  , mdbx_type = 'u32' , not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			},
			pk = {'id', 'part'},
		})
		db:insert('t', '{}', {id = 1, part = 1, cat = 'a', grp = 7, email = 'a@x'})
		db:insert('t', '{}', {id = 2, part = 1, cat = 'a', grp = 7, email = 'b@x'})
		db:insert('t', '{}', {id = 3, part = 1, cat = 'b', grp = 8, email = 'c@x'})
		local _,_,ix = db:add_index('t', {'cat', 'grp'})
		local _,_,ux = db:add_index('t', {'email', is_unique = true})

		assert(db:del(ux, 'c@x') == true)
		assert(db:del(ux, 'c@x') == false)
		assert(not db:exists('t', 3, 1))
		assert(not db:try_find(ix, nil, 'b', 8))

		local ok, err = pcall(db.del, db, ix, 'a', 7)
		assert(not ok)
		assert(tostring(err):find('cannot delete through non-unique index', 1, true),
			tostring(err))
		assert(db:exists('t', 1, 1))
		assert(db:exists('t', 2, 1))
		assert(num(db:must_find(ix, '{}', 'a', 7).id) == 1)
		db:commit()
	end)
end

-- rename --------------------------------------------------------------------

--rename updates the in-memory name and the $schema row (no orphan), survives a
--reopen.
function test.rename_table()
	local file = test_file('rename_table'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'i32'},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, v = 10})
		db:commit()
		db:begin'w'; db:rename_table('t', 'u'); db:commit()
		db:begin'r'
		assert(not db:table_exists't' and db:table_exists'u')
		assert(num(db:find('u', 'v', 1)) == 10)
		local _, sch = db:dbi_schema'u'
		assert(sch.name == 'u', sch.name)
		db:commit(); db:close()
		db = mdbx_open(file) --reopen: u loads, t gone
		db:begin'r'
		assert(db:table_exists'u' and not db:table_exists't')
		assert(num(db:find('u', 'v', 1)) == 10)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file)
	assert(ok, err)
end

function test.table_ddl_expected_errors()
	with_db('table_ddl_expected_errors', function(db)
		db:begin'w'
		db:create_table('t', {name = 't',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'}})
		db:create_table('u', {name = 'u',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'}})
		db:commit()

		db:begin'w'
		local txn = db.txn
		local ok, err = db:drop_table'missing'
		assert(ok == nil and err == 'not_found')
		assert(db.txn == txn)

		ok, err = catch('schema', db.rename_table, db, 'missing', 'x')
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.table == 'missing', tostring(err))
		assert(db.txn == nil)

		db:begin'w'
		ok, err = catch('schema', db.rename_table, db, 't', 'u')
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 't_rename' and err.table == 't', tostring(err))
		assert(db.txn == nil)

		db:begin'w'
		assert(db:table_exists't' and db:table_exists'u')

		assert(db:drop_table't' == true)
		ok, err = db:drop_table't'
		assert(ok == nil and err == 'not_found')
		db:commit()
	end)
end

--renaming an indexed table renames its index tables and fixes their
--back-references; the index stays queryable and survives a reopen.
function test.rename_indexed_table()
	local file = test_file('rename_indexed_table'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'cat', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			},
			pk = {'id'},
		})
		db:insert('t', '{}', {id = 1, cat = 'a'})
		db:insert('t', '{}', {id = 2, cat = 'a'})
		db:add_index('t', {'cat'})
		db:commit()
		db:begin'w'; db:rename_table('t', 'u'); db:commit()
		db:begin'r'
		assert(db:table_exists'u/cat' and not db:table_exists't/cat')
		local n = 0; for c, t in db:each('u/cat', '{}') do n = n + 1 end
		assert(n == 2, n)
		db:commit(); db:close()
		db = mdbx_open(file) --reopen: u + its index load and work
		db:begin'r'
		assert(db:table_exists'u/cat')
		local n = 0; for c, t in db:each('u/cat', '{}') do n = n + 1 end
		assert(n == 2, n)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file)
	assert(ok, err)
end

-- foreign keys --------------------------------------------------------------

--fk registration: add_fk records the fk on the child schema and it survives
--a reopen; drop_fk removes it. (no enforcement yet -- step 1.)
function test.fk_registration()
	local file = test_file('fk_registration'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}, ondelete = 'cascade'}
		local _, sch = db:dbi_schema'child'
		assert(sch.fks and sch.fks['pid'], 'fk not registered')
		db:commit(); db:close()
		db = mdbx_open(file) --reopen: fk persists
		db:begin'r'
		local _, sch = db:dbi_schema'child'
		local fk = sch.fks and sch.fks['pid']
		assert(fk, 'fk not persisted')
		assert(fk.name == 'pid' and fk.table == 'child' and fk.ref_table == 'parent'
			and fk.cols[1] == 'pid' and fk.ref_cols[1] == 'id'
			and fk.ondelete == 'cascade', pp(fk))
		db:commit(); db:close()
		db = mdbx_open(file) --drop_fk removes it
		db:begin'w'
		db:drop_fk('child', 'pid')
		assert(not (select(2, db:dbi_schema'child').fks or empty)['pid'])
		db:commit(); db:close()
		db = mdbx_open(file)
		db:begin'r'
		assert(not (select(2, db:dbi_schema'child').fks or empty)['pid'])
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file)
	assert(ok, err)
end

function test.fk_removal_clears_reverse_refs()
	with_db_reopen('fk_removal_clears_reverse_refs', function(db)
		db:begin'w'
		for i = 1, 2 do
			db:create_table('parent'..i, {
				name = 'parent'..i,
				fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
				pk = {'id'},
			})
			db:create_table('child'..i, {
				name = 'child'..i,
				fields = {
					{col = 'id' , mdbx_type = 'u32', not_null = true},
					{col = 'pid', mdbx_type = 'u32', not_null = true},
				},
				pk = {'id'},
			})
			db:add_fk{table = 'child'..i, cols = {'pid'},
				ref_table = 'parent'..i, ref_cols = {'id'}}
		end
		db:drop_fk('child1', 'pid')
		db:drop_table'child2'
		assert(not select(2, db:dbi_schema'parent1').ref_fks)
		assert(not select(2, db:dbi_schema'parent2').ref_fks)
		db:commit()
	end, function(db)
		db:begin'r'
		assert(not select(2, db:dbi_schema'parent1').ref_fks)
		assert(not select(2, db:dbi_schema'parent2').ref_fks)
		db:commit()
	end)
end

--fk insert/update check: a child row must reference an existing parent; a null
--(nullable) fk col skips the check. (step 2.)
function test.fk_insert_check()
	with_db('fk_insert_check', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true}, --required fk
				{col = 'opt', mdbx_type = 'u32'},                  --nullable fk
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}, ondelete = 'cascade'}
		db:add_fk{table = 'child', cols = {'opt'},
			ref_table = 'parent', ref_cols = {'id'}, ondelete = 'set null'}
		db:insert('parent', '{}', {id = 1})

		--insert referencing an existing parent -> ok
		db:insert('child', '{}', {id = 10, pid = 1})
		assert(db:exists('child', 10))
		--insert referencing a missing parent -> rejected, not written
		local ok, err = try_mutation(db, db.insert, 'child', '{}', {id = 11, pid = 99})
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		assert(not db:exists('child', 11))
		--update to a missing parent -> rejected, unchanged
		local ok2, err2 = try_mutation(db, db.update, 'child', '{}', {id = 10, pid = 99})
		assert(ok2 == false and is_row_error(err2, 'fk'), S(err2))
		assert(num(db:find('child', 'pid', 10)) == 1)
		--update to another existing parent -> ok
		db:insert('parent', '{}', {id = 2})
		db:update('child', '{}', {id = 10, pid = 2})
		assert(num(db:find('child', 'pid', 10)) == 2)

		--nullable fk: null skips the check
		db:insert('child', '{}', {id = 20, pid = 1, opt = null})
		assert(db:exists('child', 20))
		--nullable fk: a non-null missing parent is still rejected
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 21, pid = 1, opt = 99}) == false)
		--nullable fk: a non-null existing parent is accepted
		db:insert('child', '{}', {id = 22, pid = 1, opt = 2})
		assert(db:exists('child', 22))
		db:commit()
	end)
end

--partial update of a composite fk checks the merged row, not only the supplied
--columns: changing (a,b) from (1,1) to the nonexistent (2,1) must be rejected.
function test.fk_partial_composite_update()
	with_db('fk_partial_composite_update', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {
				{col = 'a', mdbx_type = 'u32', not_null = true},
				{col = 'b', mdbx_type = 'u32', not_null = true},
			},
			pk = {'a', 'b'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'a' , mdbx_type = 'u32', not_null = true},
				{col = 'b' , mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'a', 'b'},
			ref_table = 'parent', ref_cols = {'a', 'b'}}
		assert(db:table_schema'child'.fks['a,b'], 'composite fk name')
		db:insert('parent', '{}', {a = 1, b = 1})
		db:insert('parent', '{}', {a = 2, b = 2})
		db:insert('child', '{}', {id = 10, a = 1, b = 1})

		local ok, err = try_mutation(db, db.update, 'child', '{}', {id = 10, a = 2})
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		local r = db:find('child', '{a b}', 10)
		assert(num(r.a) == 1 and num(r.b) == 1, ('%s,%s'):format(S(r.a), S(r.b)))
		db:commit()
	end)
end

--an fk whose cols include a pk col: the fk-owned index must decode those cols
--from the key record (pk cols live in the key), not the value. here 'a' is the
--child's pk (key) and 'b' is a plain value col, so the index decode is mixed.
function test.fk_on_pk_col()
	with_db('fk_on_pk_col', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {
				{col = 'a', mdbx_type = 'u32', not_null = true},
				{col = 'b', mdbx_type = 'u32', not_null = true},
			},
			pk = {'a', 'b'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'a', mdbx_type = 'u32', not_null = true}, --pk + fk col (key)
				{col = 'b', mdbx_type = 'u32', not_null = true}, --plain fk col (value)
			},
			pk = {'a'},
		})
		db:insert('parent', '{}', {a = 1, b = 5})
		db:insert('parent', '{}', {a = 2, b = 6})
		--existing valid child row before the fk exists.
		db:insert('child', '{}', {a = 1, b = 5})

		--add_fk validates existing rows by decoding the fk cols ('a' from the
		--key, 'b' from the value) and probing the parent.
		assert(db:add_fk{table = 'child', cols = {'a', 'b'},
			ref_table = 'parent', ref_cols = {'a', 'b'}, ondelete = 'cascade'})

		--enforcement after the fk exists.
		db:insert('child', '{}', {a = 2, b = 6})                       --parent (2,6) ok
		local ok, err = try_mutation(db, db.insert, 'child', '{}', {a = 3, b = 9})   --no parent (3,9)
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		assert(not db:exists('child', 3))

		--ondelete cascade reaches the child through the fk-owned index whose key
		--cols are decoded back to the child's pk.
		db:del('parent', 1, 5)
		assert(not db:exists('child', 1), 'cascade should remove child a=1')
		assert(db:exists('child', 2))
		db:commit()
	end)
end

--fk check uses a column's default when it isn't given on a full write (insert).
function test.fk_default_check()
	with_db('fk_default_check', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id'  , mdbx_type = 'u32', not_null = true},
				{col = 'dpid', mdbx_type = 'u32', default_expr = '7'}, --defaults to parent 7
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'dpid'},
			ref_table = 'parent', ref_cols = {'id'}}
		--insert without dpid -> default 7 -> parent 7 missing -> rejected
		local ok, err = try_mutation(db, db.insert, 'child', '{}', {id = 1})
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		assert(not db:exists('child', 1))
		--explicit null skips both the default and the fk check.
		db:insert('child', '{}', {id = 2, dpid = null})
		assert(db:is_null('child', 'dpid', 2))
		--with parent 7 present, the defaulted fk is accepted
		db:insert('parent', '{}', {id = 7})
		db:insert('child', '{}', {id = 3})
		assert(num(db:find('child', 'dpid', 3)) == 7)
		db:commit()
	end)
end

--fk delete enforcement (NO ACTION, the default): a parent row a child references
--can't be deleted; an unreferenced parent deletes; once the child is gone the
--parent deletes too. (step 3.)
function test.fk_delete_no_action()
	with_db('fk_delete_no_action', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}} --restrict (default)
		db:insert('parent', '{}', {id = 1})
		db:insert('parent', '{}', {id = 2})
		db:insert('child', '{}', {id = 10, pid = 1})
		--deleting a referenced parent is rejected
		local ok, err = try_mutation(db, db.del, 'parent', 1)
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		assert(db:exists('parent', 1))
		--an unreferenced parent deletes fine
		assert(try_mutation(db, db.del, 'parent', 2))
		assert(not db:exists('parent', 2))
		--once the child is gone, the parent deletes
		db:del('child', 10)
		assert(try_mutation(db, db.del, 'parent', 1))
		assert(not db:exists('parent', 1))
		db:commit()
	end)
end

--add_fk reuses a compatible existing index; otherwise it creates an fk-owned
--index that lives in indexes but not in `ixs` (the user-declared list).
function test.fk_index_reuse()
	with_db_reopen('fk_index_reuse', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
				{col = 'qid', mdbx_type = 'u32', not_null = true},
				{col = 'rid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})

		--reuse non-unique and unique user indexes.
		db:add_index('child', {'pid'})
		db:add_index('child', {'rid', is_unique = true})
		assert(db:table_exists'child/pid')
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:add_fk{table = 'child', cols = {'rid'},
			ref_table = 'parent', ref_cols = {'id'}}
		local _, sch = db:dbi_schema'child'
		assert(sch.fks['pid'].index.name == 'child/pid', sch.fks['pid'].index.name)
		assert(sch.fks['rid'].index.name == 'child/rid', sch.fks['rid'].index.name)
		assert(sch.ixs and sch.ixs['child/pid'], 'reused index stays user-owned')

		--create an FK-owned index when no user index matches.
		db:add_fk{table = 'child', cols = {'qid'},
			ref_table = 'parent', ref_cols = {'id'}}
		local _, sch = db:dbi_schema'child'
		assert(sch.fks['qid'].index.name == 'child/qid', sch.fks['qid'].index.name)
		assert(db:table_exists'child/qid', 'fk-owned index table exists')
		assert(not (sch.ixs and sch.ixs['child/qid']), 'fk-owned index not in ixs')
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema'child'
		assert(schema.fks.pid.index.name == 'child/pid')
		assert(schema.fks.rid.index.name == 'child/rid')
		assert(schema.fks.qid.index.name == 'child/qid')
		db:commit()
	end)
end

--dropping a reused unique index keeps its physical table for the fk and
--downgrades the runtime and stored schema to non-unique.
function test.fk_drop_unique_index_downgrades_for_fk()
	with_db_reopen('fk_drop_unique_index_downgrades_for_fk', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'pid', is_unique = true})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		local _, schema = db:dbi_schema'child'
		local index = schema.fks.pid.index
		assert(index.name == 'child/pid' and index.is_unique)

		db:drop_index'child/pid'
		assert(schema.fks.pid.index == index and not index.is_unique)
		assert(db:table_exists'child/pid')
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema'child'
		assert(schema.fks.pid.index.name == 'child/pid')
		assert(not schema.fks.pid.index.is_unique)
		db:commit()
	end)
end

--drop_index on an index a fk reused removes it from `ixs` but keeps the table
--(now fk-owned), and delete enforcement keeps working.
function test.fk_drop_index_kept_by_fk()
	with_db('fk_drop_index_kept_by_fk', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_index('child', {'pid'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		--drop the user index: table survives because the fk still uses it.
		db:drop_index'child/pid'
		assert(db:table_exists'child/pid', 'fk-used index survives drop_index')
		local _, sch = db:dbi_schema'child'
		assert(not (sch.ixs and sch.ixs['child/pid']), 'removed from ixs')
		--enforcement still works via the now-fk-owned index.
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		db:commit()
	end)
end

--re-adding a user index retained for an fk restores its `ixs` declaration
--without rebuilding or duplicating the existing physical index.
function test.fk_retained_index_readd()
	with_db('fk_retained_index_readd', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		local _, _, ix = db:add_index('child', {'pid'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:drop_index(ix)

		local _, _, readded_ix = db:add_index('child', {'pid'})
		assert(readded_ix == ix)
		local _, schema = db:dbi_schema'child'
		assert(schema.fks['pid'].index.name == ix)
		assert(num((db:must_find(ix, '{}', 1)).id) == 10)

		db:drop_fk('child', 'pid')
		assert(db:table_exists(ix), 're-added user index survives fk drop')
		db:drop_index(ix)
		assert(not db:table_exists(ix), 'index drops after its final owner')
		assert_consistent(db)
		db:commit()
	end)
end

--dropping a parent untangles referencing children: their fks are removed but
--the child tables and rows survive.
function test.fk_drop_table_untangle()
	with_db('fk_drop_table_untangle', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:drop_table'parent'
		assert(not db:table_exists'parent')
		--child + its row survive; the fk is gone.
		assert(db:table_exists'child' and db:exists('child', 10))
		local _, sch = db:dbi_schema'child'
		assert(not (sch.fks and sch.fks['pid']), 'child fk untangled')
		db:commit()
	end)
end

--drop_fk drops an fk-owned index but leaves a reused user index alone.
function test.fk_drop_fk_releases_index()
	with_db('fk_drop_fk_releases_index', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true}, --fk-owned index
				{col = 'qid', mdbx_type = 'u32', not_null = true}, --reused user index
			},
			pk = {'id'},
		})
		db:add_index('child', {'qid'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:add_fk{table = 'child', cols = {'qid'},
			ref_table = 'parent', ref_cols = {'id'}}
		assert(db:table_exists'child/pid' and db:table_exists'child/qid')
		--drop the fk-owned one: its index table goes away.
		db:drop_fk('child', 'pid')
		assert(not db:table_exists'child/pid', 'fk-owned index dropped')
		--drop the reused one: the user index survives.
		db:drop_fk('child', 'qid')
		assert(db:table_exists'child/qid', 'reused user index survives')
		local _, sch = db:dbi_schema'child'
		assert(sch.ixs and sch.ixs['child/qid'])
		db:commit()
	end)
end

--an fk-owned index round-trips: on reopen it re-attaches to indexes via the
--fk (not via `ixs`) and still enforces deletes.
function test.fk_owned_index_reopen()
	with_db_reopen('fk_owned_index_reopen', function(db)
		db:begin'w'
		db:create_table('parent', {
			name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		})
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:commit()
	end, function(db)
		db:begin'w'
		local _, sch = db:dbi_schema'child'
		assert(sch.fks['pid'].index.name == 'child/pid')
		assert(not (sch.ixs and sch.ixs['child/pid']), 'fk-owned index not in ixs')
		local present
		for _, ix in ipairs(sch.indexes or empty) do
			if ix.name == 'child/pid' then present = true end
		end
		assert(present, 'fk-owned index re-attaches to indexes on reopen')
		assert(try_mutation(db, db.del, 'parent', 1) == false) --still enforces
		db:commit()
	end)
end

--cascade delete: removing a parent removes referencing children, recursively.
function test.fk_delete_cascade()
	with_db('fk_delete_cascade', function(db)
		db:begin'w'
		db:create_table('a', {name = 'a',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('b', {name = 'b', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'aid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:create_table('c', {name = 'c', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'bid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'b', cols = {'aid'},
			ref_table = 'a', ref_cols = {'id'}, ondelete = 'cascade'}
		db:add_fk{table = 'c', cols = {'bid'},
			ref_table = 'b', ref_cols = {'id'}, ondelete = 'cascade'}
		db:insert('a', '{}', {id = 1}); db:insert('a', '{}', {id = 2})
		db:insert('b', '{}', {id = 10, aid = 1}); db:insert('b', '{}', {id = 11, aid = 1})
		db:insert('b', '{}', {id = 12, aid = 2})
		db:insert('c', '{}', {id = 100, bid = 10}); db:insert('c', '{}', {id = 101, bid = 10})
		db:insert('c', '{}', {id = 102, bid = 12})
		--delete a=1 -> cascades to b 10,11 -> cascades to c 100,101
		db:del('a', 1)
		assert(not db:exists('a', 1))
		assert(not db:exists('b', 10) and not db:exists('b', 11))
		assert(not db:exists('c', 100) and not db:exists('c', 101))
		--rows under a=2 are untouched
		assert(db:exists('a', 2) and db:exists('b', 12) and db:exists('c', 102))
		db:commit()
	end)
end

function test.fk_delete_paper_schema()
	for _, ondelete in ipairs{false, 'cascade'} do
		local function make_schema()
			local sc = mdbx_schema()
			sc:import(function()
				import'schema_mdbx'
				tables.node = {
					id        , idpk,
					parent_id , id, fk('node', ondelete or nil),
				}
			end)
			return sc
		end
		with_db_reopen('fk_delete_paper_schema_'..(ondelete or 'no_action'),
			function(db)
				db.schema = make_schema()
				db:sync_schema()
				db:atomic('w', function()
					db:insert('node', '{}', {id = 1})
					db:insert('node', '{}', {id = 2, parent_id = 1})
					db:insert('node', '{}', {id = 3, parent_id = 2})
					db:insert('node', '{}', {id = 4})
					db:insert('node', '{}', {id = 5, parent_id = 4})
				end)
			end,
			function(db)
				db.schema = make_schema()
				assert(db.schema.tables.node.ref_fks == nil)
				db:atomic('w', function()
					if ondelete then
						db:del('node', 1)
					else
						local ok, err = try_mutation(db, db.del, 'node', 1)
						assert(not ok and is_row_error(err, 'fk'))
						assert(db:exists('node', 1))
						assert(db:exists('node', 2))
						assert(db:exists('node', 3))
						db:del('node', 3)
						db:del('node', 2)
						db:del('node', 1)
					end
					assert(not db:exists('node', 1))
					assert(not db:exists('node', 2))
					assert(not db:exists('node', 3))
					assert(db:exists('node', 4))
					assert(db:exists('node', 5))
				end)
				assert(db.live_schema.node == db.schema.tables.node)
				assert(db.schema.tables.node.ref_fks['node/parent_id']
					== db.schema.tables.node.fks.parent_id)
			end)
	end
end

--set-null delete: removing a parent nulls referencing children's fk cols; the
--child rows survive.
function test.fk_delete_set_null()
	with_db('fk_delete_set_null', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32'}, --nullable fk col
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}, ondelete = 'set null'}
		db:insert('parent', '{}', {id = 1}); db:insert('parent', '{}', {id = 2})
		db:insert('child', '{}', {id = 10, pid = 1}); db:insert('child', '{}', {id = 11, pid = 1})
		db:insert('child', '{}', {id = 12, pid = 2})
		db:del('parent', 1)
		assert(not db:exists('parent', 1))
		--children survive with pid nulled
		assert(db:exists('child', 10) and db:exists('child', 11))
		assert(db:is_null('child', 'pid', 10) and db:is_null('child', 'pid', 11))
		--child under parent 2 untouched
		assert(num(db:find('child', 'pid', 12)) == 2)
		db:commit()
	end)
end

--a cascade that hits a deeper NO ACTION (a still-referenced row) fails and rolls
--back fully (no partial deletes).
function test.fk_delete_cascade_atomic()
	with_db('fk_delete_cascade_atomic', function(db)
		db:begin'w'
		db:create_table('a', {name = 'a',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('b', {name = 'b', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'aid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:create_table('c', {name = 'c', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'bid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'b', cols = {'aid'},
			ref_table = 'a', ref_cols = {'id'}, ondelete = 'cascade'}
		db:add_fk{table = 'c', cols = {'bid'},
			ref_table = 'b', ref_cols = {'id'}} --no action (default)
		db:insert('a', '{}', {id = 1})
		db:insert('b', '{}', {id = 10, aid = 1}); db:insert('b', '{}', {id = 11, aid = 1})
		db:insert('c', '{}', {id = 100, bid = 11}) --c references b=11
		--cascade removes b 10,11 but c still references b=11 -> whole op fails and
		--the cascaded removal of b=10 is rolled back.
		local ok, err = try_mutation(db, db.del, 'a', 1)
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		assert(db:exists('a', 1))
		assert(db:exists('b', 10) and db:exists('b', 11))
		assert(db:exists('c', 100))
		db:commit()
	end)
end

--an all-cascade reference cycle (rows mutually referencing) deletes whole and
--terminates: delete-first removes each row's fk edges as it goes, so the
--recursion can't revisit an already-deleted row. (cycle safety.)
function test.fk_delete_cascade_cycle()
	with_db('fk_delete_cascade_cycle', function(db)
		db:begin'w'
		db:create_table('a', {name = 'a', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'bid', mdbx_type = 'u32'}, --nullable so the cycle can be formed
		}, pk = {'id'}})
		db:create_table('b', {name = 'b', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'aid', mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:add_fk{table = 'a', cols = {'bid'},
			ref_table = 'b', ref_cols = {'id'}, ondelete = 'cascade'}
		db:add_fk{table = 'b', cols = {'aid'},
			ref_table = 'a', ref_cols = {'id'}, ondelete = 'cascade'}
		db:insert('a', '{}', {id = 1})            --bid null for now
		db:insert('b', '{}', {id = 2, aid = 1})   --b2 -> a1
		db:update('a', '{}', {id = 1, bid = 2})   --close the cycle: a1 -> b2
		--deleting either side removes the whole cycle (and must terminate).
		db:del('a', 1)
		assert(not db:exists('a', 1) and not db:exists('b', 2))
		db:commit()
	end)
end

--rename maintains fk cross-refs: renaming a child moves its fk index and
--retargets each parent's reverse ref; renaming a parent retargets each child's
--ref_table. all of it persists across reopen and keeps enforcing. (step 5.)
function test.fk_rename_table()
	local file = test_file('fk_rename_table'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:commit()
		--rename in a fresh txn: mdbx forbids renaming a table created in this txn.
		db:begin'w'
		db:rename_table('child', 'kid')
		db:rename_table('parent', 'mom')
		db:commit(); db:close()
		--reopen: renamed fk metadata persists and still enforces.
		db = mdbx_open(file)
		db:begin'w'
		assert(db:table_exists'kid' and db:table_exists'mom')
		assert(db:table_exists'kid/pid' and not db:table_exists'child/pid')
		local _, ksch = db:dbi_schema'kid'
		local fk = ksch.fks['pid']
		assert(fk.table == 'kid' and fk.ref_table == 'mom'
			and fk.index.name == 'kid/pid', pp(fk))
		assert(try_mutation(db, db.del, 'mom', 1) == false)                       --referenced by kid 10
		assert(try_mutation(db, db.insert, 'kid', '{}', {id = 11, pid = 99}) == false) --missing parent
		db:insert('mom', '{}', {id = 2})
		db:insert('kid', '{}', {id = 12, pid = 2})                  --references renamed parent
		db:del('kid', 10); db:del('kid', 12)
		assert(try_mutation(db, db.del, 'mom', 1))                                --no longer referenced
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file)
	assert(ok, err)
end

--DDL consistency: a freshly built schema (tables + unique index + fk) is
--consistent in memory and after reopen.
function test.ddl_consistency_baseline()
	local file = test_file('ddl_consistency_baseline'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'pid'  , mdbx_type = 'u32' , not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'email', is_unique = true})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}, ondelete = 'cascade'}
		assert_consistent(db, 'built')
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert_consistent(db, 'reopened')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--DDL consistency: dropping a child (fk untangle) then the parent leaves no orphan
--index/fk-index tables and no dangling ref_fks, in memory and after reopen.
function test.ddl_drop_table_consistency()
	local file = test_file('ddl_drop_table_consistency'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'pid'  , mdbx_type = 'u32' , not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'email', is_unique = true})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:commit()
		db:begin'w'
		db:drop_table'child'
		assert(not db:table_exists'child' and not db:table_exists'child/email')
		assert_consistent(db, 'after drop child')
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'w'
		assert_consistent(db, 'reopen after drop child')
		db:drop_table'parent'
		assert_consistent(db, 'after drop parent')
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert_consistent(db, 'final reopen')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--DDL consistency: drop_index on a fk-reused index keeps the table (now fk-owned);
--dropping the fk then releases it; consistent throughout and after reopen.
function test.ddl_drop_index_consistency()
	local file = test_file('ddl_drop_index_consistency'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'pid'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:commit()
		db:begin'w'
		db:drop_index'child/pid'                --kept: the fk still uses it
		assert(db:table_exists'child/pid')
		assert_consistent(db, 'after drop_index (fk-kept)')
		db:drop_fk('child', 'pid')
		assert(not db:table_exists'child/pid')  --now released
		assert_consistent(db, 'after drop_fk')
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert_consistent(db, 'reopen')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--DDL consistency: renaming a child then its parent keeps fk cross-refs and index
--tables consistent, in memory and after reopen.
function test.ddl_rename_consistency()
	local file = test_file('ddl_rename_consistency'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'pid'  , mdbx_type = 'u32' , not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'email', is_unique = true})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:commit()
		db:begin'w'
		db:rename_table('child', 'kid')
		db:rename_table('parent', 'mom')
		assert_consistent(db, 'after rename')
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert_consistent(db, 'reopen after rename')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--DDL consistency: a table + index created in an aborted txn leave no trace (no
--table, index, or $schema row) and a consistent catalog after reopen.
function test.ddl_abort_rollback()
	local file = test_file('ddl_abort_rollback'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w' --seed a committed table so the catalog isn't empty.
		db:create_table('keep', {name = 'keep',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:commit()
		db:begin'w' --create + index, then abort.
		db:create_table('temp', {name = 'temp', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'val', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('temp', {'val'})
		db:abort(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:table_exists'keep')
		assert(not db:table_exists'temp', 'aborted table leaked')
		assert(not db:table_exists'temp/val', 'aborted index leaked')
		assert_consistent(db, 'after abort')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--logical DDL failures abort the current transaction; atomic() isolates the
--failure so the surrounding transaction remains usable.
function test.ddl_errors_abort_transaction()
	with_db('ddl_errors_abort_transaction', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, v = 10})
		db:commit()

		db:begin'w'
		db:insert('t', '{}', {id = 2, v = 20})
		local ok, err = catch('schema', db.drop_index, db, 't/missing')
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 'i_drop' and err.table == 't', tostring(err))
		assert(db.txn == nil, 'direct DDL failure did not abort the transaction')

		db:begin'w'
		assert(not db:exists('t', 2))
		local outer_txn = db.txn
		ok, err = try_schema(db, db.drop_index, 't/missing')
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(db.txn == outer_txn, 'atomic DDL failure changed the outer txn')
		db:insert('t', '{}', {id = 3, v = 30})
		db:commit()
	end)
end

--index-build validation is a schema error attributed to the base field; the
--aborted atomic transaction leaves no physical or cached index state behind.
function test.ddl_index_build_field_failure()
	with_db('ddl_index_build_field_failure', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 8, nozero = true,
				mdbx_collation = 'utf8_ai_ci'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, s = string.char(0xff)})
		db:commit()

		db:begin'w'
		local outer_txn = db.txn
		local ok, err = try_schema(db, db.add_index, 't', {'s'})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 'i_add' and err.table == 't' and err.col == 's',
			tostring(err))
		assert(err.message:find('invalid utf8', 1, true), tostring(err.message))
		assert(db.txn == outer_txn)
		local _, schema = db:dbi_schema't'
		assert(not schema.ixs and not schema.indexes)
		assert(not db:table_exists't/s')

		db:del('t', 1)
		local begins = 0
		local real_begin = db.begin
		db.begin = function(self, ...)
			begins = begins + 1
			return real_begin(self, ...)
		end
		db:add_index('t', {'s'})
		db.begin = nil
		assert(begins == 0, begins)
		assert(db:table_exists't/s')
		db:commit()
	end)
end

--aborted table/column renames discard their transaction-owned schema graph;
--the same open db immediately sees the original names and fk cross-references.
function test.ddl_abort_rename_cached()
	with_db('ddl_abort_rename_cached', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:commit()

		db:begin'w'
		db:rename_table('child', 'kid')
		db:abort()

		db:begin'w'
		assert(db:table_exists'child' and not db:table_exists'kid')
		local _, ps = db:dbi_schema'parent'
		local _, cs1 = db:dbi_schema'child'
		assert(ps.ref_fks['child/pid'] and not ps.ref_fks['kid/pid'])
		assert(cs1.name == 'child' and cs1.fks['pid'].table == 'child')
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		assert_consistent(db, 'after aborted table rename')
		db:commit()

		db:begin'w'
		db:rename_column('child', 'pid', 'parent_id')
		db:abort()

		db:begin'w'
		local _, cs2 = db:dbi_schema'child'
		assert(cs2.fields.pid and not cs2.fields.parent_id)
		assert(db:table_exists'child/pid' and not db:table_exists'child/parent_id')
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 11, pid = 99}) == false)
		assert_consistent(db, 'after aborted column rename')
		db:commit()
	end)
end

--aborted index add/drop restores both the physical index and the cached table
--schema without reopening the database.
function test.ddl_abort_index_cached()
	with_db('ddl_abort_index_cached', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'val', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, val = 10})
		db:commit()

		db:begin'w'
		local _, _, ix = db:add_index('t', {'val'})
		db:abort()

		db:begin'w'
		local _, ts = db:dbi_schema't'
		assert(not db:table_exists(ix) and not ts.ixs and not ts.indexes)
		assert_consistent(db, 'after aborted index add')
		db:add_index('t', {'val'})
		db:commit()

		db:begin'w'
		db:drop_index(ix)
		db:abort()

		db:begin'w'
		local _, ts2 = db:dbi_schema't'
		assert(db:table_exists(ix) and ts2.ixs[ix] and #ts2.indexes == 1)
		db:insert('t', '{}', {id = 2, val = 20})
		assert(num((db:must_find(ix, '{}', 20)).id) == 2)
		assert_consistent(db, 'after aborted index drop')
		db:commit()
	end)
end

--aborted fk add/drop and parent drop restore child/parent metadata and the
--fk-owned index in the same open database.
function test.ddl_abort_fk_cached()
	with_db('ddl_abort_fk_cached', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:commit()
		local function fk()
			return {table = 'child', cols = {'pid'},
				ref_table = 'parent', ref_cols = {'id'}}
		end

		db:begin'w'
		db:add_fk(fk())
		db:abort()

		db:begin'w'
		local _, ps = db:dbi_schema'parent'
		local _, cs = db:dbi_schema'child'
		assert(not ps.ref_fks and not cs.fks and not db:table_exists'child/pid')
		assert_consistent(db, 'after aborted fk add')
		db:add_fk(fk())
		db:commit()

		db:begin'w'
		db:drop_fk('child', 'pid')
		db:abort()

		db:begin'w'
		local _, ps2 = db:dbi_schema'parent'
		local _, cs2 = db:dbi_schema'child'
		assert(ps2.ref_fks['child/pid'] and cs2.fks['pid'])
		assert(db:table_exists'child/pid')
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		assert_consistent(db, 'after aborted fk drop')
		db:commit()

		db:begin'w'
		db:drop_table'parent'
		db:abort()

		db:begin'w'
		local _, ps3 = db:dbi_schema'parent'
		local _, cs3 = db:dbi_schema'child'
		assert(ps3.ref_fks['child/pid'] and cs3.fks['pid'])
		assert(db:table_exists'child/pid')
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		assert_consistent(db, 'after aborted parent drop')
		db:commit()
	end)
end

--extract_schema rebuilds a schema object from the catalog: data tables only
--(index/meta tables excluded), with fields, pk and fks intact.
function test.extract_schema()
	with_db('extract_schema', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'pid'  , mdbx_type = 'u32' , not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'email', is_unique = true})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		local sc = db:extract_schema()
		--data tables present; index/meta tables excluded.
		assert(sc.tables.parent and sc.tables.child, 'data tables missing')
		for name in pairs(sc.tables) do
			assert(not name:find('/', 1, true) and name ~= '$schema',
				'non-data table leaked into extract: '..name)
		end
		--fields, pk and fks survive the round-trip.
		local c = sc.tables.child
		assert(c.fields.email and c.fields.pid and c.fields.id, 'fields missing')
		assert(c.pk[1] == 'id', S(c.pk))
		assert(c.fks and c.fks['pid']
			and c.fks['pid'].ref_table == 'parent', 'fk missing in extract')
		db:commit()
	end)
end

--transactions: commit persists across reopen.
function test.txn_commit_persists()
	local file = test_file('txn_commit_persists'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('kv', {name = 'kv', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:insert('kv', '{}', {k = 1, v = 10})
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:exists('kv', 1) and num(db:find('kv', 'v', 1)) == 10)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--transactions: abort discards the txn's writes; prior committed data survives.
function test.txn_abort_discards()
	local file = test_file('txn_abort_discards'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('kv', {name = 'kv', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:insert('kv', '{}', {k = 1, v = 10})
		db:commit()
		db:begin'w'
		db:insert('kv', '{}', {k = 2, v = 20})
		db:abort(); db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:exists('kv', 1), 'committed row lost')
		assert(not db:exists('kv', 2), 'aborted row survived')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--transactions: aborting a nested txn discards only its writes; the outer txn
--continues and its commit persists.
function test.txn_nested_abort()
	local file = test_file('txn_nested_abort'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('kv', {name = 'kv', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:commit()
		db:begin'w'                       --outer
		db:insert('kv', '{}', {k = 1, v = 10})
		db:begin'w'                       --nested
		db:insert('kv', '{}', {k = 2, v = 20})
		db:abort()                        --nested discarded
		assert(db:exists('kv', 1) and not db:exists('kv', 2), 'nested abort wrong')
		db:commit()                       --outer persists k=1
		db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:exists('kv', 1) and not db:exists('kv', 2))
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--transactions: committing a nested txn merges into the outer; only the outer
--commit makes it durable.
function test.txn_nested_commit()
	local file = test_file('txn_nested_commit'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('kv', {name = 'kv', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:commit()
		db:begin'w'                       --outer
		db:insert('kv', '{}', {k = 1, v = 10})
		db:begin'w'                       --nested
		db:insert('kv', '{}', {k = 2, v = 20})
		db:commit()                       --nested merges into outer
		db:commit()                       --outer persists both
		db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:exists('kv', 1) and db:exists('kv', 2))
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--atomic(): commits on success.
function test.atomic_commit()
	local file = test_file('atomic_commit'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:atomic('w', function()
			db:create_table('kv', {name = 'kv', fields = {
				{col = 'k', mdbx_type = 'u32', not_null = true},
				{col = 'v', mdbx_type = 'u32', not_null = true},
			}, pk = {'k'}})
			db:insert('kv', '{}', {k = 1, v = 10})
		end)
		db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:exists('kv', 1) and num(db:find('kv', 'v', 1)) == 10)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--atomic(): an error inside aborts the whole block and re-raises; prior committed
--data is untouched.
function test.atomic_rollback_on_error()
	local file = test_file('atomic_rollback_on_error'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('kv', {name = 'kv', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:insert('kv', '{}', {k = 1, v = 10})
		db:commit()
		local aok = pcall(db.atomic, db, 'w', function()
			db:insert('kv', '{}', {k = 2, v = 20})
			error'boom'
		end)
		assert(not aok, 'atomic should re-raise the error')
		db:close()
		db = mdbx_open(file); db:begin'r'
		assert(db:exists('kv', 1), 'committed row lost')
		assert(not db:exists('kv', 2), 'atomic-aborted row survived')
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--autoinc: an auto_increment pk left unset gets a generated id (returned by
--insert), increasing by 1, persisted as a sequence across reopen (no reuse of
--deleted ids).
function test.autoinc()
	local file = test_file('autoinc'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true, auto_increment = true},
			{col = 'v' , mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		local id0 = num(db:insert('t', '{}', {v = 10}))
		local id1 = num(db:insert('t', '{}', {v = 11}))
		assert(id1 == id0 + 1, ('%d,%d'):format(id0, id1))
		db:del('t', id0)
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'w' --seq persists -> next id continues
		local id2 = num(db:insert('t', '{}', {v = 12}))
		assert(id2 == id1 + 1, ('%d,%d'):format(id1, id2))
		assert(db:exists('t', id1) and db:exists('t', id2) and not db:exists('t', id0))
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--a failed autoincrement insert inside atomic() rolls back its sequence increment.
function test.autoinc_failure_rolls_back_sequence()
	with_db('autoinc_failure_rolls_back_sequence', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id'   , mdbx_type = 'u32', not_null = true, auto_increment = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16,
				nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('t', {'email', is_unique = true})
		local id1 = num(db:insert('t', '{}', {email = 'a@x'}))
		local ok, err = try_mutation(db, db.insert, 't', '{}', {email = 'a@x'})
		assert(not ok)
		check_row_error(err, 'insert', 't', 'already_exists')
		local id2 = num(db:insert('t', '{}', {email = 'b@x'}))
		assert(id2 == id1 + 1, ('%d,%d'):format(id1, id2))
		db:commit()
	end)
end

--a key value given by the write advances the sequence past it, so a later
--auto-increment insert cannot land on a row that is already there. a value
--below the sequence leaves it alone.
function test.autoinc_claims_written_ids()
	with_db('autoinc_claims_written_ids', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true, auto_increment = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, v = 1})
		db:insert('t', '{}', {id = 5, v = 5})
		db:insert('t', '{}', {id = 3, v = 3})
		assert(num(db:insert('t', '{}', {v = 6})) == 6)
		db:upsert('t', '{}', {id = 20, v = 20})
		assert(num(db:insert('t', '{}', {v = 21})) == 21)
		db:put_records('t', '{}', {{id = 40, v = 40}})
		assert(num(db:insert('t', '{}', {v = 41})) == 41)
		db:commit()
	end)
end

--cursor navigation: first/next walk ascending, last/prev walk descending, and
--current returns the positioned row.
function test.cursor_navigation()
	with_db('cursor_navigation', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		for i = 1, 5 do db:insert('t', '{}', {k = i, v = i * 10}) end
		local cur = db:cursor('t')
		local fwd = {}
		local k = cur:first()
		while k do add(fwd, num(k)); k = cur:next() end
		assert(#fwd == 5 and fwd[1] == 1 and fwd[5] == 5, cat(imap(fwd, tostring), ','))
		local bwd = {}
		k = cur:last()
		while k do add(bwd, num(k)); k = cur:prev() end
		assert(#bwd == 5 and bwd[1] == 5 and bwd[5] == 1, cat(imap(bwd, tostring), ','))
		cur:first()
		local ck, cv = cur:current()
		assert(num(ck) == 1 and num(cv) == 10, ('%s,%s'):format(S(ck), S(cv)))
		cur:close()
		db:commit()
	end)
end

function test.cursor_must_not_found()
	with_db('cursor_must_not_found', function(db)
		db:begin'w'
		db:create_table('t', {name = 't',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'}})
		db:commit()

		local function check(method, event, ...)
			db:begin'r'
			local cur = db:cursor't'
			local ok, err = catch('row field', cur[method], cur, ...)
			assert(not ok)
			check_row_error(err, event, 't', 'not_found')
			assert(db.txn == nil)
		end
		check('must_first', 'first')
		check('must_current', 'current')
		check('must_find', 'c_get', nil, 1)
	end)
end

--cols-format matrix: insert and get accept all four cols formats
--(nil/'a b'/'[a b]'/'{a b}') with matching value shapes.
function test.cols_format_matrix()
	with_db('cols_format_matrix', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'a', mdbx_type = 'u32', not_null = true},
			{col = 'b', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:insert('t', nil      , 1, 10, 100)            --positional scalars (all cols)
		db:insert('t', 'k a b'  , 2, 20, 200)            --positional scalars (listed)
		db:insert('t', '[k a b]', {3, 30, 300})          --positional table
		db:insert('t', '{}'     , {k = 4, a = 40, b = 400}) --named table
		assert(num(db:find('t', 'a', 1)) == 10)                       --single scalar
		local a, b = db:find('t', 'a b', 4); assert(num(a) == 40 and num(b) == 400) --scalars
		local r = db:find('t', '[a b]', 3); assert(num(r[1]) == 30 and num(r[2]) == 300) --pos table
		local g = db:find('t', '{a b}', 2); assert(num(g.a) == 20 and num(g.b) == 200) --named table
		db:commit()
	end)
end

--the positional col lists a caller gets and gives are in declaration order on
--both sides, so a positional read feeds straight into a positional write.
--the storage layout orders value cols differently -- varsize last -- and that
--must not show up here. `s` before `n` in the declaration and after it in the
--layout is what makes the two orders differ.
function test.positional_cols_round_trip()
	with_db('positional_cols_round_trip', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32' , not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 8},
			{col = 'n' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		local _, schema = db:dbi_schema't'
		assert(cat(schema.val_cols, ',') == 's,n', cat(schema.val_cols, ','))
		assert(imap(schema.val_fields, 'col')[1] == 'n', 'layout order changed')
		db:insert('t', '[]', {1, 'hi', 7})
		local r = db:find('t', '[]', 1)
		assert(r[1] == 'hi' and num(r[2]) == 7, S(r))
		db:insert('t', '[]', {2, r[1], r[2]})
		local a, b = db:find('t', nil, 2)
		assert(a == 'hi' and num(b) == 7, ('%s,%s'):format(S(a), S(b)))
		db:insert('t', nil, 3, 'yo', 8)
		local g = db:find('t', '{s n}', 3)
		assert(g.s == 'yo' and num(g.n) == 8, ('%s,%s'):format(S(g.s), S(g.n)))
		db:commit()
	end)
end

--find/exists edges: exists returns record_exists; try_find
--hits/misses; must_find raises on miss.
function test.find_and_exists_edges()
	with_db('find_and_exists_edges', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:insert('t', '{}', {k = 1, v = 10})
		local rec = db:exists('t', 1)
		assert(rec == true, 'present row')
		local rec2 = db:exists('t', 99)
		assert(not rec2, 'missing row, present table')
		assert(db:try_find('t', 'v', 1), 'try_find hit')
		assert(db:try_find('t', 'v', 99) == false, 'try_find miss')
		assert(num(db:must_find('t', 'v', 1)) == 10)
		local ok, err = catch('row field', db.must_find, db, 't', 'v', 99)
		assert(not ok)
		check_row_error(err, 'get', 't', 'not_found')
		assert(db.txn == nil)

		db:begin'r'
		local ok, err = catch('schema', db.must_find, db, 'nope', nil, 1)
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 't_open' and err.table == 'nope'
			and err.message == 'not_found', tostring(err))
		assert(db.txn == nil)
	end)
end

--put_records: batch insert of positional-table rows.
function test.put_records()
	with_db('put_records', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:put_records('t', '[]', {{1, 10}, {2, 20}, {3, 30}})
		assert(db:exists('t', 1) and db:exists('t', 2) and db:exists('t', 3))
		assert(num(db:find('t', 'v', 2)) == 20 and num(db:find('t', 'v', 3)) == 30)
		db:commit()
	end)
end

--a late batch field failure aborts atomic() and rolls back earlier records.
function test.put_records_late_failure_rolls_back()
	with_db('put_records_late_failure_rolls_back', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'utf8', maxlen = 4, not_null = true},
		}, pk = {'k'}})
		local ok, err = try_mutation(db, db.put_records,
			't', '[]', {{1, 'one'}, {2, 'two'}, {3, 'too long'}})
		assert(not ok and iserror(err, 'field'), tostring(err))
		assert(not db:exists('t', 1) and not db:exists('t', 2)
			and not db:exists('t', 3))
		db:commit()
	end)
end

--put_records takes one table per row, so a bare col list -- which selects
--from varargs -- has nothing to read and is rejected, not misread.
function test.put_records_rejects_vararg_cols()
	with_db('put_records_rejects_vararg_cols', function(db)
		db:atomic('w', function()
			db:create_table('t', {name = 't', fields = {
				{col = 'k', mdbx_type = 'u32', not_null = true},
				{col = 'v', mdbx_type = 'u32'},
			}, pk = {'k'}})
		end)
		for _, cols in ipairs{'k v', ''} do
			local ok, err = pcall(db.atomic, db, 'w', db.put_records, db,
				't', cols ~= '' and cols or nil, {{1, 10}})
			assert(not ok, cols)
			assert(tostring(err):find(
				'put_records: cols must be', 1, true), tostring(err))
		end
		db:atomic('w', function()
			db:put_records('t', '[k v]', {{1, 10}})
			db:put_records('t', '{}', {{k = 2, v = 20}})
		end)
		db:atomic('r', function()
			assert(num(db:find('t', 'v', 1)) == 10)
			assert(num(db:find('t', 'v', 2)) == 20)
		end)
	end)
end

--put_records writes records without maintaining indexes, checking fks, firing
--triggers or computing generated cols, so it refuses a table that has any of
--them instead of writing rows that break it.
function test.put_records_refuses_computed_tables()
	with_db('put_records_refuses_computed_tables', function(db)
		local sc = mdbx_schema()
		sc.tables['trig'] = {
			name = 'trig',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
			triggers = {before_insert = {function() end}},
		}
		sc.tables['gen'] = {
			name = 'gen',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'g' , mdbx_type = 'u32', gen_fn = function() return 1 end},
			},
			pk = {'id'},
		}
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				db:create_table('trig', sc.tables['trig'])
				db:create_table('gen' , sc.tables['gen'])
				db:create_table('parent', {name = 'parent',
					fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
					pk = {'id'}})
				db:create_table('ixd', {name = 'ixd', fields = {
					{col = 'id', mdbx_type = 'u32', not_null = true},
					{col = 'v' , mdbx_type = 'u32'},
				}, pk = {'id'}})
				db:add_index('ixd', {'v'})
				db:create_table('child', {name = 'child', fields = {
					{col = 'id' , mdbx_type = 'u32', not_null = true},
					{col = 'pid', mdbx_type = 'u32'},
				}, pk = {'id'}})
				db:add_fk{table = 'child', cols = {'pid'},
					ref_table = 'parent', ref_cols = {'id'}}
			end)
		end)
		for _, t in ipairs{
			{'ixd'   , 'ixd has indexes'},
			{'child' , 'child has fks'},
			{'parent', 'parent has ref_fks'},
			{'trig'  , 'trig has triggers'},
			{'gen'   , 'gen has generated cols'},
		} do
			local tbl, msg = t[1], t[2]
			local ok, err = pcall(db.atomic, db, 'w', db.put_records, db,
				tbl, '{}', {{id = 1}})
			assert(not ok, tbl)
			assert(tostring(err):find('put_records: '..msg, 1, true),
				tostring(err))
		end
	end)
end

--float special values round-trip bit-exactly as f32 and f64 values:
--+inf, -inf, NaN, and signed zeros (-0.0 vs +0.0).
function test.float_specials()
	with_db('float_specials', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'a' , mdbx_type = 'f32'},
			{col = 'b' , mdbx_type = 'f64'},
		}, pk = {'id'}})
		local huge = math.huge
		local cases = {
			{1,  huge,  huge},
			{2, -huge, -huge},
			{3,  0/0 ,  0/0 }, --NaN
			{4, -0.0 , -0.0 },
			{5,  0.0 ,  0.0 },
		}
		for _, c in ipairs(cases) do db:insert('t', '{}', {id = c[1], a = c[2], b = c[3]}) end
		local function chk(id, exp)
			local a = num(db:find('t', 'a', id))
			local b = num(db:find('t', 'b', id))
			if exp ~= exp then --NaN: the only value not equal to itself
				assert(a ~= a and b ~= b, 'NaN lost at id '..id)
			elseif exp == 0 then --distinguish -0 from +0 via 1/x (-inf vs +inf)
				assert(a == 0 and b == 0 and 1/a == 1/exp and 1/b == 1/exp,
					'signed zero lost at id '..id)
			else
				assert(a == exp and b == exp, 'value lost at id '..id)
			end
		end
		chk(1, huge); chk(2, -huge); chk(3, 0/0); chk(4, -0.0); chk(5, 0.0)
		db:commit()
	end)
end

--float keys order correctly, including the infinities: cursor walk is ascending
--from -inf to +inf across negatives and positives.
function test.float_key_ordering()
	with_db('float_key_ordering', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'f64', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		local huge = math.huge
		local ks = {huge, -huge, -1.5, 0.0, 1.5, -100, 100}
		for i, k in ipairs(ks) do db:insert('t', '{}', {k = k, v = i}) end
		local got = {}
		local cur = db:cursor('t')
		local k = cur:first()
		while k do add(got, num(k)); k = cur:next() end
		cur:close()
		local exp = {-huge, -100, -1.5, 0, 1.5, 100, huge}
		assert(#got == #exp, #got..' rows')
		for i = 1, #exp do
			assert(got[i] == exp[i], i..': '..tostring(got[i])..' ~= '..tostring(exp[i]))
		end
		db:commit()
	end)
end

--null vs default vs unset: an unset nullable col reads null; an unset col with a
--default reads the default (not null); update can set a col to null and back.
function test.null_vs_default()
	with_db('null_vs_default', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'opt', mdbx_type = 'u32'},                  --nullable, no default
			{col = 'def', mdbx_type = 'u32', default_expr = '7'}, --nullable with default
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1}) --neither opt nor def given
		assert(db:is_null('t', 'opt', 1) == true , 'unset nullable -> null')
		assert(db:is_null('t', 'def', 1) == false, 'unset-with-default -> not null')
		assert(num(db:find('t', 'def', 1)) == 7   , 'default applied')
		db:insert('t', '{}', {id = 2, opt = null, def = 9}) --explicit null / value
		assert(db:is_null('t', 'opt', 2) == true)
		assert(num(db:find('t', 'def', 2)) == 9)
		db:insert('t', '{}', {id = 3, def = null})
		assert(db:is_null('t', 'def', 3) == true, 'explicit null bypasses default')
		--re-encoding an update must not apply a default to an existing null.
		db:update('t', '{}', {id = 3, opt = 1})
		assert(db:is_null('t', 'def', 3) == true)
		local cur = db:cursor't'
		assert(cur:try_find(nil, 3))
		cur:update('opt', 2)
		cur:close()
		assert(db:is_null('t', 'def', 3) == true)
		db:insert('t', '{}', {id = 4, opt = 5})
		assert(db:is_null('t', 'opt', 4) == false and num(db:find('t', 'opt', 4)) == 5)
		db:update('t', '{}', {id = 4, opt = null}) --set to null
		assert(db:is_null('t', 'opt', 4) == true)
		db:update('t', '{}', {id = 4, opt = 8})    --and back
		assert(db:is_null('t', 'opt', 4) == false and num(db:find('t', 'opt', 4)) == 8)
		db:commit()
	end)
end

--atomic() catches row errors and preserves the surrounding transaction.
function test.atomic_row_errors()
	with_db('atomic_row_errors', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'k', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32', not_null = true},
		}, pk = {'k'}})
		db:insert('t', '{}', {k = 1, v = 10})
		local ok, err = try_mutation(db, db.insert, 't', '{}', {k = 1, v = 99})
		assert(not ok)
		check_row_error(err, 'insert', 't', 'already_exists')
		assert(num(db:find('t', 'v', 1)) == 10, 'failed insert must not overwrite')
		local ok2, err2 = try_mutation(db, db.update, 't', '{}', {k = 2, v = 20})
		assert(not ok2)
		check_row_error(err2, 'update', 't', 'not_found')
		local ok3, deleted = try_mutation(db, db.del, 't', 99)
		assert(ok3 and deleted == false)
		assert(db.txn, 'atomic row errors aborted the surrounding transaction')
		db:commit()
	end)
end

--rename a table (with a unique index and an fk) in the very txn it was created
--in: the schema rename machinery (index renames, fk cross-refs) handles a
--current-txn table now that the base rename limitation is lifted.
function test.schema_rename_created_in_same_txn()
	with_db('schema_rename_created_in_same_txn', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'pid'  , mdbx_type = 'u32' , not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'email', is_unique = true})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:rename_table('child', 'kid') --no commit in between
		assert(db:table_exists'kid' and db:table_exists'kid/email'
			and not db:table_exists'child' and not db:table_exists'child/email')
		assert_consistent(db, 'after same-txn rename')
		--enforcement intact through the renamed table
		db:insert('parent', '{}', {id = 1})
		db:insert('kid', '{}', {id = 10, pid = 1, email = 'a@x'})
		assert(try_mutation(db, db.insert, 'kid', '{}', {id = 11, pid = 99, email = 'b@x'}) == false) --fk
		assert(try_mutation(db, db.del, 'parent', 1) == false) --referenced by kid 10
		db:commit()
	end)
end

--rename a plain value column and a pk column: data is reachable by the new names
--(no rewrite), old names are gone, and it persists across reopen.
function test.rename_column_basic()
	local file = test_file('rename_column_basic'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'title', mdbx_type = 'utf8', maxlen = 16},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, title = 'hi'})
		db:rename_column('t', 'title', 'name') --value column
		db:rename_column('t', 'id', 'key')     --pk column
		assert(db:find('t', 'name', 1) == 'hi', 'value by new name')
		assert(not pcall(db.find, db, 't', 'title', 1), 'old name should be gone')
		db:insert('t', '{}', {key = 2, name = 'yo'}) --write by new names
		assert(db:find('t', 'name', 2) == 'yo')
		db:del('t', 1); assert(not db:exists('t', 1))
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'r' --persists
		assert(db:find('t', 'name', 2) == 'yo')
		local _, sch = db:dbi_schema't'
		assert(sch.fields.key and sch.fields.name and not sch.fields.id and not sch.fields.title)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--rename an indexed column: the index table (name embeds the column) is renamed,
--the index data is intact, lookups + uniqueness work by the new name, consistent.
function test.rename_column_indexed()
	local file = test_file('rename_column_indexed'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id'   , mdbx_type = 'u32' , not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16, nozero = true, not_null = true},
			{col = 'age'  , mdbx_type = 'u32' , not_null = true},
		}, pk = {'id'}})
		db:add_index('t', {'email', is_unique = true})
		db:add_index('t', {'age'}) --non-unique
		db:insert('t', '{}', {id = 1, email = 'a@x', age = 30})
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'w' --rename loaded schema definitions
		db:rename_column('t', 'email', 'mail')
		db:rename_column('t', 'age', 'years')
		assert(db:table_exists't/mail' and not db:table_exists't/email')
		assert(db:table_exists't/years' and not db:table_exists't/age')
		assert_consistent(db, 'after rename indexed')
		--unique still enforced on the renamed column
		assert(try_mutation(db, db.insert, 't', '{}', {id = 2, mail = 'a@x', years = 9}) == false)
		--lookup via the renamed index table
		local r = db:must_find('t/mail', '{}', 'a@x')
		assert(num(r.id) == 1, S(r.id))
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'w' --persists + still enforces
		assert_consistent(db, 'reopen')
		assert(try_mutation(db, db.insert, 't', '{}', {id = 3, mail = 'a@x', years = 9}) == false)
		assert(num((db:must_find('t/mail', '{}', 'a@x')).id) == 1)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--rename a child's fk column and a parent's referenced pk column: the fk index is
--renamed, fk.cols/ref_cols follow, and enforcement keeps working, across reopen.
function test.rename_column_fk()
	local file = test_file('rename_column_fk'); cleanup(file)
	local ok, err = xpcall(function()
		local db = mdbx_open(file)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'uid', mdbx_type = 'u32', not_null = true}}, pk = {'uid'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'pid'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'uid'}}
		db:insert('parent', '{}', {uid = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:rename_column('child', 'pid', 'parent_id') --child fk column
		db:rename_column('parent', 'uid', 'user_id')  --parent referenced pk column
		assert(db:table_exists'child/parent_id' and not db:table_exists'child/pid')
		assert_consistent(db, 'after rename fk cols')
		local _, psch = db:dbi_schema'parent'
		local _, csch = db:dbi_schema'child'
		assert(not csch.fks.pid and csch.fks.parent_id)
		assert(not psch.ref_fks['child/pid'] and psch.ref_fks['child/parent_id'])
		assert(csch.fks.parent_id.cols[1] == 'parent_id', S(csch.fks.parent_id.cols))
		assert(csch.fks.parent_id.ref_cols[1] == 'user_id', S(csch.fks.parent_id.ref_cols))
		--enforcement by the new names
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 11, parent_id = 99}) == false) --missing parent
		db:insert('child', '{}', {id = 12, parent_id = 1})                        --ok
		assert(try_mutation(db, db.del, 'parent', 1) == false)                                  --referenced
		db:commit(); db:close()
		db = mdbx_open(file); db:begin'w' --persists + still enforces
		assert_consistent(db, 'reopen')
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 13, parent_id = 99}) == false)
		db:commit(); db:close()
	end, debug.traceback)
	cleanup(file); assert(ok, err)
end

--add_fk validates existing data: a child row referencing a missing parent
--aborts its atomic transaction; fixing the data lets it succeed.
function test.add_fk_rejects_invalid_data()
	with_db('add_fk_rejects_invalid_data', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})   --valid
		db:insert('child', '{}', {id = 11, pid = 99})  --references missing parent
		local fk = {table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		local ok, err = try_schema(db, db.add_fk, fk)
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.message:find('fk', 1, true), tostring(err.message))
		local _, sch = db:dbi_schema'child'
		assert(not (sch.fks and sch.fks['pid']), 'fk must not be added on failure')
		assert(not db:table_exists'child/pid', 'fk index must not be created on failure')
		--fix the offending row -> now it adds, with the enforcement index.
		db:del('child', 11)
		assert(db:add_fk(fk))
		assert(db:table_exists'child/pid')
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 12, pid = 99}) == false) --enforced now
		db:commit()
	end)
end

--add_fk validates the complete definition before creating its enforcement index
--or changing either table's schema graph.
function test.add_fk_validates_definition()
	with_db('add_fk_validates_definition', function(db)
		db:begin'w'
		db:create_table('parent_num', {name = 'parent_num',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('parent_text', {name = 'parent_text',
			fields = {{col = 'code', mdbx_type = 'utf8', maxlen = 8,
				nozero = true, not_null = true}}, pk = {'code'}})
		db:create_table('parent_pair', {name = 'parent_pair', fields = {
			{col = 'a', mdbx_type = 'u32', not_null = true},
			{col = 'b', mdbx_type = 'u32', not_null = true},
		}, pk = {'a', 'b'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id'        , mdbx_type = 'u32' , not_null = true},
			{col = 'pid'       , mdbx_type = 'u32' , not_null = true},
			{col = 'pid_i32'   , mdbx_type = 'i32'},
			{col = 'code'      , mdbx_type = 'utf8', maxlen = 8, nozero = true},
			{col = 'raw_ai'    , mdbx_type = 'utf8', maxlen = 8, nozero = true,
				mdbx_collation = 'utf8_ai_ci'},
			{col = 'short_code', mdbx_type = 'utf8', maxlen = 4, nozero = true},
			{col = 'fixed'     , mdbx_type = 'utf8', maxlen = 8, fixed = true, nozero = true},
			{col = 'zero'      , mdbx_type = 'utf8', maxlen = 8},
		}, pk = {'id'}})

		local function invalid(fk, msg)
			local ok, err = try_schema(db, db.add_fk, fk)
			assert(not ok and iserror(err, 'schema'), tostring(err))
			assert(err.message:find(msg, 1, true), tostring(err))
			local _, child = db:dbi_schema'child'
			assert(not child.fks, 'invalid fk changed child schema')
			for name in db:each_table() do
				assert(not name:starts'child/', 'invalid fk created index: '..name)
			end
			for _, name in ipairs{'parent_num', 'parent_text', 'parent_pair'} do
				local _, parent = db:dbi_schema(name)
				assert(not parent.ref_fks, 'invalid fk changed parent schema')
			end
		end
		local function fk(cols, ref_table, ref_cols, ondelete)
			return {table = 'child', cols = cols,
				ref_table = ref_table, ref_cols = ref_cols, ondelete = ondelete}
		end

		invalid(fk({}, 'parent_num', {'id'}), 'no columns')
		invalid(fk({'pid', 'pid_i32'}, 'parent_num', {'id'}), 'column count mismatch')
		invalid(fk({'pid', 'pid'}, 'parent_pair', {'a', 'b'}), 'duplicate column')
		invalid(fk({'pid'}, 'parent_num', {'nope'}), 'ref column must be pk column')
		invalid(fk({'pid_i32'}, 'parent_num', {'id'}), 'mdbx_type mismatch')
		invalid(fk({'short_code'}, 'parent_text', {'code'}), 'maxlen mismatch')
		invalid(fk({'fixed'}, 'parent_text', {'code'}), 'fixed mismatch')
		invalid(fk({'zero'}, 'parent_text', {'code'}), 'nozero mismatch')
		invalid(fk({'raw_ai'}, 'parent_text', {'code'}), 'mdbx_collation mismatch')
		invalid(fk({'pid'}, 'parent_num', {'id'}, 'restrict'), 'invalid ondelete')
		invalid(fk({'pid'}, 'parent_num', {'id'}, 'set null'),
			'set null column must be nullable')

		assert(db:add_fk{table = 'child', cols = {'code'},
			ref_table = 'parent_text', ref_cols = {'code'}, ondelete = 'set null',
		})
		assert(db:table_exists'child/code')
		db:commit()
	end)
end

--add_fk skips rows with null fk cols (MATCH SIMPLE), so existing nulls don't
--block adding the fk.
function test.add_fk_skips_null()
	with_db('add_fk_skips_null', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32'}, --nullable fk col
		}, pk = {'id'}})
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		db:insert('child', '{}', {id = 11, pid = null}) --null -> skipped by the check
		assert(db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}})
		assert(db:is_null('child', 'pid', 11))
		db:commit()
	end)
end

--MATCH SIMPLE on a composite fk skips validation when any component is null,
--both while adding the fk over existing rows and on later merged-row updates.
function test.composite_fk_match_simple()
	with_db('composite_fk_match_simple', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent', fields = {
			{col = 'a', mdbx_type = 'u32', not_null = true},
			{col = 'b', mdbx_type = 'u32', not_null = true},
		}, pk = {'a', 'b'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'a' , mdbx_type = 'u32'},
			{col = 'b' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:insert('parent', '{}', {a = 1, b = 1})
		db:insert('child', '{}', {id = 10, a = 1, b = 1})
		db:insert('child', '{}', {id = 11, a = null, b = 99})
		db:insert('child', '{}', {id = 12, a = 99, b = null})
		db:insert('child', '{}', {id = 13, a = null, b = null})
		assert(db:add_fk{table = 'child', cols = {'a', 'b'},
			ref_table = 'parent', ref_cols = {'a', 'b'}})

		db:insert('child', '{}', {id = 14, a = null, b = 99})
		db:insert('child', '{}', {id = 15, a = 99, b = null})
		assert(try_mutation(db, db.insert, 'child', '{}', {id = 16, a = 99, b = 99}) == false)
		db:update('child', '{}', {id = 10, a = null})
		db:update('child', '{}', {id = 10, b = 99})
		local ok, err = try_mutation(db, db.update, 'child', '{}', {id = 10, a = 99})
		assert(ok == false and is_row_error(err, 'fk'), ('%s,%s'):format(S(ok), S(err)))
		assert(db:is_null('child', 'a', 10) and num(db:find('child', 'b', 10)) == 99)
		db:commit()
	end)
end

--add_fk takes ownership of its definition table and resolves a transient index
--link, but the persisted FK definition contains only semantic attributes.
function test.add_fk_owns_definition()
	with_db('add_fk_owns_definition', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		local fk = {table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		assert(not fk.index)
		assert(db:add_fk(fk))
		local _, child = db:dbi_schema'child'
		assert(fk.name == 'pid' and fk.index.name == 'child/pid')
		assert(child.fks['pid'] == fk)
		local ok, v, v_sz = db:find_raw('$schema', 'child', #'child')
		assert(ok)
		local stored = string_buffer():set(v, v_sz):decode()
		assert(stored.fks.pid.index == nil)
		db:commit()
	end)
end

--ai_ci values retain their original text while generated index keys fold
--composed/decomposed accents and case, and reject invalid UTF-8.
function test.ai_ci_encoding_edges()
	with_db('ai_ci_encoding_edges', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 16,
				nozero = true, not_null = true, mdbx_collation = 'utf8_ai_ci'},
		}, pk = {'id'}})
		db:add_index('t', {'s'})
		db:insert('t', '{}', {id = 1, s = ''})
		db:insert('t', '{}', {id = 2, s = 'É'})
		db:insert('t', '{}', {id = 3, s = 'é'})
		db:insert('t', '{}', {id = 4, s = 'Straße'})
		assert(db:find('t', 's', 1) == '')
		assert(db:find('t', 's', 2) == 'É')
		assert(db:find('t', 's', 3) == 'é')
		assert(db:find('t', 's', 4) == 'Straße')
		assert(num((db:must_find('t/s', '{}', 'STRASSE')).id) == 4)

		local ok, err = try_mutation(db, db.find,
			't/s', '{}', string.char(0xff))
		assert(not ok and iserror(err, 'field'), tostring(err))

		db:create_table('short', {name = 'short', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 2,
				nozero = true, not_null = true, mdbx_collation = 'utf8_ai_ci'},
		}, pk = {'id'}})
		db:add_index('short', {'s'})
		db:insert('short', '{}', {id = 1, s = 'É'})
		assert(num((db:must_find('short/s', '{}', 'E')).id) == 1)
		ok, err = try_mutation(db, db.insert, 'short', '{}', {id = 2, s = 'abc'})
		assert(not ok and iserror(err, 'field'),
			'maxlen was checked after folding instead of on input')

		ok, err = pcall(function()
			db:create_table('key', {name = 'key', fields = {
				{col = 's' , mdbx_type = 'utf8', maxlen = 16,
					nozero = true, not_null = true, mdbx_collation = 'utf8_ai_ci'},
				{col = 'id', mdbx_type = 'u32', not_null = true},
			}, pk = {'s'}})
		end)
		assert(not ok)
		assert(tostring(err):find('key col cannot have mdbx_collation', 1, true),
			tostring(err))
		db:commit()
	end)
end

--encode_ai_ci retries decomposition when the first sizing result consumes the
--whole UTF-32 buffer, leaving the spare byte required by utf8proc_reencode().
function test.ai_ci_decompose_retry()
	with_db('ai_ci_decompose_retry', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 16,
				nozero = true, not_null = true, mdbx_collation = 'utf8_ai_ci'},
		}, pk = {'id'}})
		db:add_index('t', {'s'})
		local _, schema = db:dbi_schema't/s'
		local real_decompose = utf8_decompose
		local calls = 0
		utf8_decompose = function(s, len, out, cap, opt)
			calls = calls + 1
			if calls == 1 then return cap end
			return real_decompose(s, len, out, cap, opt)
		end
		local buf = new'u8[16]'
		local ok, len = pcall(schema.fields.s.encode, db, 'insert', buf, 'É')
		utf8_decompose = real_decompose
		assert(ok, len)
		assert(calls == 2 and len == 1 and str(buf, len) == 'e')
		db:abort()
	end)
end

--the 2x physical-capacity factor must remain valid for the utf8proc Unicode
--data linked into this build.
function test.ai_ci_max_expansion_factor()
	local C = ffi.load'utf8proc'
	local inp = new'u8[4]'
	local out = new'i32[256]'
	local opt = bor(UTF8_DECOMPOSE, UTF8_CASEFOLD, UTF8_STRIPMARK)
	local reaches_limit
	for cp = 0, 0x10ffff do
		if C.utf8proc_codepoint_valid(cp) then
			local inp_len = num(utf8_encode_char(cp, inp))
			local n = num(utf8_decompose(inp, inp_len, out, 256, opt))
			assertf(n >= 0 and n < 256, 'U+%04X: decompose returned %d', cp, n)
			local out_len = num(utf8_reencode(out, n, UTF8_COMPOSE))
			assertf(out_len <= inp_len * 2,
				'U+%04X: ai_ci expansion %d -> %d exceeds 2x',
				cp, inp_len, out_len)
			if out_len == inp_len * 2 then reaches_limit = true end
		end
	end
	assert(reaches_limit, 'ai_ci expansion scan did not exercise the 2x limit')
end

--maxlen limits input bytes; values retain their original text while generated
--index keys have 2x capacity for the worst-case folded form.
function test.ai_ci_folded_maxlen()
	with_db_reopen('ai_ci_folded_maxlen', function(db)
		db:begin'w'
		db:create_table('val', {name = 'val', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 's' , mdbx_type = 'utf8', maxlen = 2,
				nozero = true, not_null = true, mdbx_collation = 'utf8_ai_ci'},
			{col = 'n' , mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('val', {'s', is_unique = true})
		db:insert('val', '{}', {id = 1, s = 'և', n = 1})
		db:update('val', '{id n}', {id = 1, n = 2})
		local s = db:find('val', 's', 1)
		assert(s == 'և' and #s == 2, ('%q (%d)'):format(s, #s))
		assert(mdbx_collate_value(s, true) == 'եւ')
		assert(mdbx_collate_value('각', true) == '각') --NFC recomposes Hangul.
		assert(num(db:find('val', 'n', 1)) == 2)
		assert(num((db:must_find('val/s', '{}', 'և')).id) == 1)
		local ok, err = try_mutation(db, db.find, 'val/s', '{}', 'abc')
		assert(not ok and iserror(err, 'field'), tostring(err))
		db:commit()
	end, function(db)
		db:begin'r'
		local s = db:find('val', 's', 1)
		assert(s == 'և' and #s == 2, ('%q (%d)'):format(s, #s))
		assert(num(db:find('val', 'n', 1)) == 2)
		assert(num((db:must_find('val/s', '{}', 'և')).id) == 1)
		db:commit()
	end)
end

--compiled field codecs must use the Db passed at runtime: a reusable paper
--schema must not retain the first database on which it was compiled.
function test.schema_codec_uses_runtime_db()
	local file1 = test_file('schema_codec_uses_runtime_db_1')
	local file2 = test_file('schema_codec_uses_runtime_db_2')
	cleanup(file1)
	cleanup(file2)
	local schema = {name = 't', fields = {
		{col = 'id', mdbx_type = 'u32', not_null = true},
		{col = 's' , mdbx_type = 'utf8', maxlen = 2},
	}, pk = {'id'}}
	local db1, db2
	local ok, err = xpcall(function()
		db1 = mdbx_open(file1)
		db1:begin'w'
		db1:create_table('t', schema)
		db1:commit()
		db1:close()

		db2 = mdbx_open(file2)
		db2:begin'w'
		db2:create_table('t', schema)
		local write_ok, write_err = pcall(db2.insert, db2, 't', '{}',
			{id = 1, s = 'abc'})
		assert(not write_ok and iserror(write_err, 'field'), tostring(write_err))
		assert(write_err.target == db2, 'codec retained the first database')
		assert(db2.txn == nil, 'field failure did not abort the transaction')
		db2:close()
	end, debug.traceback)
	if db1 and db1.env then db1:close() end
	if db2 and db2.env then db2:close() end
	cleanup(file1)
	cleanup(file2)
	assert(ok, err)
end

--DDL must mutate schemas reloaded from $schema, not caller-owned paper schemas,
--both for tables created in this transaction and existing tables opened after
--another create has made the metadata map transaction-local.
function test.ddl_does_not_mutate_paper_schema()
	local file = test_file('ddl_does_not_mutate_paper_schema')
	cleanup(file)
	local db
	local ok, err = xpcall(function()
		db = mdbx_open(file)
		db:begin'w'
		db:create_table('existing', {name = 'existing', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:commit()
		db:close()

		db = mdbx_open(file)
		local new_schema = {name = 'new', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}}
		local existing_schema = {name = 'existing', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}}
		local new_v = new_schema.fields[2]
		local existing_v = existing_schema.fields[2]
		db.schema = {tables = {existing = existing_schema}}

		db:begin'w'
		db:create_table('new', new_schema)
		db:dbi_schema'existing'
		db:without_schema(function()
			db:rename_column('new', 'v', 'new_v')
			db:rename_column('existing', 'v', 'existing_v')
		end)
		assert(new_v.col == 'v' and existing_v.col == 'v',
			fmt('new=%s existing=%s', new_v.col, existing_v.col))
		db:abort()
		db:close()
	end, debug.traceback)
	if db and db.env then db:close() end
	cleanup(file)
	assert(ok, err)
end

--if without_schema() aborts after DDL changed the temporary live schema, the
--saved live_schema table must be invalidated before it is restored.
function test.without_schema_abort_invalidates_saved_cache()
	with_db('without_schema_abort_invalidates_saved_cache', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:commit()

		db.schema = mdbx_schema()
		db:begin'w'
		local _, before = db:dbi_schema't'
		assert(before.fields.v and not before.fields.v2)
		db:without_schema(function()
			db:rename_column('t', 'v', 'v2')
			db:abort()
		end)
		assert(db.txn == nil)

		db:begin'w'
		local _, after = db:dbi_schema't'
		assert(after.fields.v and not after.fields.v2)
		db:commit()
	end)
end

--an index is a public table: after reopen it must be loadable directly, before
--its value table has populated the index's transient val_schema reference.
function test.direct_index_open_after_reopen()
	with_db_reopen('direct_index_open_after_reopen', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('t', {'v'})
		db:insert('t', '{}', {id = 1, v = 10})
		db:commit()
	end, function(db)
		db:begin'r'
		local cur = db:cursor('t/v')
		local r = cur:first('{}')
		assert(num(r.id) == 1)
		cur:close()
		assert(not db:table_exists'missing')
		db:commit()
	end)
end

--building an fk index randomly decodes two variable-size child-pk fields through
--the same scratch buffer, including a descending field, plus one value field.
function test.mixed_index_descending_pk_decode()
	with_db('mixed_index_descending_pk_decode', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent', fields = {
			{col = 'a', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			{col = 'c', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			{col = 'b', mdbx_type = 'u32', not_null = true},
		}, pk = {'a', 'c', 'b'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'x', mdbx_type = 'u32', not_null = true},
			{col = 'a', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			{col = 'c', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			{col = 'b', mdbx_type = 'u32', not_null = true},
		}, pk = {'x', 'a', 'c', desc = {false, true, false}}})
		db:insert('parent', '{}', {a = 'aa', c = 'cc', b = 1})
		db:insert('parent', '{}', {a = 'bb', c = 'dd', b = 2})
		db:insert('child', '{}', {x = 10, a = 'aa', c = 'cc', b = 1})
		db:insert('child', '{}', {x = 20, a = 'bb', c = 'dd', b = 2})
		db:add_fk{table = 'child', cols = {'a', 'c', 'b'},
			ref_table = 'parent', ref_cols = {'a', 'c', 'b'}, ondelete = 'cascade'}

		local r = db:must_find('child/a,c,b', '{}', 'aa', 'cc', 1)
		assert(num(r.x) == 10 and r.a == 'aa' and r.c == 'cc' and num(r.b) == 1)
		r = db:must_find('child/a,c,b', '{}', 'bb', 'dd', 2)
		assert(num(r.x) == 20 and r.a == 'bb' and r.c == 'dd' and num(r.b) == 2)
		db:del('parent', 'aa', 'cc', 1)
		assert(not db:exists('child', 10, 'aa', 'cc'))
		assert(db:exists('child', 20, 'bb', 'dd'))
		db:commit()
	end)
end

--new-row upsert is a full write: an omitted fk column takes its default for both
--storage and FK validation.
function test.fk_default_full_write_operations()
	with_db('fk_default_full_write_operations', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', default_expr = '7'},
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 8})
		db:insert('child', '{}', {id = 1, pid = 8})

		local ok, err = try_mutation(db, db.upsert, 'child', '{}', {id = 2})
		assert(not ok and not db:exists('child', 2))
		assert(is_row_error(err, 'fk'), tostring(err))

		db:insert('parent', '{}', {id = 7})
		db:upsert('child', '{}', {id = 2})
		assert(num(db:find('child', 'pid', 1)) == 8)
		assert(num(db:find('child', 'pid', 2)) == 7)
		db:commit()
	end)
end

--a real libmdbx commit failure must discard transaction-local DBIs/schema,
--abort all transaction levels, and clear a failed top-level txn.
function test.txn_commit_failure_discards_local_state()
	with_db('txn_commit_failure_discards_local_state', function(db)
		db:begin'w'
		db:create_table('keep', {name = 'keep',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:commit()

		db:begin'w'
		db:insert('keep', '{}', {id = 1})
		db:begin'w'
		db:create_table('temp', {name = 'temp', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('temp', {'v'})
		assert(mdbx.mdbx_txn_break(db.txn) == 0)
		assert(not pcall(db.commit, db))
		assert(db.txn == nil)
		db:begin'w'
		assert(not db:table_exists'temp' and not db:table_exists'temp/v')
		db:insert('keep', '{}', {id = 2})
		db:commit()

		db:begin'w'
		db:create_table('temp2', {name = 'temp2',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		assert(mdbx.mdbx_txn_break(db.txn) == 0)
		assert(not pcall(db.commit, db))
		assert(db.txn == nil)

		db:begin'r'
		assert(not db:exists('keep', 1) and db:exists('keep', 2))
		assert(not db:table_exists'temp' and not db:table_exists'temp/v')
		assert(not db:table_exists'temp2')
		assert_consistent(db)
		db:commit()
	end)
end

--a failed unique-index build must restore the outer txn and leave no schema
--state behind.
function test.index_build_failure_state()
	with_db('index_build_failure_state', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id'   , mdbx_type = 'u32', not_null = true},
			{col = 'cat'  , mdbx_type = 'u32', not_null = true},
			{col = 'email', mdbx_type = 'utf8', maxlen = 16,
				nozero = true, not_null = true},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, cat = 1, email = 'same'})
		db:insert('t', '{}', {id = 2, cat = 2, email = 'same'})
		local outer_txn = db.txn
		local ix_u = 't/email'
		local ok, err = try_schema(db, db.add_index,
			't', {'email', is_unique = true})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.message == 'duplicate_key', tostring(err.message))
		assert(db.txn == outer_txn, 'failed atomic index build changed the outer txn')
		local _, schema = db:dbi_schema't'
		assert(not db:table_exists(ix_u))
		assert(not (schema.ixs and schema.ixs[ix_u]))
		assert(not schema.indexes)

		db:del('t', 2)
		local _, _, ix_n = db:add_index('t', {'cat'})
		assert(db:add_index('t', {'email', is_unique = true}))
		db:drop_index(ix_u)
		assert(db:table_exists(ix_n))

		local begins = 0
		local real_begin = db.begin
		db.begin = function(self, ...)
			begins = begins + 1
			return real_begin(self, ...)
		end
		db:insert('t', '{}', {id = 3, cat = 3, email = 'other'})
		db.begin = nil
		assert(begins == 0, begins)
		db:commit()
	end)
end

--every explicit write-column form must reject names outside the table schema;
--silently ignoring a typo turns a malformed write into a different valid write.
function test.unknown_write_columns_rejected()
	with_db('unknown_write_columns_rejected', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, v = 10})
		local accepted = {}
		local function rejected(name, f)
			if pcall(f) then add(accepted, name) end
		end
		rejected('scalar insert', function()
			db:insert('t', 'id typo', 2, 20)
		end)
		rejected('named insert', function()
			db:insert('t', '{}', {id = 3, typo = 30})
		end)
		rejected('update', function()
			db:update('t', 'id typo', 1, 40)
		end)
		local cur = db:cursor('t', 'w')
		assert(cur:first())
		rejected('cursor update', function()
			assert(cur:update('typo', 50))
		end)
		cur:close()
		rejected('put_records', function()
			db:put_records('t', '[id typo]', {{4, 60}})
		end)
		assert(#accepted == 0, 'accepted unknown columns: '..cat(accepted, ', '))
		db:commit()
	end)
end

function test.unknown_read_columns_rejected()
	with_db('unknown_read_columns_rejected', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, v = 10})
		assert(not pcall(db.find, db, 't', 'typo', 1))
		local cur = db:cursor't'
		assert(cur:first())
		assert(not pcall(cur.current, cur, 'typo'))
		cur:close()
		db:commit()
	end)
end

--an ordered child-column list identifies one fk, regardless of parent/action.
function test.duplicate_fk_columns_rejected()
	with_db('duplicate_fk_columns_rejected', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		local ok, err = try_schema(db, db.add_fk, {
			table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}, ondelete = 'cascade'}
		)
		assert(not ok and err.message == 'fk already exists: pid', tostring(err))
		local _, schema = db:dbi_schema'child'
		assert(schema.fks['pid'].index.name == 'child/pid')
		assert(#schema.indexes == 1)

		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1})
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		db:drop_fk('child', 'pid')
		assert(not db:table_exists'child/pid')
		assert(try_mutation(db, db.del, 'parent', 1))
		assert(db:exists('child', 10))
		assert_consistent(db)
		db:commit()
	end)
end

--renaming a self-referencing table must update both sides of the fk and keep
--its cascade path and supporting index usable.
function test.self_referencing_fk_rename()
	with_db('self_referencing_fk_rename', function(db)
		db:begin'w'
		db:create_table('node', {name = 'node', fields = {
			{col = 'id'       , mdbx_type = 'u32', not_null = true},
			{col = 'parent_id', mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:add_fk{table = 'node', cols = {'parent_id'},
			ref_table = 'node', ref_cols = {'id'}, ondelete = 'cascade'}
		db:insert('node', '{}', {id = 1, parent_id = null})
		db:insert('node', '{}', {id = 2, parent_id = 1})
		db:rename_column('node', 'parent_id', 'owner_id')
		db:rename_table('node', 'item')

		local _, schema = db:dbi_schema'item'
		local fk = schema.fks.owner_id
		assert(fk.table == 'item' and fk.ref_table == 'item')
		assert(fk.index.name == 'item/owner_id')
		assert(schema.ref_fks['item/owner_id'])
		assert(db:table_exists'item/owner_id')
		db:del('item', 1)
		assert(not db:exists('item', 1) and not db:exists('item', 2))
		assert_consistent(db)
		db:commit()
	end)
end

--dropping a self-referencing table must not try to reopen the table after its
--DBI has already been dropped while untangling its own reverse reference.
function test.self_referencing_table_drop()
	with_db('self_referencing_table_drop', function(db)
		db:begin'w'
		db:create_table('node', {name = 'node', fields = {
			{col = 'id'       , mdbx_type = 'u32', not_null = true},
			{col = 'parent_id', mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:add_fk{table = 'node', cols = {'parent_id'},
			ref_table = 'node', ref_cols = {'id'}, ondelete = 'cascade'}
		db:commit()
		db:begin'w'
		db:rename_table('node', 'item')
		db:commit()
		db:begin'w'
		db:drop_table'item'
		assert(not db:table_exists'item')
		assert(not db:table_exists'item/parent_id')
		assert_consistent(db)
		db:commit()
	end)
end

--column rename targets must obey the same field-name grammar as initial schema
--layout; aborting each rejected rename must leave the cached schema unchanged.
function test.rename_column_validates_new_name()
	with_db('rename_column_validates_new_name', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:commit()

		local accepted = {}
		for _, new_col in ipairs{'', 'Bad', 'bad-name'} do
			db:begin'w'
			local ok, err = catch('schema', db.rename_column, db, 't', 'v', new_col)
			if ok then
				add(accepted, new_col)
			else
				assert(iserror(err, 'schema'), tostring(err))
			end
			assert(db.txn == nil, 'failed rename did not abort the transaction')
			db:begin'r'
			local _, schema = db:dbi_schema't'
			assert(schema.fields.v and not schema.fields[new_col])
			db:commit()
		end
		assert(#accepted == 0, 'accepted invalid names: '..cat(accepted, ', '))
	end)
end

--if a later index rename collides, aborting the DDL transaction must restore
--all earlier index renames, schema names, and index data.
function test.rename_column_failure_rolls_back()
	with_db('rename_column_failure_rolls_back', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'a' , mdbx_type = 'u32', not_null = true},
			{col = 'b' , mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('t', {'a'})
		db:add_index('t', {'a', 'b'})
		db:insert('t', '{}', {id = 1, a = 10, b = 20})
		db:commit()

		db:begin'w'
		db:create_table_raw't/x,b'
		local ok, err = catch('schema', db.rename_column, db, 't', 'a', 'x')
		assert(not ok, 'rename unexpectedly bypassed the index-name collision')
		assert(iserror(err, 'schema'), tostring(err))
		assert(db.txn == nil, 'failed rename did not abort the transaction')

		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.a and not schema.fields.x)
		assert(db:table_exists't/a' and db:table_exists't/a,b')
		assert(not db:table_exists't/x' and not db:table_exists't/x,b')
		assert(num((db:must_find('t/a', '{}', 10)).id) == 1)
		assert(num((db:must_find('t/a,b', '{}', 10, 20)).id) == 1)
		assert_consistent(db)
		db:commit()
	end)
end

--value-only restructuring rewrites records in place: explicit nulls remain
--null instead of taking a changed default, while added columns take defaults.
function test.alter_table_values_in_place()
	with_db_reopen('alter_table_values_in_place', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32', default_expr = '7'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, v = null})
		db:insert('t', '{}', {id = 2})
		local dbi = db:dbi_raw't'
		db:alter_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32', default_expr = '9'},
			{col = 'x' , mdbx_type = 'u32', default_expr = '5'},
		}, pk = {'id'}})
		assert(db:dbi_raw't' == dbi, 'value-only alter replaced the DBI')
		assert(db:is_null('t', 'v', 1) == true)
		assert(num(db:find('t', 'v', 2)) == 7)
		assert(num(db:find('t', 'x', 1)) == 5)
		assert(num(db:find('t', 'x', 2)) == 5)
		db:commit()
	end, function(db)
		db:begin'r'
		assert(db:is_null('t', 'v', 1) == true)
		assert(num(db:find('t', 'v', 2)) == 7)
		assert(num(db:find('t', 'x', 1)) == 5)
		db:commit()
	end)
end

--a false bool is a value, not an empty col, so it survives the decode and
--re-encode that an alter does on every row.
function test.alter_table_keeps_false_bool()
	with_db('alter_table_keeps_false_bool', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32' , not_null = true},
			{col = 'a' , mdbx_type = 'bool', not_null = true},
			{col = 'b' , mdbx_type = 'bool'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, a = false, b = false})
		db:insert('t', '{}', {id = 2, a = true})
		db:alter_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32' , not_null = true},
			{col = 'a' , mdbx_type = 'bool', not_null = true},
			{col = 'b' , mdbx_type = 'bool'},
			{col = 'c' , mdbx_type = 'u32' , default_expr = '5'},
		}, pk = {'id'}})
		assert(db:find('t', 'a', 1) == false)
		assert(db:find('t', 'b', 1) == false)
		assert(db:find('t', 'a', 2) == true)
		assert(db:is_null('t', 'b', 2) == true)
		assert(num(db:find('t', 'c', 1)) == 5)
		db:commit()
	end)
end

--changing the PK encoding rewrites through a temporary DBI and preserves the
--table sequence, so autoincrement continues after the existing rows.
function test.alter_table_rewrites_keys()
	with_db_reopen('alter_table_rewrites_keys', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u16', not_null = true,
				auto_increment = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		local id0 = num(db:insert('t', '{}', {v = 10}))
		local id1 = num(db:insert('t', '{}', {v = 20}))
		db:alter_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true,
				auto_increment = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		assert(num(db:find('t', 'v', id0)) == 10)
		assert(num(db:find('t', 'v', id1)) == 20)
		local id2 = num(db:insert('t', '{}', {v = 30}))
		assert(id2 == id1 + 1, ('%d,%d'):format(id1, id2))
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.id.mdbx_type == 'u32')
		assert(num(db:find('t', 'v', 1)) == 10)
		assert(num(db:find('t', 'v', 2)) == 20)
		assert(num(db:find('t', 'v', 3)) == 30)
		db:commit()
	end)
end

--surviving user and FK indexes keep their physical data but get fresh runtime
--schemas that decode the altered base-table value layout.
function test.alter_table_rebinds_indexes()
	with_db('alter_table_rebinds_indexes', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
			{col = 'tag', mdbx_type = 'u32', not_null = true},
			{col = 'v'  , mdbx_type = 'u32'},
		}, pk = {'id'}})
		local _, _, ix = db:add_index('child', {'tag'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1})
		db:insert('child', '{}', {id = 10, pid = 1, tag = 3, v = 20})

		db:alter_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
			{col = 'tag', mdbx_type = 'u32', not_null = true},
			{col = 'v'  , mdbx_type = 'u32'},
			{col = 'x'  , mdbx_type = 'u32', default_expr = '7'},
		}, pk = {'id'}})

		db:update('child', '{v}', {id = 10, v = 30})
		local row = db:must_find(ix, '{}', 3)
		assert(num(row.v) == 30 and num(row.x) == 7)
		db:insert('child', '{}', {id = 11, pid = 1, tag = 4, v = 40})
		assert(num((db:must_find(ix, '{}', 4)).x) == 7)
		assert(try_mutation(db, db.insert, 'child', '{}',
			{id = 12, pid = 99, tag = 5}) == false)
		assert(try_mutation(db, db.del, 'parent', 1) == false)
		assert_consistent(db)
		db:commit()
	end)
end

--alter_table is only the base-table primitive: dependencies whose encoding is
--affected must be removed by the schema-diff executor before calling it.
function test.alter_table_refuses_dependencies()
	with_db('alter_table_refuses_dependencies', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
			{col = 'tag', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_index('child', {'tag'})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}

		local function refused(tab, schema, col)
			local ok, err = try_schema(db, db.alter_table, tab, schema)
			assert(not ok and iserror(err, 'schema'), tostring(err))
			assert(err.event == 't_alter' and err.table == tab, tostring(err))
			assert(err.col == col, tostring(err.col))
		end

		refused('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
			{col = 'tag', mdbx_type = 'u16', not_null = true},
		}, pk = {'id'}}, 'tag')
		refused('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u16', not_null = true},
			{col = 'tag', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}}, 'pid')
		refused('parent', {name = 'parent', fields = {
			{col = 'id', mdbx_type = 'u16', not_null = true},
		}, pk = {'id'}}, 'id')
		db:commit()
	end)
end

--a converted-key collision aborts the alter transaction and leaves the old
--table, schema, and rows intact.
function test.alter_table_key_collision_rolls_back()
	with_db('alter_table_key_collision_rolls_back', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'f64', not_null = true},
			{col = 'v' , mdbx_type = 'u32'},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1.2, v = 12})
		db:insert('t', '{}', {id = 1.8, v = 18})

		local ok, err = try_schema(db, db.alter_table, 't', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'u32'},
			},
			pk = {'id'},
		})
		assert(not ok and iserror(err, 'schema'), tostring(err))
		assert(err.event == 't_alter' and err.table == 't', tostring(err))
		local _, schema = db:dbi_schema't'
		assert(schema.fields.id.mdbx_type == 'f64')
		assert(num(db:find('t', 'v', 1.2)) == 12)
		assert(num(db:find('t', 'v', 1.8)) == 18)
		for name in db:each_table() do
			assert(not name:starts'$alter/', name)
		end
		db:commit()
	end)
end

--each_current_dup starts from the cursor's current key position, covering both
--the fixedsize (DUPFIXED/u32 pk) and non-fixedsize (variable-length pk) paths.
function test.each_current_dup()
	with_db('each_current_dup', function(db)
		db:begin'w'

		--fixedsize path: u32 pk -> DUPFIXED dup values in the index
		db:create_table('t', {name = 't', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'cat', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('t', {'cat'})
		db:insert('t', '{}', {id = 1, cat = 'a'})
		db:insert('t', '{}', {id = 2, cat = 'b'})
		db:insert('t', '{}', {id = 3, cat = 'a'})
		db:insert('t', '{}', {id = 4, cat = 'b'})
		db:insert('t', '{}', {id = 5, cat = 'a'})

		local function ids_at(cur, key)
			assert(cur:try_find(nil, key))
			local t = {}
			for _, r in cur:each_current_dup('{}') do add(t, num(r.id)) end
			sort(t); return t
		end
		local cur = db:cursor('t/cat')
		assert(valeq(ids_at(cur, 'a'), {1, 3, 5}), 'fixedsize: cat=a')
		assert(valeq(ids_at(cur, 'b'), {2, 4}), 'fixedsize: cat=b')
		cur:close()

		--non-fixedsize path: utf8 pk -> variable-length dup values in the index
		db:create_table('u', {name = 'u', fields = {
			{col = 'id' , mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
			{col = 'cat', mdbx_type = 'utf8', maxlen = 8, nozero = true, not_null = true},
		}, pk = {'id'}})
		db:add_index('u', {'cat'})
		db:insert('u', '{}', {id = 'aa', cat = 'x'})
		db:insert('u', '{}', {id = 'bb', cat = 'y'})
		db:insert('u', '{}', {id = 'cc', cat = 'x'})

		local function sids_at(cur, key)
			assert(cur:try_find(nil, key))
			local t = {}
			for _, r in cur:each_current_dup('{}') do add(t, r.id) end
			sort(t); return t
		end
		cur = db:cursor('u/cat')
		assert(valeq(sids_at(cur, 'x'), {'aa', 'cc'}), 'non-fixedsize: cat=x')
		assert(valeq(sids_at(cur, 'y'), {'bb'}), 'non-fixedsize: cat=y')
		cur:close()
		db:commit()
	end)
end

-- triggers ------------------------------------------------------------------

--create a paper schema table with the given triggers. the table is created in
--a committed atomic (so _wtxn_end clears live_schema['t']). db.schema is set
--so the next dbi_schema() picks up the paper schema (with triggers) as the
--live schema, not the stored schema. this exercises the real paper-schema path:
--stored-schema tables (create_table without a paper schema) cannot use triggers.
local function trigger_table(db, triggers)
	local spec = {
		name = 't',
		fields = {
			{col = 'id',  mdbx_type = 'u32',  not_null = true},
			{col = 'val', mdbx_type = 'utf8', maxlen = 16},
		},
		pk = {'id'},
		triggers = triggers,
	}
	local sc = mdbx_schema()
	sc.tables['t'] = spec
	db.schema = sc
	--without_schema hides db.schema from touch_schema's assertion, clears
	--live_schema['t'] on return; next dbi_schema() loads the paper schema.
	db:atomic('w', function()
		db:without_schema(function() db:create_table('t', spec) end)
	end)
end

--all six events fire; before_insert and before_update can mutate NEW and the
--stored value reflects the mutation; after fires with the final stored values.
function test.triggers_events()
	with_db('triggers_events', function(db)
		local log = {}
		trigger_table(db, {
			before_insert = {function(db, new)
				log[#log+1] = {'bi', new.val}
				new.val = new.val and new.val:upper()
			end},
			after_insert = {function(db, new)
				log[#log+1] = {'ai', new.val}
			end},
			before_update = {function(db, old, new)
				log[#log+1] = {'bu', old.val, new.val}
				new.val = new.val and new.val:upper()
			end},
			after_update = {function(db, old, new)
				log[#log+1] = {'au', old.val, new.val}
			end},
			before_delete = {function(db, old)
				log[#log+1] = {'bd', old.val}
			end},
			after_delete = {function(db, old)
				log[#log+1] = {'ad', old.val}
			end},
		})
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'hello'})
		db:update('t', '{}', {id = 1, val = 'world'})
		db:del('t', 1)
		assert(log[1][1] == 'bi' and log[1][2] == 'hello', log[1][2])
		assert(log[2][1] == 'ai' and log[2][2] == 'HELLO', log[2][2]) --sees mutation
		assert(log[3][1] == 'bu' and log[3][2] == 'HELLO' and log[3][3] == 'world')
		assert(log[4][1] == 'au' and log[4][2] == 'HELLO' and log[4][3] == 'WORLD')
		assert(log[5][1] == 'bd' and log[5][2] == 'WORLD')
		assert(log[6][1] == 'ad' and log[6][2] == 'WORLD')
		db:commit()
	end)
end

--Complete rows passed through triggers and gen_fns preserve SQL NULL, even
--when the column has a default and the row is re-encoded.
function test.mutation_rows_preserve_null()
	with_db('mutation_rows_preserve_null', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v', mdbx_type = 'u32', default_expr = '7'},
				{col = 'n', mdbx_type = 'u32'},
				{col = 'copy', mdbx_type = 'u32', gen_fn = function(new, db)
					assert(new.v == null)
					return new.n
				end},
			},
			pk = {'id'},
			triggers = {
				before_insert = {function(db, new)
					assert(new.v == null)
				end},
				before_update = {function(db, old, new)
					assert(old.v == null and new.v == null)
				end},
			},
		}
		local sc = mdbx_schema()
		sc.tables.t = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, v = null, n = 1})
			assert(db:is_null('t', 'v', 1))
			db:update('t', '{}', {id = 1, n = 2})
			assert(db:is_null('t', 'v', 1))
			assert(num(db:find('t', 'copy', 1)) == 2)
		end)
	end)
end

--multiple triggers per event fire in declaration order.
function test.triggers_order()
	with_db('triggers_order', function(db)
		local log = {}
		trigger_table(db, {
			after_insert = {
				function(db, new) log[#log+1] = 1 end,
				function(db, new) log[#log+1] = 2 end,
				function(db, new) log[#log+1] = 3 end,
			},
		})
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'x'})
		assert(log[1] == 1 and log[2] == 2 and log[3] == 3, cat(imap(log, tostring), ','))
		db:commit()
	end)
end

--before trigger raise: write never happens.
--after trigger raise: write happens inside the txn but rolls back.
--after the first test, live_schema['t'] IS the paper schema; switching triggers
--is done by updating db.schema.tables['t'].triggers (same object).
function test.triggers_raise_aborts()
	with_db('triggers_raise_aborts', function(db)
		trigger_table(db, {
			before_insert = {function(db, new) error('before blocked') end},
		})
		local ok, err = pcall(db.atomic, db, 'w', function()
			db:insert('t', '{}', {id = 1, val = 'x'})
		end)
		assert(not ok and tostring(err):find('before blocked', 1, true), tostring(err))
		db:atomic('r', function() assert(not db:exists('t', 1)) end)
		db.schema.tables['t'].triggers = {
			after_insert = {function(db, new) error('after blocked') end},
		}
		ok, err = pcall(db.atomic, db, 'w', function()
			db:insert('t', '{}', {id = 2, val = 'y'})
		end)
		assert(not ok and tostring(err):find('after blocked', 1, true), tostring(err))
		db:atomic('r', function() assert(not db:exists('t', 2)) end)
	end)
end

--after triggers receive a live db handle and can issue writes in the same txn.
function test.triggers_after_db_write()
	with_db('triggers_after_db_write', function(db)
		local nlog = 0
		trigger_table(db, {
			after_insert = {function(db, new)
				nlog = nlog + 1
				db:insert('log', '{}', {id = nlog, msg = new.val})
			end},
			after_delete = {function(db, old)
				nlog = nlog + 1
				db:insert('log', '{}', {id = nlog, msg = 'del:'..tostring(old.val)})
			end},
		})
		db:atomic('w', function()
			db:create_table('log', {
				name = 'log',
				fields = {
					{col = 'id',  mdbx_type = 'u32',  not_null = true},
					{col = 'msg', mdbx_type = 'utf8', maxlen = 32},
				},
				pk = {'id'},
			})
		end)
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a'})
		db:insert('t', '{}', {id = 2, val = 'b'})
		db:del('t', 1)
		assert(db:find('log', 'msg', 1) == 'a')
		assert(db:find('log', 'msg', 2) == 'b')
		assert(db:find('log', 'msg', 3) == 'del:a')
		db:commit()
	end)
end

--recursive after-trigger writes are stopped at max_trigger_depth; txn rolls back.
function test.triggers_depth_limit()
	with_db('triggers_depth_limit', function(db)
		trigger_table(db, {
			after_insert = {function(db, new)
				db:insert('t', '{}', {id = num(new.id) + 1, val = 'r'})
			end},
		})
		local ok, err = pcall(db.atomic, db, 'w', function()
			db:insert('t', '{}', {id = 1, val = 'start'})
		end)
		assert(not ok and tostring(err):find('max depth', 1, true), tostring(err))
		db:atomic('r', function() assert(not db:exists('t', 1)) end)
	end)
end

--before/after_update trigger fires correctly via cursor update.
function test.triggers_cursor_update()
	with_db('triggers_cursor_update', function(db)
		local log = {}
		trigger_table(db, {
			before_update = {function(db, old, new)
				log[#log+1] = {'before', old.val, new.val}
			end},
			after_update = {function(db, old, new)
				log[#log+1] = {'after', old.val, new.val}
			end},
		})
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a'})
		local cur = db:cursor('t')
		assert(cur:try_find(nil, 1))
		cur:update('val', 'b')
		cur:close()
		assert(#log == 2, #log)
		assert(log[1][1] == 'before' and log[1][2] == 'a' and log[1][3] == 'b')
		assert(log[2][1] == 'after'  and log[2][2] == 'a' and log[2][3] == 'b')
		assert(db:find('t', 'val', 1) == 'b')
		db:commit()
	end)
end

--a trigger that writes to another table reenters the write path. the outer
--op's key and old value must survive that, so a cursor update must still
--write its own row.
function test.trigger_nested_write_keeps_cur_update_key()
	with_db('trigger_nested_write_keeps_cur_update_key', function(db)
		local sc = mdbx_schema()
		sc.tables['u'] = {
			name = 'u',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		}
		sc.tables['t'] = {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'u32'},
			},
			pk = {'id'},
			triggers = {before_update = {function(db) db:del('u', 77) end}},
		}
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				db:create_table('u', sc.tables['u'])
				db:create_table('t', sc.tables['t'])
			end)
		end)
		db:begin'w'
		db:insert('u', '{}', {id = 77})
		db:insert('t', '{}', {id = 1, v = 10})
		local cur = db:cursor('t')
		assert(cur:try_find(nil, 1))
		cur:update('v', 20)
		cur:close()
		assert(db:find('t', 'v', 1) == 20)
		assert(not db:exists('u', 77))
		db:commit()
	end)
end

--same for delete: the deleted row's key and value drive index cleanup after
--the trigger ran, so the index must end up empty too.
function test.trigger_nested_write_keeps_del_key()
	with_db('trigger_nested_write_keeps_del_key', function(db)
		local sc = mdbx_schema()
		sc.tables['u'] = {
			name = 'u',
			fields = {{col = 'id', mdbx_type = 'u32', not_null = true}},
			pk = {'id'},
		}
		sc.tables['t'] = {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v' , mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
			ixs = {['t/v'] = {'v'}},
			triggers = {before_delete = {function(db) db:del('u', 77) end}},
		}
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				db:create_table('u', sc.tables['u'])
				db:create_table('t', {name = 't',
					fields = sc.tables['t'].fields, pk = sc.tables['t'].pk})
				db:add_index('t', {'v'})
			end)
		end)
		db:begin'w'
		db:insert('u', '{}', {id = 77})
		db:insert('t', '{}', {id = 1, v = 10})
		db:del('t', 1)
		assert(not db:exists('t', 1))
		assert(not db:try_find('t/v', nil, 10))
		local n = 0
		for _ in db:each_raw't/v' do n = n + 1 end
		assert(n == 0, n)
		db:commit()
	end)
end

--`col` of every row in `tab` has an entry in `ix`, and `ix` holds no others.
local function assert_index_intact(db, tab, ix, col, ctx)
	local rows, vals = 0, {}
	for _, k, k_sz, v, v_sz in db:each_raw(tab) do
		rows = rows + 1
		add(vals, db:decode_kv(tab, k, k_sz, v, v_sz, '{}')[col])
	end
	local entries = 0
	for _ in db:each_raw(ix) do entries = entries + 1 end
	assert(entries == rows,
		('%s: %d entries in %s for %d rows'):format(ctx, entries, ix, rows))
	for _, val in ipairs(vals) do
		assert(db:try_find(ix, nil, val),
			('%s: no %s entry for %s'):format(ctx, ix, S(val)))
	end
end

--paper schema table t(id, v) with an index on v and the given triggers.
local function ix_trigger_table(db, triggers)
	local spec = {
		name = 't',
		fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v' , mdbx_type = 'u32', not_null = true},
		},
		pk = {'id'},
		ixs = {['t/v'] = {'v'}},
		triggers = triggers,
	}
	local sc = mdbx_schema()
	sc.tables['t'] = spec
	db.schema = sc
	db:atomic('w', function()
		db:without_schema(function()
			db:create_table('t',
				{name = 't', fields = spec.fields, pk = spec.pk})
			db:add_index('t', {'v'})
		end)
	end)
end

--an upsert that found no row writes as an insert, so a key that a trigger
--created in the meantime is a conflict, not something to write over: the
--overwritten row's index entry would survive it and point at a value that is
--no longer stored.
function test.upsert_refuses_to_overwrite_a_trigger_row()
	with_db('upsert_refuses_to_overwrite_a_trigger_row', function(db)
		local nested = false --stops the trigger from firing on its own insert
		ix_trigger_table(db, {before_insert = {function(db, new)
			if nested then return end
			nested = true
			db:insert('t', '{}', {id = 1, v = 500})
			nested = false
		end}})
		local ok, err = try_mutation(db, db.upsert, 't', '{}', {id = 1, v = 10})
		assert(not ok)
		check_row_error(err, 'upsert', 't', 'already_exists')
		db:atomic('r', function()
			assert_index_intact(db, 't', 't/v', 'v', 'after refused upsert')
		end)
	end)
end

--a before-trigger that writes the very row its own write is about leaves the
--outer write holding a stale value to maintain the index from. that must fail
--the write, not go through and desync the index.
function test.trigger_writing_its_own_row_fails()
	with_db('trigger_writing_its_own_row_fails', function(db)
		local nested = false
		local function nested_write(f)
			return function(db)
				if nested then return end
				nested = true
				f(db)
				nested = false
			end
		end
		for _, t in ipairs{
			{'update', {before_update = {nested_write(function(db)
				db:update('t', '{}', {id = 1, v = 500})
			end)}}},
			{'delete', {before_update = {nested_write(function(db)
				db:del('t', 1)
			end)}}},
			{'del-update', {before_delete = {nested_write(function(db)
				db:update('t', '{}', {id = 1, v = 500})
			end)}}},
		} do
			local what, triggers = t[1], t[2]
			with_db('trigger_writing_its_own_row_'..what, function(db)
				nested = false
				ix_trigger_table(db, triggers)
				db:atomic('w', function()
					db:insert('t', '{}', {id = 1, v = 10})
				end)
				local ok = pcall(db.atomic, db, 'w', function()
					if what == 'del-update' then
						db:del('t', 1)
					else
						db:update('t', '{}', {id = 1, v = 20})
					end
				end)
				assert(not ok, what)
				db:atomic('r', function()
					assert_index_intact(db, 't', 't/v', 'v', what)
					assert(num(db:find('t', 'v', 1)) == 10, what)
				end)
			end)
		end
	end)
end

--triggers nested two deep: every insert must land under its own key.
function test.trigger_nested_inserts_keep_own_keys()
	with_db('trigger_nested_inserts_keep_own_keys', function(db)
		local sc = mdbx_schema()
		local function spec(name, triggers)
			return {
				name = name,
				fields = {
					{col = 'id', mdbx_type = 'u32', not_null = true},
					{col = 'v' , mdbx_type = 'u32'},
				},
				pk = {'id'},
				triggers = triggers,
			}
		end
		sc.tables['t3'] = spec('t3', {after_insert = {function() end}})
		sc.tables['t2'] = spec('t2', {before_insert = {function(db)
			db:insert('t3', '{}', {id = 33, v = 3})
		end}})
		sc.tables['t1'] = spec('t1', {before_insert = {function(db)
			db:insert('t2', '{}', {id = 22, v = 2})
		end}})
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				for _, name in ipairs{'t1', 't2', 't3'} do
					db:create_table(name, sc.tables[name])
				end
			end)
		end)
		db:begin'w'
		db:insert('t1', '{}', {id = 11, v = 1})
		assert(db:find('t1', 'v', 11) == 1)
		assert(db:find('t2', 'v', 22) == 2)
		assert(db:find('t3', 'v', 33) == 3)
		db:commit()
	end)
end

--key cols are read-only in a before-trigger: the key is already encoded when
--the trigger runs, so an assignment to one changes neither where the row goes
--nor what the row says afterwards.
function test.triggers_cannot_change_key_cols()
	with_db('triggers_cannot_change_key_cols', function(db)
		local seen = {}
		trigger_table(db, {
			before_insert = {function(db, new) new.id = 99 end},
			after_insert  = {function(db, new) seen.ai = new.id end},
			before_update = {function(db, old, new) new.id = 98 end},
			after_update  = {function(db, old, new) seen.au = new.id end},
		})
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a'})
		assert(db:exists('t', 1))
		assert(not db:exists('t', 99))
		assert(num(seen.ai) == 1, S(seen.ai))
		db:update('t', '{}', {id = 1, val = 'b'})
		assert(db:exists('t', 1))
		assert(not db:exists('t', 98))
		assert(num(seen.au) == 1, S(seen.au))
		assert(db:find('t', 'val', 1) == 'b')
		--upsert runs whichever of the two it picked, so it behaves the same.
		db:upsert('t', '{}', {id = 2, val = 'c'})
		assert(db:exists('t', 2))
		assert(not db:exists('t', 99))
		assert(num(seen.ai) == 2, S(seen.ai))
		db:commit()
	end)
end

--a key col with no value and no default fails the write, before the triggers.
function test.trigger_without_pk_still_fails()
	with_db('trigger_without_pk_still_fails', function(db)
		trigger_table(db, {before_insert = {function(db, new_row) end}})
		local ok, err = try_mutation(db, db.insert, 't', '{}', {val = 'a'})
		assert(not ok)
		assert(iserror(err, 'field'), tostring(err))
		assert(err.col == 'id', tostring(err.col))
		assert(err.message == 'null_key', tostring(err.message))
	end)
end

--the key is resolved before any trigger runs, so every hook on an insert --
--the before and after triggers, the generated cols, the row check -- sees the
--key the row is stored under, minted from the sequence here.
function test.trigger_insert_row_carries_minted_pk()
	with_db('trigger_insert_row_carries_minted_pk', function(db)
		local seen = {}
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true,
				 auto_increment = true},
				{col = 'idc', mdbx_type = 'u32',
				 gen_fn = function(new, db) return new.id end},
			},
			pk = {'id'},
			row_check_expr = 'row.id ~= null',
			triggers = {
				before_insert = {function(db, new) seen.bi = new.id end},
				after_insert  = {function(db, new) seen.ai = new.id end},
			},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:begin'w'
		local id = num(db:insert('t', '{}', {}))
		db:commit()
		assert(num(seen.bi) == id, ('%s vs %s'):format(S(seen.bi), S(id)))
		assert(num(seen.ai) == id, ('%s vs %s'):format(S(seen.ai), S(id)))
		db:atomic('r', function()
			local idc = db:find('t', 'idc', id)
			assert(num(idc) == id, S(idc))
		end)
	end)
end

--same for a key col that takes its value from a default instead of from the
--sequence: the row is completed before the generated cols and the row check.
function test.trigger_insert_row_carries_key_default()
	with_db('trigger_insert_row_carries_key_default', function(db)
		local seen = {}
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true,
				 default_expr = '7'},
				{col = 'idc', mdbx_type = 'u32',
				 gen_fn = function(new, db) return new.id end},
			},
			pk = {'id'},
			triggers = {
				after_insert = {function(db, new) seen.ai = new.id end},
			},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:atomic('w', function() db:insert('t', '{}', {}) end)
		assert(num(seen.ai) == 7, S(seen.ai))
		db:atomic('r', function()
			assert(db:exists('t', 7))
			assert(num(db:find('t', 'idc', 7)) == 7, S(db:find('t', 'idc', 7)))
		end)
	end)
end

--upsert picks the trigger pair by what it did: insert triggers for a row that
--wasn't there, update triggers for one that was.
function test.upsert_fires_insert_then_update_triggers()
	with_db('upsert_fires_insert_then_update_triggers', function(db)
		local log = {}
		trigger_table(db, {
			before_insert = {function(db, new)
				log[#log+1] = {'bi', new.val}
			end},
			after_insert = {function(db, new)
				log[#log+1] = {'ai', new.val}
			end},
			before_update = {function(db, old, new)
				log[#log+1] = {'bu', old.val, new.val}
			end},
			after_update = {function(db, old, new)
				log[#log+1] = {'au', old.val, new.val}
			end},
		})
		db:begin'w'
		db:upsert('t', '{}', {id = 1, val = 'a'})
		db:upsert('t', '{}', {id = 1, val = 'b'})
		assert(#log == 4, #log)
		assert(log[1][1] == 'bi' and log[1][2] == 'a', S(log[1][2]))
		assert(log[2][1] == 'ai' and log[2][2] == 'a', S(log[2][2]))
		assert(log[3][1] == 'bu' and log[3][2] == 'a' and log[3][3] == 'b')
		assert(log[4][1] == 'au' and log[4][2] == 'a' and log[4][3] == 'b')
		assert(db:find('t', 'val', 1) == 'b')
		db:commit()
	end)
end

--a trigger that clears a col leaves it unset, so the col takes its default
--instead of the value the write carried. `null` is a value and stays null.
function test.trigger_nil_restores_default()
	with_db('trigger_nil_restores_default', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'd' , mdbx_type = 'u32', default_expr = '7'},
				{col = 'n' , mdbx_type = 'u32', default_expr = '8'},
			},
			pk = {'id'},
			triggers = {
				before_insert = {function(db, new)
					new.d = nil; new.n = null
				end},
				before_update = {function(db, old, new)
					new.d = nil; new.n = null
				end},
			},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:begin'w'
		db:insert('t', '{}', {id = 1, d = 3, n = 3})
		assert(num(db:find('t', 'd', 1)) == 7)
		assert(db:is_null('t', 'n', 1) == true)
		db:update('t', '{}', {id = 1, d = 4, n = 4})
		assert(num(db:find('t', 'd', 1)) == 7)
		assert(db:is_null('t', 'n', 1) == true)
		local cur = db:cursor't'
		assert(cur:try_find(nil, 1))
		cur:update('{}', {d = 5, n = 5})
		cur:close()
		assert(num(db:find('t', 'd', 1)) == 7)
		assert(db:is_null('t', 'n', 1) == true)
		db:commit()
	end)
end

-- generated columns ---------------------------------------------------------

--create a paper schema table with a generated column 'upper' = val:upper().
local function gen_table(db, gen_fn)
	local spec = {
		name = 't',
		fields = {
			{col = 'id',    mdbx_type = 'u32',  not_null = true},
			{col = 'val',   mdbx_type = 'utf8', maxlen = 32},
			{col = 'upper', mdbx_type = 'utf8', maxlen = 32,
			 gen_fn = gen_fn},
		},
		pk = {'id'},
	}
	local sc = mdbx_schema()
	sc.tables['t'] = spec
	db.schema = sc
	db:atomic('w', function()
		db:without_schema(function() db:create_table('t', spec) end)
	end)
end

local function upper(new, db)
	return new.val ~= null and new.val:upper() or nil
end

--generated column is computed on insert; stored value is the computed result.
function test.generated_col_insert()
	with_db('generated_col_insert', function(db)
		gen_table(db, upper)
		db:begin'w'
		db:insert('t', 'id val', 1, 'hello')
		db:insert('t', 'id val', 2, 'world')
		assert(db:find('t', 'upper', 1) == 'HELLO')
		assert(db:find('t', 'upper', 2) == 'WORLD')
		db:commit()
	end)
end

--generated column recomputes on update (db:update and cur:update).
function test.generated_col_update()
	with_db('generated_col_update', function(db)
		gen_table(db, upper)
		db:begin'w'
		db:insert('t', 'id val', 1, 'hello')
		db:update('t', 'id val', 1, 'changed')
		assert(db:find('t', 'upper', 1) == 'CHANGED')
		local cur = db:cursor('t')
		assert(cur:try_find(nil, 1))
		cur:update('val', 'cursor')
		cur:close()
		assert(db:find('t', 'upper', 1) == 'CURSOR')
		db:commit()
	end)
end

--upsert computes the generated column on both of its branches.
function test.generated_col_upsert()
	with_db('generated_col_upsert', function(db)
		gen_table(db, upper)
		db:begin'w'
		db:upsert('t', 'id val', 1, 'hello')
		assert(db:find('t', 'upper', 1) == 'HELLO')
		db:upsert('t', 'id val', 1, 'world')
		assert(db:find('t', 'upper', 1) == 'WORLD')
		db:commit()
	end)
end

--plain ix on a generated column (expression index): insert and update
--maintain the index; lookup through the index returns the correct row.
function test.generated_col_with_index()
	with_db('generated_col_with_index', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id',    mdbx_type = 'u32',  not_null = true},
				{col = 'email', mdbx_type = 'utf8', maxlen = 64, nozero = true, not_null = true},
				{col = 'lower', mdbx_type = 'utf8', maxlen = 64, nozero = true, not_null = true,
				 gen_fn = function(new, db) return new.email:lower() end},
			},
			pk = {'id'},
			ixs = {['t/lower'] = {'lower', is_unique = true}},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				db:create_table('t', {name='t', fields=spec.fields, pk=spec.pk})
				db:add_index('t', {'lower', is_unique = true})
			end)
		end)
		db:begin'w'
		db:insert('t', 'id email', 1, 'Alice@X.com')
		db:insert('t', 'id email', 2, 'Bob@X.com')
		db:update('t', 'id email', 2, 'Carol@X.com')
		assert(num(db:must_find('t/lower', '{}', 'alice@x.com').id) == 1)
		assert(num(db:must_find('t/lower', '{}', 'carol@x.com').id) == 2)
		assert(not db:try_find('t/lower', nil, 'bob@x.com'))
		db:commit()
	end)
end

--adding a generated column to a populated table computes it for every
--stored row instead of leaving it null.
function test.generated_col_alter_backfill()
	with_db('generated_col_alter_backfill', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32' , not_null = true},
				{col = 'val', mdbx_type = 'utf8', maxlen = 32},
			},
			pk = {'id'},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:begin'w'
		db:insert('t', 'id val', 1, 'hello')
		db:insert('t', 'id val', 2, 'world')
		db:commit()
		local spec2 = {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'val'  , mdbx_type = 'utf8', maxlen = 32},
				{col = 'upper', mdbx_type = 'utf8', maxlen = 32,
				 gen_fn = upper},
			},
			pk = {'id'},
		}
		sc.tables['t'] = spec2
		db:atomic('w', function()
			db:without_schema(function() db:alter_table('t', spec2) end)
		end)
		db:begin'r'
		assert(db:find('t', 'upper', 1) == 'HELLO')
		assert(db:find('t', 'upper', 2) == 'WORLD')
		db:commit()
	end)
end

--a gen_fn yielding nothing for a not_null column is rejected instead
--of storing null.
function test.generated_col_not_null()
	with_db('generated_col_not_null', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'val'  , mdbx_type = 'utf8', maxlen = 32},
				{col = 'upper', mdbx_type = 'utf8', maxlen = 32,
				 not_null = true, gen_fn = upper},
			},
			pk = {'id'},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:begin'w'
		db:insert('t', 'id val', 1, 'hello')
		assert(db:find('t', 'upper', 1) == 'HELLO')
		local ok, err = try_mutation(db, db.insert, 't', 'id', 2)
		assert(not ok and iserror(err, 'field'), tostring(err))
		db:commit()
	end)
end

--gen_fn_version marks a gen_fn's results as stale, so it needs a gen_fn.
function test.gen_fn_version_needs_gen_fn()
	with_db('gen_fn_version_needs_gen_fn', function(db)
		db:begin'w'
		local ok, err = pcall(function()
			db:create_table('t', {
				name = 't',
				fields = {
					{col = 'id', mdbx_type = 'u32', not_null = true},
					{col = 'v' , mdbx_type = 'u32', gen_fn_version = 1},
				},
				pk = {'id'},
			})
		end)
		assert(not ok)
		assert(tostring(err):find('gen_fn_version needs a gen_fn: t.v', 1, true),
			tostring(err))
		db:commit()
	end)
end

--bumping gen_fn_version recomputes the column for every stored row; replacing
--the gen_fn without bumping leaves the stored values alone.
function test.generated_col_version_recomputes()
	with_db('generated_col_version_recomputes', function(db)
		local function bang(new, db) return new.val and new.val:upper()..'!' end
		local function spec(gen_fn_version, fn)
			return {
				name = 't',
				fields = {
					{col = 'id'   , mdbx_type = 'u32' , not_null = true},
					{col = 'val'  , mdbx_type = 'utf8', maxlen = 32},
					{col = 'upper', mdbx_type = 'utf8', maxlen = 32,
					 gen_fn_version = gen_fn_version, gen_fn = fn},
				},
				pk = {'id'},
			}
		end
		local sc = mdbx_schema()
		sc.tables['t'] = spec(1, upper)
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', sc.tables['t']) end)
		end)
		db:begin'w'
		db:insert('t', 'id val', 1, 'hello')
		db:insert('t', 'id val', 2, 'world')
		db:commit()

		sc.tables['t'] = spec(1, bang)
		db:atomic('w', function()
			db:without_schema(function() db:alter_table('t', sc.tables['t']) end)
		end)
		db:begin'r'
		assert(db:find('t', 'upper', 1) == 'HELLO')
		assert(db:find('t', 'upper', 2) == 'WORLD')
		db:commit()

		sc.tables['t'] = spec(2, bang)
		db:atomic('w', function()
			db:without_schema(function() db:alter_table('t', sc.tables['t']) end)
		end)
		db:begin'r'
		assert(db:find('t', 'upper', 1) == 'HELLO!')
		assert(db:find('t', 'upper', 2) == 'WORLD!')
		db:commit()
	end)
end

--an index over a generated column is dropped and rebuilt around the
--recompute, so lookups find the new values and not the old ones.
function test.generated_col_version_rebuilds_index()
	with_db('generated_col_version_rebuilds_index', function(db)
		local function bang(new, db) return new.val:upper()..'!' end
		local function spec(gen_fn_version, fn)
			return {
				name = 't',
				fields = {
					{col = 'id'   , mdbx_type = 'u32' , not_null = true},
					{col = 'val'  , mdbx_type = 'utf8', maxlen = 32,
					 nozero = true, not_null = true},
					{col = 'upper', mdbx_type = 'utf8', maxlen = 32,
					 nozero = true, not_null = true,
					 gen_fn_version = gen_fn_version, gen_fn = fn},
				},
				pk = {'id'},
				ixs = {['t/upper'] = {'upper'}},
			}
		end
		local sc = mdbx_schema()
		sc.tables['t'] = spec(1, upper)
		db.schema = sc
		db:sync_schema()
		db:atomic('w', function()
			db:insert('t', 'id val', 1, 'hello')
		end)
		db:atomic('r', function()
			assert(num(db:must_find('t/upper', '{}', 'HELLO').id) == 1)
		end)

		sc.tables['t'] = spec(2, bang)
		db:sync_schema()
		db:atomic('r', function()
			assert(db:find('t', 'upper', 1) == 'HELLO!')
			assert(num(db:must_find('t/upper', '{}', 'HELLO!').id) == 1)
			assert(not db:try_find('t/upper', nil, 'HELLO'))
		end)
	end)
end

--the rows a new table is declared with are inserted through the schema that
--declared them, so their generated columns are computed like any other row's.
function test.generated_col_initial_rows()
	with_db('generated_col_initial_rows', function(db)
		local sc = mdbx_schema()
		sc.tables['t'] = {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32' , not_null = true},
				{col = 'val'  , mdbx_type = 'utf8', maxlen = 32},
				{col = 'upper', mdbx_type = 'utf8', maxlen = 32, gen_fn = upper},
			},
			pk = {'id'},
			rows = {{1, 'hello'}, {2, 'world'}},
		}
		db.schema = sc
		db:sync_schema()
		db:atomic('r', function()
			assert(db:find('t', 'upper', 1) == 'HELLO')
			assert(db:find('t', 'upper', 2) == 'WORLD')
		end)
	end)
end

--seed rows go in through the paper schema, so triggers fire for them too.
function test.trigger_initial_rows()
	with_db('trigger_initial_rows', function(db)
		local log = {}
		local sc = mdbx_schema()
		sc.tables['t'] = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32' , not_null = true},
				{col = 'val', mdbx_type = 'utf8', maxlen = 32},
			},
			pk = {'id'},
			rows = {{1, 'hello'}},
			triggers = {
				before_insert = {function(db, new)
					log[#log+1] = new.val
					new.val = new.val and new.val:upper()
				end},
			},
		}
		db.schema = sc
		db:sync_schema()
		assert(#log == 1 and log[1] == 'hello', S(log[1]))
		db:atomic('r', function()
			assert(db:find('t', 'val', 1) == 'HELLO')
		end)
	end)
end

--seed rows are checked against the foreign keys they declare, so a table is
--seeded after the tables it references, whatever their names sort like.
function test.seed_rows_parents_first()
	with_db('seed_rows_parents_first', function(db)
		local sc = mdbx_schema()
		sc.tables['a_child'] = {
			name = 'a_child',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'pid', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
			rows = {{1, 10}, {2, 10}},
			fks = {pid = {table = 'a_child', cols = {'pid'},
				ref_table = 'z_parent', ref_cols = {'id'}}},
		}
		sc.tables['z_parent'] = {
			name = 'z_parent',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
			rows = {{10}},
		}
		db.schema = sc
		db:sync_schema()
		db:atomic('r', function()
			assert(db:try_find('z_parent', nil, 10))
			assert(num(db:find('a_child', 'pid', 1)) == 10)
			assert(num(db:find('a_child', 'pid', 2)) == 10)
		end)
	end)
end

--two seeded tables referencing each other have no valid seeding order.
function test.seed_rows_fk_cycle()
	with_db('seed_rows_fk_cycle', function(db)
		local sc = mdbx_schema()
		sc.tables['a'] = {
			name = 'a',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'bid', mdbx_type = 'u32'},
			},
			pk = {'id'},
			rows = {{1, 1}},
			fks = {bid = {table = 'a', cols = {'bid'},
				ref_table = 'b', ref_cols = {'id'}}},
		}
		sc.tables['b'] = {
			name = 'b',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'aid', mdbx_type = 'u32'},
			},
			pk = {'id'},
			rows = {{1, 1}},
			fks = {aid = {table = 'b', cols = {'aid'},
				ref_table = 'a', ref_cols = {'id'}}},
		}
		db.schema = sc
		local ok, err = pcall(db.sync_schema, db)
		assert(not ok)
		assert(tostring(err):find('fk cycle between seeded tables', 1, true),
			tostring(err))
		assert(db.txn == nil)
	end)
end

-- on-update columns ---------------------------------------------------------

--create a paper schema table with an on-update col. see trigger_table() for
--why the table is created inside without_schema().
local function on_update_table(db, on_update_fn, triggers)
	local spec = {
		name = 't',
		fields = {
			{col = 'id' , mdbx_type = 'u32' , not_null = true},
			{col = 'val', mdbx_type = 'utf8', maxlen = 16},
			{col = 'ver', mdbx_type = 'u32' , on_update_fn = on_update_fn},
		},
		pk = {'id'},
		triggers = triggers,
	}
	local sc = mdbx_schema()
	sc.tables['t'] = spec
	db.schema = sc
	db:atomic('w', function()
		db:without_schema(function() db:create_table('t', spec) end)
	end)
end

--counts its calls so that the assigned value shows which write set it.
local function counter()
	local n = 0 --calls so far
	return function() n = n + 1; return n end
end

--Unlike an on_update_fn, an on_update_expr is stored and still runs after the
--database is reopened without a paper schema.
function test.on_update_expr_stored_schema()
	with_db_reopen('on_update_expr_stored_schema', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'val', mdbx_type = 'utf8', maxlen = 16},
				{col = 'ver', mdbx_type = 'u32', on_update_expr = '42'},
			},
			pk = {'id'},
		}
		db:atomic('w', function()
			db:create_table('t', spec)
			db:insert('t', '{}', {id = 1, val = 'a', ver = 0})
		end)
		end, function(db)
		db:atomic('r', function()
			local stored = db:load_table_schema't'
			assert(stored.fields.ver.on_update_expr == '42')
		end)
		db:atomic('w', function()
			db:update('t', '{}', {id = 1, val = 'b'})
		end)
		db:atomic('r', function()
			assert(num(db:find('t', 'ver', 1)) == 42)
		end)
	end)
end

--set on every update but not on insert, on db:update and cur:update alike,
--including an update that writes the values the row already has.
function test.on_update_sets_col_on_updates_only()
	with_db('on_update_sets_col_on_updates_only', function(db)
		on_update_table(db, counter())
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a', ver = 0})
		assert(num(db:find('t', 'ver', 1)) == 0)
		db:update('t', '{}', {id = 1, val = 'b'})
		assert(num(db:find('t', 'ver', 1)) == 1)
		db:update('t', '{}', {id = 1, val = 'b'})
		assert(num(db:find('t', 'ver', 1)) == 2)
		local cur = db:cursor('t')
		assert(cur:try_find(nil, 1))
		cur:update('val', 'c')
		cur:close()
		assert(num(db:find('t', 'ver', 1)) == 3)
		db:commit()
	end)
end

--an update that names the col explicitly still gets the on-update value.
function test.on_update_overrides_given_value()
	with_db('on_update_overrides_given_value', function(db)
		on_update_table(db, counter())
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a', ver = 77})
		assert(num(db:find('t', 'ver', 1)) == 77)
		db:update('t', '{}', {id = 1, ver = 99})
		assert(num(db:find('t', 'ver', 1)) == 1)
		db:commit()
	end)
end

--the col is set before before-triggers run, so a trigger sees the new value
--and can replace it.
function test.on_update_runs_before_triggers()
	with_db('on_update_runs_before_triggers', function(db)
		on_update_table(db, counter(), {
			before_update = {function(db, old_row, new_row)
				assert(num(new_row.ver) == 1, S(new_row.ver))
				new_row.ver = 42
			end},
		})
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a', ver = 0})
		db:update('t', '{}', {id = 1, val = 'b'})
		assert(num(db:find('t', 'ver', 1)) == 42)
		db:commit()
	end)
end

--an on-update function returning nothing means the col has no value, which is
--what every other producer of a row value means by it: the default applies,
--and the row check and the gen_fns see `null`, never a bare nil.
function test.on_update_fn_nil_takes_default()
	with_db('on_update_fn_nil_takes_default', function(db)
		local seen --what the gen_fn saw in the on-update col
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'ver', mdbx_type = 'u32', default_expr = '7',
				 on_update_fn = function() return nil end},
				{col = 'g'  , mdbx_type = 'u32', gen_fn = function(new, db)
					seen = new.ver
					return 1
				end},
			},
			pk = {'id'},
			row_check_expr = 'row.ver == null or row.ver > 0',
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:atomic('w', function() db:insert('t', '{}', {id = 1, ver = 5}) end)
		db:atomic('w', function() db:update('t', '{}', {id = 1}) end)
		assert(seen == 7 or num(seen) == 7, S(seen))
		db:atomic('r', function()
			assert(num(db:find('t', 'ver', 1)) == 7)
		end)
	end)
end

--an upsert that inserts is an insert, so it keeps the given value; only the
--upsert that updates an existing row gets the on-update value.
function test.on_update_skipped_when_upsert_inserts()
	with_db('on_update_skipped_when_upsert_inserts', function(db)
		on_update_table(db, counter())
		db:begin'w'
		db:upsert('t', '{}', {id = 1, val = 'a', ver = 0})
		assert(num(db:find('t', 'ver', 1)) == 0)
		db:upsert('t', '{}', {id = 1, val = 'b'})
		assert(num(db:find('t', 'ver', 1)) == 1)
		db:commit()
	end)
end

--the on-update value is the one that lands in the index, so an update that
--names no indexed col still moves the index entry.
function test.on_update_maintains_index()
	with_db('on_update_maintains_index', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32' , not_null = true},
				{col = 'val', mdbx_type = 'utf8', maxlen = 16},
				{col = 'ver', mdbx_type = 'u32' , not_null = true,
				 default_expr = '0', on_update_fn = counter()},
			},
			pk = {'id'},
			ixs = {['t/ver'] = {'ver'}},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				db:create_table('t',
					{name = 't', fields = spec.fields, pk = spec.pk})
				db:add_index('t', {'ver'})
			end)
		end)
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'a'})
		assert(db:must_find('t/ver', '{}', 0).val == 'a')
		db:update('t', '{}', {id = 1, val = 'b'})
		assert(num(db:find('t', 'ver', 1)) == 1)
		assert(not db:try_find('t/ver', nil, 0))
		assert(db:must_find('t/ver', '{}', 1).val == 'b')
		db:commit()
	end)
end

--the row check runs after the on-update col is set, so it sees the value the
--column function assigned and not the one the write carried.
function test.on_update_value_reaches_row_check()
	with_db('on_update_value_reaches_row_check', function(db)
		local function ver() return 42 end
		local spec = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'ver', mdbx_type = 'u32', on_update_fn = ver},
			},
			pk = {'id'},
			row_check_expr = 'row.ver == null or row.ver == 42',
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		--insert has no on-update value, so the check sees what was given.
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 1, ver = 7})
		assert(not ok and is_row_error(err), tostring(err))
		db:atomic('w', function() db:insert('t', '{}', {id = 1}) end)
		--the update carries 7 but the check sees the 42 that on_update set.
		db:atomic('w', function() db:update('t', '{}', {id = 1, ver = 7}) end)
		db:atomic('r', function()
			assert(num(db:find('t', 'ver', 1)) == 42)
		end)
	end)
end

--paper-only on_update_fn restrictions are checked on compilation.
function test.on_update_fn_rejected_on_key_col()
	with_db('on_update_fn_rejected_on_key_col', function(db)
		local sc = mdbx_schema()
		sc.tables.t = {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true,
			 on_update_fn = function() return 1 end},
		}, pk = {'id'}}
		db.schema = sc
		db:sync_schema()
		db:begin'r'
		local ok, err = pcall(db.table_schema, db, 't')
		assert(not ok)
		assert(tostring(err):find(
			'key col cannot have on_update_fn: t.id', 1, true), tostring(err))
		db:commit()
	end)
end

--A paper-only on_update_fn is rejected when the paper schema is compiled.
function test.on_update_fn_must_be_a_function()
	with_db('on_update_fn_must_be_a_function', function(db)
		local sc = mdbx_schema()
		sc.tables.t = {
			name = 't',
			fields = {
				{col = 'id' , mdbx_type = 'u32', not_null = true},
				{col = 'ver', mdbx_type = 'u32', on_update_fn = 'now'},
			},
			pk = {'id'},
		}
		db.schema = sc
		db:sync_schema()
		local ok, err
		db:atomic('r', function()
			ok, err = pcall(db.dbi_schema, db, 't')
		end)
		assert(not ok)
		assert(tostring(err):find(
			'on_update_fn must be a function: t.ver', 1, true), tostring(err))
	end)
end

-- key defaults --------------------------------------------------------------

--a default on an auto-increment col is resolved before the sequence is asked,
--so the sequence would never be used. layout rejects the pair.
function test.autoinc_rejects_default_expr()
	with_db('autoinc_rejects_default_expr', function(db)
		db:begin'w'
		local ok, err = pcall(function()
			db:create_table('t', {name = 't', fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true,
				 auto_increment = true, default_expr = '7'},
			}, pk = {'id'}})
		end)
		assert(not ok)
		assert(tostring(err):find(
			'auto_increment cannot have default_expr: t.id', 1, true),
			tostring(err))
		db:commit()
	end)
end

--a table whose pk col has a default, so a write can leave the key out.
local function key_default_table(db)
	db:create_table('t', {name = 't', fields = {
		{col = 'id', mdbx_type = 'u32', not_null = true, default_expr = '7'},
		{col = 'v' , mdbx_type = 'u32'},
	}, pk = {'id'}})
end

--insert and upsert complete a missing key col from its default, so an upsert
--with no key given updates the row that the default names.
function test.key_default_completes_written_keys()
	with_db('key_default_completes_written_keys', function(db)
		db:begin'w'
		key_default_table(db)
		db:insert('t', '{}', {v = 100})
		assert(num(db:find('t', 'v', 7)) == 100)
		db:upsert('t', '{}', {v = 200})
		assert(num(db:find('t', 'v', 7)) == 200)
		db:commit()
	end)
end

--a lookup key is never completed from a default: find, exists, del and update
--fail on a missing key col instead of naming the row that holds the default.
function test.key_default_not_used_for_lookups()
	with_db('key_default_not_used_for_lookups', function(db)
		db:atomic('w', function()
			key_default_table(db)
			db:insert('t', '{}', {id = 7, v = 100})
		end)
		for _, lookup in ipairs{
			{event = 'get'   , call = function(db) return db:find('t', 'v') end},
			{event = 'get'   , call = function(db) return db:exists('t') end},
			{event = 'del'   , call = function(db) return db:del('t') end},
			{event = 'update', call = function(db)
				return db:update('t', '{}', {v = 1})
			end},
		} do
			local ok, err = try_mutation(db, lookup.call)
			assert(not ok, lookup.event)
			assert(iserror(err, 'field'), tostring(err))
			assert(err.event == lookup.event, tostring(err.event))
			assert(err.table == 't' and err.col == 'id', tostring(err.col))
			assert(err.message == 'null_key', tostring(err.message))
		end
		db:atomic('r', function()
			assert(num(db:find('t', 'v', 7)) == 100)
		end)
	end)
end

--an explicit null is never completed from a default, on key cols as on val
--cols: it names no row for a key col and is stored as NULL for a val col.
function test.explicit_null_ignores_key_defaults()
	with_db('explicit_null_ignores_key_defaults', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true, default_expr = '7'},
			{col = 'v' , mdbx_type = 'u32', default_expr = '9'},
		}, pk = {'id'}})
		local ok, err = try_mutation(db, db.insert, 't', '{}', {id = null, v = 1})
		assert(not ok)
		assert(iserror(err, 'field'), tostring(err))
		assert(err.col == 'id', tostring(err.col))
		assert(err.message == 'null_key', tostring(err.message))
		db:insert('t', '{}', {v = null})
		assert(db:is_null('t', 'v', 7))
		db:commit()
	end)
end

-- check constraints ---------------------------------------------------------

--table with a check_expr on a val col and one on a key col.
local function check_table(db, val_expr, val_error, key_expr)
	local spec = {
		name = 't',
		fields = {
			{col = 'code' , mdbx_type = 'utf8', maxlen = 8, nozero = true,
			 not_null = true, check_expr = key_expr},
			{col = 'price', mdbx_type = 'i32', check_expr = val_expr,
			 check_error = val_error},
		},
		pk = {'code'},
	}
	local sc = mdbx_schema()
	sc.tables['t'] = spec
	db.schema = sc
	db:atomic('w', function()
		db:without_schema(function() db:create_table('t', spec) end)
	end)
	return spec
end

local function check_field_error(err, event, col, message)
	assert(iserror(err, 'field'), tostring(err))
	assert(err.event == event, tostring(err.event))
	assert(err.table == 't', tostring(err.table))
	assert(err.col == col, tostring(err.col))
	assert(err.message == message, tostring(err.message))
end

--every write path runs the check; the expression is the default message.
function test.check_rejects_writes()
	with_db('check_rejects_writes', function(db)
		check_table(db, 'v > 0')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'a', price = 10})
		end)
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {code = 'b', price = -1})
		assert(not ok)
		check_field_error(err, 'insert', 'price', 'check: v > 0')
		ok, err = try_mutation(db, db.update,
			't', '{}', {code = 'a', price = 0})
		assert(not ok)
		check_field_error(err, 'update', 'price', 'check: v > 0')
		ok, err = try_mutation(db, db.upsert,
			't', '{}', {code = 'c', price = -5})
		assert(not ok)
		check_field_error(err, 'upsert', 'price', 'check: v > 0')
		ok, err = try_mutation(db, db.put_records, 't', '{}',
			{{code = 'd', price = -7}})
		assert(not ok)
		check_field_error(err, 'put_rec', 'price', 'check: v > 0')
		db:atomic('r', function()
			assert(db:find('t', 'price', 'a') == 10)
			assert(not db:exists('t', 'b'))
		end)
	end)
end

--cur:update runs the check too.
function test.check_rejects_cur_update()
	with_db('check_rejects_cur_update', function(db)
		check_table(db, 'v > 0')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'a', price = 10})
		end)
		local ok, err = try_mutation(db, function(db)
			local cur = db:cursor('t')
			assert(cur:try_find(nil, 'a'))
			cur:update('price', -1)
			cur:close()
		end)
		assert(not ok)
		check_field_error(err, 'c_update', 'price', 'check: v > 0')
	end)
end

--check_error replaces the default message.
function test.check_custom_error_message()
	with_db('check_custom_error_message', function(db)
		check_table(db, 'v > 0', 'price must be positive')
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {code = 'a', price = -1})
		assert(not ok)
		check_field_error(err, 'insert', 'price', 'price must be positive')
	end)
end

--a null value is not checked; not_null is what forbids it.
function test.check_skipped_for_null()
	with_db('check_skipped_for_null', function(db)
		check_table(db, 'v > 0')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'a'})
			db:insert('t', '{}', {code = 'b', price = null})
		end)
		db:atomic('r', function()
			assert(db:find('t', 'price', 'a') == nil)
			assert(db:is_null('t', 'price', 'b'))
		end)
	end)
end

--a key col's check runs wherever its key is encoded, lookups included.
function test.check_on_key_col()
	with_db('check_on_key_col', function(db)
		check_table(db, nil, nil, '#v == 3')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'abc', price = 1})
		end)
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {code = 'ab', price = 1})
		assert(not ok)
		check_field_error(err, 'insert', 'code', 'check: #v == 3')
		ok, err = try_mutation(db, db.find, 't', 'price', 'ab')
		assert(not ok)
		check_field_error(err, 'get', 'code', 'check: #v == 3')
		ok, err = try_mutation(db, db.del, 't', 'ab')
		assert(not ok)
		check_field_error(err, 'del', 'code', 'check: #v == 3')
		db:atomic('r', function()
			assert(db:find('t', 'price', 'abc') == 1)
		end)
	end)
end

--the expression is stored, so it is enforced without a paper schema too.
function test.check_enforced_from_stored_schema()
	with_db_reopen('check_enforced_from_stored_schema', function(db)
		check_table(db, 'v > 0')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'a', price = 10})
		end)
	end, function(db)
		assert(db.schema == nil)
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {code = 'b', price = -1})
		assert(not ok)
		check_field_error(err, 'insert', 'price', 'check: v > 0')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'b', price = 1})
		end)
	end)
end

--before_insert runs first, so a trigger can repair a value that would fail.
function test.check_runs_after_before_insert_trigger()
	with_db('check_runs_after_before_insert_trigger', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id'   , mdbx_type = 'u32', not_null = true},
				{col = 'price', mdbx_type = 'i32', check_expr = 'v > 0'},
			},
			pk = {'id'},
			triggers = {before_insert = {function(db, new)
				if new.price and new.price < 1 then new.price = 1 end
			end}},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:begin'w'
		db:insert('t', '{}', {id = 1, price = -5})
		assert(db:find('t', 'price', 1) == 1)
		db:commit()
	end)
end

--a generated column's value is checked, not the value that was written.
function test.check_runs_after_generated_col()
	with_db('check_runs_after_generated_col', function(db)
		local spec = {
			name = 't',
			fields = {
				{col = 'id'    , mdbx_type = 'u32', not_null = true},
				{col = 'price' , mdbx_type = 'i32'},
				{col = 'double', mdbx_type = 'i32', check_expr = 'v > 0',
				 gen_fn = function(new, db) return new.price * 2 end},
			},
			pk = {'id'},
		}
		local sc = mdbx_schema()
		sc.tables['t'] = spec
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function() db:create_table('t', spec) end)
		end)
		db:atomic('w', function() db:insert('t', '{}', {id = 1, price = 5}) end)
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 2, price = -5})
		assert(not ok)
		check_field_error(err, 'insert', 'double', 'check: v > 0')
		db:atomic('r', function() assert(db:find('t', 'double', 1) == 10) end)
	end)
end

--changing the expression validates the stored rows: a violated check fails
--the migration and leaves the rows alone.
function test.check_validates_existing_rows()
	with_db('check_validates_existing_rows', function(db)
		local spec = check_table(db, 'v > 0')
		db:atomic('w', function()
			db:insert('t', '{}', {code = 'a', price = 10})
			db:insert('t', '{}', {code = 'b', price = 20})
		end)
		spec.fields[2].check_expr = 'v >= 10'
		db:sync_schema()
		spec.fields[2].check_expr = 'v > 15'
		local ok, err = pcall(db.sync_schema, db)
		assert(not ok)
		assert(iserror(err, 'schema'), tostring(err))
		assert(err.message == 'check: v > 15', tostring(err.message))
		assert(db.txn == nil)
		spec.fields[2].check_expr = 'v >= 10'
		db:atomic('r', function()
			assert(db:find('t', 'price', 'a') == 10)
			assert(db:find('t', 'price', 'b') == 20)
			assert_consistent(db, 'check_validates_existing_rows')
		end)
	end)
end

--a malformed stored expression is rejected while the schema is layouted.
function test.check_invalid_expression()
	with_db('check_invalid_expression', function(db)
		local ok, err = pcall(check_table, db, 'v >')
		assert(not ok)
		assert(tostring(err):find('check_expr t.price:', 1, true), tostring(err))
	end)
end

--an expression can only name v.
function test.check_expression_unknown_name()
	with_db('check_expression_unknown_name', function(db)
		check_table(db, 'v > price')
		local ok, err = pcall(db.atomic, db, 'w', db.insert, db,
			't', '{}', {code = 'a', price = 1})
		assert(not ok)
		assert(tostring(err):find('check_expr: unknown name `price`', 1, true),
			tostring(err))
	end)
end

--check() in a schema definition sets the field attr that mdbx reads.
function test.check_declared_with_check_flag()
	with_db('check_declared_with_check_flag', function(db)
		local sc = mdbx_schema()
		sc:import(function()
			import'schema_mdbx'
			tables.t = {
				id   , idpk,
				price, i32, check('v > 0', 'price must be positive'),
			}
		end)
		assert(sc.tables.t.fields.price.check_expr == 'v > 0')
		db.schema = sc
		db:sync_schema()
		local ok, err = try_mutation(db, db.insert, 't', '{}', {price = -1})
		assert(not ok)
		check_field_error(err, 'insert', 'price', 'price must be positive')
	end)
end

-- row checks ---------------------------------------------------------------

local function row_check_table(db, expr, error_message, triggers, gen_fn)
	local spec = {
		name = 't',
		fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'lo', mdbx_type = 'i32'},
			{col = 'hi', mdbx_type = 'i32'},
			{col = 'span', mdbx_type = 'i32', gen_fn = gen_fn},
		},
		pk = {'id'},
		row_check_expr = expr,
		row_check_error = error_message,
		triggers = triggers,
	}
	local sc = mdbx_schema()
	sc.tables['t'] = spec
	db.schema = sc
	db:atomic('w', function()
		db:without_schema(function() db:create_table('t', spec) end)
	end)
	return spec
end

local function check_row_check_error(err, event, message)
	assert(iserror(err, 'row'), tostring(err))
	assert(err.event == event, tostring(err.event))
	assert(err.table == 't', tostring(err.table))
	assert(err.message == message, tostring(err.message))
end

--the table-level flag declares the expression and custom error message.
function test.row_check_declared_with_flag()
	with_db('row_check_declared_with_flag', function(db)
		local sc = mdbx_schema()
		sc:import(function()
			import'schema_mdbx'
			tables.t = {
				row_check('row.lo <= row.hi', 'invalid range'),
				id, idpk,
				lo, i32,
				hi, i32,
			}
		end)
		local t = sc.tables.t
		assert(t.row_check_expr == 'row.lo <= row.hi')
		assert(t.row_check_error == 'invalid range')
		db.schema = sc
		db:sync_schema()
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 1, lo = 2, hi = 1})
		assert(not ok)
		check_row_check_error(err, 'insert', 'invalid range')
	end)
end

--Multiple leading table flags are consumed before the first field. `aka` is a
--table rename there (the same helper after a field is a column rename).
function test.multiple_leading_table_flags()
	local sc = mdbx_schema()
	sc:import(function()
		import'schema_mdbx'
		tables.t = {
			aka'old_t',
			virtual,
			row_check(function(row) return math.abs(row.id) > 0 end),
			before_insert(function() return math.floor(1.9) end),
			id, idpk,
		}
	end)
	local t = sc.tables.t
	assert(t.aka.old_t)
	assert(t.virtual)
	assert(t.row_check_fn{id = -1})
	assert(#t.triggers.before_insert == 1)
	assert(t.triggers.before_insert[1]() == 1)
	assert(not t.fields.id.aka)
end

--Every stored-expression feature also accepts a paper-only function. Functions
--declared inside the schema DSL get their normal global environment restored.
function test.expr_fn_helpers()
	with_db('expr_fn_helpers', function(db)
		local sc = mdbx_schema()
		sc:import(function()
			import'schema_mdbx'
			tables.t = {
				id , idpk,
				d  , u32, client_default'0',
					server_default(function() return math.floor(7.9) end),
				e  , u32, client_default'0', server_default'8',
				g  , u32, as'row.d + row.e',
				client, bool, client_default'false',
				n  , i32, check(function(v) return math.abs(v) < 10 end,
					'bad n'),
				ver, u32, on_update(function() return math.floor(42.9) end),
				row_check(function(row)
					return row.d == 7 and row.e == 8
						and (row.n == null or row.n >= 0)
				end, 'bad row'),
			}
		end)
		local t = sc.tables.t
		assert(t.fields.d.client_default == '0' and t.fields.d.default_fn)
		assert(t.fields.e.client_default == '0' and t.fields.e.default_expr == '8')
		assert(t.fields.g.gen_expr == 'row.d + row.e')
		assert(t.fields.client.client_default == 'false'
			and not t.fields.client.default_expr
			and not t.fields.client.default_fn)
		assert(t.fields.n.check_fn and not t.fields.n.check_expr)
		assert(t.fields.ver.on_update_fn and not t.fields.ver.on_update_expr)
		assert(t.row_check_fn and not t.row_check_expr)
		assert(t.fields.d.default_fn(t.fields.d) == 7)
		assert(t.fields.n.check_fn(-3))
		assert(t.fields.ver.on_update_fn(t.fields.ver) == 42)
		assert(t.row_check_fn{d = 7, e = 8, n = null})
		db.schema = sc
		db:sync_schema()
		db:atomic('r', function()
			local _, live = db:dbi_schema't'
			assert(live.fields.n.check_error == 'bad n')
			assert(live.row_check_error == 'bad row')
			local stored = db:load_table_schema't'
			assert(not stored.fields.d.default_fn)
			assert(stored.fields.e.default_expr == '8')
			assert(stored.fields.g.gen_expr == 'row.d + row.e')
			assert(not stored.fields.n.check_fn and stored.fields.n.check_error == 'bad n')
			assert(not stored.fields.ver.on_update_fn)
			assert(not stored.row_check_fn and stored.row_check_error == 'bad row')
			assert(not db:schema_diff().tables)
		end)
	end)
end

--every write path receives the complete row and enforces the stored check.
function test.row_check_rejects_writes()
	with_db_reopen('row_check_rejects_writes', function(db)
		row_check_table(db, 'row.lo == null or row.hi == null or row.lo <= row.hi')
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, lo = 1, hi = 3})
			db:insert('t', '{}', {id = 5}) --nulls are visible as nil
		end)
		local tests = {
			{'insert', db.insert, 't', '{}', {id = 2, lo = 4, hi = 3}},
			{'update', db.update, 't', '{}', {id = 1, lo = 4}},
			{'upsert', db.upsert, 't', '{}', {id = 3, lo = 4, hi = 3}},
		}
		for _, args in ipairs(tests) do
			local event = remove(args, 1)
			local ok, err = try_mutation(db, unpack(args))
			assert(not ok, event)
			check_row_check_error(err, event,
				'row_check: row.lo == null or row.hi == null or row.lo <= row.hi')
		end
		--put_records refuses such a table instead of checking its rows.
		local ok, err = pcall(function()
			db:atomic('w', function()
				db:put_records('t', '{}', {{id = 4, lo = 4, hi = 3}})
			end)
		end)
		assert(not ok)
		assert(tostring(err):find('put_records: t has a row check', 1, true),
			tostring(err))
		local ok, err = try_mutation(db, function(db)
			local cur = db:cursor't'
			assert(cur:try_find(nil, 1))
			cur:update('hi', 0)
			cur:close()
		end)
		assert(not ok)
		check_row_check_error(err, 'c_update',
			'row_check: row.lo == null or row.hi == null or row.lo <= row.hi')
	end, function(db)
		assert(db.schema == nil)
		local ok, err = try_mutation(db, db.insert,
			't', '{}', {id = 2, lo = 2, hi = 1})
		assert(not ok)
		check_row_check_error(err, 'insert',
			'row_check: row.lo == null or row.hi == null or row.lo <= row.hi')
	end)
end

--before triggers and generated columns finish before the row is checked.
function test.row_check_runs_after_triggers_and_generated_cols()
	with_db('row_check_runs_after_triggers_and_generated_cols', function(db)
		row_check_table(db,
			'row.hi >= row.lo and row.span == row.hi - row.lo', nil, {
			before_insert = {function(db, new)
				if new.hi < new.lo then new.hi = new.lo end
			end},
		}, function(new, db)
			return new.hi - new.lo
		end)
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, lo = 5, hi = 2})
		end)
		db:atomic('r', function()
			local row = db:must_find('t', '{}', 1)
			assert(row.hi == 5 and row.span == 0)
		end)
	end)
end

--adding or changing a row check validates existing rows transactionally.
function test.row_check_validates_existing_rows()
	with_db('row_check_validates_existing_rows', function(db)
		local spec = row_check_table(db)
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, lo = 1, hi = 3})
			db:insert('t', '{}', {id = 2, lo = 3, hi = 2})
			db:insert('t', '{}', {id = 3})
		end)
		spec.row_check_expr =
			'row.lo == null or row.hi == null or row.lo <= row.hi'
		local ok, err = pcall(db.sync_schema, db)
		assert(not ok)
		assert(iserror(err, 'schema'), tostring(err))
		assert(err.message ==
			'row_check: row.lo == null or row.hi == null or row.lo <= row.hi',
			tostring(err.message))
		assert(db.txn == nil)
		spec.row_check_expr =
			'row.lo == null or row.hi == null or row.lo <= row.hi + 1'
		db:sync_schema()
		db:atomic('r', function()
			assert(db:find('t', 'lo', 2) == 3)
		end)
	end)
end

-- scale ---------------------------------------------------------------------

--a scaled col stores the value times its scale, so the scale has to travel
--with the schema or the stored numbers lose their meaning.
function test.scale_stored_with_schema()
	with_db_reopen('scale_stored_with_schema', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'm' , mdbx_type = 'f64', scale = 10^4},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, m = 12345600})
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.m.scale == 10^4)
		assert(num(db:find('t', 'm', 1)) == 12345600)
		db:commit()
	end)
end

--changing the scale changes what the stored numbers stand for, so the alter
--multiplies them by the ratio instead of re-encoding them unchanged.
function test.alter_table_rescales_values()
	with_db_reopen('alter_table_rescales_values', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'm' , mdbx_type = 'f64', scale = 10^2},
		}, pk = {'id'}})
		local dbi = db:dbi_raw't'
		db:insert('t', '{}', {id = 1, m = 1250})
		db:insert('t', '{}', {id = 2, m = null})
		db:alter_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'm' , mdbx_type = 'f64', scale = 10^4},
		}, pk = {'id'}})
		assert(db:dbi_raw't' == dbi, 'value-only alter replaced the DBI')
		assert(num(db:find('t', 'm', 1)) == 125000)
		assert(db:is_null('t', 'm', 2) == true)
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.m.scale == 10^4)
		assert(num(db:find('t', 'm', 1)) == 125000)
		db:commit()
	end)
end

--going to a smaller scale drops digits, so the rescaled value is rounded.
function test.alter_table_rescales_down_rounding()
	with_db('alter_table_rescales_down_rounding', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'm' , mdbx_type = 'f64', scale = 10^4},
		}, pk = {'id'}})
		db:insert('t', '{}', {id = 1, m = 125050}) -- 12.5050
		db:insert('t', '{}', {id = 2, m = 125049}) -- 12.5049
		db:alter_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'm' , mdbx_type = 'f64', scale = 10^2},
		}, pk = {'id'}})
		assert(num(db:find('t', 'm', 1)) == 1251) -- 12.51
		assert(num(db:find('t', 'm', 2)) == 1250) -- 12.50
		db:commit()
	end)
end

--the alter rescales a column before it runs the generated columns, so a
--generated column derived from it is recomputed from the rescaled number.
function test.alter_table_rescale_feeds_generated_col()
	with_db('alter_table_rescale_feeds_generated_col', function(db)
		local function twice(new, db)
			return new.m ~= null and new.m * 2 or nil
		end
		local function spec(scale)
			return {
				name = 't',
				fields = {
					{col = 'id', mdbx_type = 'u32', not_null = true},
					{col = 'm' , mdbx_type = 'f64', scale = scale},
					{col = 'd' , mdbx_type = 'f64', gen_fn = twice},
				},
				pk = {'id'},
			}
		end
		local sc = mdbx_schema()
		sc.tables['t'] = spec(10^2)
		db.schema = sc
		db:atomic('w', function()
			db:without_schema(function()
				db:create_table('t', sc.tables['t'])
			end)
		end)
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, m = 1250})
			db:insert('t', '{}', {id = 2, m = null})
		end)
		db:atomic('r', function()
			assert(num(db:find('t', 'd', 1)) == 2500)
		end)
		sc.tables['t'] = spec(10^4)
		db:atomic('w', function()
			db:without_schema(function() db:alter_table('t', sc.tables['t']) end)
		end)
		db:atomic('r', function()
			assert(num(db:find('t', 'm', 1)) == 125000)
			assert(num(db:find('t', 'd', 1)) == 250000)
			assert(db:is_null('t', 'm', 2) == true)
			assert(db:is_null('t', 'd', 2) == true)
		end)
	end)
end

--a key col's scale is part of its key encoding, so changing it rewrites the
--keys through the replacement table instead of the in-place value path.
function test.alter_table_rescales_key()
	with_db_reopen('alter_table_rescales_key', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'm', mdbx_type = 'f64', not_null = true, scale = 10^2},
			{col = 'v', mdbx_type = 'u32'},
		}, pk = {'m'}})
		local dbi = db:dbi_raw't'
		db:insert('t', '{}', {m = 1250, v = 7})
		db:alter_table('t', {name = 't', fields = {
			{col = 'm', mdbx_type = 'f64', not_null = true, scale = 10^4},
			{col = 'v', mdbx_type = 'u32'},
		}, pk = {'m'}})
		assert(db:dbi_raw't' ~= dbi, 'key alter kept the DBI')
		assert(num(db:find('t', 'v', 125000)) == 7)
		db:commit()
	end, function(db)
		db:begin'r'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.m.scale == 10^4)
		assert(num(db:find('t', 'v', 125000)) == 7)
		db:commit()
	end)
end

--reordering a list collation rebuilds the indexes over that col and leaves
--every stored row byte-identical: the base table holds the original value.
function test.list_collation_reorder_keeps_rows()
	with_db('list_collation_reorder_keeps_rows', function(db)
		local function spec(sig)
			return {
				name = 't',
				fields = {
					{col = 'id', mdbx_type = 'u32', not_null = true},
					{col = 'st', mdbx_type = 'utf8', maxlen = 16, nozero = true,
						not_null = true, mdbx_collation = sig},
				},
				pk = {'id'},
				ixs = {['t/st'] = {'st'}},
			}
		end
		local function rows()
			local t = {}
			for _, k, k_sz, v, v_sz in db:each_raw('t') do
				t[#t+1] = ffi.string(k, k_sz)..'='..ffi.string(v, v_sz)
			end
			return cat(t, ' ')
		end
		local function index_order()
			local t = {}
			for _, k, k_sz, v, v_sz in db:each_raw('t/st') do
				t[#t+1] = ffi.string(k, k_sz):byte(1)
			end
			return cat(t, ',')
		end
		local sc = mdbx_schema()
		sc.tables['t'] = spec'list\0open\0pending\0closed'
		db.schema = sc
		db:sync_schema()
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, st = 'closed'})
			db:insert('t', '{}', {id = 2, st = 'open'})
			db:insert('t', '{}', {id = 3, st = 'pending'})
		end)
		local rows0, order0
		db:atomic('r', function()
			rows0, order0 = rows(), index_order()
		end)
		assert(order0 == '1,2,3', order0)

		sc.tables['t'] = spec'list\0closed\0pending\0open'
		db:sync_schema()
		db:atomic('r', function()
			assert(rows() == rows0, 'a reorder rewrote the base rows')
			assert(index_order() == '1,2,3', index_order())
			--open is last now, so the row it ranks 3rd is id 2.
			assert(num(db:must_find('t/st', '{}', 'open').id) == 2)
			assert(db:find('t', 'st', 1) == 'closed')
		end)
	end)
end

--COLLATION COVERAGE ---------------------------------------------------------

local LIST = 'list\0open\0pending\0closed'

--a unique index dedups by collation key, so two values that collate alike
--collide even though they are stored differently.
function test.collation_unique_index()
	with_db('collation_unique_index', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'nm', mdbx_type = 'utf8', maxlen = 16, nozero = true,
				not_null = true, mdbx_collation = 'utf8_ai_ci'},
		}, pk = {'id'}})
		db:add_index('t', {'nm', is_unique = true})
		db:insert('t', '{}', {id = 1, nm = 'José'})
		local ok, err = try_mutation(db, db.insert, 't', '{}', {id = 2, nm = 'JOSE'})
		assert(not ok, 'a value colliding under the collation was accepted')
		db:commit()
	end)
end

--a descending collated key reverses the collation order, not the text order.
function test.collation_descending_key()
	with_db('collation_descending_key', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'st', mdbx_type = 'utf8', maxlen = 16, nozero = true,
				not_null = true, mdbx_collation = LIST},
		}, pk = {'id'}})
		db:add_index('t', {'st', desc = {true}})
		db:insert('t', '{}', {id = 1, st = 'open'})
		db:insert('t', '{}', {id = 2, st = 'closed'})
		db:insert('t', '{}', {id = 3, st = 'pending'})
		--closed ranks last, so it comes first when the key is inverted.
		local t = {}
		for _, row in db:each('t/st:desc', '{}') do t[#t+1] = num(row.id) end
		assert(cat(t, ',') == '2,3,1', cat(t, ','))
		db:commit()
	end)
end

--a collated col that is not the leading index col still keys on its
--collation and leaves the leading col's bytes alone.
function test.collation_composite_index()
	with_db('collation_composite_index', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'grp', mdbx_type = 'u32', not_null = true},
			{col = 'st' , mdbx_type = 'utf8', maxlen = 16, nozero = true,
				not_null = true, mdbx_collation = LIST},
		}, pk = {'id'}})
		db:add_index('t', {'grp', 'st'})
		db:insert('t', '{}', {id = 1, grp = 1, st = 'closed'})
		db:insert('t', '{}', {id = 2, grp = 1, st = 'open'})
		db:insert('t', '{}', {id = 3, grp = 2, st = 'pending'})
		local t = {}
		for _, row in db:each('t/grp,st', '{}') do t[#t+1] = num(row.id) end
		assert(cat(t, ',') == '2,1,3', cat(t, ','))
		db:commit()
	end)
end

--a nullable collated col keeps null out of the collation's order entirely.
function test.collation_nullable_index()
	with_db('collation_nullable_index', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'st', mdbx_type = 'utf8', maxlen = 16, nozero = true,
				mdbx_collation = LIST},
		}, pk = {'id'}})
		db:add_index('t', {'st'})
		db:insert('t', '{}', {id = 1, st = 'closed'})
		db:insert('t', '{}', {id = 2, st = null})
		db:insert('t', '{}', {id = 3, st = 'open'})
		local t = {}
		for _, row in db:each('t/st', '{}') do t[#t+1] = num(row.id) end
		assert(cat(t, ',') == '2,3,1', cat(t, ','))
		assert(db:is_null('t', 'st', 2) == true)
		db:commit()
	end)
end

--a stored schema carries its collation, so a db reopened without a paper
--schema still encodes and orders the same way.
function test.collation_stored_schema_only()
	with_db_reopen('collation_stored_schema_only', function(db)
		db:begin'w'
		db:create_table('t', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'st', mdbx_type = 'utf8', maxlen = 16, nozero = true,
				not_null = true, mdbx_collation = LIST},
		}, pk = {'id'}})
		db:add_index('t', {'st'})
		db:insert('t', '{}', {id = 1, st = 'closed'})
		db:insert('t', '{}', {id = 2, st = 'open'})
		db:commit()
	end, function(db)
		db:begin'w'
		local _, schema = db:dbi_schema't'
		assert(schema.fields.st.mdbx_collation == LIST)
		db:insert('t', '{}', {id = 3, st = 'pending'})
		local t = {}
		for _, row in db:each('t/st', '{}') do t[#t+1] = num(row.id) end
		assert(cat(t, ',') == '2,3,1', cat(t, ','))
		db:commit()
	end)
end

--an fk over a collated col repacks the parent key into the child's fk index,
--which only works when both sides key the same way.
function test.collation_fk()
	with_db('collation_fk', function(db)
		db:begin'w'
		db:create_table('parent', {name = 'parent', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'st', mdbx_type = 'utf8', maxlen = 16, nozero = true,
				not_null = true, mdbx_collation = LIST},
		}, pk = {'id'}})
		db:create_table('child', {name = 'child', fields = {
			{col = 'id' , mdbx_type = 'u32', not_null = true},
			{col = 'pid', mdbx_type = 'u32', not_null = true},
		}, pk = {'id'}})
		db:add_fk{table = 'child', cols = {'pid'},
			ref_table = 'parent', ref_cols = {'id'}}
		db:insert('parent', '{}', {id = 1, st = 'open'})
		db:insert('child', '{}', {id = 10, pid = 1})
		local ok = try_mutation(db, db.insert, 'child', '{}', {id = 11, pid = 2})
		assert(not ok, 'an fk to a missing parent was accepted')
		db:commit()
	end)
end

--enum declares a text col ordered by its values and restricted to them.
local function enum_db(db, vals)
	local sc = mdbx_schema()
	sc:import(function()
		import'schema_mdbx'
		tables.t = {
			id, idpk,
			st, enum(vals), ix,
		}
	end)
	db.schema = sc
	db:sync_schema()
	return sc
end

function test.enum_declares_collation_and_check()
	with_db('enum_declares', function(db)
		enum_db(db, 'open pending closed')
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, st = 'closed'})
			db:insert('t', '{}', {id = 2, st = 'open'})
			db:insert('t', '{}', {id = 3, st = 'pending'})
		end)
		db:atomic('r', function()
			local f = db:table_schema't'.fields.st
			assert(f.mdbx_type == 'utf8', f.mdbx_type)
			assert(f.maxlen == 7, tostring(f.maxlen)) --'pending'
			assert(f.nozero == true)
			assert(f.mdbx_collation == 'list\0open\0pending\0closed',
				(f.mdbx_collation:gsub('%z', '|')))
			--stored as text, ordered by the declared order.
			assert(db:find('t', 'st', 1) == 'closed')
			local t = {}
			for _, row in db:each('t/st', '{}') do t[#t+1] = num(row.id) end
			assert(cat(t, ',') == '2,3,1', cat(t, ','))
		end)
		--a value outside the list cannot be written.
		local ok, err = try_mutation(db, db.insert, 't', '{}', {id = 4, st = 'nope'})
		assert(not ok and iserror(err, 'field'), tostring(err))
		assert(err.col == 'st' and err.message == 'enum', tostring(err))
	end)
end

--reads never raise on a value the list does not name: it collates after every
--named one, so it matches nothing, seeking or not.
function test.enum_wrong_value_reads()
	with_db('enum_wrong_value_reads', function(db)
		enum_db(db, 'open pending closed')
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, st = 'open'})
		end)
		db:atomic('r', function()
			assert(db:try_find('t/st', nil, 'nope') == false)
			assert(db:find('t', 'st', 1) == 'open')
		end)
	end)
end

--adding a value relaxes the check and reorders the index, leaving rows alone;
--dropping one that rows still hold is refused.
function test.enum_list_edits()
	with_db('enum_list_edits', function(db)
		enum_db(db, 'open pending closed')
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, st = 'closed'})
			db:insert('t', '{}', {id = 2, st = 'open'})
		end)
		local rows0
		db:atomic('r', function()
			local t = {}
			for _, k, k_sz, v, v_sz in db:each_raw('t') do
				t[#t+1] = ffi.string(k, k_sz)..'='..ffi.string(v, v_sz)
			end
			rows0 = cat(t, ' ')
		end)
		enum_db(db, 'archived open pending closed')
		db:atomic('r', function()
			local t = {}
			for _, k, k_sz, v, v_sz in db:each_raw('t') do
				t[#t+1] = ffi.string(k, k_sz)..'='..ffi.string(v, v_sz)
			end
			assert(cat(t, ' ') == rows0, 'a list edit rewrote the rows')
			assert(db:find('t', 'st', 1) == 'closed')
		end)
		local ok, err = pcall(enum_db, db, 'open pending')
		assert(not ok, 'dropping a value in use was accepted')
		assert(tostring(err):find('enum', 1, true), tostring(err))
		--the refused sync leaves its own paper schema installed; the db still
		--holds what the last accepted one declared.
		enum_db(db, 'archived open pending closed')
		db:atomic('r', function()
			assert(db:find('t', 'st', 1) == 'closed')
		end)
	end)
end

--a value with a space is declared as a table and behaves like any other.
function test.enum_spaced_values()
	with_db('enum_spaced_values', function(db)
		local sc = mdbx_schema()
		sc:import(function()
			import'schema_mdbx'
			tables.t = {
				id, idpk,
				st, enum{'in progress', 'done', 'wont fix'}, ix,
			}
		end)
		db.schema = sc
		db:sync_schema()
		db:atomic('w', function()
			db:insert('t', '{}', {id = 1, st = 'done'})
			db:insert('t', '{}', {id = 2, st = 'in progress'})
			db:insert('t', '{}', {id = 3, st = 'wont fix'})
		end)
		db:atomic('r', function()
			local f = db:table_schema't'.fields.st
			assert(f.maxlen == 11, tostring(f.maxlen)) --'in progress'
			assert(db:find('t', 'st', 2) == 'in progress')
			local t = {}
			for _, row in db:each('t/st', '{}') do t[#t+1] = num(row.id) end
			assert(cat(t, ',') == '2,1,3', cat(t, ','))
			assert(num(db:must_find('t/st', '{}', 'in progress').id) == 2)
		end)
		local ok, err = try_mutation(db, db.insert, 't', '{}',
			{id = 4, st = 'in  progress'})
		assert(not ok and err.message == 'enum', tostring(err))
	end)
end

local function with_row_changes(name, fn)
	with_db(name, function(db, file)
		db:begin'w'
		db:create_table('t', {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v', mdbx_type = 'u32'},
			},
			pk = {'id'},
		})
		db:commit()
		db:open_changes_file(pagesize())
		fn(db, file)
	end)
end

--reader of the changes committed after this call.
local function new_changes_reader(db)
	db:begin'r'
	local txn_id = db:txn_id()
	db:commit()
	return db:read_changes(txn_id)
end

local function check_row_changes(db, batch, ids, names)
	local count = 0
	for name, key in db:each_row_change(batch) do
		count = count + 1
		assert(name == (names and names[count] or 't') and #key == 4)
		local row_id = bit.bswap(cast('const uint32_t*', key)[0])
		assertf(row_id == ids[count], 'change %d: id %d', count, row_id)
	end
	assert(count == #ids)
end

function test.row_changes_read_again()
	with_row_changes('row_changes_read_again', function(db)
		db:begin'r'
		local since_id = db:txn_id()
		db:commit()
		db:begin'w'
		db:insert('t', '{}', {id = 1, v = 10})
		db:insert('t', '{}', {id = 2, v = 20})
		local written_id = db:txn_id()
		db:commit()
		db:begin'r'
		for i = 1, 2 do
			local reader = db:read_changes(since_id)
			local txn_id, batch, gap = reader()
			assert(txn_id == written_id and not gap)
			check_row_changes(db, batch, {1, 2})
			assert(not reader())
		end
		assert(not db:read_changes(written_id)())
		db:commit()
	end)
end

function test.row_changes_nested_commit_and_abort()
	with_row_changes('row_changes_nested_commit_and_abort', function(db)
		local reader = new_changes_reader(db)
		db:begin'w'
		db:insert('t', '{}', {id = 1})
		db:begin'w'
		db:insert('t', '{}', {id = 2})
		db:abort()
		db:begin'w'
		db:insert('t', '{}', {id = 3})
		db:commit()
		db:commit()
		db:begin'w'
		db:insert('t', '{}', {id = 4})
		db:abort()
		db:begin'w'
		db:insert('t', '{}', {id = 5})
		db:commit()
		db:begin'r'
		local txn_id1, batch1 = reader()
		assert(txn_id1)
		check_row_changes(db, batch1, {1, 3})
		local txn_id2, batch2 = reader()
		assert(txn_id2 and txn_id2 > txn_id1)
		check_row_changes(db, batch2, {5})
		assert(not db:exists('t', 2) and not db:exists('t', 4))
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_row_write_paths()
	with_row_changes('row_changes_row_write_paths', function(db)
		local reader = new_changes_reader(db)
		db:begin'w'
		db:put_records('t', '{}', {{id = 1, v = 10}, {id = 2, v = 20}})
		db:commit()
		db:begin'w'
		db:update('t', '{}', {id = 1, v = 11})
		db:upsert('t', '{}', {id = 3, v = 30})
		db:upsert('t', '{}', {id = 3, v = 31})
		local cur = db:cursor't'
		assert(cur:try_find(nil, 2))
		cur:update('v', 21)
		cur:del()
		cur:close()
		assert(db:del('t', 3))
		assert(not db:del('t', 99))
		db:commit()
		db:begin'r'
		local txn_id, batch = reader()
		assert(txn_id)
		check_row_changes(db, batch, {1, 2})
		local txn_id, batch = reader()
		assert(txn_id)
		check_row_changes(db, batch, {1, 3, 3, 2, 2, 3})
		assert(num(db:find('t', 'v', 1)) == 11)
		assert(not db:exists('t', 2) and not db:exists('t', 3))
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_index_cursor_writes()
	with_row_changes('row_changes_index_cursor_writes', function(db)
		db:begin'w'
		local _, _, index_name = db:add_index('t', {'v'})
		db:insert('t', '{}', {id = 1, v = 10})
		db:insert('t', '{}', {id = 2, v = 20})
		db:commit()
		local reader = new_changes_reader(db)
		db:begin'w'
		local cur = db:cursor(index_name)
		assert(cur:try_find(nil, 10))
		cur:update('v', 11)
		cur:close()
		local cur = db:cursor(index_name)
		assert(cur:try_find(nil, 20))
		cur:del()
		cur:close()
		db:commit()
		db:begin'r'
		local txn_id, batch = reader()
		assert(txn_id)
		check_row_changes(db, batch, {1, 2})
		assert(num(db:find('t', 'v', 1)) == 11)
		assert(not db:exists('t', 2) and not reader())
		db:commit()
	end)
end

function test.row_changes_trigger_writes()
	with_db('row_changes_trigger_writes', function(db)
		trigger_table(db, {
			after_insert = {
				function(db, row)
					db:insert('log', '{}', {id = row.id})
				end,
			},
		})
		db:begin'w'
		db:create_table('log', {
			name = 'log',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:commit()
		db:open_changes_file(pagesize())
		local reader = new_changes_reader(db)
		db:begin'w'
		db:insert('t', '{}', {id = 1, val = 'one'})
		db:commit()
		db:begin'r'
		local txn_id, batch = reader()
		assert(txn_id)
		check_row_changes(db, batch, {1, 1}, {'t', 'log'})
		assert(db:exists('t', 1) and db:exists('log', 1))
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_cascade_delete()
	with_row_changes('row_changes_cascade_delete', function(db)
		db:begin'w'
		db:create_table('child', {
			name = 'child',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'parent_id', mdbx_type = 'u32', not_null = true},
			},
			pk = {'id'},
		})
		db:add_fk{
			table = 'child', cols = {'parent_id'},
			ref_table = 't', ref_cols = {'id'}, ondelete = 'cascade',
		}
		db:insert('t', '{}', {id = 1})
		db:insert('t', '{}', {id = 2})
		db:insert('child', '{}', {id = 10, parent_id = 1})
		db:insert('child', '{}', {id = 20, parent_id = 2})
		db:commit()
		local reader = new_changes_reader(db)
		db:begin'w'
		db:del('t', 1)
		db:commit()
		db:begin'r'
		local txn_id, batch = reader()
		assert(txn_id)
		check_row_changes(db, batch, {1, 10}, {'t', 'child'})
		assert(not db:exists('t', 1) and not db:exists('child', 10))
		assert(db:exists('t', 2) and db:exists('child', 20))
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_oversized_nested_abort()
	with_row_changes('row_changes_oversized_nested_abort', function(db)
		local reader = new_changes_reader(db)
		db:begin'w'
		db:insert('t', '{}', {id = 1, v = 10})
		db:begin'w'
		for count = 1, pagesize() do
			db:update('t', '{}', {id = 1, v = count})
		end
		db:abort()
		db:insert('t', '{}', {id = 2, v = 20})
		db:commit()
		db:begin'r'
		local txn_id, batch, gap = reader()
		assert(txn_id and not gap)
		check_row_changes(db, batch, {1, 2})
		assert(num(db:find('t', 'v', 1)) == 10)
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_oversized_transaction_gap()
	with_row_changes('row_changes_oversized_transaction_gap', function(db)
		local reader = new_changes_reader(db)
		db:begin'w'
		db:insert('t', '{}', {id = 1, v = 10})
		db:commit()
		db:begin'r'
		local first_id = reader()
		assert(first_id)
		db:commit()
		db:begin'w'
		for count = 1, pagesize() do
			db:update('t', '{}', {id = 1, v = count})
		end
		local skipped_id = db:txn_id()
		db:commit()
		db:begin'r'
		local txn_id, batch, gap = reader()
		assert(txn_id == skipped_id and skipped_id > first_id)
		assert(batch == nil and gap)
		assert(not reader())
		assert(num(db:find('t', 'v', 1)) == pagesize())
		db:commit()
		db:begin'w'
		db:insert('t', '{}', {id = 2})
		local written_id = db:txn_id()
		db:commit()
		db:begin'r'
		local txn_id, batch, gap = reader()
		assert(txn_id == written_id and not gap)
		check_row_changes(db, batch, {2})
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_untracked_txn_gap()
	with_row_changes('row_changes_untracked_txn_gap', function(db)
		local reader = new_changes_reader(db)
		db:track_row_changes(false)
		db:begin'w'
		db:insert('t', '{}', {id = 1})
		local untracked_id = db:txn_id()
		db:commit()
		db:track_row_changes(true)
		db:begin'r'
		local txn_id, batch, gap = reader()
		assert(txn_id == untracked_id and batch == nil and gap)
		assert(not reader())
		db:commit()
		db:begin'w'
		db:insert('t', '{}', {id = 2})
		local tracked_id = db:txn_id()
		db:commit()
		db:begin'r'
		txn_id, batch, gap = reader()
		assert(txn_id == tracked_id and not gap)
		check_row_changes(db, batch, {2})
		db:commit()
	end)
end

function test.row_changes_wraparound_and_reused_batch()
	with_row_changes('row_changes_wraparound_and_reused_batch', function(db)
		db:begin'r'
		local since_id = db:txn_id()
		db:commit()
		local fast_reader = db:read_changes(since_id)
		db:begin'w'
		db:insert('t', '{}', {id = 1})
		db:commit()
		db:begin'r'
		local first_id, first_batch = fast_reader()
		assert(first_id)
		check_row_changes(db, first_batch, {1})
		db:commit()
		for count = 1, floor(pagesize() / 16) + 1 do
			db:begin'w'
			db:update('t', '{}', {id = 1, v = count})
			db:commit()
			db:begin'r'
			local txn_id, batch, gap = fast_reader()
			assert(txn_id and not gap)
			assert(batch == first_batch)
			check_row_changes(db, batch, {1})
			assert(not fast_reader())
			db:commit()
		end
		db:begin'r'
		local slow_reader = db:read_changes(since_id)
		local txn_id, batch, gap = slow_reader()
		assert(txn_id > first_id and gap)
		check_row_changes(db, batch, {1})
		local txn_id, batch, gap = slow_reader()
		assert(txn_id and not gap)
		check_row_changes(db, batch, {1})
		db:commit()
	end)
end

function test.row_changes_failed_commit_reuses_id()
	with_row_changes('row_changes_failed_commit_reuses_id', function(db)
		local reader = new_changes_reader(db)
		db:begin'w'
		db:insert('t', '{}', {id = 1})
		local failed_id = db:txn_id()
		assert(mdbx.mdbx_txn_break(db.txn) == 0)
		local ok = catch('db', db.commit, db)
		assert(not ok and not db.txn)
		db:begin'r'
		assert(not reader() and not db:exists('t', 1))
		db:commit()
		db:begin'w'
		db:insert('t', '{}', {id = 2})
		assert(db:txn_id() == failed_id)
		db:commit()
		db:begin'r'
		local txn_id1, batch1 = reader()
		assert(txn_id1 == failed_id)
		check_row_changes(db, batch1, {1})
		local txn_id2, batch2 = reader()
		assert(txn_id2 == failed_id)
		check_row_changes(db, batch2, {2})
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_close_and_reopen()
	with_row_changes('row_changes_close_and_reopen', function(db, file)
		local reader = new_changes_reader(db)
		db:begin'w'
		db:insert('t', '{}', {id = 1})
		db:commit()
		db:close()
		assert(not pcall(reader))
		local db = mdbx_open(file)
		db:open_changes_file(pagesize())
		local reader = new_changes_reader(db)
		db:begin'r'
		assert(not reader() and db:exists('t', 1))
		db:commit()
		db:begin'w'
		db:insert('t', '{}', {id = 2})
		db:commit()
		db:begin'r'
		local txn_id, batch = reader()
		assert(txn_id)
		check_row_changes(db, batch, {2})
		db:commit()
		db:close()
	end)
end

function test.row_changes_reader_since_txn_id()
	with_row_changes('row_changes_reader_since_txn_id', function(db)
		local ids = {}
		for id = 1, 3 do
			db:begin'w'
			db:insert('t', '{}', {id = id})
			ids[id] = db:txn_id()
			db:commit()
		end
		db:begin'r'
		local reader = db:read_changes(ids[1])
		local txn_id, batch, gap = reader()
		assert(txn_id == ids[2] and not gap)
		check_row_changes(db, batch, {2})
		txn_id, batch, gap = reader()
		assert(txn_id == ids[3] and not gap)
		check_row_changes(db, batch, {3})
		assert(not reader())
		assert(not db:read_changes(ids[3])())
		local txn_id, batch, gap = db:read_changes(ids[1] - 1)()
		assert(txn_id == ids[1] and not gap)
		check_row_changes(db, batch, {1})
		local txn_id, batch, gap = db:read_changes(ids[1] - 2)()
		assert(txn_id == ids[1] and gap)
		db:commit()
		local update_ids = {}
		for count = 1, floor(pagesize() / 32) + 1 do
			db:begin'w'
			db:update('t', '{}', {id = 1, v = count})
			update_ids[count] = db:txn_id()
			db:commit()
		end
		db:begin'r'
		local txn_id, batch, gap = db:read_changes(ids[3])()
		assert(txn_id > ids[3] + 1 and gap)
		local n = #update_ids
		local reader = db:read_changes(update_ids[n - 2])
		txn_id, batch, gap = reader()
		assert(txn_id == update_ids[n - 1] and not gap)
		check_row_changes(db, batch, {1})
		txn_id, batch, gap = reader()
		assert(txn_id == update_ids[n] and not gap)
		assert(not reader())
		db:commit()
	end)
end

function test.row_changes_commit_wakes_inotify()
	with_row_changes('row_changes_commit_wakes_inotify', function(db, file)
		run(function()
			local f = inotify()
			local wd = f:add_watch(file..'.changes', IN_MODIFY)
			f:settimeout(2, 'r')
			db:begin'w'
			db:insert('t', '{}', {id = 1})
			db:commit()
			local watch, mask = f:read_event()
			assert(watch == wd and mask == IN_MODIFY)
			db:begin'w'
			db:begin'w'
			db:insert('t', '{}', {id = 2})
			db:commit()
			f:settimeout(.01, 'r')
			local ok, err = pcall(f.read_event, f)
			assert(not ok and err.message == 'timeout', tostring(err))
			db:commit()
			f:settimeout(2, 'r')
			watch, mask = f:read_event()
			assert(watch == wd and mask == IN_MODIFY)
			f:close()
		end)
	end)
end

function test.row_changes_other_process_and_old_snapshot()
	with_row_changes('row_changes_other_process_and_old_snapshot',
		function(db, file)
			require'proc'
			local reader = new_changes_reader(db)
			db:begin'r'
			local snapshot_id = db:txn_id()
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
			local exit_code
			run(function()
				local process = exec{
					cmd = {
						exefile(), '-joff', '-lscite', '-e', code,
						'/dev/null', file,
					},
				}
				exit_code = process:wait(10)
				process:forget()
			end)
			assert(exit_code == 0)
			assert(db:txn_id() == snapshot_id)
			assert(not reader() and not db:exists('t', 1))
			db:commit()
			db:begin'r'
			local txn_id, batch, gap = reader()
			assert(txn_id > snapshot_id and not gap)
			check_row_changes(db, batch, {1, 2})
			assert(db:exists('t', 1) and db:exists('t', 2))
			assert(not reader())
			db:commit()
		end)
end

-- callbacks before encoding --------------------------------------------------

local function callback_table(db, spec)
	local sc = mdbx_schema()
	sc.tables.t = spec
	sc.tables.lookup = {
		name = 'lookup',
		fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'v', mdbx_type = 'u32'},
			{col = 'data', mdbx_type = 'utf8', maxlen = 8192},
		},
		pk = {'id'},
		rows = {{1, 1, 'seed'}},
	}
	db.schema = sc
	db:sync_schema()
end

function test.key_defaults_and_column_checks_read_db()
	with_db('key_defaults_and_column_checks_read_db', function(db)
		local defaults = 0
		local function check(v)
			assert(db:find('lookup', 'v', 1) == 1)
			return v > 0
		end
		callback_table(db, {
			name = 't',
			fields = {
				{col = 'a', mdbx_type = 'u32', not_null = true, check_fn = check},
				{col = 'b', mdbx_type = 'u32', not_null = true,
					check_fn = check, default_fn = function()
						defaults = defaults + 1
						return db:find('lookup', 'v', 1)
					end},
				{col = 'v', mdbx_type = 'u32', check_fn = check},
				{col = 'w', mdbx_type = 'u32', check_fn = check},
			},
			pk = {'a', 'b'},
		})
		db:begin'w'
		db:insert('t', '{}', {a = 6, v = 20, w = 30})
		local v, w = db:find('t', 'v w', 6, 1)
		assert(v == 20 and w == 30 and defaults == 1)
		db:upsert('t', '{}', {a = 6, v = 40})
		v, w = db:find('t', 'v w', 6, 1)
		assert(v == 40 and w == 30 and defaults == 2)
		assert(db:del('t', 6, 1))
		assert(defaults == 2)
		db:commit()
	end)
end

function test.row_check_and_on_update_read_db()
	with_db('row_check_and_on_update_read_db', function(db)
		callback_table(db, {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v', mdbx_type = 'u32', on_update_fn = function()
					return db:find('lookup', 'v', 1) + 10
				end},
			},
			pk = {'id'},
			row_check_fn = function(row)
				assert(db:exists('lookup', 1))
				return row.v > 0
			end,
		})
		db:begin'w'
		db:insert('t', '{}', {id = 6, v = 60})
		db:update('t', '{}', {id = 6})
		assert(db:find('t', 'v', 6) == 11)
		local cur = db:cursor't'
		assert(cur:try_find(nil, 6))
		cur:update('v', 20)
		cur:close()
		assert(db:find('t', 'v', 6) == 11)
		assert(not db:exists('t', 1))
		db:commit()
	end)
end

function test.row_callbacks_keep_encoded_key_values()
	with_db('row_callbacks_keep_encoded_key_values', function(db)
		callback_table(db, {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'part', mdbx_type = 'u32', not_null = true,
					maxlen = 2, fixed = true},
				{col = 'v', mdbx_type = 'u32'},
			},
			pk = {'id', 'part'},
			triggers = {
				before_insert = {function(db, row)
					assert(row.id == 6)
					row.part[1] = 99
				end},
				before_update = {function(db, old, row)
					assert(old.id == 6 and row.id == 6)
					old.part[1] = 88
					row.part[1] = 99
				end},
			},
			row_check_fn = function(row)
				return row.id == 6 and row.part[1] == 1
			end,
		})
		db:begin'w'
		local part = {1, 2}
		db:insert('t', '{}', {id = 6.75, part = part, v = 10})
		assert(part[1] == 1)
		assert(db:find('t', 'v', 6, part) == 10)
		db:update('t', '{}', {id = 6.75, part = part, v = 20})
		assert(part[1] == 1)
		assert(db:find('t', 'v', 6, part) == 20)
		db:commit()
	end)
end

function test.put_records_callbacks_read_and_write_db()
	with_db('put_records_callbacks_read_and_write_db', function(db)
		local calls = 0
		local data = ('x'):rep(4096)
		callback_table(db, {
			name = 't',
			fields = {
				{col = 'id', mdbx_type = 'u32', not_null = true},
				{col = 'v', mdbx_type = 'u32', default_fn = function()
					calls = calls + 1
					db:upsert('lookup', '{}', {id = 1, v = 1, data = data})
					return 99
				end, check_fn = function(v)
					assert(db:find('lookup', 'v', 1) == 1)
					return v > 0
				end},
				{col = 'w', mdbx_type = 'u32'},
			},
			pk = {'id'},
		})
		db:begin'w'
		local rows = {{id = 6, w = 60}, {id = 7}, {id = 8, v = null}}
		db:put_records('t', '{}', rows)
		assert(calls == 2 and rows[1].v == nil and rows[2].v == nil)
		assert(db:find('t', 'v', 6) == 99)
		assert(db:find('t', 'w', 6) == 60)
		assert(db:find('t', 'v', 7) == 99)
		assert(db:is_null('t', 'w', 7))
		assert(db:is_null('t', 'v', 8))
		assert(not db:exists('t', 1))
		assert(db:find('lookup', 'data', 1) == data)
		db:commit()
	end)
end

-- files ----------------------------------------------------------------------

local file_table = {name = 't', fields = {
	{col = 'id', mdbx_type = 'u32', not_null = true},
	{col = 'f' , mdbx_type = 'file', maxlen = 1024},
	{col = 'g' , mdbx_type = 'file', maxlen = 1024},
	{col = 'v' , mdbx_type = 'u32'},
}, pk = {'id'}}

local function with_files_db(name, f)
	local files_dir
	with_db(name, function(db, file)
		files_dir = mdbx_files_dir(file)
		db:atomic('w', db.create_table, db, 't', file_table)
		f(db, file)
	end)
	rm_rf(files_dir)
end

function test.files_write_free_and_collect()
	with_files_db('files_write_free_and_collect', function(db)
		local pf1 = db:save_file('one', 'txt')
		local path1 = db:file_path(pf1.file_name)
		assert(load(path1) == 'one')
		db:atomic('w', db.insert, db, 't', '{}',
			{id = 1, f = {file = pf1, name = 'a.txt'}})
		assert(pf1.committed and not pf1.owner)
		local v = db:atomic('r', db.find, db, 't', 'f', 1)
		assert(v.file_name == pf1.file_name and v.name == 'a.txt' and not v.file)

		--keep the file when another col or the file metadata changes.
		db:atomic('w', db.update, db, 't', '{}', {id = 1, v = 5})
		db:atomic('w', db.update, db, 't', '{}',
			{id = 1, f = update({}, v, {name = 'b.txt'})})
		db:collect_freed_files()
		assert(exists(path1))
		assert(db:atomic('r', db.find, db, 't', 'f', 1).name == 'b.txt')

		--ordinary commits leave the old file for explicit collection.
		local pf2 = db:save_file('two', 'txt')
		db:atomic('w', db.update, db, 't', '{}', {id = 1, f = {file = pf2}})
		db:atomic('w', db.update, db, 't', '{}', {id = 1, v = 6})
		assert(exists(path1))
		db:collect_freed_files()
		assert(not exists(path1))
		assert(db:atomic('r', db.table_entries, db, '$freed_files') == 0)

		local path2 = db:file_path(pf2.file_name)
		local pf2b = db:save_file('two-b')
		db:atomic('w', function()
			local cur = db:cursor't'
			assert(cur:try_find(nil, 1))
			cur:update('{}', {f = {file = pf2b}})
		end)
		db:collect_freed_files()
		assert(not exists(path2))

		local path2b = db:file_path(pf2b.file_name)
		db:atomic('w', db.del, db, 't', 1)
		db:collect_freed_files()
		assert(not exists(path2b))

		local pf3 = db:save_file('three')
		db:atomic('w', db.insert, db, 't', '{}', {id = 2, f = {file = pf3}})
		local pf4 = db:atomic('r', function()
			return db:copy_file(db:find('t', 'f', 2).file_name)
		end)
		db:atomic('w', db.insert, db, 't', '{}', {id = 3, f = {file = pf4}})
		assert(load(db:file_path(pf4.file_name)) == 'three')
	end)
end

function test.files_rollback()
	with_files_db('files_rollback', function(db)
		local pf, path, path2
		with_owner(function()
			pf = db:save_file('data', 'bin')
			path = db:file_path(pf.file_name)
			--reuse the pending file after aborting the nested transaction.
			db:atomic('w', function()
				assert(not pcall(db.atomic, db, 'w', function()
					db:insert('t', '{}', {id = 1, f = {file = pf}})
					error'rollback'
				end))
				db:insert('t', '{}', {id = 2, f = {file = pf}})
			end)
			assert(pf.committed)
			--the owner removes the pending file after the outer transaction aborts.
			local pf2 = db:save_file('data2')
			assert(not pcall(db.atomic, db, 'w', function()
				db:insert('t', '{}', {id = 3, f = {file = pf2}})
				error'rollback'
			end))
			assert(not pf2.committed)
			path2 = db:file_path(pf2.file_name)
			assert(exists(path2))
		end)
		assert(exists(path) and not exists(path2))
		assert(not db:atomic('r', db.exists, db, 't', 1))
	end)
end

function test.files_schema_changes()
	with_files_db('files_schema_changes', function(db)
		local pf1, pf2 = db:save_file'1', db:save_file'2'
		local path1 = db:file_path(pf1.file_name)
		local path2 = db:file_path(pf2.file_name)
		db:atomic('w', db.insert, db, 't', '{}',
			{id = 1, f = {file = pf1}, g = {file = pf2}})
		--drop f and change g to JSON. Both files should be removed.
		db:atomic('w', db.alter_table, db, 't', {name = 't', fields = {
			{col = 'id', mdbx_type = 'u32', not_null = true},
			{col = 'g' , mdbx_type = 'json', maxlen = 1024},
		}, pk = {'id'}})
		assert(db:atomic('r', db.is_null, db, 't', 'g', 1))
		db:collect_freed_files()
		assert(not exists(path1) and not exists(path2))
		db:atomic('w', db.update, db, 't', '{}', {id = 1, g = {x = 1}})
		db:atomic('w', db.alter_table, db, 't', file_table)
		assert(db:atomic('r', db.is_null, db, 't', 'g', 1))
		db:atomic('w', db.alter_table, db, 't', file_table)
		local pf3 = db:save_file'3'
		local path3 = db:file_path(pf3.file_name)
		db:atomic('w', db.update, db, 't', '{}', {id = 1, f = {file = pf3}})
		db:atomic('w', db.drop_table, db, 't')
		db:atomic('w', db.create_table, db, 't', file_table)
		db:collect_freed_files()
		assert(not exists(path3))
	end)
end

function test.files_old_reader_and_backup_lock()
	with_files_db('files_old_reader_and_backup_lock', function(db, file)
		require'proc'
		local pf = db:save_file'x'
		local path = db:file_path(pf.file_name)
		db:atomic('w', db.insert, db, 't', '{}', {id = 1, f = {file = pf}})
		--another process frees the file and commits while this process reads
		--an older snapshot.
		local code = [[
require'mdbx_schema'
local db = mdbx_open(arg[1])
db:atomic('w', db.update, db, 't', '{}', {id = 1, f = null})
db:collect_freed_files()
db:close()
]]
		local function run_other()
			local exit_code
			run(function()
				local process = exec{cmd = {exefile(), '-joff', '-lscite',
					'-e', code, '/dev/null', file}}
				exit_code = process:wait(10)
				process:forget()
			end)
			assert(exit_code == 0)
		end
		db:begin'r'
		run_other()
		assert(db:find('t', 'f', 1).file_name == pf.file_name)
		assert(load(path) == 'x')
		db:commit()
		--collection returns while the backup lock is held.
		local dir_file = db:lock_files()
		db:collect_freed_files()
		assert(exists(path))
		dir_file:close()
		db:collect_freed_files()
		assert(not exists(path))
		assert(db:atomic('r', db.table_entries, db, '$freed_files') == 0)
	end)
end

function test.files_collect_at_open()
	with_files_db('files_collect_at_open', function(db, file)
		local pf1, pf2 = db:save_file'1', db:save_file'2'
		local path1, path2 = db:file_path(pf1.file_name), db:file_path(pf2.file_name)
		db:atomic('w', db.insert, db, 't', '{}',
			{id = 1, f = {file = pf1}, g = {file = pf2}})
		db:atomic('w', db.del, db, 't', 1)
		db:close()

		--an interrupted collection may leave a row for a file already removed.
		rmfile(path1)
		local ro_db = assert(mdbx_open(file, {readonly = true}))
		assert(ro_db:atomic('r', ro_db.table_entries, ro_db, '$freed_files') == 2)
		assert(exists(path2))
		ro_db:close()

		local reopened = assert(mdbx_open(file))
		assert(not exists(path1) and not exists(path2))
		assert(reopened:atomic('r', reopened.table_entries, reopened, '$freed_files') == 0)
		reopened:close()
	end)
end

local name = ...
if name == 'mdbx_schema_test' then name = nil end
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
