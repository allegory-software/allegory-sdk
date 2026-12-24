--[==[

	Canvas UI-based Application Server.
	Written by Cosmin Apreutesei. Public Domain.

LOADS

	webb_app, canvas-ui, rowset, rowset_mdbx

USAGE

	require'cui_app'(...)
	....
	return exit(app:run())

API

	fontfile(name, path, [desc])  preload a font and load it in the page
	user_json() -> {id=, signed_in=, is_admin=, impersonating=, anonymous=,
		name=, email=, phone=, lang=, country=}
	db() -> db                             open the configured db
	runtime_db() -> db                     open the runtime db (var/SCRIPTNAME-runtime.mdbx)
	scan(tbl, [path], [alias]) -> scan     db():scan()
	query('TABLE [ALIAS]'|rel, [alias]) -> rel   db():from()
	table_action(tbl_name, def)            add a table action to db_schema
	rowset_action(rowset_name, def)        add an action to a rowset
	app:backup([mode[, base_timestamp[, if_changed]]]) -> backup_dir
	                                     mode: 'full' | 'incremental' | 'auto'
	                                     if_changed: return the backup that the db was
	                                     last backed up to or restored from if the db
	                                     and the app commit are unchanged since
	app:restore(timestamp|'latest')       restore both with the app stopped

ACTIONS

	log.json
	gen_auth_code.json
	login.json
	logout.json
	impersonate.json
	unimpersonate.json

UI API

	ui.login_window() -> signed_in

USES

	app.main_file                 js file to run in the page ('cui_app.js')
	app.main_action(vars)         write the main page (defaults to the CUI document)

CONFIG

	favicon_href
	db_file      var/SCRIPTNAME.mdbx
	db_changes_size 16M
	runtime_db_changes_size 16M

]==]

require'mdbx_schema'

db_schema = mdbx_schema() -- application paper schema
db_schema:import'schema_mdbx'

--resolves in place the field defs {{paper_type, ..., attr = val}, ...} of a
--virtual rowset into fields, and returns the list.
function db_types(fields)
	for i, def in ipairs(fields) do
		fields[i] = db_schema:resolve_type(def)
	end
	return fields
end

require'webb_auth_mdbx'

db_schema:import(function()
	add_cols('user after theme', {
		ui_state, text, {maxlen = 1024 * 64, control = 'code_edit',
			lang = 'js'}, internal,
	})
end)

local webb_app = require'webb_app'
require'rowset'
require'rowset_mdbx'

local app_db
local function db_file()
	return config('db_file', varpath(scriptname..'.mdbx'))
end

function db()
	if not app_db then
		require'mdbx_query'
		app_db = mdbx_open(db_file(), {owner = mainthread()})
		app_db:open_changes_file(config('db_changes_size', 16 * 1024^2))
		app_db.schema = db_schema
	end
	return app_db
end
function scan(...) return db():scan(...) end
function query(...) return db():from(...) end

runtime_schema = mdbx_schema() -- runtime db schema
runtime_schema:import'schema_mdbx'
runtime_schema:import(function()
	tables.log = {
		id       , idpk,
		time     , time_ms,
		env      , str,
		severity , str,
		module   , str,
		event    , str,
		thread   , str,
		message  , text, {maxlen = 64 * 1024^2},
	}
end)

local app_runtime_db
function runtime_db()
	if not app_runtime_db then
		app_runtime_db = mdbx_open(varpath(scriptname..'-runtime.mdbx'), {
			owner = mainthread(), quiet = true, flags = mdbx.MDBX_SAFE_NOSYNC,
		})
		app_runtime_db:open_changes_file(
			config('runtime_db_changes_size', 16 * 1024^2))
		app_runtime_db.schema = runtime_schema
	end
	return app_runtime_db
end

scan_rowset('log', {
	db = runtime_db,
	allow = 'dev',
	scan = function(db)
		return db:scan('log', '')
			:select('id, time, env, severity, module, event, thread, message')
	end,
	pk = 'id',
})

function table_action(tbl_name, def)
	db_schema:add_action(tbl_name, def)
end

function rowset_action(rowset_name, def)
	add(attr(rowsets[rowset_name], 'actions'), def)
end

cmd('install', 'Install application', function()
	app:install()
end)

local cui_backup = require'cui_backup'

local fontfiles = {}
function fontfile(name, path, desc)
	add(fontfiles, {name, path, desc})
end

