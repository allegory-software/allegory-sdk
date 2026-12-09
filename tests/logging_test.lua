require'glue'
require'logging'
require'sock'
require'fs'
require'pbuffer'

local test = setmetatable({}, {__newindex = function(t, k, v)
	rawset(t, k, v); rawset(t, #t+1, k)
end})

local _terr
local function checked_run(f)
	_terr = nil
	run(function(...)
		local ok, err = pcall(f, ...)
		if not ok then
			_terr = _terr and (_terr..'\n'..tostring(err)) or tostring(err)
		end
	end)
	if _terr then error(_terr, 2) end
end

local PORT = 11999

local function connect_raw_logging_client(server, port)
	local connected = wait_job()
	local client
	function server:onvar(c, e)
		if e.k == 'raw-client' then
			client = c
			runafter(0, function() connected:try_resume() end)
		end
	end
	local peer = connect('127.0.0.1', port)
	local wb = pbuffer{f = peer}
	wb:put_value{event = 'set', k = 'raw-client', v = true}:flush()
	connected:wait(2)
	assert(client)
	return peer, client
end

-- Client/server -------------------------------------------------------------

function test.client_server_log()
	checked_run(function()
		local server = logging.new()
		server.quiet = true
		local got, done = nil, wait_job()
		function server:onlog(client, e)
			got = e
			runafter(0, function() done:resume() end)
		end
		server:listen('127.0.0.1', PORT)

		local client = logging.new()
		client.quiet = true
		client.deploy = 'depl-x'
		client:toserver('127.0.0.1', PORT)
		client.log('warn', 'mod', 'ev', 'hello %s', 'world')

		done:wait(2)
		assert(got, 'no log received')
		assert(got.severity == 'warn', tostring(got.severity))
		assert(got.module == 'mod')
		assert(got.event == 'ev')
		assert(got.message:find('hello world'), got.message)
		assert(got.deploy == 'depl-x')

		client:toserver_stop()
		server:listen_stop()
	end)
end

function test.client_server_var()
	checked_run(function()
		local server = logging.new()
		server.quiet = true
		local done = wait_job()
		local server_client
		function server:onvar(client, e)
			if e.k == 'mykey' then
				server_client = client
				runafter(0, function() done:try_resume() end)
			end
		end
		server:listen('127.0.0.1', PORT)

		local client = logging.new()
		client.quiet = true
		client:toserver('127.0.0.1', PORT)
		client.logvar('mykey', 'myval')

		done:wait(2)
		assert(server_client.vars.mykey == 'myval')

		client:toserver_stop()
		server:listen_stop()
	end)
end

function test.server_rpc_to_client()
	checked_run(function()
		local server = logging.new()
		server.quiet = true
		local connected = wait_job()
		local server_client
		function server:onvar(client, e)
			server_client = client
			runafter(0, function() connected:try_resume() end)
		end
		server:listen('127.0.0.1', PORT)

		local client = logging.new()
		client.quiet = true
		local rpc_done = wait_job()
		logging.rpc.set_test = function(self, v)
			self.test_val = v
			runafter(0, function() rpc_done:resume() end)
		end
		client:toserver('127.0.0.1', PORT)

		connected:wait(2) --wait until a client is registered
		server:rpc_call(server_client, 'set_test', 42)

		rpc_done:wait(2)
		assert(client.test_val == 42)

		logging.rpc.set_test = nil
		client:toserver_stop()
		server:listen_stop()
	end)
end

function test.server_rpc_send_timeout_closes_client()
	checked_run(function()
		local server = logging.new()
		server.quiet = true
		server:listen('127.0.0.1', PORT)

		local peer, ctcp = connect_raw_logging_client(server, PORT)
		ctcp:setopt('so_sndbuf', 4096)
		ctcp:settimeout(.05, 'w')

		server:rpc_call(ctcp, 'probe', ('x'):rep(8 * 1024^2))
		wait(.2)

		local closed = ctcp:closed()
		server:listen_stop()
		peer:try_close()

		assert(closed, 'client TCP remains open after RPC send timeout')
	end)
end

function test.server_rpc_call_does_not_block_when_queue_is_full()
	checked_run(function()
		local server = logging.new()
		server.quiet = true
		server:listen('127.0.0.1', PORT)

		local peer, client = connect_raw_logging_client(server, PORT)
		client:setopt('so_sndbuf', 4096)
		server:rpc_call(client, 'probe', ('x'):rep(8 * 1024^2))
		server:rpc_call(client, 'queued')

		local ok, err = server:rpc_call(client, 'full')
		assert(not ok and err == 'full')

		peer:close()
		wait(.05)
		server:listen_stop()
	end)
end

function test.client_reconnects_after_idle_disconnect()
	checked_run(function()
		local server = logging.new()
		server.quiet = true
		local connected = wait_job()
		local latest_client
		function server:onvar(client, e)
			if e.k == 'probe' then
				latest_client = client
				runafter(0, function() connected:try_resume() end)
			end
		end
		server:listen('127.0.0.1', PORT)

		local client = logging.new()
		client.quiet = true
		client.logvar('probe', true)
		client:toserver('127.0.0.1', PORT, nil, .05)

		connected:wait(2)
		local old_tcp = latest_client
		old_tcp:close()
		connected:wait(2)

		assert(latest_client ~= old_tcp)

		client:toserver_stop()
		server:listen_stop()
	end)
end

-- File logging --------------------------------------------------------------

local function tmp_logfile()
	return '/tmp/logging_test_'..os.time()..'_'..math.random(1, 999999)..'.log'
end

function test.tofile_writes()
	checked_run(function()
		local logfile = tmp_logfile()
		local l = logging.new()
		l.quiet = true
		l:tofile(logfile)
		l.log('warn', 'm', 'e', 'hello-disk')
		l:tofile_stop()
		local f = io.open(logfile, 'r')
		assert(f, 'logfile not created')
		local s = f:read('*a')
		f:close()
		os.remove(logfile)
		assert(s:find('hello-disk', 1, true), s)
	end)
end

function test.tofile_rotates()
		checked_run(function()
			local logfile = tmp_logfile()
			local logfile0 = logfile:gsub('(%.[^%.]+)$', '0%1')
			if logfile0 == logfile then logfile0 = logfile..'0' end
			local l = logging.new()
		l.quiet = true
		l:tofile(logfile, 200) --rotate when size > 100
		for i = 1, 10 do
			l.log('warn', 'm', 'e', 'msg-%d-padding-padding', i)
		end
		l:tofile_stop()
		local f = io.open(logfile0, 'r')
		assert(f, 'rotated file not created')
		f:close()
		os.remove(logfile)
		os.remove(logfile0)
	end)
end

--two loggers stand in for two processes: each has its own open file and lock.
--the second one logs rarely, so it never fills a file by itself.
function test.tofile_rotates_shared_file()
	checked_run(function()
		local logfile = tmp_logfile()
		local logfile0 = logfile:gsub('(%.[^%.]+)$', '0%1')
		local l1 = logging.new()
		local l2 = logging.new()
		l1.quiet = true
		l2.quiet = true
		l1:tofile(logfile, 2000) --a line is ~52 bytes
		l2:tofile(logfile, 2000)
		for round = 1, 20 do
			for i = 1, 5 do
				l1.log('warn', 'm', 'e', 'a-%d-%d', round, i)
			end
			l2.log('warn', 'm', 'e', 'b-%d-1', round)
			wait(.25)
		end
		l1:tofile_stop()
		l2:tofile_stop()
		local s0 = load(logfile0)
		local s1 = load(logfile)
		local s = s0..s1
		os.remove(logfile)
		os.remove(logfile0)
		--each file stays within half of max_size plus one round.
		assert(#s0 <= 1000 + 312, 'logfile0 too large: '..#s0)
		assert(#s1 <= 1000 + 312, 'logfile too large: '..#s1)
		--rotation drops only the oldest lines: the kept rounds end at the
		--last round and have no gaps.
		for _, name in ipairs{'a', 'b'} do
			local round = 20
			while s:find(name..'-'..round..'-1\n', 1, true) do
				round = round - 1
			end
			assert(round < 19, 'last rounds lost: '..name)
			for r = round, 1, -1 do
				local line = name..'-'..r..'-1\n'
				assert(not s:find(line, 1, true), line..' kept after a gap')
			end
		end
	end)
end

-- Db logging ----------------------------------------------------------------

--uses the global logging: mdbx logs its notes there.
function test.todb_saves_and_trims()
	require'mdbx_schema'
	checked_run(function()
		local file = tmp_logfile()..'.mdbx'
		local sc = mdbx_schema()
		sc:import'schema_mdbx'
		sc:import(function()
			tables.log = {
				id       , idpk,
				time     , time_ms,
				env      , str,
				severity , str,
				module   , str,
				event    , str,
				thread   , str,
				message  , text,
			}
		end)
		local db = mdbx_open(file, {quiet = true})
		db.schema = sc
		db:sync_schema()
		local quiet0, verbose0 = logging.quiet, logging.verbose
		logging.quiet = true
		logging.verbose = true
		local max_size = 64 * 1024
		logging:todb(db, 'log', max_size)
		for i = 1, 500 do
			log('note', 'm', 'e', 'msg-%d-%s', i, ('x'):rep(300))
		end
		log('', 'm', 'e', 'debug-line')
		wait(.5)
		local function count()
			return db:atomic('r', db.table_entries, db, 'log')
		end
		local n1 = count()
		wait(.5)
		local n2 = count()
		logging:todb_stop()
		logging.quiet, logging.verbose = quiet0, verbose0
		assert(n1 > 0 and n1 < 500, n1)
		assert(n1 == n2, 'insert notes were saved: '..n1..' -> '..n2)
		db:atomic('r', function()
			local stat = db:table_stat'log'
			local size = tonumber(stat.branch_pages + stat.leaf_pages
				+ stat.overflow_pages) * stat.psize
			assert(size <= max_size, size)
			local last_msg
			for _, id, msg in db:each('log', 'message') do
				last_msg = msg
			end
			assert(last_msg:find('^msg%-500%-'), last_msg)
		end)
		db:close()
		os.remove(file)
		os.remove(file..'.changes')
		os.remove(file..'-lck')
	end)
end

-- Utilities -----------------------------------------------------------------

function test.logarg_formats()
	assert(logarg(nil) == 'nil')
	assert(logarg(true) == 'Y')
	assert(logarg(false) == 'N')
	assert(logarg(42) == 42)
	assert(logarg('plain') == 'plain')
	--binary string becomes hex block
	local s = logarg('\1\2\3')
	assert(type(s) == 'string')
	assert(s:find('\n\n', 1, true), s)
end

-- runner --------------------------------------------------------------------

local name = ...
if name == 'logging_test' then name = nil end
local tests_to_run = name and {name} or test
local n_ok, n_fail = 0, 0
for _, k in ipairs(tests_to_run) do
	if type(k) == 'string' then
		io.write('test.'..k..' ... ')
		io.flush()
		local ok, err = xpcall(test[k], debug.traceback)
		if ok then
			print'ok'
			n_ok = n_ok + 1
		else
			pr('FAILED: ', k)
			pr(err)
			n_fail = n_fail + 1
			break
		end
	end
end
print(('ok: %d, failed: %d'):format(n_ok, n_fail))
if n_fail == 0 then print'logging ok' end
if n_fail > 0 then os.exit(1) end
