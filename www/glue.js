/*

	JavaScript "assorted lengths of wire" library.
	Written by Cosmin Apreutesei. Public Domain.

LOADING

	<script src=glue.js [global]>

	  global flag:   dump the `glue` namespace into `window`.

BROWSER DETECTION

	Firefox Chrome Safari Safari_min Safari_maj

TYPE CHECKING

	isobject(e)
	isarray(a)
	isobj(t)
	isstr(s)
	isnum(n)
	isbool(b)
	isfunc(f)
	isindex(i, n) -> true if i is an integer in [0, n)

LOGIC

	repl(x, v, z)

TYPE CONVERSIONS

	num(s) -> n
	str(v) -> s

MATH

	inf
	floor(x) ceil(x) round(x) snap(x, p)
	abs(x)
	min(x, y) max(x, y)
	sqrt(x)
	ln(x)
	log10(x)
	random()
	PI sin(x) cos(x) tan(x) rad deg
	clamp(x, x0, x1)
	sign(x)
	strict_sign(x)
	lerp(x, x0, x1, y0, y1)
	mod(a, b)
	nextpow2(x)

NUMBER FORMATTING

	dec(x, [decimals])
	format_base(x, [base], [digits], [leading_digit])

CALLBACKS

	noop
	return_true
	return_false
	return_arg
	wrap(inherited, f) -> f'
	do_before(inherited, f) -> f'
	do_after(inherited, f) -> f'

DEBUGGING

	assert(v, err, ...) -> v
	trace(...)
	pr(...)
	warn(...)
	warn_once(...)
	log_error(err)                         console.error and send to server
	send_log_entries(entries, dropped)     app hook (set on `glue`): send
	                                       warnings and errors to the server
	debug(...)
	log(...)
	check(v, ...) -> v
	push_log(...)                          start a collapsed console group
	pop_log(...)                           log and end the group
	push_log_if(cond, ...)                 push_log, but if cond is false,
	                                       silence all logging until the
	                                       matching pop_log
	gen_id(prefix) -> n | null             next id for prefix, null when
	                                       DEBUG_GEN_ID is off

	DEBUG_LOG
	DEBUG_GEN_ID
	DEBUG_SNAP_NUMS
	DEBUG_AJAX

EXTENDING BUILT-IN OBJECTS

	property(class|instance, prop, descriptor | get,set)
	method(class|instance, method, func)
	override(class|instance, method, func)
	alias(class|instance, new_name, old_name)

CLASSES

	callable_constructor(cls) -> f         f(...args) calls `new cls(...args)`
	inherit_properties(cls, [super_cls]) -> cls   copy the properties of
	                                       super_cls.prototype that cls.prototype
	                                       doesn't have; super_cls defaults to
	                                       cls's parent

STRINGS

	subst(s, '{0} {1}', a0, a1, ...)
	display_name(s)
	escape_regexp(s)
	fold_text(s) -> s                      lowercase without accents
	words(s) -> a | null
	catany(sep, ...)
	captures(s, re) -> [capture1, ...]
	utf8_len(s) -> n                       byte length of s encoded as UTF-8

ARRAYS

	array([N]) -> a                        new Array(N)
	empty_array -> []                      global empty array, read-only!
	array_resize(a, n, [v]) -> a           resize to n, new slots get v
	array_set(a, a1) -> s
	array_equals(a1, a2, [i1], [i2]) -> t|f    compare a1[i1..i2-1] with a2
	extend(a, a1) -> a
	insert(a, i, v) -> a
	remove(a, i) -> v
	insert_n(a, i, n)
	remove_n(a, i, n)
	remove_value(a, v) -> i
	replace_value(a, v0, v1) -> i          replace the first v0 with v1
	remove_values(a, cond) -> a; cond(v, i, a, j) -> remove_it
	array_move(a, i1, n, insert_i, [before])
	binsearch(a, v, cmp, [i1, i2]); cmp(a, i, v) -> a[i] < v
	uniq_sorted(a) -> a
	group_sorted(a, eq_cond, [i1], [i2]) -> *[i1, i2]
	                                       iterate the index ranges of runs of
	                                       consecutive elements for which
	                                       eq_cond(a[i], a[i-1]) is true

HASH MAPS

	obj() -> o                      create a native map, string keys only
	set(iter) -> m                  create a set, holds all types
	set_equals(s, s2[, same_order]) -> t|f    compare sets
	set_toarray(s) -> a                       the values of s as an array
	map(iter) -> m                  create a map, keys and values can be of any type
	empty -> {}                     global empty object, inherits Object
	empty_obj -> obj()              global empty object, does not inherit Object
	empty_set -> set()              global empty set, read-only!
	keys(t) -> [k1, ...]
	assign(dt, t1, ...) -> dt       dump t1, ... into dt
	entries(t) -> *[k,v]            iterate hash map entries
	assign_opt(dt, t1, ...) -> dt   dump t1, ... into dt, skips undefined values
	attr(t, k[, cons])              t[k] = t[k] || cons(); cons defaults to obj
	memoize(f) -> mf                memoize single-arg function
	count_keys(t, [max_n]) -> n     count keys in t up-to max_n

TYPED ARRAYS

	[dyn_][f32|i8|u8|i16|u16|i32|u32]arr(arr|[...]|capacity, [nc]) -> [dyn]arr
		.set(in_arr, [offset=0], [len], [in_offset=0])
		.invalidate([offset=0], [len])
		.grow(cap, [preserve_contents=true], [pow2=true])
		.grow_type(arr_type|max_index|[...]|arr, [preserve_contents=true])
		.setlen(len), also .len[gth] = new_len
		.capacity -> capacity
		.len[gth] -> length

DATA STRUCTURES

	freelist(create_f) -> fl
	fl.alloc() -> e
	fl.free(e)

DATE/TIME CALCULATIONS

	time() -> ts
	time(y, m, d, H, M, s, [local]) -> ts
	time(date_str) -> ts
	[day|month|year|week](ts[, offset], [local]) -> ts
	days(delta_ts) -> ds
	[year|month|week_day|month_day|hours|minutes|seconds]_of(ts, [local]) -> n
	week_start_offset([country])

DATE/TIME FORMATTING

	locale()

	weekday_name (ts, ['long'], [locale])
	month_name   (ts, ['long'], [locale])
	month_year   (ts, ['long'], [locale])

	format_timeofday(ds, ['s|ms']) -> s
	format_date(ts, [locale], ['d|s|ms'], [local]) -> s
	format_duration(ds, ['approx[+s]'|'long']) -> s
	format_timeago(ts) -> s

DATE/TIME PARSING

	parse_date(s, [locale], [validate], ['d|s|ms'], [local]) -> ts
	parse_timeofday(s, [validate], ['s|ms']) -> ds

FILE SIZE FORMATTING

	format_kbytes(x, [dec], [mag]) -> s
	format_kcount(x, [dec], [mag]) -> s

COLORS

	hsl_to_rgb_out(out, i, h, s, L, [a])
	hsl_to_rgb_hex(h, s, L, [a]) -> '#rrggbb'
	hsl_to_rgba_int(h, s, L, [a]) -> 0xRRGGBBAA
	hsl_to_rgb_int(h, s, L) -> 0xRRGGBB

GEOMETRY

	point_around(cx, cy, r, angle) -> [x, y]
	transform_point_x(m, x, y) => x1
	transform_point_y(m, x, y) => y1
	hypot(a, b) -> n                       sqrt(a^2 + b^2) without overflow
	distance(x1, y1, x2, y2) -> n

TIMERS

	runafter(t, f) -> tid
	runevery(t, f) -> tid
	runagainevery(t, f) -> tid
	clock()
	timer(f) -> tm; tm(t) to rearm; tm() to cancel; tm(true) to rearm to last duration.
	  tm('?') -> t|f   armed and not yet fired

SERIALIZATION

	[try_]json_arg(s) -> t
	json(t) -> s

CLIPBOARD

	copy_to_clipboard(text, done_func)

LOCAL STORAGE

	save(key, [s])
	load(key) -> s

URL DECODING, ENCODING AND UPDATING

	url_parse(s) -> t
	url_format(t) -> s

NATIVE CUSTOM EVENTS

	custom_event    (name, ...)

FAST GLOBAL EVENTS

	listen(event, f, [on])
	announce(event, ...)

INTER-WINDOW COMMUNICATION

	broadcast(name, ...)

MULTI-LANGUAGE STUBS

	S(id, default, ...)                    get labeled string in current language
	Sf(...) -> f() -> S(...)
	lang()                                 get current language
	country()                              get current country
	href(url, [lang])                      rewrite URL for (current) language

AJAX REQUESTS

	ajax(opt) -> req
	get(url, success, [error], [opt]) -> req
	post(url, data, [success], [error], [opt]) -> req

*/