fontfile('mono'         , 'fonts/jetbrains-mono-nl-regular.woff2')
fontfile('opensans'     , 'fonts/opensans.var.woff2')
fontfile('tabler'       , 'icons/tabler-icons.woff2')
fontfile('tabler_filled', 'icons/tabler-icons-filled.woff2')

local function is_ui_state(s) -- s: JSON text
	return istab(try_json_decode(s)) and s:find'^%s*{' ~= nil
end

local function user_ui_state()
	local s = user'ui_state'
	return s and is_ui_state(s) and s or '{}'
end

function user_json()
	local real_u = real_user'*' -- real user or nil
	return {
		id = user(),
		--signed_in is always non-nil to avoid an empty table to encode as [].
		signed_in = user() ~= nil and not user'anonymous',
		is_admin = real_u ~= nil and real_u.roles.admin == true,
		impersonating = real_user() ~= user(),
		anonymous = user'anonymous',
		name = user'name',
		email = user'email',
		phone = user'phone',
		lang = lang(),
		country = country(),
		ui_state = user_ui_state(),
	}
end

action('user.json', user_json)

action('ui_state.json', function()
	local uid = user() -- current user id
	check401(uid and not user'anonymous', 'sign in required')
	if method'POST' then
		if id_arg(post'uid') ~= uid then return false end
		local ui_state = checkarg(post'ui_state') -- saved UI state as JSON
		checkarg(is_ui_state(ui_state), 'invalid UI state JSON')
		db():atomic('w', function()
			db():update('user', 'user ui_state', uid, ui_state)
		end)
		return true
	else
		checkarg(method'GET')
		return {ui_state = user_ui_state()}
	end
end)

