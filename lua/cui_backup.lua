
--cui_backup: MDBX and upload backups for cui_app.
--Written by Cosmin Apreutesei. Public Domain.

require'mdbx_schema' --mdbx_files_dir(), mdbx_copy_files(), db:lock_files()

local backup_timestamp = '^%d%d%d%d%-%d%d%-%d%d%-%d%d%-%d%d%-%d%d$'
local backup_timestamp_format = '!%Y-%m-%d-%H-%M-%S'
local uploaded_to_file = 'uploaded_to'
local encrypted_dir = '.encrypted'
local lock_backups
local upload_created_backup

local function backup_dirs(dir, before)
	local next_dir, dirs = try_ls(dir)
	return function()
		for name, d in next_dir, dirs do
			if name:match(backup_timestamp) and (not before or name < before)
				and d:is('dir', false)
			then
				return name, d
			end
		end
	end
end

local function latest_backup(dir, find_full, before)
	local latest, latest_full
	for name, d in backup_dirs(dir, before) do
		if not latest or name > latest then latest = name end
		if find_full and (not latest_full or name > latest_full)
			and not exists(indir(d:path(), 'files', 'db.delta'), 'file', false)
		then
			latest_full = name
		end
	end
	return latest, latest_full
end

local function base_backup_name(files)
	local path = indir(files, 'base')
	return load(path)
end

local function backup_time(timestamp)
	if timestamp then
		return time(true, timestamp:match('(%d+)-(%d+)-(%d+)-(%d+)-(%d+)-(%d+)'))
	end
end

local function delete_backup(path)
	local stage = path..'~delete'
	if exists(path, 'dir', false) then
		rename(path, stage, false)
	end
	rm_rf(stage)
end

local function delete_backup_timestamp(timestamp)
	assertf(timestamp and timestamp:match(backup_timestamp),
		'expected backup timestamp (yyyy-mm-dd-hh-mm-ss)')
	with_owner(function()
		local dir = varpath'backups'
		lock_backups(dir)
		delete_backup(indir(dir, timestamp))
	end)
end

virtual_rowset('backups', function(rs)
	rs.label = 'Backups'
	rs.allow = 'dev'
	rs.pk = 'backup_name'
	rs.parent_col = 'parent'
	rs.fields = {
		{name = 'backup_name', label = 'Backup name', readonly = true},
		{
			name = 'backup_time', label = 'Backup time', type = 'datetime',
			precision = 's', readonly = true,
		},
		{name = 'mdbx_base_size', label = 'MDBX base file size', type = 'filesize'},
		{name = 'mdbx_delta_size', label = 'MDBX delta file size', type = 'filesize'},
		{
			name = 'db_compressed_size', label = 'DB compressed upload size',
			type = 'filesize',
		},
		{
			name = 'db_delta_compressed_size', label = 'DB delta compressed upload size',
			type = 'filesize',
		},
		{name = 'uploads_size', label = 'DB files size', type = 'filesize'},
		{name = 'uploaded_to', label = 'Uploaded to'},
		{name = 'parent', label = 'Base backup'},
		{name = 'app_commit', label = 'App commit', readonly = true},
		{name = 'app_version', label = 'App version', readonly = true},
	}

	function rs:load_rows(res)
		local rows = {}
		for name, d in backup_dirs(varpath'backups') do
			local path = d:path()
			local files = indir(path, 'files')
			local base_size = file_attr(indir(files, 'db.mdbx'), 'size')
			if not base_size then goto continue end
			local delta_size = file_attr(indir(files, 'db.delta'), 'size') or 0
			local encrypted = indir(path, encrypted_dir, 'files')
			local compressed_size = file_attr(indir(encrypted, 'db.mdbx.zst'), 'size')
			local delta_compressed_size = file_attr(indir(encrypted, 'db.delta.zst'), 'size')
			local db_files_size = 0
			for sc in scandir(mdbx_files_dir(indir(files, 'db.mdbx'))) do
				if sc:is('file', false) then
					db_files_size = db_files_size + (sc:size() or 0)
				end
			end
			local uploaded_to = load(indir(path, uploaded_to_file))
			local parent = base_backup_name(files) or null
			local app_commit = load(indir(files, 'app_commit')) or null
			local app_version = load(indir(files, 'app_version')) or null
			add(rows, {name, backup_time(name), base_size, delta_size,
				compressed_size or null, delta_compressed_size or null, db_files_size,
				uploaded_to or null, parent, app_commit, app_version})
			::continue::
		end
		res.rows = sort(rows, function(a, b) return a[1] > b[1] end)
	end

	function rs:delete_row(vals)
		local timestamp = vals['backup_name:old']
		check_for('row', self, 'delete',
			timestamp and timestamp ~= null and timestamp:match(backup_timestamp),
			S('invalid_backup_timestamp', 'invalid backup timestamp'))
		delete_backup_timestamp(timestamp)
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
	name = 'backup', label = 'Backup', reload = true, accept_rows = 0,
	fn = function()
		local failed = upload_created_backup(app:backup())
		return upload_notification(failed)
	end,
})

