
--Many Machines vars: machines, deploys and dot dirs from mm's var dir.
--Written by Cosmin Apreutesei. Public domain.

require'rowset'

local mm_var_dir = memoize(function()
	return config('mm_var_dir', indir(homedir(), 'mm/var'))
end)

--var dir scanning -----------------------------------------------------------

--the dirs of a table of the var dir: {'machines/m1', ...}, sorted.
local function list_dirs(var_dir, tbl)
	local dirs = {} -- {'TABLE/NAME', ...}
	for name, d in ls(indir(var_dir, tbl)) do
		if d:is'dir' then
			add(dirs, tbl..'/'..name)
		end
	end
	sort(dirs)
	return dirs
end

local tables = {machines = true, deploys = true, vars = true}

--a dir sent by the client, checked to be a row of one of the tables.
local function check_dir(var_dir, dir)
	local tbl, name = dir:match'^([^/]+)/([^/]+)$'
	checkarg(tbl and tables[tbl] and name ~= '.' and name ~= '..'
		and file_is(indir(var_dir, dir), 'dir'), 'invalid dir: %s', dir)
	return indir(var_dir, dir)
end

--the dot dirs of var/vars by inode, to name the dot dir that an include dir
--links to, however deep the link.
local function vars_dirs_by_inode(var_dir)
	local dirs_by_inode = {} -- {inode -> 'vars/.NAME'}
	for _, dir in ipairs(list_dirs(var_dir, 'vars')) do
		local inode = tonumber(file_attr(indir(var_dir, dir), 'inode'))
		dirs_by_inode[inode] = dir
	end
	return dirs_by_inode
end

--the include dirs of dir as `find -L DIR -maxdepth 10 -type d -name '.?*'`
--finds them in mm's varfile().
local function add_include_dirs(dt, dir, depth)
	for name, d in ls(dir) do
		if d:is'dir' then
			local path = d:path()
			if name:find'^%..' then
				add(dt, path)
			end
			if depth < 10 then
				add_include_dirs(dt, path, depth + 1)
			end
		end
	end
end

local function add_var_files(vars, dir, source)
	for name, d in ls(dir) do
		if d:is'file' then
			local var = name:match'^%.?(.*)'
			vars[var] = {
				path = d:path(),
				source = source,
				secret = var ~= name,
			}
		end
	end
end

--the vars of dir as mm's cat_all_varfiles() resolves them: the files of the
--include dirs in path order, then dir's own files, each overriding the
--previous ones.
local function dir_vars(dir, dirs_by_inode)
	local include_dirs = {} -- {path, ...}
	add_include_dirs(include_dirs, dir, 1)
	sort(include_dirs)
	local vars = {} -- {var -> {path=, source='vars/.NAME'|null, secret=}}
	for _, include_dir in ipairs(include_dirs) do
		local inode = tonumber(file_attr(include_dir, 'inode'))
		local source = assertf(dirs_by_inode[inode],
			'dot dir not in var/vars: %s', include_dir)
		add_var_files(vars, include_dir, source)
	end
	add_var_files(vars, dir, null)
	return vars
end

--a var file's value as mm's catfile() reads it.
local function read_value(path)
	return trim(assert(load(path)))
end

local function read_info(dir)
	local s = load(indir(dir, '.info'))
	return s and trim(s) or null
end

--writes into the target of a symlinked var file, keeping the link.
local function write_value(path, value)
	checkarg(value ~= null, 'vars cannot be cleared')
	local target = readlink(path)
	save({path = target, file_perms = file_attr(target, 'perms')}, value..'\n')
end

--field types by var name ----------------------------------------------------

local var_types = { -- {var -> field type}
	active          = 'bool',
	max_cpu         = 'number',
	maxt_cpu        = 'number',
	app_processes   = 'number',
	ssh_hostkey     = 'private_key',
	selfsigned_key  = 'private_key',
	wg_key          = 'private_key',
	ssh_pubkey      = 'public_key',
	selfsigned_crt  = 'public_key',
	dhparam         = 'public_key',
	pc_password     = 'password',
	ddns_password   = 'password',
	smtp_pass       = 'password',
	secret          = 'password',
	ntfy_url        = 'url',
	services        = 'tags',
	modules         = 'tags',
	extra_modules   = 'tags',
}

