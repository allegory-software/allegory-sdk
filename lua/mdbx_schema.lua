--[[

	MDBX relational model.
	Written by Cosmin Apreutsei. Public Domain.

FEATURES
	- scalars: 8, 16, 32 bit int signed/unsigned; 32 and 64 bit floats; bool.
	- arrays: fixed-size and variable-size.
	- table/index keys: composite, with per-field ascending/descending order.
	- null support (nulls sort first).
	- auto-increment primary keys.
	- indexes: unique and non-unique, utf-8 ai_ci, nullable columns.
	- foreign keys: cascade or set-null on delete; enforced on insert/update.
	- triggers: Lua functions in schema fired before/after insert/update/delete.
	- column and row checks: Lua expressions stored in the db and enforced on writes.
	- stored generated columns, generated via Lua functions declared in schema.
	- automatic schema migration: run DDL to sync stored schema to paper schema.
	- schema validation on table open: stored schema must match paper schema.
	- row change notifications.
LIMITATIONS
	- varsize columns must have `nozero` (no embedded \0) to be used in indexes.
	- unique indexes don't check rows with a null in an indexed column.
	- primary key columns must be `not_null`.
	- primary keys are immutable!
	- pk columns cannot have a collation.
	- fks: only to pk columns, no "restrict", no "onupdate" (pk is immutable).
	- schema layouting errors are non-recoverable.
TABLES
	There can be 3 types of tables in the same database:
	1) raw tables without a schema, to be used only with raw methods.
	2) tables with a static declared-in-code paper schema (see schema.lua).
	can only be created/restructured via sync_schema() and when opened the
	on-disk schema must match the paper schema or dbi_schema() raises.
	this is how you get declarative schemas with automatic schema migration.
	3) tables without a paper schema, created with create_table() and
	restructured manually via DDL ops, since there's no blueprint to sync to.

This API extends the API in mdbx.lua so start there.

SCHEMA
	mdbx_schema      () -> schema                     create an MDBX paper schema
	mdbx_{default,check,row_check,gen,on_update}_env  env for *_expr
DDL
	db:[try_]dbi      (name|dbi) -> dbi             open existing table (once)
	db:[try_]dbi_schema (name|dbi) -> dbi,schema    open table and require schema
	db:table_schema   (name|dbi) -> table_schema    get table schema (if any)
	db:create_table   (name, schema_spec)           create table; no ixs/fks
	db:alter_table    (name|dbi, schema_spec)       change field types/attrs
	db:drop_table     (name|dbi)                    drop table and its ixs/fks
	db:rename_table   (name|dbi, new_name)          rename table (and its ixs)
	db:rename_column  (name|dbi, old_col, new_col)  rename column (and related ixs)
	db:add_index      (name|dbi, ix_spec)           add index
	db:drop_index     (ix_name)                     drop index
	db:add_fk         (fk_spec)                     add foreign key constraint
	db:drop_fk        (table_name, fk_name)         drop fk; name='col1,col2...'
	db:sync_schema    ([schema|db], [opt])          migrate schema to .schema
	db:extract_schema () -> schema                  extract schema
	db:schema_diff    () -> diff                    diff stored vs .schema
CURSORS
	db:cursor         (name|dbi) -> cur              create cursor
UPDATE
	db:insert         (name|dbi, [cols], keysvals...) -> seq  insert
	db:update         (name|dbi, [cols], keysvals...)         update (must exist)
	db:upsert         (name|dbi, [cols], keysvals...)         insert or update
	db:del            (name|uk_name|dbi, keys...) -> deleted  delete
	db:put_records    (name|dbi, [cols, ]{keysvals1,...})     bulk put
	cur:update        ([val_cols], vals...)                   update current
	cur:del           ()                                      delete current
NAVIGATION
	db:each[_reverse]       (name|dbi, [val_cols]) -> iter() -> cur, keysvals...
	cur:[must_|try_]move    (op, [val_cols]) -> keysvals...
	cur:[must_|try_]first   ([val_cols]) -> keysvals...
	cur:[must_|try_]last    ([val_cols]) -> keysvals...
	cur:[must_|try_]next    ([val_cols]) -> keysvals...
	cur:[must_|try_]prev    ([val_cols]) -> keysvals...
	cur:[must_|try_]current ([val_cols]) -> keysvals...
	cur:each_current_dup    ([val_cols]) -> iter() -> cur, keysvals...
	cur:is_null             (col) -> is_null, [reason]
LOOKUP
	db:[must_|try_]find     (name|dbi, [val_cols], keys...) -> vals...
	db:is_null              (name|dbi, col, keys...) -> is_null, [reason]
	db:exists               (name|dbi, keys...) -> record_exists
	cur:[must_|try_]find    ([val_cols], keys...) -> vals...
ENCODING / DECODING
	db:decode_kv   (name|dbi, k,k_sz, v,v_sz, [val_cols]) -> keysvals...
	cur:decode_kv  (k,k_sz, v,v_sz, [val_cols]) -> keysvals...
	db:col_decoder (schema, col, ix_key, pk, get_base_val) -> get()
	db:key_encoder (schema, cols, key_schema, ix_key, pk, get_base_val) -> enc()
FILES
	db:save_file  (s | read, [ext]) -> pf     save a file before a write txn
	db:copy_file  (file_name, [dst_db]) -> pf copy a stored file in a read txn
	db:file_path  (file_name) -> path         path of a stored file
	db:lock_files () -> dir_file              pause file removal for a backup
	db:collect_freed_files()                  collect freed files; call outside a txn
	mdbx_files_dir(db_file) -> dir            dir of the stored files
	mdbx_copy_files(src_db_file, dst_db_file, [link_db_file]) -> dir
	- when link_db_file is given, hard-link unchanged files from its files dir.
	- write {file = pf, ...} into a file col; it is stored with `file_name`.
	- a stored value can only be written back into its own cell.
ROW CHANGE NOTIFICATIONS
	db:open_changes_file (size)                open shared row changes file
	db:track_row_changes (false|true)          disable/enable recording
	db:read_changes (since_txn_id) -> reader   reset shared buffer reader
	reader() -> txn_id,batch,gap | txn_id,nil,true | nil
	db:each_row_change (batch, [tables]) -> iter() -> table_name,pk
LOW-LEVEL / INTEGRATION API
	MDBX_MAX_KEY_SIZE
	mdbx_collate_value()
	mdbx_encode_key()
	mdbx_encode_key_prefix()
	mdbx_key_reencode()
	db:check_row()
	db:check_col()

COLUMNS LISTS & IN/OUT VALUES FORMATS

	cols format   |  vals...              | keysvals...
	--------------+-----------------------+------------
	nil           |  col1_val,...         | keycol1_val,..., col1_val,...
	'col1 ...'    |  col1_val,...         | keycol1_val,..., col1_val,...
	'[col1 ...]'  |  {col1_val,...}       | {keycol1_val,..., col1_val,...}
	'{col1 ...}'  |  {col1=col1_val,...}  | {keycol1=keycol1_val,col1=col1_val}

INDEX QUERYING

	All query ops that return values accept index tables named TABLE/COL1,COL2
	as input and lookup and decode values form the base table automatically.

SCHEMA SPEC (create_table, alter_table; * = shared semantics with ui*.js)

	schema_spec: {
		fields = {field1, ...},
		pk = {'col1', ...},
		row_check_expr = expr,
		row_check_fn = fn,
		row_check_error = message,
	}

	field: {
		col = name,                 column name
	LAYOUT
		mdbx_type = type,         'u32|i32|u8|i8|u16|i16|f32|f64|utf8|binary|json|file|bool'
	*	not_null = true,            reject null values
	*	maxlen = N,                 maximum string bytes or array elements
		nozero = true,              reject \0 bytes or zero array elements
		fixed = true,               require exactly maxlen bytes or elements
		mdbx_collation = signature, index key order: 'utf8_ai_ci' or 'list\0item...'
	*	scale = N,                  100 means 1234 represents 12.34
	AUTOMATION
		auto_increment = true,      assign next sequence value if omitted
		default_expr = expr,        default expression for an omitted value
		default_fn = fn,            default function for an omitted value
		on_update_expr = expr,      set value when row is updated
		on_update_fn = fn,          function form of on_update_expr
		gen_expr = expr,            generate value from the row
		gen_fn = fn,                function form of gen_expr
		gen_fn_version = N,         bump to rewrite stored generated values
		check_expr = expr,          reject value when the expression is false
		check_fn = fn,              function form of check_expr
		check_error = message,      error text when a check fails
	}

IX & FK SPEC

	NOTE: ixs and fks are NOT part of schema_spec! add them after create_table
	via add_index/add_fk.

	ix_spec:  {'col1', 'col2', ..., [is_unique=true]}
	fk_spec:  {table='t', cols={'col',...}, ref_table='r', ref_cols={'col',...},
					[ondelete='cascade'|'set null'], [onupdate='cascade']}

PAPER-SCHEMA HELPERS (schema_mdbx.lua)

	client_default  (js_expr)                      client-side default
	server_default  (expr|fn)                      server-side default
	check           (expr|fn, [error_message])     column constraint
	row_check       (expr|fn, [error_message])     table constraint
	on_update       (expr|fn)                      server-side update value
	as              (expr|fn) or (version, fn)     generated column value
	enum            (values)                       ordered and checked text type
	sort_order      (values)                       declared-order text collation
	hash            (size)                         fixed-size binary type
	maxlen          (n)                            set maximum field length
	virtual                                        leading table marker
	members                                        leading table marker: link
	                                               table rowset is members_rowset
	members_of      (fk_col, field_name)           leading link table flag: adds
	                                               an id_list field to the table
	                                               rowset of fk_col's ref table
TRIGGERS

	table_schema.triggers = {
		{before|after}_insert = {fn1,...},  -- fn(db, new_row)
		{before|after}_update = {fn1,...},  -- fn(db, old_row, new_row)
		{before|after}_delete = {fn1,...},  -- fn(db, old_row)
	}

	- `new_row` and `old_row` have `null` for nulls. setting a col to nil
	  in `new_row` sets default, applied before gen_fns and row checks.
	- key cols are read-only: the key is encoded before the before-triggers
	  run, so assigning to one in `new_row` is ignored.
	- in before_update and before_delete, never write the same row through
	  the database, even indirectly. In before_update edit new_row instead.
	  Writes to other rows are allowed. This is unchecked. Violating it can
	  corrupt indexes.
	- slows down inserts and deletes (one row decoding per row).

CHECK CONSTRAINTS

	- declared in paper schema with `check(expr|fn, [error_message])`, where an
	  expression sees the column value as `v` and `fn(v) -> truthy`.
	- `row_check(expr|fn, [error_message])` is the table-level form, where an
	  expression sees the complete row as `row` and `fn(row) -> truthy`.
	- expressions are stored and enforced with or without a paper schema;
	  functions are paper-only.
	- column checks are not called for a null value; row checks see `null`.
	- column checks run wherever the column is encoded, lookup keys included.
	- row checks run on structured writes, after before-triggers and gen_fns.
	- existing rows are validated when `expr` changes.

DEFAULTS

	- `client_default(js_expr)` sets the client-side default: a JS expression
	  evaluated for each new row, e.g. `client_default"'RON'"`.
	- `server_default(expr|fn)` sets the server default. expr can use `f`
	  to get field attributes and may call `now()`; `fn(f) -> val|nil`.
	- expr is stored in DB; fn is paper-schema only. you can't have both.

GENERATED COLUMNS

	- `as(expr|fn)` or `as(version, fn)`, where expr can use `row` and `null`,
	  and `fn(row, db) -> val|nil` (nil means set default).
	- expr is stored in DB; fn is paper-schema only. changing expr recomputes
	  stored rows; changing fn requires bumping its version to recompute them.
	- called on every insert, update, and table restructuring, so must be pure!
	- not for pk columns, but indexable.
	- slows down inserts (one row re-encoding per row).

ON-UPDATE COLUMNS

	- `on_update(expr|fn)`, where expr can use `f` to get field attributes and
	  may call `now()`, and `fn(f) -> val|nil` (nil means set default).
	- expr is stored in DB; fn is paper-schema only. you can't have both.
	- set on every structured update, ahead of before-triggers, so that a
	  trigger can override the value; inserts use the default instead.
	- must not touch the db: it runs while the write holds shared buffers.
	- not for pk columns.

FILES

	Large immutable files can be stored in the filesystem outside the db using
	file fields and the files API. This has many advantages:
	- db stays small, so db incremental backup which sweeps the db stays fast.
	- files can be viewed and processed with external tools directly.
	- files get efficient remote incremental backups via rsync --dest-dir.
	- files are saved outside txn which keeps write txns short.
	- files get ACID: each saved file gets a unique name and unreachable files
	  are only deleted when no txn can reach them.

STATE

	db.schema.tables[table_name] -> paper_schema
		- db.schema itself is a schema object, see schema.lua.
		- layouting and compiling add many fields to it but *not* mutable state.
		so it is seen as global-shared (DDL is forbidden on paper schemas).
	table_schema.indexes -> {ix_schema1,...,[ix_name]=ix_schema}
		- all index schemas shared by ixs and fks (runtime).
	index_schema.val_schema -> table_schema
		- used by index lookup (runtime).
	table_schema.ref_fks[table_name/fk_name] -> fk (runtime) | true (stored).
		- reverse fk declarations used by fk enforcement.
	fk.index -> index_schema
		- used by fk enforcement (runtime).
	db.live_schema[table_name|index_name] -> paper_schema | stored_schema
	db.dirty_schema[table_name|index_name] -> true
		- live schema cache managed by dbi_schema() and DDL ops (transactional).
		- dirty_schema is used to invalidate DDL-modified schemas on txn end.

	TODO: nothing invalidates live_schema when another process commits DDL.
	When another process alters, renames or drops a table without a paper
	schema, this process keeps the old stored schema and decodes rows with
	the old layout. Fix: the code increments a counter in $schema in every
	DDL txn; at txn begin the code compares it with the value cached in the
	db and clears live_schema when they differ. dbis needs clearing on the
	same signal: MDBX looks up a cached DBI handle by name on first use in
	each txn, so after another process renames or drops the table, ops on
	the handle fail with MDBX_BAD_DBI, and after a drop and a re-create
	under the same name, the handle opens the new table.

SCHEMA LOADING STEPS

	- load stored schema (already layouted); must be present.
	- look up paper schema and layout it (which also layouts its indexes).
	- if both present, compare and use paper schema as live schema.
	- if paper schema missing, use stored schema as live schema.
	- compile live schema (which compiles its indexes and fks).
	- register live schema in live cache along with its indexes.

]]

if not ... then require'mdbx_schema_test'; return end

require'mdbx'
require'utf8proc'
require'json' -- for null
require'schema'
local C = ffi.load'mdbx_schema' --see src/c/mdbx_schema/mdbx_schema.c

local
	assertf, assert, typeof, num, copy, cast, memcmp, min, null, select =
	assertf, assert, typeof, num, copy, cast, memcmp, min, null, select

assert(ffi.abi'le')

local Db = mdbx_db
local Cur = mdbx_cursor
local MS = {} --schema class for mdbx_schema()
local COLS = {} --unique key for keeping concat cols

MDBX_MAX_KEY_SIZE = mdbx_max_key_size()

--ERROR HANDLING -------------------------------------------------------------

function Db:check_row(event, tab, ret, ...)
	if ret then return ret, ... end
	local e = error_for('row', self, event, ...)
	e.table = tab
	self:abort()
	error(e)
end

function Db:check_col(event, tab, col, ret, ...)
	if istab(event) then
		return self:check_schema(event.event, event.table, col, ret, '%s', ...)
	end
	if ret then return ret end
	local e = error_for('field', self, event, ...)
	e.table = tab
	e.col = col
	self:abort()
	error(e)
end

--uk/pk failures add e.cols to the error to know which fields are duplicated.
local function check_key(self, event, schema, key_schema, ret, err)
	if ret or err ~= 'already_exists' then
		return self:check_row(event, schema.name, ret, err)
	end
	local e = error_for('row', self, event, err)
	e.table = schema.name
	e.cols = key_schema.key_cols
	self:abort()
	error(e)
end

--DML GLOBAL SHARED BUFFERS --------------------------------------------------

local key_rec_buffer = u8a(MDBX_MAX_KEY_SIZE)
local key_decode_buffer = u8a(MDBX_MAX_KEY_SIZE)
local val_rec_buffer = buffer()

--an op that calls user code while holding a record takes its buffers from
--here, because user code can run nested ops. an op that raises leaves its
--buffers to the gc.
local free_key_rec_buffers = {} --{u8a(MDBX_MAX_KEY_SIZE), ...}
local free_val_rec_buffers = {} --{buffer(), ...}

local function take_key_rec_buffer()
	return pop(free_key_rec_buffers) or u8a(MDBX_MAX_KEY_SIZE)
end

local function take_val_rec_buffer()
	return pop(free_val_rec_buffers) or buffer()
end

--ROW ENCODING & DECODING ----------------------------------------------------

cdef[[
typedef int8_t   i8;
typedef int16_t  i16;
typedef int32_t  i32;
typedef uint8_t  bool8;
typedef uint8_t  u8;
typedef uint16_t u16;
typedef uint32_t u32;
typedef float    f32;
typedef double   f64;

typedef enum schema_col_type {
	schema_col_type_i8,
	schema_col_type_i16,
	schema_col_type_i32,
	schema_col_type_u8,
	schema_col_type_u16,
	schema_col_type_u32,
	schema_col_type_f32,
	schema_col_type_f64,
} schema_col_type;

typedef struct schema_col {
	int   len; // for varsize cols it means max len.
	bool8 fixed_size; // fixed-size array or varsize.
	bool8 descending; // for key cols
	bool8 nullable; // for key cols
	u8    type; // schema_col_type
	u8    elem_size_shift; // computed
	bool8 fixed_offset; // computed: decides what the .offset field means
	int   offset; // computed: a static offset or the offset where the dyn. offset is.
} schema_col;

typedef struct schema_table {
	schema_col* key_cols;
	schema_col* val_cols;
	u16  n_key_cols;
	u16  n_val_cols;
	u8   dyn_offset_size; // 1,2,4
} schema_table;

int schema_key_cmp_rec(const MDBX_val* a, const MDBX_val* b);

int schema_val_is_null(schema_table* tbl, int col_i,
	const void* rec, int rec_size
);

int schema_key_has_null(schema_table* tbl, const void* rec);

int schema_get_key(schema_table* tbl, int col_i,
	const void* rec, int rec_size,
	u8* out, int out_size,
	const u8** pout,
	const u8** pp
);

int schema_get_key_rec(schema_table* tbl, int col_i,
	const MDBX_val* rec,
	u8* out, int out_size,
	const u8** pout,
	const u8** pp
);

int schema_get_val(schema_table* tbl, int col_i,
	const void* rec, int rec_size,
	const u8** pout
);

int schema_get_val_rec(schema_table* tbl, int col_i,
	const MDBX_val* rec,
	const u8** pout
);

int schema_key_add(schema_table* tbl, int col_i,
	void* rec, int rec_buf_size, int val_len,
	int offset
);

void schema_key_pad(const void* data, int size, void* out, int out_size);

int schema_key_add_key_rec(schema_table* tbl, int col_i,
	void* rec, int rec_buf_size, int offset,
	schema_table* src_tbl, int src_col_i, const MDBX_val* src_rec
);

int schema_key_add_val_rec(schema_table* tbl, int col_i,
	void* rec, int rec_buf_size, int offset,
	schema_table* src_tbl, int src_col_i, const MDBX_val* src_rec
);

int schema_key_reencode(
	schema_table* fk_ix, schema_table* parent,
	const void* fk_key, int fk_key_size,
	void* out, int out_size
);

int schema_key_reencode_rec(
	schema_table* fk_ix, schema_table* parent,
	const MDBX_val* fk_key, MDBX_val* out,
	void* out_data, int out_size
);

int schema_val_add_start(schema_table* tbl,
	void* rec, int rec_buf_size
);

int schema_val_add(schema_table* tbl, int col_i,
	void* rec, int rec_buf_size, int val_len
);

void schema_sort_u32_be(void* buf, void* tmp, size_t n);
int schema_find_u32_be(const void* buf, size_t n, const void* key);
]]

mdbx_schema_sort_u32_be = C.schema_sort_u32_be
mdbx_schema_find_u32_be = C.schema_find_u32_be

local col_ct = {
	utf8 = 'u8',
	binary = 'u8',
	json = 'u8',
	file = 'u8',
	bool = 'u8',
}

local schema_col_types = {
	i8     = C.schema_col_type_i8,
	i16    = C.schema_col_type_i16,
	i32    = C.schema_col_type_i32,
	u8     = C.schema_col_type_u8,
	u16    = C.schema_col_type_u16,
	u32    = C.schema_col_type_u32,
	f32    = C.schema_col_type_f32,
	f64    = C.schema_col_type_f64,
	utf8   = C.schema_col_type_u8,
	binary = C.schema_col_type_u8,
	json   = C.schema_col_type_u8,
	file   = C.schema_col_type_u8,
	bool   = C.schema_col_type_u8,
}