local function try_backup_command(args)
	local p, err = try_exec{cmd = args, stderr = true, autokill = true}
	if not p then return nil, tostring(err) end
	local err_s = pbuffer{f = p.stderr}:readall():tostring()
	local code, err = p:wait()
	p:forget()
	if code ~= 0 then return false, err_s, code or err end
	return true
end

function lock_backups(dir)
	local lock = must_open(dir)
	assertf(lock:lock('w', true), 'another backup or restore is running')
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
		local files = indir(path, 'files')
		local full = indir(files, 'db.mdbx')
		local delta = indir(files, 'db.delta')
		if exists(delta, 'file', false) then
			local stage = make_stage(lock, indir(path, 'db.mdbx~full-'..getpid()), 'backup')
			local stage_db = indir(stage, 'db.mdbx')
			mdbx_restore(delta, stage_db, full)
			rename(stage_db, full, false)
		end
		rmfile(delta)
		rmfile(indir(files, 'base'))
		rm_rf(indir(path, encrypted_dir))
	end)
end

rowset_action('backups', {
	name = 'make_backup_full', label = 'Make backup full', reload = true,
	accept_rows = 1,
	fn = function(_, pks)
		make_backup_full(pks[1][1])
	end,
})

rowset_action('backups', {
	name = 'delete_backup', label = 'Delete backup', reload = true,
	fn = function(_, pks)
		for _, pk in ipairs(pks) do
			delete_backup_timestamp(pk[1])
		end
	end,
})

local function backup_disk_usage(dir)
	local s = wait_exec{'du', '-sk', '--', dir}
	return tonumber(s:match'^%d+')
end

local function clean_old_backups(dir)
	local quota = config'backup_quota_gb'
	if not quota then return end
	local quota_kb = quota * 1024^2
	if backup_disk_usage(dir) <= quota_kb then return end

	local days = config('backup_min_retention_days', 7)
	local min_ts = date(backup_timestamp_format, floor(time()) - days * 86400)
	local names = sort(collect(backup_dirs(dir, min_ts)))
	for _, name in ipairs(names) do
		delete_backup(indir(dir, name))
		if backup_disk_usage(dir) <= quota_kb then return end
	end
	error'Backup quota exceeded.'
end

local function git_commit(dir)
	local s, _, code = try_wait_exec{'git', '-C', dir, 'rev-parse', '--verify', 'HEAD'}
	if code == 0 then return trim(s) end
end

local function read_txn_id(db) --txn id of the last committed write, as text
	return fmt('%d', db:atomic('any', db.txn_id, db))
end

