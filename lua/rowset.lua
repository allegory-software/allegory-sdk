--[[

	Server-side rowsets for nav-based widgets.
	Written by Cosmin Apreutesei. Public Domain.

Rowset attributes to set (* = server-only):

	REQUIRED
		fields           : [field1, ...] fields (required)
		rows             : [row1,...]    values: rows[ri][fi] = val, or:
		col_vals         : [vals1,...]   values: col_vals[fi][ri] = val
		pk               : 'col1 ...'    primary key (required)
	OPTIONAL
		label            : 'Foo Bar'     label of a master in a detail's toggle
		label_id         : 'foo_bar'     translation key, defaults to rowset name
		info             : '...'         description of the rowset
		category         : 'Foo'         display group of the rowset in menus
		icon             : 'foo'         icon of the rowset in menus
	*	field_attrs      : {col->field}  extra field attributes
		cols             : 'col1 ...'    default visible columns list
		sections         : 's1 ...'      form section order
		tabs             : 't1 ...'      form tab order
	*	hide_cols        : 'col1 ...'    columns hidden by default
		pos_col          : 'col'         pos column for manual ordering of rows
		name_col         : 'col'         row name column, defaults to 'name' column
		domains          : {'col1 ...'->domain} what col groups' values identify
		params          : {name->def}   params, each def a field def plus:
		  .for_cols      : 'col1 ...'    the param filters these cols
		  .accept_many   : false         the param can only take one value
		  .client_filter : false         filter on the client on this param
		  .auto_bind     : true          bind to an open master nav automatically
		  .domain        : 'foo'         bind to masters with keys of this domain
		uks              : ['col1 ...',] unique keys (to validate on the client)
	*	allow_unfiltered : false         don't load rowset totally unfiltered
	TREE
		id_col           : 'col'         id column for tree-building
		parent_col       : 'col'         parent column for tree-building
		tree_col         : 'col'         tree column (the one with [+] icons)
	ACCESS
	*	ro_cols          : 'col1 ...'    read-only columns
	*	rw_cols          : 'col1 ...'    read-write columns
		can_add_rows     : false         allow adding new rows
		can_remove_rows  : false         allow removing rows
		can_change_rows  : false         allow editing existing rows
		no_focus_col     : 'col'         column representing per-row no-focus flag
		readonly_col     : 'col'         column representing per-row readonly flag
		no_remove_col    : 'col'         column representing per-row no-remove flag
		no_save_col      : 'col'         column representing no-save flag
	ACTIONS
		actions          : [action1,...] custom actions, in the grid's Actions menu
		  .name          : 'foo'         action name
		  .label         : 'Foo'         menu item label
		  .reload        : false         reload the rowset after the action runs
		  .accept_rows   : 'n'           selected rows it works on: 0|1|'n' (one or more)
		  .allow         : f(rs)|'role'  access role or predicate
		  .fn            : f(rs, pks, params)   the code to run
	*	allow           : f|'r1 ...'    allow only if current user has a matching role

Field attributes to set:

	REQUIRED
		name             : 'col'         for identification and referencing
		type             : 'number'|...  client-side type
	DISPLAY
		label            : 'Foo Bar'     input-box label / grid column label
		label_id         : 'foo_bar'     translation key, defaults to field name
		info             : '...'         input-box info / grid column info
		section          : 'Section'     form input section
		tab              : 'Tab'         form input tab
		align            : 'left'|'right'|'center'   cell alignment
		w                : px            default grid column width
		min_w            : px            min grid column width
		max_w            : px            max grid column width
		null_text        : ''            text for null
		empty_text       : ''            text for ''
		text_color       : JS expression using row.COL and value -> color name
		color_col        : 'col'         the color col in the lookup rowset
		                                 for tag colors, see ui.build_color_tags()
		internal         : t             cannot be made visible
		hidden           : t             not visible by default
	EDITING
		client_default   : JS expression value that new rows start with
		has_server_default: t            the server fills this in for new rows
		auto_increment   : t             id reserved before save
		readonly         : f             cannot be changed
		nosave           : f             client-side; should not be saved
		not_null         : t             can't be null
	COMPUTED
		compute          : f(rs, vals) -> val   comppute value
		save             : f(rs, vals)   save the value; makes the field writable
	TEXT
		maxlen           : n             max length in bytes
		sort_collation   : signature     'ai_ci' or 'list\0ITEM1\0ITEM2...'
	NUMBER
		min              : n             min allowed value
		max              : n             max allowed value
		decimals         : n             number of decimals
		scale            : n             scale for fixed-point decimal numbers
		slider_min       : n             slider display range min
		slider_max       : n             slider display range max
		slider_markers   : b             show slider markers
		slider_scale_base: n             slider marker scale base
		slider_scales    : {n...}        slider marker scale multiples
	ENUM
		enum_values      : ['foo',...]   enum values
		enum_labels      : {v->label}    enum labels in current language
		enum_icons       : {v->icon}     enum icon names
		enum_info        : {v->info}     enum info in current language
	DATE/TIME/TIMEOFDAY
		hour_step        : n             for the time picker
		minute_step      : n             for the time picker
		second_step      : n             for the time picker
		precision        : 'd|s|ms'      date type precision
		timeago          : f             format as relative time (see format_timeago())
	DURATION
		duration_format  :               format for duration type (see format_duration())
	FILESIZE
		magnitude        : 'K|M|G|..'    unit to pin to, filesize/count types
		magnitude_decimals: n            decimals shown at that magnitude
		gray_min         : n             filesize type: below this, draw gray
	FILE/IMAGE
		metadata_cols    : {key->'col'}  columns set to the value's keys when it's set
	IMAGE
		thumbnail_size   : px            max size of the thumbnail's longest side
		max_image_size   : px            max size of the uploaded image's longest side
	LOOKUP
		lookup_rowset_name:              lookup rowset name
		lookup_cols      :               lookup rowset cols

Methods to implement:

		do_prepare()                     prepare rowset (called once, on first request,
		                                 in a 'r' txn, before the fields are inited)
		load_rows(result, param_vals, load_opt)
		insert_row(vals)
		update_row(pk, vals, old_vals)   returns false if the row doesn't exist
		delete_row(pk)
		load_row(pk)                     the row by pk without request params
		load_row_by_pk(pk)               unfiltered for saves; returns nil if the row
		                                 is deleted, nil, 'no_match' if it exists but
		                                 the rowset does not show it
		load_changed_rows(result, param_vals, since_txn_id)   optional
		reserve_ids(n) -> {id1,...}    required for a single auto_increment pk
		db() -> db                     the MDBX db
		atomic(mode, fn, ...) -> ...   run fn in a 'r' or 'w' txn; a 'w' inside
		                                 a 'w' is a child txn; defaults to fn(...)

	File fields require load_row() and db().

	pk is {col -> val}: the row's saved pk, which the client sends for a row
	that it updates or removes; for a new row it is the vals of the pk cols.
	vals is {col -> val}: the values to write. old_vals is {col -> val}: the
	previous values of the changed fields with send_old.

	param_vals is {name -> val}: the request's values for rs.params. The row
	methods read them from self.param_vals. load_opt is {recursive = true |
	false, rows = true | false}: load whole subtrees, or one level below the
	requested parents; and result.rows is required, or result.col_vals is
	accepted instead.

	reserve_ids() is for reserving ids from server and assigning them by the
	client before saving the row in order to prevent double-inserts on network
	loss. the server will refuse the second insert with the same id.

Sets by default:

	- `can_[add|change|remove]_rows` are set to false on missing row update methods.
	- `pos_col` and `parent_col` are set to hidden by default.
	- `id_col` is set to pk if the rowset is a tree (has `parent_col`) and pk
	  is single-column (client-side rowsets get the same default on the client).

API

	push_rowset_changed_events({rowset_name->true}, txn_id)
	decode_params({name->def}) -> {name->val}   the request's params
	virtual_rowset(name, init, ...)           registers a rowset when named
	dynamic_rowset(match_name, create_rowset)  calls create_rowset(match, rs_name)
	prepare_rowsets()                         prepare all rowsets (validates schema)
	rowset_attrs[rs_name] = attrs             overrides for named MDBX rowsets

ACTIONS

	rowset.json               named rowsets action
	rowset.events             rowset-refresh push-notifications

]]

