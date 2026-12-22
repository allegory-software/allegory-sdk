
--schema types and flags for mdbx databases.
--Written by Cosmin Apreutesei. Public Domain.

--if not ... then require'schema_test'; return end

require'glue'
require'intl' --format_timeago(), format_timeofday(), format_duration()
require'schema'

--NOTE: locals clash with words in the schema definition below so we name
--them so they can't be field types or flags!
local
	memoize, format_kbytes, format_kcount =
	memoize, format_kbytes, format_kcount

local
	format_timeago, format_timeofday, format_duration =
	format_timeago, format_timeofday, format_duration

local format_date = date

local string_format = format
local string_cat    = cat
local math_floor    = floor

local _G = _G
local function restore_env(self, fn)
	if getfenv(fn) == self.env then setfenv(fn, _G) end
	return fn
end

local function expr_fn_flag(name, v, attrs)
	local is_fn = isfunc(v)
	assertf(is_fn or isstr(v), '%s expression or function expected', name)
	return function(self)
		local t = update({}, attrs)
		t[name..(is_fn and '_fn' or '_expr')] = v
		if is_fn then restore_env(self, v) end
		return t
	end
end

local function install_trigger_helpers(self)
	for _, event in ipairs{
		'before_insert', 'after_insert',
		'before_update', 'after_update',
		'before_delete', 'after_delete',
	} do
		self.env[event] = function(arg1, arg2)
			if isstr(arg1) then --standalone: before_insert('user', fn)
				local tbl = assertf(self.tables[arg1],
					'unknown table for trigger: %s', arg1)
				local fn = assertf(isfunc(arg2) and arg2,
					'function expected for %s.%s', arg1, event)
				add(attr(attr(tbl, 'triggers'), event), restore_env(self, fn))
			else --inline: before_insert(fn) -- returns a table-level flag
				local fn = assertf(isfunc(arg1) and arg1,
					'function expected for trigger %s', event)
				return function(sc, tbl)
					add(attr(attr(tbl, 'triggers'), event), restore_env(sc, fn))
				end
			end
		end
	end
end

local env = {}
do
	local
		tonumber, cat =
		tonumber, cat

	--text ordered by the declared order and restricted to it by a check.
	--values come as words or, when a value contains spaces, as a table.
	--enum('open closed', {open = 'Open', closed = 'Closed'}) -> english labels
	function env.enum(vals, labels, info)
		vals = collect(words(vals))
		local maxlen, checks = 0, {}
		for i, v in ipairs(vals) do
			assertf(not v:find('\0', 1, true),
				'enum value with an embedded zero: %s', v)
			if #v > maxlen then maxlen = #v end
			checks[i] = _('v == %q', v)
		end
		if labels or info then
			local vals_set = index(vals)
			for v in pairs(labels or empty) do
				assertf(vals_set[v], 'unknown enum value in labels: %s', v)
			end
			for v in pairs(info or empty) do
				assertf(vals_set[v], 'unknown enum value in info: %s', v)
			end
		end
		local collation = 'list\0'..cat(vals, '\0')
		return {
			type = 'enum', enum_values = vals,
			enum_labels = labels, enum_info = info,
			mdbx_type = 'utf8', maxlen = maxlen, nozero = true,
			mdbx_collation = collation,
			sort_collation = collation,
			check_expr = cat(checks, ' or '),
			check_error = 'enum',
		}
	end

	function env.sort_order(vals) --order values by their declared order
		vals = collect(words(vals))
		for _, v in ipairs(vals) do
			assertf(not v:find('\0', 1, true),
				'collation value with an embedded zero: %s', v)
		end
		local collation = 'list\0'..cat(vals, '\0')
		return {mdbx_collation = collation, sort_collation = collation}
	end

	function env.hash(size) --small + fixed size makes it indexable
		return function()
			return {type = 'binary', icon = 'binary', mdbx_type = 'binary',
				fixed = true, maxlen = size}
		end
	end

	function env.maxlen(n)
		return function()
			return {maxlen = n}
		end
	end

	function env.client_default(v)
		return function() return {client_default = v} end
	end

	function env.server_default(expr)
		return expr_fn_flag('default', expr)
	end

	function env.check(expr, error_message)
		return expr_fn_flag('check', expr, {check_error = error_message})
	end

	function env.row_check(expr, error_message)
		local flag = expr_fn_flag('row_check', expr,
			{row_check_error = error_message})
		return function(self, tbl)
			update(tbl, flag(self))
		end
	end

	function env.on_update(expr)
		return expr_fn_flag('on_update', expr)
	end

	function env.as(gen_fn_version, expr)
		if expr == nil then gen_fn_version, expr = nil, gen_fn_version end
		assertf(not isstr(gen_fn_version), 'as(expr) does not take a version')
		return expr_fn_flag('gen', expr,
			{gen_fn_version = gen_fn_version, readonly = true})
	end

end