local function key_field(schema, col)
	local f = schema.fields[col]
	local ki = f.key_index
	if f and ki then return f end
	assertf(f, 'unknown field: %s.%s', schema.name, col)
	assertf(ki, 'not a key field: %s.%s', schema.name, col)
end

local function val_field(schema, col)
	local f = schema.fields[col]
	local vi = f and f.val_index
	if f and vi then return f, vi end
	assertf(f, 'unknown field: %s.%s', schema.name, col)
	assertf(vi, 'not a value field: %s.%s', schema.name, col)
end

local m_cols_list = memoize(function(cols)
	if cols:starts'[' then
		assert(cols:ends']')
		cols = cols:sub(2, -2)
	elseif cols:starts'{' then
		assert(cols:ends'}')
		cols = cols:sub(2, -2)
	end
	local t = collect(words(cols))
	assert(#t > 0)
	for i,col in ipairs(t) do t[col] = i end
	t[COLS] = cat(t, ',')
	return t
end)
local function cols_list(cols)
	if not cols then return nil, nil end
	if cols == '[]' then return nil, '[]' end
	if cols == '{}' then return nil, '{}' end
	local as = cols:starts'[' and '[]' or cols:starts '{' and '{}' or nil
	return m_cols_list(cols), as
end

local function check_cols(schema, cols, vals)
	if cols then
		for _,col in ipairs(cols) do
			assertf(schema.fields[col], 'unknown field: %s.%s', schema.name, col)
		end
	elseif vals then
		for col in pairs(vals) do
			if isstr(col) then
				assertf(schema.fields[col], 'unknown field: %s.%s', schema.name, col)
			end
		end
	end
end

local function select_col(cols, as, col, ...)
	if as == '{}' then
		local t = ...
		return t[col]
	else
		local i = cols[col]
		if not i then return end
		if as == '[]' then
			local t = ...
			return t[i]
		else
			return (select(i, ...))
		end
	end
end

local function resolve_null_val(schema, f)
	if f.default_fn then
		return f.default_fn(f)
	end
end

local function field_check_error(f)
	return f.check_error
		or f.check_expr and 'check: '..f.check_expr
		or 'check'
end

local function resolve_row_val(schema, f, val)
	if val == nil then val = resolve_null_val(schema, f) end
	return val == nil and null or val
end

--`row` uses `null` for null, so a col set to nil by a trigger takes its
--default here, before gen_fns and row checks.
local function resolve_row_defaults(schema, row)
	for _, f in ipairs(schema.val_fields) do
		row[f.col] = resolve_row_val(schema, f, row[f.col])
	end
end

--`defaults` fills in the defaults for missing key cols.
local function encode_key(
	self, schema, event, autoinc_f, defaults,
	rec, rec_buf_sz, cols, as, ...
) -- -> key_sz, [autoinc_val], [null_col]
	if #schema.key_fields == 0 then return 0 end
	local autoinc_v
	local null_col --a key col encoded as null; only index keys can have one
	local sz = 0
	for ki,f in ipairs(schema.key_fields) do
		local val = select_col(cols, as, f.col, ...)
		if val == nil then
			if defaults then val = resolve_null_val(schema, f) end
		elseif val == null then
			val = nil
		end
		if val == nil and f == autoinc_f then
			val = self:seq(schema.name, 1) + 1
			autoinc_v = val
		end
		if val == nil then
			if not f.not_null then
				null_col = f.col
				sz = C.schema_key_add(schema._st, ki-1, rec, rec_buf_sz, -1, sz)
			else
				self:check_col(event, schema.name, f.col, false, 'null_key')
			end
		else
			if f.check_fn and not f.check_fn(val) then
				self:check_col(event, schema.name, f.col, false,
					field_check_error(f))
			end
			local len = f.encode(self, event, rec + sz, val)
			sz = C.schema_key_add(schema._st, ki-1, rec, rec_buf_sz, len, sz)
		end
	end
	return sz, autoinc_v, null_col
end
mdbx_encode_key = encode_key

local function key_reencode(fk_ix, parent, fk_key, fk_key_size, out, out_size)
	return C.schema_key_reencode(fk_ix._st, parent._st,
		fk_key, fk_key_size, out, out_size)
end
mdbx_key_reencode = key_reencode

local function encode_key_prefix(
	self, schema, event,
	rec, rec_buf_sz, n, partial, ...
)
	local sz = 0
	for ki = 1, n do
		local f = schema.key_fields[ki]
		local val = select(ki, ...)
		if val == null then val = nil end
		if val == nil then
			assert(not (partial and ki == n), 'partial key prefix is null')
			if not f.not_null then
				sz = C.schema_key_add(schema._st, ki-1, rec, rec_buf_sz, -1, sz)
			else
				self:check_col(event, schema.name, f.col, false, 'null_key')
			end
		else
			local len = f.encode(self, event, rec + sz, val)
			sz = C.schema_key_add(schema._st, ki-1, rec, rec_buf_sz, len, sz)
		end
	end
	if partial then --last key val was a prefix so remove its \0 terminator.
		sz = sz - schema.key_fields[n].elem_size
	end
	return sz
end
mdbx_encode_key_prefix = encode_key_prefix

local function encode_val(self, schema, event, rec, rec_buf_sz, cols, as, ...)
	if #schema.val_fields == 0 then return 0 end
	local sz = C.schema_val_add_start(schema._st, rec, rec_buf_sz)
	for vi,f in ipairs(schema.val_fields) do
		local val = select_col(cols, as, f.col, ...)
		if val == nil then
			val = resolve_null_val(schema, f)
		elseif val == null then
			val = nil
		end
		if val == nil and f.not_null and not f.gen_fn then
			self:check_col(event, schema.name, f.col, false, 'not_null')
		end
		if val ~= nil and f.check_fn and not f.check_fn(val) then
			self:check_col(event, schema.name, f.col, false,
				field_check_error(f))
		end
		local len = val ~= nil and f.encode(self, event, rec + sz, val) or -1
		sz = C.schema_val_add(schema._st, vi-1, rec, rec_buf_sz, len)
	end
	return sz
end

--advance the sequence to a key value that a write supplied itself, so that
--auto-increment never hands out an id that a row already has.
local function claim_seq(db, schema, val)
	if val == nil or val == null then return end
	local seq = db:seq(schema.name, 0)
	if val > seq then
		db:seq(schema.name, val - seq)
	end
end

local function apply_col_gen_fns(db, event, schema, new_row)
	for _, f in ipairs(schema.val_fields) do
		if f.gen_fn then
			local val = resolve_row_val(schema, f, f.gen_fn(new_row, db))
			if val == null and f.not_null then
				db:check_col(event, schema.name, f.col, false, 'not_null')
			end
			new_row[f.col] = val
		end
	end
end

--called ahead of before-triggers so that a trigger can override the value.
local function apply_on_update_cols(schema, t)
	for _, f in ipairs(schema.val_fields) do
		if f.on_update_fn then
			t[f.col] = resolve_row_val(schema, f, f.on_update_fn(f))
		end
	end
end

local function fail_row_check(db, event, schema)
	local err = schema.row_check_error
		or schema.row_check_expr and 'row_check: '..schema.row_check_expr
		or 'row_check'
	if istab(event) then
		db:check_schema(event.event, event.table, nil, false, err)
	else
		db:check_row(event, schema.name, false, err)
	end
end

local function check_row_constraint(db, event, schema, row)
	if not schema.row_check_fn then return end
	if not schema.row_check_fn(row) then
		fail_row_check(db, event, schema)
	end
end

local pout = new'const u8*[1]'
local decode_pp = new'const u8*[1]'

local function decode_key(schema, rec, rec_sz, t, as, i0)
	i0 = i0 or 1
	local key_fields = schema.key_fields
	local out, out_sz = key_decode_buffer, MDBX_MAX_KEY_SIZE
	decode_pp[0] = rec
	local n = #key_fields
	for i=1,n do
		local f = key_fields[i]
		local len = C.schema_get_key(schema._st, i-1,
			rec, rec_sz,
			out, out_sz,
			pout, decode_pp)
		local k = as == '{}' and f.col or i0 + i - 1
		if len ~= -1 then
			t[k] = f.decode(pout[0], len)
		else
			t[k] = nil
		end
	end
	return i0 + n
end

local function decode_val(schema, rec, rec_sz, t, cols, as, i0)
	i0 = i0 or 1
	local n = cols and #cols or #schema.val_fields
	for i=1,n do
		local col = cols[i]
		local f, vi = val_field(schema, col)
		local len = C.schema_get_val(schema._st, vi-1, rec, rec_sz, pout)
		local k = as == '{}' and col or i0 + i - 1
		if len ~= -1 then
			t[k] = f.decode(pout[0], len)
		else
			t[k] = nil
		end
	end
	return i0 + n
end

local function decode_val_with_null(schema, v, v_sz, t)
	for vi, f in ipairs(schema.val_fields) do
		local len = C.schema_get_val(schema._st, vi-1, v, v_sz, pout)
		if len == -1 then
			t[f.col] = null
		else
			t[f.col] = f.decode(pout[0], len)
		end
	end
end

--[[
decode one index col from the appropriate record into a decoded value. f must be
a field of val_schema; key fields are read from k/k_sz, val fields from v/v_sz.
kb/kb_sz is a scratch buffer for key col decode (for descending key inversion).
]]
local function decode_ix_col(val_schema, f, k, k_sz, v, v_sz, kb, kb_sz)
	local len
	if f.key_index then
		len = C.schema_get_key(val_schema._st, f.key_index-1,
			k, k_sz, kb, kb_sz, pout, nil) --nil=random access (not sequential scan)
	else
		len = C.schema_get_val(val_schema._st, f.val_index-1, v, v_sz, pout)
	end
	if len ~= -1 then
		return f.decode(pout[0], len)
	else
		return nil
	end
end

local function decode_kv(self, schema, k, k_sz, v, v_sz, val_cols)
	local i0 = 1
	local t = {}
	local as
	if schema.is_index then
		local val_table = assert(schema.val_table)
		local t_dbi     = assert(self.dbis[val_table])
		local t_schema  = assert(schema.val_schema)
		val_cols, as = cols_list(val_cols)
		check_cols(t_schema, val_cols)
		val_cols = val_cols or t_schema.val_cols
		local k, k_sz = v, v_sz
		local ok
		ok, v, v_sz = self:find_raw(t_dbi, k, k_sz)
		assert(ok, v)
		i0 = decode_key(t_schema, k, k_sz, t, as, i0)
		schema = t_schema
	else
		val_cols, as = cols_list(val_cols)
		check_cols(schema, val_cols)
		val_cols = val_cols or schema.val_cols
		if k then --if k is given it is decoded before v.
			i0 = decode_key(schema, k, k_sz, t, as, i0)
		end
	end
	i0 = decode_val(schema, v, v_sz, t, val_cols, as, i0)
	if as then
		return t, i0-1
	else
		return unpack(t, 1, i0-1)
	end
end

function Db:decode_kv(tab, ...)
	local schema = assert(self:table_schema(tab), 'table has no schema')
	return decode_kv(self, schema, ...)
end

function Cur:decode_kv(k, k_sz, v, v_sz, val_cols)
	return decode_kv(self.db, self.schema, k, k_sz, v, v_sz, val_cols)
end

--[[
Compile a single-column decoder for use in hot iteration loops.
ix_key: MDBX_val holding the index key (nil when schema is a base table).
pk: MDBX_val holding the base table pk (dup value when schema is an index).
get_base_val() -> data, sz; called lazily when a val field is needed.
Returns f() -> decoded value for the current cursor position.
]]
function Db:col_decoder(schema, col, ix_key, pk, get_base_val)
	local out, out_sz = key_decode_buffer, MDBX_MAX_KEY_SIZE
	local ix_f = schema.is_index and schema.fields[col]
	--a collated index key stores the collation key, not the original value;
	--the original is only in the base table.
	if ix_f and ix_f.key_collator then ix_f = nil end
	if ix_f then
		local st, ki, decode = schema._st, ix_f.key_index-1, ix_f.decode
		return function()
			local len = C.schema_get_key(st, ki, ix_key.data, ix_key.size,
				out, out_sz, pout, nil)
			if len == -1 then return nil end
			return decode(pout[0], len)
		end
	end
	local base_schema = schema.val_schema or schema
	local base_f = base_schema.fields[col]
	if base_f.key_index then
		local st, ki, decode = base_schema._st, base_f.key_index-1, base_f.decode
		return function()
			local len = C.schema_get_key(st, ki, pk.data, pk.size,
				out, out_sz, pout, nil)
			if len == -1 then return nil end
			return decode(pout[0], len)
		end
	else
		local st, vi, decode = base_schema._st, base_f.val_index-1, base_f.decode
		return function()
			local v, v_sz = get_base_val()
			local len = C.schema_get_val(st, vi, v, v_sz, pout)
			if len == -1 then return nil end
			return decode(pout[0], len)
		end
	end
end

--[[
Compile a key encoder for use in hot iteration loops.
schema: base-table schema or index schema for ix_key and pk.
cols: columns to read; cols[i] becomes key_schema's i-th key field.
key_schema: schema of the encoded key.
ix_key: MDBX_val holding the index key (nil when schema is a base table).
pk: MDBX_val holding the base table pk (dup value when schema is an index).
get_base_val() -> data, sz; called lazily when a val field is needed.
Returns: `enc() -> true, p, sz` for the current cursor position, or `false` if
any column is null.
]]
function Db:key_encoder(
	schema, cols, key_schema, ix_key, pk,
	get_base_val
)
	local table_schema = schema.val_schema or schema
	local col_reads = {} -- {st, field_index, record | false, elem_size, ...}
	local key_prefix_schema, key_prefix_rec
	local output_is_collated
	local all_cols_not_null = true
	for i, col in ipairs(cols) do
		output_is_collated = output_is_collated
			or key_schema.key_fields[i].key_collator ~= nil
		local field_schema = schema
		local field = schema.fields[col]
		local record = schema.is_index and ix_key or pk
		if not field or not field.key_index or field.key_collator then
			field_schema = table_schema
			field = table_schema.fields[col]
			record = field.key_index and pk or nil
		end
		all_cols_not_null = all_cols_not_null and field.not_null
		local field_index = record and field.key_index - 1
			or field.val_index - 1
		append(col_reads, field_schema._st, field_index, record or false,
			field.elem_size)
		if i == 1 then
			key_prefix_schema = field_schema
			key_prefix_rec = record
		end
		if field_schema ~= key_prefix_schema
			or record ~= key_prefix_rec
			or field.key_index ~= i
		then
			key_prefix_schema = nil
		end
	end
	if key_prefix_schema
		and #cols == #key_prefix_schema.key_fields
		and key_prefix_schema.key_sig == key_schema.key_sig
		and all_cols_not_null
	then
		return function()
			return true, key_prefix_rec.data, key_prefix_rec.size
		end
	end
	-- rebuilding cannot apply utf8_ai_ci to base-table text.
	assert(not output_is_collated)

	local out = key_rec_buffer
	if key_prefix_schema then
		return function()
			local sz = key_reencode(key_prefix_schema, key_schema,
				key_prefix_rec.data, key_prefix_rec.size, out,
				MDBX_MAX_KEY_SIZE)
			if sz >= 0 then return true, out, sz end
		end
	end

	return function()
		local key_sz = 0
		local i = 1
		for ki = 1, #cols do
			local st, field_index, rec, elem_size = unpack(col_reads, i, i + 3)
			i = i + 4
			local p = out + key_sz
			local len
			if rec then
				len = C.schema_get_key(st, field_index, rec.data, rec.size,
					p, MDBX_MAX_KEY_SIZE - key_sz,
					pout, nil)
			else
				local data, sz = get_base_val()
				len = C.schema_get_val(st, field_index, data, sz, pout)
			end
			if len < 0 then return false end
			if pout[0] ~= p then
				copy(p, pout[0], len * elem_size)
			end
			key_sz = C.schema_key_add(key_schema._st, ki - 1, out,
				MDBX_MAX_KEY_SIZE, len, key_sz)
		end
		return true, out, key_sz
	end
end

--FILES ----------------------------------------------------------------------

function mdbx_files_dir(db_file)
	return db_file..'.files'
end

function mdbx_copy_files(src_db_file, dst_db_file, link_db_file)
	require'proc'
	local src = abspath(mdbx_files_dir(src_db_file))
	local dst = mkdir(mdbx_files_dir(dst_db_file))
	local args = {'rsync', '-a', '--', src..'/', abspath(dst)..'/'}
	if link_db_file then
		insert(args, 3, '--link-dest='..abspath(mdbx_files_dir(link_db_file)))
	end
	wait_exec(args)
	return dst
end

function Db:file_path(file_name)
	return indir(mdbx_files_dir(self.file), file_name)
end

--closing a pending file deletes it unless the outer transaction committed it.
local function pending_file_try_close(pf)
	if not pf.committed then
		rmfile(pf.db:file_path(pf.file_name), false)
	end
	_disown(pf)
	return true
end

local function pending_file(db, ext)
	return _own(_check_owner(), {
		db = db,
		try_close = pending_file_try_close,
		file_name = tohex(secure_random_string(16))..(ext and '.'..ext or ''),
	})
end

--save the contents before the write txn. s is a string or read() -> buf, len.
function Db:save_file(s, ext)
	local pf = pending_file(self, ext)
	save(self:file_path(pf.file_name), s)
	return pf
end

--the read txn keeps the source file available until the copy finishes.
function Db:copy_file(file_name, dst_db)
	dst_db = dst_db or self
	local pf = pending_file(dst_db, file_name:match'%.(%w+)$')
	local src = self:file_path(file_name)
	local dst = dst_db:file_path(pf.file_name)
	if dst_db == self then
		hardlink(dst, src)
	else
		with_owner(function()
			local f = must_open(src)
			local buf = u8a(64 * 1024)
			save(dst, function()
				return buf, f:read(buf, sizeof(buf))
			end)
		end)
	end
	return pf
end

local freed_key = u8a(MDBX_MAX_KEY_SIZE) --txn_id (u64 BE) .. file_name

local function freed_key_txn_id(k)
	return num(bswap(cast(u64p, k)[0]))
end

--record when a file stopped being referenced so older readers can finish.
local function queue_file_removal(db, file_name)
	if not db:table_exists'$freed_files' then
		db:create_table_raw'$freed_files'
	end
	cast(u64p, freed_key)[0] = bswap(cast(u64, db:txn_id()))
	copy(freed_key + 8, file_name, #file_name)
	assert(db:try_put_raw('$freed_files', freed_key, 8 + #file_name, '', 0))
end

local pout0 = new'const u8*[1]'

--queue files removed from the old record. v is nil when the row is deleted.
local function update_files(db, schema, v, v_sz, v0, v0_sz)
	for _, f in ipairs(schema.file_fields) do
		local vi = f.val_index - 1
		local len0 = C.schema_get_val(schema._st, vi, v0, v0_sz, pout0)
		local len = v and C.schema_get_val(schema._st, vi, v, v_sz, pout) or -1
		if len0 ~= -1 and not (len == len0 and memcmp(pout[0], pout0[0], len) == 0) then
			local file_name = f.decode(pout0[0], len0).file_name
			if len == -1 or f.decode(pout[0], len).file_name ~= file_name then
				queue_file_removal(db, file_name)
			end
		end
	end
end

local function max_collectible_txn_id(db, txn_id)
	--writers can commit newer changes after this read snapshot was taken.
	return min(db:oldest_reader_txn_id(), txn_id)
end

local function collectible_files(self)
	if not self:table_exists'$freed_files' or self:table_entries'$freed_files' == 0 then
		return
	end
	local dir_file = must_open{path = mdbx_files_dir(self.file),
		flags = 'rdonly directory', quiet = true}
	if not dir_file:lock('w', true) then return end

	local cur = self:cursor_raw'$freed_files'
	local ok, k, k_sz = cur:first_raw()
	assert(ok)
	local txn_id = self:txn_id()
	local max_txn_id = max_collectible_txn_id(self, txn_id)
	if freed_key_txn_id(k) > max_txn_id then
		--slots of dead processes count as readers until they are cleared.
		self:reader_check()
		max_txn_id = max_collectible_txn_id(self, txn_id)
		if freed_key_txn_id(k) > max_txn_id then return end
	end
	local file_names = {} --files safe to delete while holding the directory lock
	repeat
		add(file_names, str(cast('const char*', k) + 8, k_sz - 8))
		ok, k, k_sz = cur:next_raw()
	until not ok or freed_key_txn_id(k) > max_txn_id
	return file_names, max_txn_id, dir_file
end

local function collect_freed_files(self)
	local file_names, max_txn_id, dir_file = self:atomic('r', collectible_files, self)
	if not file_names then return end

	--make the reference changes durable before removing the files.
	self:sync()
	for _, file_name in ipairs(file_names) do
		rmfile(indir(dir_file.path, file_name), false)
	end
	dir_file:sync()

	self:atomic('w', function()
		local cur = self:cursor_raw'$freed_files'
		local ok, k = cur:first_raw()
		while ok and freed_key_txn_id(k) <= max_txn_id do
			assert(cur:try_del_raw())
			ok, k = cur:first_raw()
		end
	end)
end

function Db:collect_freed_files()
	assert(not self.txn, 'in transaction')
	assert(not self.readonly, 'read-only database')
	with_owner(collect_freed_files, self)
end

after(Db, '_wtxn_begin', function(self)
	add(self._txn_files_marks, #self._txn_files)
end)

after(Db, '_wtxn_end', function(self, committed, parent)
	local mark = pop(self._txn_files_marks)
	local pfs = self._txn_files
	if not committed then --leave the rolled-back files with their original owners.
		for i = #pfs, mark + 1, -1 do
			pfs[i] = nil
		end
	elseif not parent then --the db owns the written files now.
		for i = #pfs, 1, -1 do
			pfs[i].committed = true
			pfs[i]:try_close()
			pfs[i] = nil
		end
	end
end)

--keep the directory open until the database and its files have been copied.
function Db:lock_files()
	local dir = mkdir(mdbx_files_dir(self.file), true)
	local dir_file = must_open{path = dir, flags = 'rdonly directory'}
	--file removal never yields while holding this lock. another process may
	--still be removing files when the lock is requested.
	dir_file:lock'w'
	return dir_file
end

--COLLATIONS -----------------------------------------------------------------

--fold a utf8 string to its ai_ci collation key: canonical-decompose +
--casefold + stripmark + NFC-recompose, reencoded to utf8. lossy. returns
--(ptr, byte_len) into a reused buffer that holds int32 codepoints during
--decompose, then the utf8 bytes.
local ai_ci_buf = buffer(i32a)
local ai_ci_decompose_opt =
	bor(UTF8_DECOMPOSE, UTF8_CASEFOLD, UTF8_STRIPMARK)
local function encode_ai_ci(s, len)
	local out, cap = ai_ci_buf(len + 1) --floor guess; the global buffer only grows
	local n = num(utf8_decompose(s, len, out, cap, ai_ci_decompose_opt))
	if n < 0 then return nil, n end
	if n >= cap then --too small for the codepoints + utf8proc_reencode's nul terminator
		out, cap = ai_ci_buf(n + 1)
		n = utf8_decompose(s, len, out, cap, ai_ci_decompose_opt)
	end
	local sz = num(utf8_reencode(out, n, UTF8_COMPOSE)) --in place: int32 cps -> NFC utf8 bytes
	assertf(sz >= 0, 'utf8_ai_ci: reencode failed (%d)', sz)
	return out, sz
end

--turns a plain string into the same lowercased, accent-stripped form an
--ai_ci index stores, for comparing/sorting by hand when there's no index
--to do it for us. every comparison/dedup site that already knows (from
--its own bound expression's source schema) whether a column folds must
--read the value through this: v unchanged when v is null (the caller
--decides what null means at that site) or fold is false; else v's
--ai_ci-folded form.
local function collate_value(v, fold)
	if not fold or v == nil or v == null then return v end
	local p, sz = encode_ai_ci(v, #v)
	assertf(p, 'utf8_ai_ci: invalid utf8 (%d)', sz)
	return ffi.string(p, sz)
end
mdbx_collate_value = collate_value

--[[
a collation orders values by mapping each one to a collation key: a byte
string whose byte order is the collation's order. an index key col stores the
collation key, the base table keeps the original value, so changing a
collation rebuilds indexes but never rewrites rows.

mdbx_collation is the collation's signature: 'KIND' or 'KIND\0ITEM\0ITEM...',
which the kind reads back on its own. it identifies the collation everywhere:
two cols compare and share raw key bytes only when their signatures match, and
a changed signature rebuilds the indexes over that col.

	collator.max_len (maxlen) -> max collation key len for an index key col
	collator.key     (v) -> collation key | v (v is nil or null)
	collator.write   (buf, val, len) -> len | nil, err
	collator.prefix  -> true if starts() can use key prefixes
]]

local collator_kinds = {}

local collator = memoize(function(sig)
	local i = sig:find('\0', 1, true)
	local kind = i and sig:sub(1, i-1) or sig
	local make = assertf(collator_kinds[kind], 'unknown collation: %s', sig)
	local c = make(i and sig:sub(i+1) or nil)
	c.kind = kind
	return c
end)

function collator_kinds.utf8_ai_ci()
	return {
		prefix = true,
		max_len = function(maxlen) return maxlen * 2 end,
		key = function(v) return collate_value(v, true) end,
		write = function(buf, val, len)
			local p, sz = encode_ai_ci(val, len)
			if not p then return nil, fmt('utf8_ai_ci: invalid utf8 (%d)', sz) end
			copy(buf, p, sz)
			return sz
		end,
	}
end

--a label's rank is its collation key; anything else sorts after every label
--and lexicographically among its own kind.
local unranked = 0xFF
function collator_kinds.list(items)
	local labels = collect(split(assert(items), '\0', 1, true))
	local seen = {}
	for _, label in ipairs(labels) do
		assertf(#label > 0, 'empty collation value: %s', items)
		assertf(not seen[label], 'duplicate collation value `%s`: %s', label, items)
		seen[label] = true
	end
	assertf(#labels < unranked, 'too many collation values: %s', items)
	local rank = index(labels)
	return {
		max_len = function(maxlen) return maxlen + 1 end,
		key = function(v)
			if v == nil or v == null then return v end
			local i = rank[v]
			return i and char(i) or char(unranked)..v
		end,
		write = function(buf, val, len)
			local i = rank[val]
			buf[0] = i or unranked
			if i then return 1 end
			copy(buf + 1, val, len)
			return len + 1
		end,
	}
end

--SCHEMA LAYOUTING AND COMPILATION -------------------------------------------

local format_ix_name, format_fk_name, index_schema, compile_index_schema --fw. decl.

--a field's type: the attrs that determine its on-disk encoding.
--two fields whose bytes get copied instead of decoded must match on every
--one of these; key_sig below and the two field checks in mdbx_scan are what
--compare them.
local field_type_attrs = {
	mdbx_type=1, --scalar/element type; selects the encoding and element size
	maxlen=1, --max array/string length
	fixed=1, --exact-size array/string
	nozero=1, --forbid embedded \0 (required on varsize cols if used as keys)
	mdbx_collation=1, --not really a collation but enables utf8_ai_ci indexes.
	scale=1, --scale 100 means stored value 1234 is interpreted as 12.34
}

--One declaration per stored expression / paper function pair.
--Keep the expression environments short: their names are part of the stored
--schema format and must remain available across builds.
local expr_fn_defs = {}
local function expr_fn_def(name, local_names, env)
	setmetatable(env, {__index = function(_, k)
		assertf(false, '%s_expr: unknown name `%s`', name, k)
	end})
	local def = {name = name, local_names = local_names, env = env}
	expr_fn_defs[name] = def
	if name ~= 'row_check' then add(expr_fn_defs, def) end
end
mdbx_default_env    = {now = now}
mdbx_check_env      = {null = null}
mdbx_gen_env        = {null = null}
mdbx_on_update_env  = {now = now}
mdbx_row_check_env  = {null = null}
expr_fn_def('default'  , 'f'  , mdbx_default_env)
expr_fn_def('check'    , 'v'  , mdbx_check_env)
expr_fn_def('gen'      , 'row', mdbx_gen_env)
expr_fn_def('on_update', 'f'  , mdbx_on_update_env)
expr_fn_def('row_check', 'row', mdbx_row_check_env)

local function compile_expr(t, name, loc)
	local expr_attr = name..'_expr'
	local expr = t[expr_attr]
	if not expr then return end
	local def = expr_fn_defs[name]
	local fn, err = loadstring(
		'local '..def.local_names..' = ...; return '..expr,
		fmt('=%s %s', expr_attr, loc))
	assertf(fn, '%s %s: %s', expr_attr, loc, err)
	return setfenv(fn, def.env)
end

local function valid_col_name(col)
	return isstr(col) and #col > 0
		and not col:find'^[0-9]'
		and not col:find'[^a-z0-9_]'
end

local function encoded_maxlen(schema, f)
	local maxlen = f.maxlen
	if schema.is_index and maxlen and f.mdbx_collation then
		return collator(f.mdbx_collation).max_len(maxlen)
	end
	return maxlen
end

local function table_flags(schema)
	if not schema then return 0 end
	return bor(
		schema.is_index      and C.MDBX_DUPSORT    or 0,
		schema.dup_fixedsize and C.MDBX_DUPFIXED   or 0
	)
end

--create an optimal physical column layout based on a table schema.
local function layout_table_schema(schema)

	if schema.layouted then return end
	schema.layouted = true

	local table_name = assert(schema.name)
	assertf(not (schema.row_check_expr and schema.row_check_fn),
		'row_check cannot have both expr and fn: %s', table_name)
	compile_expr(schema, 'row_check', table_name) --validate before storing.

	--index fields by name, typecheck, check for inconsistencies.
	for i,f in ipairs(schema.fields) do
		assertf(valid_col_name(f.col),
			'invalid field name: %s.%s', table_name, f.col)
		local loc = table_name..'.'..f.col
		for _, def in ipairs(expr_fn_defs) do
			local name = def.name
			assertf(not (f[name..'_expr'] and f[name..'_fn']),
				'%s cannot have both expr and fn: %s', name, loc)
			compile_expr(f, name, loc) --validate before storing.
		end
		assertf(not schema.fields[f.col] or schema.fields[f.col] == f,
			'duplicate field name: %s.%s', table_name, f.col)
		schema.fields[f.col] = f
		f.col_pos = i
		assertf(schema_col_types[f.mdbx_type] ~= nil,
			'unknown type: %s for field: %s.%s', f.mdbx_type, table_name, f.col)
		assertf(not f.nozero or f.maxlen,
			'nozero needs maxlen: %s.%s', table_name, f.col)
		assertf(not f.fixed or not f.mdbx_collation,
			'fixed cannot have mdbx_collation: %s.%s', table_name, f.col)
		assertf(not f.fixed or f.mdbx_type ~= 'json' and f.mdbx_type ~= 'file',
			'%s cannot have fixed: %s.%s', f.mdbx_type, table_name, f.col)
		assertf(not f.gen_fn_version or f.gen_fn,
			'gen_fn_version needs a gen_fn: %s.%s', table_name, f.col)
		if f.mdbx_collation then
			assertf(f.mdbx_type == 'utf8' and f.maxlen,
				'collation needs a varsize utf8 col: %s.%s', table_name, f.col)
			collator(f.mdbx_collation)
		end
		local elem_ct = col_ct[f.mdbx_type] or f.mdbx_type
		f.elem_size = sizeof(elem_ct)
		assertf(f.elem_size < 2^8) --must fit 8 bit (see sort below)
	end

	--split fields into key_fields and val_fields.
	local key_fields = {}
	local val_fields = {}

	--parse pk and set f.descending.
	assertf(schema.pk, 'pk missing for table: %s', table_name)
	for i,col in ipairs(schema.pk) do
		local f = assertf(schema.fields[col],
			'pk col unknown: `%s` for table: %s', col, table_name)
		if not schema.is_index then
			assertf(f.not_null, 'key col must be not_null: %s.%s', table_name, col)
			assertf(not f.mdbx_collation,
				'key col cannot have mdbx_collation: %s.%s', table_name, col)
		end
		if f.maxlen and not f.fixed then
			assertf(f.nozero, 'varsize key col must be nozero: %s.%s', table_name, col)
		end
		assertf(not f.on_update_expr,
			'key col cannot have on_update_expr: %s.%s', table_name, col)
		add(key_fields, f)
		f.key_index = #key_fields
		if schema.pk.desc then
			f.descending = schema.pk.desc[i]
		end
		if f.auto_increment then
			local f0 = schema.autoinc_field
			if f0 then
				assertf(false,
				'auto_increment on a second key field: %s (already on: %s)',
				f.col, f0.col)
			end
			assertf(not f.default_expr,
				'auto_increment cannot have default_expr: %s.%s', table_name, col)
			schema.autoinc_field = f
		end
	end
	assertf(#key_fields > 0, 'table has no pk: %s', table_name)

	--build val fields array with all fields that are not in pk.
	for i,f in ipairs(schema.fields) do
		if not f.key_index then --not a key field
			add(val_fields, f)
		end
	end

	assert(#key_fields < 2^16)
	assert(#val_fields < 2^16)

	--move varsize fields at the end to minimize the size of the dyn offset table.
	--order fields by descending elem_size to maintain alignment.
	--order by field index to get stable sorting.
	sort(val_fields, function(f1, f2)
		--elem_size fits in 8 bit; field index fits in 16 bit; 8+16 = 24 bits,
		--so any bit from bit 25+ can be used for extra conditions.
		local i1 = (f1.maxlen and not f1.fixed and 2^26 or 0) + (2^8-1 - f1.elem_size) * 2^16 + f1.col_pos
		local i2 = (f2.maxlen and not f2.fixed and 2^26 or 0) + (2^8-1 - f2.elem_size) * 2^16 + f2.col_pos
		return i1 < i2
	end)
	for i,f in ipairs(val_fields) do
		f.val_index = i
	end

	schema.key_fields = key_fields
	schema.val_fields = val_fields

	--compute key and val column layout.
	for _,fields in ipairs{key_fields, val_fields} do

		local is_val = fields == val_fields
		local is_key = fields == key_fields

		--find the number of fixsize fields.
		local fixsize_n = #fields
		for i,f in ipairs(fields) do
			if f.maxlen and not f.fixed then --first varsize field
				fixsize_n = i-1
				break
			end
		end

		--compute max row size, just the data (which is what it is for keys).
		local max_rec_size = 0
		for _,f in ipairs(fields) do
			local maxlen = encoded_maxlen(schema, f)
			maxlen = maxlen and maxlen + (f.fixed and 0 or 1) or 1
			max_rec_size = max_rec_size + maxlen * f.elem_size
			if is_key and not f.not_null then
				max_rec_size = max_rec_size + 1
			end
		end

		if is_key then
			local db_max_key_size = mdbx_max_key_size(table_flags(schema))
			assertf(max_rec_size <= db_max_key_size,
				'pk too big: %d bytes (max is %d bytes)',
					max_rec_size, db_max_key_size)
		end

		--compute dynamic offset table (d.o.t.) length for val records.
		--all val fields after the first varsize field are at a dyn offset.
		--key fields can't have an offset table instead we use \0 separator.
		local dot_len = is_val and max(0, #fields - fixsize_n - 1) or 0

		--compute the number of bytes needed to hold all the null bits.
		local nulls_size = is_val and ceil(#fields / 8) or 0

		--also compute d.o.t. size and update max_rec_size to include nulls and d.o.t.
		local dyn_offset_size = 0
		if is_val then
			max_rec_size = max_rec_size + nulls_size
			if max_rec_size + dot_len < 2^8 then
				dyn_offset_size = 1
			elseif max_rec_size + dot_len * 2 < 2^16 then
				dyn_offset_size = 2
			elseif max_rec_size + dot_len * 4 < 2^31 then
				dyn_offset_size = 4
			else
				assertf(false, 'value record too big for table %s: %.0f bytes',
					table_name, max_rec_size)
			end
			schema.dyn_offset_size = dyn_offset_size
			max_rec_size = max_rec_size + dot_len * dyn_offset_size
		end

		assertf(max_rec_size < 2^31,
			'record too big for table %s: %.0f bytes (max is 2GB-1)',
			max_rec_size, table_name)

		fields.max_rec_size = max_rec_size

		local cur_offset = nulls_size + dot_len * dyn_offset_size
		for kv_index,f in ipairs(fields) do
			--compute and set fixed offsets and dyn. offset offsets.
			f.fixed_offset = kv_index <= fixsize_n+1 or nil
			if f.fixed_offset then
				f.offset = cur_offset
			end
			if kv_index <= fixsize_n then --advance current offset while size is known.
				local maxlen = encoded_maxlen(schema, f) or 1
				if is_key and not f.not_null then
					cur_offset = cur_offset + 1
				end
				cur_offset = cur_offset + f.elem_size * maxlen
			end
			if is_val and not f.fixed_offset then
				local dot_index = kv_index - fixsize_n - 2 --field's index in d.o.t.
				assertf(dot_index >= 0 and dot_index < dot_len)
				f.offset = nulls_size + dot_index * dyn_offset_size
			end
		end

	end --for fields in key_fields, val_fields

	--create and layout index table schemas.
	if schema.ixs or schema.fks then
		local indexes = {}
		for ix_name, ix in pairs(schema.ixs or empty) do
			assert(ix_name == format_ix_name(schema.name, ix))
			local ix_schema = index_schema(schema, ix, ix.is_unique)
			layout_table_schema(ix_schema)
			add(indexes, ix_schema)
			indexes[ix_name] = ix_schema
		end
		for _, fk in pairs(schema.fks or empty) do
			local ix_name = format_ix_name(schema.name, fk.cols)
			local ix_schema = indexes[ix_name] --use matching user index?
			if not ix_schema then
				ix_schema = index_schema(schema, fk.cols)
				layout_table_schema(ix_schema)
				add(indexes, ix_schema)
				indexes[ix_name] = ix_schema
			end
			fk.index = ix_schema
		end
		if #indexes > 0 then
			sort(indexes, function(a, b) return a.name < b.name end)
			schema.indexes = indexes
		end
	end

end

local file_val_buf = string_buffer() --scratch buffer for encoding and decoding file vals

local function compile_table_schema(schema)

	assert(schema.layouted)

	if schema.compiled then return end
	local table_name = schema.name
	assertf(not schema.row_check_fn or isfunc(schema.row_check_fn),
		'row_check_fn must be a function: %s', table_name)
	for _, f in ipairs(schema.fields) do
		local loc = table_name..'.'..f.col
		for _, def in ipairs(expr_fn_defs) do
			local name = def.name
			assertf(not f[name..'_fn'] or isfunc(f[name..'_fn']),
				'%s_fn must be a function: %s', name, loc)
		end
		assertf(not (f.key_index and f.on_update_fn),
			'key col cannot have on_update_fn: %s', loc)
		assertf(not (f == schema.autoinc_field and f.default_fn),
			'auto_increment cannot have default_fn: %s', loc)
	end
	schema.compiled = true

	local key_fields = schema.key_fields
	local val_fields = schema.val_fields
	--scan() addresses an index key followed by its duplicate PK.
	schema.path_fields = schema.is_index
		and extend({}, key_fields, schema.val_schema.key_fields)
		or key_fields

	--default col lists for get, put, etc.
	--val_cols are in schema order, val_fields are in layout order!
	--for key_cols and key_fields, schema order == layout order so these match.
	schema.    cols = imap(schema.    fields, 'col')
	schema.key_cols = imap(schema.key_fields, 'col')
	schema.val_cols = {}
	for _, f in ipairs(schema.fields) do
		if f.val_index then add(schema.val_cols, f.col) end
	end
	for i,col in ipairs(schema.    cols) do schema.    cols[col] = i end
	for i,col in ipairs(schema.key_cols) do schema.key_cols[col] = i end
	for i,col in ipairs(schema.val_cols) do schema.val_cols[col] = i end

	schema.    cols[COLS] = cat(schema.    cols, ',')
	schema.key_cols[COLS] = cat(schema.key_cols, ',')
	schema.val_cols[COLS] = cat(schema.val_cols, ',')

	schema.row_check_fn =
		compile_expr(schema, 'row_check', schema.name) or schema.row_check_fn

	--f.collator is how the col's values compare and every column with a
	--collation needs one; f.key_collator is set only on columns where the
	--stored key bytes are collation keys instead of the original value,
	--which is only in index keys.
	for _, f in ipairs(schema.fields) do
		if f.mdbx_collation then
			f.collator = collator(f.mdbx_collation)
			if schema.is_index and f.key_index then
				f.key_collator = f.collator
			end
		end
	end

	--compute key signature to check tables for raw key compatibility.
	for _, f in ipairs(key_fields) do
		schema.key_sig = (schema.key_sig and schema.key_sig..',' or '')
			..f.mdbx_type..':'..(f.maxlen or '')
			..':'..(f.fixed and 'fixed' or '')
			..':'..(f.nozero and 'nozero' or '')
			..':'..(f.key_collator and f.mdbx_collation or '')
			..':'..(f.descending and 'desc' or '')
			..':'..(f.not_null and 'not_null' or '')
	end

	--allocate the C schema.
	local st = new'schema_table'
	local sc_key_cols = new('schema_col[?]', #key_fields)
	local sc_val_cols = new('schema_col[?]', #val_fields)
	st.key_cols = sc_key_cols
	st.val_cols = sc_val_cols
	st.n_key_cols = #key_fields
	st.n_val_cols = #val_fields
	st.dyn_offset_size = schema.dyn_offset_size
	--anchor these so they don't get collected
	key_fields._sc = sc_key_cols
	val_fields._sc = sc_val_cols
	schema._st = st

	--setup C schema and create field getters and setters.
	for _,fields in ipairs{key_fields, val_fields} do

		local is_key = fields == key_fields

		for kv_index,f in ipairs(fields) do

			--setup C schema.
			local sc = fields._sc[kv_index-1]
			sc.type = schema_col_types[f.mdbx_type]
			sc.len = encoded_maxlen(schema, f) or 1
			sc.fixed_size = f.maxlen and not f.fixed and 0 or 1
			sc.descending = f.descending and 1 or 0
			sc.nullable = f.not_null and 0 or 1
			sc.elem_size_shift = log2(f.elem_size)
			sc.fixed_offset = f.fixed_offset and 1 or 0
			sc.offset = f.offset or 0

			--create field getters and setters.
			local elem_ct = col_ct[f.mdbx_type] or f.mdbx_type
			local elemp_ct = ctype(elem_ct..'*')
			local elem_size = f.elem_size
			if f.maxlen then --array
				local maxlen = f.maxlen
				local nozero = f.nozero
				local fixed = f.fixed
				if f.key_collator then
					local physical_maxlen = encoded_maxlen(schema, f)
					local write = f.key_collator.write
					function f.encode(db, event, buf, val)
						assert(typeof(val) == 'string')
						local len = #val
						if len > maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_long')
						end
						if fixed and len < maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_short')
						end
						if nozero and val:find('\0', 1, true) then
							db:check_col(event, schema.name, f.col, false, 'zero')
						end
						local n, err = write(buf, val, len)
						if not n then
							db:check_col(event, schema.name, f.col, false, err)
						end
						assert(n <= physical_maxlen)
						return n
					end
					function f.decode(p, len)
						return str(p, len)
					end
				elseif f.mdbx_type == 'utf8' or f.mdbx_type == 'binary' then
					--raw text/binary strings
					function f.encode(db, event, buf, val)
						assert(typeof(val) == 'string')
						local len = #val
						if len > maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_long')
						end
						if fixed and len < maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_short')
						end
						if nozero and val:find('\0', 1, true) then
							db:check_col(event, schema.name, f.col, false, 'zero')
						end
						copy(buf, val, len)
						return len
					end
					function f.decode(p, len)
						return str(p, len)
					end
				elseif f.mdbx_type == 'file' then
					--file values {file_name=, ...}, see FILES.
					function f.encode(db, event, buf, val)
						local pf = val.file
						if pf then --store a copy with the pending file's name.
							add(db._txn_files, pf)
							val = update({}, val)
							val.file, val.file_name = nil, pf.file_name
						end
						local p, len = file_val_buf:reset():encode(val):ref()
						if len > maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_long')
						end
						copy(buf, p, len)
						return len
					end
					function f.decode(p, len)
						return file_val_buf:set(p, len):decode()
					end
				elseif f.mdbx_type == 'json' then
					--Lua values stored as JSON text
					function f.encode(db, event, buf, val)
						local s = json_encode(val)
						local len = #s
						if len > maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_long')
						end
						copy(buf, s, len)
						return len
					end
					function f.decode(p, len)
						return json_decode(str(p, len))
					end
				else --array
					function f.encode(db, event, buf, val)
						assert(typeof(val) == 'table')
						local len = #val
						if len > maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_long')
						end
						if fixed and len < maxlen then
							db:check_col(event, schema.name, f.col, false, 'too_short')
						end
						local buf = cast(elemp_ct, buf)
						for i = 1, len do
							local v = val[i]
							if nozero and v == 0 then
								db:check_col(event, schema.name, f.col, false, 'zero')
							end
							buf[i-1] = v
						end
						return len
					end
					function f.decode(p, len)
						local p = cast(elemp_ct, p)
						local t = {}
						for i = 1, len do
							t[i] = p[i-1]
						end
						return t
					end
				end
			elseif f.mdbx_type == 'bool' then
				function f.encode(db, event, buf, val)
					cast(elemp_ct, buf)[0] = val and 1 or 0
					return 1
				end
				function f.decode(p)
					return cast(elemp_ct, p)[0] == 1
				end
			else --scalar
				function f.encode(db, event, buf, val)
					cast(elemp_ct, buf)[0] = val
					return 1
				end
				function f.decode(p)
					return cast(elemp_ct, p)[0]
				end
			end

			local loc = schema.name..'.'..f.col
			for _, def in ipairs(expr_fn_defs) do
				local name = def.name
				f[name..'_fn'] = compile_expr(f, name, loc) or f[name..'_fn']
			end

		end --for f in fields

	end --for fields in key_fields, val_fields

	local has_gen_fn, has_on_update_fns = false, false
	local file_fields
	for _, f in ipairs(val_fields) do
		if f.gen_fn then has_gen_fn = true end
		if f.on_update_fn then has_on_update_fns = true end
		if f.mdbx_type == 'file' then
			file_fields = file_fields or {}
			add(file_fields, f)
		end
	end
	schema.has_gen_fn = has_gen_fn or nil
	schema.has_on_update_fns = has_on_update_fns or nil
	schema.file_fields = file_fields --{field1, ...} or nil

	if schema.is_index then
		compile_index_schema(schema)
	elseif schema.indexes then --compile indexes
		for _, ix_schema in ipairs(schema.indexes) do
			compile_table_schema(ix_schema)
		end
	end

end

function Db:save_table_schema(schema)
	assert(schema.layouted)
	--NOTE: only saving enough information to read the data back in absence of
	--a paper schema, and to validate a paper schema against the used layout.
	local t = {
		format = 1, --layout format (the only one we have, implemented here)
		dyn_offset_size = schema.dyn_offset_size,
		row_check_expr = schema.row_check_expr,
		row_check_error = schema.row_check_error,
		key_fields = {max_rec_size = schema.key_fields.max_rec_size},
		val_fields = {max_rec_size = schema.val_fields.max_rec_size},
		is_unique = schema.is_unique,
		is_index = schema.is_index,
		val_table = schema.is_index and schema.val_schema.name,
	}
	for i=1,2 do
		local is_key = i == 1
		local is_val = i == 2
		local F = is_key and 'key_fields' or 'val_fields'
		for i,f in ipairs(schema[F]) do
			t[F][i] = {
				col = f.col,
				col_pos = f.col_pos, --in original schema fields array
				mdbx_type = f.mdbx_type,
				maxlen = f.maxlen,
				fixed = f.fixed,
				nozero = f.nozero,
				scale = f.scale,
				not_null = f.not_null,
				default_expr = f.default_expr,
				auto_increment = f.auto_increment,
				gen_expr = f.gen_expr,
				gen_fn_version = f.gen_fn_version,
				check_expr = f.check_expr,
				check_error = f.check_error,
				on_update_expr = f.on_update_expr,
				--computed attributes
				elem_size = f.elem_size, --for validating custom types in the future.
				descending = f.descending,
				mdbx_collation = f.mdbx_collation,
				fixed_offset = f.fixed_offset, --what offset means.
				offset = f.offset, --null for varsize keys
			}
		end
	end
	if schema.ixs then
		t.ixs = {}
		for ix_name, ix in pairs(schema.ixs) do
			t.ixs[ix_name] = extend({
				is_unique = ix.is_unique,
				desc = imap(ix.desc),
			}, ix)
		end
	end
	if schema.fks then
		t.fks = {}
		for fk_name, fk in pairs(schema.fks) do
			t.fks[fk_name] = {
				cols = extend({desc = imap(fk.cols.desc)}, fk.cols),
				ref_table = fk.ref_table,
				ref_cols = imap(fk.ref_cols),
				ondelete = fk.ondelete,
			}
		end
	end
	if schema.ref_fks then --backrefs (parent side): {key->true} -> {key->fk}
		t.ref_fks = {}
		for k in pairs(schema.ref_fks) do
			t.ref_fks[k] = true
		end
	end
	local k = schema.name
	local v, v_sz = string_buffer():encode(t):ref()
	if not self:table_exists'$schema' then
		self:create_table_raw'$schema'
	end
	assert(self:try_put_raw('$schema', k, #k, v, v_sz))
end

function Db:load_table_schema(table_name)
	if table_name == '$schema' then return end
	if not self:table_exists'$schema' then return end
	local k = table_name
	local ok, v, v_len = self:find_raw('$schema', k, #k)
	if not ok then return end
	local schema = string_buffer():set(v, v_len):decode()
	--reconstruct schema from stored table schema.
	assertf(schema.format == 1,
		'unknown schema format for table %s: %s', table_name, schema.format)
	schema.name = table_name
	schema.fields = {}
	for i,f in ipairs(schema.key_fields) do
		schema.fields[f.col_pos] = f
		schema.fields[f.col] = f
		f.key_index = i
		if f.auto_increment then schema.autoinc_field = f end
	end
	for i,f in ipairs(schema.val_fields) do
		schema.fields[f.col_pos] = f
		schema.fields[f.col] = f
		f.val_index = i
	end
	schema.pk = imap(schema.key_fields, 'col')
	schema.pk.desc = imap(schema.key_fields, 'descending')
	schema.layouted = true --layouted but not compiled

	--load indexes and fks
	if schema.ixs or schema.fks then

		--load each index once.
		local indexes = {}
		local function load_index(ix_name)
			local ix_schema = indexes[ix_name]
			if ix_schema then return ix_schema end --fk reusing index
			ix_schema = assertf(self:load_table_schema(ix_name),
				'schema missing for index: %s', ix_name)
			assert(ix_schema.is_index and ix_schema.val_table == table_name)
			ix_schema.val_schema = schema
			add(indexes, ix_schema)
			indexes[ix_name] = ix_schema
			return ix_schema
		end

		for ix_name in pairs(schema.ixs or empty) do
			load_index(ix_name)
		end

		--bind foreign keys to their indexes.
		for fk_name, fk in pairs(schema.fks or empty) do
			fk.name = fk_name
			fk.table = table_name
			fk.onupdate = 'cascade' --N/A, for schema diff only
			fk.index = load_index(format_ix_name(table_name, fk.cols))
		end

		--build the deterministic runtime array and name map.
		assert(#indexes > 0)
		sort(indexes, function(a, b) return a.name < b.name end)
		schema.indexes = indexes

	end
	return schema
end

function Db:drop_table_schema(table_name)
	assert(self:try_del_raw('$schema', table_name, #table_name))
end

local function cmp_keys(pt, st, keys, errs, ...)
	for _,k in ipairs(keys) do
		local pv = pt[k]
		local sv = st[k]
		if pv ~= sv then
			add(errs, fmt('%s.%s mismatch: expected: %s, got: %s', fmt(...), k, pv, sv))
		end
	end
end
local function cmp_map_str_keys(pt, st, errs, ...)
	for k,v in pairs(pt) do
		if isstr(k) and st[k] == nil then
			add(errs, fmt('%s.%s is missing', fmt(...), k))
		end
	end
	for k,v in pairs(st) do
		if isstr(k) and pt[k] == nil then
			add(errs, fmt('%s.%s is unknown', fmt(...), k))
		end
	end
end
local function cmp_arrays(pt, st, errs, ...)
	if #pt ~= #st then
		add(errs, fmt('%s length mismatch: expected: %d, got: %d',
			fmt(...), #pt, #st))
	end
	for i, pv in ipairs(pt) do
		local sv = st[i]
		if pv ~= sv then
			add(errs, fmt('%s[%d] mismatch: expected: %s, got: %s',
				fmt(...), i, pv, sv))
		end
	end
end
local function try_validate_table_schema(stored_schema, paper_schema)

	local errs = {}
	local table_name = paper_schema.name or stored_schema.name

	--compare table attributes
	cmp_keys(paper_schema, stored_schema, {
		'dyn_offset_size', 'is_index', 'val_table',
		'row_check_expr', 'row_check_error',
	}, errs, '%s', table_name)

	--compare field lists
	local pfields =  paper_schema.fields
	local sfields = stored_schema.fields
	cmp_map_str_keys(pfields, sfields, errs, '%s.%s', table_name, 'fields')
	for k, pf in pairs(pfields) do
		local sf = isstr(k) and sfields[k]
		if sf then
			cmp_keys(pf, sf, {
				'key_index', 'val_index', 'auto_increment',
				'col', 'col_pos', 'mdbx_type', 'maxlen', 'fixed', 'nozero', 'not_null',
				'scale', 'elem_size', 'descending', 'mdbx_collation', 'gen_expr',
				'gen_fn_version', 'check_expr', 'check_error', 'default_expr',
				'on_update_expr', 'fixed_offset', 'offset',
			}, errs, '%s.%s.%s', table_name, 'fields', k)
		end
	end

	--compare index declarations.
	local pixs = paper_schema.ixs
	local sixs = stored_schema.ixs
	if pixs or sixs then
		cmp_map_str_keys(
			pixs or empty,
			sixs or empty,
			errs, '%s.%s', table_name, 'ixs')
		--comparing ixs by name is not enough: their attrs must match too.
		for ix_name, pix in pairs(pixs or empty) do
			local six = sixs and sixs[ix_name]
			if six then
				cmp_keys(pix, six, {'is_unique'}, errs, '%s', ix_name)
			end
		end
	end

	local pfks = paper_schema.fks
	local sfks = stored_schema.fks
	if pfks or sfks then
		cmp_map_str_keys(pfks or empty, sfks or empty,
			errs, '%s.%s', table_name, 'fks')
		for fk_name, pfk in pairs(pfks or empty) do
			local sfk = sfks and sfks[fk_name]
			if sfk then
				cmp_keys(pfk, sfk, {'table', 'ref_table', 'ondelete'},
					errs, '%s.fks.%s', table_name, fk_name)
				cmp_arrays(pfk.cols, sfk.cols,
					errs, '%s.fks.%s.cols', table_name, fk_name)
				cmp_arrays(pfk.ref_cols, sfk.ref_cols,
					errs, '%s.fks.%s.ref_cols', table_name, fk_name)
				cmp_arrays(pfk.cols.desc or empty, sfk.cols.desc or empty,
					errs, '%s.fks.%s.cols.desc', table_name, fk_name)
			end
		end
	end

	if #errs > 0 then
		return false, fmt('schema mismatch for table: %s:\n\t%s',
			table_name, cat(errs, '\n\t'))
	end

	return true
end

--DBI OPEN & SCHEMA CACHE LOADING --------------------------------------------

local function load_live_schema(self, name)
	local schema = self.live_schema[name]
	if schema ~= nil then return schema or nil end
	local paper_schema = self.schema and self.schema.tables[name]
	local stored_schema = self:load_table_schema(name)
	if paper_schema and stored_schema then --schemas must match exactly
		layout_table_schema(paper_schema)
		local ok, err = try_validate_table_schema(stored_schema, paper_schema)
		self:check_schema('t_open', name, nil, ok, err)
	elseif paper_schema then --raw table
		self:check_schema('t_open', name, nil, false,
			'trying to open a raw table with a schema')
	elseif stored_schema then --lost paper schema, use stored
		paper_schema = stored_schema
	end
	schema = paper_schema
	if schema then
		compile_table_schema(schema)
		schema.ref_fks = stored_schema.ref_fks
		--setting live_schema now prevents cycles on recursive load_live_schema().
		self.live_schema[name] = schema
		for _,ix_schema in ipairs(schema.indexes or empty) do
			self.live_schema[ix_schema.name] = ix_schema
		end
		for k in pairs(schema.ref_fks or empty) do
			local tbl, fk_name = k:match'^([^/]+)/(.+)$'
			schema.ref_fks[k] = load_live_schema(self, tbl).fks[fk_name]
		end
	else
		self.live_schema[name] = false
	end
	return schema or nil
end
function Db:table_schema(tab)
	local name = self:table_name(tab)
	if name:has'/' then --index: resolve base table first which resolves the index
		load_live_schema(self, name:match'^([^/]+)/')
		return self.live_schema[name] or nil
	end
	return load_live_schema(self, name)
end

--a field named `name` (default `col`) copied from the finished column col of
--table tab.
function Db:field_from(tab, col, name)
	local f = update({}, self:table_schema(tab).fields[col])
	f.name = name or col
	return f
end

local function try_open(self, tab)
	local dbi, err = self:try_dbi_raw(tab)
	if not dbi then return nil, err end
	local schema = self:table_schema(tab)
	if schema then
		--open indexes now just to check for errors.
		for _,ix_schema in ipairs(schema.indexes or empty) do
			try_open(self, ix_schema.name)
		end
	end
	return dbi
end
function Db:try_dbi(tab)
	if typeof(tab) == 'number' then return tab end --tab=dbi
	local dbi = self.dbis[tab]
	if dbi then return dbi end
	if tab:has'/' then --index: open base table first which opens the index
		local base_tab = tab:match'^([^/]+)/'
		local dbi, err = try_open(self, base_tab)
		if not dbi then return nil, err end
		local dbi = self.dbis[tab]
		if not dbi then return nil, 'not_found' end
		return dbi
	else
		return try_open(self, tab)
	end
end
function Db:dbi(tab)
	local dbi, err = self:try_dbi(tab)
	if dbi then return dbi end
	return self:check_schema('t_open', self:table_name(tab), nil, nil, err)
end
function Db:try_dbi_schema(tab)
	local dbi, err = self:try_dbi(tab)
	if not dbi then return nil, err end
	return dbi, assert(self:table_schema(tab), 'table has no schema')
end
function Db:dbi_schema(tab)
	local dbi = self:dbi(tab)
	return dbi, assert(self:table_schema(tab), 'table has no schema')
end

--SCHEMA CACHE INVALIDATION --------------------------------------------------

function Db:without_schema(fn)
	if not self.schema or self._in_without_schema then
		fn()
		return
	end
	assert(self.txn, 'not in transaction')
	local real_live_schema = self.live_schema
	local real_schema = self.schema
	--without_schema() temporarily replaces self.live_schema. If fn runs DDL and
	--then aborts, _wtxn_end() clears self.dirty_schema while self.live_schema is
	--the temporary table. Without a local reference to that dirty table, the
	--names changed by the aborted DDL are lost, and restoring real_live_schema
	--can bring back schema objects mutated by the aborted transaction.
	local dirty_schema = self.dirty_schema
	local new_dirty_schema = not dirty_schema
	dirty_schema = dirty_schema or {}
	self.dirty_schema = dirty_schema
	self.live_schema = {}
	self.schema = nil
	self._in_without_schema = true
	local ok, err = pcall(fn)
	self._in_without_schema = false
	for name in pairs(dirty_schema) do
		--invalidate changed schemas before restoring because those schemas
		--could've been stored schemas from tables without a paper schema that
		--must now be reloaded.
		real_live_schema[name] = nil
	end
	--If fn aborted and then opened a new write txn, touch_schema() could have
	--created a new dirty table; invalidate real_live_schema from that table too.
	local current_dirty_schema = self.dirty_schema
	if current_dirty_schema and current_dirty_schema ~= dirty_schema then
		for name in pairs(current_dirty_schema) do
			real_live_schema[name] = nil
		end
	end
	--Do not leave behind the empty dirty table that we created only to keep a
	--stable local reference for touch_schema().
	if new_dirty_schema and current_dirty_schema == dirty_schema
		and not next(dirty_schema)
	then
		self.dirty_schema = nil
	end
	self.schema = real_schema
	self.live_schema = real_live_schema
	assert(ok, err)
end

local function touch_schema(self, name)
	--DDL ops only work on tables without a paper schema because paper schema
	--is immutable and can't be reloaded. that's why sync_schema() wraps DDL
	--in without_schema() so DDL ops can only see and mutate stored schemas.
	assert(not self.schema or not self.schema.tables[name])
	--DDL dirties up live schemas so we mark them and clear them on txn end.
	self.dirty_schema = self.dirty_schema or {}
	self.dirty_schema[name] = true
end

local function invalidate_dirty_schemas(self, commit, parent)
	if commit and parent then return end --promote dirty marks
	if not self.dirty_schema then return end
	for name in pairs(self.dirty_schema) do
		self.live_schema[name] = nil
	end
	if not parent then
		self.dirty_schema = nil
	end
end

--DDL / CREATE TABLE ---------------------------------------------------------

--paper schema field attrs (the rest are computed by layout).
--schema.diff() compares these with ~=, so a table or a function here would
local paper_field_attrs = update({
	col=1,
	not_null=1,
	default_expr=1,
	auto_increment=1,
	gen_expr=1,
	gen_fn_version=1,
	check_expr=1,
	check_error=1,
	on_update_expr=1,
}, field_type_attrs)

local function copy_base_schema(src, name)
	local schema = {
		name = name or assert(src.name),
		fields = {},
		pk = imap(assert(src.pk)),
		row_check_expr = src.row_check_expr,
		row_check_fn = not src.row_check_expr and src.row_check_fn or nil,
		row_check_error = src.row_check_error,
	}
	schema.pk.desc = imap(src.pk.desc)
	for _, src_f in ipairs(assert(src.fields)) do
		local f = {
			gen_fn = not src_f.gen_expr and src_f.gen_fn or nil,
			default_fn = not src_f.default_expr and src_f.default_fn or nil,
			check_fn = not src_f.check_expr and src_f.check_fn or nil,
			on_update_fn = not src_f.on_update_expr and src_f.on_update_fn or nil,
		}
		for k in pairs(paper_field_attrs) do
			f[k] = src_f[k]
		end
		add(schema.fields, f)
	end
	return schema
end

function Db:create_table(name, src_schema)
	assert(src_schema)
	assert(not src_schema.ixs)
	assert(not src_schema.fks)
	assert(not src_schema.name or src_schema.name == name)
	touch_schema(self, name)
	local schema = copy_base_schema(src_schema, name)
	layout_table_schema(schema)
	local dbi = self:create_table_raw(name, table_flags(schema))
	self:save_table_schema(schema)
	local schema = self:load_table_schema(name)
	compile_table_schema(schema)
	self.live_schema[name] = schema
	for _,ix_schema in ipairs(schema.indexes or empty) do
		self.live_schema[ix_schema.name] = ix_schema
	end
	return dbi
end

--DDL / ALTER TABLE ----------------------------------------------------------

local function check_alter_dependencies(self, old_schema, new_schema)

	--check secondary indexes.
	local pk_changed = schema.pk_change_affects(
			old_schema, new_schema, MS.index_field_attrs)
	for ix_name, ix in pairs(old_schema.ixs or empty) do
		self:check_schema('t_alter', old_schema.name, nil,
			not pk_changed,
			'primary key used by index: %s', ix_name)
		local changed, col =
			schema.cols_change_affects(
				old_schema, new_schema, ix, MS.index_field_attrs)
		self:check_schema('t_alter', old_schema.name, col,
			not changed,
			'column used by index: %s', ix_name)
	end

	--check outgoing foreign keys and their enforcement indexes.
	local fk_pk_changed = schema.pk_change_affects(
			old_schema, new_schema, MS.fk_field_attrs)
	for fk_name, fk in pairs(old_schema.fks or empty) do
		self:check_schema('t_alter', old_schema.name, nil,
			not fk_pk_changed,
			'primary key used by fk index: %s', fk_name)
		local changed, col =
			schema.cols_change_affects(
				old_schema, new_schema, fk.cols, MS.fk_field_attrs)
		self:check_schema('t_alter', old_schema.name, col,
			not changed,
			'column used by fk: %s', fk_name)
	end

	--check foreign keys referencing this table's primary key.
	local ref_pk_changed, col =
		schema.pk_change_affects(
			old_schema, new_schema, MS.fk_field_attrs)
	if ref_pk_changed then
		for _, fk in pairs(old_schema.ref_fks or empty) do
			self:check_schema('t_alter', old_schema.name, col, false,
				'primary key referenced by fk: %s/%s', fk.table, fk.name)
		end
	end
end

--a change to any of these on a val col makes alter_table() decode every row
--with the old schema and re-encode it with the new one.
local alter_val_rewrite_attrs = {
	'mdbx_type',
	'maxlen',
	'fixed',
	'nozero',
	'scale',
	'not_null',
	'elem_size',
	'val_index',
	'fixed_offset',
	'offset',
	'gen_expr',
	'gen_fn_version',
}

local function val_reencode_needed(old_schema, new_schema)
	if #old_schema.val_fields ~= #new_schema.val_fields
		or old_schema.dyn_offset_size ~= new_schema.dyn_offset_size
	then
		return true
	end
	for _, old_f in ipairs(old_schema.val_fields) do
		local new_f = new_schema.fields[old_f.col]
		if not new_f or not new_f.val_index then return true end
		for _, attr in ipairs(alter_val_rewrite_attrs) do
			if old_f[attr] ~= new_f[attr] then return true end
		end
	end
	return false
end

--a scaled col stores the value times its scale, so changing the scale has to
--change the stored numbers too: decoding and re-encoding alone would keep the
--same number, which now stands for a different amount.
--going to a smaller scale drops digits, so the result is rounded.
local function rescaled_cols(old_schema, new_schema)
	local cols
	for _, f in ipairs(new_schema.fields) do
		local old_f = old_schema.fields[f.col]
		local scale = f.scale or 1
		local old_scale = old_f and old_f.scale or 1
		if old_f and scale ~= old_scale then
			cols = cols or {}
			add(cols, {col = f.col, factor = scale / old_scale})
		end
	end
	return cols
end

local function apply_rescale(cols, row)
	for _, c in ipairs(cols) do
		local val = row[c.col]
		if val ~= nil and val ~= null then
			row[c.col] = round(val * c.factor)
		end
	end
end

--rebuild a row for the new schema. clear values in cols that change to or from
--file, and queue files from dropped or retyped cols for removal.
local function rebuild_row(
	db, old_schema, new_schema, event, rescale, row, k, k_sz, v, v_sz
)
	decode_key(old_schema, k, k_sz, row, '{}')
	decode_val_with_null(old_schema, v, v_sz, row)
	for _, f in ipairs(old_schema.file_fields or empty) do
		local new_f = new_schema.fields[f.col]
		if not (new_f and new_f.mdbx_type == 'file') and row[f.col] ~= null then
			queue_file_removal(db, row[f.col].file_name)
			row[f.col] = null
		end
	end
	for _, f in ipairs(new_schema.file_fields or empty) do
		local old_f = old_schema.fields[f.col]
		if old_f and old_f.mdbx_type ~= 'file' then row[f.col] = null end
	end
	if rescale then
		apply_rescale(rescale, row)
	end
	if new_schema.has_gen_fn then
		apply_col_gen_fns(db, event, new_schema, row)
	end
	check_row_constraint(db, event, new_schema, row)
end

local function alter_values_in_place(self, dbi, old_schema, new_schema, event)
	local cur = self:cursor_raw(dbi)
	local ok, k, k_sz, v, v_sz = cur:first_raw()
	local row = {}
	local rescale = rescaled_cols(old_schema, new_schema)
	local kk = take_key_rec_buffer()
	local val_buf = take_val_rec_buffer()
	while ok do
		copy(kk, k, k_sz)
		rebuild_row(self, old_schema, new_schema, event, rescale, row,
			k, k_sz, v, v_sz)
		local nv, nv_buf_sz = val_buf(new_schema.val_fields.max_rec_size)
		local nv_sz = encode_val(
			self, new_schema, event, nv, nv_buf_sz,
			new_schema.val_cols, '{}', row)
		assert(cur:try_put_raw(kk, k_sz, nv, nv_sz, C.MDBX_CURRENT))
		ok, k, k_sz, v, v_sz = cur:next_raw()
	end
	add(free_key_rec_buffers, kk)
	add(free_val_rec_buffers, val_buf)
	cur:close()
end

local key_rewrite_attrs = update({not_null=1}, field_type_attrs)

local function alter_via_temp_table(self, dbi, old_schema, new_schema, event)

	--create the replacement table and capture its sequence.
	local temp_name = '$alter/'..uuid()
	local temp_dbi = self:create_table_raw(temp_name, table_flags(new_schema))
	local sequence = self:seq(dbi, 0)

	--reencode every key and value into the replacement table.
	local row = {}
	local rescale = rescaled_cols(old_schema, new_schema)
	local nk, nk_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
	local val_buf = take_val_rec_buffer()
	for _, k, k_sz, v, v_sz in self:each_raw(dbi) do
		rebuild_row(self, old_schema, new_schema, event, rescale, row,
			k, k_sz, v, v_sz)
		local nv, nv_buf_sz = val_buf(new_schema.val_fields.max_rec_size)
		local nk_sz = encode_key(self, new_schema, event, nil, true,
			nk, nk_buf_sz, new_schema.cols, '{}', row)
		local nv_sz = encode_val(
			self, new_schema, event, nv, nv_buf_sz,
			new_schema.cols, '{}', row)
		local ok, err = self:try_insert_raw(temp_dbi, nk, nk_sz, nv, nv_sz)
		self:check_schema('t_alter', old_schema.name, nil, ok, err)
	end
	add(free_key_rec_buffers, nk)
	add(free_val_rec_buffers, val_buf)

	--restore table state and replace the old DBI.
	if sequence > 0 then
		self:seq(temp_dbi, sequence)
	end

	assert(self:drop_table_raw(dbi))
	self:rename_table_raw(temp_name, old_schema.name)
end

local function check_existing_rows(
	self, dbi, old_schema, new_schema, event, rewrite_keys, rewrite_vals
)
	local fields
	for _, f in ipairs(new_schema.fields) do
		local old_f = old_schema.fields[f.col]
		if f.check_fn and f.check_expr ~= (old_f and old_f.check_expr)
			and not (f.key_index and rewrite_keys)
			and not (f.val_index and rewrite_vals)
		then
			fields = fields or {}
			add(fields, f)
		end
	end
	local check_rows = new_schema.row_check_fn
		and new_schema.row_check_expr ~= old_schema.row_check_expr
		and not rewrite_keys and not rewrite_vals
	if not fields and not check_rows then return end
	local kb, kb_sz = key_decode_buffer, MDBX_MAX_KEY_SIZE
	local row = check_rows and {}
	local bad_f
	for cur, k, k_sz, v, v_sz in self:each_raw(dbi) do
		for _, f in ipairs(fields or empty) do
			local val = decode_ix_col(new_schema, f, k, k_sz, v, v_sz, kb, kb_sz)
			if val ~= nil and not f.check_fn(val) then bad_f = f; break end
		end
		if not bad_f and check_rows then
			decode_key(new_schema, k, k_sz, row, '{}')
			decode_val_with_null(new_schema, v, v_sz, row)
			if not new_schema.row_check_fn(row) then
				cur:close()
				fail_row_check(self, event, new_schema)
			end
		end
		if bad_f then cur:close(); break end
	end
	if bad_f then
		self:check_col(event, new_schema.name, bad_f.col, false,
			field_check_error(bad_f))
	end
end

function Db:alter_table(tab, src_schema)
	local table_name = self:table_name(tab)
	local dbi, old_schema = self:dbi_schema(table_name)
	self:check_schema('t_alter', table_name, nil,
		not old_schema.is_index, 'cannot alter index table')
	assert(not src_schema.name or src_schema.name == table_name)

	--build and validate the new schema.
	local new_schema = copy_base_schema(src_schema, old_schema.name)
	check_alter_dependencies(self, old_schema, new_schema)
	new_schema.ixs = old_schema.ixs
	new_schema.fks = old_schema.fks
	new_schema.ref_fks = old_schema.ref_fks
	layout_table_schema(new_schema)

	--compile fresh runtime schemas for every surviving index.
	compile_table_schema(new_schema)

	--rewrite records when their physical encoding changes.
	touch_schema(self, table_name)
	local event = {type = 'schema', event = 't_alter', table = table_name}
	local rewrite_keys =
		schema.pk_change_affects(
			old_schema, new_schema, key_rewrite_attrs)
	local rewrite_vals = rewrite_keys
		or val_reencode_needed(old_schema, new_schema)
	if rewrite_keys then
		alter_via_temp_table(self, dbi, old_schema, new_schema, event)
	elseif rewrite_vals then
		alter_values_in_place(self, dbi, old_schema, new_schema, event)
	end
	check_existing_rows(self, dbi, old_schema, new_schema, event,
		rewrite_keys, rewrite_vals)

	--install the new schema graph.
	self:save_table_schema(new_schema)
	self.live_schema[table_name] = new_schema
	for _, ix_schema in ipairs(new_schema.indexes or empty) do
		touch_schema(self, ix_schema.name)
		self.live_schema[ix_schema.name] = ix_schema
	end
	return true
end

function Db:drop_table(tab)
	local name = self:table_name(tab)
	local dbi, schema = self:try_dbi_schema(name)
	if not dbi then return nil, schema end --schema=err
	touch_schema(self, name)
	--as a child: drop the reverse refs our fks hold on their parents.
	if schema.fks then
		for fk_name, fk in pairs(schema.fks) do
			local _, ref_schema = self:dbi_schema(fk.ref_table)
			if ref_schema and ref_schema.ref_fks then
				touch_schema(self, ref_schema.name)
				ref_schema.ref_fks[name..'/'..fk_name] = nil
				if not next(ref_schema.ref_fks) then ref_schema.ref_fks = nil end
				self:save_table_schema(ref_schema)
			end
		end
	end
	--as a parent: untangle children referencing us (drop their fks, keep them).
	if schema.ref_fks then
		for _, fk in pairs(schema.ref_fks) do
			local _, child_schema = self:dbi_schema(fk.table)
			if child_schema then self:detach_fk(child_schema, fk.name, fk) end
		end
	end
	for _,ix_schema in ipairs(schema.indexes or empty) do
		self:drop_table(ix_schema.name)
	end
	if schema.file_fields then
		for _, _, _, v, v_sz in self:each_raw(dbi) do
			--queue writes can invalidate the record pointer.
			local v_copy = u8a(v_sz); copy(v_copy, v, v_sz)
			update_files(self, schema, nil, 0, v_copy, v_sz)
		end
	end
	assert(self:drop_table_raw(dbi))
	self:drop_table_schema(name)
	self.live_schema[name] = nil
	return true
end

--DDL / RENAME TABLE ---------------------------------------------------------

--[[
rename an index table to new_ix: rename the dbi, move its $schema row, and fix
its back-references (name, val_table) and the val_schema.ixs map. val_table is
taken from val_schema.name, so this works both when the table itself was renamed
(name already updated) and when only the index names change (column rename).
]]
local function rename_index(self, val_schema, ix_schema, new_ix)
	local old_ix = ix_schema.name
	touch_schema(self, old_ix)
	touch_schema(self, new_ix)
	self:rename_table_raw(old_ix, new_ix)
	self:drop_table_schema(old_ix)
	self.live_schema[old_ix] = nil
	ix_schema.name = new_ix
	ix_schema.val_table = val_schema.name
	self:save_table_schema(ix_schema)
	self.live_schema[new_ix] = ix_schema
	val_schema.indexes[old_ix] = nil
	val_schema.indexes[new_ix] = ix_schema
	if val_schema.ixs and val_schema.ixs[old_ix] ~= nil then --user index: rekey ixs.
		val_schema.ixs[new_ix] = val_schema.ixs[old_ix]
		val_schema.ixs[old_ix] = nil
	end
end
function Db:rename_table(tab, new_name)
	local old_name = self:table_name(tab)
	touch_schema(self, old_name)
	touch_schema(self, new_name)
	local schema = self:table_schema(old_name)
	for _, fk in pairs(schema and schema.fks or empty) do
		if fk.ref_table ~= old_name then self:dbi_schema(fk.ref_table) end
	end
	self:rename_table_raw(old_name, new_name)
	self.live_schema[old_name] = nil
	if not schema then
		self.live_schema[new_name] = false
		return
	end
	schema.name = new_name --set first: rename_index derives val_table from it
	self.live_schema[new_name] = schema
	--index table names embed the table name, so rename each.
	for _, ix_schema in ipairs(schema.indexes or empty) do
		rename_index(self, schema, ix_schema,
			new_name .. ix_schema.name:sub(#old_name + 1))
	end
	--fk references embed table names; fix them after the index rename above.
	if schema.fks then --as a child: its fk.table and each parent's reverse ref.
		for fk_name, fk in pairs(schema.fks) do
			fk.table = new_name
			local self_ref = fk.ref_table == old_name
			if self_ref then fk.ref_table = new_name end
			local ref_schema = self_ref and schema
				or select(2, self:dbi_schema(fk.ref_table))
			if ref_schema and ref_schema.ref_fks then
				touch_schema(self, ref_schema.name)
				ref_schema.ref_fks[old_name..'/'..fk_name] = nil
				ref_schema.ref_fks[new_name..'/'..fk_name] = fk
				if not self_ref then self:save_table_schema(ref_schema) end
			end
		end
	end
	if schema.ref_fks then --as a parent: each referencing child points back to us.
		for _, fk in pairs(schema.ref_fks) do
			if fk.table ~= new_name then --self-refs handled in the fks loop
				local _, child_schema = self:dbi_schema(fk.table)
				if child_schema then
					touch_schema(self, child_schema.name)
					fk.ref_table = new_name
					self:save_table_schema(child_schema)
				end
			end
		end
	end
	self:drop_table_schema(old_name)
	self:save_table_schema(schema)
end

--DDL / RENAME COLUMN --------------------------------------------------------

--[[
rename a column. encoding is positional (col_pos + offsets), so no row or index
data is rewritten; this only updates names: the field, the pk, the dependent
index/fk-index tables (whose names embed the column), the fks that use the
column, and the (descriptive) ref_cols of children when a pk column is renamed.
]]
local function rename_in_list(list, old, new) --returns true if `old` was present
	for i = 1, #list do
		if list[i] == old then list[i] = new; return true end
	end
end
function Db:rename_column(tab, old_col, new_col)
	local dbi, schema = self:dbi_schema(tab)
	local f = schema.fields[old_col]
	self:check_schema('c_rename', schema.name, old_col, f, 'not_found')
	self:check_schema('c_rename', schema.name, new_col,
		valid_col_name(new_col),
		'invalid field name: %s.%s', schema.name, new_col)
	self:check_schema('c_rename', schema.name, new_col,
		not schema.fields[new_col], 'column exists: %s.%s', schema.name, new_col)
	touch_schema(self, schema.name)
	local in_pk = schema.pk and rename_in_list(schema.pk, old_col, new_col)
	f.col = new_col
	schema.fields[new_col] = f
	schema.fields[old_col] = nil
	--indexes containing the column: their names embed it, so rename the tables.
	for _, ix in ipairs(schema.indexes or empty) do
		if rename_in_list(ix.pk, old_col, new_col) then
			local xf = ix.fields[old_col] --the index's own field copy
			if xf then
				xf.col = new_col
				ix.fields[new_col] = xf
				ix.fields[old_col] = nil
			end
			local old_ix = ix.name
			local new_ix = format_ix_name(schema.name, ix.pk)
			local ix_def = schema.ixs and schema.ixs[old_ix]
			if ix_def and ix_def ~= ix.pk then
				assert(rename_in_list(ix_def, old_col, new_col))
			end
			rename_index(self, schema, ix, new_ix)
		end
	end
	if schema.indexes then
		sort(schema.indexes, function(a, b) return a.name < b.name end)
	end
	--fks using the column (child side): update cols, identity and parent reverse ref.
	if schema.fks then
		local fks = {}
		for fk_name, fk in pairs(schema.fks) do
			rename_in_list(fk.cols, old_col, new_col)
			local new_fk_name = format_fk_name(fk.cols)
			if new_fk_name ~= fk_name then
				local ref_schema = fk.ref_table == schema.name and schema
					or select(2, self:dbi_schema(fk.ref_table))
				touch_schema(self, ref_schema.name)
				ref_schema.ref_fks[schema.name..'/'..fk_name] = nil
				fk.name = new_fk_name
				ref_schema.ref_fks[schema.name..'/'..new_fk_name] = fk
				if ref_schema ~= schema then self:save_table_schema(ref_schema) end
			end
			fks[new_fk_name] = fk
		end
		schema.fks = fks
	end
	--this table is a parent and a pk column changed: fix children's ref_cols.
	if in_pk and schema.ref_fks then
		for _, fk in pairs(schema.ref_fks) do
			local _, child = self:dbi_schema(fk.table)
			if child and fk.ref_cols then
				touch_schema(self, child.name)
				if rename_in_list(fk.ref_cols, old_col, new_col) then
					self:save_table_schema(child)
				end
			end
		end
	end
	--rebuild name-derived state (col lists, C schema): the table first, then every
	--index, since each index's val_cols references the table's (now rebuilt) list.
	schema.compiled = nil
	compile_table_schema(schema)
	for _, ix in ipairs(schema.indexes or empty) do
		ix.compiled = nil
		compile_table_schema(ix)
	end
	self:save_table_schema(schema)
	return true
end

--INDEXES --------------------------------------------------------------------

local ix1_key_rec_buffer = u8a(MDBX_MAX_KEY_SIZE)
local ix2_key_rec_buffer = u8a(MDBX_MAX_KEY_SIZE)
local ix_pk_col_buf = u8a(MDBX_MAX_KEY_SIZE)

local function ix_cols(cols)
	local t = {}
	for i,col in ipairs(cols) do
		t[i] = cols.desc and cols.desc[i] and col..':desc' or col
	end
	return t
end
--[[local]] function format_ix_name(tbl_name, cols)
	return _('%s/%s', tbl_name, cat(ix_cols(cols), ','))
end

--[[local]] function index_schema(val_schema, src_cols, is_unique)
	local cols = imap(src_cols)
	cols.desc = imap(src_cols.desc)
	local ix_name = format_ix_name(val_schema.name, cols)
	local ix_fields = {}
	for _,col in ipairs(cols) do
		local f = assertf(val_schema.fields[col],
			'index: %s unknown field %s.%s', ix_name, val_schema.name, col)
		local ix_f = {
			col = f.col,
			not_null = f.not_null,
		}
		for k in pairs(field_type_attrs) do
			ix_f[k] = f[k]
		end
		add(ix_fields, ix_f)
	end
	local ix_schema = {
		name = ix_name,
		fields = ix_fields,
		pk = cols,
		is_unique = is_unique,
		is_index = true,
		val_table = val_schema.name,
		val_schema = val_schema,
	}
	return ix_schema
end

--[[local]] function compile_index_schema(ix_schema)

	assert(ix_schema.is_index)

	local val_table = assert(ix_schema.val_table)
	local val_schema = assert(ix_schema.val_schema) --base table is layouted

	local cols = cols_list(cat(ix_schema.pk, ' '))
	local dt = {}

	--default val_cols for index tables are the val_cols of the val_table.
	ix_schema.val_cols = val_schema.val_cols

	--dup values (base table pks) have fixed size when the pk is fixed-size.
	--used for the MDBX_DUPFIXED flag (table_flags) and bulk iteration (each_dup).
	local dup_fixed = true
	for _, f in ipairs(val_schema.key_fields) do
		if f.maxlen and not f.fixed then
			dup_fixed = false
			break
		end
	end
	ix_schema.dup_fixedsize = dup_fixed and val_schema.key_fields.max_rec_size or nil

	--[[
	an index col may be a pk col of the val_table (e.g. composite-pk fk). for the
	common val-only case, decode_val handles everything. for the mixed case, decode
	each col individually into the right positional slot (dt[i] for cols[i]):
	val cols via schema_get_val, pk cols via schema_get_key with pp=nil (random
	access mode -- skips the sequential-scan optimisation, but avoids a separate
	buffer and stays with the cheap integer-keyed dt arrays throughout).
	]]
	local has_pk_col = false
	for _, col in ipairs(cols) do
		if val_schema.fields[col].key_index then has_pk_col = true; break end
	end
	local function decode_ix_into(k, k_sz, v, v_sz, out_dt)
		if not has_pk_col then
			decode_val(val_schema, v, v_sz, out_dt, cols, '[]')
			return
		end
		local kb, kb_sz = ix_pk_col_buf, MDBX_MAX_KEY_SIZE
		for i, col in ipairs(cols) do
			out_dt[i] = decode_ix_col(val_schema, val_schema.fields[col],
				k, k_sz, v, v_sz, kb, kb_sz)
		end
	end
	local dt0 = {}

	--create index methods

	function ix_schema.try_create(ix_schema, self, event)
		local name = ix_schema.name
		touch_schema(self, name)
		layout_table_schema(ix_schema)
		compile_table_schema(ix_schema)
		local ix_dbi = self:create_table_raw(name, table_flags(ix_schema))
		self:save_table_schema(ix_schema)
		local xk, xk_buf_sz = ix1_key_rec_buffer, MDBX_MAX_KEY_SIZE
		local xv, xv_buf_sz = val_rec_buffer(val_schema.key_fields.max_rec_size)
		for cur, k, k_sz, v, v_sz in self:each_raw(val_table) do
			decode_ix_into(k, k_sz, v, v_sz, dt)
			--a key with a null in it may repeat in a unique index.
			local xk_sz, _, null_col = encode_key(self, ix_schema, event, nil,
				false, xk, xk_buf_sz, cols, '[]', dt)
			assert(k_sz <= xv_buf_sz, k_sz)
			copy(xv, k, k_sz)
			local ok = self:try_put_raw(ix_dbi, xk, xk_sz, xv, k_sz,
				ix_schema.is_unique and not null_col
					and C.MDBX_NOOVERWRITE or nil)
			if not ok then
				return false, 'duplicate_key'
			end
		end
		return true
	end

	function ix_schema.update(ix_schema, self, k, k_sz, v, v_sz, v0, v0_sz, cur)

		local ix_dbi
		local unique = ix_schema.is_unique

		--[[ cases to cover:
		      record       index
         ----------------------
				A -> X       X -> A  existing record and associated index key
			----------------------
			~  A -> X       X -> A  record updated but ix key didn't change: skip
			~  A -> Y    -  X -> A  record updated: remove old index
			             +  Y -> A  and add new index
			+  B -> X    x  X -> B  record inserted: unique key violation
			+  B -> Y    +  Y -> B  record inserted: add index
		]]

		--derive index key from v (key cols come from k, val cols from v)
		local xk, xk_buf_sz = ix1_key_rec_buffer, MDBX_MAX_KEY_SIZE
		decode_ix_into(k, k_sz, v, v_sz, dt)
		local xk_sz, _, null_col = encode_key(self, ix_schema, 'i_update', nil,
			false, xk, xk_buf_sz, cols, '[]', dt)
		clear(dt)

		if v0 then --record updated: remove the old index record

			--derive old index key from v0.
			--pk k is unchanged; only the val record differs.
			local xk0, xk0_buf_sz = ix2_key_rec_buffer, MDBX_MAX_KEY_SIZE
			decode_ix_into(k, k_sz, v0, v0_sz, dt0)
			local xk0_sz = encode_key(self, ix_schema, 'i_update', nil,
				false, xk0, xk0_buf_sz, cols, '[]', dt0)
			clear(dt0)

			--abort if index key didn't change
			if xk_sz == xk0_sz and memcmp(xk, xk0, xk_sz) == 0 then
				return true
			end

			if cur then
				cur:try_del_raw()
			else
				ix_dbi = self:dbi_raw(ix_schema.name) --live name: survives rename
				assert(self:try_del_raw(ix_dbi, xk0, xk0_sz, k, k_sz))
			end
		end

		if cur then
			return cur:try_put_raw(xk, xk_sz, k, k_sz,
				unique and not null_col and C.MDBX_NOOVERWRITE or nil)
		end
		ix_dbi = ix_dbi or self:dbi_raw(ix_schema.name)
		return self:try_put_raw(ix_dbi, xk, xk_sz, k, k_sz,
			unique and not null_col and C.MDBX_NOOVERWRITE or nil)
	end

	function ix_schema.del(ix_schema, self, k, k_sz, v0, v0_sz)
		local ix_dbi = self:dbi_raw(ix_schema.name)
		local xk0, xk0_buf_sz = ix2_key_rec_buffer, MDBX_MAX_KEY_SIZE
		decode_ix_into(k, k_sz, v0, v0_sz, dt0)
		local xk0_sz = encode_key(self, ix_schema, 'i_del', nil, false,
			xk0, xk0_buf_sz, cols, '[]', dt0)
		clear(dt0)
		assert(self:try_del_raw(ix_dbi, xk0, xk0_sz, k, k_sz))
	end

	--the index key of base row (k, v), in a reusable buffer.
	function ix_schema.row_key(ix_schema, self, k, k_sz, v, v_sz) -- -> xk, xk_sz
		local xk, xk_buf_sz = ix1_key_rec_buffer, MDBX_MAX_KEY_SIZE
		decode_ix_into(k, k_sz, v, v_sz, dt)
		local xk_sz = encode_key(self, ix_schema, 'i_key', nil,
			false, xk, xk_buf_sz, cols, '[]', dt)
		clear(dt)
		return xk, xk_sz
	end

end

--create the index table, populate it from existing rows, and register it.
local function build_index(self, event, val_schema, ix_schema)
	layout_table_schema(ix_schema)
	compile_table_schema(ix_schema)
	local op = {type = 'schema', event = event, table = val_schema.name}
	local ok, err = ix_schema:try_create(self, op)
	self:check_schema(event, val_schema.name, nil, ok, err)
	local indexes = attr(val_schema, 'indexes')
	binsearch_insert(indexes, ix_schema, function(t, i, s)
		return t[i].name < s.name
	end)
	indexes[ix_schema.name] = ix_schema
	self.live_schema[ix_schema.name] = ix_schema
end

local function drop_index_table(self, val_schema, ix_schema)
	assert(self:drop_table(ix_schema.name))
	val_schema.indexes[ix_schema.name] = nil
	assert(remove_value(val_schema.indexes, ix_schema))
	if #val_schema.indexes == 0 then val_schema.indexes = nil end
end

local function validate_unique_index(self, ix_schema)
	local prev, prev_sz
	for cur, k, k_sz in self:each_raw(ix_schema.name) do
		if prev_sz then
			--a repeated key is a duplicate only when it has no null in it.
			if k_sz == prev_sz and memcmp(k, prev, k_sz) == 0
				and C.schema_key_has_null(ix_schema._st, k) == 0
			then
				cur:close()
				return false, 'duplicate_key'
			end
		end
		prev = key_rec_buffer
		copy(prev, k, k_sz)
		prev_sz = k_sz
	end
	return true
end

function Db:add_index(val_table, ix)
	local val_dbi, val_schema = self:dbi_schema(val_table)
	local ix_name = format_ix_name(val_schema.name, ix)
	self:check_schema('i_add', val_schema.name, nil, #ix > 0,
		'index has no columns: %s', ix_name)
	local seen = {}
	local max_rec_size = 0
	for _, col in ipairs(ix) do
		local f = val_schema.fields[col]
		self:check_schema('i_add', val_schema.name, col, f,
			'index: %s unknown field %s.%s', ix_name, val_schema.name, col)
		self:check_schema('i_add', val_schema.name, col, not seen[col],
			'duplicate index field: %s.%s', val_schema.name, col)
		seen[col] = true
		if f.maxlen and not f.fixed then
			self:check_schema('i_add', val_schema.name, col, f.nozero,
				'varsize key col must be nozero: %s.%s', val_schema.name, col)
		end
		local maxlen = f.maxlen
		if maxlen and f.mdbx_collation then
			maxlen = collator(f.mdbx_collation).max_len(maxlen)
		end
		maxlen = maxlen and maxlen + (f.fixed and 0 or 1) or 1
		max_rec_size = max_rec_size + maxlen * f.elem_size
			+ (not f.not_null and 1 or 0)
	end
	local ix_schema = index_schema(val_schema, ix, ix.is_unique)
	local db_max_key_size = mdbx_max_key_size(table_flags(ix_schema))
	self:check_schema('i_add', val_schema.name, nil,
		max_rec_size <= db_max_key_size,
		'pk too big: %d bytes (max is %d bytes)',
		max_rec_size, db_max_key_size)
	self:check_schema('i_add', val_schema.name, nil,
		not (val_schema.ixs and val_schema.ixs[ix_schema.name]),
		'index exists: %s', ix_schema.name)
	touch_schema(self, val_schema.name)
	attr(val_schema, 'ixs')[ix_schema.name] = ix
	local stored_ix_schema =
		val_schema.indexes and val_schema.indexes[ix_schema.name]
	if stored_ix_schema then
		if ix_schema.is_unique and not stored_ix_schema.is_unique then
			local ok, err = validate_unique_index(self, stored_ix_schema)
			self:check_schema('i_add', val_schema.name, nil, ok, err)
			touch_schema(self, stored_ix_schema.name)
			stored_ix_schema.is_unique = true
			self:save_table_schema(stored_ix_schema)
		end
	else
		build_index(self, 'i_add', val_schema, ix_schema)
	end
	self:save_table_schema(val_schema)
	return true, nil, ix_schema.name
end

function Db:drop_index(ix_name)
	local val_table = assert(ix_name:match'^[^/]+')
	local val_dbi, val_schema = self:dbi_schema(val_table)
	self:check_schema('i_drop', val_table, nil,
		val_schema.ixs and val_schema.ixs[ix_name],
		'index not found: %s', ix_name)
	touch_schema(self, val_schema.name)
	local ix_schema = assert(val_schema.indexes[ix_name])
	val_schema.ixs[ix_name] = nil
	if not next(val_schema.ixs) then val_schema.ixs = nil end
	local fk = val_schema.fks and val_schema.fks[format_fk_name(ix_schema.pk)]
	if fk and fk.index == ix_schema then
		if ix_schema.is_unique then
			touch_schema(self, ix_schema.name)
			ix_schema.is_unique = nil
			self:save_table_schema(ix_schema)
		end
	else
		drop_index_table(self, val_schema, ix_schema)
	end
	self:save_table_schema(val_schema)
	return true
end

--DDL / FOREIGN KEYS ---------------------------------------------------------

--register a foreign key (child.cols -> ref_table.pk) on the child table.
--input shape is schema.lua's fk definition without a caller-supplied name.
--[[local]] function format_fk_name(cols)
	return cat(cols, ',')
end
--check that existing rows satisfy the fk: every child row whose fk cols are all
--non-null must reference an existing parent row (MATCH SIMPLE: a row with any
--null fk col is skipped). mirrors how add_index validates existing data.
local function check_existing_fk(self, event, schema, fk_name, fk)
	local ref_dbi, ref_schema = self:dbi_schema(fk.ref_table)
	local n = #fk.cols
	for cur, row in self:each(fk.table, '{}') do
		local skip = false
		local vals = {}
		for i = 1, n do
			local v = row[fk.cols[i]]
			if v == nil or v == null then skip = true; break end
			vals[i] = v
		end
		if not skip then
			local pk, pk_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
			local pk_sz = encode_key(self, ref_schema, event, nil, false,
				pk, pk_buf_sz, ref_schema.key_cols, nil, unpack(vals, 1, n))
			local found = self:find_raw(ref_dbi, pk, pk_sz)
			add(free_key_rec_buffers, pk)
			if not found then
				cur:close()
				return false, fmt('fk %s: existing row references missing %s',
					fk_name, fk.ref_table)
			end
		end
	end
	return true
end
function Db:add_fk(fk)
	local event = {type = 'schema', event = 'fk_add', table = fk.table}
	local dbi, schema = self:dbi_schema(fk.table)
	self:check_schema('fk_add', fk.table, nil, fk.cols and #fk.cols > 0,
		'fk has no columns')
	self:check_schema('fk_add', fk.table, nil,
		fk.ondelete == nil or fk.ondelete == 'cascade' or fk.ondelete == 'set null',
		'invalid ondelete: %s', fk.ondelete)
	self:check_schema('fk_add', fk.table, nil,
		fk.onupdate == nil or fk.onupdate == 'cascade',
		'invalid onupdate: %s', fk.onupdate)
	local fk_name = format_fk_name(fk.cols)
	self:check_schema('fk_add', fk.table, nil,
		not (schema.fks and schema.fks[fk_name]),
		'fk already exists: %s', fk_name)
	local ref_dbi, ref_schema = self:try_dbi_schema(fk.ref_table)
	self:check_schema('fk_add', fk.table, nil, ref_dbi,
		'fk %s: ref table missing: %s', fk_name, fk.ref_table)
	self:check_schema('fk_add', fk.table, nil,
		fk.ref_cols and #fk.cols == #fk.ref_cols and #fk.ref_cols == #ref_schema.pk,
		'fk %s: column count mismatch', fk_name)
	local seen = {}
	for i, col in ipairs(fk.cols) do
		local f = schema.fields[col]
		self:check_schema('fk_add', fk.table, col, f,
			'fk %s: unknown column: %s.%s', fk_name, fk.table, col)
		self:check_schema('fk_add', fk.table, col, not seen[col],
			'fk %s: duplicate column: %s.%s', fk_name, fk.table, col)
		seen[col] = true
		local ref_col = fk.ref_cols[i]
		self:check_schema('fk_add', fk.table, col, ref_col == ref_schema.pk[i],
			'fk %s: ref column must be pk column %s.%s',
			fk_name, fk.ref_table, ref_schema.pk[i])
		local ref_f = ref_schema.fields[ref_col]
		for k in sortedpairs(field_type_attrs) do
			self:check_schema('fk_add', fk.table, col, f[k] == ref_f[k],
				'fk %s: incompatible fields %s.%s and %s.%s: %s mismatch',
				fk_name, fk.table, col, fk.ref_table, ref_col, k)
		end
		if fk.ondelete == 'set null' then
			self:check_schema('fk_add', fk.table, col, not f.not_null,
				'fk %s: set null column must be nullable: %s.%s',
				fk_name, fk.table, col)
		end
	end
	--reject if existing data already violates the fk (before any change).
	local ok, err = check_existing_fk(self, event, schema, fk_name, fk)
	self:check_schema('fk_add', fk.table, nil, ok, err)

	--install the fk and its index; the fk index follows the ref pk's
	--per-column direction so scans can reuse raw key bytes instead of
	--going through key_reencode.
	touch_schema(self, schema.name)
	fk.name = fk_name
	fk.cols.desc = imap(ref_schema.pk.desc)
	local ix_name = format_ix_name(schema.name, fk.cols)
	local ix_schema = schema.indexes and schema.indexes[ix_name]
	if not ix_schema then
		ix_schema = index_schema(schema, fk.cols)
		build_index(self, 'fk_add', schema, ix_schema)
	end
	fk.index = ix_schema
	attr(schema, 'fks')[fk_name] = fk
	self:save_table_schema(schema)

	--register the reverse ref on the parent for delete-time enforcement.
	touch_schema(self, ref_schema.name)
	attr(ref_schema, 'ref_fks')[fk.table..'/'..fk_name] = fk
	self:save_table_schema(ref_schema)
	return true
end

function Db:drop_fk(table_name, fk_name)
	local dbi, schema = self:dbi_schema(table_name)
	local stored = schema.fks and schema.fks[fk_name]
	self:check_schema('fk_drop', table_name, nil, stored,
		'fk not found: %s', fk_name)
	--load parent before detach so ref_fks relinking can find stored in child.fks.
	local _, ref_schema = self:dbi_schema(stored.ref_table)
	self:detach_fk(schema, fk_name, stored)
	if ref_schema and ref_schema.ref_fks then
		touch_schema(self, ref_schema.name)
		ref_schema.ref_fks[stored.table..'/'..fk_name] = nil
		if not next(ref_schema.ref_fks) then ref_schema.ref_fks = nil end
		self:save_table_schema(ref_schema)
	end
	return true
end

--remove a fk from its child table and release its index.
--used by drop_fk and by drop_table when untangling a dropped parent's children.
function Db:detach_fk(schema, fk_name, fk)
	touch_schema(self, schema.name)
	local ix_schema = assert(fk.index)
	schema.fks[fk_name] = nil
	if not next(schema.fks) then schema.fks = nil end
	if not (schema.ixs and schema.ixs[ix_schema.name]) then
		drop_index_table(self, schema, ix_schema)
	end
	self:save_table_schema(schema)
end

--DDL / SCHEMA SYNC ----------------------------------------------------------

MS.engine = 'mdbx'

function mdbx_schema()
	return schema.new(update({}, MS))
end

--field-diff attrs: a paper schema's field attrs plus col_pos (catches reordering).
MS.diff_field_attrs = update({col_pos=1}, paper_field_attrs)
MS.diff_table_attrs = {row_check_expr=1, row_check_error=1}

--a change to any of these on an indexed col forces the index to be rebuilt.
MS.index_field_attrs = update({not_null=1, gen_expr=1, gen_fn_version=1}, field_type_attrs)
MS.fk_field_attrs = MS.index_field_attrs

MS.supports_fks = true
MS.indexes_store_pk = true
MS.fk_indexes_store_pk = true

function MS:format_ix_name(tbl_name, cols)
	return format_ix_name(tbl_name, cols)
end

function MS:format_fk_name(tbl_name, cols, ref_table, ondelete)
	return format_fk_name(cols)
end

function Db:layout_schema()
	for table_name, table_schema in sortedpairs(self.schema.tables) do
		layout_table_schema(table_schema)
	end
end

function Db:extract_schema()
	local schema = mdbx_schema()
	for table_name in self:each_table() do
		if not table_name:starts'$' and not table_name:has'/' then
			schema.tables[table_name] =
				self:load_table_schema(table_name) or {raw = true}
		end
	end
	return schema
end

function Db:schema_diff()
	local ss = self:extract_schema()
	self:layout_schema()
	return self.schema:diff(ss)
end

function Db:sync_schema(src, opt)
	src = src or self.schema
	opt = opt or empty
	local src_sc =
		schema.isschema(src) and src
		or inherits(src, mdbx_db) and src:extract_schema()
		or assertf(false, 'schema or mdbx_db expected, got %s', typeof(src))
	for tbl_name, tbl in sortedpairs(src_sc.tables) do
		if not tbl.raw then
			assert(not tbl.name or tbl.name == tbl_name)
			tbl.name = tbl_name
			layout_table_schema(tbl)
		end
	end
	local function P(...)
		pr(fmt(...))
	end
	local function copy_fk(fk)
		return {
			table = fk.table,
			cols = imap(fk.cols),
			ref_table = fk.ref_table,
			ref_cols = imap(fk.ref_cols),
			ondelete = fk.ondelete,
		}
	end
	local added_tables
	local function sync()
		local stored_sc = self:extract_schema()
		local diff = schema.diff(stored_sc, src_sc)
		diff:pp()
		if opt.dry then return end
		local tables = diff.tables
		if not tables then return end
		added_tables = tables.add

		--remove affected foreign keys before changing their tables or indexes.
		for tbl_name, d in sortedpairs(tables.update or empty) do
			for fk_name in sortedpairs(d.fks and d.fks.remove or empty) do
				P('drop fk: %s.%s', tbl_name, fk_name)
				self:drop_fk(tbl_name, fk_name)
			end
		end

		--remove changed or deleted index declarations.
		for tbl_name, d in sortedpairs(tables.update or empty) do
			for ix_name in sortedpairs(d.ixs and d.ixs.remove or empty) do
				P('drop index: %s', ix_name)
				self:drop_index(ix_name)
			end
		end

		--replace removed tables before creating new tables with the same names.
		for tbl_name in sortedpairs(tables.remove or empty) do
			P('drop table: %s', tbl_name)
			assert(self:drop_table(tbl_name))
		end
		for old_name, d in sortedpairs(tables.update or empty) do
			local new_name = d.new.name
			if new_name ~= old_name then
				P('rename table: %s -> %s', old_name, new_name)
				self:rename_table(old_name, new_name)
			end
		end
		for tbl_name, tbl in sortedpairs(tables.add or empty) do
			P('create table: %s', tbl_name)
			self:create_table(tbl_name, copy_base_schema(tbl))
		end

		--rename columns, then apply the complete new table definition.
		for _, d in sortedpairs(tables.update or empty) do
			local tbl_name = d.new.name
			for old_col, fd in sortedpairs(
				d.fields and d.fields.update or empty)
			do
				if fd.changed.col then
					P('rename column: %s.%s -> %s', tbl_name, old_col, fd.new.col)
					self:rename_column(tbl_name, old_col, fd.new.col)
				end
			end
			if d.changed or d.fields or d.remove_pk or d.add_pk then
				P('alter table: %s', tbl_name)
				self:alter_table(tbl_name, d.new)
			end
		end

		--build indexes after every table has its final record encoding.
		for tbl_name, tbl in sortedpairs(tables.add or empty) do
			for ix_name, ix in sortedpairs(tbl.ixs or empty) do
				P('add index: %s', ix_name)
				self:add_index(tbl_name, ix)
			end
		end
		for _, d in sortedpairs(tables.update or empty) do
			local tbl_name = d.new.name
			for ix_name, ix in sortedpairs(d.ixs and d.ixs.add or empty) do
				P('add index: %s', ix_name)
				self:add_index(tbl_name, ix)
			end
		end

		--add foreign keys last, after all referenced tables and indexes exist.
		for tbl_name, tbl in sortedpairs(tables.add or empty) do
			for fk_name, fk in sortedpairs(tbl.fks or empty) do
				P('add fk: %s.%s', tbl_name, fk_name)
				self:add_fk(copy_fk(fk))
			end
		end
		for _, d in sortedpairs(tables.update or empty) do
			local tbl_name = d.new.name
			for fk_name, fk in sortedpairs(d.fks and d.fks.add or empty) do
				P('add fk: %s.%s', tbl_name, fk_name)
				self:add_fk(copy_fk(fk))
			end
		end
	end
	local function seed_rows()
		local seed_tables = {}
		for tbl_name, tbl in pairs(added_tables) do
			if tbl.rows then seed_tables[tbl_name] = tbl end
		end
		local order = {}
		local ordered, visiting = {}, {}
		local function add_after_parents(tbl_name, child_name)
			if ordered[tbl_name] then return end
			assertf(not visiting[tbl_name],
				'fk cycle between seeded tables: %s and %s', tbl_name, child_name)
			visiting[tbl_name] = true
			for _, fk in sortedpairs(seed_tables[tbl_name].fks or empty) do
				if fk.ref_table ~= tbl_name and seed_tables[fk.ref_table] then
					add_after_parents(fk.ref_table, tbl_name)
				end
			end
			visiting[tbl_name] = nil
			ordered[tbl_name] = true
			add(order, tbl_name)
		end
		for tbl_name in sortedpairs(seed_tables) do
			add_after_parents(tbl_name)
		end
		for _, tbl_name in ipairs(order) do
			for _, row in ipairs(seed_tables[tbl_name].rows) do
				self:insert(tbl_name, '[]', row)
			end
		end
	end
	self:atomic(opt.dry and 'r' or 'w', function()
		self:without_schema(sync)
		if added_tables then seed_rows() end
	end)
end

--DML / ROW CHANGE NOTIFICATIONS ---------------------------------------------

--[[
Row changes from all non-raw base tables are tracked in a shared file
called db.file..'.changes', mmapped as a ring buffer, containing a stream
of records of form: `txn_id, table_name1, raw_pk1, ...` for each write txn,
including txns with no writes so that readers can detect discontinuities
in the stream and request a full reload. The file can be read from multiple
processes and every one reads the same notifications.

- db:open_changes_file(file_size) opens the changes file. use the the same
  file_size when opening the same file. Call it before the first write
  txn to avoid having a gap in the txn stream that would cause reloads.
- The code publishes no message for txns committed while
  db:track_row_changes() is off, so readers see a gap.
  Turn it off around bulk ops like schema migrations that rewrite rows.
- only base-table non-raw row changes are recorded, including from triggers
  and fk actions. Indexes, raw writes and schema migrations are not tracked.
- to read changes, call db:read_changes(since_txn_id) on a read txn to get
  all changes newer than that txn.
- an inotify watcher for IN_MODIFY can be set on the changes file to be
  notified when new changes appear.
- txn_id is a number. batch is uint8_t[?] containing an encoded message
  in a stable shared buffer. A record with an empty table name is for
  the table of the previous record in the batch.
- db:each_row_change(batch, tables) returns only rows of the tables in
  `tables` ({table_name -> true}), or rows of all tables if it's nil.
- gap is true when the reader detects a jump between consecutive txn_ids,
  including when messages get overwritten. Repeated txn_ids are allowed.
- when no message is left up to the read txn, but the read txn's id is
  newer than the last message, reader() returns txn_id, nil, true: the
  txns up to txn_id published no message.
- messages larger than file_size are not published.
- compare consecutive txn_ids to detect skipped messages and reload rows
  if any ids are missing.
- a reader can return repeated ids and keys, including after a failed
  commit. Fetch current rows with db:find_raw(table_name, pk, #pk).

TODO: A failed commit publishes its batch with id T, and the next commit
reuses T. If that next commit publishes nothing, for example because
tracking is off or because the process never opened the changes file,
readers take the failed txn’s batch as T and see no gap. The changes of
the real txn T are then missed. It needs a failed commit followed
immediately by an untracked commit, so it is rare. No clean fix for it yet.
]]

cdef[[
typedef struct schema_row_changes_header {
	uint64_t capacity;
	uint64_t retained_start;
	uint64_t published_end;
	uint64_t wake;
} schema_row_changes_header;
typedef struct schema_row_changes_writer {
	schema_row_changes_header* header;
	uint8_t* data;
	uint64_t start;
	uint32_t size;
} schema_row_changes_writer;
typedef struct schema_row_changes_reader {
	const schema_row_changes_header* header;
	const uint8_t* data;
	uint64_t offset;
	uint64_t prev_txn_id;
	uint32_t size;
	double txn_id;
} schema_row_changes_reader;
void schema_row_changes_begin(schema_row_changes_writer* writer,
	schema_row_changes_header* header, void* data);
int schema_row_changes_add(schema_row_changes_writer* writer,
	const void* table, uint16_t table_size,
	const void* key, uint16_t key_size);
void schema_row_changes_publish(schema_row_changes_writer* writer,
	const MDBX_txn* txn);
void schema_row_changes_reader_init(schema_row_changes_reader* r,
	const schema_row_changes_header* header, const void* data,
	uint64_t since_txn_id);
int schema_row_changes_next(schema_row_changes_reader* r,
	const MDBX_txn* txn, void* out, uint32_t out_size);
]]

local changes_wake_offset = offsetof('schema_row_changes_header', 'wake')

after(Db, '_wtxn_end', invalidate_dirty_schemas)
Db._row_changed = noop

function Db:open_changes_file(size)
	assert(not self.txn, 'open_changes_file: in transaction')
	assert(not self.read_changes, 'changes already open')
	assert(size > 0, 'changes size must be > 0')
	local size = aligned_size(size) -- ring capacity in bytes
	assert(size < 2^32, 'changes size must be < 4 GB')
	local file = must_open{ -- shared changes file
		path = self.file..'.changes', mode = 'rw', owner = self,
	}
	file:lock()
	local page_size = pagesize() -- header mapping size in bytes
	local file_size = file:attr('size') -- existing file size in bytes
	if file_size == 0 then
		file:truncate(page_size + size)
	else
		assertf(file_size == page_size + size,
			'changes size differs: %s', file.path)
	end
	local header_map = file:mmap{ -- shared ring header mapping
		size = page_size, access = 'rw', owner = self,
	}
	local data_map = mirror_buffer(size, { -- shared ring data mapping
		file = file, offset = page_size, owner = self,
	})
	local header = cast( -- shared ring header
		'schema_row_changes_header*', header_map.addr)
	if file_size == 0 then
		header.capacity = size
	else
		assertf(header.capacity == size,
			'changes capacity differs: %s', file.path)
	end
	file:unlock()
	local data = cast('uint8_t*', data_map.addr) -- shared ring bytes
	local writer = new'schema_row_changes_writer' -- pending write batch
	local marks = {} -- {nested_txn_depth -> writer_size_at_begin}
	local last_table_name -- table of the last record in the batch

	after(self, '_wtxn_begin', function(self)
		if self._is_tracking_row_changes == false then return end
		if self.txn.parent == nil then
			C.schema_row_changes_begin(writer, header, data)
			last_table_name = nil
		end
		add(marks, writer.size)
	end)

	before(self, '_wtxn_precommit', function(self)
		if self._is_tracking_row_changes == false then return end
		C.schema_row_changes_publish(writer, self.txn)
	end)

	before(self, '_wtxn_end', function(self, commit, parent)
		if self._is_tracking_row_changes == false then return end
		local mark = pop(marks) -- writer size before this transaction
		if not commit then
			writer.size = mark
			--rollback can remove the record that wrote last_table_name.
			last_table_name = nil
		elseif not parent then
			--inotify ignores writes through the mmap, so write one byte through
			--the fd to wake the processes that watch the file.
			file:pwrite(changes_wake_offset, '\1', 1)
		end
	end)

	after(self, '_row_changed', function(self, schema, key, key_size)
		if self._is_tracking_row_changes == false then return end
		local name = schema.name
		--if table is the same as the last record, write an empty table name.
		local name_size = name == last_table_name and 0 or #name
		last_table_name = name
		local overflow = C.schema_row_changes_add(
			writer, name, name_size, key, key_size)
		if overflow ~= 0 then
			log('ERROR', 'mdbx', 'changes',
				'Row changes batch too large: %s (txn %s)',
				self.file, self:txn_id())
		end
	end)

	local reader = new'schema_row_changes_reader' -- current ring position
	local batch_buffer = buffer() -- reusable storage for copied batches
	local batch, batch_size = nil, 0 -- copied batch pointer and capacity
	local function next_batch()
		assert(self.env, 'closed')
		assert(self.txn and self.txn == self._ro_txn,
			'changes reader requires a read transaction')
		--if the buffer is too small, grow it and read again.
		local ret = C.schema_row_changes_next( -- batch read status
			reader, self.txn, batch, batch_size)
		while ret == -1 do
			batch, batch_size = batch_buffer(num(reader.size))
			ret = C.schema_row_changes_next(reader, self.txn, batch, batch_size)
		end
		if ret == 0 then
			return nil
		elseif ret == 3 then
			return reader.txn_id, nil, true
		else
			return reader.txn_id, batch, ret == 2
		end
	end

	function self:read_changes(since_txn_id)
		assert(self.env, 'closed')
		C.schema_row_changes_reader_init(reader, header, data, since_txn_id)
		return next_batch
	end
end

function Db:track_row_changes(is_tracking)
	assert(isbool(is_tracking))
	assert(not self.txn, 'track_row_changes: in transaction')
	self._is_tracking_row_changes = is_tracking
end

function Db:each_row_change(batch, tables)
	local size = cast(u32p, batch)[0]
	local offset = 12
	local name -- table of the last record
	local is_wanted -- the last record's table is in `tables`
	return function()
		while offset ~= size do
			local sizes = cast(u16p, batch + offset)
			local table_size, key_size = sizes[0], sizes[1]
			if table_size > 0 then --0 means use last name
				name = str(batch + (offset + 4), table_size)
				is_wanted = not tables or tables[name]
			end
			local key_offset = offset + 4 + table_size
			offset = key_offset + key_size
			if is_wanted then
				return name, str(batch + key_offset, key_size)
			end
		end
	end
end

--DML / CURSORS --------------------------------------------------------------

function Db:cursor(tab)
	local dbi, schema = self:dbi_schema(tab)
	local cur = self:cursor_raw(dbi)
	cur.schema = schema
	return cur
end
local db_cursor_close = Cur.close
function Cur:close()
	db_cursor_close(self)
	self.schema = nil
end

--DML / UPDATE ---------------------------------------------------------------

local max_trigger_depth = 16

local function fire_triggers(schema, event, db, ...)
	local evlist = schema.triggers[event]
	if not evlist then return end
	local depth = (db._trigger_depth or 0) + 1
	assertf(depth <= max_trigger_depth,
		'trigger max depth (%d) exceeded: %s.%s',
		max_trigger_depth, schema.name, event
	)
	db._trigger_depth = depth
	local ok, err = true
	for _, fn in ipairs(evlist) do
		ok, err = pcall(fn, db, ...)
		if not ok then break end
	end
	db._trigger_depth = depth - 1
	if not ok then error(err, 0) end
end

local function decode_row(schema, k, k_sz, v, v_sz)
	local t = {}
	decode_key(schema, k, k_sz, t, '{}')
	decode_val_with_null(schema, v, v_sz, t)
	return t
end

local function new_row(schema, row, k, k_sz, cols, as, ...)
	row = row or {}
	decode_key(schema, k, k_sz, row, '{}')
	for _, f in ipairs(schema.val_fields) do
		local v = select_col(cols, as, f.col, ...)
		row[f.col] = resolve_row_val(schema, f, v)
	end
	return row
end

--[[
check that every fk's referenced row exists for the selected values. on a full
write (insert/put) an unset col takes its default. a nil/null fk col means "no
reference" so the fk is skipped ("MATCH SIMPLE": any null col skips checking).
]]
local function check_fks(self, event, schema, cols, as, full, ...)
	for fk_name, fk in pairs(schema.fks) do
		local vals = {}
		local skip = false
		local n = #fk.cols
		for i = 1, n do
			local col = fk.cols[i]
			local val = select_col(cols, as, col, ...)
			if val == nil and full then --full write: an unset col takes its default
				val = resolve_null_val(schema, schema.fields[col])
			end
			if val == nil or val == null then skip = true; break end
			vals[i] = val
		end
		if not skip then
			local ref_dbi, ref_schema = self:dbi_schema(fk.ref_table)
			assertf(ref_dbi, 'fk %s: ref table missing: %s', fk_name, fk.ref_table)
			local pk, pk_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
			local pk_sz = encode_key(self, ref_schema, 'get', nil, false,
				pk, pk_buf_sz, ref_schema.key_cols, nil, unpack(vals, 1, n))
			local found = self:find_raw(ref_dbi, pk, pk_sz)
			add(free_key_rec_buffers, pk)
			if not found then
				self:check_row(event, schema.name, false,
					fmt('fk %s: no parent row in %s', fk_name, fk.ref_table))
			end
		end
	end
end

local del_fk_key_buffer = u8a(MDBX_MAX_KEY_SIZE)
--[[
probe a child's fk index for the first row referencing the deleted parent pk
(`...`); returns find_raw's (ok, v, v_sz) where v is the child's encoded pk. the
key is re-encoded on every call because a recursive cascade reuses the buffer.
]]
local function first_referencing_child(self, ix_dbi, ix_schema, ...)
	local xk, xk_buf_sz = del_fk_key_buffer, MDBX_MAX_KEY_SIZE
	local xk_sz = encode_key(self, ix_schema, 'get', nil, false,
		xk, xk_buf_sz, ix_schema.key_cols, nil, ...)
	return self:find_raw(ix_dbi, xk, xk_sz)
end
--[[
apply the referential actions of fks that reference this (parent) table after
its row was deleted. `...` are the parent pk values (fk.cols order == ref pk
order). two passes so a sibling cascade that clears a reference is honored
before we check it: pass 1 cascades/nulls (each drains by re-probing -- a delete
/null removes the child's entry at this key, a cascade also recurses), pass 2
does the NO ACTION (default) checks -- reject if anything still references us.
]]
local function enforce_del_fks(self, schema, ...)
	for _, fk in pairs(schema.ref_fks) do
		local child_schema = fk.index.val_schema
		if fk.ondelete == 'cascade' then
			local ix_dbi = self:dbi_raw(fk.index.name)
			local n = #child_schema.key_fields
			while true do
				local ok, v, v_sz =
					first_referencing_child(self, ix_dbi, fk.index, ...)
				if not ok then break end
				local pk = {}
				decode_key(child_schema, v, v_sz, pk, nil)
				self:del(fk.table, unpack(pk, 1, n))
			end
		elseif fk.ondelete == 'set null' then
			local ix_dbi = self:dbi_raw(fk.index.name)
			while true do
				local ok, v, v_sz =
					first_referencing_child(self, ix_dbi, fk.index, ...)
				if not ok then break end
				local row = {}
				decode_key(child_schema, v, v_sz, row, '{}')
				for _, col in ipairs(fk.cols) do row[col] = null end
				self:update(fk.table, '{}', row)
			end
		end
	end
	for _, fk in pairs(schema.ref_fks) do --no action (default): reject if ref'ed
		if fk.ondelete ~= 'cascade' and fk.ondelete ~= 'set null' then
			local ix_dbi = self:dbi_raw(fk.index.name)
			if first_referencing_child(self, ix_dbi, fk.index, ...) then
				self:check_row('del', schema.name, false,
					fmt('fk %s: referenced by %s', fk.name, fk.table))
			end
		end
	end
end

local function update_indexes(
	self, event, schema,
	k, k_sz, v, v_sz, v0, v0_sz, ix_cur
)
	for _, ix_schema in ipairs(schema.indexes) do
		local cur = ix_cur and ix_cur.schema == ix_schema and ix_cur or nil
		local ok, err = ix_schema:update(self, k, k_sz, v, v_sz, v0, v0_sz, cur)
		check_key(self, event, schema, ix_schema, ok, err)
	end
end

--[[
build the new value record of a row being updated: the stored value with the
given cols merged over it, then on-update cols, before-triggers, gen_fns and
the row check applied.
	-> v, v_sz, row, [old_row]
`k` must still address the row and `v0` its stored value; `v0` is read before
any trigger runs, `k` also after. `v` points into `val_buf`. the caller writes
the record and maintains the indexes.
]]
local function update_val_rec(
	db, schema, event, val_buf, k, k_sz, v0, v0_sz, cols, as, ...
)
	local val_cols = schema.val_cols
	local t = {}
	decode_val_with_null(schema, v0, v0_sz, t)
	for i=1,#cols do
		local col = cols[i]
		if val_cols[col] then --only value cols can be updated
			local val = select_col(cols, as, col, ...)
			if val ~= nil then t[col] = val end --nil = skip, null = null
		end
	end
	local old_t
	--triggers and row checks see the whole row, and fk.cols may include pk cols.
	if schema.triggers or schema.has_gen_fn or schema.row_check_fn
		or schema.fks
	then
		decode_key(schema, k, k_sz, t, '{}')
	end
	if schema.triggers then
		old_t = decode_row(schema, k, k_sz, v0, v0_sz)
	end
	--after decode_row, the last read of v0, and before the triggers, which
	--can override the value.
	if schema.has_on_update_fns then
		apply_on_update_cols(schema, t)
	end
	if schema.triggers then
		fire_triggers(schema, 'before_update', db, old_t, t)
		resolve_row_defaults(schema, t)
		--key cols are read-only in triggers: restore the encoded key.
		decode_key(schema, k, k_sz, t, '{}')
	end
	if schema.has_gen_fn then
		apply_col_gen_fns(db, event, schema, t)
	end
	check_row_constraint(db, event, schema, t)
	local v, v_buf_sz = val_buf(schema.val_fields.max_rec_size)
	local v_sz = encode_val(db, schema, event, v, v_buf_sz, val_cols, '{}', t)
	if schema.fks then
		check_fks(db, event, schema, schema.cols, '{}', false, t)
	end
	return v, v_sz, t, old_t
end
--[[
build the value record of a row being inserted: the given cols with their
defaults filled in, then before-triggers, gen_fns and the row check.
	-> v, v_sz, [row]
the row is only built for triggers, gen_fns and the row check; otherwise
the record is encoded straight from the given values. `k` must already hold
the row's key. `v` points into `val_buf`. the caller writes the record.
]]
local function insert_val_rec(
	db, schema, event, val_buf, k, k_sz, cols, as, ...
)
	local row
	if schema.triggers or schema.has_gen_fn or schema.row_check_fn then
		row = new_row(schema, nil, k, k_sz, cols, as, ...)
		if schema.triggers then
			fire_triggers(schema, 'before_insert', db, row)
			resolve_row_defaults(schema, row)
			--key cols are read-only in triggers: restore the encoded key.
			decode_key(schema, k, k_sz, row, '{}')
		end
		if schema.has_gen_fn then
			apply_col_gen_fns(db, event, schema, row)
		end
		check_row_constraint(db, event, schema, row)
	end
	local v, v_buf_sz = val_buf(schema.val_fields.max_rec_size)
	local v_sz
	if schema.triggers or schema.has_gen_fn then
		v_sz = encode_val(db, schema, event,
			v, v_buf_sz, schema.val_cols, '{}', row)
		if schema.fks then
			check_fks(db, event, schema, schema.cols, '{}', true, row)
		end
	else
		v_sz = encode_val(db, schema, event, v, v_buf_sz, cols, as, ...)
		if schema.fks then
			--new row: full write (missing value means take default value).
			check_fks(db, event, schema, cols, as, true, ...)
		end
	end
	return v, v_sz, row
end

local function cur_update(self, ix_cur, val_cols, ...)
	local schema = assert(self.schema)
	if schema.is_index then
		local ok, _, _, k, k_sz = self:current_raw()
		if not ok then
			self.db:check_row('c_update', schema.name, false, 'not_found')
		end
		local cur = self.db:cursor(schema.val_table)
		local ok, err = cur:move_raw(C.MDBX_SET_KEY, k, k_sz)
		self.db:check_row('c_update', schema.val_table, ok, err)
		cur_update(cur, self, val_cols, ...)
		cur:close()
		return true
	end
	local cols, as = cols_list(val_cols)
	check_cols(schema, cols, as == '{}' and (...))
	cols = cols or schema.val_cols
	local ok, k, k_sz, v0, v0_sz = self:current_raw()
	if not ok then
		self.db:check_row('c_update', schema.name, false, 'not_found')
	end
	local kk = u8a(k_sz); copy(kk, k, k_sz)
	--copy v0 first: mdbx invalidates get-pointers on the next write.
	local v0c
	if schema.indexes or schema.file_fields then
		v0c = u8a(v0_sz); copy(v0c, v0, v0_sz)
	end
	local db = self.db
	local val_buf = take_val_rec_buffer()
	--update_val_rec reads the key after the triggers, so it gets the copy.
	local v, v_sz, t, old_t = update_val_rec(db, schema, 'c_update',
		val_buf, kk, k_sz, v0, v0_sz, cols, as, ...)
	assert(self:try_put_raw(kk, k_sz, v, v_sz, C.MDBX_CURRENT))
	db:_row_changed(schema, kk, k_sz)
	if schema.indexes then
		update_indexes(db, 'c_update', schema, kk, k_sz, v, v_sz, v0c, v0_sz, ix_cur)
	end
	if schema.file_fields then
		update_files(db, schema, v, v_sz, v0c, v0_sz)
	end
	add(free_val_rec_buffers, val_buf)
	if schema.triggers then
		fire_triggers(schema, 'after_update', db, old_t, t)
	end
	return true
end
function Cur:update(...)
	return cur_update(self, nil, ...)
end
local function put(self, op, tab, cols, ...)
	local dbi, schema = self:dbi_schema(tab)
	--an index row's value is a base row's pk, not a value record.
	assertf(not schema.is_index,
		'cannot write through an index: %s', schema.name)
	local cols, as = cols_list(cols)
	check_cols(schema, cols, as == '{}' and (...))
	cols = cols or schema.cols
	local k, k_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
	local val_buf = take_val_rec_buffer()
	--an update must name the row it updates; insert and upsert may complete
	--the key from defaults, but only insert mints an auto-increment value.
	local makes_row = op ~= 'update'
	local autoinc_f = op == 'insert' and schema.autoinc_field
	local k_sz, autoinc_v = encode_key(self, schema, op, autoinc_f,
		makes_row, k, k_buf_sz, cols, as, ...)
	--autoinc_v means the value was minted, so the caller gave none to claim.
	local seq_f = schema.autoinc_field
	if seq_f and makes_row and not autoinc_v then
		claim_seq(self, schema, select_col(cols, as, seq_f.col, ...))
	end
	if op == 'update' or op == 'upsert'
		or schema.indexes or schema.fks
		or schema.triggers or schema.has_gen_fn
	then
		local cur = self:cursor(dbi)
		--insert skips the get: v0=nil by definition, NOOVERWRITE detects exists
		local found, v0, v0_sz
		if op ~= 'insert' then
			found, v0, v0_sz = cur:move_raw_v(C.MDBX_SET_KEY, k, k_sz)
		end
		local v, v_sz
		local old_t, new_t --for triggers
		if found then
			--next mdbx put command will invalidate v0 so we need to save it.
			--update_indexes and update_files are the only reads after the put.
			if schema.indexes or schema.file_fields then
				local v0_unstable = v0
				v0 = u8a(v0_sz)
				copy(v0, v0_unstable, v0_sz)
			end
			v, v_sz, new_t, old_t = update_val_rec(self, schema, op,
				val_buf, k, k_sz, v0, v0_sz, cols, as, ...)
			assert(cur:try_put_raw(k, k_sz, v, v_sz, C.MDBX_CURRENT))
		elseif op == 'update' then --update but existing row not found
			self:check_row(op, schema.name, false, v0)
		else --insert or upsert new record
			v0, v0_sz = nil --no previous value (v0 currently holds the find_raw err)
			v, v_sz, new_t = insert_val_rec(self, schema, op,
				val_buf, k, k_sz, cols, as, ...)
			--the lookup found no row, so a row at this key now came from a
			--trigger or a gen_fn and its index entries would be left behind.
			local ret, err = cur:try_put_raw(k, k_sz, v, v_sz,
				C.MDBX_NOOVERWRITE)
			check_key(self, op, schema, schema, ret, err)
		end
		cur:close()
		self:_row_changed(schema, k, k_sz)
		if schema.indexes then
			update_indexes(self, op, schema, k, k_sz, v, v_sz, v0, v0_sz)
		end
		if schema.file_fields and v0 then
			update_files(self, schema, v, v_sz, v0, v0_sz)
		end
		if schema.triggers and new_t then
			if old_t then
				fire_triggers(schema, 'after_update', self, old_t, new_t)
			else
				fire_triggers(schema, 'after_insert', self, new_t)
			end
		end
	else --insert with no indexes to update or fks to check.
		local v, v_sz = insert_val_rec(self, schema, op,
			val_buf, k, k_sz, cols, as, ...)
		local ret, err = self:try_put_raw(dbi, k, k_sz, v, v_sz,
			C.MDBX_NOOVERWRITE)
		check_key(self, op, schema, schema, ret, err)
		self:_row_changed(schema, k, k_sz)
	end
	add(free_key_rec_buffers, k)
	add(free_val_rec_buffers, val_buf)
	local logged_cols -- comma-separated column names with a value
	if op == 'update' and logging.verbose then
		for i, col in ipairs(cols) do -- selected column index and name
			if select_col(cols, as, col, ...) == nil then
				logged_cols = logged_cols or cat(cols, ',', 1, i-1)
			elseif logged_cols then
				logged_cols = logged_cols == '' and col or logged_cols..','..col
			end
		end
	end
	log(self.quiet and '' or 'note', 'db', op, '%s %s', schema.name,
		logged_cols or cols[COLS])
	return autoinc_v
end
function Db:insert(tab, ...)
	return put(self, 'insert', tab, ...)
end
function Db:update(tab, ...)
	put(self, 'update', tab, ...)
	return true
end
function Db:upsert(tab, ...)
	put(self, 'upsert', tab, ...)
	return true
end

function Cur:del()
	local schema = assert(self.schema)
	local ok, k, k_sz, v, v_sz = self:current_raw()
	if not ok then
		self.db:check_row('c_del', schema.name, false, 'not_found')
	end
	if schema.is_index then
		k, k_sz = v, v_sz --cursor's v is base row's pk
		schema = assert(schema.val_schema)
	end
	local db = self.db
	local kk = u8a(k_sz); copy(kk, k, k_sz)
	local cur = self
	if cur.schema.is_index then
		cur = db:cursor(schema.name)
		ok, v, v_sz = cur:move_raw_v(C.MDBX_SET_KEY, kk, k_sz)
		db:check_row('del', schema.name, ok, v)
	end
	if schema.indexes or schema.triggers or schema.file_fields then
		local v0u = v; v = u8a(v_sz); copy(v, v0u, v_sz)
	end
	local old_t
	if schema.triggers then
		old_t = decode_row(schema, kk, k_sz, v, v_sz)
		fire_triggers(schema, 'before_delete', db, old_t)
	end
	cur:try_del_raw()
	db:_row_changed(schema, kk, k_sz)
	for _,ix_schema in ipairs(schema.indexes or empty) do
		ix_schema:del(db, kk, k_sz, v, v_sz)
	end
	if schema.file_fields then
		update_files(db, schema, nil, 0, v, v_sz)
	end
	if schema.ref_fks then
		local pk = {}
		decode_key(schema, kk, k_sz, pk, nil)
		enforce_del_fks(db, schema, unpack(pk, 1, #schema.key_fields))
	end
	if cur ~= self then cur:close() end
	if schema.triggers then
		fire_triggers(schema, 'after_delete', db, old_t)
	end
	log(db.quiet and '' or 'note', 'db', 'del', '%s', schema.name)
	return true
end
function Db:del(tab, ...)
	local dbi, schema = self:dbi_schema(tab)
	assertf(not (schema.is_index and not schema.is_unique),
		'cannot delete through non-unique index: %s', schema.name)
	local k, k_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
	local k_sz, _, null_col = encode_key(self, schema, 'del', nil, false,
		k, k_buf_sz, schema.key_cols, nil, ...)
	--a null index key can match many rows, so it names no row to delete.
	assertf(not null_col, 'cannot delete through a null index key: %s.%s',
		schema.name, null_col)
	local cur = self:cursor(dbi)
	local ok, err = cur:move_raw(C.MDBX_SET_KEY, k, k_sz)
	add(free_key_rec_buffers, k)
	if not ok then
		assert(err == 'not_found') --the only error
		cur:close()
		return false
	end
	cur:del()
	cur:close()
	return true
end

--fast bulk put for initializing tables. the table must have no indexes, fks,
--triggers, generated cols, a row check or file cols. column checks run during
--encoding.
function Db:put_records(tab, cols, rows)
	if istab(cols) then
		cols, rows = '[]', cols
	end
	local dbi, schema = self:dbi_schema(tab)
	local name = schema.name
	--an fk builds an index, so fks are named before indexes.
	assertf(not schema.fks        , 'put_records: %s has fks', name)
	assertf(not schema.ref_fks    , 'put_records: %s has ref_fks', name)
	assertf(not schema.indexes    , 'put_records: %s has indexes', name)
	assertf(not schema.triggers   , 'put_records: %s has triggers', name)
	assertf(not schema.has_gen_fn , 'put_records: %s has generated cols', name)
	assertf(not schema.row_check_fn, 'put_records: %s has a row check', name)
	assertf(not schema.file_fields, 'put_records: %s has file cols', name)
	local cols, as = cols_list(cols)
	--rows are tables, so the vararg cols form selects nothing.
	assertf(as, 'put_records: cols must be `[...]` or `{...}`')
	check_cols(schema, cols)
	cols = cols or schema.cols
	local k, k_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
	local val_buf = take_val_rec_buffer()
	local v, v_buf_sz = val_buf(schema.val_fields.max_rec_size)
	local seq_f = schema.autoinc_field
	local max_seq_val --largest key value written; claimed after the loop
	for _,row in ipairs(rows) do
		if as == '{}' then check_cols(schema, nil, row) end
		local k_sz = encode_key(self, schema, 'put_rec', nil, true,
			k, k_buf_sz, cols, as, row)
		if seq_f then
			local val = select_col(cols, as, seq_f.col, row)
			if val ~= nil and val ~= null
				and (max_seq_val == nil or val > max_seq_val)
			then
				max_seq_val = val
			end
		end
		local v_sz = encode_val(self, schema, 'put_rec',
			v, v_buf_sz, cols, as, row)
		local ok, err = self:try_put_raw(dbi, k, k_sz, v, v_sz)
		self:check_row('put_rec', schema.name, ok, err)
		self:_row_changed(schema, k, k_sz)
	end
	add(free_key_rec_buffers, k)
	add(free_val_rec_buffers, val_buf)
	claim_seq(self, schema, max_seq_val)
	return true
end

--DML / NAVIGATION -----------------------------------------------------------

local function skip_ok(ok, ...)
	if not ok then return end
	return ...
end

function Cur:try_move(op, val_cols)
	local schema = assert(self.schema)
	local ok, k, k_sz, v, v_sz = self:move_raw_kv(op)
	if not ok then return false, k end
	return true, decode_kv(self.db, schema, k, k_sz, v, v_sz, val_cols)
end
function Cur:move(op, val_cols)
	return skip_ok(self:try_move(op, val_cols))
end
function Cur:must_move(op, val_cols)
	return self.db:check_row('move', self.schema.name,
		self:try_move(op, val_cols))
end

--generate for each OP in {first,last,next,prev,current}:
--  try_OP(val_cols) -> false,err | true,k,v...   (OP_raw + decode_kv)
--  OP(val_cols)     -> k,v... | nil              (try_OP without ok retval)
--  must_OP(val_cols)-> k,v...                    (error on miss)
for _,OP in ipairs{'first', 'last', 'next', 'prev', 'current'} do
	local op_raw = Cur[OP..'_raw']
	local function try_op(self, val_cols)
		local schema = assert(self.schema)
		local ok, k, k_sz, v, v_sz = op_raw(self)
		if not ok then return false, k end
		return true, decode_kv(self.db, schema, k, k_sz, v, v_sz, val_cols)
	end
	local function do_op(self, val_cols)
		return skip_ok(try_op(self, val_cols))
	end
	local function must_op(self, val_cols)
		return self.db:check_row(OP, self.schema.name,
			try_op(self, val_cols))
	end
	Cur['try_'..OP] = try_op
	Cur[OP] = do_op
	Cur['must_'..OP] = must_op
end

local function cur_each_pass(cur, ok, ...)
	if not ok then cur:close(); return end
	return cur, ...
end
local function cur_each_try_next(self, k0)
	return cur_each_pass(self, self:try_move(
		k0 == 'start' and C.MDBX_FIRST or C.MDBX_NEXT, self.val_cols))
end
local function cur_each_try_prev(self, k0)
	return cur_each_pass(self, self:try_move(
		k0 == 'start' and C.MDBX_LAST or C.MDBX_PREV, self.val_cols))
end
function Db:each(tbl_name, val_cols, mode, t)
	local cur = self:cursor(tbl_name, mode)
	cur.val_cols = val_cols
	return cur_each_try_next, cur, 'start'
end
function Db:each_reverse(tbl_name, val_cols, mode, t)
	local cur = self:cursor(tbl_name, mode)
	cur.val_cols = val_cols
	return cur_each_try_prev, cur, 'start'
end

--DML / LOOKUP ---------------------------------------------------------------

local function find_raw_by_pk(self, dbi, schema, ...)
	local k, k_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
	local k_sz = encode_key(self, schema, 'get', nil, false,
		k, k_buf_sz, schema.key_cols, nil, ...)
	local ok, v, v_sz = self:find_raw(dbi, k, k_sz)
	add(free_key_rec_buffers, k)
	return ok, v, v_sz
end

function Cur:try_find(val_cols, ...)
	local schema = assert(self.schema)
	local k, k_buf_sz = take_key_rec_buffer(), MDBX_MAX_KEY_SIZE
	local k_sz = encode_key(self.db, schema, 'c_get', nil, false,
		k, k_buf_sz, schema.key_cols, nil, ...)
	local ok, v, v_sz = self:move_raw_v(C.MDBX_SET_KEY, k, k_sz)
	add(free_key_rec_buffers, k)
	if not ok then return false, v end
	return true, decode_kv(self.db, schema, nil, nil, v, v_sz, val_cols)
end
function Cur:find(...)
	return skip_ok(self:try_find(...))
end
function Cur:must_find(...)
	return self.db:check_row('c_get', self.schema.name,
		self:try_find(...))
end
function Db:try_find(tab, val_cols, ...)
	local dbi, schema = self:dbi_schema(tab)
	local ok, v, v_sz = find_raw_by_pk(self, dbi, schema, ...)
	if not ok then return false, v end --v=err
	return true, decode_kv(self, schema, nil, nil, v, v_sz, val_cols)
end
function Db:find(...)
	return skip_ok(self:try_find(...))
end
function Db:must_find(tab, val_cols, ...)
	local dbi, schema = self:dbi_schema(tab)
	local ok, v, v_sz = find_raw_by_pk(self, dbi, schema, ...)
	self:check_row('get', schema.name, ok, v)
	return decode_kv(self, schema, nil, nil, v, v_sz, val_cols)
end

function Db:exists(tab, ...)
	local dbi, schema = self:dbi_schema(tab)
	local ok = find_raw_by_pk(self, dbi, schema, ...)
	if not ok then return false, true end
	return true, true
end

function Cur:is_null(col)
	local schema = assert(self.schema)
	local is_index = schema.is_index
	if is_index then schema = assert(schema.val_schema) end
	local _, vi = val_field(schema, col)
	local ok, k, _, v, v_sz = self:current_raw()
	if not ok then return true, k end
	if is_index then
		ok, v, v_sz = self.db:find_raw(assert(self.db.dbis[schema.name]), v, v_sz)
		assert(ok, v)
	end
	return C.schema_val_is_null(schema._st, vi-1, v, v_sz) ~= 0
end
function Db:is_null(tab, col, ...) --returns is_null, [reason]
	local dbi, schema = self:dbi_schema(tab)
	local tab_schema = schema
	if schema.is_index then schema = assert(schema.val_schema) end
	local _, vi = val_field(schema, col)
	local ok, v, v_sz = find_raw_by_pk(self, dbi, tab_schema, ...)
	if not ok then return true, 'not_found' end
	if tab_schema.is_index then
		ok, v, v_sz = self:find_raw(assert(self.dbis[schema.name]), v, v_sz)
		assert(ok, v)
	end
	return C.schema_val_is_null(schema._st, vi-1, v, v_sz) ~= 0
end

local function each_dup_from(db, cur, ix_schema, val_cols, close_cur, xk, xk_sz)
	assert(ix_schema.is_index)
	local fixedsize = ix_schema.dup_fixedsize
	if fixedsize then
		local op = xk and C.MDBX_SEEK_AND_GET_MULTIPLE or C.MDBX_GET_MULTIPLE
		local ok, v, v_sz = cur:move_raw_v(op, xk, xk_sz)
		if not ok then
			if close_cur then cur:close() end
			return noop
		end
		local v_o = 0
		return function()
			if v_o >= v_sz then
				ok, v, v_sz = cur:move_raw_v(C.MDBX_NEXT_MULTIPLE)
				if not ok then
					if close_cur then cur:close() end
					return
				end
				v_o = 0
			end
			local pk = v + v_o
			v_o = v_o + fixedsize
			return cur, decode_kv(db, ix_schema, nil, nil, pk, fixedsize, val_cols)
		end
	else
		if xk and not cur:move_raw(C.MDBX_SET_KEY, xk, xk_sz) then
			if close_cur then cur:close() end
			return noop
		end
		local op = C.MDBX_GET_CURRENT
		return function()
			local ok, v, v_sz = cur:move_raw_v(op)
			op = C.MDBX_NEXT_DUP
			if not ok then
				if close_cur then cur:close() end
				return
			end
			return cur, decode_kv(db, ix_schema, nil, nil, v, v_sz, val_cols)
		end
	end
end
function Cur:each_current_dup(val_cols)
	return each_dup_from(self.db, self, assert(self.schema), val_cols, false)
end