local suffix_types = { -- {{suffix, field type}, ...}
	{'_mb'      , 'number'},
	{'_port'    , 'number'},
	{'_ports'   , 'tags'},
	{'_modules' , 'tags'},
	{'_services', 'tags'},
	{'_hosts'   , 'tags'},
	{'_key'     , 'private_key'},
	{'_token'   , 'secret_key'},
	{'_email'   , 'email'},
}

--the field type of var, nil for text.
local function var_type(var)
	local type = var_types[var]
	if type then return type end
	for _, t in ipairs(suffix_types) do
		if var:ends(t[1]) then return t[2] end
	end
end

--bool as mm's machine_is_active() reads it: anything but 0 is true.
local function value_from_file(type, s)
	if type == 'bool' then
		return s ~= '0'
	elseif type == 'number' then
		return tonumber(s) or null
	end
	return s
end

local function value_to_file(type, v)
	if v == null then return null end
	if type == 'bool' then
		return v and '1' or '0'
	end
	return tostring(v)
end

--machines and deploys -------------------------------------------------------

--a row per dir of tbl with a column per var in var_names, after an optional
--link_col: a symlink to a dir of the table of link_rowset_name.
local function table_rowset(tbl, name_col, label, var_names,
	link_col, link_rowset_name)
	return virtual_rowset(function(rs)
		rs.label = label
		rs.category = 'Many Machines'
		rs.allow = 'dev'
		rs.manual_init_fields = true
		rs.pk = 'dir'
		rs.name_col = name_col
		rs.domains = {dir = 'mm_var_dir'}
		rs.can_move_rows = false
		rs.fields = {
			{name = 'dir', hidden = true, readonly = true, not_null = true},
			{name = name_col, readonly = true},
			{name = 'info', readonly = true},
		}
		if link_col then
			add(rs.fields, {
				name = link_col, readonly = true,
				lookup_rowset_name = link_rowset_name, lookup_cols = 'dir',
			})
		end
		local var_fi = #rs.fields + 1 -- index of the first var field
		for _, var in ipairs(var_names) do
			add(rs.fields, {name = var, type = var_type(var)})
		end

		local function table_row(var_dir, dir, dirs_by_inode)
			local path = indir(var_dir, dir)
			local vars = dir_vars(path, dirs_by_inode)
			local row = {dir, dir:match'[^/]+$', read_info(path)}
			if link_col then
				local target = readlink(indir(path, link_col), 'raw')
				row[var_fi-1] = target and target:match'[^/]+/[^/]+$' or null
			end
			for fi = var_fi, #rs.fields do
				local field = rs.fields[fi]
				local file = vars[field.name]
				if file then
					row[fi] = value_from_file(field.type, read_value(file.path))
				else
					row[fi] = null
				end
			end
			return row
		end

		function rs:load_rows(res)
			local var_dir = mm_var_dir()
			local dirs_by_inode = vars_dirs_by_inode(var_dir)
			res.rows = {} -- {row_i -> {dir, name, info, val1, ...}}
			for _, dir in ipairs(list_dirs(var_dir, tbl)) do
				add(res.rows, table_row(var_dir, dir, dirs_by_inode))
			end
		end

		function rs:load_row(vals)
			local var_dir = mm_var_dir()
			check_dir(var_dir, vals.dir)
			return table_row(var_dir, vals.dir, vars_dirs_by_inode(var_dir))
		end

		function rs:update_row(vals)
			local var_dir = mm_var_dir()
			local dir = vals['dir:old']
			checkarg(dir:match'^[^/]+' == tbl, 'invalid dir: %s', dir)
			local path = check_dir(var_dir, dir)
			local vars = dir_vars(path, vars_dirs_by_inode(var_dir))
			for fi = var_fi, #rs.fields do
				local field = rs.fields[fi]
				local var = field.name
				local value = vals[var]
				if value ~= nil then
					local file = checkarg(vars[var],
						'add new vars in the vars detail: %s', var)
					write_value(file.path, value_to_file(field.type, value))
				end
			end
		end

		rs:init_fields(false)
	end)
end

--the vars that mm's `m` and `d` commands list.
rowset.mm_machines = table_rowset('machines', 'machine', 'Machines',
	{'active', 'public_ip', 'local_ip', 'local_subnet'})
