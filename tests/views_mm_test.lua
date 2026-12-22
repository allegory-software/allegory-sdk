require'cui_app'
require'views_mm'

local dir = '/tmp/sdk_views_mm_'..uuid()
currentthread():ownenv().http_request = {response_headers = {}}
config{mm_var_dir = dir}
for _, name in ipairs{'mm_machines', 'mm_deploys', 'mm_vars', 'mm_vars_detail'} do
	rowset[name]:prepare()
end

local function expect_error(message, f)
	local ok, err = catch('http_response', f)
	assert(not ok)
	assert(err.status == 400)
	assert(err.content == message, err.content)
end

local function var_file(path, s)
	save(indir(dir, path), s..'\n')
end

local function find_row(rows, col1, col2)
	for _, row in ipairs(rows) do
		if row[1] == col1 and (col2 == nil or row[2] == col2) then
			return row
		end
	end
end

local ok, err = xpcall(function()
	--a var dir with nested and overriding dot dirs and a symlinked var file.
	var_file('local_subnet', '10.0.0.0/24')
	var_file('vars/.git-key/git_key', 'KEY')
	var_file('vars/.git-key/.info', 'git key')
	var_file('vars/.machine-defaults/timezone', 'UTC')
	var_file('vars/.machine-defaults/services', 'cron\nnginx')
	var_file('vars/.machine-defaults/active', '0')
	symlink(indir(dir, 'vars/.machine-defaults/local_subnet'),
		'../../local_subnet')
	symlink(indir(dir, 'vars/.machine-defaults/.git-key'), '../.git-key')
	var_file('vars/.deploy-defaults/timezone', 'EET')
	var_file('vars/.deploy-defaults/app', 'demo')
	var_file('vars/.deploy-defaults/active', '1')
	var_file('machines/m1/public_ip', '10.0.0.1')
	var_file('machines/m1/active', '1')
	var_file('machines/m1/services', 'cron')
	var_file('machines/m1/.ssh_hostkey', 'HOSTKEY')
	var_file('machines/m1/.info', 'prod machine')
	symlink(indir(dir, 'machines/m1/.defaults'), '../../vars/.machine-defaults')
	mkdir(indir(dir, 'machines/m2'), true)
	symlink(indir(dir, 'machines/m2/.defaults'), '../../vars/.machine-defaults')
	var_file('deploys/d1/domain', 'd1.com')
	symlink(indir(dir, 'deploys/d1/.defaults'), '../../vars/.deploy-defaults')
	symlink(indir(dir, 'deploys/d1/machine'), '../../machines/m1')

	--machines: the listed vars, typed; own files override dot dirs.
	local res = rowset.mm_machines:load{}
	local names = {} -- {field name, ...}
	for i, f in ipairs(res.fields) do names[i] = f.name end
	assert(cat(names, ' ') == 'dir machine info active public_ip local_ip'
		..' local_subnet', cat(names, ' '))
	assert(res.fields[4].type == 'bool')
	local m1 = find_row(res.rows, 'machines/m1')
	assert(m1[2] == 'm1' and m1[3] == 'prod machine')
	assert(m1[4] == true and m1[5] == '10.0.0.1' and m1[6] == null)
	assert(m1[7] == '10.0.0.0/24')
	local m2 = find_row(res.rows, 'machines/m2')
	assert(m2[3] == null and m2[4] == false and m2[5] == null)

	--deploys get the dot dirs of their machine, which sort after their own;
	--machine is the dir of the machine that the machine symlink points to.
	local res = rowset.mm_deploys:load{}
	local d1 = find_row(res.rows, 'deploys/d1')
	local col = {} -- {field name -> field index}
	for i, f in ipairs(res.fields) do col[f.name] = i end
	assert(d1[col.machine] == 'machines/m1')
	assert(res.fields[col.machine].lookup_rowset_name == 'mm_machines')
	assert(d1[col.active] == false and d1[col.app] == 'demo')
	assert(d1[col.domain] == 'd1.com' and d1[col.env] == null)

	--detail: source is the dot dir holding the file, null for own files.
	local rows = rowset.mm_vars_detail:load{}.rows
	assert(find_row(rows, 'machines/m1', 'git_key')[4] == 'vars/.git-key')
	assert(find_row(rows, 'machines/m1', 'timezone')[4]
		== 'vars/.machine-defaults')
	assert(find_row(rows, 'machines/m1', 'services')[4] == null)
	assert(find_row(rows, 'machines/m1', 'ssh_hostkey')[5] == true)
	assert(find_row(rows, 'deploys/d1', 'timezone')[4]
		== 'vars/.machine-defaults')
	assert(find_row(rows, 'vars/.machine-defaults', 'git_key')[4]
		== 'vars/.git-key')
	local info = find_row(rows, 'vars/.git-key', 'info')
	assert(info[3] == 'git key' and info[4] == null and info[5] == true)
	assert(find_row(rows, 'machines/m1', 'info')[3] == 'prod machine')
	--path: the file that the file editor opens, a symlink's target.
	local path = find_row(rows, 'machines/m1', 'local_subnet')[6]
	assert(file_attr(path, 'type', false) == 'file')
	assert(load(path) == '10.0.0.0/24\n')
	assert(rowset.mm_vars_detail.domains.path == 'local_path')

	--dot dirs.
	local rows = rowset.mm_vars:load{}.rows
	assert(#rows == 3)
	assert(find_row(rows, 'vars/.git-key')[3] == 'git key')

	--table edits write at the source, into the target of a symlink.
	local link = indir(dir, 'vars/.machine-defaults/local_subnet')
	local saved = rowset.mm_machines:apply_changes({rows = {{type = 'update',
		values = {['dir:old'] = 'machines/m2', local_subnet = '10.1.0.0/24',
			active = true}}}}, {})
	assert(not saved.rows[1].error)
	assert(file_attr(link, 'type', false) == 'symlink')
	assert(load(indir(dir, 'local_subnet')) == '10.1.0.0/24\n')
	assert(load(indir(dir, 'vars/.machine-defaults/active')) == '1\n')
	assert(saved.rows[1].values[4] == true)
	assert(saved.rows[1].values[7] == '10.1.0.0/24')
	rowset.mm_machines:update_row{['dir:old'] = 'machines/m1', active = false}
	assert(load(indir(dir, 'machines/m1/active')) == '0\n')
	expect_error('add new vars in the vars detail: public_ip', function()
		rowset.mm_machines:update_row{['dir:old'] = 'machines/m2',
			public_ip = '1.2.3.4'}
	end)
	expect_error('vars cannot be cleared', function()
		rowset.mm_machines:update_row{['dir:old'] = 'machines/m1',
			active = null}
	end)
	expect_error('invalid dir: deploys/d1', function()
		rowset.mm_machines:update_row{['dir:old'] = 'deploys/d1',
			active = true}
	end)
	expect_error('invalid dir: machines/..', function()
		rowset.mm_machines:load_row{dir = 'machines/..'}
	end)

	--detail edits and inserts.
	local rs = rowset.mm_vars_detail
	rs:update_row{['dir:old'] = 'machines/m1', ['var:old'] = 'services',
		value = 'cron\nmon'}
	assert(load(indir(dir, 'machines/m1/services')) == 'cron\nmon\n')
	expect_error('only the value of a saved var can change', function()
		rs:update_row{['dir:old'] = 'machines/m1', ['var:old'] = 'services',
			var = 'svc'}
	end)
	local saved = rs:apply_changes({rows = {{type = 'new', values = {
		dir = 'machines/m2', var = 'root_pass', value = 'x', secret = true,
	}}}}, {})
	assert(not saved.rows[1].error)
	assert(load(indir(dir, 'machines/m2/.root_pass')) == 'x\n')
	assert(saved.rows[1].values[5] == true)
	rs:insert_row{dir = 'machines/m2', var = 'timezone', value = 'EET'}
	assert(find_row(rs:load{}.rows, 'machines/m2', 'timezone')[4] == null)
	expect_error('var already set in machines/m2: root_pass', function()
		rs:insert_row{dir = 'machines/m2', var = 'root_pass', value = 'y'}
	end)
	expect_error('invalid var name: Bad', function()
		rs:insert_row{dir = 'machines/m2', var = 'Bad', value = 'y'}
	end)
end, debug.traceback)

rm_rf(dir)
assert(ok, err)
print('mm vars rowsets: resolution, sources, typed cols, machine link,'
	..' edits at source, symlinked files, inserts, refusals')