local function backup(db_file, app_db, mode, base_timestamp, inc_count, if_changed)
	assertf(not mode or mode == 'auto' or mode == 'full' or mode == 'incremental',
		'expected auto, full or incremental backup mode')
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
		clean_old_backups(dir)
		local find_full = mode ~= 'full' and not base_timestamp
		local last, latest_full = latest_backup(dir, find_full)
		local base
		if mode ~= 'full' then
			base_timestamp = base_timestamp or latest_full
			assertf(base_timestamp or mode ~= 'incremental', 'no full backup found')
			if base_timestamp then
				local base_dir = indir(dir, base_timestamp)
				base = indir(base_dir, 'files', 'db.mdbx')
				assertf(exists(base, 'file', false)
					and not exists(indir(base_dir, 'files', 'db.delta'), 'file', false),
					'full backup not found: %s', base_timestamp)
			end
		end
		local dest = indir(dir, date(backup_timestamp_format))
		assertf(not exists(dest, nil, false), 'backup already exists: %s', dest)
		local stage = make_stage(lock, dest..'~'..getpid(), 'backup')
		local files = indir(stage, 'files')
		mkdir(files)

		local db = app_db
		if not db then
			local err
			db, err = mdbx_open(db_file(), {readonly = true})
			assertf(db, 'cannot open database: %s', err)
		end

		--the txn id is read before the copy: a write during the copy can only make
		--it older than the copied data.
		local txn_id = read_txn_id(db)
		local app_commit = git_commit(scriptdir())
		local db_backup_file = db_file()..'.backup' --"TIMESTAMP TXN_ID" the db equals
		local s = if_changed and load(db_backup_file)
		if s then
			local timestamp, timestamp_txn_id = s:match'^(%S+) (%d+)$'
			local path = indir(dir, timestamp)
			if timestamp_txn_id == txn_id
				and exists(path, 'dir', false)
				and load(indir(path, 'files', 'app_commit')) == app_commit
			then
				return path, nil, true
			end
		end

		--hold the lock until both the database and its files have been copied.
		local dir_file = db:lock_files()
		local stage_base = indir(files, 'db.mdbx')
		if base then
			local delta = indir(files, 'db.delta')
			hardlink(stage_base, base)
			db:backup(delta, stage_base)
			local limit = file_attr(stage_base, 'size') / (inc_count or 10)
			if file_attr(delta, 'size') > limit then
				rmfile(delta)
				rmfile(stage_base)
				base = nil
			else
				save(indir(files, 'base'), base_timestamp)
			end
		end
		if not base then db:backup(stage_base) end

		mdbx_copy_files(db.file, stage_base, last and indir(dir, last, 'files', 'db.mdbx'))
		dir_file:close()
		local app_version = config'version'
		if app_commit then save(indir(files, 'app_commit'), app_commit) end
		if app_version then save(indir(files, 'app_version'), app_version) end
		rename(stage, dest, false)
		wait_exec{'sync', '-f', '--', dest}
		save(db_backup_file, fmt('%s %s', basename(dest), txn_id))
		return dest, not base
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
		local src = indir(dir, timestamp, 'files')
		local full = indir(src, 'db.mdbx')
		check_exists(mdbx_files_dir(full), 'dir', false)

		local file = db_file()
		local stage_suffix = '~restore-'..getpid()
		local stage = file..stage_suffix
		mkdirs(file)
		make_stage(lock, stage, 'restore')
		local stage_db = indir(stage, 'db.mdbx')
		local delta = indir(src, 'db.delta')
		if exists(delta, 'file', false) then
			mdbx_restore(delta, stage_db, full)
		else
			mdbx_restore(full, stage_db)
		end
		chmod(stage_db, file_attr(file, 'perms') or '0660')

		local files_dir = mdbx_files_dir(file)
		local stage_dir = mdbx_copy_files(full, stage_db)
		local old_dir = files_dir..stage_suffix..'~old'
		if exists(files_dir, nil, false) then rename(files_dir, old_dir, false) end
		rename(stage_dir, files_dir, false)
		rmfile(file..'.changes')
		rmfile(file..'.backup')
		rename(stage_db, file, false)
		rm_rf(old_dir)

		--the restored db starts a new history: record that it equals this backup.
		local db = assert(mdbx_open(file, {readonly = true}))
		save(file..'.backup', fmt('%s %s', timestamp, read_txn_id(db)))
		db:close()
	end)
end

local function encrypted_files(path, key)
	local cache = indir(path, encrypted_dir)
	if load(indir(cache, 'key')) == key then
		return indir(cache, 'files')
	end
end

local function prev_encrypted_file(sc, prev_src, prev_files, rel, encrypted_rel)
	local prev_file = indir(prev_src, rel)
	if file_attr(prev_file, 'inode', false) == sc:attr('inode', false)
		and file_attr(prev_file, 'dev', false) == sc:attr('dev', false)
	then
		local encrypted_file = indir(prev_files, encrypted_rel)
		if exists(encrypted_file, 'file', false) then return encrypted_file end
	end
end

