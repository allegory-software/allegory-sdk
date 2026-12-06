--cui_backup: MDBX and upload backups for CUI apps.
--Written by Cosmin Apreutesei. Public Domain.

local backup_timestamp = '^%d%d%d%d%-%d%d%-%d%d%-%d%d%-%d%d%-%d%d$'
local uploaded_to_file = 'uploaded_to'
local lock_backups
local backup_and_upload

local function backup_dirs(dir)
	local next_dir, dirs = try_ls(dir)
	return function()
		for name, d in next_dir, dirs do
			if name:match(backup_timestamp) and d:is('dir', false) then
				return name, d
			end
		end
	end
end

local function latest_backup(dir, find_full)
	local latest, latest_full
	for name, d in backup_dirs(dir) do
		if not latest or name > latest then latest = name end
		if find_full and (not latest_full or name > latest_full)
			and exists(indir(d:path(), 'db.mdbx'), 'file', false)
		then
			latest_full = name
		end
	end
	return latest, latest_full
end

rowset.backups = virtual_rowset(function(rs)
	rs.label = 'Backups'
	rs.allow = 'dev'
	rs.pk = 'backup_time'
	rs.fields = {
		{name = 'backup_time', label = 'Backup time (UTC)'},
		{name = 'mdbx_base_size', label = 'MDBX base file size', type = 'filesize'},
		{name = 'mdbx_delta_size', label = 'MDBX delta file size', type = 'filesize'},
		{name = 'uploads_size', label = 'Uploads size', type = 'filesize'},
		{name = 'uploaded_to', label = 'Uploaded to'},
	}

	function rs:load_rows(res)
		local rows = {}
		for name, d in backup_dirs(varpath'backups') do
			local path = d:path()
			local full_size = file_attr(indir(path, 'db.mdbx'), 'size')
			local base_size = full_size or file_attr(indir(path, 'db.base.mdbx'), 'size')
			if not base_size then goto continue end
			local delta_size = not full_size
				and file_attr(indir(path, 'db.delta'), 'size') or 0
			local uploads_size = 0
			for sc in scandir(indir(path, 'uploads')) do
				if sc:is('file', false) then
					uploads_size = uploads_size + (sc:size() or 0)
				end
			end
			local uploaded_to = load(indir(path, uploaded_to_file))
			add(rows, {name, base_size, delta_size, uploads_size,
				repl(uploaded_to, '', nil) or null})
			::continue::
		end
		res.rows = sort(rows, function(a, b) return a[1] > b[1] end)
	end

	function rs:delete_row(vals)
		local timestamp = vals['backup_time:old']
		check_for('row', self, 'delete',
			timestamp and timestamp ~= null and timestamp:match(backup_timestamp),
			S('invalid_backup_timestamp', 'invalid backup timestamp'))
		with_owner(function()
			local dir = varpath'backups'
			lock_backups(dir)
			local path = indir(dir, timestamp)
			local stage = path..'~delete'
			if exists(path, 'dir', false) then
				rename(path, stage, false)
			end
			rm_rf(stage)
		end)
	end
end)

local function upload_notification(failed)
	if failed then
		return {
			notify = S('backup_upload_failed', 'Backup upload failed.'),
			notify_kind = 'error',
		}
	end
end

rowset_action('backups', {
	name = 'backup', label = 'Backup', reload = true,
	fn = function()
		local _, failed = backup_and_upload()
		return upload_notification(failed)
	end,
})

local function try_rsync(args)
	local p = exec{cmd = args, stderr = true, autokill = true}
	local err_s = pbuffer{f = p.stderr}:readall():tostring()
	local code, err = p:wait()
	p:forget()
	if code ~= 0 then return false, err_s, code or err end
	return true
end

local function run_rsync(args)
	local ok, err_s, code = try_rsync(args)
	assertf(ok, 'rsync failed (%s): %s', code, err_s)
end

local function copy_uploads(src, dst, opt)
	local args = {'rsync', '-ac', '--', abspath(src)..'/', abspath(dst)..'/'}
	if opt then insert(args, 3, opt) end
	run_rsync(args)
end

function lock_backups(dir)
	local lock = must_open(dir)
	local _, err = lock:lock('w', true)
	assertf(not err, 'another backup or restore is running')
	return lock
end