(function () {
"use strict"

window.DEBUG ??= false
window.DEBUG_AJAX = 0

// browser detection ---------------------------------------------------------

let Firefox, Chrome, Safari, Safari_maj, Safari_min
{
let ua = navigator.userAgent.toLowerCase()
Firefox = ua.includes('firefox')
Chrome  = ua.includes('chrome')
Safari  = ua.includes('safari') && !Chrome
if (Safari) {
	// Safari is by far the shittiest browser that doesn't even have auto-update
	// so you might need this so you can give the finger to those poor bastards
	// who haven't yet bought this years's hardware so they can have this year's
	// OS which ships with this year's Safari.
	let m = ua.match(/version\/(\d+)\.(\d+)/)
	Safari_maj = m && parseFloat(m[1])
	Safari_min = m && parseFloat(m[2])
}
}

// types ---------------------------------------------------------------------

let isobject = e => e != null && typeof e == 'object' // includes arrays, HTMLElements, etc.
let isarray = Array.isArray
let isobj = t => isobject(t) && (t.constructor == Object || t.constructor === undefined)
let isstr = s => typeof s == 'string'
let isnum = n => typeof n == 'number'
let isbool = b => typeof b == 'boolean'
let isfunc = f => typeof f == 'function'
let isindex = (i, n) => Number.isInteger(i) && i >= 0 && i < n

// logic ---------------------------------------------------------------------

// single-value filter.
function repl(x, v, z) { return x === v ? z : x }

// type conversion -----------------------------------------------------------

function num(s) {
	let x = parseFloat(s)
	return x != x ? undefined : x
}

let str = String

// math ----------------------------------------------------------------------

let inf = 1/0
let floor = Math.floor // rounds towards -1/0
let ceil = Math.ceil
let round = Math.round
let snap = (x, p) => round(x / p) * p
let trunc = Math.trunc // rounds towards 0
let abs = Math.abs
let min = Math.min
let max = Math.max
let sqrt = Math.sqrt
let ln = Math.log
let log10 = Math.log10
let logbase = (x, base) => ln(x) / ln(base)
let random = Math.random
let sign = Math.sign

// NOTE: returns x1 if x1 < x0, which enables the idiom
// `a[clamp(i, 0, b.length-1)]` to return undefined when b is empty.
function clamp(x, x0, x1) {
	return min(max(x, x0 ?? -1/0), x1 ?? 1/0)
}

// sign() that only returns -1 or 1, never 0, and returns -1 for -0.
function strict_sign(x) {
	return 1/x == 1/-0 ? -1 : (x >= 0 ? 1 : -1)
}

function lerp(x, x0, x1, y0, y1) {
	return y0 + (x-x0) * ((y1-y0) / ((x1 - x0) ? (x1 - x0) : x1))
}

// branchless % that works with negative numbers and never returns -0.
function mod(a, b) {
	return a - (b * floor(a / b))
}

function nextpow2(x) {
	return max(0, 2**(ceil(ln(x) / ln(2))))
}

let PI  = Math.PI
let sin = Math.sin
let cos = Math.cos
let tan = Math.tan
let rad = PI / 180
let deg = 180 / PI
let asin  = Math.asin
let acos  = Math.acos
let atan  = Math.atan
let atan2 = Math.atan2

function format_base(x, base, digits, leading) {
	let s = x.toString(base)
	if (digits != null)
		s = s.padStart(digits, leading ?? '0')
	return s
}

function dec(x, d) { return x.toFixed(d) }

// callbacks -----------------------------------------------------------------

let noop = function() {}
let return_true = function() { return true; }
let return_false = function() { return false; }
let return_arg = function(arg) { return arg; }

function wrap(inherited, func) {
	inherited = inherited || noop
	return function(...args) {
		return func.call(this, inherited, ...args)
	}
}

function do_before(inherited, func) {
	if (!func) return inherited
	return repl(inherited, noop) && function(...args) {
		func.call(this, ...args)
		inherited.call(this, ...args)
	} || func
}

function do_after(inherited, func) {
	if (!func) return inherited
	return repl(inherited, noop) && function(...args) {
		inherited.call(this, ...args)
		func.call(this, ...args)
	} || func
}

// logging and errors --------------------------------------------------------

let pr    = console.error
let _     = console.error
let debug = console.debug
let trace = console.trace

// warnings and errors are sent to the server in batches, one entry per
// warning message or per error throw site, with a repeat count.
let max_log_entries = 100
let max_log_stack_frames = 5
let log_entries = new Map() // {key -> {severity:, message:, count:}}
let dropped_log_entry_count = 0 // entries over max_log_entries since last flush
let send_log_entries = noop // app hook: f(entries, dropped_log_entry_count)

function flush_log_entries() {
	let entries = [...log_entries.values()]
	let dropped = dropped_log_entry_count
	log_entries.clear()
	dropped_log_entry_count = 0
	glue.send_log_entries(entries, dropped)
}
let flush_log_entries_after = timer(flush_log_entries)

addEventListener('pagehide', function() {
	if (!flush_log_entries_after('?'))
		return
	flush_log_entries_after(null)
	flush_log_entries()
})

function add_log_entry(key, severity, message) {
	let entry = log_entries.get(key)
	if (entry) {
		entry.count++
	} else if (log_entries.size < max_log_entries) {
		log_entries.set(key, {severity: severity, message: message, count: 1})
	} else {
		dropped_log_entry_count++
	}
	if (!flush_log_entries_after('?'))
		flush_log_entries_after(5)
}

function warn(...args) {
	console.warn(...args)
	let message = args.join(' ')
	add_log_entry(message, 'warn', message)
}

// errors are keyed by their first stack frame because their messages can
// contain changing values.
function add_error_log_entry(err) {
	if (!(err instanceof Error)) {
		let message = String(err)
		add_log_entry(message, 'ERROR', message)
		return
	}
	// V8 starts the stack with the error's name and message; Firefox and
	// Safari start it with the first frame.
	let header = String(err)
	let stack = err.stack ?? ''
	let frames = stack.startsWith(header) ? stack.slice(header.length) : stack
	frames = frames.trimStart()
	let nl_i = frames.indexOf('\n')
	let first_frame = nl_i == -1 ? frames : frames.slice(0, nl_i)
	// only the first frames are sent so that a full batch fits in a beacon.
	let end_i = nl_i
	for (let i = 1; i < max_log_stack_frames && end_i != -1; i++)
		end_i = frames.indexOf('\n', end_i + 1)
	let sent_frames = end_i == -1 ? frames : frames.slice(0, end_i)
	add_log_entry(first_frame || header, 'ERROR', header + '\n' + sent_frames)
}

function log_error(err) {
	console.error(err)
	add_error_log_entry(err)
}

// the browser prints these to the console itself.
addEventListener('error', function(ev) {
	add_error_log_entry(ev.error ?? ev.message)
})
addEventListener('unhandledrejection', function(ev) {
	add_error_log_entry(ev.reason)
})

function warn_if(v, ...args) {
	if (v)
		warn(...args)
	return v
}

let warns = {}
function warn_once(...args) {
	let k = [...args].join(' ')
	if (warns[k]) return
	warns[k] = 1
	warn(...args)
}

window.DEBUG_SNAP_NUMS = 1
function snap_nums(a) {
	if (!DEBUG_SNAP_NUMS) return a
	return a.map(v => isnum(v) ? snap(v, 0.01) : v)
}

function assert(ret, ...args) {
	if (!ret) {
		let err = new Error(args.length ? args.join('') : 'assertion failed')
		// start the stack at the caller so that each assert gets its own
		// error log entry.
		Error.captureStackTrace(err, assert)
		throw err
	}
	return ret
}

function check(v, ...args) {
	if (!v) log(...args)
	return v
}

window.DEBUG_LOG = 0

function log(...args) {
	if (!DEBUG_LOG) return
	console.log(...snap_nums(args))
}

let log_level = 0 // current console group depth
let log_off_level // console group depth at which to enable logging

function push_log(...args) {
	log_level++
	if (DEBUG_LOG) // Collapsed
		console.groupCollapsed(...args)
}

function pop_log(...args) {
	if (DEBUG_LOG) {
		log(...args)
		console.groupEnd()
	}
	log_level--
	if (log_off_level === log_level) {
		log_off_level = null
		DEBUG_LOG = true
	}
}

function push_log_if(cond, ...args) {
	if (!cond && DEBUG_LOG) {
		log_off_level = log_level
		DEBUG_LOG = false
	}
	push_log(...args)
}

let next_id = {} // {prefix -> last generated id}

window.DEBUG_GEN_ID = 1

function gen_id(k) {
	if (!DEBUG_GEN_ID)
		return null
	if (!next_id[k])
		next_id[k] = 1
	else
		next_id[k]++
	return next_id[k]
}

/* extending built-in objects ------------------------------------------------

NOTE: built-in methods are actually "data properties" that shadow normal
methods so if we want to override a method we need to replace the property.
These special kinds of methods are also non-enumerable, unlike normal
methods, which is useful if we want to extend Object without injecting
enumerables into it (which changes Object.keys() and `for in` loops).

*/

// extend an object with a property, checking for upstream name clashes.
// NOTE: shadows both instance and prototype fields.
function property(cls, prop, get, set) {
	prop = prop.trim()
	let proto = cls.prototype || cls
	if (prop in proto)
		assert(false, cls.constructor.name, '.', prop,
			' already exists and it\'s set to: ', proto[prop])
	let descriptor = isobject(get) ? get : {get: get, set: set}
	Object.defineProperty(proto, prop, descriptor)
}

// extend an object with a method, checking for upstream name clashes.
// NOTE: shadows both instance and prototype methods!
function method(cls, meth, func) {
	property(cls, meth, {
		value: func,
		enumerable: false,
	})
}

// override a method, with the ability to override a built-in method.
function override(cls, meth, func) {
	let proto = cls.prototype || cls
	let inherited = proto[meth]
	assert(inherited, cls.type || cls.name, '.', meth, ' does not exist')
	function wrapper(...args) {
		return func.call(this, inherited, ...args)
	}
	Object.defineProperty(proto, meth, {
		value: wrapper,
		enumerable: false,
	})
}

function getRecursivePropertyDescriptor(obj, key) {
	return Object.prototype.hasOwnProperty.call(obj, key)
		? Object.getOwnPropertyDescriptor(obj, key)
		: getRecursivePropertyDescriptor(Object.getPrototypeOf(obj), key)
}
function getPropertyDescriptor(obj, key) {
	return key in obj && getRecursivePropertyDescriptor(obj, key)
}

function alias(cls, new_name, old_name) {
	let proto = cls.prototype || cls
	let d = getPropertyDescriptor(proto, old_name)
	assert(d, cls.type || cls.name, '.', old_name, ' does not exist')
	Object.defineProperty(proto, new_name, d)
}

function callable_constructor(cons) {
	let name = cons.name
	let f = {[name]: function(...args) { return new cons(...args) }}[name]
	f.class = cons
	return f
}

function inherit_properties(cons, super_cons) {
	super_cons ??= Object.getPrototypeOf(cons)
	let child_methods = cons.prototype
	let super_methods = super_cons.prototype
	// copy super's methods to child.
	for (let k of Object.getOwnPropertyNames(super_methods))
		if (!(k in child_methods)) { // not overridden
			let desc = Object.getOwnPropertyDescriptor(super_methods, k)
			Object.defineProperty(child_methods, k, desc)
		}
	return cons
}

// strings -------------------------------------------------------------------

// usage:
//	 subst('{1} of {0}', total, current)
//	 subst('{1} of {0}', [total, current])
//	 subst('{1} of {0:foo:foos}', [total, current])
//	 subst('{current} of {total}', {'current': current, 'total': total})

function subst(s, ...args) {
	if (!args.length)
		return s.valueOf()
	if (isarray(args[0]))
		args = args[0]
	if (isobject(args[0]))
		args = args[0]
	return s.replace(/{(\w+)\:(\w+)\:(\w+)}/g, function(match, s, singular, plural) {
		let v = num(args[s])
		return v != null ? v + ' ' + (v > 1 ? plural : singular) : s
	}).replace(/{([\w\:]+)}/g, (match, s) => args[s])
}

function starts (s, s1) { return s.startsWith(s1) }

function ends   (s, s1) { return s.endsWith  (s1) }
let upper  = s => s.toUpperCase()
let upper2 = s => ' ' + s.slice(1).toUpperCase()
let capitalize = s => s.charAt(0).toUpperCase() + s.slice(1)
function display_name(s) {
	return s.replace(/[\w]/, upper).replace(/(_[\w])/g, upper2)
}

let accents_re = /\p{M}/gu
let fold_text = s => s.normalize('NFD').replace(accents_re, '').toLowerCase()

let regexp_special_re = /[.*+?^${}()|[\]\\]/g
function escape_regexp(s) {
	return s.replace(regexp_special_re, '\\$&')
}

// concat args, skipping null ones. returns null if all args are null.
let non_null = s => s != null
function catany(sep, ...args) {
	if (args.length == 0)
		return null
	if (args.length == 1)
		return args[0] != null ? args[0] : null
	else if (args.length == 2)
		return (
			  args[0] != null && args[1] != null ? args[0] + sep + args[1]
			: args[0] != null ? args[0]
			: args[1] != null ? args[1]
			: null
		)
	let a = args.filter(non_null)
	return a.length ? a.join(sep) : null
}

function words(s) {
	if (!isstr(s)) return s
	s = s.trim()
	if (!s) return []
	return s.split(/\s+/)
}

function captures(s, re) {
	let m = s.match(re)
	if (m) m.shift()
	return m || empty_array
}

// 2x faster than TextEncoder().encode().length
let utf8_len_buf = new Uint8Array(0)
function utf8_len(s) {
	let max_n = s.length * 3
	if (utf8_len_buf.length < max_n)
		utf8_len_buf = new Uint8Array(nextpow2(max_n))
	return tenc.encodeInto(s, utf8_len_buf).written
}

// arrays --------------------------------------------------------------------

// NOTE: new Array(N) preallocates N elements while new Array(N, M) creates [N, M]
// that's why we settle on the first form which doesn't have an alternative.
let array = (N) => new Array(N ?? 0)

let empty_array = []

function array_resize(a, n, v) {
	if (n < a.length)
		a.length = n
	else
		while (a.length < n)
			a.push(v)
	return a
}

function extend(a, a1) {
	let i0 = a.length
	let n = a1.length
	for (let i = 0; i < n; i++)
		a[i0+i] = a1[i]
	return a
}

function array_set(a, a1) {
	let n = a1.length
	a.length = min(a.length, n)
	for (let i = 0; i < n; i++)
		a[i] = a1[i]
	return a
}

function array_equals(a1, a2, i1, i2) {
	i1 = i1 ?? 0
	i2 = i2 ?? max(a1.length, a2.length)
	if (i2 > min(a1.length, a2.length))
		return false
	for (let i = i1; i < i2; i++)
		if (a1[i] !== a2[i])
			return false
	return true
}

function insert(a, i, v) {
	if (i == null)
		a.push(v)
	else if (i >= a.length)
		a[i] = v
	else
		a.splice(i, 0, v)
	return a
}

function remove(a, i) {
	return a.splice(i, 1)[0]
}

function insert_n(a, i0, n) {
	if (n <= 0) return
	let len_before = a.length
	array_resize(a, len_before + n)
	for (let i = len_before - 1; i >= i0; i--)
		a[i + n] = a[i]
}

function remove_n(a, i0, n) {
	if (n <= 0) return
	let len = a.length
	n = min(n, len - i0)
	for (let i = i0 + n; i < len; i++)
		a[i - n] = a[i]
	a.length = len - n
}

function remove_value(a, v) {
	let i = a.indexOf(v)
	if (i != -1)
		a.splice(i, 1)
	return i
}

function replace_value(a, v0, v1) {
	let i = a.indexOf(v0)
	if (i >= 0)
		a[i] = v1
	return i
}

// NOTE: inside cond(), a[0..j-1] are kept values so far, a[j..i-1] are some
// but *not all* of the removed values, a[i..a.length-1] are untested values,
// so be very careful how you read the array inside cond().
function remove_values(a, cond) {
	let i = 0, j = 0
	while (i < a.length) {
		let v = a[i]
		if (!cond(v, i, a, j))
			a[j++] = v
		i++
	}
	a.length = j
	return a
}

// move the n elements at i1 to a new position which is an index in the
// array as it stands after the removal of the elements to be moved,
// or, if using `before` flag, before the removal of the elements to be moved.
function array_move(a, i1, n, insert_i, before) {
	if (before && insert_i > i1)
		insert_i--
	let moved = a.slice(i1, i1 + n)
	// only the elements between source and destination shift, by n.
	if (insert_i < i1)
		for (let i = i1 - 1; i >= insert_i; i--)
			a[i + n] = a[i]
	else
		for (let i = i1 + n; i < insert_i + n; i++)
			a[i - n] = a[i]
	for (let i = 0; i < n; i++)
		a[insert_i + i] = moved[i]
	return insert_i
}

// binary search for an insert position that keeps the array sorted.
// using '<' gives the first insert position, while '<=' gives the last.
let cmps = {}
cmps['<' ] = (a, i, v) => a[i] <  v
cmps['>' ] = (a, i, v) => a[i] >  v
cmps['<='] = (a, i, v) => a[i] <= v
cmps['>='] = (a, i, v) => a[i] >= v
function binsearch(a, v, cmp, i1, i2) {
	let lo = (i1 ?? 0) - 1
	let hi = (i2 ?? a.length)
	cmp = cmps[cmp || '<'] || cmp
	while (lo + 1 < hi) {
		let mid = (lo + hi) >> 1
		if (cmp(a, mid, v))
			lo = mid
		else
			hi = mid
	}
	return hi
}

// NOTE: equal values need to clumped together, otherwise sorting is irrelevant.
function uniq_sorted(a) {
	return remove_values(a, function(v, i, a) {
		return i && v == a[i-1]
	})
}

function *group_sorted(a, eq_cond, i1, i2) {
	i1 ??= 0
	i2 ??= a.length
	let i0 = i1
	let i = i0 + 1
	if (i1 >= i2)
		return
	while (i < i2) {
		if (!eq_cond(a[i], a[i-1])) {
			yield [i0, i]
			i0 = i
		}
		i++
	}
	yield [i0, i2]
}

// hash maps -----------------------------------------------------------------

let obj = () => Object.create(null)
let set = (iter) => new Set(iter)
let map = (iter) => new Map(iter)

function set_equals(s1, s2, same_order) {
	if (s1.size != s2.size)
		return false
	if (same_order) {
		let it1 = s1.values()
		let it2 = s2.values()
		for (let i = 0, n = s1.size; i < n; i++) {
			let v1 = it1.next().value
			let v2 = it2.next().value
			if (v1 != v2)
				return false
		}
	} else {
		for (let k1 of s1)
			if (!s2.has(k1))
				return false
	}
	return true
}

function set_toarray(s) {
	return Array.from(s)
}

let empty_obj = obj() // use for maps where keys can be anything
let empty_set = set()
let empty = {} // use for objects where you need object semantics (__proto__, etc.)

let keys = Object.keys

let assign = Object.assign
let entries = Object.entries

// like Object.assign() but skips assigning `undefined` values.
function assign_opt(dt, ...ts) {
	for (let t of ts)
		if (t != null)
			for (let k in t)
				if (!t.hasOwnProperty || t.hasOwnProperty(k))
					if (t[k] !== undefined)
						dt[k] = t[k]
	return dt
}

function attr(t, k, cons) {
	cons = cons || obj
	let v = (t instanceof Map) ? t.get(k) : t[k]
	if (v === undefined) {
		v = cons()
		if (t instanceof Map)
			t.set(k, v)
		else
			t[k] = v
	}
	return v
}

// TOOD: multi-arg memoize.
function memoize(f) {
	let t = new Map()
	return function(x) {
		if (t.has(x))
			return t.get(x)
		else {
			let y = f(x)
			t.set(x, y)
			return y
		}
	}
}

function count_keys(t, max_n) {
	let n = 0
	for (let k in t) {
		if (!t.hasOwnProperty(k))
			continue
		if (n === max_n)
			break
		n++
	}
	return n
}

// typed arrays --------------------------------------------------------------

let f32arr = Float32Array
let i8arr  = Int8Array
let u8arr  = Uint8Array
let i16arr = Int16Array
let u16arr = Uint16Array
let i32arr = Int32Array
let u32arr = Uint32Array

function max_index_from_array(a) {
	if (a.max_index != null) // hint
		return a.max_index
	let max_idx = 0
	for (let idx of a)
		max_idx = max(max_idx, idx)
	return max_idx
}

function arr_type_from_max_index(max_idx) {
	return max_idx > 65535 && u32arr || max_idx > 255 && u16arr || u8arr
}

// for inferring the data type of gl.ELEMENT_ARRAY_BUFFER VBOs.
function index_arr_type(arg) {
	if (isnum(arg)) // max_idx
		return arr_type_from_max_index(arg)
	if (isarray(arg)) // [...]
		return arr_type_from_max_index(max_index_from_array(arg))
	if (arg.BYTES_PER_ELEMENT) // arr | arr_type
		return arg.constructor.prototype == Object.getPrototypeOf(arg) ? arg.constructor : arg
	return assert(arg, 'arr_type required')
}

class dyn_arr_class {

	// NOTE: `nc` is "number of components" useful for storing compound values
	// without having to compute offsets and lengths manually.

	constructor(arr_type, data_or_cap, nc) {
		this.arr_type = arr_type
		this.nc = nc || 1
		this.inv_nc = 1 / this.nc
		this.array = null
		this.invalid = false
		this.invalid_offset1 = null
		this.invalid_offset2 = null

		if (data_or_cap != null) {
			if (isnum(data_or_cap)) {
				let cap = data_or_cap
				this.grow(cap, false, false)
			} else if (data_or_cap) {
				let data = data_or_cap
				let data_len = data.length * this.inv_nc
				assert(data_len == floor(data_len), 'source array length not multiple of ', this.nc)
				this.array = data
				this.array.len = data_len
			}
		}

	}

	grow(cap, preserve_contents, pow2) {
		cap = max(0, cap)
		if (this.capacity < cap) {
			if (pow2 !== false)
				cap = nextpow2(cap)
			let array = new this.arr_type(cap * this.nc)
			array.nc = this.nc
			array.len = this.len
			if (preserve_contents !== false && this.array)
				array.set(this.array.subarray(0, this.len * this.nc))
			this.array = array
		}
		return this
	}

	grow_type(arg, preserve_contents) {
		let arr_type1 = index_arr_type(arg)
		if (arr_type1.BYTES_PER_ELEMENT <= this.arr_type.BYTES_PER_ELEMENT)
			return
		if (this.array) {
			let this_len = this.len
			let array1 = new arr_type1(this.capacity)
			if (preserve_contents !== false)
				for (let i = 0, n = this_len * this.nc; i < n; i++)
					array1[i] = this.array[i]
			array1.nc = this.nc
			array1.len = this_len
			this.array = array1
		}
		this.arr_type = arr_type1
		return this
	}

	set(offset, data, len, data_offset) {

		// check/clamp/slice source.
		data_offset = data_offset || 0
		let data_len
		if (data.nc != null) {
			assert(data.nc == this.nc, 'source array nc is ', data.nc, ' expected ', this.nc)
			data_len = data.len ?? data.length
		} else {
			data_len = data.length * this.inv_nc
			assert(data_len == floor(data_len), 'source array length not multiple of ', this.nc)
		}
		assert(data_offset >= 0 && data_offset <= data_len, 'source offset out of range')
		len = clamp(len ?? 1/0, 0, data_len - data_offset)
		if (data_offset != 0 || len != data_len) // gotta make garbage here...
			data = data.subarray(data_offset * this.nc, (data_offset + len) * this.nc)

		assert(offset >= 0, 'offset out of range')

		this.setlen(max(this.len, offset + len))
		this.array.set(data, offset * this.nc)
		this.invalidate(offset, len)

		return this
	}

	remove(offset, len) {
		assert(offset >= 0, 'offset out of range')
		len = max(0, min(len ?? 1, this.len - offset))
		if (len == 0)
			return
		for (let a = this.array, o1 = offset, o2 = offset + len, i = 0; i < len; i++)
			a[o1+i] = a[o2+i]
		this._len -= len
		this.invalidate(offset)
		return this
	}

	setlen(len) {
		len = max(0, len)
		let arr = this.grow(len).array
		if (arr)
			arr.len = len
		if (this.invalid) {
			this.invalid_offset1 = min(this.invalid_offset1, len)
			this.invalid_offset2 = min(this.invalid_offset2, len)
		}
		return this
	}

	invalidate(offset, len) {
		let o1 = max(0, offset ?? 0)
		len = max(0, len ?? 1/0)
		let o2 = min(o1 + len, this.len)
		o1 = min(this.invalid_offset1 ??  1/0, o1)
		o2 = max(this.invalid_offset2 ?? -1/0, o2)
		this.invalid = true
		this.invalid_offset1 = o1
		this.invalid_offset2 = o2
		return this
	}

	validate() {
		this.invalid = false
		this.invalid_offset1 = null
		this.invalid_offset2 = null
	}

}

property(dyn_arr_class, 'capacity',
	function() { return this.array ? this.array.length * this.inv_nc : 0 },
)

property(dyn_arr_class, 'len',
	function() { return this.array ? this.array.len : 0 },
	function(len) { this.setlen(len) }
)
alias(dyn_arr_class, 'length', 'len') // for familiarity

function dyn_arr(arr_type, data_or_cap, nc) {
	return new dyn_arr_class(arr_type, data_or_cap, nc)
}
dyn_arr.index_arr_type = index_arr_type

function dyn_arr_func(arr_type) {
	return function(data_or_cap, nc) {
		return new dyn_arr_class(arr_type, data_or_cap, nc)
	}
}
let dyn_f32arr = dyn_arr_func(f32arr)
let dyn_i8arr  = dyn_arr_func(i8arr)
let dyn_u8arr  = dyn_arr_func(u8arr)
let dyn_i16arr = dyn_arr_func(i16arr)
let dyn_u16arr = dyn_arr_func(u16arr)
let dyn_i32arr = dyn_arr_func(i32arr)
let dyn_u32arr = dyn_arr_func(u32arr)

// data structures -----------------------------------------------------------

// NOTE: if you don't call free(), the garbage collector still works to free
// the object (as long as the destructor doesn't involve clearing up external
// references like calling removeEventListener()) because alloc() doesn't keep
// a reference to the object. In this case a freelist is just an optimization
// and doesn't create a leak hazard (it does create a "dirty object" hazard
// though so always clean up the object before releasing it to the freelist).
function freelist(create) {
	let fl = []
	fl.alloc = function() {
		return this.pop() || create()
	}
	fl.free = function(e) {
		this.push(e)
	}
	return fl
}

// timestamps ----------------------------------------------------------------

let _d = new Date() // public temporary date object.

// NOTE: months start at 1, and seconds can be fractionary.
function time(y, m, d, H, M, s, local) {
	if (isnum(y)) {
		_d.setTime(0) // necessary to reset the time first!
		s = s || 0
		if (local) {
			_d.setFullYear(y, (m ?? 1) - 1, d ?? 1)
			_d.setHours(H ?? 0, M ?? 0, s, (s - floor(s)) * 1000)
		} else {
			_d.setUTCFullYear(y)
			_d.setUTCMonth((m ?? 1) - 1)
			_d.setUTCDate(d ?? 1)
			_d.setUTCHours(H ?? 0)
			_d.setUTCMinutes(M ?? 0)
			_d.setUTCSeconds(s)
			_d.setUTCMilliseconds((s - floor(s)) * 1000)
		}
		return _d.valueOf() / 1000
	} else if (isstr(y)) {
		return Date.parse(y) / 1000
	} else if (y == null) {
		return Date.now() / 1000
	} else {
		assert(false)
	}
}

// get the time at the start of the day of a given time, plus/minus a number of days.
function day(t, offset, local) {
	if (t == null) return null
	_d.setTime(t * 1000)
	if (local) {
		_d.setMilliseconds(0)
		_d.setSeconds(0)
		_d.setMinutes(0)
		_d.setHours(0)
		_d.setDate(_d.getDate() + (offset || 0))
	} else {
		_d.setUTCMilliseconds(0)
		_d.setUTCSeconds(0)
		_d.setUTCMinutes(0)
		_d.setUTCHours(0)
		_d.setUTCDate(_d.getUTCDate() + (offset || 0))
	}
	return _d.valueOf() / 1000
}

// get the time at the start of the month of a given time, plus/minus a number of months.
function month(t, offset, local) {
	if (t == null) return null
	_d.setTime(t * 1000)
	if (local) {
		_d.setMilliseconds(0)
		_d.setSeconds(0)
		_d.setMinutes(0)
		_d.setHours(0)
		_d.setDate(1)
		_d.setMonth(_d.getMonth() + (offset || 0))
	} else {
		_d.setUTCMilliseconds(0)
		_d.setUTCSeconds(0)
		_d.setUTCMinutes(0)
		_d.setUTCHours(0)
		_d.setUTCDate(1)
		_d.setUTCMonth(_d.getUTCMonth() + (offset || 0))
	}
	return _d.valueOf() / 1000
}

// get the time at the start of the year of a given time, plus/minus a number of years.
function year(t, offset, local) {
	if (t == null) return null
	_d.setTime(t * 1000)
	if (local) {
		_d.setMilliseconds(0)
		_d.setSeconds(0)
		_d.setMinutes(0)
		_d.setHours(0)
		_d.setDate(1)
		_d.setMonth(0)
		_d.setFullYear(_d.getFullYear() + (offset || 0))
	} else {
		_d.setUTCMilliseconds(0)
		_d.setUTCSeconds(0)
		_d.setUTCMinutes(0)
		_d.setUTCHours(0)
		_d.setUTCDate(1)
		_d.setUTCMonth(0)
		_d.setUTCFullYear(_d.getUTCFullYear() + (offset || 0))
	}
	return _d.valueOf() / 1000
}

// get the time at the start of the week of a given time, plus/minus a number of weeks.
function week(t, offset, country, local) {
	if (t == null) return null
	_d.setTime(t * 1000)
	if (local) {
		_d.setMilliseconds(0)
		_d.setSeconds(0)
		_d.setMinutes(0)
		_d.setHours(0)
		let days = -_d.getDay() + week_start_offset(country)
		if (days > 0) days -= 7
		_d.setDate(_d.getDate() + days + (offset || 0) * 7)
	} else {
		_d.setUTCMilliseconds(0)
		_d.setUTCSeconds(0)
		_d.setUTCMinutes(0)
		_d.setUTCHours(0)
		let days = -_d.getUTCDay() + week_start_offset(country)
		if (days > 0) days -= 7
		_d.setUTCDate(_d.getUTCDate() + days + (offset || 0) * 7)
	}
	return _d.valueOf() / 1000
}

function days(dt) {
	if (dt == null) return null
	return dt / (3600 * 24)
}

function year_of      (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getFullYear() : _d.getUTCFullYear() }
function month_of     (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getMonth()+1  : _d.getUTCMonth()+1  }
function week_day_of  (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getDay     () : _d.getUTCDay     () }
function month_day_of (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getDate    () : _d.getUTCDate    () }
function hours_of     (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getHours   () : _d.getUTCHours   () }
function minutes_of   (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getMinutes () : _d.getUTCMinutes () }
function seconds_of   (t, local) { if (t == null) return null; _d.setTime(t * 1000); return local ? _d.getSeconds () : _d.getUTCSeconds () }

let weekday_names = memoize(function(locale1) {
	let wd = {short: obj(), long: obj()}
	for (let i = 0; i < 7; i++) {
		_d.setTime(1000 * 3600 * 24 * (3 + i))
		for (let how of ['short', 'long'])
			wd[how][i] = _d.toLocaleDateString(locale1 || locale(), {weekday: how, timeZone: 'UTC'})
	}
	return wd
})
function weekday_name(t, how, locale1) {
	if (t == null) return null
	_d.setTime(t * 1000)
	let wd = _d.getDay()
	return weekday_names(locale1 || locale())[how || 'short'][wd]
}

function month_name(t, how, locale1) {
	if (t == null) return null
	_d.setTime(t * 1000)
	return _d.toLocaleDateString(locale1 || locale(), {month: how || 'short'})
}

function month_year(t, how, locale1) {
	if (t == null) return null
	_d.setTime(t * 1000)
	return _d.toLocaleDateString(locale1 || locale(), {month: how || 'short', year: 'numeric'})
}

let wso = { // fri:1, sat:2, sun:3
	MV:1,
	AE:2,AF:2,BH:2,DJ:2,DZ:2,EG:2,IQ:2,IR:2,JO:2,KW:2,LY:2,OM:2,QA:2,SD:2,SY:2,
	AG:3,AS:3,AU:3,BD:3,BR:3,BS:3,BT:3,BW:3,BZ:3,CA:3,CN:3,CO:3,DM:3,DO:3,ET:3,
	GT:3,GU:3,HK:3,HN:3,ID:3,IL:3,IN:3,JM:3,JP:3,KE:3,KH:3,KR:3,LA:3,MH:3,MM:3,
	MO:3,MT:3,MX:3,MZ:3,NI:3,NP:3,PA:3,PE:3,PH:3,PK:3,PR:3,PT:3,PY:3,SA:3,SG:3,
	SV:3,TH:3,TT:3,TW:3,UM:3,US:3,VE:3,VI:3,WS:3,YE:3,ZA:3,ZW:3,
}
function week_start_offset(country1) {
	return (wso[country1 || country()] || 4) - 3
}

// NOTE: the parsers accept negative numbers in time positions to allow
// decrementing past zero, eg. `01:-1` => `00:59`. We don't allow that in
// dates because the date separator can be '-'.

let time_re = /(\-?\d+)\s*:\s*(\-?\d+)\s*(?::\s*(\-?\d+))?\s*(?:[\:\.]\s*(\-?)(\d+))?/;
let date_re = /(\d+)\s*[\-\/\.,\s]\s*(\d+)\s*[\-\/\.,\s]\s*(\d+)/;
let timeonly_re = new RegExp('^\\s*' + time_re.source + '\\s*$')
let datetime_re = new RegExp('^\\s*' + date_re.source + '(?:\\s+' + time_re.source + '\\s*)?$')

// NOTE: validate=false accepts any timestamp including negative values but still
// mods the input to the [0..24h) interval.
// NOTE: specifying less precision ignores precision parts, doesn't validate them.
// NOTE: returns undefined for failure like num().
function parse_timeofday(s, validate, precision) {
	let t = s
	if (isstr(s)) {
		let tm = timeonly_re.exec(s)
		if (!tm)
			return
		precision = precision || 'ms' // defaults to highest
		let with_s  = precision == 's' || precision == 'ms'
		let with_ms = precision == 'ms'
		let H = num(tm[1])
		let M = num(tm[2])
		let S = with_s && num(tm[3]) || 0
		let fs = with_ms && tm[5] || ''
		let f = with_ms && (tm[4] ? -1 : 1) * (num(fs) ?? 0) / 10**fs.length || 0
		t = H * 3600 + M * 60 + S + f
		if (validate)
			if (hours_of(t) != H || minutes_of(t) != M || (with_s && seconds_of(t) != S))
				return
	}
	if (validate) {
		if (t < 0 || t >= 3600 * 24)
			return
	} else {
		t = mod(t, 3600 * 24)
	}
	return t
}

let date_parts = memoize(function(locale) {
	if (locale == 'SQL') { // yyyy-mm-dd
		let m = {type: 'literal', value: '-'}
		return [{type: 'year'}, m, {type: 'month', value: 'xx'}, m, {type: 'day', value: 'xx'}]
	}
	let dtf = new Intl.DateTimeFormat(locale)
	return dtf.formatToParts(0)
})

// NOTE: returns undefined for failure like num().
let date_parser = memoize(function(locale) {
	let yi, mi, di
	let i = 1
	for (let p of date_parts(locale)) {
		if (p.type == 'day'  ) di = i++
		if (p.type == 'month') mi = i++
		if (p.type == 'year' ) yi = i++
	}
	if (i != 4) { // failed? default to `m d y`
		mi = 1; di = 2; yi = 3
	}
	return function(s, validate, precision, local) {
		let dm = datetime_re.exec(s)
		if (!dm)
			return
		precision = precision || 'ms' // defaults to highest
		let with_time = precision != 'd'
		let with_s    = precision == 's' || precision == 'ms'
		let with_ms   = precision == 'ms'
		let y = num(dm[yi])
		let m = num(dm[mi])
		let d = num(dm[di])
		let H = with_time && num(dm[3+1]) || 0
		let M = with_time && num(dm[3+2]) || 0
		let S = with_s && num(dm[3+3]) || 0
		let fs = with_ms && dm[3+5] || ''
		let f = with_ms && (dm[3+4] ? -1 : 1) * (num(fs) ?? 0) / 10**fs.length || 0
		let t = time(y, m, d, H, M, S, local) + f
		if (validate)
			if (
				year_of(t, local) != y
				|| month_of(t, local) != m
				|| month_day_of(t, local) != d
				|| (with_time && hours_of(t, local) != H)
				|| (with_time && minutes_of(t, local) != M)
				|| (with_s && seconds_of(t, local) != S)
			) return
		return t
	}
})
function parse_date(s, locale1, validate, precision, local) {
	return isstr(s) ? date_parser(locale1 || locale())(s, validate, precision, local) : s
}

let a1 = [0, ':', 0, ':', 0]
let a2 = [0, ':', 0]
let seconds_format = new Intl.NumberFormat('nu', {
	minimumIntegerDigits: 2,
	maximumFractionDigits: 6, // mySQL-compatible
})
function format_timeofday(t, precision) {
	let with_s  = precision == 's' || precision == 'ms'
	let with_ms = precision == 'ms'
	let H = floor(t / 3600)
	let M = floor(t / 60) % 60
	let Sf = t % 60
	let S = floor(Sf)
	if (with_s) {
		if (H < 10) H = '0'+H
		if (M < 10) M = '0'+M
		if (S < 10) S = '0'+S
		a1[0] = H
		a1[2] = M
		a1[4] = (with_ms && Sf != S) ? seconds_format.format(Sf) : S
		return a1.join('')
	} else {
		if (H < 10) H = '0'+H
		if (M < 10) M = '0'+M
		a2[0] = H
		a2[2] = M
		return a2.join('')
	}
}

let date_formatter = memoize(function(locale) {
	let a = []
	let yi, mi, di, Hi, Mi, Si
	let dd, md
	let i = 0
	for (let p of date_parts(locale)) {
		if (p.type == 'day'    ) { dd = p.value.length; di = i++; }
		if (p.type == 'month'  ) { md = p.value.length; mi = i++; }
		if (p.type == 'year'   ) yi = i++
		if (p.type == 'literal') a[i++] = p.value
	}
	let a1 = a.slice()
	a1[i++] = ' '
	Hi = i++; a1[i++] = ':'
	Mi = i++; a1[i++] = ':'
	Si = i++;
	let a2 = a1.slice(0, -2) // without seconds
	return function(t, precision, local) {
		let with_time = precision != 'd'
		let with_s    = precision == 's' || precision == 'ms'
		let with_ms   = precision == 'ms'
		// if this is slow, see
		//   http://git.musl-libc.org/cgit/musl/tree/src/time/__secs_to_tm.c?h=v0.9.15
		_d.setTime(t * 1000)
		let y, m, d, H, M, S
		if (local) {
			y = _d.getFullYear()
			m = _d.getMonth() + 1
			d = _d.getDate()
			H = _d.getHours()
			M = _d.getMinutes()
			S = _d.getSeconds()
		} else {
			y = _d.getUTCFullYear()
			m = _d.getUTCMonth() + 1
			d = _d.getUTCDate()
			H = _d.getUTCHours()
			M = _d.getUTCMinutes()
			S = _d.getUTCSeconds()
		}
		let Sf = S + t - floor(t)
		if (m < 10 && md > 1) m = '0'+m
		if (d < 10 && dd > 1) d = '0'+d
		if (with_s) {
			if (H < 10) H = '0'+H
			if (M < 10) M = '0'+M
			if (S < 10) S = '0'+S
			a1[yi] = y
			a1[mi] = m
			a1[di] = d
			a1[Hi] = H
			a1[Mi] = M
			a1[Si] = (with_ms && Sf != S) ? seconds_format.format(Sf) : S
			return a1.join('')
		} else if (with_time) {
			if (H < 10) H = '0'+H
			if (M < 10) M = '0'+M
			a2[yi] = y
			a2[mi] = m
			a2[di] = d
			a2[Hi] = H
			a2[Mi] = M
			return a2.join('')
		} else {
			a[yi] = y
         a[mi] = m
         a[di] = d
			return a.join('')
		}
	}
})
function format_date(t, locale1, precision, local) {
	return date_formatter(locale1 || locale())(t, precision, local)
}

// duration parsing & formatting ---------------------------------------------

let format_duration
{
let a = []
format_duration = function(ss, format) {  // approx[+s] | long | null
	let s = abs(ss)
	if (format == 'approx') {
		if (s > 2 * 365 * 24 * 3600)
			return S('n_years', '{0} years', dec(ss / (365 * 24 * 3600)))
		else if (s > 2 * 30.5 * 24 * 3600)
			return S('n_months', '{0} months', dec(ss / (30.5 * 24 * 3600)))
		else if (s > 1.5 * 24 * 3600)
			return S('n_days', '{0} days', dec(ss / (24 * 3600)))
		else if (s > 2 * 3600)
			return S('n_hours', '{0} hours', dec(ss / 3600))
		else if (s > 2 * 60)
			return S('n_minutes', '{0} minutes', dec(ss / 60))
		else if (s >= 60)
			return S('one_minute', '1 minute')
		else if (format == 'approx+s')
			return S('n_seconds', '{0} seconds', dec(ss))
		else
			return S('seconds', 'seconds')
	} else {
		let d = floor(s / (24 * 3600))
		s -= d * 24 * 3600
		let h = floor(s / 3600)
		s -= h * 3600
		let m = floor(s / 60)
		s -= m * 60
		s = floor(s)
		a.length = 0
		if (format == 'long') {
			if (d) { a.push(d); a.push(abs(d) > 1 ? S('days'   , 'days'   ) : S('day'   , 'day'   )); }
			if (h) { a.push(h); a.push(abs(d) > 1 ? S('hours'  , 'hours'  ) : S('hour'  , 'hour'  )); }
			if (m) { a.push(m); a.push(abs(d) > 1 ? S('minutes', 'minutes') : S('minute', 'minute')); }
			if (s || !a.length) { a.push(s); a.push(S('seconds', 'seconds')); }
			return (ss < 0 ? '-' : '') + a.join(' ')
		} else {
			if (d               ) { a.push(d                               + S('days_short'   , 'd')); }
			if (d || h          ) { a.push(format_base(h, 10, d           ? 2 : 0) + S('hours_short'  , 'h')); }
			if (d || h || m     ) { a.push(format_base(m, 10, d || h      ? 2 : 0) + S('minutes_short', 'm')); }
			if (1               ) { a.push(format_base(s, 10, d || h || m ? 2 : 0) + S('seconds_short', 's')); }
			return (ss < 0 ? '-' : '') + a.join(' ')
		}
	}
}
}

function format_timeago(t) {
	let d = time() - t
	return subst(d > -1 ? S('time_ago', '{0} ago') : S('in_time', 'in {0}'), format_duration(abs(d), 'approx'))
}

// file size formatting ------------------------------------------------------

let format_kbytes
{
let suffixes = ['B', 'K', 'M', 'G', 'T', 'P', 'E']
let magnitudes = {K: 1, M: 2, G: 3, T: 4, P: 5, E: 6}
format_kbytes = function(x, d, mag) {
	let i = mag ? magnitudes[mag] : clamp(floor(logbase(x, 1024)), 0, suffixes.length-1)
	let z = x / 1024**i
	return dec(z, d) + suffixes[i]
}
}

let format_kcount
{
let suffixes = ['', 'K', 'M', 'G', 'T', 'P', 'E']
let magnitudes = {K: 1, M: 2, G: 3, T: 4, P: 5, E: 6}
format_kcount = function(x, d, mag) {
	let i = mag ? magnitudes[mag] : clamp(floor(logbase(x, 1000)), 0, suffixes.length-1)
	let z = x / 1000**i
	return dec(z, d) + suffixes[i]
}
}

// colors --------------------------------------------------------------------

function h2rgb(m1, m2, h) {
	if (h < 0) h = h+1
	if (h > 1) h = h-1
	if (h*6 < 1)
		return m1+(m2-m1)*h*6
	else if (h*2 < 1)
		return m2
	else if (h*3 < 2)
		return m1+(m2-m1)*(2/3-h)*6
	else
		return m1
}

// hsla is in (0..360, 0..1, 0..1, 0..1)
function hsl_to_rgb_out(out, i, h, s, L, a) {
	h = h / 360
	let m2 = L <= .5 ? L*(s+1) : L+s-L*s
	let m1 = L*2-m2
	out[i+0] = 255 * h2rgb(m1, m2, h+1/3)
	out[i+1] = 255 * h2rgb(m1, m2, h)
	out[i+2] = 255 * h2rgb(m1, m2, h-1/3)
	out[i+3] = 255 * (a ?? 1)
}

// output: #rrggbb[aa]
let hsl_to_rgb_hex
let hsl_to_rgb_int
let hsl_to_rgba_int
{
let out = [0, 0, 0, 0]
let hex = x => format_base(round(x), 16, 2)
hsl_to_rgb_hex = function(h, s, L, a) {
	hsl_to_rgb_out(out, 0, h, s, L, a)
	return '#' +
		hex(out[0]) +
		hex(out[1]) +
		hex(out[2]) +
		(a ? hex(out[3]) : '')
}

hsl_to_rgb_int = function(h, s, L) { // returns 0xRRGGBB
	hsl_to_rgb_out(out, 0, h, s, L)
	return (
		(out[0] << 16) +
		(out[1] <<  8) +
		(out[2] <<  0)
	)
}

hsl_to_rgba_int = function(h, s, L, a) { // returns 0xRRGGBBAA
	hsl_to_rgb_out(out, 0, h, s, L, a)
	return (
		(out[0] << 24) +
		(out[1] << 16) +
		(out[2] <<  8) +
		(out[3] <<  0)
	)
}
}

// input: #rrggbb -> [h, s, L] (0..360, 0..1, 0..1)
function hex_to_hsl(hex) {
	let r = parseInt(hex.slice(1, 3), 16) / 255
	let g = parseInt(hex.slice(3, 5), 16) / 255
	let b = parseInt(hex.slice(5, 7), 16) / 255
	let max = Math.max(r, g, b)
	let min = Math.min(r, g, b)
	let L = (max + min) / 2
	let h = 0
	let s = 0
	if (max != min) {
		let d = max - min
		s = L > .5 ? d / (2 - max - min) : d / (max + min)
		if (max == r)
			h = (g - b) / d + (g < b ? 6 : 0)
		else if (max == g)
			h = (b - r) / d + 2
		else
			h = (r - g) / d + 4
		h *= 60
	}
	return [h, s, L]
}

// geometry ------------------------------------------------------------------

// point at a specified angle on a circle.
// the angle of a line (x1, y1, x2, y2) is: -atan2(y2 - y1, x2 - x1)
let point_around
{
let out = [0, 0]
point_around = function(cx, cy, r, angle) {
	out[0] = cx + cos(angle) * r
	out[1] = cy - sin(angle) * r
	return out
}
}

let transform_point_x = (m, x, y) => x * m.a + y * m.c + m.e
let transform_point_y = (m, x, y) => x * m.b + y * m.d + m.f

function hypot(a, b) {
	if (a == 0 && b == 0) return 0
	a = abs(a)
	b = abs(b)
	let M = max(a, b)
	let m = min(a, b)
	return M * sqrt(1 + (m / M)**2)
}

function distance(x1, y1, x2, y2) {
	return hypot(x2-x1, y2-y1)
}

// timers --------------------------------------------------------------------

function runafter(t, f) { return setTimeout(f, t * 1000) }
function runevery(t, f) { return setInterval(f, t * 1000) }
function runagainevery(t, f) { f(); return runevery(t, f) }
function clock() { return performance.now() / 1000 }

function clock_ms() { return DEBUG ? performance.now() : 0 }

let profile_times = obj() // {stage -> {ms, calls}}

function profile_time(stage, t0) {
	if (!DEBUG)
		return 0
	let t = clock_ms()
	if (stage != null) {
		let times = profile_times[stage] ??= {ms: 0, calls: 0}
		times.ms += t - t0
		times.calls++
	}
	return t
}

function timer(f) {
	let timer_id, t0
	function wrapper() {
		timer_id = null
		f()
	}
	return function(t) {
		if (t == '?')
			return timer_id != null
		if (timer_id != null) {
			clearTimeout(timer_id)
			timer_id = null
		}
		if (t != null && t !== false) {
			t = repl(t, true, t0); t0 = t
			timer_id = runafter(t, wrapper)
		}
	}
}

// serialization -------------------------------------------------------------

let json_arg = s => isstr(s) ? JSON.parse(s) : s
let json = JSON.stringify

function try_json_arg(s) {
	if (!isstr(s))
		return s
	try {
		return JSON.parse(s)
	} catch {
		// let it return undefined
	}
}

// clipboard -----------------------------------------------------------------

function copy_to_clipboard(text, done) {
	return navigator.clipboard.writeText(text).then(done)
}

// local storage -------------------------------------------------------------

function save(key, s) {
	if (s == null) {
		debug('REMOVE', key)
		localStorage.removeItem(key)
	} else {
		if (!starts(key, '__')) debug('SET', key, s)
		localStorage.setItem(key, s)
	}
}

function load(key) {
	return localStorage.getItem(key)
}

// URL parsing & formatting --------------------------------------------------

function url_parse(s) {
	if (!isstr(s))
		return s
	return new URL(s, document.baseURI)
}

function url_format(t) {
	if (!isobject(t))
		return t
	return t.href
}

/* events --------------------------------------------------------------------

There are 4 types of events in this joint:

TYPE           FIRE                  LISTEN
------------------------------------------------------------------------------
hook           foo()                 do_{after|before}('foo', f)
^e             e.dispatchEvent(ev)   e.addEventListener(k, f)
^^announce     announce(k, ...)      listen(k, f, [on])
^^^broadcast   broadcast(k, ...)     listen(k, f, [on])

Hooks are just function composition. They are the fastest but can't be unhooked.
Use them when extending things. Native events are what we get from the browser.
Most of them bubble so you get them on parents too. Events that are usually
interesting to other things living in the same tab should be fired with
announce() (preferrable over firing native events on window/document).
Broadcast should only be used when you need to sync all browser tabs
of the same app.

*/

// native events -------------------------------------------------------------

function _event(bubbles, ev, ...args) {
	if (!isstr(ev))
		return ev
	ev = new CustomEvent(ev, {cancelable: true, bubbles: bubbles})
	ev.args = args
	return ev
}
function custom_event    (...args) { return _event(false, ...args) }

/* fast global events --------------------------------------------------------

These do the same job as window.on(event, f) / window.fire(event, ...)
except they are faster because they make less garbage (or none if JS is
smart enough to keep the varargs on the stack or sink them). Plus you can
listen for inter-window events fired with broadcast().

*/

let all_handlers = obj() // {event_name->set(f)}

function listen(event, f, on) {
	if (on != false) {
		let handlers = attr(all_handlers, event, set)
		assert(!handlers.has(f), 'duplicate event handler for ', event)
		handlers.add(f)
	} else {
		let handlers = all_handlers[event]
		assert(handlers && handlers.has(f), 'event handler not found for ', event)
		handlers.delete(f)
	}
}

function announce(event, ...args) {
	let handlers = all_handlers[event]
	if (!handlers) return
	for (let handler of handlers) {
		let ret = handler(...args)
		if (ret !== undefined)
			return ret
	}
}

// inter-window events -------------------------------------------------------

addEventListener('storage', function(e) {
	// decode the message.
	if (e.key != '__broadcast')
		return
	let v = e.newValue
	if (!v)
		return
	v = json_arg(v)
	announce(v.topic, ...v.args)
})

// broadcast a message to other windows.
function broadcast(topic, ...args) {
	announce(topic, ...args)
	save('__broadcast', '')
	save('__broadcast', json({
		topic: topic,
		args: args,
	}))
	save('__broadcast', '')
}

let tenc = new TextEncoder()

/* AJAX requests -------------------------------------------------------------

	ajax(opt) -> req
		opt.url
		opt.upload: object (sent as json) | s
		opt.timeout (browser default)
		opt.method ('POST' or 'GET' based on req.upload)
		opt.slow_timeout (4)
		opt.progress_after (1): seconds before the first progress event
		opt.headers: {h->v}
		opt.response_mime_type // needed for loading CSS files non-async in Firefox
		opt.response_type ('' | 'text' | 'blob' | 'arraybuffer' | 'document' | 'json')
		opt.user
		opt.pass
		opt.async (true)
		opt.dont_send (false)
		opt.notify: widget to send 'load' events to.
		opt.notify_error: error notify function: f(message, 'error').
		opt.notify_notify: json `notify` notify function.
		opt.silent: don't notify
		opt.onchunk: f(s, finished) [-> false]

	req.send()
	req.abort()

	req.progress_p   fraction of the current upload or download, null if the size
	                 is unknown, undefined before opt.progress_after
	req.is_slow      true after slow(true), false after slow(false)

	^slow(show|hide)
	^progress(p, [loaded], [total])
	^success(res)
	^fail(error, 'timeout'|'network'|'abort')
	^fail(error, 'http', status, message, content)
	^done('success' | 'fail', ...)

	^^ajax_error  : error notification.
	^^ajax_notify : notification for json results containing a field called `notify`.

*/

function ajax(req) {

	req = assign_opt(new EventTarget(), {slow_timeout: 4, progress_after: 1}, req)

	let xhr

	if (req.xhr) { // mock xhr

		xhr = assign_opt({}, req.xhr)
		xhr.open = noop
		xhr.setRequestHeader = noop
		xhr.getResponseHeader = noop
		xhr.abort = noop
		xhr.upload = {}
		xhr.send = function() {
			runafter(xhr.wait || 0, function() {
				xhr.status = 200
				xhr.readyState = 4
				xhr.onreadystatechange()
			})
		}

	} else {

		xhr = new XMLHttpRequest()

	}

	let method = req.method || (req.upload ? 'POST' : 'GET')
	let async = req.async !== false // NOTE: this is deprecated but that's ok.
	let url = url_format(req.url)
	let file_url = new URL(url, location.href).protocol == 'file:'

	xhr.open(method, url, async, req.user, req.pass)

	let upload = req.upload
	if (isobj(upload) || isarray(upload)) {
		upload = json(upload)
		xhr.setRequestHeader('content-type', 'application/json')
	}

	if (async)
		xhr.timeout = (req.timeout || 0) * 1000

	if (req.response_type)
		xhr.responseType = req.response_type

	if (req.headers)
		for (let h in req.headers)
			xhr.setRequestHeader(h, req.headers[h])

	let slow_watch

	function stop_slow_watch() {
		if (slow_watch) {
			clearTimeout(slow_watch)
			slow_watch = null
		}
		if (slow_watch === false) {
			req.is_slow = false
			fire('slow', false)
			slow_watch = null
		}
	}

	function slow_expired() {
		req.is_slow = true
		fire('slow', true)
		slow_watch = false
	}

	let progress_watch
	let last_progress_p = 0 // fraction received before progress_after

	function progress_expired() {
		req.progress_p = last_progress_p
		fire('progress', last_progress_p)
	}

	req.send = function() {
		fire('start')
		slow_watch = runafter(req.slow_timeout, slow_expired)
		progress_watch = runafter(req.progress_after, progress_expired)
		try { // non-async requests raise errors, catch and call our callbacks.
			xhr.send(upload)
			if (!async)
				done(200)
		} catch (err) {
			// NOTE: xhr.status is always 0 on non-async requests so there's no way
			// to know the failure mode. We classify them all as 'network' errors.
			xhr.onerror()
		}
		return req
	}

	req.send_async = function() {
		return new Promise(function(resolve, reject) {
			req.on('done', function(...args) {
				resolve(args)
			})
			req.send()
		})
	}

	// NOTE: only Firefox fires progress events on non-200 responses.
	function on_progress(ev) {
		if (ev.loaded > 0)
			stop_slow_watch()
		let p = ev.lengthComputable ? ev.loaded / ev.total : null
		if (req.progress_p === undefined) {
			last_progress_p = p
			return
		}
		req.progress_p = p
		fire('progress', p, ev.loaded, ev.total)
	}
	xhr.onprogress = on_progress
	xhr.upload.onprogress = on_progress

	xhr.ontimeout = function() {
		req.failtype = 'timeout'
		fire('done', 'fail', req.error_message('timeout'), 'timeout')
	}

	// NOTE: only fired on network errors like "connection refused" and on CORS errors!
	xhr.onerror = function() {
		req.failtype = 'network'
		fire('done', 'fail', req.error_message('network'), 'network')
	}

	xhr.onabort = function() {
		req.failtype = 'abort'
		fire('done', 'fail', null, 'abort')
	}

	function done(status) {
		let res = xhr.response
		if (!xhr.responseType || xhr.responseType == 'text')
			if (xhr.getResponseHeader('content-type') == 'application/json' && res)
				res = json_arg(res)
		req.response = res
		if (status == 200) {
			if (DEBUG_AJAX) log('$', method, url)
			fire('done', 'success', res)
		} else {
			req.failtype = 'http'
			let status_message = xhr.statusText
			if (DEBUG_AJAX) log('!', method, url)
			fire('done', 'fail',
				req.error_message('http', status, status_message, res),
				'http', status, status_message, res)
		}
	}

	xhr.onreadystatechange = function(ev) {
		if (!async)
			return
		if (xhr.readyState > 1)
			stop_slow_watch()
		if (xhr.readyState > 2 && req.onchunk)
			if (req.onchunk(xhr.response, xhr.readyState == 4) === false)
				req.abort()
		if (xhr.readyState == 4) {
			// a file: url reports status 0 when it succeeds. network errors and
			// aborts also report 0, but they fire onerror/onabort and leave no
			// response, so having a response is what separates them.
			let status = xhr.status
				|| (file_url && xhr.response != null && xhr.response !== '' ? 200 : 0)
			if (status)
				done(status)
		}
	}

	req.abort = function() {
		xhr.abort()
		return req
	}

	let notify_error  = req.notify_error  || req.silent && noop || function(...args) { announce('ajax_error' , ...args) }
	let notify_notify = req.notify_notify || req.silent && noop || function(...args) { announce('ajax_notify', ...args) }

	function fire(name, arg1, ...rest) {

		if (name == 'done') {
			clearTimeout(progress_watch)
			stop_slow_watch()
			fire(arg1, ...rest)
		}

		if (req.dispatchEvent(custom_event(name, arg1, ...rest))) {
			if (name == 'fail' && arg1)
				notify_error(arg1, ...rest)
			if (name == 'success' && isobject(arg1) && isstr(arg1.notify))
				notify_notify(arg1.notify, arg1.notify_kind)
		}

		if (req[name])
			req[name](arg1, ...rest)

		let notify = req.notify instanceof EventTarget ? [req.notify] : req.notify
		if (isarray(notify))
			for (let target of notify)
				target.dispatchEvent(custom_event('load', name, arg1, ...rest))

	}

	req.xhr = xhr

	req.error_message = function(type, status, status_message, content) {
		if (type == 'http') {
			return S('error_http', '{error}', {
				status: status,
				status_message: status_message,
				error: (isobj(content) ? content.error : content)
					|| status_message
					|| S('error_server',
						'Something went wrong. Please try again later.'),
			})
		} else if (type == 'network') {
			return S('error_network', 'Network error')
		} else if (type == 'timeout') {
			return S('error_timeout', 'Timed out')
		}
	}

	if (!req.dont_send)
		req.send()

	return req
}

function get(url, success, fail, opt) {
	return ajax(assign({
		url: url,
		method: 'GET',
		success: success,
		fail: fail,
	}, opt))
}

function post(url, upload, success, fail, opt) {
	return ajax(assign({
		url: url,
		method: 'POST',
		upload: upload,
		success: success,
		fail: fail,
	}, opt))
}

// multi-language support ---------------------------------------------------

let S_texts = obj()
function S(name, en_s, ...args) {
	return subst(S_texts[name] ?? en_s, ...args)
}

// stub for getting current language.
let nav_lang = navigator.language.substring(0, 2)
function lang() {
	return document.documentElement.lang || nav_lang
}

// stub for getting current country.
let nav_country = navigator.language.substring(3, 5)
function country() {
	return document.documentElement.getAttribute('country') || nav_country
}

// stub for rewriting links to current language.
let href = return_arg

// publishing ----------------------------------------------------------------

let glue = {
Firefox, Chrome, Safari, Safari_maj, Safari_min,
isobject, isarray, isobj, isstr, isnum, isbool, isfunc, isindex,
repl,
num, str,
inf,
floor, ceil, round, snap, trunc, mod,
abs, sign, strict_sign,
min, max, clamp,
lerp,
sqrt, ln, log10, logbase, nextpow2,
random,
PI, sin, cos, tan, rad, deg, asin, acos, atan, atan2,
format_base, dec,
noop, return_true, return_false, return_arg, wrap, do_before, do_after,
pr, _, warn, warn_if, warn_once, debug, trace, assert,
log_error, send_log_entries,
log, check, push_log, pop_log, push_log_if, gen_id,
property, method, override, alias,
callable_constructor, inherit_properties,
subst, capitalize, display_name, ends,
escape_regexp, fold_text, catany, words, captures, utf8_len,
array, empty_array, array_resize, extend, array_set, array_equals,
insert, insert_n, remove, remove_n, remove_value, replace_value, remove_values,
array_move,
binsearch, uniq_sorted, group_sorted,
map,
set, set_equals, set_toarray, empty_set,
obj, empty, empty_obj,  keys, assign, entries, assign_opt, count_keys, attr,
memoize,
f32arr, i8arr, u8arr, i16arr, u16arr, i32arr, u32arr,
max_index_from_array, arr_type_from_max_index, index_arr_type,
dyn_arr, dyn_f32arr, dyn_i8arr, dyn_u8arr, dyn_i16arr, dyn_u16arr,
dyn_i32arr, dyn_u32arr,
freelist,
_d, time, day, month, year, week, days,
year_of, month_of, week_day_of, month_day_of, hours_of, minutes_of, seconds_of,
weekday_name, month_name, month_year, week_start_offset,
parse_timeofday, parse_date,
format_timeofday, format_date, format_timeago, format_duration,
format_kbytes, format_kcount,
hsl_to_rgb_out, hsl_to_rgb_hex, hsl_to_rgba_int, hsl_to_rgb_int, hex_to_hsl,
point_around,
transform_point_x, transform_point_y,
hypot, distance,
runafter, runevery, runagainevery, clock, clock_ms, timer,
profile_time, profile_times,
json_arg, try_json_arg, json,
copy_to_clipboard,
save, load,
url_parse, url_format,
custom_event, listen,
announce, broadcast,
ajax, get, post,
S, S_texts, lang, country, href,
}

window.glue = glue

let script_attr = k => document.currentScript.hasAttribute(k)
if (script_attr('global') || script_attr('glue-global')) {
	for (let k in glue) {
		assert(!(k in window), k, ' global already exists')
		window[k] = glue[k]
	}
}

// wrappers that use overridable glue functions ------------------------------

glue.Sf = function(...args) {
	return () => glue.S(...args)
}

let locale_of = memoize(lang1 => memoize(country1 => lang1 + '-' + country1))
glue.locale = function() { return locale_of(glue.lang())(country()) }
let locale = glue.locale

}()) // module function