local function try_encrypt_backup(lock, path, src, key)
	local cache = indir(path, encrypted_dir)
	local cached_files = encrypted_files(path, key)
	if cached_files and exists(indir(cached_files, 'db.mdbx.zst'), 'file', false) then
		return cached_files
	end
	local stage = make_stage(lock, path..'~encrypt-'..getpid(), 'encryption')
	local files = indir(stage, 'files')
	mkdir(files, false, '0700', false)
	local dir = dirname(path)
	local prev = latest_backup(dir, false, basename(path))
	local prev_path = prev and indir(dir, prev)
	local prev_files = prev_path and encrypted_files(prev_path, key)
	local prev_src = prev_files and indir(prev_path, 'files')
	for sc in scandir(src) do
		local rel = sc:relpath()
		local dst = indir(files, rel)
		if sc:is('file', false) then
			local compress = rel == 'db.mdbx' or rel == 'db.delta'
			local encrypted_rel = compress and rel..'.zst' or rel
			if compress then dst = dst..'.zst' end
			local encrypted_file = prev_src
				and prev_encrypted_file(sc, prev_src, prev_files, rel, encrypted_rel)
			if encrypted_file then
				hardlink(dst, encrypted_file, false)
			else
				local src_file, dst_file = abspath(sc:path()), abspath(dst)
				local ok, err
				if compress then
					ok, err = try_backup_command{'bash', '-o', 'pipefail', '-c',
						'zstd -q -1 -T1 -c -- "$1" | age -r "$2" -o "$3"',
						'bash', src_file, key, dst_file}
				else
					ok, err = try_backup_command{'age', '-r', key, '-o', dst_file, src_file}
				end
				if not ok then return nil, err end
				--a file is not sent if its size and mtime (in whole seconds) match the
				--previous backup's file, so the encrypted file gets the original's mtime.
				assert(set_file_attr(dst, {mtime = sc:attr('mtime', false)}, false))
			end
		elseif sc:is('dir', false) then
			mkdir(dst, false, '0700', false)
		elseif sc:is('symlink', false) then
			symlink(dst, readlink(sc:path(), 'raw'), false, false)
		end
	end
	save(indir(stage, 'key'), key)
	rm_rf(cache)
	rename(stage, cache, false)
	return indir(cache, 'files')
end

local function add_uploaded_to(path, machine)
	local file = indir(path, uploaded_to_file)
	local uploaded_to0 = load(file) or ''
	local machines = collect(words(uploaded_to0))
	if not indexof(machine, machines) then add(machines, machine) end
	local uploaded_to = cat(sort(machines), ' ')
	if uploaded_to ~= uploaded_to0 then save(file, uploaded_to) end
end

local function try_upload_backup(path, src, machine)
	local ssh = 'ssh -F '..abspath(varpath'mm_backup/ssh_config')
	local args = {'rsync', '-rltz', '-e', ssh,
		'--', abspath(src)..'/', machine..':'..basename(path)..'/'}
	local ok, err_s, code = try_backup_command(args)
	--the backup machine refuses backups that it already has.
	if not ok and not err_s:has'MM_BACKUP_EXISTS' then
		return nil, _('rsync failed (%s): %s', code, err_s)
	end
	add_uploaded_to(path, machine)
	return ok or false
end

local function try_restic(repo, args, dir)
	local function repo_config(k)
		return config(_('backup_restic_%s_%s', repo, k))
	end
	local deploy = config'deploy'
	if not deploy then return nil, 'restic backups need the deploy config' end
	local proc_env = update(env(), {
		RESTIC_REPOSITORY = repo_config'repo'..'/'..deploy,
		RESTIC_PASSWORD = repo_config'password',
		AWS_ACCESS_KEY_ID = repo_config'key_id',
		AWS_SECRET_ACCESS_KEY = repo_config'key',
	})
	insert(args, 2, '--cache-dir='..abspath(varpath'restic-cache'))
	local stdout, stderr, code = try_wait_exec(args, proc_env, dir)
	if not stdout then return nil, stderr end
	if code ~= 0 then return nil, _('restic failed (%s): %s', code, stderr) end
	return stdout
end