local function make_stage(lock, stage, operation)
	local _, err = mkdir(stage, false, '0700')
	assertf(not err, '%s staging path already exists: %s', operation, stage)
	lock:onclose(function() rm_rf(stage) end)
	return stage
end

local function make_backup_full(timestamp)
	assertf(timestamp and timestamp:match(backup_timestamp),
		'expected backup timestamp (yyyy-mm-dd-hh-mm-ss)')
	require'mdbx_backup'
	with_owner(function()
		local dir = varpath'backups'
		local lock = lock_backups(dir)
		local path = indir(dir, timestamp)
		check_exists(path, 'dir', false)
		local full = indir(path, 'db.mdbx')
		local base = indir(path, 'db.base.mdbx')
		local delta = indir(path, 'db.delta')
		if not exists(full, 'file', false) then
			local stage = make_stage(lock, indir(path, 'db.mdbx~full-'..getpid()), 'backup')
			local stage_db = indir(stage, 'db.mdbx')
			mdbx_restore(delta, stage_db, base)
			rename(stage_db, full, false)
		end
		rmfile(delta)
		rmfile(base)
		rmfile(indir(path, 'base'))
	end)
end

rowset_action('backups', {
	name = 'make_backup_full', label = 'Make backup full', reload = true,
	fn = function(_, pks)
		checkarg(#pks == 1, S('select_one_backup', 'select one backup'))
		make_backup_full(pks[1][1])
	end,
})

local function backup(db_file, app_db, mode, base_timestamp)
	assertf(not mode or mode == 'full' or mode == 'incremental',
		'expected full or incremental backup mode')
	if base_timestamp then
		assertf(mode == 'incremental', 'only incremental backups take a base')
		assertf(base_timestamp:match(backup_timestamp),
			'expected base backup timestamp (yyyy-mm-dd-hh-mm-ss)')
	end
	require'mdbx_backup'
	return with_owner(function()
		local dir = varpath'backups'
		mkdir(dir, true)
		local lock = lock_backups(dir)

		local find_full = mode ~= 'full' and not base_timestamp
		local last, latest_full = latest_backup(dir, find_full)
		local base
		if mode ~= 'full' then
			base_timestamp = base_timestamp or latest_full
			assertf(base_timestamp or mode ~= 'incremental', 'no full backup found')
			if base_timestamp then
				local base_dir = indir(dir, base_timestamp)
				base = indir(base_dir, 'db.mdbx')
				assertf(exists(base_dir, 'dir', false) and exists(base, 'file', false),
					'full backup not found: %s', base_timestamp)
			end
		end
		local dest = indir(dir, os.date('!%Y-%m-%d-%H-%M-%S'))
		assertf(not exists(dest, nil, false), 'backup already exists: %s', dest)
		local stage = make_stage(lock, dest..'~'..getpid(), 'backup')

		local db = app_db
		if not db then
			local err
			db, err = mdbx_open(db_file(), {readonly = true})
			assertf(db, 'cannot open database: %s', err)
		end
		if base then
			local stage_base = indir(stage, 'db.base.mdbx')
			hardlink(stage_base, base)
			db:backup(indir(stage, 'db.delta'), stage_base)
			symlink(indir(stage, 'base'), '../'..base_timestamp)
		else
			db:backup(indir(stage, 'db.mdbx'))
		end

		local uploads = varpath'uploads'
		local stage_uploads = indir(stage, 'uploads')
		local link_dest = last and '--link-dest='..abspath(indir(dir, last, 'uploads'))
		mkdir(stage_uploads)
		if exists(uploads) then copy_uploads(uploads, stage_uploads, link_dest) end
		rename(stage, dest, false)
		return dest
	end)
end

local function restore(db_file, app_db, timestamp)
	assertf(timestamp and (timestamp == 'latest' or timestamp:match(backup_timestamp)),
		'expected latest or a backup timestamp (yyyy-mm-dd-hh-mm-ss)')
	assertf(not app_db, 'stop the app before restoring')
	require'mdbx_backup'
	with_owner(function()
		local dir = varpath'backups'
		assertf(timestamp ~= 'latest' or exists(dir, 'dir'), 'no backups found')
		local lock = lock_backups(dir)
		if timestamp == 'latest' then
			timestamp = assertf(latest_backup(dir), 'no backups found')
		end
		local src = indir(dir, timestamp)
		local src_uploads = indir(src, 'uploads')
		check_exists(src_uploads, 'dir', false)

		local file = db_file()
		local stage = file..'~restore-'..getpid()
		mkdirs(file)
		make_stage(lock, stage, 'restore')
		local stage_db = indir(stage, 'db.mdbx')
		local full = indir(src, 'db.mdbx')
		if exists(full, 'file', false) then
			mdbx_restore(full, stage_db)
		else
			mdbx_restore(indir(src, 'db.delta'), stage_db, indir(src, 'db.base.mdbx'))
		end
		chmod(stage_db, file_attr(file, 'perms') or '0660')

		copy_uploads(src_uploads, varpath'uploads', '--delete')
		rmfile(file..'.changes')
		rename(stage_db, file, false)
	end)
end

local function try_upload_backup(timestamp, machine)
	assertf(timestamp and timestamp:match(backup_timestamp),
		'expected backup timestamp (yyyy-mm-dd-hh-mm-ss)')
	return with_owner(function()
		local dir = varpath'backups'
		lock_backups(dir)
		local path = indir(dir, timestamp)
		check_exists(path, 'dir', false)
		local ssh = 'ssh -F '..abspath(varpath'mm_backup/ssh_config')
		local ok, err_s, code = try_rsync{'rsync', '-rltz', '-e', ssh,
			'--exclude=/'..uploaded_to_file, '--exclude=/'..uploaded_to_file..'~*',
			'--', abspath(path)..'/', machine..':'..timestamp..'/'}
		if ok then
			local file = indir(path, uploaded_to_file)
			local uploaded_to = load(file) or ''
			for uploaded_machine in words(uploaded_to) do
				if uploaded_machine == machine then return true end
			end
			local prefix = uploaded_to ~= '' and uploaded_to..' ' or ''
			save(file, prefix..machine)
			return true
		end
		--the backup machine refuses backups that it already has.
		if err_s:has'MM_BACKUP_EXISTS' then return false end
		return nil, _('rsync failed (%s): %s', code, err_s)
	end)
end

local function upload_backup(timestamp, machines)
	local failed = false
	for machine in words(machines) do
		local ok, err = try_upload_backup(timestamp, machine)
		if err then failed = true end
		say('%s %s %s', timestamp, machine,
			ok and 'uploaded' or ok == false and 'already uploaded' or err)
	end
	return failed
end

rowset_action('backups', {
	name = 'upload_backup', label = 'Upload backup', reload = true,
	fn = function(_, pks)
		checkarg(#pks > 0, S('select_backups_to_upload', 'select backups to upload'))
		local machines = checkarg(config'backup_machines',
			S('no_backup_machines_configured', 'no backup machines configured'))
		local failed = false
		for _, pk in ipairs(pks) do
			if upload_backup(pk[1], machines) then failed = true end
		end
		return upload_notification(failed)
	end,
})

function backup_and_upload(mode, base_timestamp)
	local path = app:backup(mode, base_timestamp)
	local machines = config'backup_machines'
	local failed = machines and upload_backup(basename(path), machines)
	return path, failed
end

cmd('backup [full|incremental [BASE_TIMESTAMP]]',
	'Back up the database and uploads, then send the backup to the backup machines',
	function(_, mode, base_timestamp)
		local path = backup_and_upload(mode, base_timestamp)
		say('%s', path)
	end)

cmd('make-backup-full TIMESTAMP', 'Convert an incremental backup to a full backup',
	function(_, timestamp)
		make_backup_full(timestamp)
	end)

cmd('restore [TIMESTAMP|latest]', 'List backups or restore with the app stopped',
	function(_, timestamp)
		if timestamp then
			app:restore(timestamp)
		else
			local names = {}
			for name in backup_dirs(varpath'backups') do add(names, name) end
			if #names == 0 then
				say'No backups found.'
			else
				sort(names, function(a, b) return a > b end)
				for _, name in ipairs(names) do say('%s', name) end
			end
		end
	end)

cmd('upload-backup TIMESTAMP|all', 'Upload one or all backups to the backup machines',
	function(_, timestamp)
		local machines = assertf(config'backup_machines', 'no backup machines configured')
		local names = {timestamp}
		if timestamp == 'all' then
			names = {}
			for name in backup_dirs(varpath'backups') do add(names, name) end
			sort(names)
		end
		for _, name in ipairs(names) do
			upload_backup(name, machines)
		end
	end)

return {backup = backup, restore = restore}