action('log.json', function()
	checkarg(method'POST')
	local entries = checkarg(post'entries') -- {{severity=, message=, count=},...}
	checkarg(#entries <= 100, 'too many log entries')
	local uid = user() -- current user id
	for _,e in ipairs(entries) do
		checkarg(e.severity == 'warn' or e.severity == 'ERROR',
			'invalid log severity')
		log(e.severity, 'ui', 'client', 'user %s, %sx: %s',
			uid, e.count, e.message)
	end
	local dropped = post'dropped' -- entries dropped by the client
	if dropped > 0 then
		log('warn', 'ui', 'client', 'user %s: %s log entries dropped',
			uid, dropped)
	end
	return true
end)

action('gen_auth_code.json', function()
	checkarg(method'POST')
	local email = checkarg(str_arg(post'email'), 'Email required')
	local code = auth_gen_code{email = email}
	return {email = email, code = config'env' == 'dev' and code or nil}
end)

action('login.json', function()
	checkarg(method'POST')
	local email = checkarg(str_arg(post'email'))
	local code = checkarg(str_arg(post'code'))
	wait(0.5) --slow down code guessing.
	login{type = 'code', email = email, code = code}
	return user_json()
end)

action('logout.json', function()
	checkarg(method'POST')
	login{type = 'logout'}
	return user_json()
end)

action('impersonate.json', function()
	checkarg(method'POST')
	login{type = 'impersonate', uid = post'uid'}
	return user_json()
end)

action('unimpersonate.json', function()
	checkarg(method'POST')
	login{type = 'unimpersonate'}
	return user_json()
end)

--tie webb to cui
action('strings.js', function()
	local texts = S_texts(lang(), 'js')
	if isempty(texts) then return end
	out('assign(S_texts, '); out(json(texts)); out')'
end)

action('en', function()
	local vars = {}
	login() --sets lang from user profile.
	vars.theme = user'theme'
	vars.title = (args(1) or ''):gsub('[-_]', ' ')
	vars.lang = lang()
	vars.country = country()
	vars.favicon_href = config('favicon_href', 'favicon.ico')
	vars.preloads = {}
	vars.fonts = {}
	for _,t in ipairs(fontfiles) do
		local name, path, desc = unpack(t, 1, 3)
		local url = '/'..path
		add(vars.preloads, format('\t<link rel="preload" href="%s" as="font" type="font/%s" crossorigin>\n',
			url, path_ext(path)))
		add(vars.fonts, format('ui.load_font(%s, %s%s)',
			json(name), json(url), desc and ', '..json(desc) or ''))
	end
	vars.main_file = app.main_file
	vars.preloads = cat(vars.preloads, '\n')
	vars.fonts = cat(vars.fonts, '\n')
	local page_user = user_json()
	page_user.ui_state = nil -- the page has it in ui.saved_state
	vars.user = json(page_user)
	vars.ui_state = user_ui_state():gsub('<', '\\u003c')
	app.main_action(vars)
end)

local function main_action(vars)
	out((([[
<html lang={{lang}} country={{country}} theme="{{theme}}"><head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="darkreader-lock">
	<title>{{title}}</title>
	<link rel="icon" href="{{favicon_href}}">
{{{preloads}}}
	<script src="/glue.js" global></script>
	<script src="/strings.js?lang={{lang}}"></script>
	<script src="/ui.js" global></script>
	<script src="/ui_icon_defs.js"></script>
	<script src="/ui_login.js"></script>
	<script src="/ui_field.js"></script>
	<script src="/ui_nav.js"></script>
	<script src="/ui_grid.js"></script>
	<script src="/ui_kanban.js"></script>
	<script src="/ui_charts.js"></script>
	<script src="/ui_code_edit.js" ></script>
	<script src="/lezer.js"></script>
	<script src="/webrtc.js"></script>
	<script src="/ui_call.js"></script>
	<script src="/views_db.js"></script>
	<script src="/views_os.js"></script>
	<script src="/earcut.js"></script>
	<script src="/3d.js"></script>
	<script src="/suncalc.js"></script>
	<script src="/gl.js"></script>
	<script src="/gl_renderer.js"></script>
	<script src="/model3.js"></script>
	<script src="/plane_graph.js"></script>
	<script src="/roof_skeleton.js"></script>
	<script src="/clipper2.js"></script>
	<script src="/prism_union.js"></script>
	<script src="/house_plan.js"></script>
	<script src="/model3_editor.js"></script>
	<script src="/house_model_editor.js"></script>
	<script src="/house_plan_editor.js"></script>
	<script src="/views_cpm.js"></script>
	<script src="/views_pm.js"></script>
	<script>
{{{fonts}}}
user = {{{user}}}
ui.load_saved_state({{{ui_state}}})
ui.save_unsaved_state = function(saved_state) {
	post('/ui_state.json', {uid: user.id, ui_state: json(saved_state)})
}
glue.send_log_entries = function(entries, dropped) {
	let s = json({entries: entries, dropped: dropped})
	navigator.sendBeacon('/log.json',
		new Blob([s], {type: 'application/json'}))
}
	</script>
	<script src="/{{main_file}}"></script>
</head><style></style>
<body>
</body>
</html>
]]):gsub('({{{?)(.-)}}}?', function(braces, k)
		local v = vars[k]
		return #braces == 3 and (v or '') or html_escape(v)
	end)))
end

action('404.html', actions.en)

function cui_module(path)
	local name = basename(path)
	package.path = package.path .. ';' .. path .. '/?.lua'
	local www = indir(path, 'www')
	if exists(www) then wwwdir(www) end
	load_config_file(indir(path, name..'.conf'))
	if exists(indir(path, name..'.lua')) then
		require(name)
	end
	local schema = name..'_schema.lua'
	if exists(indir(path, schema)) then
		db_schema:import(schema)
	end
end

local function cui_app(...)
	if package.loaded[scriptname] then return end
	webb_app(...)
	app.main_file = 'cui_app.js' -- js file to run in the page
	app.main_action = main_action
	function app:respond(req)
		tenant()
		checkfound(run_action(unpack(args())))
	end
	function app:install()
		local db = db() -- application database
		db:track_row_changes(false)
		db:sync_schema()
		db:track_row_changes(true)
		runtime_db():sync_schema()
	end
	function app:start_logging()
		logging:todb(runtime_db(), 'log')
	end
	function app:stop_logging()
		logging:todb_stop()
		app_runtime_db:close()
		app_runtime_db = nil
	end
	function app:backup(mode, base_timestamp, if_changed)
		return (cui_backup.backup(db_file, app_db, mode, base_timestamp, nil, if_changed))
	end
	function app:restore(timestamp)
		cui_backup.restore(db_file, app_db, timestamp)
	end
	app:before('run_server', function()
		prepare_table_rowsets()
		prepare_rowsets()
		watch_row_changes(db())
		watch_row_changes(runtime_db())
		cui_backup.start_timer(db_file, app_db)
	end)
	after(logging.rpc, 'close_all_sockets', function()
		if app_db then
			app_db:close()
			app_db = nil
		end
	end)
end

return cui_app