return function()

	import(env)
	install_trigger_helpers(self)

	--table-level marker: place before the fields or as a field flag.
	--mdbx_query reads a virtual table's fields from the paper schema
	--directly and never opens it as a physical table.
	function virtual(self, tbl) tbl.virtual = true end

	--table-level marker: build a membership rowset out of this table for easy
	--membership association via a checkbox column instead of a dropdown.
	function members(self, tbl) tbl.members = true end

	--table-level flag on a link table: adds the field field_name to the table
	--rowset of the table referenced by fk_col, with the ids of the rows linked
	--to each row.
	function members_of(fk_col, field_name)
		return function(self, tbl)
			tbl.members_of = {fk_col = fk_col, field_name = field_name}
		end
	end

	--table-level and field-level marker: table/field is client-accessible but
	--not published for direct access (it is used internally by some feature).
	function internal(self, tbl, fld) (fld or tbl).internal = true end

	flags.hidden   = {hidden = true}
	flags.not_null = {not_null = true}
	flags.autoinc  = {auto_increment = true, readonly = true}
	flags.nozero   = {nozero = true} --no embedded zeroes allowed
	flags.fixed    = {fixed = true} --fixed size: allows indexing without nozero
	flags.ai_ci    = {mdbx_collation = 'utf8_ai_ci', sort_collation = 'ai_ci'}

	--non-indexable varsize types
	types.text   = {type = 'text', w = 12, mdbx_type = 'utf8', maxlen = 4096}
	types.binary = {
		type = 'binary', w = 8, mdbx_type = 'binary', icon'binary',
		maxlen = 64*1024^2,
	}
	types.file   = {text, type = 'file', w = 8, mdbx_type = 'file',
		maxlen = 64*1024, icon'file', is_file = true}
	types.image  = {file, type = 'image', w = 2, icon'photo'}

	--indexable varsize types (must be nozero or fixed)
	types.str  = {text, maxlen = 200, w = 8, nozero}
	types.name = {str, w = 10, ai_ci, icon'tag'}
	types.long_name = {text, maxlen = 1200, w = 20, ai_ci, icon'tag'}

	types.bool  = {type = 'bool', w = 1, mdbx_type = 'bool'}
	types.bool0 = {bool , not_null, client_default'false', server_default'false'}
	types.bool1 = {bool , not_null, client_default'true', server_default'true'}

	types.i8 = {
		type = 'number', w = 2, align = 'right', decimals = 0,
		min = -2^ 7, max = 2^ 7-1, mdbx_type = 'i8',
	}
	types.i16 = {
		type = 'number', w = 4, align = 'right', decimals = 0,
		min = -2^15, max = 2^15-1, mdbx_type = 'i16',
	}
	types.i32 = {
		type = 'number', w = 4, align = 'right', decimals = 0,
		min = -2^31, max = 2^31-1, mdbx_type = 'i32',
	}
	types.i52 = {
		type = 'number', w = 6, align = 'right', decimals = 0,
		min = -(2^52-1), max = 2^52-1, mdbx_type = 'f64',
	}
	types.u8  = {i8 , min = 0, max = 2^ 8-1, mdbx_type = 'u8' }
	types.u16 = {i16, min = 0, max = 2^16-1, mdbx_type = 'u16'}
	types.u32 = {i32, min = 0, max = 2^32-1, mdbx_type = 'u32'}
	types.u52 = {i52, min = 0, max = 2^52-1, mdbx_type = 'f64'}
	types.f32 = {type = 'number' , w = 5, align = 'right', mdbx_type = 'f32'}
	types.f64 = {type = 'number' , w = 6, align = 'right', mdbx_type = 'f64'}

	types.id   = {u32, w = 3, icon = 'hash'}
	types.idpk = {id, pk, autoinc, icon = 'key'}
	types.pos  = {f64, internal}

	--for money and qty, scale can be dynamic and taken from currency / unit
	--of measure, though some apps can normalize on a single scale.
	--min and max are in scaled units!
	types.money    = {f64, scale = 10^4, decimals = 2, min = -(10^15-1), max = 10^15-1, icon'currency-dollar'} --  99 999 999 999 . 9999
	types.qty      = {f64, scale = 10^6, decimals = 3, min = -(10^15-1), max = 10^15-1, icon'chart-bar'      } --     999 999 999 . 999999
	types.percent  = {f64, scale = 10^2, decimals = 2, min = -(10^ 8-1), max = 10^ 8-1, type = 'percent', w = 4, icon'percentage'} -- 999 999 . 99
	types.count    = {u52, type = 'count', w = 4, client_default'0', server_default'0', icon'hash'}
	types.filesize = {u52, type = 'filesize', w = 4, align = 'right', icon'file-delta'}

	--unix timestamps. max is the last second of year 9999.
	types.time    = {
		u52, type = 'datetime', align = 'right', w = 6,
		precision = 'm', min = 0, max = 253402300799, icon'calendar',
	}
	types.time_s  = {time, w = 8, precision = 's'}
	types.time_ms = {time, w = 8, precision = 'ms'}
	types.timeago = {time_s, w = 5, timeago = true, icon = 'clock'}
	types.date    = {time, type = 'date', w = 4, precision = 'd'}
	--seconds since midnight.
	types.timeofday   = {
		u52, icon'clock', type = 'timeofday', w = 4,
		align = 'center', min = 0, max = 24*3600-1,
	}
	types.timeofday_s = {timeofday, w = 4, precision = 's'}
	types.duration    = {u52, type = 'duration', w = 5, align = 'right', icon'hourglass'}

	types.ctime = {
		time, not_null, readonly = true,
		server_default'now()',
		label = 'Created At',
	}
	types.mtime = {
		time, not_null, icon'clock', readonly = true,
		server_default'now()', on_update'now()',
		label = 'Last Modified At',
	}
	types.atime = {
		time, not_null, icon'history', readonly = true,
		server_default'now()',
		label = 'Last Accessed At',
	}

	types.lang     = {str, w = 2, icon = 'language', maxlen = 2, fixed}
	types.currency = {str, icon'currency-dollar', w = 2, maxlen = 3, fixed}
	types.country  = {str, w = 2, icon = 'flag', maxlen = 2, fixed}

	types.secret_key  = {text, icon'key'    , type = 'secret_key' , w = 10, maxlen = 8192}
	types.public_key  = {text, icon'key'    , type = 'public_key' , w = 10, maxlen = 8192}
	types.private_key = {text, icon'key'    , type = 'private_key', w = 10, maxlen = 8192}
	types.url         = {text, icon'world'  , type = 'url'        , w = 14, maxlen = 4096}
	types.email       = {str , icon'mail'   , type = 'email'      , w = 12, maxlen = 128, ai_ci}
	types.phone       = {str , icon'phone'  , type = 'phone'      , w =  6, maxlen = 32}
	types.password    = {text, icon'lock'   , type = 'password'   , w = 10, maxlen = 128}
	types.address     = {text, icon'map-pin', type = 'text'       , w = 14, maxlen = 1024}
	types.json        = {text, icon'braces' , type = 'json'               , maxlen = 1024^2}
	types.color       = {str , icon'palette', type = 'color'      , w =  2, maxlen = 32} --css color
	types.icon        = {str , icon'icons'  , type = 'icon'       , w =  2, maxlen = 32} --icon name
	types.col         = {str , icon'columns', type = 'col'        , w =  8, maxlen = 64} --col name
	types.tags        = {text, icon'tags'   , type = 'tags'       , w = 10} --space-separated words
	types.place       = {str , icon'map-pin', type = 'place'      , w = 10, maxlen = 200} --google maps place id
	types.note        = {text, icon'notes'}
	types.button      = {type = 'button'}

	--field-type-based formatting ---------------------------------------------

	function type_attrs.bool.to_text(b)
		return b and 'Y' or b ~= nil and 'N' or ''
	end

	function type_attrs.binary.to_text(s)
		local hex = {}
		for i = 1, #s do
			hex[i] = string_format('%02x', s:byte(i))
		end
		return string_cat(hex)
	end

	local decfmt = memoize(function(dec)
		return '%.'..dec..'f' or '%.0f'
	end)
	--a scaled col stores the value times its scale, so displaying it divides.
	function type_attrs.number.to_text(n, f)
		if f.scale then n = n / f.scale end
		return string_format(f.decimals and decfmt(f.decimals) or '%0.15g', n)
	end

	function type_attrs.count.to_text(n, f)
		return format_kcount(n, f.magnitude_decimals, f.magnitude)
	end

	function type_attrs.timeofday.to_text(s, f)
		return format_timeofday(s, f.precision)
	end

	function type_attrs.datetime.to_text(t, f)
		local utc_flag = f.type == 'date' and '!' or '' --date fields hold UTC days.
		if f.timeago then
			return format_timeago(t)
		elseif f.precision == 'ms' then
			--os.date() has no fractional seconds so append them.
			local s = format_date(utc_flag..'%Y-%m-%d %H:%M:%S', t)
			local frac = t - math_floor(t)
			if frac == 0 then
				return s
			else
				return s..(string_format('%.6f', frac):sub(2):gsub('0+$', ''))
			end
		else
			return format_date(utc_flag..(
				f.precision == 's' and '%Y-%m-%d %H:%M:%S'
				or f.precision == 'd' and '%Y-%m-%d'
				or '%Y-%m-%d %H:%M'), t)
		end
	end
	type_attrs.date.to_text = type_attrs.datetime.to_text

	function type_attrs.duration.to_text(n, f)
		return format_duration(n, f.duration_format)
	end

	function type_attrs.filesize.to_text(n, f)
		return format_kbytes(n, f.magnitude_decimals, f.magnitude)
	end

	local decfmt = memoize(function(dec)
		return '%.'..dec..'f%%' or '%.0f%$'
	end)
	function type_attrs.percent.to_text(p, f)
		return string_format(decfmt(f.decimals), p / f.scale)
	end

end