require'webb_action'

require'glue'
local xlsx_workbook = require'xlsxwriter.workbook'

local text_attrs = {'label', 'info'}
local enum_text_attrs = {label = 'enum_labels', info = 'enum_info'}

local function upper_word(c) return ' '..c:upper() end

local function display_name(name)
	return (name:gsub('%w', string.upper, 1):gsub('_(%w)', upper_word))
end

local function text_id(attr, name, label_id)
	if attr == 'info' then return name..'.info' end
	return label_id or name
end

local function enum_text_id(attr, name, v)
	return text_id(attr, name..'.'..v)
end

local function source_text(def, name, attr)
	local text = def[attr]
	if name and attr == 'label' and text == nil then
		text = display_name(name)
	end
	return name and text_id(attr, name, def.label_id), text
end

local function register_field_texts(rs_name, f, name)
	for _, attr in ipairs(text_attrs) do
		local id, text = source_text(f, name, attr)
		S_ids_add_id('rowset', rs_name, id, text)
		for v, text in pairs(f[enum_text_attrs[attr]] or empty) do
			local id = enum_text_id(attr, name, v)
			S_ids_add_id('rowset', rs_name, id, text)
		end
	end
end

local function register_rowset_text(rs)
	for _, attr in ipairs(text_attrs) do
		local id, text = source_text(rs, rs.name, attr)
		S_ids_add_id('rowset', rs.name, id, text)
	end
	for _, f in ipairs(rs.fields) do
		register_field_texts(rs.name, f, f.name)
	end
	for name, def in pairs(rs.params or empty) do
		register_field_texts(rs.name, def, name)
	end
	for _, action in ipairs(rs.actions or empty) do
		if action.label then
			S_ids_add_id('rowset', rs.name, action.name, action.label)
		end
	end
end

local rowset_mt = {}
rowset = setmetatable({}, rowset_mt)
rowset_attrs = {}

function register_rowset_texts()
	for _, rs in pairs(rowset) do
		if istab(rs) and rs.client_fields then
			register_rowset_text(rs)
		end
	end
end

--prepare every registered rowset, to fail at startup instead of on a first
--request. run it after sync_schema(): the checking happens while resolving
--each scan's table schema. preparing one rowset can register the lookup
--rowsets for its fk cols, so keep going while new names appear.
function prepare_rowsets()
	local prepared = {}
	local found_new = true
	while found_new do
		found_new = false
		for name, rs in sortedpairs(rowset) do
			if not prepared[name] then
				prepared[name] = true
				found_new = true
				rs:prepare()
			end
		end
	end
end