rowset.mm_deploys = table_rowset('deploys', 'deploy', 'Deploys',
	{'active', 'app', 'env', 'app_version', 'domain'},
	'machine', 'mm_machines')

--dot dirs -------------------------------------------------------------------

rowset.mm_vars = virtual_rowset(function(rs)
	rs.label = 'Vars'
	rs.category = 'Many Machines'
	rs.allow = 'dev'
	rs.manual_init_fields = true
	rs.fields = {
		{name = 'dir', hidden = true, readonly = true, not_null = true},
		{name = 'name', readonly = true},
		{name = 'info', readonly = true},
	}
	rs.pk = 'dir'
	rs.name_col = 'name'
	rs.domains = {dir = 'mm_var_dir'}
	rs.can_move_rows = false
	function rs:load_rows(res)
		local var_dir = mm_var_dir()
		res.rows = {} -- {row_i -> {dir, name, info}}
		for _, dir in ipairs(list_dirs(var_dir, 'vars')) do
			local path = indir(var_dir, dir)
			add(res.rows, {dir, dir:match'[^/]+$', read_info(path)})
		end
	end
	rs:init_fields(false)
end)

--vars detail ----------------------------------------------------------------

--a row per var of every machine, deploy and dot dir, filtered on the client
--by the dir of the master row.
rowset.mm_vars_detail = virtual_rowset(function(rs)
	rs.label = 'Vars detail'
	rs.category = 'Many Machines'
	rs.allow = 'dev'
	rs.manual_init_fields = true
	rs.fields = {
		{name = 'dir', hidden = true, not_null = true},
		{name = 'var', not_null = true},
		{name = 'value', not_null = true},
		{
			name = 'source', readonly = true,
			lookup_rowset_name = 'mm_vars', lookup_cols = 'dir',
		},
		{name = 'secret', type = 'bool'},
		{name = 'path', hidden = true, readonly = true},
	}
	rs.pk = 'dir var'
	rs.params = {
		dir = {for_cols = 'dir', client_filter = true, domain = 'mm_var_dir'},
	}
	rs.domains = {path = 'local_path'}
	rs.can_move_rows = false

	--path is the target of a symlinked var file: os_file skips symlinks.
	local function var_row(dir, var, file)
		return {
			dir, var, read_value(file.path), file.source, file.secret,
			readlink(file.path),
		}
	end

	function rs:load_rows(res)
		local var_dir = mm_var_dir()
		local dirs_by_inode = vars_dirs_by_inode(var_dir)
		res.rows = {} -- {row_i -> {dir, var, value, source, secret, path}}
		for tbl in sortedpairs(tables) do
			for _, dir in ipairs(list_dirs(var_dir, tbl)) do
				local vars = dir_vars(indir(var_dir, dir), dirs_by_inode)
				for var, file in sortedpairs(vars) do
					add(res.rows, var_row(dir, var, file))
				end
			end
		end
	end

	function rs:load_row(vals)
		local var_dir = mm_var_dir()
		local path = check_dir(var_dir, vals.dir)
		local file = dir_vars(path, vars_dirs_by_inode(var_dir))[vals.var]
		return file and var_row(vals.dir, vals.var, file)
	end

	function rs:insert_row(vals)
		local var_dir = mm_var_dir()
		local path = check_dir(var_dir, vals.dir)
		local var = vals.var
		checkarg(var:find'^[%l_][%l%d_]*$', 'invalid var name: %s', var)
		checkarg(not file_is(indir(path, var))
			and not file_is(indir(path, '.'..var)),
			'var already set in %s: %s', vals.dir, var)
		local name = vals.secret == true and '.'..var or var
		checkarg(vals.value ~= nil and vals.value ~= null, 'value required')
		save(indir(path, name), vals.value..'\n')
	end

	--only the value can change: the client cannot mark dir, var and secret
	--as editable on new rows only.
	function rs:update_row(vals)
		checkarg(vals.dir == nil and vals.var == nil and vals.secret == nil,
			'only the value of a saved var can change')
		local var_dir = mm_var_dir()
		local dir = vals['dir:old']
		local path = check_dir(var_dir, dir)
		local var = vals['var:old']
		local file = checkfound(dir_vars(path, vars_dirs_by_inode(var_dir))[var])
		write_value(file.path, vals.value)
	end

	rs:init_fields(false)
end)