local function try_upload_backup_restic(path, src, repo)
	local timestamp = basename(path)
	local s, err = try_restic(repo, {'restic', 'snapshots', '--json'})
	if not s then return nil, err end
	local snapshots = json_decode(s)
	for _, snapshot in ipairs(snapshots) do
		if snapshot.tags and indexof(timestamp, snapshot.tags) then
			add_uploaded_to(path, repo)
			return false
		end
	end
	--each backup has its own dir, so restic finds no parent by path, and
	--hardlinked files have a new ctime, so restic would re-read them all.
	local args = {'restic', 'backup', '--tag', timestamp, '--ignore-ctime', '.'}
	local parent = snapshots[#snapshots]
	if parent then insert(args, 3, '--parent='..parent.id) end
	local ok, err = try_restic(repo, args, src)
	if not ok then return nil, err end
	add_uploaded_to(path, repo)
	return true
end

local function upload_backup(timestamp)
	assertf(timestamp and timestamp:match(backup_timestamp),
		'expected backup timestamp (yyyy-mm-dd-hh-mm-ss)')
	return with_owner(function()
		local dir = varpath'backups'
		local lock = lock_backups(dir)
		local path = indir(dir, timestamp)
		check_exists(path, 'dir', false)
		local key = config'backup_encrypt_key'
		local src = indir(path, 'files')
		if key then
			local err
			src, err = try_encrypt_backup(lock, path, src, key)
			if not src then
				say('%s: backup encryption failed: %s', timestamp, err)
				return true
			end
		end
		local failed = false
		local function upload_to(target, try_upload)
			local ok, err = try_upload(path, src, target)
			if err then failed = true end
			say('%s %s %s', timestamp, target,
				ok and 'uploaded' or ok == false and 'already uploaded' or err)
		end
		for machine in words(config('backup_machines', '')) do
			upload_to(machine, try_upload_backup)
		end
		for repo in words(config('backup_restic_repos', '')) do
			upload_to(repo, try_upload_backup_restic)
		end
		return failed
	end)
end

rowset_action('backups', {
	name = 'upload_backup', label = 'Upload backup', reload = true,
	fn = function(_, pks)
		checkarg(config'backup_machines' or config'backup_restic_repos',
			S('no_backup_targets_configured', 'no backup machines or repos configured'))
		local failed = false
		for _, pk in ipairs(pks) do
			if upload_backup(pk[1]) then failed = true end
		end
		return upload_notification(failed)
	end,
})

function upload_created_backup(path)
	if config'backup_machines' or config'backup_restic_repos' then
		return upload_backup(basename(path))
	end
end

local function start_timer(db_file, app_db)
	if config'app_instance' ~= 1 then return end
	local fh = config'backup_interval_full_hours'
	local ih = config'backup_interval_incremental_hours'
	if not fh and not ih then return end
	local full_s = fh and fh * 3600 or 1/0
	local inc_s = ih and ih * 3600 or full_s
	assertf(full_s > 0 and inc_s > 0, 'backup intervals must be positive')

	local function loop()
		local last, last_full = latest_backup(varpath'backups', true)
		local last_full_time = backup_time(last_full)
		local next_backup_due = last and backup_time(last) + inc_s or time()
		while true do
			wait(max(0, next_backup_due - time()))
			local now = time()
			local full_at = last_full_time and last_full_time + full_s
			local full = not ih or not full_at or full_at < now
			local n = fh and not full and max(1, ceil((full_at - now) / inc_s)) or nil
			local ok, path, is_full, is_reused = pcall(backup, db_file, app_db,
				full and 'full' or nil, nil, n, true)
			next_backup_due = ceil(time() + inc_s)
			if ok then
				if not is_reused then
					local uploaded, ret = pcall(upload_created_backup, path)
					if not uploaded and ret == CANCEL then return end
					if not uploaded then
						log('ERROR', 'backup', 'upload', '%s', ret)
					elseif ret then
						log('ERROR', 'backup', 'upload', 'backup upload failed: %s', path)
					end
				end
				if is_full then last_full_time = time() end
			else
				if path == CANCEL then return end
				log('ERROR', 'backup', 'run', '%s', path)
			end
		end
	end
	resume(thread(loop, 'scheduled backup'))
end

local function list_backups()
	local dir = varpath'backups'
	local names = sort(collect(backup_dirs(dir)))
	if #names == 0 then return say'No backups found.' end
	for _, name in ipairs(names) do
		local path = indir(dir, name)
		local uploaded_to = load(indir(path, uploaded_to_file))
		say('%s %s %s', name, base_backup_name(indir(path, 'files')) or '-',
			uploaded_to or '-')
	end
end

cmd('backup-ls', 'List backups and upload destinations', list_backups)

local backup_usage =
	'backup full|incremental|auto [BASE_TIMESTAMP] [--no-upload] [--if-changed]'
cmd(backup_usage, 'Back up the database and uploads and send the backup',
	function(opt, mode, base_timestamp)
		if not mode then return say('Usage: %s', backup_usage) end
		local path = app:backup(mode, base_timestamp, opt['if-changed'])
		if opt.upload ~= false then upload_created_backup(path) end
		say('%s', path)
	end)

cmd('backup-make-full TIMESTAMP', 'Convert an incremental backup to a full backup',
	function(_, timestamp)
		make_backup_full(timestamp)
	end)

cmd('restore TIMESTAMP|latest', 'Restore a backup with the app stopped',
	function(_, timestamp)
		app:restore(timestamp)
	end)

local backup_upload_usage = 'backup-upload TIMESTAMP|all'
cmd(backup_upload_usage, 'Upload backups',
	function(_, timestamp)
		if not timestamp then return say('Usage: %s', backup_upload_usage) end
		assertf(config'backup_machines' or config'backup_restic_repos',
			'no backup machines or repos configured')
		local names = timestamp == 'all'
			and sort(collect(backup_dirs(varpath'backups'))) or {timestamp}
		for _, name in ipairs(names) do upload_backup(name) end
	end)

return {backup = backup, restore = restore, start_timer = start_timer}