function dynamic_rowset(match_name, create_rowset)
	if isstr(match_name) then
		local patt = match_name
		match_name = function(rs_name)
			return rs_name:match(patt)
		end
	end
	override(rowset_mt, '__index', function(inherited, self, rs_name)
		local rs = inherited(self, rs_name)
		if rs == nil then
			local name = match_name(rs_name)
			if name then return create_rowset(name, rs_name) end
		end
		return rs
	end)
end

action['rowset.json'] = function(name)
	return checkfound(rowset[checkarg(name)])('json')
end

action['rowset.xlsx'] = function(name)
	return checkfound(rowset[checkarg(name)])('xlsx')
end

local function check_file_field(rs_name, field_name)
	local rs = checkfound(rowset[checkarg(rs_name)])
	rs:check_allow()
	rs:prepare()
	local f = checkfound(rs.fields[checkarg(field_name)])
	checkfound(f.is_file)
	return rs, f
end

--true if the rowset exposes the cell and the cell holds this file.
local function cell_has_file(rs, f, pk_vals, file_name)
	local pk_names = collect(words(rs.pk))
	checkarg(istab(pk_vals) and #pk_vals == #pk_names)
	local vals = {} -- {pk name -> val}
	for i, name in ipairs(pk_names) do
		vals[name] = pk_vals[i]
	end
	local row = rs:load_row(vals)
	local v = row and row[f.index]
	return istab(v) and v.file_name == file_name
end

--extensions of the uploaded files that are served inline, by MIME type.
local inline_exts = {
	['image/jpeg'] = 'jpg', ['image/png'] = 'png',
	['image/webp'] = 'webp', ['image/gif'] = 'gif',
}

--/rowset.file/ROWSET/FIELD?pk=[VAL1,...]&file=FILE_NAME
action['rowset.file'] = function(rs_name, field_name)
	local file_name = checkarg(args'file')
	local pk_vals = json_decode(checkarg(args'pk'))
	local rs, f = check_file_field(rs_name, field_name)
	checkfound(rs:atomic('r', cell_has_file, rs, f, pk_vals, file_name))
	local path = rs.db():file_path(file_name)
	local ext = path_ext(file_name)
	if ext and inline_exts[mime_types[ext]] == ext then
		setmime(ext)
	else
		--any other file is downloaded: served inline from this origin, an
		--uploaded HTML or SVG file would run its scripts in the app.
		setheader('content-type', 'application/octet-stream')
		setheader('content-disposition', 'attachment')
	end
	checkfound(try_outfile(path))
end

local client_field_attrs = {
	section = 1, tab = 1,
	internal=1, hidden=1, readonly=1, null_text=1,
	filter = 1,
	icon = 1,
	text_color = 1,
	name=1, type=1, client_default=1, align=1,
	has_server_default=1, auto_increment=1,
	enum_values=1, enum_icons=1, not_null=1, min=1, maxlen=1,
	scale=1, decimals=1,
	slider_min = 1, slider_max = 1,
	slider_markers = 1, slider_scale_base = 1, slider_scales = 1,
	lookup_rowset_name=1, lookup_cols=1, color_col=1,
	w=1, min_w=1, max_w=1,
	hour_step=1, minute_step=1, second_step=1, precision=1,
	timeago=1, duration_format=1,
	magnitude=1, magnitude_decimals=1, gray_min=1,
	max = 1, control = 1, empty_text = 1, focusable = 1, sortable = 1,
	local_cols = 1, null_lookup_col = 1, nosave = 1, metadata_cols = 1,
	thumbnail_size = 1, max_image_size = 1,
}

--the field attrs that describe a value, without the column and row attrs,
--plus the param attrs.
local client_param_attrs = { -- {attr -> 1}
	for_cols = 1, accept_many = 1, client_filter = 1, auto_bind = 1,
	type = 1, align = 1,
	not_null = 1, min = 1, max = 1, maxlen = 1,
	scale = 1, decimals = 1, precision = 1,
	enum_values = 1,
	slider_min = 1, slider_max = 1,
	slider_markers = 1, slider_scale_base = 1, slider_scales = 1,
	hour_step = 1, minute_step = 1, second_step = 1,
	timeago = 1, duration_format = 1,
	magnitude = 1, magnitude_decimals = 1, gray_min = 1,
	lookup_rowset_name = 1, lookup_cols = 1, domain = 1,
	control = 1, null_text = 1, empty_text = 1,
}

local row_errtypes = 'row field'

local function update_client_text(f, client_field, name, translate)
	for _, attr in ipairs(text_attrs) do
		local id, text = source_text(f, name, attr)
		client_field[attr] = translate and S_for('rowset', id) or text
		local enum_attr = enum_text_attrs[attr]
		local defaults = f[enum_attr]
		if defaults and f.enum_values then
			local texts = {}
			for _, v in ipairs(f.enum_values) do
				texts[v] = translate
					and S_for('rowset', enum_text_id(attr, name, v))
					or defaults[v]
			end
			client_field[enum_attr] = texts
		else
			client_field[enum_attr] = defaults
		end
	end
end

local function S_rowset_text(rs, attr)
	local id, text = source_text(rs, rs.name, attr)
	return id and S_for('rowset', id) or text
end

local col_attrs = {'id_col', 'parent_col', 'tree_col', 'has_children_col',
	'no_focus_col', 'readonly_col', 'no_remove_col', 'no_save_col'}

local function assert_field(rs, attr, col)
	assertf(rs.fields[col], 'rowset %s: %s: no field named %s',
		rs.name, attr, col)
end

--a param takes a list of values, or its first tuple if accept_many
--is false: a value, or a list of values for a composite param.
--names that the rowset doesn't declare are ignored.
function decode_params(param_defs)
	local param_vals = {} -- {name -> val}
	for name, vals in pairs(post'params' or empty) do
		local def = param_defs[name] -- param def, or nil
		if def and not def.client_filter then
			if def.accept_many == false and #vals > 0 then
				--tuple size
				local n = def.for_cols and #collect(words(def.for_cols)) or 1
				if n == 1 then
					vals = vals[1]
				else
					vals = {unpack(vals, 1, n)}
				end
			end
			param_vals[name] = vals
		end
	end
	return param_vals
end

local function is_allowed(rule, rs)
	if isfunc(rule) then
		return rule(rs)
	elseif isstr(rule) then
		local roles = user'roles'
		return roles and roles[rule]
	end
	return true
end

function virtual_rowset(name, init, ...)

	local rs = {name = assert(name)}
	setmetatable(rs, rs)

	local update_computed_fields
	local pk_names -- {col1, ...}: the pk cols, set by init_fields()
	local pk_cols -- {col -> true}: the pk cols, set by init_fields()

	rs.after = after
	rs.before = before
	rs.override = override

	local function init_fields()

		assertf(rs.fields[1], 'rowset %s: no fields', rs.name)

		rs.file_fields = nil --{field1, ...} | nil: fields with stored files
		for i,f in ipairs(rs.fields) do
			assertf(isstr(f.name), 'field name not a string: %s: %s', rs.name, type(f.name))
			assertf(not rs.fields[f.name], 'duplicate field name: %s.%s', rs.name, f.name)
			rs.fields[i] = f
			rs.fields[f.name] = f
			f.index = i
			if f.is_file then
				rs.file_fields = rs.file_fields or {}
				add(rs.file_fields, f)
			end
		end
		assertf(not rs.file_fields or rs.load_row and rs.db,
			'rowset %s: file fields require load_row() and db()', rs.name)

		local hide_cols = index(collect(words(rs.hide_cols) or empty))
		local ro_cols = index(collect(words(rs.ro_cols) or empty))
		local rw_cols = rs.rw_cols and index(collect(words(rs.rw_cols)))
		pk_names = collect(words(rs.pk))
		pk_cols = index(pk_names)

		for col in pairs(pk_cols) do assert_field(rs, 'pk', col) end
		for col in pairs(hide_cols) do assert_field(rs, 'hide_cols', col) end
		for col in pairs(ro_cols) do assert_field(rs, 'ro_cols', col) end
		for col in pairs(rw_cols or empty) do assert_field(rs, 'rw_cols', col) end
		for col in pairs(rs.field_attrs or empty) do
			assert_field(rs, 'field_attrs', col)
		end
		for _, attr in ipairs(col_attrs) do
			if rs[attr] then assert_field(rs, attr, rs[attr]) end
		end
		for name, def in pairs(rs.params or empty) do
			if def.client_filter then
				assertf(def.for_cols,
					'rowset %s: param %s: client_filter needs for_cols',
					rs.name, name)
				for col in words(def.for_cols) do
					assertf(rs.fields[col],
						'rowset %s: param %s: for_cols: no field named %s',
						rs.name, name, col)
				end
			end
		end

		if rs.pos_col == nil and rs.fields.pos then
			rs.pos_col = 'pos'
		end
		if rs.pos_col then
			local pos_field = assert(rs.fields[rs.pos_col])
			if not pos_field.w then
				pos_field.w = 3
			end
		end

		rs.client_fields = {}
		local computed_fields

		for i,f in ipairs(rs.fields) do
			if hide_cols[f.name]
				or f.name == rs.pos_col
				or f.name == rs.parent_col
			then
				f.hidden = true
			end
			if rw_cols and not rw_cols[f.name] then
				f.readonly = true
			end
			if ro_cols[f.name] then
				f.readonly = true
			end
			update(f, rs.field_attrs and rs.field_attrs[f.name])
			if pk_cols[f.name] then
				f.not_null = true
			end

			if f.compute then
				computed_fields = computed_fields or {}
				add(computed_fields, f)
				if not f.save then f.readonly = true end
			end
			if f.default_expr or f.default_fn or f.auto_increment then
				f.has_server_default = true
			end

			local client_field = {}
			for k,v in pairs(f) do
				if client_field_attrs[k] then
					client_field[k] = v
				end
			end
			rs.client_fields[i] = client_field
		end

		if not rs.insert_row then rs.can_add_rows    = false end
		if not rs.update_row then rs.can_change_rows = false end
		if not rs.delete_row then rs.can_remove_rows = false end

		if rs.readonly_col and rs.can_change_rows ~= false
			or rs.no_remove_col and rs.can_remove_rows ~= false
		then
			assertf(rs.load_row_by_pk,
				'rowset %s: row restrictions require load_row_by_pk()', rs.name)
		end

		local has_server_default_pk = false
		for _, col in ipairs(pk_names) do
			has_server_default_pk = has_server_default_pk
				or rs.fields[col].has_server_default
		end
		local is_reserved_pk = #pk_names == 1
			and rs.fields[pk_names[1]].auto_increment
		assertf(is_reserved_pk or not has_server_default_pk,
			'rowset %s: pk with has_server_default must be auto_increment',
			rs.name)

		if rs.id_col == nil and rs.parent_col and #pk_names == 1 then
			rs.id_col = pk_names[1]
		end
		if rs.id_col and rs.parent_col then
			local id_field = rs.fields[rs.id_col]
			assertf(#pk_names == 1 and rs.id_col == pk_names[1]
				and (id_field.auto_increment
					or rs.can_add_rows == false and id_field.readonly),
				'rowset %s: id_col requires auto_increment pk or readonly',
				rs.name)
		end

		if computed_fields then
			local current_row
			local function get_val(_, k)
				local field = rs.fields[k]
				return field and current_row[field.index]
			end
			local vals = setmetatable({}, {__index = get_val})
			--[[local]] function update_computed_fields(row)
				current_row = row
				rs:compute_row_vals(vals)
				for i,f in ipairs(computed_fields) do
					row[f.index] = repl(f.compute(rs, vals), nil, null)
				end
				for k in pairs(vals) do
					vals[k] = nil
				end
			end
		end

	end

	local is_prepared --prepare() ran to the end
	local function prepare()
		if rs.do_prepare then rs:do_prepare() end
		init_fields()
		is_prepared = true
	end
	function rs:prepare()
		if is_prepared then return end
		rs:atomic('r', prepare)
	end

	local function update_client_fields()
		local translate = rs.name ~= nil
		for i, f in ipairs(rs.fields) do
			update_client_text(f, rs.client_fields[i], f.name, translate)
		end
	end

	rs.compute_row_vals = noop

	function rs:atomic(mode, fn, ...)
		return fn(...)
	end

	--apply_changes() calls this after insert_row() and update_row(), in the
	--row's txn, to save the computed fields that have a value in vals.
	function rs:save_computed_fields(pk, vals, old_vals)
		for _, f in ipairs(rs.fields) do
			if f.save and vals[f.name] ~= nil then
				f.save(rs, pk, vals, old_vals)
			end
		end
	end

	local repl = repl

	--the sorted names of the params that leave the rowset without rows for
	--having no value, or nil if the rowset can load. with allow_unfiltered
	--false and no param value, the names are the col params, any of which
	--unblocks the rowset.
	local function missing_params(param_vals)
		local names = {}
		local col_names = {}
		local has_params = false
		for name, def in pairs(rs.params or empty) do
			if not def.client_filter then
				local v = param_vals[name] -- [val, ...], val, or nil
				if v ~= nil then has_params = true end
				if v == nil and not def.for_cols then --missing non-col param
					names[#names+1] = name
				elseif istab(v) and #v == 0 then --empty list
					names[#names+1] = name
				elseif v == nil then
					col_names[#col_names+1] = name
				end
			end
		end
		local is_blocked = rs.allow_unfiltered == false and not has_params
		if #names == 0 and not is_blocked then return nil end
		if #names == 0 then names = col_names end
		sort(names)
		return names
	end

	function rs:load(param_vals, load_opt)
		load_opt = load_opt or empty
		local res = {}
		local missing = missing_params(param_vals)
		if missing then
			res.rows = {}
			res.missing_params = missing
		else
			rs:load_rows(res, param_vals, load_opt)
		end
		assert(not res.rows or res.rows[1] == nil or istab(res.rows[1]),
			'first row is not a table')
		if update_computed_fields then
			for _,row in ipairs(res.rows or empty) do
				update_computed_fields(row)
			end
			if res.col_vals then
				local col_vals = res.col_vals
				--load_rows() returns no values for the computed fields of a scan
				--rowset, which are the last fields, so empty cols are added for them.
				for fi = #col_vals + 1, #rs.fields do col_vals[fi] = {} end
				local row = {} -- the one row that all the rows go through
				for ri = 1, #col_vals[1] do
					for fi = 1, #col_vals do row[fi] = col_vals[fi][ri] end
					update_computed_fields(row)
					for fi = 1, #col_vals do col_vals[fi][ri] = row[fi] end
				end
			end
		end
		update_client_fields()
		rs.client_params = {} -- {name -> client field def}
		local translate = rs.name ~= nil
		for name, def in pairs(rs.params or empty) do
			local client_param = {} -- {client attr -> value}
			for k, v in pairs(def) do
				if client_param_attrs[k] then
					client_param[k] = v
				end
			end
			update_client_text(def, client_param, name, translate)
			rs.client_params[name] = client_param
		end
		local client_actions = rs.actions and {}
		for _, action in ipairs(rs.actions or empty) do
			if is_allowed(action.allow, rs) then
				local label = action.label
				if translate and label then
					label = S_for('rowset', action.name, label)
				end
				add(client_actions, {
					name   = action.name,
					label  = label,
					reload = action.reload,
					accept_rows = action.accept_rows or 'n',
				})
			end
		end
		merge(res, {
			can_add_rows = rs.can_add_rows,
			can_remove_rows = rs.can_remove_rows,
			can_change_rows = rs.can_change_rows,
			can_load_changed_rows = rs.load_changed_rows ~= nil,
			actions = client_actions,
			label = S_rowset_text(rs, 'label'),
			info = S_rowset_text(rs, 'info'),
			fields = rs.client_fields,
			params = rs.client_params,
			pk = rs.pk,
			domains = rs.domains,
			pos_col = rs.pos_col or nil,
			cols = rs.cols,
			sections = rs.sections,
			tabs = rs.tabs,
			id_col = rs.id_col,
			name_col = rs.name_col,
			parent_col = rs.parent_col,
			tree_col = rs.tree_col,
			has_children_col = rs.has_children_col,
			no_focus_col = rs.no_focus_col,
			readonly_col = rs.readonly_col,
			no_remove_col = rs.no_remove_col,
			no_save_col = rs.no_save_col,
		})
		return res
	end

	local function db_error(err, s)
		return catany(':\n', s, err and err.message)
	end

	local function set_write_error(rt, err)
		if err.cols or err.col then
			--uk/pk error has err.cols, null errors etc. have err.col.
			--map table/col errors back to rowset cols where possible.
			local cols = err.cols or {err.col}
			local field_errors = {}
			local message = err.message
			for _, col in ipairs(cols) do
				local mapped = false
				for _, field in ipairs(rs.fields) do
					if field.table == err.table and field.col == col then
						field_errors[field.name] = message
						mapped = true
					end
				end
				if not mapped then
					local s = format('%s.%s: %s', err.table, col, message)
					rt.error = catany('\n', rt.error or db_error(err), s)
				end
			end
			if next(field_errors) then
				rt.field_errors = field_errors
			end
		else
			rt.error = db_error(err)
		end
	end

	local function check_row_option(col, pk, message)
		local ok, row, reason = catch(row_errtypes, rs.load_row_by_pk, rs, pk)
		if not ok then return false, db_error(row) end
		if not row then
			--no reason: deleted by another user. no_match: not visible here.
			if reason == 'no_match' then return false, 'row not found' end
			return true, nil, true
		end
		local field = rs.fields[col]
		if field.compute then update_computed_fields(row) end
		--the client tests the flag with JS truthiness on the JSON value.
		local v = row[field.index]
		if v == nil or v == null or v == false or v == 0 or v == '' then
			return true
		end
		return false, message
	end

	local function reload_row(op, rt, pk)
		local load_row = rs.load_row_by_pk or rs.load_row
		if not load_row then return end
		local ok, row, reason = catch(row_errtypes, load_row, rs, pk)
		if ok then
			if op == 'insert' or op == 'update' then
				if not row then
					if reason == 'no_match' then
						rt.remove = true
					elseif op == 'insert' then
						rt.error = S('inserted_record_not_found',
							'Inserted record could not be loaded back')
					else
						rt.remove = true
						rt.error = S('updated_record_not_found',
							'Updated record could not be loaded back')
					end
				else
					if update_computed_fields then
						update_computed_fields(row)
					end
					rt.values = row
				end
			elseif row and op == 'delete' then
				rt.error = S('removed_record_found',
					'Removed record is still in db')
			end
		else
			local err = row
			if op == 'insert' then
				rt.error = db_error(err,
					S('load_inserted_record_error',
						'Error on loading back inserted row'))
			elseif op == 'update' then
				rt.error = db_error(err,
					S('load_updated_record_error',
						'Error on loading back updated record'))
			elseif op == 'delete' then
				rt.error = db_error(err,
					S('load_removed_record_error',
						'Error on loading back removed record'))
			else
				assert(false)
			end
		end
	end

	function rs:validate_fields(values, only_present_values)
		local errors
		for i,fld in ipairs(rs.fields) do
			if fld.validate then
				local val = values[fld.name]
				if val ~= nil or not only_present_values then
					local err = fld.validate(val, fld, rs)
					if isstr(err) then
						errors = errors or {}
						errors[fld.name] = err
					end
				end
			end
		end
		return errors
	end

	function rs:can_add_row(values)
		if rs.can_add_rows == false then
			return false, 'adding rows is not allowed'
		end
		local errors = rs:validate_fields(values)
		if errors then return false, nil, errors end
	end

	function rs:can_change_row(pk, values)
		if rs.can_change_rows == false then
			return false, 'updating rows is not allowed'
		end
		local errors = rs:validate_fields(values, true)
		if errors then return false, nil, errors end
	end

	function rs:can_remove_row(pk)
		if rs.can_remove_rows == false then
			return false, 'removing rows is not allowed'
		end
	end

	--save uploads and copy pasted files before the write txn.
	--a paste must name a file held by the source cell.
	--returns the field errors of rows with a stale paste.
	local function prepare_file_values(changes)
		local file_errors = {} --{row -> {field_name -> message}}
		for _, row in ipairs(changes.rows) do
			local vals = row.type ~= 'remove' and row.values or empty
			for _, f in ipairs(rs.file_fields) do
				local v = vals[f.name]
				checkarg(v == nil or v == null
					or istab(v) and isstr(v.name) and isstr(v.mime)
						and (f.type ~= 'image' or isstr(v.thumb) and inline_exts[v.mime]),
					'invalid file value: %s', f.name)
				if istab(v) then
					local src_cell = v.src_cell
					local file_name = v.file_name
					v.src_cell = nil
					v.file_name = nil
					if v.file then
						local encoded_file = isstr(v.file)
							and v.file:match'^data:[^,]*;base64,(.*)$'
						local data = checkarg(encoded_file and base64_decode(encoded_file),
							'invalid file: %s', f.name)
						local ext = inline_exts[v.mime]
						if not ext then
							ext = path_ext(v.name)
							ext = ext and ext:lower():match'^%w+$'
						end
						v.file = rs.db():save_file(data, ext)
					elseif istab(src_cell) then
						local src_rs, src_f = check_file_field(src_cell.rowset, src_cell.field)
						local src_db = src_rs.db()
						v.file = src_rs:atomic('r', function()
							if cell_has_file(src_rs, src_f, src_cell.pk, file_name) then
								return src_db:copy_file(file_name, rs.db())
							end
						end)
						--the source cell no longer holds the copied file.
						if not v.file then
							attr(file_errors, row)[f.name] =
								'file changed at its source; paste it again'
						end
					else
						vals[f.name] = nil
					end
				end
			end
		end
		return file_errors
	end

	--removes the values of the read-only fields from the client's vals.
	--a new row keeps its pk vals: insert_row() needs them.
	local function drop_readonly_vals(vals, is_new)
		for _, f in ipairs(rs.fields) do
			if f.readonly and not (is_new and pk_cols[f.name]) then
				vals[f.name] = nil
			end
		end
	end

	local function insert_row(self, pk, vals)
		rs.insert_row(self, vals)
		rs:save_computed_fields(pk, vals, empty)
	end

	local function update_row(self, pk, vals, old_vals)
		if rs.update_row(self, pk, vals, old_vals) == false then return end
		rs:save_computed_fields(pk, vals, old_vals)
	end

	function rs:apply_changes(changes, param_vals, file_errors)

		update_client_fields()
		local res = {rows = {}, fields = rs.client_fields}
		local self = object(rs)
		self.param_vals = param_vals -- {name -> val}

		for _,row in ipairs(changes.rows) do
			local rt = {type = row.type}
			local file_field_errors = file_errors and file_errors[row]
			if file_field_errors then
				rt.error = true
				rt.field_errors = file_field_errors
			elseif row.type == 'new' then
				drop_readonly_vals(row.values, true)
				local can, err, field_errors = rs:can_add_row(row.values)
				if can ~= false then
					local pk = {} -- {col -> val}
					for _, name in ipairs(pk_names) do
						pk[name] = row.values[name]
					end
					local ok, err = catch(row_errtypes, rs.atomic, rs, 'w',
						insert_row, self, pk, row.values)
					if ok then
						reload_row('insert', rt, pk)
					else
						set_write_error(rt, err)
					end
				else
					rt.error = err or true
					rt.field_errors = field_errors
				end
			elseif row.type == 'update' then
				drop_readonly_vals(row.values)
				local can, err, field_errors = rs:can_change_row(row.pk, row.values)
				local is_deleted
				if can ~= false and rs.readonly_col then
					can, err, is_deleted = check_row_option(rs.readonly_col, row.pk,
						'row is read-only')
				end
				if can ~= false and not is_deleted then
					local ok, err = catch(row_errtypes, rs.atomic, rs, 'w',
						update_row, self, row.pk, row.values, row.old_values or empty)
					if ok then
						reload_row('update', rt, row.pk)
					else
						set_write_error(rt, err)
					end
				elseif is_deleted then
					rt.remove = true
				else
					rt.error = err or true
					rt.field_errors = field_errors
				end
			elseif row.type == 'remove' then
				local can, err, field_errors = rs:can_remove_row(row.pk)
				local is_deleted
				if can ~= false and rs.no_remove_col then
					can, err, is_deleted = check_row_option(rs.no_remove_col, row.pk,
						'row cannot be deleted')
				end
				if can ~= false and not is_deleted then
					local ok, err = catch(row_errtypes, rs.atomic, rs, 'w',
						rs.delete_row, self, row.pk)
					if ok then
						reload_row('delete', rt, row.pk)
					else
						rt.error = db_error(err)
					end
				elseif can == false then
					rt.error = err or true
					rt.field_errors = field_errors
				end
				rt.remove = not rt.error
			else
				assert(false)
			end
			add(res.rows, rt)
		end

		return res
	end

	local function download_as_xlsx(rs_name, rs)
		setheader('content-disposition', {'attachment', filename = rs_name..'.xlsx'})
		local file = tmppath('rowset-{name}-{request_id}.xlsx', {name = rs_name})
		local wb = assert(xlsx_workbook:new(file))
		fcall(function(finally, onerror)
			onerror(function()
				if wb then wb:close() end
				fs.remove(file)
			end)
			local ws = wb:add_worksheet()
			local bold = wb:add_format({bold = true})
			local d    = wb:add_format({num_format = country('date_format')})
			local dt   = wb:add_format({num_format = country('date_format')..' hh:mm'})
			local dts  = wb:add_format({num_format = country('date_format')..' hh:mm:ss'})
			for i,field in ipairs(rs.fields) do
				ws:write(0, i-1, field.label or capitalize(field.name), bold)
				local w = field.w and round(field.w * 1.3) --width in chars
				w = field.hidden and 1 or w and min(32, w)
				local fmt
				if field.type == 'date' then
					fmt = field.precision == 'd' and d
						or field.precision == 's' and dts or dt
				end
				if w or fmt then
					ws:set_column(i-1, i-1, w, fmt)
				end
			end
			for i,row in ipairs(rs.rows) do
				for j,field in ipairs(rs.fields) do
					local v = row[j]
					if v ~= null then
						if field.type == 'date' then
							v = v:gsub(' ', 'T')
							ws:write_date_string(i, j-1, v)
						else
							ws:write(i, j-1, v)
						end
					end
				end
			end
			wb:close()
			wb = nil
			outfile(file)
			rm(file)
		end)
	end

	function rs:check_allow()
		allow(is_allowed(rs.allow, rs))
	end

	function rs:respond(out_format)
		rs:check_allow()
		local post = post(nil, null) or empty
		for k, v in pairs(post) do
			if k ~= 'changes' and k ~= 'params' then
				post[k] = repl_nulls(v)
			end
		end
		local method = post.exec or 'load'
		local method = checkfound(rs['exec_'..method], 'command not found')
		rs:prepare() --prepare() sets rs.params
		local param_vals = decode_params(rs.params or empty) -- {name -> val}
		local res = method(rs, param_vals, post, out_format)

		if out_format == 'json' then
			return res
		elseif out_format == 'xlsx' then
			download_as_xlsx(rs.name, res)
		else
			assert(false)
		end
	end

	function rs:exec_load(params, post, out_format)
		return rs:atomic('r', rs.load, rs, params,
			{recursive = post.recursive ~= false, rows = out_format == 'xlsx'})
	end

	local function exec_load_changed_rows(params, post)
		local res = {}
		if not rs.load_changed_rows then
			res.reload = true
		elseif missing_params(params) then
			--with these params, load() returns no rows without a scan and
			--without a txn_id, so no changed row is requested: keep the
			--client's txn_id.
			res.rows, res.removed_pks = {}, {}
			res.txn_id = post.since_txn_id
		else
			rs:load_changed_rows(res, params, post.since_txn_id)
		end
		res.can_load_changed_rows = rs.load_changed_rows ~= nil
		if update_computed_fields and not res.reload then
			for _, row in ipairs(res.rows) do
				update_computed_fields(row)
			end
		end
		return res
	end
	function rs:exec_load_changed_rows(params, post)
		return rs:atomic('r', exec_load_changed_rows, params, post)
	end

	function rs:exec_save(params, post)
		local file_errors = rs.file_fields and prepare_file_values(post.changes)
		local res = rs:atomic('w', rs.apply_changes, rs,
			post.changes, params, file_errors)
		if rs.file_fields then rs.db():collect_freed_files() end
		return res
	end

	--the client asks for ids before its first save of new rows, so that a
	--resent insert carries the same id and the backend can recognize it.
	function rs:exec_reserve_ids(params, post)
		checkfound(rs.reserve_ids, 'command not found')
		local n = checkarg(tonumber(post.n))
		checkarg(n >= 1 and n <= 1000 and n == floor(n))
		return {ids = rs:atomic('w', rs.reserve_ids, rs, n)}
	end

	function rs:exec_action(params, post)
		local action
		for _, a in ipairs(rs.actions or empty) do
			if a.name == post.action then action = a end
		end
		checkfound(action, 'action not found')
		allow(is_allowed(action.allow, rs))
		local pks = checkarg(post.pks)
		local accept_rows = action.accept_rows or 'n'
		if accept_rows == 1 then
			checkarg(#pks == 1, S('select_one_row', 'select one row'))
		elseif accept_rows == 'n' then
			checkarg(#pks > 0, S('select_rows', 'select one or more rows'))
		end
		return action.fn(rs, pks, params) or {}
	end

	init(rs, ...)

	rs.__call = rs.respond
	if name then rowset[name] = rs end

	return rs
end

--reflection -----------------------------------------------------------------

local function list_rowsets()
	local list = {}
	for name, rs in pairs(rowset) do
		if not istab(rs) or not rs.internal then
			local t = istab(rs) and rs or empty
			local masters = {}
			for _, def in pairs(t.params or empty) do
				local master = def.lookup_rowset_name
				if master and master ~= name and def.auto_bind ~= false then
					masters[master] = true
				end
			end
			add(list, {
				name = name,
				label = S_rowset_text(t, 'label'),
				category = t.category or 'Other',
				icon = t.icon,
				masters = masters,
			})
		end
	end
	return list
end

--used to populate the rowsets menu.
virtual_rowset('rowsets', function(rs) --rowset reflection
	rs.fields = {
		{name = 'name'},
		{name = 'label'},
		{name = 'category'},
		{name = 'icon'},
	}
	rs.pk = 'name'
	function rs:load_rows(res, params)
		res.rows = {}
		for _, e in ipairs(list_rowsets()) do
			add(res.rows, {e.name, e.label or null, e.category, e.icon or null})
		end
	end
end)

--not functional: used for inspection only.
virtual_rowset('rowsets_tree', function(rs)
	rs.fields = {
		{name = 'id', readonly = true},
		{name = 'parent_id'},
		{name = 'name'},
		{name = 'label'},
		{name = 'category'},
	}
	rs.pk = 'id'
	rs.parent_col = 'parent_id'
	rs.tree_col = 'label'
	rs.hide_cols = 'id name'
	function rs:load_rows(res, params)
		local list = list_rowsets()
		local listed = {}
		for _, e in ipairs(list) do
			listed[e.name] = e
		end
		local details = {}
		local roots = {}
		for _, e in ipairs(list) do
			local has_master = false
			for master in pairs(e.masters) do
				if listed[master] then
					add(attr(details, master), e)
					has_master = true
				end
			end
			if not has_master then
				add(roots, e)
			end
		end
		local rows = {}
		local visited = {}
		local on_path = {}
		local function add_rows(e, parent_id)
			local id = parent_id and parent_id..'/'..e.name or e.name
			add(rows, {id, parent_id or null, e.name, e.label or e.name, e.category})
			visited[e.name] = true
			on_path[e.name] = true
			for _, detail in ipairs(details[e.name] or empty) do
				if not on_path[detail.name] then
					add_rows(detail, id)
				end
			end
			on_path[e.name] = nil
		end
		for _, e in ipairs(roots) do
			add_rows(e)
		end
		for _, e in ipairs(list) do
			if not visited[e.name] then
				add_rows(e)
			end
		end
		res.rows = rows
	end
end)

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

action['rowset.events'] = function()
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
end
