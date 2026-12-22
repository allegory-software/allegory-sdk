/*

	UI nav objects v2.
	Written by Cosmin Apreutesei. Public Domain.

A nav is an in-memory table with columns and rows, populated from a rowset*.
Once set up, rows can be sorted, filtered, grouped, form a tree, added, removed,
moved at different positions, cells can be focused, selected, modified, etc.
A nav is the data model for the grid widget.

*A rowset is a POD containing field definitions and cell values. It can come
from a http server as JSON, or constructed in JS. Rowset spec is scattered
between rowset.lua, this file and ui_field.js. Examples in ui-demo.html.

NAV CONFIG -------------------------------------------------------------------

Nav config:

	rowset_name   string        the rowset in ui.rowsets or on the server
	field_attrs   {col->attrs}  per-column overrides of rowset field attributes
	label         string        label of the nav; default: the rowset's label
	can_lose_edits fn() -> t|f  true: freeze the dock tab instead of loading
	                            changed params

Master binding:

	nav.master_domains -> {param name -> domain} | null
	ui.has_master_toggle(rowset_name, [domain], [id], [is_file]) -> t|f
	ui.has_master_toggles(nav) -> t|f
	ui.master_toggle(id, param, rowset_name, auto_bind, label, [domain],
		[is_file]) -> {id, label, nav, cols, is_pk} | undefined
	nav.set_param_frozen(param, frozen)  keep param val incl. on page reloads
	nav.param_vals(name) -> [val, ...] | undefined    current param values

Access options:
	per-nav and/or per-rowset:
		can_{add|remove|change}_rows
	per-row:
		readonly, no_remove

NOTE: Nav enforces can_* options only on UI calls with ev.input.

DATA STRUCTURES --------------------------------------------------------------

The nav gives every row a slot number ri (row index) at load or insert and
keeps it until the row is deleted and the slot is reused. The nav stores every
per-row fact in a typed array indexed by ri, and every ordered list of rows as
a Uint32Array of ris.

	n          number of rows
	k          number of rows passed to an op
	ri         row index; NONE = 0xFFFFFFFF
	fi         field index in stable all_fields
	vfi        field index in visible_fields
	W          number of uint32s (i.e. words) needed per row for bitmasks
	tree nav   nav with id and parent_id columns, shown as tree or flat
	data row   row from the rowset or inserted by the user
	group row  synthetic row made by group-by, never saved

Column values, one array each, in col_vals[fi], indexed by ri:

	type    array         null
	------  ------------  ---------------------------------
	number  Float64Array  NaN (since we do not support NaN as value)
	bool    Uint8Array    2
	string  Array         null

Each field type in ui_field.js has a storage API in field.col_storage, which
loads a column, grows it, reads and writes its cells, writes radix sort keys
and compares a cell with a value in sort key order.

The columns hold the values last seen on the server. An edited cell's value
is input_vals[fi][ri] instead, which can be text that didn't parse;
modified_mask says which cells are edited.

The nav grows all ri-indexed typed arrays together by doubling, and takes new
slots from free_ris (the free list of removed rows) first.

Per-row arrays, indexed by ri, stable across row deletes:

	name             type        holds
	---------------  ----------  ------------------------------------------
ROW STATE & OPTIONS
	row_flags        Uint16      one bit per flag below; 0 by default
ROW VISIBILITY
	visible_i        Uint32      index into visible_ris; NONE if hidden
CELL SELECTION
	sel_mask         Uint32 x W  one bit per selected cell
CELL EDITING
	modified_mask    Uint32 x W  one bit per edited cell; nonzero: modified
	unset_mask       Uint32 x W  one bit per unset new row cell (see unset cell)
	input_vals[fi]   String      edited values (on-demand, sparse)
	cell_errors[fi]  Array       cell validation errors (on-demand, sparse)
	row_errors       Array       row validation errors (on-demand, sparse)
TREE
	parent_ri        Uint32      tree parent, group row or NONE
	first_child_ri   Uint32      first child, in current order
	next_sibling_ri  Uint32      next sibling, in current order
	depth            Uint16      indent level
	desc_count       Uint32      number of descendants
	tree_i           Uint32      index in tree_ris

Row lists, each a Uint32Array of ris, shifted when rows are deleted:

	base_ris       all rows in stored order or pos_col order if nav has pos_col
	sorted_ris     all rows in current sort order
	tree_ris       all rows, each parent before its descendants
	visible_ris    visible rows in display order
	group_ris      group row in key order; empty if ungrouped

NOTE: A row's subtree is tree_ris[tree_i .. tree_i + desc_count].

Flags in row_flags. One word (uint32) per row, so stage 5 reads its three
flags with one load; ops that set a flag on all rows loop over row_flags.

	flag           bit             set when
	-------------  --------------  --------------------------------------------
ROW DISPLAY STATE
	is_collapsed   ROW_COLLAPSED   row is collapsed
	is_pass        ROW_PASS        row passes current filters
	has_pass_desc  ROW_PASS_DESC   some descendant passes current filters
	is_group       ROW_GROUP       row is a synthetic group row
	is_pinned      ROW_PINNED      row stays where the user left it, outside
	                               the sort and the filter
ROW EDITING STATE
	is_new         ROW_NEW         inserted, not saved yet
	is_removed     ROW_REMOVED     marked for deletion
	is_invalid     ROW_INVALID     row or one of its cells failed validation

Other state:

	name           type         holds
	-------------  -----------  ---------------------------------------------
FIELDS
	all_fields     Array[fi]    field objects made with ui.create_field()
	all_fields_map object       {name->field}
	fields         Array[vfi]   visible columns in display order
	field.fi       number       field index in all_fields array
	field.vfi      number       field index in visible_fields array
	mask_word_n    number       W: words per row in sel_mask and modified_mask
ROW ALLOCATION
	cap            number       capacity of every ri-indexed array
	slot_n         number       row slots ever used, free ones included
	free_ris       Array        free row slots, used as a stack
EDITING
	modified_n      number       number of modified rows
CELL FOCUS & SELECTION
	focused_ri     number       focused row; null when no row is focused
	focused_fi     number       focused field
	sel_anchor_ri  number       selection rectangle from the anchor cell to
	sel_anchor_fi  number       the end cell, not yet written into sel_mask;
	sel_end_ri     number       it spans the visible rows and the visible
	sel_end_fi     number       fields between the two cells
	has_sel_bits   boolean      false: sel_mask is all zero, so clearing it
VISIBILE ROWS
	visible_n      number       number of visible rows (visible_ris).
	                            and stage 5's walk can be skipped
QUICKSEARCH
	quicksearch_text string     typed prefix of the focused cell's text;
	                            '': no quicksearch

INDEXES

The nav also builds these indexes:

	field(s)           when                     why
	-----------------  ------------------------ -------------------------------
	id_field           on load for trees        find parents
	pk                 on reload_rowset         find recorded rows
	any                lookup()                 user asked

An index is a Uint32Array of ris sorted by cols with radix sort. A lookup is
then a binary search in the array. The index also holds the column values,
and is bulk-updated on insert, delete and save ack, with one merge or
compaction pass per batch.

POS_COL VALUES

pos_col values are sparse, local to their parent (for trees), and fractional.
An insert or a move gives the placed rows values between their neighbors' and
leaves every other row alone. When no distinct fraction is left between two
neighbors to assign, the nav renumbers that list 1..m. On navs with pos_col,
base_ris holds ris in pos_col order and maintains that through pos_col changes.

UPDATE STAGES ----------------------------------------------------------------

The nav updates stored rows, sort order, tree order, filter results and
visible rows in five stages. After writing state, the nav runs the stages
needed to update the displayed rows.

1: stored order
	- load, insert, move and drop write base_ris directly. Reverting or
	  accepting server changes to pos_col or parent_id cells also sorts it.

2: e.set_order_by()
	- sort base_ris into sorted_ris.
	- order_by = null        : no sort, use base_ris as sorted_ris.
	- order_by = column list : use radix sort in O(n) rows per digit.
	- order_by = cmp fn      : use sort(cmp) in O(n log n).

3: update_tree_ris()
	- read sorted_ris, group_ris, parent_ri, is_tree and is_grouped.
	- build first_child_ri and next_sibling_ri.
	- visit parents before descendants to write tree_ris, tree_i, tree_n and
	  depth, then count descendants in desc_count. O(n).
	- on a cycle, warn, disable tree view, clear parent_ri and show rows flat.
	- in flat view without groups, use sorted_ris directly as tree_ris and set
	  depth and desc_count to zero.

4: update_pass_desc()
	- read is_pass, tree_ris, parent_ri, is_tree and is_grouped.
	- set has_pass_desc for parents with passing descendants. O(n).
	- write the aggregates of passing data rows into the group rows. O(n) per
	  aggregated column.

5: update_visible_ris()
	- read tree_ris, desc_count, is_pass, has_pass_desc, is_collapsed.
	- write visible_ris, visible_i and visible_n.
	- keeps the previous visible order in prev_visible_ris.
	- read and update focused_ri, focused_fi, quicksearch_text, sel_mask,
	  has_sel_bits, sel_anchor_ri, sel_anchor_fi, sel_end_ri and sel_end_fi to
	  clear hidden focus and selection. O(n) in the worst case.

Outside these stages:
	- load, group, ungroup and move write parent_ri.
	- grouping creates group_ris. ungrouping and drop_empty_groups() shifts it.

GRID OPS ---------------------------------------------------------------------

SORT
	- run stages 2-5.

UNSORT
	- set sorted_ris to base_ris.
	- run stages 3-5.

FILTER
	- set is_pass from row_filter(ri) for each data row; keep it set for new
	  and modified rows until save.
	- run stages 4-5.

COLLAPSE/EXPAND
	- set or clear is_collapsed on the row and its subtree.
	- run stage 5.

TOGGLE TREE/FLAT VIEW
	- run stages 3-5.

GROUP
	- read key columns with their input_vals. use each column cell as the level key;
	  for ranged columns, use its bucket (number step, day, week, month or
	  year).
	- sort data rows by level keys; create a group at each level where the key
	  changes from the previous row.
	- alloc a row slot per group; set is_group, key cells, is_pass and parent_ri.
	  ranged group keys use the bucket's first value; other cells are null.
	- set each data row's parent_ri to its innermost group; set group_ris in
	  key order.
	- run stages 3-5. Group labels use key cells and the level's range.

UNGROUP
	- free group row slots and empty group_ris.
	- if tree, rebuild parent_ri from parent_id through the id index, else set
	  parent_ri to NONE.
	- run stages 3-5.

LOOKUP
	- build the index on the first lookup; use binary search to find vals in cols.
	- return ri or none; O(log n).

SELECT
	- all    : set the selection rect; focus the first cell. O(1).
	- none   : clear sel_mask and the selection rect. O(n).
	- extend : move the selection rect's end cell; O(1).
	- set    : set sel_mask bits. start a new rect.

HIDE COLUMN
	- clear bit fi from every row's sel_mask.

FOCUS
	- move through visible_ris from visible_i[focused_ri], skipping no_focus rows.

QUICKSEARCH s fi
	- search visible_ris from the focused row, wrapping around.

EDITING OPS ------------------------------------------------------------------

UPDATE CELL
	- write input_vals[fi][ri] and set cell's modified_mask bit; clear it when the
	  value is set to the server value.
	- validate the cell: write or clear cell_errors[fi][ri]; set is_invalid from
	  cell and row errors. set is_pass.
	- O(1); no stage runs.

REVERT CELL
	- clear the modified_mask bit, input_vals entry and cell_errors entry.
	- run stages 3-5 when reverting pos_col, parent_id or a grouping cell,
	  after regrouping if grouped; otherwise no stage runs.

UNSET CELL
	- a cell in a new row with no value and no client_default at insert is unset;
	  cell_input_val is undefined and save omits it.
	- validate row checks it unless the field has a server default.
	- an edit gives it a value, null only when the field has a server default;
	  revert cell makes it unset again.

REVERT ROW
	- drop a new row; otherwise revert each edited cell.
	- run stages 3-5 when dropping a new row or reverting pos_col, parent_id or
	  a grouping cell, after regrouping if grouped.

REVERT ALL
	- scan base_ris for modified rows; drop new rows in one pass and undelete and
	  revert other rows.
	- drop input_vals and cell_errors arrays.
	- run stages 3-5 when the scan drops new rows or reverts pos_col, parent_id or
	  grouping cell changes, after regrouping if grouped.
	- O(n).

VALIDATE ROW
	- run when focus leaves an edited or new row, and during save.
	- validate every cell of a new row; set is_invalid from cell_errors and row_errors.

INSERT k ROWS AT i
	- allocate k slots from free_ris, then from the end; reset their entries.
	- set is_new and is_pass; copy parent_ri and parent_id from the row at i.
	- when grouped, find the tree parent through the id index and copy group keys.
	- unsorted: splice rows into base_ris before i; assign pos values between
	  neighbors on pos_col navs.
	- sorted: splice rows into sorted_ris before i and append them to base_ris;
	  assign pos values after their siblings on pos_col navs.
	- merge rows into indexes.
	- run stages 3-5.

DELETE k ROWS
	- mark rows is_removed; in tree or grouped view, mark their subtrees too.
	- never mark a group row; mark the rows below it instead.
	- keep marked rows visible.
	- drop new rows.
	- run stages 3-5 when new rows are dropped; otherwise no stage runs.

UNDELETE k ROWS
	- clear is_removed on marked rows and their marked ancestors.

DROP ROWS
	- remove the rows from base_ris and sorted_ris, return slots to free_ris.
	- remove rows from indexes; clear input_vals, cell_errors, row_errors.
	- free groups left without rows and remove them from group_ris.
	- run stages 3-5.

MOVE k ROWS TO i
	- remove rows from base_ris and insert them before i
	- write parent_ri and parent_id for rows changing parent. when grouped, write
	  the target group's keys instead of parent_id, except ranged keys, and free
	  groups left without rows.
	- assign pos_col values between neighbors or renumber the sibling list 1..ms.
	- write pos, parent_id and key changes as input_vals edits; write col_vals on
	  new rows.
	- run stages 3-5.

SERVER OPS -------------------------------------------------------------------

Type of requests: load, load_changed_rows, reserve_ids, save, action. Only one
live request at a time. No queue, just a pending latch per request type.

LOAD
	- copy cell values from rowset into storage via field.col_storage.load_col().
	- set base_ris to 0..n-1 and sort it by pos_col if any.
	- build tree: fill parent_ri by matching parent_id (roots get ri=NONE).
	- run stages 3-5.

SAVE
	- reserve ids for autoinc pks before saving new rows to avoid duplicate
	  inserts on retries after network failures.
	- scan tree_ris forward for new and edited rows, then backward for rows
	  marked for deletion; skip group rows, no_save rows, rows awaiting a save
	  reply and rows failing validation, except rows marked for deletion.
	- sends new rows without unset cells, modified rows with their saved pk and
	  modified_mask cells, and removed rows with their saved pk.
	- parents go before children for inserts and updates; children go before
	  parents for deletes.
	- keeps edits for retry if the request fails.
	- re-fetch before saving again after save failure, so that the merge finds
	  the rows that the server inserted.
	- O(n); does not run a stage.

SAVE ACK
	- Process sent rows by position. Drop removed rows; record row_errors and
	  cell_errors on errors and leave the row modified.
	- Otherwise write server values, or sent values, into columns; edits equal to
	  column values stop counting as edits; clear is_new and unset bits.
	- Drop a new row marked for deletion while it was in flight if its insert
	  failed; invalidate indexes for written columns.
	- drop the new rows marked for deletion that the server doesn't have.
	- when modified_n reaches 0, drop input_vals and cell_errors arrays.
	- run stages 3-5 when rows are dropped or pos_col or parent_id changes;
	  otherwise no stage runs.

MERGE k ROWS (merge_rows)
	- find the rows by pk, and the removed rows.
	- write server values into found rows; a new row found becomes the saved
	  row, with its values that differ as edits. Add the rows not found.
	- if no row moves, appears or goes away: done, O(k).
	- a found row moves when pos or parent_id changes, or, without pending
	  changes and outside the edit, when its sort or group keys or filter
	  result change; a pinned row, only when one of its values changes.
	- otherwise: append added rows, place moved and added rows by pos and
	  parent; sort the rows that are neither modified, edited nor pinned into
	  their positions; filter; rebuild groups; run stages 3-5. O(n).

RELOAD ROWSET
	- check if row definition differs and load instead if it does.
	- record the pending changes and collapsed flags by pk.
	- load the rows, keeping the fields, the filters, order_by, group_by,
	  cols and the flat mode; reset focus, selection and quicksearch.
	- find each recorded row by pk and write its edits and deletion mark again.
	  A new row that the server has becomes that saved row. Add a new row that
	  the server doesn't have again, unless it is marked for deletion. Drop a
	  saved row that the server doesn't have, unless it is outside the
	  requested params.
	- collapse the recorded rows again, except the ancestors of modified rows.
	- put rows with pending parent_id or pos edits back in their places
	- sort, filter, group
	- run stages 3-5; O(n).

RELOAD
	- load rowset from rowset_name the first time; reload it on later reloads.
	- wait for the save request and the fetch to finish before reloading.
	- run the stages needed by load or reload rowset.

LOAD CHANGED ROWS
	- on a server notification, fetch the rows changed since txn_id and merge
	  them.
	- one request at a time: wait for a pending save, load or fetch, and make
	  the save and the reload wait for the fetch.
	- if the rowset can't fetch or the server asks for a full reload, set
	  needs_reload, or reload when settling a failed save.

*/

;(function () {
"use strict"
const ui = window.ui

const {
	assert, warn, warn_if, warn_once,
	isfunc, isstr, isarray, isobj,
	words, obj, map, assign, assign_opt, empty, empty_obj, empty_array, keys, attr,
	insert, remove_value,
	dyn_u32arr,
	num, floor, round, abs, min, max, clamp, strict_sign,
	time, day, week, month, year, month_of, year_of, format_date, locale,
	memoize, ajax, href,
	return_true, return_false, captures, fold_text, display_name,
	json, try_json_arg, url_parse, url_format, S,
	copy_to_clipboard,
} = glue

//// ROW STATE ---------------------------------------------------------------

const NONE = 0xFFFFFFFF

// row_flags bits.
const ROW_COLLAPSED = 2**0  // row is collapsed
const ROW_PASS      = 2**1  // row passes current filters
const ROW_PASS_DESC = 2**2  // a descendant passes current filters
const ROW_INVALID   = 2**3  // row or one of its cells failed validation
const ROW_NEW       = 2**4  // inserted, not saved yet
const ROW_REMOVED   = 2**5  // marked for deletion
const ROW_GROUP     = 2**6 // row is a synthetic group row
const ROW_PINNED    = 2**7 // row stays where the user left it
const ROW_CHILDREN_LOADED = 2**8 // partial load: row's children are loaded

const agg_names = new Set(words('sum avg min max count')) // e.aggs aggregates


//// COMMON HELPERS ----------------------------------------------------------

// set or clear the bits in mask at a[i], where a is any typed array.
function set_bits(a, i, mask, on) {
	a[i] = on ? a[i] | mask : a[i] & ~mask
}

// copy typed array a into new array with room for n entries.
function grow_typed(a, n) {
	let a1 = new a.constructor(n)
	a1.set(a)
	return a1
}

// insert the first k entries of ris at index i in list. The list has len used
// entries. Return list, or a larger copy if there is not enough room.
function insert_into_list(list, len, i, ris, k) {
	if (len + k > list.length)
		list = grow_typed(list, max(len + k, list.length * 2))
	list.copyWithin(i + k, i, len)
	list.set(ris.subarray(0, k), i)
	return list
}

// remove marked rows from the first len entries of list.
// return the number of entries left.
function compact_list(list, len, is_dropped) {
	let j = 0 // next index to write
	for (let i = 0; i < len; i++)
		if (!is_dropped[list[i]])
			list[j++] = list[i]
	return j
}

// find ri among the first len entries of list.
function list_index(list, len, ri) {
	let i = list.subarray(0, len).indexOf(ri)
	assert(i >= 0, 'row not in the nav: ', ri)
	return i
}

function between(x, a, b) {
	return a <= b ? x >= a && x <= b : x >= b && x <= a
}

//// RADIX SORT -------------------------------------------------------------

/*
Sort the first n entries of ris by sort_fields.
- sort_fields = [{field:, desc:, [vals:]} | {rank: f(ri)}, ...].
- sort by the last field first so that earlier fields take priority.
- for each field, sort by successive groups of 16 bits, lowest first.
- in each pass, keep rows with equal keys in their previous order.
- use two alternating arrays: each pass reads ris from one array and writes
  them into the other and then swaps them. returns the array containing the
  final order; the caller must use the returned array.
*/
let counts
function radix_sort(col_vals, ris, n, sort_fields) {
	if (n < 2)
		return ris
	let ris1 = new Uint32Array(n) // ris for the next pass
	let keys  = [new Uint32Array(n), new Uint32Array(n)] // keys by ris
	let keys1 = [new Uint32Array(n), new Uint32Array(n)] // next keys
	counts ??= new Uint32Array(65536) // rows per digit value
	for (let sfi = sort_fields.length - 1; sfi >= 0; sfi--) {

		// build this field's sort keys. Use vals when supplied: for ranged
		// grouping, the nav passes each range's starting value in vals.
		let {field, desc, vals, rank} = sort_fields[sfi]
		let word_n
		if (rank) {
			word_n = 1
			for (let i = 0; i < n; i++)
				keys[0][i] = rank(ris[i])
		} else {
			vals ??= col_vals[field.fi]
			word_n = field.col_storage.write_sort_keys(
				vals, ris, n, field, keys[0], keys[1])
		}

		// invert the keys for descending order, with null last.
		if (desc)
			for (let w = 0; w < word_n; w++) {
				let k = keys[w]
				for (let i = 0; i < n; i++)
					k[i] = ~k[i]
			}

		// process each key 16 bits at a time, starting with the lowest word
		// and with its lowest bits.
		for (let w = 0; w < word_n; w++) {
			for (let shift = 0; shift <= 16; shift += 16) {
				let k = keys[w]

				// count the rows per digit value.
				counts.fill(0)
				for (let i = 0; i < n; i++)
					counts[(k[i] >>> shift) & 0xFFFF]++
				// skip this pass if every row has the same digit.
				if (counts[(k[0] >>> shift) & 0xFFFF] == n)
					continue

				// replace each count with the first output index for that digit.
				let sum = 0 // rows with smaller digits
				for (let d = 0; d < 65536; d++) {
					let c = counts[d]
					counts[d] = sum
					sum += c
				}

				// copy each row index together with the key words needed by
				// later passes, from w onward.
				for (let i = 0; i < n; i++) {
					let j = counts[(k[i] >>> shift) & 0xFFFF]++ // target index
					ris1[j] = ris[i]
					for (let w2 = w; w2 < word_n; w2++)
						keys1[w2][j] = keys[w2][i]
				}

				// swap the arrays to read the sorted values in the next pass.
				let t = ris; ris = ris1; ris1 = t
				for (let w2 = w; w2 < word_n; w2++) {
					let t = keys[w2]; keys[w2] = keys1[w2]; keys1[w2] = t
				}
			}
		}
	}
	return ris
}

//// LOCAL ROWSETS -----------------------------------------------------------

ui.rowsets = {} // {rowset_name -> rowset}

// client-side attributes of server rowsets, like functions, which JSON can't
// carry. They are assigned over the rowset's attributes on every load reply.
// field_attrs: {col -> attrs} is assigned over the field's attributes, before
// the nav's field_attrs.
ui.rowset_attrs = {} // {rowset_name -> {attr -> val}}

//// SHARED NAVS -------------------------------------------------------------

// Ref-counted garbage-collected shared navs for lookup rowsets.
// Navs are kept in a LRU and freed based on number of rows cached (crude).

{
let max_unused_nav_count = 20
let max_unused_row_count =  1000000
let max_unused_val_count = 10000000

let shared_navs = {} // {name: nav}
let gclist = []
let oldest_last = function(nav1, nav2) {
	let t1 = nav1.last_used_time
	let t2 = nav2.last_used_time
	return t1 == t2 ? 0 : (t1 < t2 ? 1 : -1) // reverse order
}
let gc = function() {
	gclist.length = 0
	let nav_count = 0
	let row_count = 0
	let val_count = 0
	for (let name in shared_navs) {
		let nav = shared_navs[name]
		if (!nav.rc) {
			nav_count += 1
			row_count += nav.row_n
			val_count += nav.row_n * nav.all_fields.length
			gclist.push(nav)
		}
	}
	if (  nav_count > max_unused_nav_count
		|| row_count > max_unused_row_count
		|| val_count > max_unused_val_count
	) {
		gclist.sort(oldest_last)

		while (
			   nav_count > max_unused_nav_count
			|| row_count > max_unused_row_count
			|| val_count > max_unused_val_count
		) {
			let nav = gclist.pop()

			// count down before freeing: free() empties the nav's rows.
			nav_count -= 1
			row_count -= nav.row_n
			val_count -= nav.row_n * nav.all_fields.length

			delete shared_navs[nav.shared_name]
			nav.free()
		}
	}
}

ui.shared_nav = function(opt) {

	let name = opt.rowset_name

	let ln = shared_navs[name]
	if (!ln) {
		ln = ui.nav('shared_nav.'+name, opt)
		ln.shared_name = name // for gc() to drop the right key
		ln.rc = 0
		ln.ref = function() {
			if (!this.rc++) // jshint ignore:line
				gc()
		}
		ln.unref = function() {
			if (!--this.rc)
				this.last_used_time = time()
		}
		shared_navs[name] = ln
	}
	return ln
}

ui.shared_navs = shared_navs // for debugging

} // end shared nav scope

function lookup_name_field(field, ln) {
	if (!ln) return
	let name_field = ln.name_field
	if (!name_field && ln.ready)
		warn_once(ln.id, 'lookup field', field.name,
			'has no name col in the lookup rowset')
	return name_field
}

function lookup_nav(rowset_name) {
	return ui.shared_nav({
		rowset_name     : rowset_name,
		is_picker       : true,
		cell_select_mode : false,
		can_add_rows    : false,
		can_remove_rows : false,
		can_change_rows : false,
	})
}

// the lookup nav's field whose value this field stores. multi-col lookups
// have no single value to pick, so they have none.
function lookup_val_field(field, ln) {
	let col = field.lookup_cols || ln.pk
	if (col == null || col.includes(' ')) return
	return ln.all_fields_map[col]
}

ui.lookup_name_field = lookup_name_field
ui.lookup_val_field  = lookup_val_field

function can_pick_lookup_val(field, ln) {
	return ln.ready
		&& lookup_val_field(field, ln)
		&& lookup_name_field(field, ln)
}

let lookup_name_vals = [] // the vals of ln.lookup() in lookup_name_text()

// -> the name in row ln_ri of lookup nav ln, or id as text if ln_ri is null
// or has no name.
function lookup_row_name_text(ln, ln_ri, name_field, id) {
	let name_v = ln_ri != null ? ln.cell_input_val(ln_ri, name_field.fi) : null
	return name_v != null ? name_field.to_text(name_v) : String(id)
}
ui.lookup_row_name_text = lookup_row_name_text

// -> the name of id from lookup nav ln, or id as text if it's not in ln.
// val_field and name_field are falsy when ln can't be picked from.
function lookup_name_text(ln, val_field, name_field, id) {
	let ln_ri = null
	if (name_field) {
		lookup_name_vals[0] = id
		ln_ri = ln.lookup(val_field.name, lookup_name_vals)
	}
	return lookup_row_name_text(ln, ln_ri, name_field, id)
}

// -> the name of id v from the lookup nav, or the comma-separated names if v
// is a list of ids.
ui.field_types.id_list.to_text = function(v) {
	let ln = this.lookup_nav
	let name_field = can_pick_lookup_val(this, ln) && lookup_name_field(this, ln)
	let val_field = name_field && lookup_val_field(this, ln)
	if (!isarray(v))
		return lookup_name_text(ln, val_field, name_field, v)
	let s = ''
	for (let id of v) {
		if (s)
			s += ', '
		s += lookup_name_text(ln, val_field, name_field, id)
	}
	return s
}

//// ROWSET NOTIFICATIONS ----------------------------------------------------

let rowset_listeners = {} // {rowset_name -> Set(fn())}

// share one connection among all navs. When the server changes a rowset's
// rows, it sends the pending rowset names in one event. On reconnect, it pushes
// rowsets that changed since the last event that the browser received.
let listen_rowset_events = memoize(function() {
	let es = new EventSource('/rowset.events')
	es.onmessage = function(ev) {
		for (let rowset_name of words(ev.data))
			for (let fn of rowset_listeners[rowset_name] ?? [])
				fn()
		ui.animate()
	}
})

//// MASTER NAVS -------------------------------------------------------------

// navs that can be masters: live non-picker navs, in creation order.
let rowset_navs = {} // {rowset_name -> [nav, ...]}

// true if nav is the nav with id or follows it through its masters.
function follows_nav(nav, id) {
	if (nav.id == id)
		return true
	for (let param in nav.param_sources) {
		let master_nav = ui.state_of(nav.param_sources[param], 'nav')
		if (master_nav && follows_nav(master_nav, id))
			return true
	}
	return false
}

// the masters of id: the file fields of all navs if is_file, else the sources
// of domain if given, else the navs with rowset_name if given, else all navs.
// masters must be visible, must not form a cycle and must not be right of or
// below the current dock tab.
let master_choices = [] // [{id, label, nav, cols, is_pk}, ...], reused
function fill_master_choices(rowset_name, domain, id, is_file) {
	master_choices.length = 0
	let is_rowset = !is_file && !domain // masters are navs
	for (let nav_rowset_name in rowset_navs) {
		if (is_rowset && rowset_name && nav_rowset_name != rowset_name) continue
		for (let nav of rowset_navs[nav_rowset_name]) {
			let sources = is_file ? nav.file_sources
				: domain ? nav.master_sources[domain] : nav.rowset_masters
			if (!sources?.length) continue
			if (ui.is_state_hidden(nav.id) || follows_nav(nav, id)) continue
			if (ui.is_after_in_dock(nav.id)) continue
			for (let source of sources)
				master_choices.push(source)
		}
	}
	return master_choices
}

// the preferred master, else the nearest pk master, or the nearest file
// source if is_file.
function find_master(choices, preferred_id, is_file) {
	if (preferred_id)
		for (let choice of choices)
			if (choice.id == preferred_id)
				return choice
	let nearest_choice // nearest pk master, the last one on a tie
	let nearest_depth // shared parent depth of nearest_choice
	for (let i = choices.length-1; i >= 0; i--) { // choice index
		let choice = choices[i]
		if (!choice.is_pk && !is_file)
			continue
		if (!nearest_choice) {
			nearest_choice = choice
		} else {
			nearest_depth ??=
				ui.get_dock_shared_parent_depth(nearest_choice.nav.id)
			let depth = ui.get_dock_shared_parent_depth(choice.nav.id)
			if (depth > nearest_depth) {
				nearest_choice = choice
				nearest_depth = depth
			}
		}
	}
	return nearest_choice
}

// -> master id | undefined (auto-bind) | null (no master)
function picked_master_id(id, param, auto_bind) {
	let picked_id = ui.interaction_value(id+'.master.'+param) // master id | null
	if (picked_id === undefined)
		picked_id = ui.saved_state[id+'.masters']?.[param]
	else
		ui.save_state(id+'.masters', param, picked_id)
	if (picked_id === undefined && auto_bind === false)
		return null
	return picked_id
}

// -> {id, label, nav, cols, is_pk} | undefined
function master_choice(id, param, rowset_name, auto_bind, domain, is_file) {
	let picked_id = picked_master_id(id, param, auto_bind)
	if (picked_id === null)
		return
	let choices = fill_master_choices(rowset_name, domain, id, is_file)
	return find_master(choices, picked_id, is_file)
}

ui.has_master_toggle = function(rowset_name, domain, id, is_file) {
	return fill_master_choices(rowset_name, domain, id, is_file).length >= 1
}

ui.has_master_toggles = function(nav) {
	let frozen_vals = ui.saved_state[nav.id+'.frozen_params'] ?? empty_obj
	for (let param in nav.master_domains) {
		if (param in frozen_vals) continue
		if (ui.has_master_toggle(null, nav.master_domains[param], nav.id))
			return true
	}
	return false
}

ui.master_toggle = function(nav_id, param, rowset_name, auto_bind, label,
	domain, is_file
) {
	let picked_id = picked_master_id(nav_id, param, auto_bind)
	let choices = fill_master_choices(rowset_name, domain, nav_id, is_file)
	if (!choices.length)
		return
	let master = picked_id !== null
		? find_master(choices, picked_id, is_file) : undefined
	let id = nav_id+'.master.'+param
	let field = ui.input_field(id) // enum field of the last build, or nothing
	let has_changed = !field || field.label != label
	let n = choices.length // master count
	for (let i = 0; i < n; i++) { // choice index
		let choice = choices[i]
		if (field?.enum_values[i] != choice.id
			|| field.enum_labels[choice.id] != choice.label
		)
			has_changed = true
	}
	if (has_changed || field.enum_values.length != n) {
		let values = [] // [master id, ...]
		let labels = obj() // {master id -> label}
		for (let choice of choices) {
			values.push(choice.id)
			labels[choice.id] = choice.label
		}
		field = ui.create_field({
			type: 'enum', label: label, click_deselects: true, max_items: 2,
			enum_values: values, enum_labels: labels,
		}, id)
	}
	ui.label(id, label, 0)
	ui.enum_toggle(id, master?.id ?? null, field)
	return master
}

//// NAV ---------------------------------------------------------------------

let sel_change_counter = 0 // global auto-increment number for sel_change_no
let rows_change_counter = 0 // global auto-increment number for rows_change_no

ui.nav = function(id, opt) {

	assert(id, 'nav id required')
	let e = assign({}, opt)
	e.id = id

	// read saved state, then the explicit option, then the default.
	function saved_opt(k, default_val) {
		let ss = ui.saved_state[e.id] // {cols:, group_by:, order_by:}
		let v = ss?.[k]
		if (v === undefined)
			v = opt?.[k]
		return v === undefined ? default_val : v
	}

	// permissions for calls from UI, with ev.input.
	e.can_add_rows    ??= true
	e.can_remove_rows ??= true
	e.can_change_rows ??= true
	e.can_sort_rows   ??= true

	e.rowset_can_add_rows    = null
	e.rowset_can_remove_rows = null
	e.rowset_can_change_rows = null
	e.actions = null // [{name, label, reload}, ...]: the rowset's actions
	e.build_card = null // the rowset's build_card(nav, ri, focus_state), for ui.kanban
	e.card_h = null // the rowset's card height in em, for ui.kanban
	e.row_form = null // the open row form: see ui.open_row_form()

	// focus and selection modes
	e.cell_select_mode     ??= true // cell-select vs row-select mode
	e.can_select_multiple  ??= true // false: select the focused cell only
	e.can_select_non_siblings ??= true // false: can select siblings only

	// editing modes
	e.auto_advance_row     ??= false // wrap around on left/right keys
	e.stay_in_edit_mode    ??= true
	e.enter_edit_on_click  ??= false
	e.enter_edit_on_click_focused ??= false
	e.exit_edit_on_enter   ??= false
	e.exit_edit_on_escape  ??= true
	e.advance_on_enter     ??= 'next_row' // next_row | next_cell | null
	e.auto_jump_cells      ??= true // move between cells at text ends

	// fields (static)
	e.all_fields = null
	e.all_fields_map = null
	e.pk = null // 'col1 ...'
	e.pk_fields = null // [field1, ...]
	e.pos_field = null
	e.id_field = null
	e.parent_field = null
	e.has_children_field = null
	e.no_focus_field = null // rowset's no_focus_col
	e.readonly_field = null // rowset's readonly_col
	e.no_remove_field = null // rowset's no_remove_col
	e.no_save_field = null // rowset's no_save_col
	e.tree_field = null
	e.name_field = null
	e.mask_word_n = null // how many 32-bit words per row for bitmasks
	let rowset_fields = null // fields loaded from the rowset
	let rowset_cols = null // visible cols when the cols option is not set
	let rowset_tree_col = null // tree col when tree_col is not set
	let rowset_def = null // rowset_def_json() of the loaded rowset
	let group_field = null

	// fields (dynamic with column hiding and moving)
	e.visible_fields = null

	// rows (dynamic if grid is editable)
	e.row_n = null // data row count
	e.col_vals = null // column values by fi, then ri
	e.row_flags = null // ROW_* bits by ri
	e.parent_ri = null // parent, or NONE
	e.depth = null // indent level by ri
	e.desc_count = null // descendant count by ri
	e.tree_i = null // index in tree_ris by ri
	e.visible_i = null // index in visible_ris by ri
	e.base_ris = null // ris in stored order
	e.sorted_ris = null // ris in sort order
	e.tree_ris = null
	e.tree_n = null
	e.visible_ris = null // visible ris in display order
	e.visible_n = null // length of visible_ris
	let cap = null
	let slot_n = null // number of slots, including freed ones
	let free_ris = null // freed slots, used as a stack
	let first_child_ri = null // set by stage 3
	let next_sibling_ri = null // set by stage 3
	let tree_ris_buf = null // ris in tree order; unused in flat view
	let prev_visible_ris = null // visible_ris before stage 5

	// sorting, filtering, tree view and grouping
	e.order_by = null // sort columns, sort function, or null
	e.filter ??= null // filter function, or null
	e.is_filtered = false // row_filter has tests other than params
	let row_filter = null // fn(ri) combining all filters, or null
	e.can_be_tree = null
	e.is_tree = null
	e.flat ??= false // flat view of a tree nav
	e.vertical_layout = saved_opt('vertical_layout', false) // grid rows as columns
	e.start_expanded = false // the rowset's: rows and groups start expanded
	e.partial_load ??= false // load a tree's children on expand
	e.group_by = null // group-by spec
	e.keep_empty_groups = false // the rowset's: a group per param value, even with no rows
	e.group_cols = null // group_by columns from parse_group_by(), in order
	e.is_grouped = null
	e.group_ris = null // group ris in key order
	let group_fis = null // field indices of the grouping columns
	let has_param_groups = false // add_groups() made a group per param value
	// group_path() of groups expanded or collapsed away from start_expanded
	let toggled_group_paths = new Set()
	e.aggs = null // aggregates spec, 'col1:agg1 ...', or null
	e.agg_cols = [] // [{field:, agg:}, ...] from parse_aggs(), in order

	// params
	e.params = null // {param->def} after rowset is loaded
	e.param_bar_fields = null // [field, ...]: fields of the param bar's inputs
	e.master_domains = null // {param name -> domain}
	e.param_bar_vals ??= empty_obj // {param->val}; param bar values
	let param_vals = null // {param->[val, ...]}
	let param_source_vals = obj() // {input_id->val | nav_id->sel_change_no}
	let load_param_vals = null // {param->[val, ...]} sent with the last load
	let parent_param = null // partial load: the param that filters parent_col
	// {param->input_id | nav_id}: the app's param_bindings, then the masters
	// that the nav binds itself.
	e.param_sources = obj()
	for (let param in e.param_bindings)
		e.param_sources[param] = e.param_bindings[param]
	e.param_masters = obj() // {param->{id, label, nav, cols, is_pk}}
	let can_be_master = !!e.rowset_name && !e.is_picker // in rowset_navs
	e.label ??= e.rowset_name && display_name(e.rowset_name)

	// indexes
	let indexes = null // {cols -> {fields:, ris:}}, built on first lookup

	// focus and selection
	e.focused_ri = null // focused row, or null
	e.focused_fi = null // focused column
	e.focus_change_no = 0 // the sel_change_no of the last focus change
	e.sel_change_no = 0 // increments on focus, selection or server value changes
	e.last_focused_fi = null // last focused field, kept when no field is focused
	e.sel_mask = null // selected cells' bits
	e.quicksearch_text = null // typed prefix of the focused cell's text
	let has_sel_bits = null // false: sel_mask is all zero
	let all_fields_mask = null // one bit per field
	let sel_anchor_ri = null
	let sel_anchor_fi = null
	let sel_end_ri = null
	let sel_end_fi = null

	// editing state
	e.editing = false // the focused cell is being edited
	e.advance_on_exit = false // move to the next cell when the edit ends
	e.edit_sel_i = 0 // start of the initial text selection
	e.edit_sel_len = 1/0
	e.edit_open_popup = false // grid opens the dropdown when the edit starts
	e.modified_mask = null // edited cells
	e.unset_mask = null // server default
	e.modified_n = null // number of modified rows
	e.input_vals = null // edited values by fi, then ri
	e.cell_errors = null // cell errors by fi, then ri
	e.row_errors = null // row errors by ri

	// saving and loading
	let is_server_rowset = !!e.rowset_name && !ui.rowsets[e.rowset_name]
	let client_rowset = null // last accepted client rowset
	e.ready = false // view built with all lookup data
	e.loaded = false // rows loaded
	e.rows_change_no = 0 // increments on loads and merges
	e.load_error = null // error of the last load, or null
	e.missing_params_text = null // why the last load has no rows: no param values
	let active_req = null // pending id, save, load, fetch or action request
	let save_batch = null // pending batch: {rows: [...], ris: Set(ri)}
	let want_save = false // save requested during a pending request
	let want_reload = false // reload requested during a pending request
	let has_failed_save = false // a save request failed: fetch before saving
	let txn_id = null // the server's change number of the loaded rows
	let want_changes = false // fetch requested during a pending request
	e.needs_reload = false // the changed rows can't be fetched: reload

	e.get_debug_state = function() {
		let exec = active_req?.upload.exec
		return {
			cap: cap,
			slot_n: slot_n,
			free_ris: free_ris,
			indexes: indexes,
			first_child_ri: first_child_ri,
			next_sibling_ri: next_sibling_ri,
			group_fis: group_fis,
			has_sel_bits: has_sel_bits,
			all_fields_mask: all_fields_mask,
			sel_anchor_ri: sel_anchor_ri,
			sel_anchor_fi: sel_anchor_fi,
			sel_end_ri: sel_end_ri,
			sel_end_fi: sel_end_fi,
			prev_visible_ris: prev_visible_ris,
			rowset_fields: rowset_fields,
			rowset_cols: rowset_cols,
			rowset_tree_col: rowset_tree_col,
			group_field: group_field,
			is_saving: exec == 'save' || exec == 'reserve_ids',
			is_loading: exec == 'load' && !active_req.is_children,
			is_loading_changes: exec == 'load_changed_rows',
			save_batch: save_batch,
		}
	}

	/// indexes ---------------------------------------------------------------

	// 'col1 col2 ...' -> [field1, ...]
	function col_fields(cols) {
		return words(cols).map(col =>
			assert(e.all_fields_map[col], 'unknown column: ', col))
	}

	function invalidate_indexes(field) {
		for (let cols of indexes.keys())
			if (indexes.get(cols).fields.includes(field))
				indexes.delete(cols)
	}

	function get_index(cols) {
		let index = indexes.get(cols)
		if (!index) {
			let fields = col_fields(cols)
			let sort_fields = fields.map(field => ({field: field, desc: false}))
			let ris = e.base_ris.slice(0, e.row_n)
			ris = radix_sort(e.col_vals, ris, e.row_n, sort_fields)
			index = {
				fields: fields, // [field1, ...]
				ris: dyn_u32arr(ris), // dynamic array of ris, sorted by cols
			}
			indexes.set(cols, index)
		}
		return index
	}

	// compare ri's cells with vals using fields in order. return -1, 0 or 1.
	function compare_row(ri, fields, key_vals) {
		for (let i = 0; i < fields.length; i++) {
			let field = fields[i]
			let vals = e.col_vals[field.fi]
			let r = field.col_storage.compare_cell(vals, ri, key_vals[i], field)
			if (r)
				return r
		}
		return 0
	}

	// compare ri1 with ri2 using fields in order. Return -1, 0 or 1.
	function compare_rows(ri1, ri2, fields) {
		for (let field of fields) {
			let vals = e.col_vals[field.fi]
			let r = field.col_storage.compare_cell(vals, ri1,
				field.col_storage.get(vals, ri2), field)
			if (r)
				return r
		}
		return 0
	}

	// find the insertion index in ris after all rows with keys equal to ris.
	function upper_bound(ris, n, ri, fields) {
		let i1 = 0 // first index into ris still in the search
		let i2 = n // end index into ris of the search
		while (i1 < i2) {
			let i = (i1 + i2) >>> 1
			if (compare_rows(ris[i], ri, fields) <= 0)
				i1 = i + 1
			else
				i2 = i
		}
		return i1
	}

	// add multiple ris to each index after existing rows with equal keys.
	// use binary search for each new row and copy the rows in one pass.
	function add_to_indexes(ris) {
		if (!ris.length)
			return
		for (let index of indexes.values()) {
			let fields = index.fields

			// sort the new rows by key, then merge them into the old rows in
			// one pass.
			let new_ris = Uint32Array.from(ris)
			new_ris.sort((ri1, ri2) => compare_rows(ri1, ri2, fields))
			let n = index.ris.len // used index entries
			let k = new_ris.length // new index entries
			let index_ris = index.ris.setlen(n + k).array // index storage
			let i1 = n // end of the old entries still to move
			for (let i = k - 1; i >= 0; i--) { // new row index
				let ri = new_ris[i] // new row slot
				let i2 = upper_bound(index_ris, i1, ri, fields) // insertion index
				index_ris.copyWithin(i2 + i + 1, i2, i1)
				index_ris[i2 + i] = ri
				i1 = i2
			}
		}
	}

	// -> ri of the first row whose cols hold vals, or null.
	e.lookup = function(cols, vals) {
		let {fields, ris} = get_index(cols) // fields and dynamic row index
		let n = ris.len // used index entries
		let index_ris = ris.array // index storage
		let i1 = 0 // first index into index_ris still in the search
		let i2 = n // end index into index_ris of the search
		while (i1 < i2) {
			let i = (i1 + i2) >>> 1
			if (compare_row(index_ris[i], fields, vals) < 0)
				i1 = i + 1
			else
				i2 = i
		}
		return i1 < n && compare_row(index_ris[i1], fields, vals) == 0
			? index_ris[i1] : null
	}

	/// focus and selection ---------------------------------------------------

	function clear_sel() {
		if (has_sel_bits) {
			e.sel_mask.fill(0)
			has_sel_bits = false
		}
	}

	function set_rect(anchor_ri, anchor_fi, end_ri, end_fi) {
		sel_anchor_ri = anchor_ri
		sel_anchor_fi = anchor_fi
		sel_end_ri = end_ri
		sel_end_fi = end_fi
	}

	// return the rectangle's row positions in visible_ris.
	function rect_rows() { // -> [row_i1, row_i2], inclusive
		let row_i1 = e.visible_i[sel_anchor_ri]
		let row_i2 = e.visible_i[sel_end_ri]
		return [min(row_i1, row_i2), max(row_i1, row_i2)]
	}

	// return a column mask for the selection rectangle. in row-select mode,
	// include all fields. in cell-select mode, include only visible,
	// focusable fields between the anchor cell and the end cell.
	function rect_col_mask() {
		let col_mask
		if (!e.cell_select_mode) {
			col_mask = all_fields_mask
		} else {
			let col_i1 = e.all_fields[sel_anchor_fi].vfi
			let col_i2 = e.all_fields[sel_end_fi].vfi
			col_mask = new Uint32Array(e.mask_word_n)
			let col_i = min(col_i1, col_i2)
			let max_col_i = max(col_i1, col_i2)
			for (col_i; col_i <= max_col_i; col_i++) {
				let field = e.visible_fields[col_i]
				if (is_rect_field(field))
					col_mask[field.fi >>> 5] |= 1 << (field.fi & 31)
			}
		}
		return col_mask
	}

	// return a column mask for selecting a whole row: all fields in row-select
	// mode, or all visible focusable fields in cell-select mode.
	function row_select_mask() {
		if (!e.cell_select_mode)
			return all_fields_mask
		let col_mask = new Uint32Array(e.mask_word_n)
		for (let field of e.visible_fields)
			if (is_rect_field(field))
				col_mask[field.fi >>> 5] |= 1 << (field.fi & 31)
		return col_mask
	}

	// exclude rows with no_focus from the selection rectangle. When
	// can_select_non_siblings is false, include only siblings of the anchor.
	function is_rect_row(ri) {
		return !has_row_option(ri, e.no_focus_field)
			&& (e.can_select_non_siblings
				|| e.parent_ri[ri] == e.parent_ri[sel_anchor_ri])
	}

	function is_rect_field(field) {
		return field.focusable != false
	}

	// record the selected cells in sel_mask, then clear the rectangle.
	function commit_rect() {
		if (sel_anchor_ri == null)
			return
		let [row_i1, row_i2] = rect_rows()
		let col_mask = rect_col_mask()
		let word_n = e.mask_word_n
		let sel_mask = e.sel_mask
		for (let i = row_i1; i <= row_i2; i++) {
			let ri = e.visible_ris[i]
			if (!is_rect_row(ri))
				continue
			let word_i = ri * word_n // first word of the row
			for (let w = 0; w < word_n; w++)
				sel_mask[word_i + w] |= col_mask[w]
		}

		// Clear the rectangle after recording its selection.
		has_sel_bits = true
		set_rect(null, null, null, null)
	}

	// Clear the selection of hidden rows. Check the previous visible rows
	// because only those rows can be selected.
	function deselect_hidden_rows() {
		if (!has_sel_bits)
			return
		let prev_ris = e.visible_ris
		for (let i = 0; i < e.visible_n; i++) {
			let ri = prev_ris[i]
			if (e.visible_i[ri] == NONE)
				clear_row_mask(e.sel_mask, ri)
		}
	}

	// set focus and selection.
	// select:
	//   null     : reset to focused cell or row.
	//   'expand' : select from sel_anchor_ri/fi or focused_ri/fi to ri,fi.
	//   'invert' : toggle ri,fi only.
	//   'invert_row': deselect the whole row ri if it is fully selected,
	//     else select it whole.
	//   'all'    : select all cells.
	//   'siblings': select the visible siblings of ri, whole rows.
	//   'deselect_hidden': deselect hidden rows only.
	// 'expand', 'invert' and 'invert_row' behave as null when
	// can_select_multiple = false.
	function set_focus(ri, fi, select) {
		// a hidden row or field can't be focused.
		if (ri != null && e.visible_i[ri] == NONE)
			ri = null
		if (fi != null && e.all_fields[fi].vfi == null)
			fi = null

		// to select a cell, we need both ri and fi. To select a row, only ri.
		let has_target = ri != null && (fi != null || !e.cell_select_mode)
		if ((select == 'expand' || select == 'invert')
			&& (!e.can_select_multiple || !has_target))
			select = null
		if (select == 'invert_row' && (!e.can_select_multiple || ri == null))
			select = null

		// change the selection according to select.
		if (select == 'deselect_hidden') {
			deselect_hidden_rows()
		} else if (select == 'all') {
			clear_sel()
			let has_cells = e.visible_n > 0 && e.visible_fields.length > 0
			if (has_cells)
				set_rect(e.visible_ris[0], e.visible_fields[0].fi,
					e.visible_ris[e.visible_n - 1],
					e.visible_fields[e.visible_fields.length - 1].fi)
			else
				set_rect(null, null, null, null)
		} else if (select == 'siblings') {
			clear_sel()
			set_rect(null, null, null, null)
			if (ri != null) {
				// a whole row: all fields, or all visible focusable fields.
				let col_mask = row_select_mask()
				let p = e.parent_ri[ri]
				let word_n = e.mask_word_n
				for (let i = 0; i < e.visible_n; i++) {
					let ri1 = e.visible_ris[i]
					if (e.parent_ri[ri1] != p || has_row_option(ri1, e.no_focus_field))
						continue
					let word_i = ri1 * word_n // first word of the row
					for (let w = 0; w < word_n; w++)
						e.sel_mask[word_i + w] |= col_mask[w]
				}
				has_sel_bits = true
			}
		} else if (select == 'expand') {
			let has_focused_target = e.focused_ri != null
				&& (e.focused_fi != null || !e.cell_select_mode)
			if (sel_anchor_ri != null)
				set_rect(sel_anchor_ri, sel_anchor_fi, ri, fi)
			else if (has_focused_target)
				set_rect(e.focused_ri, e.focused_fi, ri, fi)
			else
				set_rect(ri, fi, ri, fi)
		} else if (select == 'invert') {
			// toggle all fields of the row in row-select mode, else the cell.
			commit_rect()
			let word_n = e.mask_word_n
			if (!e.cell_select_mode) {
				let word_i = ri * word_n // first word of the row
				for (let w = 0; w < word_n; w++)
					e.sel_mask[word_i + w] ^= all_fields_mask[w]
			} else {
				set_cell_bit(e.sel_mask, ri, fi, !cell_bit(e.sel_mask, ri, fi))
			}
			has_sel_bits = true
		} else if (select == 'invert_row') {
			commit_rect()
			let col_mask = row_select_mask()
			let word_n = e.mask_word_n
			let word_i = ri * word_n // first word of the row
			let is_row_full = true
			for (let w = 0; w < word_n; w++)
				if ((e.sel_mask[word_i + w] & col_mask[w]) != col_mask[w])
					is_row_full = false
			for (let w = 0; w < word_n; w++)
				if (is_row_full)
					e.sel_mask[word_i + w] &= ~col_mask[w]
				else
					e.sel_mask[word_i + w] |= col_mask[w]
			has_sel_bits = true
		} else {
			clear_sel()
			if (has_target)
				set_rect(ri, fi, ri, fi)
			else
				set_rect(null, null, null, null)
		}

		// In row-select mode the user focuses rows, so no field is focused.
		if (!e.cell_select_mode)
			fi = null

		// End quicksearch when focusing another cell.
		let has_focus_changed = ri != e.focused_ri || fi != e.focused_fi
		if (has_focus_changed)
			e.quicksearch_text = ''

		// save focused pk, or the label path of the focused group.
		if (ri != null && !e.is_picker) {
			if (e.is_group_row(ri)) {
				let path = group_path(ri)
				if (ui.saved_state[e.id]?.focused_group_path != path) {
					ui.save_state(e.id, 'focused_group_path', path)
					ui.save_state(e.id, 'focused_pk', null)
				}
			} else {
				let saved_pk = ui.saved_state[e.id]?.focused_pk
				if (!saved_pk || compare_row(ri, e.pk_fields, saved_pk) != 0) {
					let pk = []
					for (let field of e.pk_fields)
						pk.push(col_val(ri, field.fi))
					ui.save_state(e.id, 'focused_pk', pk)
					ui.save_state(e.id, 'focused_group_path', null)
				}
			}
			let col = fi != null ? e.all_fields[fi].name : null
			ui.save_state(e.id, 'focused_col', col)
		}

		e.focused_ri = ri
		e.focused_fi = fi
		if (fi != null)
			e.last_focused_fi = fi
		e.sel_change_no = ++sel_change_counter
		if (has_focus_changed)
			e.focus_change_no = e.sel_change_no
		// widgets built earlier in this pass, like the grid when a chart moves
		// the focus, see the change in the next pass.
		ui.rebuild('nav_focus')
	}

	// Use the selection modes of set_focus(). End the edit before focusing
	// another cell or selecting 'all' or 'siblings'.
	e.focus_cell = function(ri, fi, select) {
		if (ri != e.focused_ri || fi != e.focused_fi
			|| select == 'all' || select == 'siblings'
		)
			e.exit_edit()
		set_focus(ri, fi, select)
	}

	// In row-select mode, every field of a selected row is selected.
	e.is_cell_selected = function(ri, fi) {
		if (cell_bit(e.sel_mask, ri, fi))
			return true

		// Check the selection rectangle if the cell has no bit in sel_mask. Use
		// its visible row and column positions. In row-select mode the
		// rectangle covers all fields.
		if (sel_anchor_ri == null || e.visible_i[ri] == NONE)
			return false
		let vi = e.visible_i
		let af = e.all_fields
		return between(vi[ri], vi[sel_anchor_ri], vi[sel_end_ri])
			&& is_rect_row(ri)
			&& (!e.cell_select_mode
				|| between(af[fi].vfi, af[sel_anchor_fi].vfi, af[sel_end_fi].vfi)
					&& is_rect_field(af[fi]))
	}

	// -> the row has a selected cell.
	e.is_row_selected = function(ri) {
		let word_n = e.mask_word_n
		for (let w = 0; has_sel_bits && w < word_n; w++)
			if (e.sel_mask[ri * word_n + w])
				return true
		if (sel_anchor_ri == null || e.visible_i[ri] == NONE)
			return false
		let vi = e.visible_i
		return between(vi[ri], vi[sel_anchor_ri], vi[sel_end_ri]) && is_rect_row(ri)
	}

	e.has_extra_selection = function(ri, fi) {
		for (let vri = 0; vri < e.visible_n; vri++) { // visible row index
			let ri1 = e.visible_ris[vri]
			for (let vfi = 0; vfi < e.visible_fields.length; vfi++) {
				let fi1 = e.visible_fields[vfi].fi
				if ((ri1 != ri || e.cell_select_mode && fi1 != fi)
					&& e.is_cell_selected(ri1, fi1)
				)
					return true
			}
		}
		return false
	}

	// -> [vri1, vri2, vfi1, vfi2]: the visible rows and fields of the selection
	// rectangle, inclusive, or of the focused cell when the selection has no
	// rectangle; null in row-select mode or with no focused cell. The array is
	// reused.
	let sel_rect_bounds = [0, 0, 0, 0] // [vri1, vri2, vfi1, vfi2]
	e.sel_rect = function() {
		if (!e.cell_select_mode)
			return null
		let has_rect = sel_anchor_ri != null
		if (!has_rect && (e.focused_ri == null || e.focused_fi == null))
			return null
		let ri1 = has_rect ? sel_anchor_ri : e.focused_ri
		let ri2 = has_rect ? sel_end_ri    : e.focused_ri
		let fi1 = has_rect ? sel_anchor_fi : e.focused_fi
		let fi2 = has_rect ? sel_end_fi    : e.focused_fi
		let vri1 = e.visible_i[ri1]
		let vri2 = e.visible_i[ri2]
		let vfi1 = e.all_fields[fi1].vfi
		let vfi2 = e.all_fields[fi2].vfi
		sel_rect_bounds[0] = min(vri1, vri2)
		sel_rect_bounds[1] = max(vri1, vri2)
		sel_rect_bounds[2] = min(vfi1, vfi2)
		sel_rect_bounds[3] = max(vfi1, vfi2)
		return sel_rect_bounds
	}

	// call fn(ri) for each row with a selected cell, in display order.
	// check only visible rows because hidden rows cannot be selected.
	e.each_selected_row = function(fn) {
		if (!has_sel_bits && sel_anchor_ri == null)
			return
		for (let i = 0; i < e.visible_n; i++) {
			let ri = e.visible_ris[i]
			if (e.is_row_selected(ri))
				fn(ri)
		}
	}

	// -> [ri, ...]: the selected rows that have a pk on the server, the
	// focused row first.
	e.selected_server_ris = function() {
		let sel_ris = []
		e.each_selected_row(function(ri) {
			if (e.is_new(ri)) // row is not on the server yet
				return
			if (e.is_group_row(ri)) // group rows have no pk
				return
			if (ri == e.focused_ri) // this comes first
				sel_ris.unshift(ri)
			else
				sel_ris.push(ri)
		})
		return sel_ris
	}

	// -> index of the focused row in visible_ris, or null.
	e.focused_vri = function() {
		return e.focused_ri != null ? e.visible_i[e.focused_ri] : null
	}

	// -> index of the focused field in visible_fields, or null.
	e.focused_vfi = function() {
		return e.focused_fi != null ? e.all_fields[e.focused_fi].vfi : null
	}

	// -> the server value of the focused row's col, or null.
	e.focused_row_cell_val = function(col) {
		return e.focused_ri != null
			? col_val(e.focused_ri, e.all_fields_map[col].fi) : null
	}

	e.can_focus_cell = function(ri, fi) {
		return !has_row_option(ri, e.no_focus_field)
			&& (!e.cell_select_mode || e.all_fields[fi].focusable != false)
	}

	// find a focusable cell at (rows, cols) relative distance from (ri, fi).
	// ri/fi = true: start at focused row/field.
	// ri/fi = null: start outside the nav to get to the first/last row/field.
	// if row can't move, field won't move.
	//   opt.editable          : skip cells the user can't edit.
	//   opt.must_move         : fail if neither the row nor the field moved.
	//   opt.must_not_move_row : fail if the row moved.
	//   opt.must_not_move_col : fail if the field moved.
	// -> [ri, fi], or [null, null] if no cell was found or a condition failed.
	e.first_focusable_cell = function(ri, fi, rows, cols, opt) {
		let editable = opt?.editable

		rows = rows ?? 0 // by default find the first focusable row.
		cols = cols ?? 0 // by default find the first focusable col.
		let vri_inc = strict_sign(rows)
		let vfi_inc = strict_sign(cols)
		rows = abs(rows)
		cols = abs(cols)

		let vri = ri === true ? e.focused_vri()
			: ri != null && e.visible_i[ri] != NONE ? e.visible_i[ri] : null
		let vfi = fi === true ? e.all_fields[e.last_focused_fi]?.vfi ?? null
			: fi != null ? e.all_fields[fi].vfi : null

		// When starting outside the rows or fields, count the first one found.
		if (vri == null && rows)
			rows--
		if (vfi == null && cols)
			cols--

		let move_row = rows >= 1
		let start_vri = vri
		let start_vfi = vfi

		// the default cell is the first or the last depending on direction.
		vri ??= vri_inc * -1/0
		vfi ??= vfi_inc * -1/0

		// clamp out-of-bound row/col indices.
		vri = clamp(vri, 0, e.visible_n - 1)
		vfi = clamp(vfi, 0, e.visible_fields.length - 1)

		// find the last valid row, stopping after the specified row count.
		let last_vri = null // last focusable row reached
		while (vri >= 0 && vri < e.visible_n) {
			let ri1 = e.visible_ris[vri]
			if (!has_row_option(ri1, e.no_focus_field)
				&& (!editable || can_change_row(ri1))
			) {
				last_vri = vri
				if (rows <= 0)
					break
			}
			rows--
			vri += vri_inc
		}
		if (last_vri == null)
			return [null, null]
		let found_ri = e.visible_ris[last_vri]

		// Keep the field unchanged if the row could not move as requested.
		let row_moved = last_vri != start_vri
		if (move_row && !row_moved)
			cols = 0

		// In row-select mode, return null for the field.
		let last_vfi = null // last focusable field reached
		while (e.cell_select_mode && vfi >= 0
			&& vfi < e.visible_fields.length
		) {
			let fi1 = e.visible_fields[vfi].fi
			if (e.can_focus_cell(found_ri, fi1)
				&& (!editable || e.can_change_val(found_ri, fi1))
			) {
				last_vfi = vfi
				if (cols <= 0)
					break
			}
			cols--
			vfi += vfi_inc
		}

		let col_moved = e.cell_select_mode && last_vfi != start_vfi

		if (opt?.must_move && !(row_moved || col_moved))
			return [null, null]
		if ((opt?.must_not_move_row && row_moved)
			|| (opt?.must_not_move_col && col_moved))
			return [null, null]

		let found_fi = last_vfi != null ? e.visible_fields[last_vfi].fi : null
		return [found_ri, found_fi]
	}

	// move focus by the requested number of visible rows and fields.
	// Start editing with ev.enter_edit, or continue editing when
	// stay_in_edit_mode is set. Skip cells the user cannot edit in these
	// cases, unless ev.focus_non_editable_if_not_found is set.
	// -> false: no cell was found.
	e.move_focus = function(ri, fi, rows, cols, ev) {
		ev = ev || empty
		let was_editing = ev.was_editing || e.editing
		let enter_edit = !e.is_picker
			&& (ev.enter_edit || (was_editing && e.stay_in_edit_mode))
		let editable = (ev.editable || enter_edit)
			&& !ev.focus_non_editable_if_not_found

		let [ri1, fi1] = e.first_focusable_cell(ri, fi, rows, cols, {
			editable          : editable,
			must_move         : ev.must_move,
			must_not_move_row : ev.must_not_move_row,
			must_not_move_col : ev.must_not_move_col,
		})
		if (ri1 == null)
			return false

		e.focus_cell(ri1, fi1, ev.select)

		// Keep the dropdown closed when continuing an edit in another cell,
		// unless the caller requests it or the field requires it.
		if (enter_edit && fi1 != null)
			e.enter_edit({
				sel_i           : ev.sel_i,
				sel_len         : ev.sel_len,
				advance_on_exit : ev.advance_on_exit,
				open_popup      : ev.open_popup ?? false,
			})

		return true
	}

	e.focus_next_cell = function(cols, ev) {
		let dir = strict_sign(cols)
		let auto_advance_row = ev?.auto_advance_row || e.auto_advance_row
		return e.move_focus(true, true, dir * 0, cols,
				assign({must_move: true}, ev))
			|| (auto_advance_row
				&& e.move_focus(true, true, dir, dir * -1/0, ev))
	}

	e.is_last_row_focused = function() {
		let [ri] = e.first_focusable_cell(true, true, 1, 0, {must_move: true})
		return ri == null
	}

	// Select all cells without changing focus.
	e.select_all_cells = function() {
		e.focus_cell(e.focused_ri, e.focused_fi, 'all')
	}

	// Select the visible siblings of the focused row, whole rows, without
	// changing focus.
	e.select_sibling_cells = function() {
		e.focus_cell(e.focused_ri, e.focused_fi, 'siblings')
	}

	// -> true if every visible sibling of the focused row is selected whole,
	// or if no row is focused.
	e.are_siblings_selected = function() {
		let ri = e.focused_ri
		if (ri == null)
			return true
		let p = e.parent_ri[ri]
		for (let i = 0; i < e.visible_n; i++) {
			let ri1 = e.visible_ris[i]
			if (e.parent_ri[ri1] != p || has_row_option(ri1, e.no_focus_field))
				continue
			if (e.cell_select_mode) {
				for (let field of e.visible_fields)
					if (is_rect_field(field) && !e.is_cell_selected(ri1, field.fi))
						return false
			} else if (!e.is_row_selected(ri1)) {
				return false
			}
		}
		return true
	}

	/// editing state ---------------------------------------------------------

	// Start editing the focused cell. Return false if the user can't edit it.
	// sel_i, sel_len: initial text selection, as in ui.select_text().
	// Select all text by default.
	// open_popup: false to leave the editor's dropdown closed.
	e.enter_edit = function(opt) {
		if (e.editing)
			return true
		let ri = e.focused_ri
		let fi = e.focused_fi
		if (ri == null || fi == null)
			return false
		if (e.is_picker || !e.can_change_val(ri, fi))
			return false
		e.editing = true
		e.advance_on_exit = opt?.advance_on_exit ?? false
		let sel_i   = opt?.sel_i
		let sel_len = opt?.sel_len
		if (sel_i == null) { // select all of it
			sel_i = 0
			sel_len = 1/0
		}
		e.edit_sel_i   = sel_i
		e.edit_sel_len = sel_len
		e.edit_open_popup = opt?.open_popup != false
		return true
	}

	// End the edit. With ev.cancel, revert the edited cell.
	e.exit_edit = function(ev) {
		if (!e.editing)
			return
		e.editing = false
		e.advance_on_exit = false
		e.edit_open_popup = false
		if (ev?.cancel)
			e.revert_cell(e.focused_ri, e.focused_fi)
	}

	// cells that act on a click instead of opening an editor.
	e.cell_clickable = function(ri, fi) {
		return !e.is_picker && !!e.all_fields[fi].is_bool
			&& e.can_change_val(ri, fi)
	}

	e.do_cell_click = function(ri, fi, ev) {
		if (e.all_fields[fi].is_bool)
			e.set_cell_val(ri, fi, !e.cell_input_val(ri, fi), ev)
	}

	/// visible fields --------------------------------------------------------

	// return a mask with one bit per field (32 fields per mask element).
	function fields_mask(fields) {
		let mask = new Uint32Array(e.mask_word_n)
		for (let field of fields)
			mask[field.fi >>> 5] |= 1 << (field.fi & 31)
		return mask
	}

	// Use e.cols, then the rowset's cols, then all non-hidden rowset fields.
	// Skip internal fields. When grouping, show $group first and hide the
	// grouping columns: we already show their values in the group label.
	// Unfocus hidden fields and reset selection to the focused cell or row.
	function update_visible_fields() {
		let fields = e.is_grouped ? [group_field] : []
		for (let field of e.all_fields)
			field.vfi = null
		for (let col of words(e.cols ?? rowset_cols)) {
			let field = e.all_fields_map[col]
			if (warn_if(!field, e.id, 'unknown column:', col))
				continue
			if (field.internal || field == group_field)
				continue
			if (e.is_grouped && group_fis.has(field.fi))
				continue
			fields.push(field)
		}
		for (let vfi = 0; vfi < fields.length; vfi++)
			fields[vfi].vfi = vfi
		e.visible_fields = fields // visible fields, in display order
		set_focus(e.focused_ri, e.focused_fi)
	}

	let col_ws_id = (e.rowset_name ? 'rowset.'+e.rowset_name : e.id)+'.col_ws'

	e.get_col_w = function(field) {
		return ui.saved_state[col_ws_id]?.[field.name] ?? field.w
	}

	e.save_col_w = function(field, w) {
		if (ui.saved_state[col_ws_id]?.[field.name] == w)
			return false
		ui.save_state(col_ws_id, field.name, w)
		return true
	}

	function set_cols(col_names, ev) {
		e.exit_edit()
		let cols = col_names.join(' ')
		e.cols = cols == rowset_cols ? null : cols
		update_visible_fields()
		if (ev?.input)
			ui.save_state(e.id, 'cols', e.cols)
	}

	// add field at vfi or remove it from visible columns.
	// refuse to hide a field with edits, except the pos and parent fields.
	e.showhide_field = function(field, show, vfi, ev) {
		let col_names = words(e.cols ?? rowset_cols)
		let col_i = col_names.indexOf(field.name) // index in col_names
		if (show && col_i == -1) {
			insert(col_names, vfi, field.name)
		} else if (!show && col_i != -1) {
			if (field != e.pos_field && field != e.parent_field)
				for (let row_i = 0; row_i < e.row_n; row_i++)
					if (e.is_cell_modified(e.base_ris[row_i], field.fi))
						return false
			col_names.splice(col_i, 1)
		}
		set_cols(col_names, ev)
		return true
	}

	// move field before over_field, or to the end if over_field = null.
	// keeps grouping columns (which are hidden while grouped) in their places.
	// set e.cols to null if the result comes back as the default order.
	e.move_field = function(field, over_field, ev) {
		if (field == group_field || field == over_field)
			return
		let col_names = words(e.cols ?? rowset_cols)
		col_names.splice(col_names.indexOf(field.name), 1)
		let over_i = over_field == null ? col_names.length
			: over_field == group_field ? 0
			: col_names.indexOf(over_field.name)
		col_names.splice(over_i, 0, field.name)
		set_cols(col_names, ev)
	}

	/// row orders ------------------------------------------------------------

	// Set parent_ri from the parent_id column. Sort rows by parent_id and
	// compare them with the id index in order. Use no parent when no id
	// matches.
	function set_tree_parents() {
		let id_field = e.id_field
		let parent_field = e.parent_field
		let id_index = get_index(id_field.name).ris // dynamic row index by id
		let id_ris = id_index.array // rows sorted by id
		let sort_fields = [{field: parent_field, desc: false}]
		let pid_ris = e.base_ris.slice(0, e.row_n)
		pid_ris = radix_sort(e.col_vals, pid_ris, e.row_n, sort_fields)
		let id_vals = e.col_vals[id_field.fi]
		let parent_vals = e.col_vals[parent_field.fi]
		let i = 0 // index into id_ris
		let id_cmp = id_field.col_storage.compare_cell
		for (let j = 0; j < e.row_n; j++) {
			let ri = pid_ris[j]
			let parent_id = parent_field.col_storage.get(parent_vals, ri)
			let parent_ri = NONE
			if (parent_id != null) {
				while (i < id_index.len) {
					let cmp = id_cmp(id_vals, id_ris[i], parent_id, id_field)
					if (cmp >= 0) {
						if (cmp == 0)
							parent_ri = id_ris[i]
						break
					}
					i++
				}
			}
			e.parent_ri[ri] = parent_ri
		}
	}

	function update_is_tree() {
		e.is_tree = e.can_be_tree && !e.flat && !e.is_grouped
			&& !e.vertical_layout // tree view
		let tree_col = e.tree_col ?? rowset_tree_col
		let tree_col_field = e.all_fields_map[tree_col]
		// the field that shows the indent and the collapse button
		e.tree_field = e.is_grouped ? group_field
			: !e.is_tree || tree_col === false ? null
			: tree_col_field?.vfi != null ? tree_col_field
			: e.visible_fields[0] ?? null
	}

	// Stage 3. Build child lists from sorted_ris and group_ris. Visit each
	// parent before its children to write tree_ris, tree_i and depth. Count
	// descendants by visiting the rows backward. In flat view, use sorted_ris
	// directly as tree_ris.
	function update_tree_ris() {
		let n = e.row_n
		if (!(e.is_tree || e.is_grouped)) {
			e.tree_ris = e.sorted_ris
			e.tree_n = n
			e.depth.fill(0)
			e.desc_count.fill(0)
			return
		}

		// build each row's child list, in sort order.
		let parent_ri = e.parent_ri
		let first_root_ri = NONE
		let ris_lists = [e.sorted_ris.subarray(0, n), e.group_ris]
		// Process data rows and group rows separately. Each group has only data
		// rows or only subgroups as children.
		for (let ris of ris_lists)
			for (let i = 0; i < ris.length; i++)
				first_child_ri[ris[i]] = NONE
		for (let ris of ris_lists) {
			// Visit rows backward and prepend each one to preserve their order.
			for (let i = ris.length - 1; i >= 0; i--) {
				let ri = ris[i]
				let p = parent_ri[ri]
				if (p == NONE) {
					next_sibling_ri[ri] = first_root_ri
					first_root_ri = ri
				} else {
					next_sibling_ri[ri] = first_child_ri[p]
					first_child_ri[p] = ri
				}
			}
		}

		// Visit each parent before its children. Record each row's position and
		// depth.
		let tree_ris = tree_ris_buf
		let tree_i = e.tree_i
		let depth = e.depth
		let desc_count = e.desc_count
		let tree_n = 0 // rows reached
		let d = 0 // depth of ri
		let ri = first_root_ri
		while (ri != NONE) {
			tree_i[ri] = tree_n
			tree_ris[tree_n++] = ri
			depth[ri] = d
			desc_count[ri] = 0
			if (first_child_ri[ri] != NONE) {
				ri = first_child_ri[ri]
				d++
			} else {
				// Find a next sibling. If this row has none, try its parent and
				// continue upward.
				while (ri != NONE && next_sibling_ri[ri] == NONE) {
					ri = parent_ri[ri]
					d--
				}
				if (ri != NONE)
					ri = next_sibling_ri[ri]
			}
		}

		// Count descendants backward so that each child has its count before
		// adding it to the parent's count.
		for (let i = tree_n - 1; i >= 0; i--) {
			let ri = tree_ris[i]
			let p = parent_ri[ri]
			if (p != NONE)
				desc_count[p] += desc_count[ri] + 1
		}
		e.tree_ris = tree_ris
		e.tree_n = tree_n

		// Check for cycles by comparing the number of rows visited with the
		// total row count.
		if (e.is_tree && tree_n < n) {
			warn(e.id, 'circular parent refs: showing the rows flat')
			e.can_be_tree = false
			e.parent_ri.fill(NONE)
			update_is_tree()
			update_tree_ris()
		}
	}

	// Stage 4. Mark parents with descendants passing the filter. Visit
	// tree_ris backward to check descendants before their parents.
	function update_pass_desc() {
		let tree_ris = e.tree_ris
		let row_flags = e.row_flags
		for (let i = 0; i < e.tree_n; i++)
			row_flags[tree_ris[i]] &= ~ROW_PASS_DESC
		if (!(e.is_tree || e.is_grouped))
			return
		let parent_ri = e.parent_ri
		for (let i = e.tree_n - 1; i >= 0; i--) {
			let ri = tree_ris[i]
			let p = parent_ri[ri]
			if (p != NONE && row_flags[ri] & (ROW_PASS | ROW_PASS_DESC))
				row_flags[p] |= ROW_PASS_DESC
		}
		update_aggs()
	}

	// Stage 5. Build the visible row order and keep the previous order in the
	// other buffer. With reset_sel, select only the focused cell; moves and
	// server updates keep the selection. Clear focus if the focused row is
	// hidden. To
	// choose a nearby row, the UI must read visible_i before the operation.
	function update_visible_ris(reset_sel = true) {
		// Record or clear the selection rectangle before changing visible
		// positions.
		if (reset_sel)
			set_rect(null, null, null, null)
		else
			commit_rect()

		// Write visible rows into the other buffer. Skip a row and its
		// descendants if none pass the filter. Include a collapsed row without
		// its descendants.
		let ris = prev_visible_ris
		let visible_i  = e.visible_i
		let tree_ris   = e.tree_ris
		let row_flags  = e.row_flags
		let desc_count = e.desc_count
		visible_i.fill(NONE)
		let n = 0 // visible row count
		for (let i = 0; i < e.tree_n; ) {
			let ri = tree_ris[i]
			let flags = row_flags[ri]
			if (!(flags & (ROW_PASS | ROW_PASS_DESC))) {
				i += desc_count[ri] + 1
			} else {
				visible_i[ri] = n
				ris[n++] = ri
				i += flags & ROW_COLLAPSED ? desc_count[ri] + 1 : 1
			}
		}

		set_focus(e.focused_ri, e.focused_fi,
			reset_sel ? null : 'deselect_hidden')

		// show the new list; keep the old buffer for the next run.
		prev_visible_ris = e.visible_ris
		e.visible_ris = ris
		e.visible_n = n
	}

	function update_tree_and_visible_ris(reset_sel) { // stages 3-5
		update_tree_ris()
		update_pass_desc()
		update_visible_ris(reset_sel)
	}

	/// collapse/expand -------------------------------------------------------

	// mark parents of modified rows in tree_ris[i1 .. i2]. Visit children
	// before parents so that we also mark ancestors.
	function modified_desc_rows(i1, i2) { // -> Uint8Array by ri
		let has_modified_desc = new Uint8Array(cap)
		for (let i = i2; i >= i1; i--) {
			let ri = e.tree_ris[i]
			let p = e.parent_ri[ri]
			if (p != NONE && (has_modified_desc[ri] || is_row_modified(ri)))
				has_modified_desc[p] = 1
		}
		return has_modified_desc
	}

	function set_row_collapsed(ri, collapsed) {
		set_bits(e.row_flags, ri, ROW_COLLAPSED, collapsed)
		// group rows are rebuilt: keep their state by label path.
		if (e.row_flags[ri] & ROW_GROUP)
			if (collapsed == e.start_expanded)
				toggled_group_paths.add(group_path(ri))
			else
				toggled_group_paths.delete(group_path(ri))
	}

	e.expand_to_view_row = function(ri) {
		set_bits(e.row_flags, ri, ROW_PASS, true)
		if (e.visible_i[ri] == NONE) {
			for (let p = e.parent_ri[ri]; p != NONE; p = e.parent_ri[p]) {
				set_row_collapsed(p, false)
				e.row_flags[p] |= ROW_PASS_DESC
			}
			update_visible_ris()
		}
	}

	// ri = row index or array in tree order; null: all roots.
	// recursive: change descendants too.
	// ancestors of modified rows stay expanded so that edits are not hidden.
	e.set_collapsed = function(ri, collapsed, recursive) {
		if (!(e.is_tree || e.is_grouped))
			return
		let ris = isarray(ri) ? ri : [ri]
		if (!ris.length)
			return
		let i1 = ris[0] == null ? 0 : e.tree_i[ris[0]]
		let i2 = -1
		let last_i = -1
		let parent_ids
		for (let ri1 of ris) {
			let first_i = ri1 == null ? 0 : e.tree_i[ri1]
			if (first_i <= last_i)
				continue
			let end_i = ri1 == null ? e.tree_n - 1
				: first_i + e.desc_count[ri1]
			i2 = max(i2, end_i)
			last_i = ri1 == null || recursive ? end_i : first_i
			if (!collapsed && e.partial_load && e.is_tree) {
				for (let i = first_i; i <= last_i; i++) {
					let ri2 = e.tree_ris[i]
					if (!(ri1 != null || recursive || e.depth[ri2] == 0))
						continue
					if (!has_unloaded_children(ri2))
						continue
					if (active_req)
						return
					parent_ids ??= []
					parent_ids.push(col_val(ri2, e.id_field.fi))
					if (recursive)
						i += e.desc_count[ri2]
				}
			}
		}
		e.exit_edit()
		let has_modified_desc = collapsed && e.modified_n
			? modified_desc_rows(i1, i2) : null
		last_i = -1
		for (let ri1 of ris) {
			let first_i = ri1 == null ? 0 : e.tree_i[ri1]
			if (first_i <= last_i)
				continue
			last_i = ri1 == null ? e.tree_n - 1
				: recursive ? first_i + e.desc_count[ri1] : first_i
			for (let i = first_i; i <= last_i; i++) {
				let ri2 = e.tree_ris[i]
				if ((ri1 != null || recursive || e.depth[ri2] == 0)
					&& !has_modified_desc?.[ri2])
					set_row_collapsed(ri2, collapsed)
			}
		}
		update_visible_ris(true)
		if (parent_ids)
			send_children_req(parent_ids, !!recursive)
	}

	// show a tree nav's rows as a flat list.
	e.set_flat = function(flat) {
		e.exit_edit()
		e.flat = flat // flat view of a tree nav
		update_is_tree()
		update_tree_and_visible_ris()
	}

	// lay out a grid's rows as columns, which shows a tree nav's rows flat.
	e.set_vertical_layout = function(vertical_layout) {
		e.exit_edit()
		e.vertical_layout = vertical_layout
		ui.save_state(e.id, 'vertical_layout', vertical_layout)
		update_is_tree()
		update_tree_and_visible_ris()
	}

	/// sorting ---------------------------------------------------------------

	// parse order_by, 'col1[:desc] ...', into map(field -> desc), in order.
	// ignore unknown columns and columns that cannot be sorted.
	function parse_order_by(order_by) {
		let sort_fields = map()
		for (let s of words(order_by)) {
			let [col, dir] = s.split(':')
			assert(dir == null || dir == 'asc' || dir == 'desc',
				'invalid sort direction: ', dir)
			let field = e.all_fields_map[col]
			if (field?.sortable)
				sort_fields.set(field, dir == 'desc')
		}
		return sort_fields
	}

	// move modified rows first, in base_ris order, then keep the remaining rows
	// in sort order. return a new array, or sorted_ris if no row is modified.
	function move_modified_rows_first(sorted_ris) {
		if (!e.modified_n)
			return sorted_ris
		let n = e.row_n
		let ris = new Uint32Array(n) // result
		let j = 0 // next index into ris

		// copy modified rows in stored order.
		for (let i = 0; i < n; i++)
			if (is_row_modified(e.base_ris[i]))
				ris[j++] = e.base_ris[i]

		// copy the remaining rows in sort order.
		for (let i = 0; i < n; i++)
			if (!is_row_modified(sorted_ris[i]))
				ris[j++] = sorted_ris[i]
		return ris
	}

	// Stage 2. order_by = 'col1[:desc] ...' | cmp(ri1, ri2) | null.
	// put modified rows first, in base_ris order.
	function sort_ris(order_by) {
		let sort_fields = isstr(order_by) ? parse_order_by(order_by) : null

		// mark each field with its place in order_by for the grid to draw.
		for (let field of e.all_fields) {
			field.sort_i = null
			field.sort_desc = null
		}
		let i = 0 // field's place in order_by
		if (sort_fields)
			for (let [field, desc] of sort_fields) {
				field.sort_i = i++
				field.sort_desc = desc
			}

		if (isfunc(order_by) || sort_fields?.size) {
			e.order_by = order_by
			e.sorted_ris = move_modified_rows_first(
				sorted_copy(e.base_ris, e.row_n, order_by))
		} else {
			e.order_by = null
			e.sorted_ris = e.base_ris
		}
		reset_pinned()
	}

	let sorted_lookups_change_no = 0 // max rows_change_no of sorted lookup navs
	let filtered_lookups_change_no = 0
	let grouped_lookups_change_no = 0 // max rows_change_no of grouped lookup navs

	// -> the first n entries of ris sorted by order_by, in a new array.
	function sorted_copy(ris, n, order_by) {
		let sorted_ris = ris.slice(0, n)
		if (isfunc(order_by))
			return sorted_ris.sort(order_by)
		let sort_fields = []
		for (let [field, desc] of parse_order_by(order_by)) {
			if (field.rank)
				sort_fields.push({rank: ri => field.rank(e, ri)})

			// lookup col: sort by lookup col display values.
			let ln = field.lookup_nav
			if (ln) {
				if (!ln.ready)
					return sorted_ris
				sorted_lookups_change_no =
					max(sorted_lookups_change_no, ln.rows_change_no)
			}
			let df = lookup_name_field(field, ln)
			if (df) {
				let vals = new Array(slot_n)
				for (let i = 0; i < n; i++) {
					let ri = ris[i]
					let v = col_val(ri, field.fi)
					let ln_ri = v != null ? e.lookup_val(ri, field, v) : null
					vals[ri] = ln_ri != null ? ln.cell_val(ln_ri, df.name) : v
				}
				vals = df.col_storage.load_col(vals, slot_n)
				sort_fields.push({field: df, desc, vals})

			} else {
				sort_fields.push({field, desc})
			}
		}
		return radix_sort(e.col_vals, sorted_ris, n, sort_fields)
	}

	// A full sort or filter by the user puts every row in place except the
	// modified rows.
	function reset_pinned() {
		let row_flags = e.row_flags
		let has_modifications = e.modified_n > 0
		for (let i = 0; i < e.row_n; i++) {
			let ri = e.base_ris[i]
			set_bits(row_flags, ri, ROW_PINNED,
				has_modifications && is_row_modified(ri))
		}
	}

	e.set_order_by = function(order_by) {
		e.exit_edit()
		sort_ris(order_by)
		if (e.is_grouped)
			regroup()
		update_tree_and_visible_ris()
	}

	function has_loading_lookups() {
		for (let field of e.all_fields)
			if (field.lookup_nav && !field.lookup_nav.ready)
				return true
		return false
	}

	function update_if_lookups_changed() {
		if (!e.loaded || has_loading_lookups())
			return
		let want_sort = false
		let want_filter = false
		let want_regroup = false // group labels show lookup values
		for (let field of e.all_fields) {
			if (!field.lookup_nav)
				continue
			if (field.sort_i != null
				&& field.lookup_nav.rows_change_no > sorted_lookups_change_no)
				want_sort = true
			if (field.filter && !field.filter_field.filter_expr
				&& field.lookup_nav.rows_change_no > filtered_lookups_change_no)
				want_filter = true
			if (e.is_grouped && group_fis.has(field.fi)
				&& field.lookup_nav.rows_change_no > grouped_lookups_change_no)
				want_regroup = true
		}
		if (want_sort)
			sort_placed_rows()
		if (e.is_grouped && (want_sort || want_regroup))
			regroup()
		if (want_filter) {
			update_row_filter()
			update_pass()
		}
		if (want_sort || want_regroup) {
			update_tree_and_visible_ris(false)
		} else if (want_filter) {
			update_pass_desc()
			update_visible_ris(false)
		}
	}

	function focus_saved_cell() {
		// restore focused row from saved focused_group_path or focused_pk.
		let focused_group_path = ui.saved_state[e.id]?.focused_group_path
		let focused_pk = ui.saved_state[e.id]?.focused_pk
		let focused_ri = null
		if (focused_group_path != null)
			focused_ri = find_group_ri(focused_group_path)
		else if (focused_pk)
			for (let i = 0; i < e.row_n; i++) {
				let ri = e.base_ris[i]
				if (compare_row(ri, e.pk_fields, focused_pk) == 0) {
					focused_ri = ri
					break
				}
			}
		let focused_col = ui.saved_state[e.id]?.focused_col
		e.move_focus(focused_ri, e.all_fields_map[focused_col]?.fi ?? null)
	}

	function finish_load() {
		if (e.ready || !e.loaded || has_loading_lookups())
			return
		focus_saved_cell()
		e.ready = true
	}

	// dir: 'asc' | 'desc' | 'toggle' | false. A field already in order_by
	// keeps its priority.
	e.set_order_by_dir = function(field, dir, keep_others, ev) {
		if (ev?.input && !e.can_sort_rows)
			return
		if (!field.sortable)
			return
		if (dir == 'toggle')
			dir = field.sort_i == null ? 'asc' : field.sort_desc ? false : 'desc'
		let sort_fields = keep_others && isstr(e.order_by)
			? parse_order_by(e.order_by) : map()
		if (dir)
			sort_fields.set(field, dir == 'desc')
		else
			sort_fields.delete(field)
		let order_by = [...sort_fields]
			.map(([field, desc]) => field.name + (desc ? ':desc' : ''))
			.join(' ')
		e.set_order_by(order_by || null)
		if (ev?.input)
			ui.save_state(e.id, 'order_by', e.order_by)
	}

	/// filtering -------------------------------------------------------------

	// expr: [bin_oper, expr1, ...] | [un_oper, expr] | [bin_oper, col, val]
	e.expr_filter = function(expr) {
		let expr_bin_ops = {'&&': 1, '||': 1}
		let expr_un_ops = {'!': 1}
		let s = []
		function push_expr(expr) {
			let op = expr[0]
			if (op in expr_bin_ops) {
				assert(expr.length > 1)
				s.push('(')
				for (let i = 1; i < expr.length; i++) {
					if (i > 1)
						s.push(' '+op+' ')
					push_expr(expr[i])
				}
				s.push(')')
			} else if (op in expr_un_ops) {
				s.push('('+op+'(')
				push_expr(expr[1])
				s.push('))')
			} else {
				s.push('col_val(ri, '+e.all_fields_map[expr[1]].fi+') '
					+expr[0]+' '+json(expr[2]))
			}
		}
		push_expr(expr)
		if (!s.length)
			return return_true
		s = 'let f = function(ri) {\n\treturn ' + s.join('') + '\n}; f'
		return eval(s)
	}

	e.filter_rows = function(ris, expr) {
		let f = e.expr_filter(expr)
		return ris.filter(ri => f(ri))
	}

	function has_number_filter(field) {
		return !field.lookup_rowset_name
			&& !!(field.is_number || field.is_time || field.is_timeofday)
	}

	function val_filter_simple(field, expr) {

		let fi = field.fi

		let f = field.parse_filter?.(expr)
		if (f)
			return ri => f(col_val(ri, fi))

		if (has_number_filter(field)) {

			let parse = v => field.validator.parse(v)

			// range: n1..n2
			{
				let [v1, v2] = captures(expr, /^(.*?)\.\.(.*?)$/)
				if (v1 != null) {
					v1 = parse(v1)
					v2 = parse(v2)
					if (v1 == null || v2 == null)
						return
					return ri => col_val(ri, fi) >= v1 && col_val(ri, fi) <= v2
				}
			}

			// inequality: >= n, <= n, > n, < n
			{
				let [op, n] = captures(expr, /^(>=|<=|>|<)(.*)/)
				if (op != null) {
					n = parse(n)
					if (n == null)
						return
					if (op == '>=')
						return ri => col_val(ri, fi) >= n
					else if (op == '<=')
						return ri => col_val(ri, fi) <= n
					else if (op == '>')
						return ri => col_val(ri, fi) > n
					else if (op == '<')
						return ri => col_val(ri, fi) < n
					else
						return
				}
			}

			// exact match: n
			{
				let n = parse(expr)
				if (n == null)
					return
				return ri => col_val(ri, fi) === n
			}

		}

		let shown_text = ri => {
			let v = col_val(ri, fi)
			return fold_text(e.build_val(ri, field, v) ?? '')
		}
		expr = fold_text(expr)

		// exact match: =s
		if (expr.startsWith('=')) {
			let s = expr.slice(1)
			return ri => shown_text(ri) == s
		}

		// starts with: ^s
		if (expr.startsWith('^')) {
			let s = expr.slice(1)
			return ri => shown_text(ri).startsWith(s)
		}

		// ends with: s$
		if (expr.endsWith('$')) {
			let s = expr.slice(0, -1)
			return ri => shown_text(ri).endsWith(s)
		}

		// includes: [~]s
		if (expr.startsWith('~')) // prefix to avoid having to escape ^, $ etc.
			expr = expr.slice(1)
		return ri => shown_text(ri).includes(expr)

	}

	function val_filter(field, expr) {

		// negation: !expr
		if (expr.startsWith('!')) {
			expr = expr.slice(1)
			let filter = val_filter_simple(field, expr)
			return filter && (ri => !filter(ri))
		}

		return val_filter_simple(field, expr)

	}

	function create_filter_field(field) {
		let opt = assign({
			align: field.align,
			label: field.label,
			is_number_filter: has_number_filter(field),
			icon: field.icon,
			enum_values: field.enum_values,
			enum_labels: field.enum_labels,
			null_text: field.null_text || S('null', 'null'),
		}, field.filter_input)
		if (opt.is_values && !field.not_null)
			opt.enum_values = [...words(opt.enum_values), null]
		let filter_field = ui.create_field(opt)
		if (!filter_field.is_values)
			filter_field.validator = ui.create_validator(filter_field, [{
				name     : 'filter',
				applies  : return_true,
				validate : (filter_field, v) => !!val_filter(field, v),
				error    : (filter_field, s) => S('validation_filter_error',
					'{0}: invalid filter', filter_field.label),
				rule     : (filter_field) => S('validation_filter_rule',
					'{0} must be a valid filter', filter_field.label),
			}], true)
		return filter_field
	}

	// Combine the app filter, locally filtered bound cols, column filters
	// and excluded values into row_filter.
	function update_row_filter() {
		filtered_lookups_change_no = 0
		let tests = [] // [fn(ri) -> passes, ...]
		if (e.filter)
			tests.push(e.filter)
		let param_test_n = 0 // tests from params
		for (let name in param_vals) {
			if (is_server_rowset && !e.params[name]?.client_filter)
				continue
			let vals = param_vals[name] // the tuples, one after another
			let for_cols = e.params[name].for_cols // 'COL ...'
			let fis = words(for_cols) // field indices of the cols
				.map(col => e.all_fields_map[col].fi)
			tests.push(ri => has_tuple(vals, fis.length,
				j => col_val(ri, fis[j])))
			param_test_n++
		}
		for (let field of e.all_fields) {
			if (field.filter) {
				let filter_field = field.filter_field
				if (filter_field.filter_expr) {
					let expr = filter_field.filter_expr(field.filter, field.name)
					if (expr != null)
						tests.push(e.expr_filter(expr))
				} else {
					if (field.lookup_nav)
						filtered_lookups_change_no =
							max(filtered_lookups_change_no,
								field.lookup_nav.rows_change_no)
					tests.push(val_filter(field, field.filter) ?? return_false)
				}
			}
			if (field.exclude_vals)
				tests.push(ri => !field.exclude_vals.has(col_val(ri, field.fi)))
		}
		// params scope the rows, as on the server, so they don't count as a filter.
		e.is_filtered = tests.length > param_test_n
		let n = tests.length
		row_filter = n == 0 ? null : n == 1 ? tests[0] : function(ri) {
			for (let i = 0; i < n; i++)
				if (!tests[i](ri))
					return false
			return true
		}
	}

	// Set is_pass on data rows from row_filter. Keep modified rows, pinned
	// rows and the edited row passing.
	function update_pass() {
		let row_flags = e.row_flags
		let ris = e.base_ris
		let has_modifications = e.modified_n > 0
		for (let i = 0; i < e.row_n; i++) {
			let ri = ris[i]
			set_bits(row_flags, ri, ROW_PASS, !row_filter
				|| (has_modifications && is_row_modified(ri))
				|| row_flags[ri] & ROW_PINNED
				|| (e.editing && ri == e.focused_ri)
				|| row_filter(ri))
		}
	}

	function refilter() {
		update_row_filter()
		reset_pinned()
		update_pass()
		update_pass_desc()
		update_visible_ris(true)
	}

	// filter by fn(ri) -> is_visible; always include modified rows until saved
	// set_filter(null) clears the filter.
	e.set_filter = function(fn) {
		e.exit_edit()
		e.filter = fn // filter function, or null
		refilter()
	}

	// partial nav: a column filter would miss the rows not loaded.
	e.can_filter = function() {
		return !(e.partial_load && e.can_be_tree)
	}

	// s: filter text or selected values, or null to clear the column filter.
	e.set_col_filter = function(fi, s) {
		if (warn_if(!e.can_filter(), e.id, 'no column filters on a partial nav'))
			return
		e.exit_edit()
		let field = e.all_fields[fi]
		field.filter = s
		ui.save_state(e.id+'.col_filters', field.name, s)
		refilter()
	}

	e.clear_col_filters = function() {
		if (warn_if(!e.can_filter(), e.id,
			'no column filters on a partial nav'))
			return
		e.exit_edit()
		for (let field of e.all_fields) {
			if (field.filter == null)
				continue
			field.filter = null
			ui.save_state(e.id+'.col_filters', field.name, null)
		}
		refilter()
	}

	/// params ----------------------------------------------------------------

	function server_param_vals(vals) {
		let params = vals
		for (let name in vals) {
			if (!e.params?.[name]?.client_filter)
				continue
			if (params == vals)
				params = assign(obj(), vals)
			delete params[name]
		}
		return params
	}

	// gathers param vals from bound param sources (master navs and param inputs)
	// into {PARAM -> [val, ...]}
	function read_param_vals() {
		let pv = obj() // {param name -> [val, ...]}

		let frozen_vals = ui.saved_state[e.id+'.frozen_params'] ?? empty_obj
		for (let param in frozen_vals)
			pv[param] = frozen_vals[param]

		for (let param in e.param_sources) {

			if (param in frozen_vals)
				continue

			let source_id = e.param_sources[param] // input id or master nav id
			let s = ui.state_of(source_id)
			if (!s) {
				pv[param] = []
				continue
			}

			let for_cols = e.params?.[param].for_cols // 'COL ...'
			let col_n = for_cols ? words(for_cols).length : 1
			let master_nav = s.nav
			let lookup_cols = e.param_masters[param]?.cols
				?? e.params?.[param].lookup_cols // 'COL ...', or pk
			let is_ready = master_nav?.ready
			let key_fields = is_ready && lookup_cols
				? words(lookup_cols).map(col => master_nav.all_fields_map[col])
				: master_nav?.pk_fields
			let key_n = key_fields?.length

			if (is_ready && key_fields.includes(undefined)) { // missing cols

				warn_once(e.id, 'param', param, 'lookup_cols', lookup_cols,
					'missing in master', source_id)
				pv[param] = []

			} else if (e.params && is_ready && key_n != col_n) { // diff. cols

				warn_once(e.id, 'param', param, 'has', col_n, 'cols but master',
					source_id, 'has', key_n, 'key cols')
				pv[param] = []

			} else if (master_nav) { // param taken from a master nav

				let sel_ris = master_nav.selected_server_ris()

				let focused_ri = master_nav.focused_ri // focused master row, or null
				let has_focused_row = focused_ri != null
				let has_saved_focus = has_focused_row
					&& !master_nav.is_new(focused_ri)
				let focused_ris = has_saved_focus ? [focused_ri] : []

				// before e.params is known, accept_many is unknown: send all the
				// selected rows; if server can't do accept_many, it will use the first.
				let ris = !e.params || e.params[param].accept_many != false
					? sel_ris : focused_ris

				let vals = [] // the key tuples, one after another
				for (let ri of ris)
					for (let field of key_fields)
						vals.push(master_nav.cell_val(ri, field.name))
				pv[param] = vals

			} else { // param taken from an input

				if (col_n > 1) { // bound wrongly (inputs are single-col)

					warn_once(e.id, 'input', source_id, 'is bound to param',
						param, 'which has', col_n, 'cols')
					pv[param] = []

				} else {

					let v = ui.value(source_id)
					pv[param] = v !== undefined ? [v] : []

				}

			}
		}

		// read stored params, unvalidated if e.params are not loaded yet!
		let saved_vals = ui.saved_state[e.id+'.params'] // {param name -> val}
		for (let param in saved_vals)
			pv[param] ??= read_param_bar_vals(param, saved_vals[param])

		// read caller param vals, unvalidated if e.params are not loaded yet!
		for (let param in e.param_bar_vals)
			pv[param] ??= read_param_bar_vals(param, e.param_bar_vals[param])

		return pv
	}

	function read_param_bar_vals(param_name, v) {
		let field
		for (let field1 of e.param_bar_fields ?? empty_array)
			if (field1.name == param_name) {
				field = field1
				break
			}
		if (!field) // e.params not loaded yet, return unvalidated
			return [v]
		field.validation ??= field.validator.create_output() // validator out
		return field.validator.validate(v, field.validation) ? [v] : []
	}

	// force: reload even when the lists didn't change.
	// can_freeze_tab: keep unsaved edits by freezing the dock tab instead.
	function reload_with_params(force, can_freeze_tab) {
		let param_vals1 = read_param_vals()
		if (!force && json(param_vals1) == json(param_vals))
			return
		if (can_freeze_tab && e.can_lose_edits?.())
			for (let param in e.param_sources)
				if (json(param_vals1[param]) != json(param_vals[param])
					&& ui.freeze_current_tab(e.param_sources[param]))
					return
		let server_params_changed = is_server_rowset
			&& json(server_param_vals(param_vals1))
				!= json(server_param_vals(param_vals))
		param_vals = param_vals1
		e.exit_edit()
		if (is_server_rowset && (force || server_params_changed))
			e.reload()
		else {
			// the groups for the param values change with the values.
			if (e.is_grouped && e.keep_empty_groups) {
				regroup()
				update_tree_ris()
			}
			refilter()
			if (e.focused_ri == null)
				focus_saved_cell()
		}
	}

	e.set_param_frozen = function(param, frozen) {
		let val = frozen ? param_vals?.[param] : undefined
		ui.save_state(e.id+'.frozen_params', param, val)
		if (!frozen)
			reload_with_params()
	}

	// -> true if the values val(j) of n cols equal one of the tuples in vals.
	function has_tuple(vals, n, val) {
		for (let i = 0; i < vals.length; i += n) { // a tuple's first value
			let j = 0 // col index
			while (j < n && val(j) === vals[i + j])
				j++
			if (j == n)
				return true
		}
		return false
	}

	// check if params changed and reload if they did.
	// called per-frame, hence sel_change_no to make checking cheaper.
	function reload_if_params_changed() {
		let has_changed = false
		for (let param in e.master_domains) {
			let master0 = e.param_masters[param] // last binding, or undefined
			let master1 = master_choice(e.id, param, null,
				e.params[param].auto_bind, e.master_domains[param])
			if (master1?.id != master0?.id) {
				if (master1) {
					e.param_masters[param] = master1
					e.param_sources[param] = master1.nav.id
				} else {
					delete e.param_masters[param]
					delete e.param_sources[param]
				}
				has_changed = true
			}
		}
		let frozen_vals = ui.saved_state[e.id+'.frozen_params'] ?? empty_obj
		for (let param in e.param_sources) {
			let source_id = e.param_sources[param] // input id or master nav id
			let is_frozen = !ui.can_follow_source(source_id)
			if (is_frozen != (param in frozen_vals))
				e.set_param_frozen(param, is_frozen)
			if (is_frozen) continue
			ui.mark_follows_source(source_id)
			let master_nav = ui.state_of(source_id, 'nav')
			let v0 = param_source_vals[source_id] // previous value or selection no.
			let v1 = master_nav ? master_nav.sel_change_no : ui.value(source_id)
			if (v1 !== v0) {
				param_source_vals[source_id] = v1
				has_changed = true
			}
		}
		if (has_changed)
			reload_with_params(false, true)
	}

	e.check_dependencies = function() {
		reload_if_params_changed()
		update_if_lookups_changed()
		finish_load()
	}

	e.param_vals = function(name) {
		return param_vals?.[name]
	}

	// -> the value applied last from the param bar, or the param_bar_vals
	// option's value.
	e.param_bar_val = function(name) {
		let saved_vals = ui.saved_state[e.id+'.params'] // {param name -> val}
		return saved_vals && name in saved_vals ? saved_vals[name]
			: e.param_bar_vals[name]
	}

	// Apply the param bar's values {param name -> val}: save them and
	// reload, even when the params didn't change.
	e.set_param_bar_vals = function(vals) {
		for (let name in vals)
			ui.save_state(e.id+'.params', name, vals[name])
		reload_with_params(true)
	}

	function param_col_vals() { // param vals for insert row: {col->val}
		let vals = obj() // {col: val}
		for (let name in e.params) {
			let for_cols = e.params[name].for_cols // 'COL ...', or undefined
			let tuple_vals = param_vals[name] // the tuples, or undefined
			if (for_cols && tuple_vals) {
				let cols = words(for_cols)
				for (let j = 0; j < cols.length; j++) // col index
					vals[cols[j]] = tuple_vals[j]
			}
		}
		return vals
	}

	// A server rowset loads only the rows matching the params. Return true if
	// a row with row_vals {col: val} was among the rows requested.
	function is_requested_vals(row_vals) {
		if (!is_server_rowset)
			return true
		// an empty list loads no rows. No list: a plain param loads no rows
		// and a col param doesn't filter. A plain param filters rows on the
		// server only. A col param loads the rows equal to one of its tuples.
		for (let name in e.params) {
			if (e.params[name].client_filter)
				continue
			let for_cols = e.params[name].for_cols // 'COL ...', or undefined
			let vals = load_param_vals[name] // the tuples, or undefined
			if (!vals) {
				if (!for_cols)
					return false
			} else if (!vals.length) {
				return false
			} else if (for_cols) {
				let cols = words(for_cols)
				if (!has_tuple(vals, cols.length, j => row_vals[cols[j]]))
					return false
			}
		}
		return true
	}

	/// quicksearch -----------------------------------------------------------

	// End quicksearch after writing the focused cell, since its text may no
	// longer start with the typed prefix.
	function end_quicksearch_at(ri, fi) {
		if (ri == e.focused_ri && fi == e.focused_fi)
			e.quicksearch_text = ''
	}

	// Search column fi for text starting with s, ignoring case and accents.
	// Pass '' to end quicksearch. With offset 0 (the default), search forward
	// from the focused row; with 1, start at the next row; with -1, search
	// backward from the previous row. If no row is focused, start as if the first row
	// were focused. Continue from the other end after reaching either end.
	// Skip no_focus rows. Focus the first matching row and return its ri, or
	// return null if none matched.
	e.quicksearch = function(s, fi, offset) {
		if (!s) {
			e.quicksearch_text = ''
			return null
		}
		let s_folded = fold_text(s)
		let n = e.visible_n
		let dir = offset < 0 ? -1 : 1 // walk direction
		// Add n to keep i nonnegative when searching backward. Use i % n to
		// read each row.
		let i = (e.focused_ri != null ? e.visible_i[e.focused_ri] : 0)
			+ (offset ?? 0) + n // index into visible_ris, before % n
		for (let k = 0; k < n; k++, i += dir) {
			let ri = e.visible_ris[i % n]
			if (!has_row_option(ri, e.no_focus_field)
				&& fold_text(e.cell_text(ri, fi)).startsWith(s_folded)
			) {
				e.focus_cell(ri, fi)
				e.quicksearch_text = s
				return ri
			}
		}
		return null
	}

	/// grouping --------------------------------------------------------------

	// for range {freq:, unit:, offset:}, return a function `f(v) -> start` that
	// returns the start of the range that contains v`; use numeric ranges
	// when unit is absent, or calendar ranges for 'day', 'week', 'month' and
	// 'year' units, in local time when local is set. return null when no range
	// is specified.
	function range_bucket_func(range, local) {
		let freq = range.freq
		let unit = range.unit
		if (unit && freq == null)
			freq = 1
		let offset = range.offset || 0
		let bucket_func = null
		if (freq) {
			if (!unit)
				bucket_func = v => floor((v - offset) / freq) * freq + offset
			else if (unit == 'day') {
				if (freq == 1)
					bucket_func = v => day(v, 0, local)
				else {
					let day0 = day(0, 0, local) // start of the epoch's day
					bucket_func = v => {
						// round: a local day is 23 or 25 hours long on DST changes.
						let day_count = round((day(v, 0, local) - day0) / (24 * 3600))
						let bucket_day = floor((day_count - offset) / freq) * freq + offset
						return day(v, bucket_day - day_count, local)
					}
				}
			} else if (unit == 'week') {
				if (freq == 1)
					bucket_func = v => week(v, 0, null, local)
				else {
					let week0 = week(0, 0, null, local) // start of the epoch's week
					bucket_func = v => {
						// round: a local week is an hour shorter or longer on DST changes.
						let week_start = week(v, 0, null, local)
						let week_count = round((week_start - week0) / (7 * 24 * 3600))
						let bucket_week = floor((week_count - offset) / freq) * freq + offset
						return week(v, bucket_week - week_count, null, local)
					}
				}
			} else if (unit == 'month') {
				if (freq == 1)
					bucket_func = v => month(v, 0, local)
				else
					bucket_func = v => {
						let year_count = year_of(v, local) - 1970
						let month_count = year_count * 12 + month_of(v, local) - 1
						let bucket_month = floor((month_count - offset) / freq) * freq + offset
						return month(v, bucket_month - month_count, local)
					}
			} else if (unit == 'year') {
				if (freq == 1)
					bucket_func = v => year(v, 0, local)
				else
					bucket_func = v => {
						let year_count = year_of(v, local) - 1970
						let bucket_year = floor((year_count - offset) / freq) * freq + offset
						return year(v, bucket_year - year_count, local)
					}
			}
		}
		return bucket_func
	}

	// for range {freq:, unit:, offset:}, return a function `f(start) -> text`
	// that labels the range starting at start, in local time when local is set.
	// return null when no range is specified.
	function range_text_func(range, field, local) {
		let freq = range.freq
		let unit = range.unit
		if (unit && freq == null)
			freq = 1
		if (!freq)
			return null
		let dash = ' \u{2013} '
		if (!unit)
			return v => field.to_text(v) + dash + field.to_text(v + freq)
		if (unit == 'day' || unit == 'week') {
			let day_n = unit == 'week' ? 7 * freq : freq // days in the range
			if (day_n == 1)
				return v => format_date(v, null, 'd', local)
			return v => {
				let last_day = day(v, day_n - 1, local)
				let first_text = format_date(v, null, 'd', local)
				let last_text = format_date(last_day, null, 'd', local)
				return first_text + dash + last_text
			}
		}
		if (unit == 'month') {
			if (freq == 3 && !range.offset)
				return v => {
					let quarter = floor((month_of(v, local) - 1) / 3) + 1
					return 'Q' + quarter + ' ' + year_of(v, local)
				}
			let time_zone = local ? undefined : 'UTC'
			let month_year_opt = {month: 'short', year: 'numeric', timeZone: time_zone}
			let month_year_format = new Intl.DateTimeFormat(locale(), month_year_opt)
			if (freq == 1)
				return v => month_year_format.format(v * 1000)
			let month_opt = {month: 'short', timeZone: time_zone}
			let month_format = new Intl.DateTimeFormat(locale(), month_opt)
			return v => {
				let last_month = month(v, freq - 1, local)
				let same_year = year_of(v, local) == year_of(last_month, local)
				let first_format = same_year ? month_format : month_year_format
				let first_text = first_format.format(v * 1000)
				let last_text = month_year_format.format(last_month * 1000)
				return first_text + dash + last_text
			}
		}
		if (freq == 1)
			return v => String(year_of(v, local))
		return v => {
			let last_year = year(v, freq - 1, local)
			return year_of(v, local) + dash + year_of(last_year, local)
		}
	}

	// Parse group_by as 'col1 col2 > col3 ...', with '>' between levels and
	// spaces between columns in a level. For ranged columns, accept
	// 'col[/offset][/unit]/freq' and group values by range. Return
	// [[{field:, bucket_func:, range_text:, col_expr:, group_level:,
	// group_i:}, ...], ...],
	// one array per level. Ignore unknown columns, columns that cannot be
	// grouped, and empty levels.
	function parse_group_by(group_by) {
		let levels = []
		let group_col_n = 0 // columns in all levels so far
		for (let level_expr of group_by.split(/\s*>\s*/)) {
			let level = []
			for (let col of words(level_expr)) {
				let col_expr = col // 'col[/offset][/unit]/freq'
				let range = {} // {freq:, unit:, offset:}

				// Read and remove the range arguments from the end: freq, then
				// unit, then offset.
				col = col.replace(/\/[^\/]+$/,
					k => { range.freq = num(k.substring(1)); return '' })
				col = col.replace(/\/(day|week|month|year)$/,
					k => { range.unit = k.substring(1); return '' })
				col = col.replace(/\/[^\/]+$/,
					k => { range.offset = num(k.substring(1)); return '' })
				let field = e.all_fields_map[col]
				if (field?.groupable) {
					let local = field.type != 'date'
					level.push({
						field: field,
						bucket_func: range_bucket_func(range, local),
						range_text: range_text_func(range, field, local),
						col_expr: col_expr,
						group_level: levels.length,
						group_i: group_col_n++, // index in e.group_cols
					})
				}
			}
			if (level.length)
				levels.push(level)
		}
		return levels
	}

	// Sort data rows by grouping columns. Create a group whenever a value
	// differs from the previous row's. Store the group keys in its cells,
	// using range starts for ranged columns, and null in the other cells.
	// With keep_empty_groups and one level of one column that a param is for,
	// also create a group for each value of that param.
	function add_groups(levels) {
		let n = e.row_n
		let base_ris = e.base_ris

		// Allocate a group for each param value, with the value as its key.
		let param_group_ris = [] // groups for param values
		let level0_col = levels.length == 1 && levels[0].length == 1
			? levels[0][0] : null
		let param_keys = null // the param's values
		if (e.keep_empty_groups && level0_col && !level0_col.bucket_func)
			for (let name in e.params)
				if (e.params[name].for_cols == level0_col.field.name)
					param_keys = param_vals?.[name]
		if (param_keys) {
			let field = level0_col.field
			for (let key of param_keys) {
				let group_ri = alloc_slot()
				e.row_flags[group_ri] = ROW_GROUP | ROW_PASS // shown with no rows
				e.parent_ri[group_ri] = NONE
				for (let f of e.all_fields)
					f.col_storage.set(e.col_vals[f.fi], group_ri, null)
				field.col_storage.set(e.col_vals[field.fi], group_ri, key)
				param_group_ris.push(group_ri)
			}
		}

		// Collect the sort keys for each level. For ranged columns, write range
		// starts into a separate column.
		let key_fields = [] // [{field:, vals:, desc:}, ...]: all keys
		let level_ends = [] // end index into key_fields, by level
		for (let level of levels) {
			for (let {field, bucket_func} of level) {
				// Keep vals to read existing data rows, even if alloc_slot()
				// replaces the column arrays. Write new group cells to
				// e.col_vals. Read the keys with their edits, so that a row
				// moved to another group is kept there.
				let vals = col_input_vals(field)
				if (bucket_func) {
					let bucket_vals = new Float64Array(cap) // range start by ri
					for (let i = 0; i < n; i++) {
						let ri = base_ris[i]
						let v = field.col_storage.get(vals, ri)
						bucket_vals[ri] = v == null ? NaN : bucket_func(v)
					}
					vals = bucket_vals
				}
				key_fields.push({
					field: field,
					vals: vals,
					desc: !!field.sort_desc,
				})
			}
			level_ends.push(key_fields.length)
		}

		let level_n = levels.length
		// Return the first grouping level with different keys for ri1 and ri2.
		function first_diff_level(ri1, ri2) {
			let k = 0 // index into key_fields
			for (let level = 0; level < level_n; level++)
				for (; k < level_ends[level]; k++) {
					let {field, vals} = key_fields[k]
					let storage = field.col_storage
					let v2 = storage.get(vals, ri2)
					if (storage.compare_cell(vals, ri1, v2, field))
						return level
				}
			return level_n
		}

		// Sort the param values' groups and the data rows, the groups first so
		// that each stays ahead of its rows.
		let m = param_group_ris.length
		let ris = new Uint32Array(m + n) // groups for param values, then data rows
		ris.set(param_group_ris)
		ris.set(base_ris.subarray(0, n), m)
		ris = radix_sort(e.col_vals, ris, m + n, key_fields)

		// Visit the rows. Open a param value's group when reaching it. Find the
		// first level differing from the previous row, then create new groups
		// at that level and below it.
		let group_ris = [] // group slots in key order
		let open_ris = [] // the open group, by level
		for (let i = 0; i < m + n; i++) {
			let ri = ris[i]
			if (e.row_flags[ri] & ROW_GROUP) {
				group_field.col_storage.set(e.col_vals[group_field.fi], ri,
					e.build_group_label(ri, 0))
				open_ris[0] = ri
				group_ris.push(ri)
				continue
			}
			let level1 = i ? first_diff_level(ri, ris[i - 1]) : 0
			for (let level = level1; level < level_n; level++) {
				let group_ri = alloc_slot()
				e.row_flags[group_ri] = ROW_GROUP
				e.parent_ri[group_ri] = level ? open_ris[level - 1] : NONE

				// Set the group cells to null, then copy the keys for this level
				// and for the levels above it from the group's first row.
				for (let field of e.all_fields)
					field.col_storage.set(e.col_vals[field.fi], group_ri, null)
				for (let k = 0; k < level_ends[level]; k++) {
					let {field, vals} = key_fields[k]
					let storage = field.col_storage
					storage.set(e.col_vals[field.fi], group_ri,
						storage.get(vals, ri))
				}

				group_field.col_storage.set(e.col_vals[group_field.fi], group_ri,
					e.build_group_label(group_ri, level))
				open_ris[level] = group_ri
				group_ris.push(group_ri)
			}

			// put the data row under the innermost open group.
			e.parent_ri[ri] = open_ris[level_n - 1]
		}
		e.group_ris = Uint32Array.from(group_ris)
		group_fis = new Set(key_fields.map(kf => kf.field.fi))
		for (let {field} of key_fields)
			if (field.lookup_nav)
				grouped_lookups_change_no =
					max(grouped_lookups_change_no, field.lookup_nav.rows_change_no)
		has_param_groups = !!param_keys
		e.is_grouped = true
		for (let ri of e.group_ris)
			if (toggled_group_paths.has(group_path(ri)) == e.start_expanded)
				e.row_flags[ri] |= ROW_COLLAPSED
	}

	// -> the labels of a group and of its parent groups, top level first.
	function group_path(ri) {
		let label_vals = e.col_vals[group_field.fi]
		let path = ''
		for (let p = ri; p != NONE; p = e.parent_ri[p])
			path = group_field.col_storage.get(label_vals, p) + '\0' + path
		return path
	}

	// -> the group row with the given group_path(), or null.
	function find_group_ri(path) {
		return e.group_ris.find(ri => group_path(ri) == path) ?? null
	}

	// -> the top-level group row whose key in the first grouping column is
	// key, or null.
	e.top_group_ri = function(key) {
		let fi = e.group_cols[0].field.fi
		let n = e.group_ris.length
		for (let i = 0; i < n; i++) {
			let ri = e.group_ris[i]
			if (e.parent_ri[ri] == NONE && col_val(ri, fi) === key)
				return ri
		}
		return null
	}

	// Free all group row slots for reuse.
	function remove_groups() {
		commit_rect()
		for (let ri of e.group_ris)
			free_slot(ri)
		e.group_ris = new Uint32Array(0)
		group_fis = new Set()
		e.is_grouped = false
	}

	// Free groups with no rows left, unless add_groups() made a group per
	// param value: those are shown with no rows. Visit group_ris backward to
	// check subgroups before their parents.
	function drop_empty_groups() {
		if (has_param_groups)
			return

		// record the selection rectangle before freeing a group at its corner.
		commit_rect()

		// count the data rows directly under each group.
		let child_n = new Uint32Array(cap) // kept children by group
		for (let i = 0; i < e.row_n; i++)
			child_n[e.parent_ri[e.base_ris[i]]]++

		// free the empty groups, and count each kept group as a child of its
		// parent group.
		let is_dropped = new Uint8Array(cap) // 1: group being dropped
		for (let i = e.group_ris.length - 1; i >= 0; i--) {
			let ri = e.group_ris[i]
			let p = e.parent_ri[ri]
			if (!child_n[ri]) {
				is_dropped[ri] = 1
				free_slot(ri)
			} else if (p != NONE) {
				child_n[p]++
			}
		}
		let n = compact_list(e.group_ris, e.group_ris.length, is_dropped)
		e.group_ris = e.group_ris.subarray(0, n)
	}

	// Check for edits in grouping columns. Skip columns without input_vals
	// because no cells in those columns have pending edits.
	function has_edited_keys(group_cols) {
		for (let {field} of group_cols) {
			let fi = field.fi
			if (!e.input_vals[fi])
				continue
			for (let i = 0; i < e.row_n; i++)
				if (cell_bit(e.modified_mask, e.base_ris[i], fi))
					return true
		}
		return false
	}

	e.can_set_group_cols = function(group_cols) {
		return !group_cols.length || !(e.can_be_tree && e.modified_n
			|| has_edited_keys(group_cols))
	}

	// Use the syntax accepted by parse_group_by(), or pass null to ungroup.
	// Refuse grouping with pending changes in a tree nav.
	// Refuse edited grouping columns in a flat nav because an edit can be text
	// that failed to parse. Return true if applied.
	e.set_group_by = function(group_by) {
		let levels = group_by ? parse_group_by(group_by) : []
		let group_cols = levels.flat()
		if (!e.can_set_group_cols(group_cols))
			return false
		e.exit_edit()

		// Remove current groups. Before regrouping, unfocus and deselect old
		// group rows so that add_groups() can reuse their slots. When
		// ungrouping, restore tree parents or clear the parents for a flat nav.
		if (e.is_grouped) {
			remove_groups()
			if (levels.length) {
				set_focus(e.focused_ri, e.focused_fi, 'deselect_hidden')
			} else if (e.can_be_tree) {
				set_tree_parents()
			} else {
				for (let i = 0; i < e.row_n; i++)
					e.parent_ri[e.base_ris[i]] = NONE
			}
		}

		// add the new groups, if any, and update the rows shown.
		toggled_group_paths.clear()
		e.group_by = levels.length ? group_by : null // group-by spec, or null
		e.group_cols = group_cols
		if (levels.length)
			add_groups(levels)
		update_visible_fields()
		update_is_tree()
		update_tree_and_visible_ris()
		return true
	}

	// group_cols: [{col_expr:, group_level:}, ...] in order. Start a new level
	// wherever group_level changes. Return what set_group_by() returns.
	e.set_group_cols = function(group_cols, ev) {
		let level_exprs = [] // 'col1 col2 ...' per level
		let last_level
		for (let {col_expr, group_level} of group_cols) {
			if (level_exprs.length && group_level == last_level)
				level_exprs[level_exprs.length - 1] += ' ' + col_expr
			else
				level_exprs.push(col_expr)
			last_level = group_level
		}
		if (!e.set_group_by(level_exprs.join(' > ') || null))
			return false
		if (ev?.input)
			ui.save_state(e.id, 'group_by', e.group_by)
		return true
	}

	// remove field from group_by and show it before over_field (or where it was).
	e.ungroup_col = function(field, over_field, ev) {
		if (e.set_group_cols(e.group_cols.filter(gcol => gcol.field != field),
				ev))
			if (over_field)
				e.move_field(field, over_field, ev)
	}

	/// aggregates ------------------------------------------------------------

	e.can_aggregate = function(field) {
		return !!field.is_number && !field.lookup_rowset_name
	}

	// -> field's aggregate, or null.
	e.col_agg = function(field) {
		for (let agg_col of e.agg_cols)
			if (agg_col.field == field)
				return agg_col.agg
		return null
	}

	// parse aggs, 'col1:agg1 ...', into [{field:, agg:}, ...], in order.
	// ignore unknown columns and columns that cannot be aggregated.
	function parse_aggs(aggs) {
		let agg_cols = []
		for (let s of words(aggs)) {
			let [col, agg] = s.split(':')
			assert(agg_names.has(agg), 'invalid aggregate: ', agg)
			let field = e.all_fields_map[col]
			if (field && e.can_aggregate(field))
				agg_cols.push({field: field, agg: agg})
		}
		return agg_cols
	}

	// Write the aggregates into the group rows' cells. Add the server values
	// of the data rows passing the filter to their group and to the groups
	// above it. Skip grouping columns: their group cells hold the keys.
	function update_aggs() {
		if (!e.is_grouped)
			return
		for (let {field, agg} of e.agg_cols) {
			if (group_fis.has(field.fi))
				continue
			let storage = field.col_storage
			let vals = e.col_vals[field.fi]
			for (let ri of e.group_ris)
				storage.set(vals, ri, agg == 'count' ? 0 : null)
			// non-null values by group, for avg
			let count_vals = agg == 'avg' ? new Float64Array(cap) : null
			for (let i = 0; i < e.row_n; i++) {
				let ri = e.base_ris[i]
				if (!(e.row_flags[ri] & ROW_PASS))
					continue
				let v = storage.get(vals, ri)
				if (v == null)
					continue
				for (let p = e.parent_ri[ri]; p != NONE; p = e.parent_ri[p]) {
					let pv = storage.get(vals, p)
					if (agg == 'sum' || agg == 'avg')
						pv = (pv ?? 0) + v
					else if (agg == 'min')
						pv = pv == null ? v : min(pv, v)
					else if (agg == 'max')
						pv = pv == null ? v : max(pv, v)
					else
						pv++
					storage.set(vals, p, pv)
					if (count_vals)
						count_vals[p]++
				}
			}
			if (count_vals)
				for (let ri of e.group_ris)
					if (count_vals[ri])
						storage.set(vals, ri, storage.get(vals, ri) / count_vals[ri])
		}
	}

	// Set field's aggregate: 'sum', 'avg', 'min', 'max', 'count', or null to
	// remove it.
	e.set_col_agg = function(field, agg, ev) {
		let agg_cols = []
		let aggs = ''
		for (let agg_col of e.agg_cols) {
			if (agg_col.field == field)
				continue
			agg_cols.push(agg_col)
			aggs += ' ' + agg_col.field.name + ':' + agg_col.agg
		}
		if (agg) {
			agg_cols.push({field: field, agg: agg})
			aggs += ' ' + field.name + ':' + agg
		}
		e.agg_cols = agg_cols
		e.aggs = aggs.trim() || null

		// clear the old aggregate from the group rows before writing the new one.
		if (e.is_grouped && !group_fis.has(field.fi))
			for (let ri of e.group_ris)
				field.col_storage.set(e.col_vals[field.fi], ri, null)
		update_aggs()

		if (ev?.input)
			ui.save_state(e.id, 'aggs', e.aggs)
	}

	/// cell values, edits and validation -------------------------------------

	// value last seen on the server.
	function col_val(ri, fi) {
		return e.all_fields[fi].col_storage.get(e.col_vals[fi], ri)
	}

	// the row has a true value in the rowset's column for an option.
	function has_row_option(ri, field) {
		return !!field && !!col_val(ri, field.fi)
	}

	// -> the server value of the row's col.
	e.cell_val = function(ri, col) {
		return col_val(ri, e.all_fields_map[col].fi)
	}

	// mask bit of cell (ri, fi).
	function cell_bit(mask, ri, fi) {
		return mask[ri * e.mask_word_n + (fi >>> 5)] & (1 << (fi & 31))
	}

	function set_cell_bit(mask, ri, fi, on) {
		set_bits(mask, ri * e.mask_word_n + (fi >>> 5), 1 << (fi & 31), on)
	}

	function clear_row_mask(mask, ri) {
		mask.fill(0, ri * e.mask_word_n, (ri + 1) * e.mask_word_n)
	}

	// -> cell's unedited value, or undefined for an unset cell.
	function unedited_val(ri, fi) {
		return cell_bit(e.unset_mask, ri, fi) ? undefined : col_val(ri, fi)
	}

	// check whether the row is new, marked for deletion, or edited.
	function is_row_modified(ri) {
		let flags = e.row_flags[ri]
		if (flags & (ROW_NEW | ROW_REMOVED))
			return true
		let word_n = e.mask_word_n
		for (let w = ri * word_n, w2 = w + word_n; w < w2; w++)
			if (e.modified_mask[w])
				return true
		return false
	}

	// adjust modified_n if the row became modified or became clean.
	function update_modified_n(ri, was_modified) {
		let is_modified = is_row_modified(ri)
		if (is_modified != was_modified)
			e.modified_n += is_modified ? 1 : -1
	}

	// -> edited value, or the value last seen on the server when the
	// cell has no edit, or undefined for a new row's unset cell.
	e.cell_input_val = function(ri, fi) {
		return cell_bit(e.modified_mask, ri, fi)
			? e.input_vals[fi][ri] : unedited_val(ri, fi)
	}

	// return null if valid, otherwise copy the validator's results into
	// [result1, ...] with .failed set to true.
	function validate_cell(field, v) {
		field.validation ??= field.validator.create_output() // validator out
		if (field.validator.validate(v, field.validation, 'failed'))
			return null
		let errors = []
		errors.failed = true
		for (let result of field.validation.results)
			errors.push(assign({}, result))
		return errors
	}

	function set_cell_errors(ri, fi, errors) {
		if (errors) {
			e.cell_errors[fi] ??= [] // made on the column's first error
			e.cell_errors[fi][ri] = errors
		} else if (e.cell_errors[fi]) {
			e.cell_errors[fi][ri] = undefined
		}
	}

	// mark the row invalid if it has cell errors or row errors.
	function update_invalid(ri) {
		let invalid = !!e.row_errors[ri]
		for (let fi = 0; !invalid && fi < e.all_fields.length; fi++)
			invalid = !!e.cell_errors[fi]?.[ri]
		set_bits(e.row_flags, ri, ROW_INVALID, invalid)
	}

	// return true if the row and its cells are valid.
	e.validate_row = function(ri) {
		// remove server errors so that the next save can send the row again
		// since it won't send it if it has errors.
		// one case this covers: the server puts uk errors on every col of the
		// uk: if we would let errors in, user would have to change all columns
		// before being able to save again.
		e.row_errors[ri] = undefined
		if (e.row_flags[ri] & ROW_NEW)
			for (let field of e.all_fields) {
				let fi = field.fi
				let v = e.cell_input_val(ri, fi)
				let errors = v === undefined && field.has_server_default
					? null : validate_cell(field, v)
				set_cell_errors(ri, fi, errors)
			}
		else
			for (let field of e.all_fields) {
				let fi = field.fi
				let errors = cell_bit(e.modified_mask, ri, fi)
					? validate_cell(field, e.input_vals[fi][ri]) : null
				set_cell_errors(ri, fi, errors)
			}
		update_invalid(ri)
		return !(e.row_flags[ri] & ROW_INVALID)
	}

	// set cell's edited value; clear the edit if v equals server value (revert).
	function set_input_val(ri, fi, v) {
		let was_modified = is_row_modified(ri)
		// for an unset cell, clear the edit for undefined, and for null when the
		// field has no server default: saving null or omitting the cell then
		// gives the same result.
		if (cell_bit(e.unset_mask, ri, fi)
			? v === undefined || v === null && !e.all_fields[fi].has_server_default
			: v === col_val(ri, fi)
		) {
			set_cell_bit(e.modified_mask, ri, fi, false)
			if (e.input_vals[fi])
				e.input_vals[fi][ri] = undefined
		} else {
			set_cell_bit(e.modified_mask, ri, fi, true)
			e.input_vals[fi] ??= [] // made on the column's first edit
			e.input_vals[fi][ri] = v
			e.row_flags[ri] |= ROW_PINNED
		}
		update_modified_n(ri, was_modified)
		end_quicksearch_at(ri, fi)
	}

	function is_cell_immutable(ri, fi) {
		return e.all_fields[fi].immutable && !(e.row_flags[ri] & ROW_NEW)
	}

	function is_cell_editable(ri, fi) {
		if (e.row_flags[ri] & ROW_GROUP) // group row cell
			return false
		if (fi == group_field.fi)
			return false
		if (fi == e.pos_field?.fi)
			return false
		if (is_cell_immutable(ri, fi))
			return false
		if (e.can_be_tree && (fi == e.id_field.fi || fi == e.parent_field.fi))
			return false
		if (e.is_grouped && group_fis.has(fi)) // grouped-by col while grouped
			return false
		return true
	}

	// store the parsed value when parsing succeeds, or keep the typed text
	// when it fails. Clear the edit if the value equals the server value.
	function set_cell_val_only(ri, fi, v, ev) {
		if (!(ev?.input ? e.can_change_val(ri, fi) : is_cell_editable(ri, fi)))
			return false

		// validate and parse v. Stop if it equals the current value.
		let field = e.all_fields[fi]
		let errors = validate_cell(field, v)
		if (!field.validation.parse_failed)
			v = field.validation.value
		if (v === e.cell_input_val(ri, fi))
			return false

		// Store the edit and its cell errors. Clear the row errors because they
		// were reported for the previous values.
		set_input_val(ri, fi, v)
		set_cell_errors(ri, fi, errors)
		e.row_errors[ri] = undefined

		// Keep the edited row visible until the next filter.
		e.expand_to_view_row(ri)

		// Copy the value's metadata to its columns, or null when the value is
		// cleared. These writes are made without ev, so policy options like
		// readonly don't apply to them.
		let metadata_cols = field.metadata_cols
		if (metadata_cols)
			for (let key in metadata_cols)
				set_cell_val_only(ri, e.all_fields_map[metadata_cols[key]].fi,
					v?.[key] ?? null)

		return true
	}

	e.set_cell_val = function(ri, fi, v, ev) {
		if (set_cell_val_only(ri, fi, v, ev))
			e.validate_row(ri)
	}

	// Write a pos, parent_id or grouping cell during a move, without the edit
	// restrictions or validation in set_cell_val(). Write directly to column
	// storage for new rows and store an edit for saved rows.
	function write_cell(ri, fi, v, is_indexed = true) {
		if (e.row_flags[ri] & ROW_NEW) {
			let field = e.all_fields[fi]
			field.col_storage.set(e.col_vals[fi], ri, v)
			set_cell_bit(e.unset_mask, ri, fi, false)
			if (cell_bit(e.modified_mask, ri, fi)) {
				set_cell_bit(e.modified_mask, ri, fi, false)
				e.input_vals[fi][ri] = undefined
			}
			if (is_indexed)
				invalidate_indexes(field)
			end_quicksearch_at(ri, fi)
		} else {
			set_input_val(ri, fi, v)
		}
	}

	// Return true for a pos or parent_id cell, or a grouping cell while
	// grouped. The caller must then restore the row's position, parent or
	// group from the reverted value.
	function revert_cell_val(ri, fi) {
		set_input_val(ri, fi, unedited_val(ri, fi))
		set_cell_errors(ri, fi, null)
		return fi == e.pos_field?.fi || fi == e.parent_field?.fi
			|| e.is_grouped && group_fis.has(fi)
	}

	// -> true if a pos, parent_id or grouping edit was reverted.
	function revert_row_vals(ri) {
		e.row_errors[ri] = undefined
		let is_moved = false
		for (let fi = 0; fi < e.all_fields.length; fi++)
			if (cell_bit(e.modified_mask, ri, fi) && revert_cell_val(ri, fi))
				is_moved = true
		update_invalid(ri)
		return is_moved
	}

	e.revert_cell = function(ri, fi) {
		if (!cell_bit(e.modified_mask, ri, fi))
			return
		e.exit_edit()
		let is_moved = revert_cell_val(ri, fi)
		update_invalid(ri)
		if (is_moved) {
			update_row_places([ri])
			update_tree_and_visible_ris()
		}
	}

	// drop a new row, or restore the server values of a saved row.
	// mark a new row while its save is pending or a failed save is unresolved.
	e.revert_row = function(ri) {
		e.exit_edit()
		if (e.row_flags[ri] & ROW_NEW) {
			let new_ris = [] // the row, if it can be dropped
			mark_removed(ri, new_ris, false)
			if (new_ris.length) {
				drop_rows(new_ris)
				update_tree_and_visible_ris()
			}
		} else if (revert_row_vals(ri)) {
			update_row_places([ri])
			update_tree_and_visible_ris()
		}
	}

	// drop new rows, unmark rows marked for deletion, and revert edited cells.
	// mark new rows while their save is pending or a failed save is unresolved.
	e.revert_changes = function() {
		e.exit_edit()
		let new_ris = [] // new rows, dropped in one pass at the end
		let moved_ris = [] // rows whose pos, parent_id or grouping cell was reverted

		// unmark and revert saved rows. collect new rows to drop afterward.
		for (let i = 0; i < e.row_n; i++) {
			let ri = e.base_ris[i]
			if (!is_row_modified(ri))
				continue
			if (e.row_flags[ri] & ROW_NEW) {
				mark_removed(ri, new_ris, false)
			} else {
				e.remove_rows([ri], 'undelete')
				if (revert_row_vals(ri))
					moved_ris.push(ri)
			}
		}

		// restore the positions and parents of reverted rows, then drop new rows.
		if (moved_ris.length)
			update_row_places(moved_ris)
		if (new_ris.length)
			drop_rows(new_ris)
		if (new_ris.length || moved_ris.length)
			update_tree_and_visible_ris()

		// marked new rows keep their edits.
		if (!e.modified_n) {
			e.input_vals = [] // edited values by fi, then ri
			e.cell_errors = [] // cell errors by fi, then ri
		}
	}

	// Set selected cells to null, with the same edit restrictions as
	// set_cell_val(). Set only visible fields, even in row-select mode.
	// Validate each modified row once, after setting its cells.
	e.set_null_selected_cells = function(ev) {
		e.exit_edit()
		e.each_selected_row(ri => {
			let is_modified = false
			for (let field of e.visible_fields) {
				let fi = field.fi
				if (!e.is_cell_selected(ri, fi))
					continue
				if (set_cell_val_only(ri, fi, null, ev))
					is_modified = true
			}
			if (is_modified)
				e.validate_row(ri)
		})
	}

	// Copy the cells of the last row of e.sel_rect() into the visible rows
	// after it, through to_vri, with set_cell_val().
	e.fill_cells = function(to_vri, ev) {
		e.exit_edit()
		let [, vri2, vfi1, vfi2] = e.sel_rect()
		let src_ri = e.visible_ris[vri2]
		for (let vri = vri2 + 1; vri <= to_vri; vri++) {
			let ri = e.visible_ris[vri]
			for (let vfi = vfi1; vfi <= vfi2; vfi++) {
				let field = e.visible_fields[vfi]
				if (!is_rect_field(field))
					continue
				let v = e.copy_cell_val(src_ri, field.fi)
				e.set_cell_val(ri, field.fi, v, ev)
			}
		}
	}

	// Undelete selected rows marked for deletion, remove selected blank new
	// rows with remove_rows(), and revert selected edited cells of the other
	// rows. Revert only visible fields, even in row-select mode.
	e.revert_selected_cells = function(ev) {
		e.exit_edit()
		let blank_ris = [] // new rows with no values in their edits
		let moved_ris = [] // rows whose pos, parent_id or grouping cell was reverted
		e.each_selected_row(ri => {
			// a new row marked for deletion while its save is pending is only
			// undeleted below, not removed again.
			if (!e.is_removed(ri) && e.is_blank_new_row(ri)) {
				blank_ris.push(ri)
				return
			}
			let is_reverted = false
			let is_moved = false
			for (let field of e.visible_fields) {
				let fi = field.fi
				if (!e.is_cell_selected(ri, fi))
					continue
				if (!cell_bit(e.modified_mask, ri, fi))
					continue
				if (revert_cell_val(ri, fi))
					is_moved = true
				is_reverted = true
			}
			if (is_reverted)
				update_invalid(ri)
			if (is_moved)
				moved_ris.push(ri)
		})
		if (moved_ris.length) {
			update_row_places(moved_ris)
			update_tree_and_visible_ris()
		}
		e.undelete_selected_rows(ev)
		if (blank_ris.length)
			e.remove_rows(blank_ris, 'delete', ev)
	}

	/// clipboard -------------------------------------------------------------

	const cells_format = 'sdk-grid-cells-1'
	const cells_type = 'application/x-sdk-grid-cells+json'

	function clipboard_lookup_keys() {
		let keys_by_fi = []
		for (let field of e.all_fields) {
			let name = field.lookup_rowset_name
			if (!name)
				continue
			let cols = words(field.lookup_cols || field.lookup_nav.pk || '')
			let local_cols = cols.length > 1
				? words(field.local_cols || cols) : [field.name]
			for (let i = 0; i < local_cols.length; i++) {
				let local_field = e.all_fields_map[local_cols[i]]
				if (!local_field)
					continue
				let keys = keys_by_fi[local_field.fi] ??= []
				keys.push([name, cols[i] ?? null])
			}
		}
		for (let keys of keys_by_fi)
			keys?.sort()
		return keys_by_fi
	}

	// copy the selected cells, or only the cell at cell_ri, cell_fi.
	e.copy_cells = function(ev, cell_ri, cell_fi) {
		// a single cell can be of a hidden field: its offset is 0 anyway.
		let fields = cell_ri != null ? [e.all_fields[cell_fi]] : e.visible_fields
		let selected_cols = []
		let rows = []
		let vri0
		let vfi0 = fields.length
		let copied_ri // the row of the last copied cells
		function add_row(ri) {
			if (e.is_group_row(ri))
				return
			let vri = e.visible_i[ri]
			let cells
			for (let i = 0; i < fields.length; i++) {
				let field = fields[i]
				if (cell_ri == null && !e.is_cell_selected(ri, field.fi))
					continue
				vri0 ??= vri
				vfi0 = min(vfi0, i)
				let v = e.copy_cell_val(ri, field.fi)
				if (v !== undefined) {
					cells ??= obj()
					selected_cols[i] = field
					cells[field.name] = v
				}
			}
			if (cells) {
				rows.push([vri - vri0, cells])
				copied_ri = ri
			}
		}
		if (cell_ri != null)
			add_row(cell_ri)
		else
			e.each_selected_row(add_row)
		if (!rows.length)
			return
		let lookup_keys = clipboard_lookup_keys()
		let cols = []
		for (let i = 0; i < selected_cols.length; i++) {
			let field = selected_cols[i]
			if (!field)
				continue
			cols.push({
				name: field.name,
				offset: i - vfi0,
				type: field.type,
				scale: field.scale,
				enum_values: field.enum_values,
				lookup_keys: lookup_keys[field.fi],
			})
		}

		let lines = []
		let last_col = cols.at(-1)
		let cell_texts = new Array(last_col.offset + 1)
		for (let [offset, cells] of rows) {
			cell_texts.fill('')
			for (let col of cols) {
				let v = cells[col.name]
				if (v == null)
					continue
				let field = fields[vfi0 + col.offset]
				let cell_text = String(field.to_input(v) ?? '')
				if (/[\t\n]/.test(cell_text))
					cell_text = '"' + cell_text.replace(/"/g, '""') + '"'
				cell_texts[col.offset] = cell_text
			}
			lines[offset] = cell_texts.join('\t')
		}

		let text = lines.join('\r\n')
		let data = json({format: cells_format, cols: cols, rows: rows})

		// one image: put the image itself in the clipboard for other apps. the
		// async write can't carry cells_type, so the cells go in as the text.
		let is_single_image = rows.length == 1 && cols.length == 1
			&& cols[0].type == 'image'
		let image_v = is_single_image ? rows[0][1][cols[0].name] : null
		if (image_v != null) {
			let image_field = fields[vfi0 + cols[0].offset]
			ui.copy_image(e.load_file(copied_ri, image_field.fi), data)
			return
		}

		let has_copied_cells = false
		function on_copy(ev) {
			ev.clipboardData.setData('text/plain', text)
			ev.clipboardData.setData(cells_type, data)
			ev.preventDefault()
			has_copied_cells = true
		}
		if (ev) {
			on_copy(ev)
			return
		}

		document.addEventListener('copy', on_copy, true)
		try {
			document.execCommand('copy')
		} finally {
			document.removeEventListener('copy', on_copy, true)
		}
		if (!has_copied_cells)
			return copy_to_clipboard(text)
	}

	function text_paste_rows(text, vfi0) {
		// Quotes alone can be literal. Decode a quoted field with a separator
		// inside it only when the closing quote ends the field.
		let field_re = /("((?:[^"]|"")*)"|[^\t\n]*?)(\t|\r?\n|$)/y
		let rows = []
		while (field_re.lastIndex < text.length) {
			let vfi = vfi0
			let vals = []
			let sep
			do {
				let [, raw, quoted, field_sep] = field_re.exec(text)
				sep = field_sep
				let field = e.visible_fields[vfi++]
				if (!field)
					continue
				let v = quoted != null && /[\t\n]/.test(quoted)
					? quoted.replace(/""/g, '"').replace(/\r?\n/g, ' ')
					: raw
				vals.push(field.fi, v || null)
			} while (sep == '\t')
			rows.push([rows.length, vals])
		}
		return rows
	}

	function grid_paste_rows(data, vfi0, field0) {
		let lookup_keys = clipboard_lookup_keys()
		let cols = obj()
		for (let col of data.cols) {
			if (!isstr(col?.name)
				|| !Number.isInteger(col.offset) || col.offset < 0)
				continue
			let field = col.offset == 0 ? field0 : e.visible_fields[vfi0 + col.offset]
			if (!field)
				continue
			let keys = lookup_keys[field.fi]
			let can_paste_id = json(col.lookup_keys) === json(keys)
			if (keys)
				for (let [, key_col] of keys)
					if (key_col == null)
						can_paste_id = false
			cols[col.name] = [field.fi, can_paste_id]
		}
		let rows = []
		for (let row of data.rows) {
			if (!isarray(row))
				continue
			let [offset, cells] = row
			if (!Number.isInteger(offset) || offset < 0
				|| cells == null || typeof cells != 'object' || isarray(cells))
				continue
			let vals = []
			for (let col in cells) {
				if (!cols[col])
					continue
				let [fi, can_paste_id] = cols[col]
				let v = cells[col]
				if (v != null && !can_paste_id)
					continue
				vals.push(fi, v)
			}
			rows.push([offset, vals])
		}
		return rows
	}

	// -> the selected non-group rows, or [ri] if at most one row is selected,
	// or nothing if there's no ri either.
	function selected_data_ris(ri) {
		let ris = []
		e.each_selected_row(ri => {
			if (!e.is_group_row(ri))
				ris.push(ri)
		})
		if (ris.length <= 1)
			ris = ri != null ? [ri] : []
		return ris
	}

	// -> [ris, at_ri, insert_n]: the rows whose file cell upload_files() puts
	// file_n files into, in file order, and the number of rows that it inserts
	// after at_ri for the remaining files.
	e.upload_ris = function(ri, fi, file_n, to_selection) {
		let file_ris = [] // rows that get a file, in file order
		if (file_n == 1 && ri != null) {
			let ris = to_selection ? selected_data_ris(ri) : [ri]
			for (let ri of ris)
				if (e.can_change_val(ri, fi))
					file_ris.push(ri)
			if (ris.length > 1)
				return [file_ris, null, 0]
			return [file_ris, ri, 1 - file_ris.length]
		}
		// scan ri and the visible rows below it with the same parent.
		let at_ri = null // the last of those rows scanned
		if (ri != null) {
			let depth = e.depth[ri]
			for (let vri = e.visible_i[ri]; vri < e.visible_n; vri++) {
				if (file_ris.length == file_n)
					break
				let sibling_ri = e.visible_ris[vri]
				if (e.depth[sibling_ri] < depth)
					break
				if (e.depth[sibling_ri] > depth)
					continue
				at_ri = sibling_ri
				if (e.can_change_val(sibling_ri, fi))
					file_ris.push(sibling_ri)
			}
		}
		return [file_ris, at_ri, file_n - file_ris.length]
	}

	// put a single file into the file cell of ri, or with to_selection, of every
	// row of selected_data_ris(ri), like paste_cells() pastes one row. put more
	// files each into the file cell of the next row that the user may change
	// among ri and the visible rows below it with the same parent, and insert a
	// row for each remaining file after the last of those rows, with that row's
	// values copied.
	e.upload_files = function(ri, fi, files, to_selection) {
		e.exit_edit()
		let [ris, at_ri, insert_n] = e.upload_ris(ri, fi, files.length, to_selection)
		if (files.length == 1 && ris.length > 1) {
			set_file_cells(ris, fi, files[0])
		} else {
			for (let i = 0; i < ris.length; i++)
				set_file_cells([ris[i]], fi, files[i])
		}
		if (insert_n) {
			let vals = at_ri != null ? e.copy_row_vals(at_ri) : null
			let new_ris = e.insert_rows(new Array(insert_n).fill(vals), at_ri,
				{input: e, after: true})
			for (let i = 0; i < new_ris.length; i++)
				set_file_cells([new_ris[i]], fi, files[ris.length + i])
		}
		ui.animate()
	}

	// put file into the file cells of ris. the cells get a pending value now,
	// which is invalid so the rows are not saved, and the file's value when it
	// is ready, if they still have that value: freeing a row, reloading,
	// reverting, editing the cell or pasting into it again while the file is
	// read replaces it.
	function set_file_cells(ris, fi, file) {
		let field = e.all_fields[fi]
		let ev = {input: e}
		let pending_v = {name: file.name} // file value until the file is read
		let pending_ris = [] // rows that got pending_v
		for (let ri of ris)
			if (set_cell_val_only(ri, fi, pending_v, ev)) {
				e.validate_row(ri)
				pending_ris.push(ri)
			}
		field.value_from_file(file).then(function(v) {
			if (!e.ready)
				return
			for (let ri of pending_ris) {
				if (e.cell_input_val(ri, fi) !== pending_v)
					continue
				if (set_cell_val_only(ri, fi, v, ev))
					e.validate_row(ri)
			}
			ui.animate()
		})
	}

	// -> the cells put in the clipboard by copy_cells(), or null.
	e.clipboard_cells = function(text, clipboard_data) {
		let data = try_json_arg(clipboard_data?.[cells_type] || text)
		return data?.format === cells_format ? data : null
	}

	// paste at the cell at ri, fi: the grid's focused cell, or the cell of an
	// input. the cell's field can be hidden in the grid. with no ri, only files
	// are pasted, into new rows.
	e.paste_cells = function(text, clipboard_data, clipboard_files, ri, fi) {
		let data = e.clipboard_cells(text, clipboard_data)
		text = clipboard_data?.[cells_type] || text
		let is_grid_cells = data != null
		if (is_grid_cells) {
			if (!isarray(data.cols) || !isarray(data.rows))
				return
		}
		if (fi == null)
			return
		let field = e.all_fields[fi]
		let vfi0 = field.vfi
		let vri0 = ri != null ? e.visible_i[ri] : null
		if (vri0 == NONE)
			return
		let files = field.is_file && field.accepted_files(clipboard_files)
		if (!is_grid_cells && files && files.length) {
			e.upload_files(ri, field.fi, files, true)
			return
		}
		if (ri == null)
			return
		if (!is_grid_cells && (!isstr(text) || !text))
			return
		e.exit_edit()
		let rows = is_grid_cells ? grid_paste_rows(data, vfi0, field)
			: text_paste_rows(text, vfi0)
		let ev = {input: e}
		function paste_row(ri, vals) {
			let is_modified = false
			for (let i = 0; i < vals.length; i += 2) {
				let fi = vals[i]
				let v = vals[i + 1]
				if (set_cell_val_only(ri, fi, v, ev))
					is_modified = true
			}
			if (is_modified)
				e.validate_row(ri)
		}

		if (rows.length == 1) {
			let sel_ris = []
			e.each_selected_row(ri => {
				if (!e.is_group_row(ri))
					sel_ris.push(ri)
			})
			if (sel_ris.length > 1) {
				for (let ri of sel_ris)
					paste_row(ri, rows[0][1])
				return
			}
		}

		let insert_n = 0
		for (let row of rows) {
			let [offset, vals] = row
			if (!vals.length)
				continue
			let vri = vri0 + offset
			if (vri < e.visible_n)
				paste_row(e.visible_ris[vri], vals)
			else
				rows[insert_n++] = row
		}
		if (insert_n) {
			let at_ri = null
			if (e.is_tree || e.is_grouped)
				for (let vri = e.visible_n - 1; vri >= 0; vri--) {
					let ri = e.visible_ris[vri]
					if (!e.is_group_row(ri)) {
						at_ri = ri
						break
					}
				}
			let ris = e.insert_rows(new Array(insert_n).fill(null), at_ri,
				{input: e, after: true})
			for (let i = 0; i < ris.length; i++) {
				let [, vals] = rows[i]
				paste_row(ris[i], vals)
			}
		}
	}

	/// editing policy --------------------------------------------------------

	// the user may edit some cells of the row.
	function can_change_row(ri) {
		let flags = e.row_flags[ri]
		if (flags & (ROW_REMOVED | ROW_GROUP) || has_row_option(ri, e.readonly_field))
			return false
		// Check can_change_rows only for saved rows.
		return !!(flags & ROW_NEW)
			|| e.can_change_rows && e.rowset_can_change_rows
	}
	e.can_change_row = can_change_row

	e.can_remove_row = function(ri) {
		let flags = e.row_flags[ri]
		if (has_row_option(ri, e.no_remove_field))
			return false
		return !!(flags & (ROW_NEW | ROW_GROUP))
			|| e.can_remove_rows && e.rowset_can_remove_rows
	}

	// the user may edit the cell.
	e.can_change_val = function(ri, fi) {
		return !e.all_fields[fi].readonly && can_change_row(ri)
			&& is_cell_editable(ri, fi)
	}

	/// row state -------------------------------------------------------------

	e.is_new       = function(ri) { return !!(e.row_flags[ri] & ROW_NEW      ) }
	e.is_removed   = function(ri) { return !!(e.row_flags[ri] & ROW_REMOVED  ) }
	e.is_group_row = function(ri) { return !!(e.row_flags[ri] & ROW_GROUP    ) }
	e.is_collapsed = function(ri) { return !!(e.row_flags[ri] & ROW_COLLAPSED) }
	e.has_pass_desc = function(ri) { return !!(e.row_flags[ri] & ROW_PASS_DESC) }
	e.has_children = function(ri) {
		return e.desc_count[ri] > 0 || (e.is_tree && has_unloaded_children(ri))
	}

	// -> index in visible_ris of the last visible row under ri's parent or
	// group, or of the last visible row when ri has none.
	e.last_vri_in_parent = function(ri) {
		let p = e.is_tree || e.is_grouped ? e.parent_ri[ri] : NONE
		if (p == NONE)
			return e.visible_n - 1
		let i2 = e.tree_i[p] + e.desc_count[p] // last index of p's subtree
		let vri = e.visible_i[ri]
		while (vri + 1 < e.visible_n && e.tree_i[e.visible_ris[vri + 1]] <= i2)
			vri++
		return vri
	}

	// -> true if the row has an edited cell.
	// -> true if one of the cells has errors, if with_errors = true.
	e.is_row_edited = function(ri, with_errors) {
		let word_n = e.mask_word_n
		for (let w = ri * word_n, w2 = w + word_n; w < w2; w++)
			if (e.modified_mask[w])
				return true
		if (with_errors)
			for (let fi = 0; fi < e.all_fields.length; fi++)
				if (e.cell_errors[fi]?.[ri])
					return true
		return false
	}

	// -> true if the row is new and none of its edited cells holds a value.
	e.is_blank_new_row = function(ri) {
		if (!(e.row_flags[ri] & ROW_NEW))
			return false
		for (let fi = 0; fi < e.all_fields.length; fi++)
			if (cell_bit(e.modified_mask, ri, fi) && e.input_vals[fi][ri] != null)
				return false
		return true
	}

	/// cell state ------------------------------------------------------------

	e.is_cell_modified = function(ri, fi) {
		return !!cell_bit(e.modified_mask, ri, fi)
	}

	e.cell_has_errors = function(ri, fi) {
		return !!e.cell_errors[fi]?.[ri]
	}

	// -> the text the grid shows for the cell.
	e.cell_text = function(ri, fi) {
		return e.build_cell_val(ri, fi) ?? ''
	}

	// opt: see field.build(). Without opt, return the text.
	e.build_cell_val = function(ri, fi, opt) {
		return e.build_val(ri, e.all_fields[fi], e.cell_input_val(ri, fi), opt)
	}

	/// cell lookup display val -----------------------------------------------

	function init_field_lookup_nav(field) {
		if (field.lookup_rowset_name) {
			field.lookup_nav = lookup_nav(field.lookup_rowset_name)
			field.lookup_nav.ref()
		}
	}

	function free_field_lookup_nav(field) {
		if (!field.lookup_nav)
			return
		field.lookup_nav.unref()
		field.lookup_nav = null
	}

	e.load_errors = function() {
		let errors = []
		if (e.load_error)
			errors.push(e.load_error)
		let lookup_navs = new Set()
		for (let field of e.all_fields) {
			let ln = field.lookup_nav
			if (!ln || lookup_navs.has(ln))
				continue
			lookup_navs.add(ln)
			if (ln.load_error)
				errors.push(ln.load_error)
		}
		return errors
	}

	function build_null_lookup_val(ri, field, opt) {
		if (ri == null || !field.null_lookup_col) return
		let nf = e.all_fields_map[field.null_lookup_col]  ; if (!nf || !nf.lookup_cols) return
		let ln = nf.lookup_nav                            ; if (!ln) return
		let nv = col_val(ri, nf.fi)
		let ln_ri = e.lookup_val(ri, nf, nv)              ; if (ln_ri == null) return
		let dcol = field.null_display_col ?? field.name
		let df = ln.all_fields_map[dcol]                  ; if (!df) return
		return ln.build_cell_val(ln_ri, df.fi, opt)
	}

	// a lookup cell builds the display field's value, so the column aligns
	// the way that field does, not the way the local foreign-key field does.
	e.field_align = function(field) {
		if (field == e.tree_field)
			return 'left'
		return lookup_name_field(field, field.lookup_nav)?.align ?? field.align
	}

	{
	let vals = []
	// lookup_cols default to the lookup nav's pk. a single lookup col is
	// matched against v itself; the rest of a multi-col lookup is matched
	// against this nav's local_cols, which default to the lookup col names.
	// -> ri in the lookup nav, or null.
	e.lookup_val = function(ri, field, v) {

		let ln = field.lookup_nav                     ; if (!ln || !ln.ready) return null
		let lookup_cols = field.lookup_cols || ln.pk  ; if (!lookup_cols) return null

		if (!lookup_cols.includes(' ')) {
			vals.length = min(vals.length, 1)
			vals[0] = v
			return ln.lookup(lookup_cols, vals)
		}

		let fs = [] // local fields matched against lookup_cols
		for (let col of words(field.local_cols || lookup_cols)) {
			let f = e.all_fields_map[col]
			if (!f) return null
			fs.push(f)
		}
		vals.length = min(vals.length, fs.length)
		for (let i = 0; i < fs.length; i++)
			vals[i] = fs[i] == field ? v : e.cell_input_val(ri, fs[i].fi)
		return ln.lookup(lookup_cols, vals)
	}
	}

	// opt: see field.build(). Without opt, return the text.
	e.build_val = function(ri, field, v, opt) {

		if (v == null) {
			let s = build_null_lookup_val(ri, field, opt)
			if (s) return s

			if (field.build_null)
				return field.build_null(opt)

			s = field.null_text
			if (s) return field.build_text(s, opt)

			return
		}

		if (v === '') {
			if (field.empty_text)
				return field.build_text(field.empty_text, opt)
			return
		}

		let ln_ri = e.lookup_val(ri, field, v)
		if (ln_ri != null) {
			let df = lookup_name_field(field, field.lookup_nav)
			if (df) {
				let ln = field.lookup_nav
				// we don't have recursive lookups, but reusing build_val is simpler.
				return ln.build_cell_val(ln_ri, df.fi, opt)
			}
		}

		return field.build(v, opt, e, ri)
	}

	// build the keys of group row ri at level, joined with ' / ', with null
	// keys as Unknown. opt: see field.build(). Without opt, return the text.
	e.build_group_label = function(ri, level, opt) {
		let label = '' // without opt
		let has_key = false
		for (let group_col of e.group_cols) {
			if (group_col.group_level != level)
				continue
			if (has_key && opt) {
				ui.color(opt.fg)
				ui.text('', ' / ', 0, 'l', 'c')
			} else if (has_key) {
				label += ' / '
			}
			let field = group_col.field
			let v = e.cell_input_val(ri, field.fi)
			let s
			if (v == null) {
				s = S('group_unknown', 'Unknown')
				if (opt) {
					ui.color('faint')
					ui.text('', s, 0, 'l', 'c')
				}
			} else if (group_col.range_text) {
				s = field.build_text(group_col.range_text(v), opt)
			} else {
				s = e.build_val(ri, field, v, opt)
			}
			if (!opt)
				label += s ?? ''
			has_key = true
		}
		if (!opt)
			return label
	}

	/// row slots and inserting -----------------------------------------------

	// grow every array indexed by ri to cap slots, keeping the data.
	function set_capacity(cap1) {
		let word_n = e.mask_word_n
		e.col_vals = e.all_fields.map(field =>
			field.col_storage.grow_col(e.col_vals[field.fi], cap1))
		e.row_flags        = grow_typed(e.row_flags       , cap1)
		e.parent_ri        = grow_typed(e.parent_ri       , cap1)
		first_child_ri     = grow_typed(first_child_ri    , cap1)
		next_sibling_ri    = grow_typed(next_sibling_ri   , cap1)
		e.depth            = grow_typed(e.depth           , cap1)
		e.desc_count       = grow_typed(e.desc_count      , cap1)
		e.tree_i           = grow_typed(e.tree_i          , cap1)
		tree_ris_buf       = grow_typed(tree_ris_buf      , cap1)
		e.visible_i        = grow_typed(e.visible_i       , cap1)
		e.visible_ris      = grow_typed(e.visible_ris     , cap1)
		prev_visible_ris   = grow_typed(prev_visible_ris  , cap1)
		e.sel_mask         = grow_typed(e.sel_mask        , cap1 * word_n)
		e.modified_mask    = grow_typed(e.modified_mask   , cap1 * word_n)
		e.unset_mask       = grow_typed(e.unset_mask      , cap1 * word_n)
		cap = cap1
	}

	// allocate a row slot. reuse a freed slot before extending the arrays.
	function alloc_slot() {
		let ri
		if (free_ris.length) {
			ri = free_ris.pop()
		} else {
			if (slot_n == cap)
				set_capacity(max(1, cap * 2))
			ri = slot_n++
			e.parent_ri[ri] = NONE
		}
		return ri
	}

	function free_slot(ri) {
		// a row of the pending batch is never dropped: the server may
		// have saved it.
		assert(!save_batch?.ris.has(ri))

		// Subtract the row from modified_n if modified. Clear its state before
		// reusing the slot.
		if (is_row_modified(ri))
			e.modified_n--
		e.row_flags[ri] = 0
		e.parent_ri[ri] = NONE
		e.desc_count[ri] = 0
		e.visible_i[ri] = NONE
		clear_row_mask(e.modified_mask, ri)
		clear_row_mask(e.unset_mask, ri)
		group_field.col_storage.set(e.col_vals[group_field.fi], ri, null)
		for (let fi = 0; fi < e.all_fields.length; fi++) {
			if (e.input_vals[fi])
				e.input_vals[fi][ri] = undefined
			set_cell_errors(ri, fi, null)
		}
		e.row_errors[ri] = undefined
		free_ris.push(ri)
	}

	// -> [v1, ...] in fi order: ri's values for insert_rows(), without the
	// readonly and pk fields.
	e.copy_row_vals = function(ri) {
		let vals = []
		for (let fi = 0; fi < e.all_fields.length; fi++)
			if (!e.all_fields[fi].readonly)
				vals[fi] = e.copy_cell_val(ri, fi)
		for (let pk_field of e.pk_fields)
			vals[pk_field.fi] = undefined
		return vals
	}

	// Pass [[v1, ...] | null, ...], with cells in fi order. For missing values,
	// use the first tuple of each column param, then client_default.
	// Insert before at_ri, after it with ev.after, or at the end with null.
	// When sorted, use that position in display order and append in stored order.
	// Use the target row's parent and group keys. A grouped nav requires a target.
	// In a flat nav grouped by one column without ranges, pass a group row to
	// append to that group.
	// Refuse a new tree parent. With ev.input, also refuse a tree parent marked
	// for deletion or denied by policy. Return the new row indices, or [] on refusal.
	e.insert_rows = function(rows, at_ri, ev) {
		let none = new Uint32Array(0) // refused: no rows
		if (ev?.input)
			if (!e.can_add_rows || !e.rowset_can_add_rows)
				return none

		// In a grouped tree, read the tree parent from the target's parent_id.
		let parent_ri = NONE // the new rows' parent_ri: tree parent or group
		let tree_parent_ri = NONE // the new rows' tree parent
		let at_group = false
		if (e.is_grouped) {
			if (at_ri == null)
				return none
			at_group = e.is_group_row(at_ri)
			if (at_group && (e.can_be_tree || e.group_cols.length != 1
				|| e.group_cols[0].bucket_func))
				return none
			parent_ri = at_group ? at_ri : e.parent_ri[at_ri]
			let parent_id = e.can_be_tree
				? col_val(at_ri, e.parent_field.fi) : null
			if (parent_id != null)
				tree_parent_ri = e.lookup(e.id_field.name, [parent_id]) ?? NONE
		} else if (e.can_be_tree && at_ri != null) {
			parent_ri = e.parent_ri[at_ri]
			tree_parent_ri = parent_ri
		}

		// Refuse a new parent, and for user calls also a parent marked for
		// deletion.
		let refused_parent_flags = ev?.input ? ROW_NEW | ROW_REMOVED : ROW_NEW
		if (tree_parent_ri != NONE
			&& e.row_flags[tree_parent_ri] & refused_parent_flags
		) {
			return none
		}
		let was_editing = e.editing
		e.exit_edit()

		// take a slot for each new row and fill in its cells.
		let parent_id = tree_parent_ri != NONE
			? col_val(tree_parent_ri, e.id_field.fi) : null
		let k = rows.length
		let ris = new Uint32Array(k) // the new rows' slots
		let col_vals = param_col_vals() // {col: val}
		for (let i = 0; i < k; i++) {
			let ri = alloc_slot()
			ris[i] = ri
			for (let field of e.all_fields) {
				let v = rows[i]?.[field.fi]
				if (v === undefined)
					v = col_vals[field.name]
				if (v === undefined) {
					v = field.client_default
					if (isfunc(v))
						v = v()
				}
				// Leave the cell unset if neither a value nor a client default
				// was supplied.
				if (v === undefined)
					set_cell_bit(e.unset_mask, ri, field.fi, true)
				field.col_storage.set(e.col_vals[field.fi], ri, v ?? null)
			}
			e.row_flags[ri] = ROW_NEW | ROW_PASS | ROW_PINNED
			e.parent_ri[ri] = parent_ri

			// Write parent_id so that the server and set_tree_parents() can read
			// the row's parent.
			if (e.can_be_tree) {
				let parent_field = e.parent_field
				parent_field.col_storage.set(e.col_vals[parent_field.fi], ri, parent_id)
				set_cell_bit(e.unset_mask, ri, parent_field.fi, false)
			}

			// Copy the grouping values from at_ri, with their edits, so that the
			// new row belongs to the same group, including for ranged columns.
			if (e.is_grouped)
				for (let fi of group_fis) {
					let field = e.all_fields[fi]
					let v = e.cell_input_val(at_ri, fi) ?? null // null if unset
					field.col_storage.set(e.col_vals[fi], ri, v)
					set_cell_bit(e.unset_mask, ri, fi, false)
				}
		}

		let base_i = insert_ris(ris, at_group ? null : at_ri, ev?.after)

		// update the counts, the pos values, the indexes and the rows shown.
		e.modified_n += k
		if (e.pos_field)
			place_pos(base_i, k, true)
		add_to_indexes(ris)
		update_tree_and_visible_ris()

		// With ev.focus_it, focus the first new row in the same field, and keep
		// editing if the user was editing.
		if (ev?.focus_it)
			e.move_focus(ris[0], true, 0, 0, {was_editing: was_editing})
		return ris
	}

	// Insert the rows of ris, which are in no row order, before at_ri (after
	// it with is_after), or at the end when at_ri is null.
	// -> where they went in base_ris.
	function insert_ris(ris, at_ri, is_after) {
		// Insert at the chosen position in stored order when unsorted. When
		// sorted, insert at that position in sort order and append to stored order.
		let k = ris.length
		let n = e.row_n
		let i = at_ri == null ? n : list_index(e.sorted_ris, n, at_ri)
			+ (is_after ? 1 : 0)
		let base_i // where the new rows went in base_ris
		if (e.sorted_ris == e.base_ris) {
			base_i = i
			e.base_ris = insert_into_list(e.base_ris, n, base_i, ris, k)
			e.sorted_ris = e.base_ris
		} else {
			e.sorted_ris = insert_into_list(e.sorted_ris, n, i, ris, k)
			base_i = n
			e.base_ris = insert_into_list(e.base_ris, n, base_i, ris, k)
		}
		e.row_n += k
		return base_i
	}

	/// row moving ------------------------------------------------------------

	// Compare parent_id values to check whether the rows share a position
	// list. In a flat nav, use one position list for all rows.
	function same_pos_list(ri1, ri2) {
		if (!e.can_be_tree)
			return true
		let parent_fi = e.parent_field.fi
		return e.cell_input_val(ri1, parent_fi) === e.cell_input_val(ri2, parent_fi)
	}

	// Assign pos values to the k rows starting at base_ris[i], between their
	// neighbors in the same position list. At either end, assign values before
	// or after the one neighbor. Renumber the list 1..m if floating point
	// precision is too low to assign distinct values between the neighbors.
	function place_pos(i, k, is_insert) {
		// find the pos values on both sides of the k rows, skipping rows of
		// other lists.
		let pos_fi = e.pos_field.fi
		let ris = e.base_ris
		let ri = ris[i]
		let pos1 = null // pos of the previous row of the list
		let pos2 = null // pos of the next row of the list
		for (let j = i - 1; j >= 0; j--) {
			if (same_pos_list(ris[j], ri)) {
				pos1 = e.cell_input_val(ris[j], pos_fi)
				if (pos1 != null)
					break
			}
		}
		for (let j = i + k; j < e.row_n; j++) {
			if (same_pos_list(ris[j], ri)) {
				pos2 = e.cell_input_val(ris[j], pos_fi)
				if (pos2 != null)
					break
			}
		}

		// Space k values evenly between the neighbors. With one neighbor, count
		// by 1 before or after it. With neither, use 1..k.
		let vals = [] // the new pos values, in order
		for (let j = 1; j <= k; j++)
			vals.push(pos1 != null && pos2 != null
				? pos1 + (pos2 - pos1) * j / (k + 1)
				: pos1 != null ? pos1 + j
				: pos2 != null ? pos2 - (k + 1 - j)
				: j)

		// Check that the assigned values are distinct and between the
		// neighbors. Floating point precision may be too low for a narrow gap.
		let fits = (pos1 == null || vals[0] > pos1)
			&& (pos2 == null || vals[k - 1] < pos2)
		for (let j = 1; fits && j < k; j++)
			fits = vals[j] > vals[j - 1]

		// Write the assigned values, or renumber the whole list 1..m if needed.
		if (fits) {
			for (let j = 0; j < k; j++)
				write_cell(ris[i + j], pos_fi, vals[j], !is_insert)
		} else {
			let m = 0 // pos of the last renumbered row
			for (let j = 0; j < e.row_n; j++)
				if (same_pos_list(ris[j], ri))
					write_cell(ris[j], pos_fi, ++m,
						!is_insert || j < i || j >= i + k)
		}
	}

	// -> the field's column, or a copy of it with the edited values written
	// in, for radix_sort(), which reads column storage.
	function col_input_vals(field) {
		let vals = e.col_vals[field.fi]
		if (e.input_vals[field.fi]) {
			vals = vals.slice() // the column with the edited values written in
			for (let i = 0; i < e.row_n; i++) {
				let ri = e.base_ris[i]
				if (cell_bit(e.modified_mask, ri, field.fi))
					field.col_storage.set(vals, ri, e.input_vals[field.fi][ri])
			}
		}
		return vals
	}

	// Restore parents and positions after changing pos, parent_id or grouping
	// cells. Regroup while grouped, otherwise look up each parent_id to set
	// parent_ri, then sort base_ris by pos. Include edited pos values; the nav
	// writes these only during moves and always as numbers.
	function update_row_places(ris) {
		// Regroup while grouped. Otherwise look up each row's current parent_id,
		// including pending edits, to set its parent.
		if (e.is_grouped) {
			regroup()
		} else if (e.can_be_tree) {
			let parent_fi = e.parent_field.fi
			for (let ri of ris) {
				let parent_id = e.cell_input_val(ri, parent_fi)
				e.parent_ri[ri] = parent_id != null
					? e.lookup(e.id_field.name, [parent_id]) ?? NONE : NONE
			}
		}

		// Sort base_ris by pos, with pending edits written into a copy.
		if (!e.pos_field)
			return
		let field = e.pos_field
		let vals = col_input_vals(field)
		let was_unsorted = e.sorted_ris == e.base_ris
		e.base_ris = radix_sort(e.col_vals, e.base_ris, e.row_n,
			[{field: field, desc: false, vals: vals}])
		if (was_unsorted)
			e.sorted_ris = e.base_ris
	}

	// While grouped, require a group of the last level as the parent and
	// refuse a change of group that changes a ranged key because no value
	// can be written for it. Otherwise, to change
	// parents, require a tree nav and refuse a new row as parent because it
	// has no id yet. Refuse a parent among the moved rows or their descendants.
	function is_move_valid(ris, parent_ri) {
		// group rows are not records.
		for (let ri of ris)
			if (e.row_flags[ri] & ROW_GROUP)
				return false
		if (e.is_grouped) {
			let last_level = e.group_cols.at(-1).group_level
			if (parent_ri == NONE || !(e.row_flags[parent_ri] & ROW_GROUP)
				|| e.depth[parent_ri] != last_level
			) {
				return false
			}
			for (let ri of ris) {
				let group_ri = e.parent_ri[ri]
				if (group_ri == parent_ri)
					continue
				for (let {field, bucket_func} of e.group_cols) {
					if (!bucket_func)
						continue
					let v = col_val(parent_ri, field.fi) // the target group's key
					let vals = e.col_vals[field.fi]
					if (field.col_storage.compare_cell(vals, group_ri, v, field))
						return false
				}
			}
			return true
		}
		let is_parent_change = false
		for (let ri of ris)
			if (e.parent_ri[ri] != parent_ri)
				is_parent_change = true
		if (!is_parent_change)
			return true
		if (!e.can_be_tree)
			return false
		if (parent_ri != NONE) {
			if (e.row_flags[parent_ri] & ROW_NEW)
				return false
			for (let p = parent_ri; p != NONE; p = e.parent_ri[p])
				if (ris.includes(p))
					return false
		}
		return true
	}

	e.row_move_disabled_reason = function(is_input = true) {
		if (e.order_by)
			return S('row_move_sorted', 'Remove the grid sort before moving rows.')
		if (is_input) {
			// the pos cells of moved rows are written, and their parent or
			// grouping cells when those change.
			let can_change_rows = e.can_change_rows && e.rowset_can_change_rows
			let has_place_cols = e.pos_field || e.can_be_tree || e.is_grouped
			if (!can_change_rows || e.pos_field?.readonly || !has_place_cols)
				return S('row_move_disabled', 'Moving rows is disabled.')
			if (e.is_filtered)
				return S('row_move_filtered', 'Clear the grid filters before moving rows.')
			if (e.can_be_tree && !e.is_tree)
				return S('row_move_flat_tree', 'Switch to tree view before moving rows.')
		}
		return null
	}

	// Allow the user to move sibling rows with their descendants only while
	// unsorted and unfiltered, and only rows that can be changed, with a
	// writable pos_col. Require tree view for a tree nav. Require
	// pos_col to reorder siblings. To change groups, require writable grouping
	// fields, except ranged ones, which are not written. To change parents,
	// require a parent_id writable in the moved rows. Refuse a new parent
	// that is new, marked for deletion, or among the moved rows and their
	// descendants.
	e.can_actually_move_rows = function(ris, parent_ri) {
		if (e.row_move_disabled_reason() != null)
			return false

		// the rows must be siblings.
		let old_parent_ri = e.parent_ri[ris[0]]
		for (let ri of ris)
			if (e.parent_ri[ri] != old_parent_ri)
				return false

		// cells of moved rows are written.
		for (let ri of ris)
			if (!can_change_row(ri))
				return false

		// Require a pos column to reorder siblings. To change parents, require
		// a writable parent_id and a parent not marked for deletion.
		if (parent_ri == old_parent_ri) {
			if (!e.pos_field)
				return false
		} else if (e.is_grouped) {
			for (let {field, bucket_func} of e.group_cols) {
				if (bucket_func)
					continue
				if (field.readonly)
					return false
				for (let ri of ris)
					if (is_cell_immutable(ri, field.fi))
						return false
			}
		} else if (!e.is_tree || e.parent_field.readonly
			|| parent_ri != NONE && e.row_flags[parent_ri] & ROW_REMOVED
		) {
			return false
		} else {
			for (let ri of ris)
				if (is_cell_immutable(ri, e.parent_field.fi))
					return false
		}
		return is_move_valid(ris, parent_ri)
	}

	// Move ris before at_ri under parent_ri, or under no parent for NONE. With
	// at_ri null, append after the parent's children. Assign pos values
	// between the new neighbors. Return false if the move is refused.
	e.move_rows = function(ris, at_ri, parent_ri, ev) {
		let can_move = ev?.input
			? e.can_actually_move_rows(ris, parent_ri)
			: e.row_move_disabled_reason(false) == null && is_move_valid(ris, parent_ri)
		if (!can_move)
			return false
		e.exit_edit()

		// take the rows out of the stored order.
		let k = ris.length
		let is_moved = new Uint8Array(cap) // 1: row being moved
		for (let ri of ris)
			is_moved[ri] = 1
		let n = compact_list(e.base_ris, e.row_n, is_moved)

		// Insert the moved rows before at_ri. Leave descendants in stored
		// order; stage 3 places them after their parents in tree order.
		let i = at_ri == null ? n : list_index(e.base_ris, n, at_ri)
		e.base_ris = insert_into_list(e.base_ris, n, i,
			Uint32Array.from(ris), k)
		e.sorted_ris = e.base_ris

		// For each row changing parent, write the new parent to parent_ri and
		// to its parent_id cell. When grouped, write the group's keys into the
		// row's grouping cells instead, except the ranged keys:
		// is_move_valid() refuses a move that would change them.
		let parent_id = !e.is_grouped && parent_ri != NONE
			? col_val(parent_ri, e.id_field.fi) : null
		let is_parent_change = false
		for (let ri of ris)
			if (e.parent_ri[ri] != parent_ri) {
				e.parent_ri[ri] = parent_ri
				is_parent_change = true
				if (e.is_grouped) {
					for (let {field, bucket_func} of e.group_cols)
						if (!bucket_func)
							write_cell(ri, field.fi, col_val(parent_ri, field.fi))
				} else {
					write_cell(ri, e.parent_field.fi, parent_id)
				}
			}
		if (is_parent_change && e.is_grouped)
			drop_empty_groups()

		// give the rows pos values between their new neighbors.
		if (e.pos_field)
			place_pos(i, k)
		update_tree_and_visible_ris(false)
		return true
	}

	/// row removing ----------------------------------------------------------

	// Remove the rows from every list and index. Free their slots for reuse.
	function drop_rows(ris) {
		commit_rect()

		// take the rows out of the row orders and the indexes.
		let is_dropped = new Uint8Array(cap) // 1: row being dropped
		for (let ri of ris)
			is_dropped[ri] = 1
		let row_n = compact_list(e.base_ris, e.row_n, is_dropped)
		if (e.sorted_ris != e.base_ris)
			compact_list(e.sorted_ris, e.row_n, is_dropped)
		e.row_n = row_n
		for (let index of indexes.values())
			index.ris.len =
				compact_list(index.ris.array, index.ris.len, is_dropped)

		// free each slot once: remove_rows() passes a new row twice when it
		// removes overlapping subtrees.
		for (let ri of ris)
			if (is_dropped[ri]) {
				is_dropped[ri] = 0
				free_slot(ri)
			}
		if (e.is_grouped)
			drop_empty_groups()
	}

	// Mark a saved row for deletion, or collect a new row in new_ris to drop
	// it. Mark new rows while their save is pending or a failed save is
	// unresolved. Leave group rows unmarked because they are not
	// records. Return false if is_input is set and deletion is not allowed.
	function mark_removed(ri, new_ris, is_input) {
		let flags = e.row_flags[ri]
		if (is_input && !e.can_remove_row(ri))
			return false
		if (flags & ROW_GROUP)
			return true
		if (flags & ROW_NEW && !save_batch?.ris.has(ri) && !has_failed_save) {
			new_ris.push(ri)
		} else {
			let was_modified = is_row_modified(ri)
			set_bits(e.row_flags, ri, ROW_REMOVED, true)
			update_modified_n(ri, was_modified)
		}
		return true
	}

	function unmark_removed(ri) {
		let was_modified = is_row_modified(ri)
		set_bits(e.row_flags, ri, ROW_REMOVED, false)
		update_modified_n(ri, was_modified)
	}

	// Mark ri and its descendants for deletion. For user calls, keep rows with
	// no_remove and keep their ancestors. Walk backward to check descendants
	// before their parents. Set is_kept to 1 for each parent of a kept row.
	function mark_subtree_removed(ri, new_ris, is_kept, is_input) {
		let i1 = e.tree_i[ri] // the subtree in tree_ris: [i1 .. i2]
		let i2 = i1 + e.desc_count[ri]
		for (let i = i2; i >= i1; i--) {
			let ri1 = e.tree_ris[i]
			if (is_kept[ri1] || !mark_removed(ri1, new_ris, is_input)) {
				let parent_ri = e.parent_ri[ri1]
				if (parent_ri != NONE)
					is_kept[parent_ri] = 1
			}
		}
	}

	// Unmark ri and its marked ancestors. Unmark its marked descendants too,
	// stopping at each unmarked data row. Continue through group rows because
	// they are not records.
	function unmark_subtree_removed(ri) {
		let row_flags = e.row_flags
		if (!(row_flags[ri] & (ROW_REMOVED | ROW_GROUP)))
			return

		// unmark the row and its marked ancestors, as a kept row can't have a
		// deleted parent.
		if (row_flags[ri] & ROW_REMOVED)
			unmark_removed(ri)
		for (let p = e.parent_ri[ri]; p != NONE; p = e.parent_ri[p]) {
			if (!(row_flags[p] & ROW_REMOVED))
				break
			unmark_removed(p)
		}

		// unmark its marked descendants, down to the first unmarked row on
		// each branch.
		let i2 = e.tree_i[ri] + e.desc_count[ri] // last index of the subtree
		for (let i = e.tree_i[ri] + 1; i <= i2; ) {
			let ri1 = e.tree_ris[i]
			if (row_flags[ri1] & (ROW_REMOVED | ROW_GROUP)) {
				if (row_flags[ri1] & ROW_REMOVED)
					unmark_removed(ri1)
				i++
			} else {
				i += e.desc_count[ri1] + 1
			}
		}
	}

	// With op 'delete' (the default), mark rows for deletion and drop new
	// rows, except while their save is pending or a failed save is unresolved.
	// In tree or grouped view, include their descendants. With 'undelete',
	// clear the marks. With ev.input, refuse deletion if policy demands it,
	// and keep rows with no_remove. With ev.refocus, if the focused row was
	// dropped, focus the row now at the first dropped row's position.
	e.remove_rows = function(ris, op, ev) {
		let has_parents = e.is_tree || e.is_grouped
		if (op == 'undelete') {
			e.exit_edit()
			for (let ri of ris)
				if (has_parents)
					unmark_subtree_removed(ri)
				else
					unmark_removed(ri)
		} else {
			e.exit_edit()
			let had_focus = e.focused_ri != null
			let top_vri = 1/0 // first removed row's position in visible_ris
			for (let ri of ris)
				top_vri = min(top_vri, e.visible_i[ri])

			let new_ris = [] // new rows to drop
			if (has_parents) {
				let is_kept = new Uint8Array(cap) // see mark_subtree_removed()
				for (let ri of ris)
					mark_subtree_removed(ri, new_ris, is_kept, ev?.input)
			} else {
				for (let ri of ris)
					mark_removed(ri, new_ris, ev?.input)
			}

			// Drop new rows now because they have not been saved to the server.
			if (new_ris.length) {
				drop_rows(new_ris)
				update_tree_and_visible_ris()
			}

			if (ev?.refocus && had_focus && e.focused_ri == null
				&& e.visible_n
			) {
				let ri = e.visible_ris[min(top_vri, e.visible_n - 1)]
				if (!e.move_focus(ri, true, null, null))
					e.move_focus(ri, true, -0, 0)
			}
		}
	}

	// Undo deletion marks on selected rows. Return false if none were marked.
	e.undelete_selected_rows = function(ev) {
		let ris = []
		e.each_selected_row(ri => {
			if (e.row_flags[ri] & ROW_REMOVED)
				ris.push(ri)
		})
		if (ris.length)
			e.remove_rows(ris, 'undelete', ev)
		return ris.length > 0
	}

	/// saving ----------------------------------------------------------------

	function rowset_url() {
		return href('/rowset.json/' + e.rowset_name)
	}

	// Return the last saved primary key of the row, {col -> val}, so that the
	// server can find it.
	function saved_pk(ri) {
		let pk = {}
		for (let field of e.pk_fields)
			pk[field.name] = col_val(ri, field.fi)
		return pk
	}

	// Pack a modified row in rowset.lua's save format. Return null if there is
	// nothing to send.
	function pack_row(ri) {
		let flags = e.row_flags[ri]
		let values = {} // {col -> val}
		if (flags & ROW_REMOVED)
			return {type: 'remove', pk: saved_pk(ri), values: values}
		if (flags & ROW_NEW) {
			for (let field of e.all_fields) {
				let v = e.cell_input_val(ri, field.fi)
				// Omit unset cells so that the server can use its defaults.
				if (!field.nosave && v !== undefined)
					values[field.name] = v
			}
			return {type: 'new', values: values}
		}

		// Send a saved row's edited cells and its last saved primary key so
		// that the server can find it.
		let has_vals = false
		let old_values // {col -> val}
		for (let field of e.all_fields)
			if (!field.nosave && cell_bit(e.modified_mask, ri, field.fi)) {
				values[field.name] = e.input_vals[field.fi][ri]
				// the old value is sent too, so that the server can act on the
				// difference rather than just writing the new value whole.
				if (field.send_old) {
					old_values ??= {}
					old_values[field.name] = col_val(ri, field.fi)
				}
				has_vals = true
			}
		if (!has_vals)
			return null
		return {type: 'update', pk: saved_pk(ri), values: values,
			old_values: old_values}
	}

	function add_batch_row(batch, ri) {
		let flags = e.row_flags[ri]
		if (flags & ROW_GROUP
			|| has_row_option(ri, e.no_save_field)
			|| !is_row_modified(ri)
		)
			return
		if (!(flags & ROW_REMOVED) && !e.validate_row(ri))
			return
		let t = pack_row(ri)
		if (!t)
			return
		batch.rows.push(t)
		batch.ris.add(ri)
	}

	// Return {rows: [...], ris: Set(ri)} in rowset.lua's save format, or null if
	// no row is ready. Walk tree_ris forward for new and edited rows, so that
	// parents go before children, then backward for rows marked for
	// deletion, so that children go before parents. Send the edits first:
	// a row moved out of a parent must leave it before the parent's delete.
	// Skip no_save rows and invalid rows, except rows marked for deletion.
	// Keep the batch until apply_result() or end_save(), and allow only one
	// batch at a time.
	e.pack_changes = function() {
		assert(!save_batch)
		let batch = {rows: [], ris: new Set()}
		for (let i = 0; i < e.tree_n; i++)
			if (!(e.row_flags[e.tree_ris[i]] & ROW_REMOVED))
				add_batch_row(batch, e.tree_ris[i])
		for (let i = e.tree_n - 1; i >= 0; i--)
			if (e.row_flags[e.tree_ris[i]] & ROW_REMOVED)
				add_batch_row(batch, e.tree_ris[i])
		if (!batch.ris.size)
			return null
		save_batch = batch
		return batch
	}

	// Finish the batch. Keep any changes not accepted by apply_result() for
	// the next save.
	function end_save() {
		save_batch = null
	}

	// Return the values sent in t, indexed by fi. Leave unsent cells
	// undefined.
	function sent_vals(t) {
		let vals = []
		for (let col in t.values)
			vals[e.all_fields_map[col].fi] = t.values[col]
		return vals
	}

	// Write vals[fi] into column storage, leaving cells unchanged for
	// undefined. Mark the row saved and keep only edits differing from both
	// the server values and sent_values, the {col -> val} values of an
	// accepted save. Set is_modified_col[fi] for each modified column.
	// Return true if the input value of pos or parent_id changed.
	function set_server_vals(ri, vals, is_modified_col, sent_values) {
		// Mark the row saved and clear its unset cells.
		let was_modified = is_row_modified(ri)
		set_bits(e.row_flags, ri, ROW_NEW, false)
		clear_row_mask(e.unset_mask, ri)
		update_modified_n(ri, was_modified)
		e.sel_change_no = ++sel_change_counter

		// Write the server values into the columns and clear edits equal to
		// them.
		let is_moved = false
		for (let fi = 0; fi < e.all_fields.length; fi++) {
			let v = vals[fi]
			if (v === undefined)
				continue
			let field = e.all_fields[fi]
			let sent_v = sent_values?.[field.name]
			let is_place_field = fi == e.pos_field?.fi || fi == e.parent_field?.fi
			// Rows are placed by input values, so a saved edit does not move its row.
			let input_v0 = is_place_field ? e.cell_input_val(ri, fi) : undefined
			if (v !== col_val(ri, fi)) {
				field.col_storage.set(e.col_vals[fi], ri, v)
				is_modified_col[fi] = 1
				update_server_cell(ri, fi, sent_v)
			} else {
				// Clear the edit even if the server value equals the stored value
				// of a previously unset cell.
				clear_edit_if_same(ri, fi, sent_v)
			}
			if (is_place_field && e.cell_input_val(ri, fi) !== input_v0)
				is_moved = true
		}
		return is_moved
	}

	// Clear an edit equal to the cell's server value, or still equal to the
	// value sent in an accepted save, sent_v: the server can store a sent
	// value as a different one, like a file value with its file_name.
	function clear_edit_if_same(ri, fi, sent_v) {
		if (cell_bit(e.modified_mask, ri, fi)
			&& (e.input_vals[fi][ri] === col_val(ri, fi)
				|| sent_v !== undefined && e.input_vals[fi][ri] === sent_v)
		) {
			let was_modified = is_row_modified(ri)
			set_cell_bit(e.modified_mask, ri, fi, false)
			e.input_vals[fi][ri] = undefined
			update_modified_n(ri, was_modified)
		}
	}

	// Update the edit and quicksearch after writing a server value into the
	// cell.
	function update_server_cell(ri, fi, sent_v) {
		// End quicksearch only for an unedited cell, since the nav displays the
		// pending value of an edited cell.
		if (!cell_bit(e.modified_mask, ri, fi))
			end_quicksearch_at(ri, fi)
		clear_edit_if_same(ri, fi, sent_v)
	}

	function invalidate_changed_cols(is_modified_col) {
		for (let fi = 0; fi < is_modified_col.length; fi++)
			if (is_modified_col[fi])
				invalidate_indexes(e.all_fields[fi])
		for (let {field} of e.agg_cols)
			if (is_modified_col[field.fi]) {
				update_aggs()
				break
			}
	}

	// Store errors reported by rowset.lua: rt.error is a message, or true for
	// field errors alone; rt.field_errors is {col -> message}. Keep the row
	// changed so that the user can correct it.
	function set_server_errors(ri, rt) {
		let errors // validator error results
		if (isstr(rt.error)) {
			errors = [{error: rt.error, failed: true}]
			errors.failed = true
		}
		e.row_errors[ri] = errors
		for (let col in rt.field_errors) {
			let fi = e.all_fields_map[col].fi
			let cell_errors = [{error: rt.field_errors[col], failed: true}]
			cell_errors.failed = true
			set_cell_errors(ri, fi, cell_errors)
		}
		update_invalid(ri)
	}

	// Apply rowset update result, with one result per sent row.
	e.apply_result = function(batch, result) {
		let drop_ris = [] // rows the server removed
		let moved_ris = [] // rows whose pos or parent_id changed
		let is_modified_col = new Uint8Array(e.all_fields.length) // by fi

		// end the batch before dropping rows: free_slot() refuses a row of
		// the batch.
		end_save()

		// For each sent row, store its errors, write its server values, or
		// collect it to remove.
		let k = 0 // index of the sent row and its result
		for (let ri of batch.ris) {
			let rt = result.rows[k]
			let t = batch.rows[k]
			if (rt.remove) {
				drop_ris.push(ri)
			} else if (rt.error || rt.field_errors) {
				// new row marked for deletion while in flight, insert failed:
				// the server never had it.
				if ((e.row_flags[ri] & (ROW_NEW | ROW_REMOVED)) == (ROW_NEW | ROW_REMOVED))
					drop_ris.push(ri)
				else
					set_server_errors(ri, rt)
			} else {
				// Use the sent values if the server did not return row values.
				let vals = rt.values ?? sent_vals(t)
				if (set_server_vals(ri, vals, is_modified_col, t.values))
					moved_ris.push(ri)
			}
			k++
		}

		// update the indexes, put moved rows back in place and drop the
		// removed rows.
		invalidate_changed_cols(is_modified_col)
		if (moved_ris.length)
			update_row_places(moved_ris)
		if (drop_ris.length)
			drop_rows(drop_ris)

		// Discard the edit and error arrays if no modified rows remain.
		if (!e.modified_n) {
			e.input_vals = [] // edited values by fi, then ri
			e.cell_errors = [] // cell errors by fi, then ri
		}
		if (drop_ris.length || moved_ris.length)
			update_tree_and_visible_ris(false)
	}

	// Reserve ids before saving new rows so that the nav can resend an insert
	// with the same id. Return true if a request was sent. Try saving again
	// when the request finishes.
	function reserve_ids() {
		// collect the new rows to save that have no id yet.
		let pk_fi = e.pk_fields[0].fi
		let new_ris = [] // new rows without an id
		for (let i = 0; i < e.row_n; i++) {
			let ri = e.base_ris[i]
			if (e.row_flags[ri] & ROW_NEW
				&& !has_row_option(ri, e.no_save_field)
				&& e.cell_input_val(ri, pk_fi) == null
			) {
				new_ris.push(ri)
				// Request at most 1000 ids, the limit in rowset.lua. Reserve the
				// remaining ids in later requests.
				if (new_ris.length == 1000)
					break
			}
		}
		if (!new_ris.length)
			return false

		// ask the server for that many ids; on success, write them and save
		// again.
		send_request({
			exec: 'reserve_ids', n: new_ris.length,
			params: server_param_vals(param_vals),
		}, function(res) {
			for (let i = 0; i < new_ris.length; i++) {
				let ri = new_ris[i]
				// The nav may have dropped this row and reused its slot since
				// requesting ids.
				if (e.row_flags[ri] & ROW_NEW && e.cell_input_val(ri, pk_fi) == null)
					write_cell(ri, pk_fi, res.ids[i])
			}
			want_save = true
		})
		return true
	}

	// Run the reload, fetch and save that waited for a request to end. A
	// failed load or fetch drops the save that waited for it: the user saves
	// again.
	function run_waiting_requests(status) {
		if (status == 'fail')
			want_save = false
		if (want_reload) {
			want_reload = false
			e.reload()
		}
		if (want_changes) {
			want_changes = false
			load_changed_rows()
		}
		if (want_save) {
			want_save = false
			e.save()
		}
	}

	// Finish the request whether it succeeded or failed. Keep unsaved changes
	// after a failure. Then run any waiting reload, fetch or save.
	function send_request(upload, on_success, is_children) {
		assert(!active_req)
		active_req = ajax({
			url: rowset_url(),
			upload: upload,
			is_children: !!is_children,
			progress: ui.animate,
			slow: ui.animate,
			done: function(status, res, failtype) {
				// Ignore a request canceled by load() or free().
				if (this != active_req)
					return
				active_req = null
				let exec = this.upload.exec
				let is_read = exec == 'load' || exec == 'load_changed_rows'
				let is_rowset_read = is_read && !this.is_children
				// an aborted request has no error message: the grid shows the load
				// error with a reload prompt, so give it one.
				if (status == 'success')
					on_success(res)
				else if (is_rowset_read)
					e.load_error = failtype == 'abort'
						? S('canceled', 'Canceled.') : res
				if (!is_read) {
					// failed save: the server may have saved it anyway. fetch the
					// changes before the next save.
					if (status == 'fail' && save_batch)
						has_failed_save = true
					end_save()
				}
				run_waiting_requests(is_rowset_read ? status : undefined)
				ui.animate()
			},
		})
	}

	function cancel_request(abort) {
		let req = active_req
		active_req = null
		if (abort)
			req?.abort()
	}

	// Send modified rows to their server rowset, one request at a time. Defer
	// save() if another request is still running.
	e.save = function() {

		if (!is_server_rowset) {
			assert(client_rowset.save, 'save: client rowset.save required')
			let batch = e.pack_changes()
			if (!batch)
				return
			try {
				let result = client_rowset.save({rows: batch.rows})
				e.apply_result(batch, result)
			} finally {
				end_save()
			}
			return
		}

		assert(e.rowset_name, 'save: rowset_name required')
		if (active_req) {
			want_save = true
			return
		}

		// a save request failed: fetch the changes first, so that the merge
		// finds the rows that the server inserted and the nav doesn't send
		// them again.
		if (has_failed_save) {
			want_save = true
			load_changed_rows()
			return
		}
		if (e.pk_fields[0].auto_increment && reserve_ids())
			return
		let batch = e.pack_changes()
		if (!batch)
			return

		send_request({
			exec: 'save',
			params: server_param_vals(param_vals),
			changes: {rows: batch.rows},
		}, function(result) {
			e.apply_result(batch, result)
		})
	}

	/// actions ---------------------------------------------------------------

	e.exec_action = function(action) {
		if (active_req)
			return
		let pks = [] // [[v1, ...], ...]: focused row first, then the others
		for (let ri of e.selected_server_ris())
			pks.push(row_pk(ri))
		send_request({
			exec: 'action', action: action.name,
			params: server_param_vals(param_vals),
			pks: pks,
		}, function() {
			if (action.reload)
				want_reload = true
		})
	}

	/// files -----------------------------------------------------------------

	// -> {rowset, field, pk}: the cell to read the saved file of value v from:
	// the cell v was copied from, or else cell (ri, fi).
	function file_cell(ri, fi, v) {
		if (v.src_cell)
			return v.src_cell
		let pk_vals = []
		for (let field of e.pk_fields)
			pk_vals.push(col_val(ri, field.fi))
		return {
			rowset: e.rowset_name,
			field: e.all_fields[fi].name,
			pk: pk_vals,
		}
	}

	// -> the value of cell (ri, fi) to write into another cell: a saved file
	// is pasted from the cell it was copied from.
	e.copy_cell_val = function(ri, fi) {
		let v = e.cell_input_val(ri, fi)
		if (e.all_fields[fi].is_file && v?.file_name != null) {
			v = assign({}, v)
			v.src_cell = file_cell(ri, fi, v)
		}
		return v
	}

	// -> the URL of the file of cell (ri, fi): the file itself while picked,
	// else the saved file.
	e.file_url = function(ri, fi) {
		let v = e.cell_input_val(ri, fi)
		if (v.file)
			return v.file
		let src_cell = file_cell(ri, fi, v)
		return href('/rowset.file/' + encodeURIComponent(src_cell.rowset)
			+ '/' + encodeURIComponent(src_cell.field)
			+ '?pk=' + encodeURIComponent(json(src_cell.pk))
			+ '&file=' + encodeURIComponent(v.file_name))
	}

	// -> Promise(Blob): the file of cell (ri, fi). A saved file is loaded
	// from the server and not kept in the value: a file in a value is uploaded
	// when the row is saved.
	// This request is not the live request: it changes no rows.
	e.load_file = function(ri, fi) {
		let v = e.cell_input_val(ri, fi)
		if (v.file)
			return fetch(v.file).then(res => res.blob())
		return new Promise(function(resolve, reject) {
			ajax({
				url: e.file_url(ri, fi),
				response_type: 'blob',
				success: resolve,
				fail: reject,
			})
		})
	}

	e.has_pending_request = function() {
		return active_req != null
	}

	// -> fraction, null: size unknown, undefined: no request or none to show.
	e.request_progress = function() {
		return active_req?.progress_p
	}

	e.request_is_slow = function() {
		return !!active_req?.is_slow
	}

	// abort the pending request: it finishes as a failed request.
	e.abort_request = function() {
		active_req.abort()
	}

	/// merging ---------------------------------------------------------------

	// rs's definition as json: rs without its row data, and the field_attrs
	// that override its fields. JSON leaves out functions, like save().
	function rowset_def_json(rs) {
		return json([rs, e.field_attrs ?? null], function(k, v) {
			let is_row_data = k == 'rows' || k == 'col_vals' || k == 'txn_id'
			return this == rs && is_row_data ? undefined : v
		})
	}

	// -> a server reply rs with ui.rowset_attrs assigned over it, or rs itself.
	function rowset_with_attrs(rs) {
		let attrs = ui.rowset_attrs[e.rowset_name]
		return attrs ? assign({}, rs, attrs) : rs
	}

	// Check whether rs has the same definition as the loaded rowset.
	function is_same_rowset(rs) {
		return rowset_def_json(rs) == rowset_def
	}

	// Add a row that the server sent and the nav doesn't have, with cells in
	// rowset field order. Return its slot.
	function add_server_row(row) {
		let ri = alloc_slot()
		for (let field of rowset_fields)
			field.col_storage.set(e.col_vals[field.fi], ri,
				row[field.fi] ?? null)
		group_field.col_storage.set(e.col_vals[group_field.fi], ri, null)
		e.row_flags[ri] = 0
		if (has_unloaded_children(ri))
			e.row_flags[ri] = ROW_COLLAPSED
		return ri
	}

	// -> [v, ...] by fi: a new row's values, edited or not, undefined for
	// unset cells.
	function new_row_vals(ri) {
		return rowset_fields.map(field => e.cell_input_val(ri, field.fi))
	}

	// -> [fi, ...]: the columns besides pos and parent_id whose values give
	// a row its place: the sort keys, every column for a sort or rank function,
	// and the group keys.
	function place_fis() {
		let fields = isstr(e.order_by)
			? [...parse_order_by(e.order_by).keys()] : []
		let fis = isfunc(e.order_by) || fields.some(field => field.rank)
			? rowset_fields.map(field => field.fi)
			: fields.map(field => field.fi)
		if (e.is_grouped)
			fis.push(...group_fis)
		return fis
	}

	// Sort the rows of sorted_ris, except the rows with pending changes, the
	// row being edited and the rows that the user left where they are (R4):
	// those keep their positions, and the sorted rows fill the other
	// positions.
	function sort_placed_rows() {
		let n = e.row_n
		let sorted_ris = e.sorted_ris
		let has_modifications = e.modified_n > 0
		let edited_ri = e.editing ? e.focused_ri : null
		let is_kept = new Uint8Array(n) // 1: row kept, by index in sorted_ris
		let placed_ris = new Uint32Array(n) // rows to sort, in sorted_ris order
		let m = 0 // number of rows to sort
		for (let i = 0; i < n; i++) {
			let ri = sorted_ris[i]
			if (e.row_flags[ri] & ROW_PINNED || ri == edited_ri
				|| (has_modifications && is_row_modified(ri))
			) {
				is_kept[i] = 1
			} else {
				placed_ris[m++] = ri
			}
		}
		placed_ris = sorted_copy(placed_ris, m, e.order_by)
		let j = 0 // next index into placed_ris
		for (let i = 0; i < n; i++)
			if (!is_kept[i])
				sorted_ris[i] = placed_ris[j++]
	}

	// Rebuild the groups. Focus a focused group again by its label path.
	function regroup() {
		let focused_path =
			e.focused_ri != null && e.row_flags[e.focused_ri] & ROW_GROUP
			? group_path(e.focused_ri) : null
		// clear the selection of the freed group slots before reusing them.
		remove_groups()
		deselect_hidden_rows()
		add_groups(parse_group_by(e.group_by))
		if (focused_path != null)
			e.focused_ri = find_group_ri(focused_path)
	}

	// Apply a change set from the server:
	//   {rows: [[v1, ...], ...], removed_pks: [[pk1, ...], ...]}
	// with the cells of each row in rowset field order. Write the values
	// into the rows found by pk, add the rows not found, and remove the rows
	// of removed_pks. If no row moves, appears or goes away, stop there.
	// Otherwise place the rows by pos and parent_id, then sort, filter and
	// group again, leaving the rows kept in place where they are.
	// row_ris: optional array that gets the slot of each row of the change
	// set, in order.
	// -> true if rows were placed: the caller must run stages 3-5.
	function merge_server_rows(change_set, row_ris) {
		assert(!save_batch, 'merge_rows: a save batch is pending')
		e.rows_change_no = ++rows_change_counter
		let rows = change_set.rows ?? []
		let removed_pks = change_set.removed_pks ?? []

		// find every row by pk before changing the pk index.
		let found_ris = rows.map(row =>
			e.lookup(e.pk, e.pk_fields.map(field => row[field.fi])))
		let drop_ris = [] // rows to remove
		for (let pk of removed_pks) {
			let ri = e.lookup(e.pk, pk)
			if (ri != null)
				drop_ris.push(ri)
		}

		// write the values. A new row with the same pk becomes the saved row,
		// and its values that differ from the server's become edits. A row
		// without pending changes and outside the edit must be placed again
		// if its sort or group keys or its filter result change; a pinned
		// row, only if one of its values changes.
		let key_fis = place_fis()
		let edited_ri = e.editing ? e.focused_ri : null
		let added_ris = [] // rows not found
		let placed_ris = [] // found rows to place again
		let moved_ris = [] // found rows whose pos or parent_id changed
		let is_modified_col = new Uint8Array(e.all_fields.length) // by fi
		for (let k = 0; k < rows.length; k++) {
			let row = rows[k]
			let ri = found_ris[k]
			if (ri == null) {
				ri = add_server_row(row)
				added_ris.push(ri)
			} else {
				let was_modified = is_row_modified(ri)
				let is_pinned = !!(e.row_flags[ri] & ROW_PINNED)
				let has_new_keys = key_fis
					.some(fi => row[fi] !== undefined && row[fi] !== col_val(ri, fi))
				let has_new_vals = is_pinned && rowset_fields.some(field =>
					row[field.fi] !== undefined
					&& row[field.fi] !== col_val(ri, field.fi))
				let new_vals = e.row_flags[ri] & ROW_NEW ? new_row_vals(ri) : null
				if (set_server_vals(ri, row, is_modified_col))
					moved_ris.push(ri)
				if (new_vals)
					for (let fi = 0; fi < new_vals.length; fi++) {
						let v = new_vals[fi]
						if (v === undefined)
							continue
						set_input_val(ri, fi, v)
						// Chrome can send a save POST twice without telling us: the
						// server inserts the row on the first and answers the second
						// with "key exists" on the pk. Clear it here, where the row
						// becomes the saved row.
						let errors = cell_bit(e.modified_mask, ri, fi)
							? validate_cell(e.all_fields[fi], v) : null
						set_cell_errors(ri, fi, errors)
					}
				update_invalid(ri)
				let is_pass = !row_filter || row_filter(ri)
				if (!was_modified && ri != edited_ri) {
					let has_new_pass = is_pass != !!(e.row_flags[ri] & ROW_PASS)
					if (is_pinned ? has_new_vals : has_new_keys || has_new_pass) {
						e.row_flags[ri] &= ~ROW_PINNED
						placed_ris.push(ri)
					}
				}
			}
			row_ris?.push(ri)
		}
		invalidate_changed_cols(is_modified_col)

		// Place rows only when one moves, appears or goes away. Append the
		// added rows, then put rows in pos order and under their parents.
		let is_placed = drop_ris.length > 0 // rows to place
			|| added_ris.length > 0 || moved_ris.length > 0
			|| placed_ris.length > 0
		if (is_placed) {
			if (drop_ris.length)
				drop_rows(drop_ris)
			let n = e.row_n // rows before adding
			let k = added_ris.length
			let was_unsorted = e.sorted_ris == e.base_ris
			let new_ris = Uint32Array.from(added_ris)
			e.base_ris = insert_into_list(e.base_ris, n, n, new_ris, k)
			e.sorted_ris = was_unsorted ? e.base_ris
				: insert_into_list(e.sorted_ris, n, n, new_ris, k)
			e.row_n += k
			add_to_indexes(added_ris)
			if (moved_ris.length || k)
				update_row_places(moved_ris.concat(added_ris)) // regroups if grouped
			else if (e.is_grouped)
				regroup()
			if (!was_unsorted)
				sort_placed_rows()
			update_pass()
		}

		// Discard the edit and error arrays if no modified rows remain.
		if (!e.modified_n) {
			e.input_vals = [] // edited values by fi, then ri
			e.cell_errors = [] // cell errors by fi, then ri
		}
		return is_placed
	}

	e.merge_rows = function(change_set) {
		if (merge_server_rows(change_set))
			update_tree_and_visible_ris(false)
	}

	/// reloading -------------------------------------------------------------

	// Load the rowset again with reload_rowset(), which uses load() the
	// first time. Wait for a pending save to finish before reloading, because
	// the server may not have saved those values yet, and for a pending
	// fetch, so that its rows don't arrive after the reload.
	e.reload = function() {
		assert(e.rowset_name, 'reload: rowset_name required')
		if (active_req && (active_req.upload.exec != 'load'
			|| active_req.is_children)) {
			want_reload = true
			return
		}
		if (!is_server_rowset) {
			e.reload_rowset(ui.rowsets[e.rowset_name])
		} else {
			// partial load: load the roots and the children of the rows whose
			// children are loaded.
			load_param_vals = server_param_vals(param_vals)
			if (e.partial_load && e.can_be_tree) {
				let parent_ids = [null] // [id, ...]
				for (let i = 0; i < e.row_n; i++) {
					let ri = e.base_ris[i]
					if (e.row_flags[ri] & ROW_CHILDREN_LOADED)
						parent_ids.push(col_val(ri, e.id_field.fi))
				}
				load_param_vals = assign(obj(), load_param_vals,
					{[parent_param]: parent_ids})
			}
			cancel_request(true)
			send_request({
				exec: 'load',
				params: load_param_vals,
				recursive: !e.partial_load,
			}, function(rs) {
				let params0 = e.params // param defs before the reply
				e.load_error = null
				e.loaded = true
				e.reload_rowset(rowset_with_attrs(rs))
				let names = rs.missing_params // [param name, ...] | undefined
				e.missing_params_text = names?.length
					? S('select_param', 'Select a {0}',
						names.map(name => e.params[name].label).join(', '))
					: null
				// new param defs may change the lists: read them again on the
				// next frame.
				if (e.params != params0)
					param_source_vals = obj()
			})
		}
	}

	function load_changed_rows() {
		if (active_req) {
			want_changes = true
			return
		}
		if (!e.can_load_changed_rows) {
			if (has_failed_save)
				e.reload()
			else
				e.needs_reload = true
			return
		}
		send_request({
			exec: 'load_changed_rows',
			params: server_param_vals(param_vals),
			since_txn_id: txn_id,
		}, function(res) {
			e.load_error = null
			e.can_load_changed_rows = res.can_load_changed_rows ?? false
			if (res.reload) {
				if (has_failed_save)
					want_reload = true
				else
					e.needs_reload = true
				return
			}
			let is_placed = merge_server_rows(res)
			if (has_failed_save) {
				has_failed_save = false
				// drop new rows marked for deletion.
				let drop_ris = []
				for (let i = 0; i < e.row_n; i++) {
					let ri = e.base_ris[i]
					if ((e.row_flags[ri] & (ROW_NEW | ROW_REMOVED)) == (ROW_NEW | ROW_REMOVED))
						drop_ris.push(ri)
				}
				if (drop_ris.length) {
					drop_rows(drop_ris)
					is_placed = true
				}
			}
			txn_id = res.txn_id
			if (is_placed)
				update_tree_and_visible_ris(false)
		})
	}

	// Stop listening for server notifications, abort loading, and ignore
	// replies to pending writes.
	e.free = function() {
		for (let field of e.all_fields)
			free_field_lookup_nav(field)
		rowset_listeners[e.rowset_name]?.delete(load_changed_rows)
		let exec = active_req?.upload.exec
		cancel_request(exec == 'load' || exec == 'load_changed_rows')
		if (can_be_master) {
			remove_value(rowset_navs[e.rowset_name], e)
			ui.rebuild('nav_removed')
		}
	}

	// -> [v1, ...]: the row's pk, with a new row's typed pk.
	function row_pk(ri) {
		return e.pk_fields.map(field => e.cell_input_val(ri, field.fi))
	}

	// Return the pending changes as plain JSON, by pk and column name:
	//   {rows: [{pk: [v1, ...], is_new, is_removed, vals: {col: v},
	//     edits: {col: v}}, ...]}
	// vals holds the set column values: a new row's own values, or the server
	// values of a saved row.
	e.get_edit_state = function() {
		let rows = []
		for (let i = 0; i < e.row_n; i++) {
			let ri = e.base_ris[i]
			if (!is_row_modified(ri))
				continue
			let vals = {} // set column values, by col
			let edits = {} // edited values, by col
			for (let field of rowset_fields) {
				let fi = field.fi
				if (!cell_bit(e.unset_mask, ri, fi))
					vals[field.name] = col_val(ri, fi)
				if (cell_bit(e.modified_mask, ri, fi))
					edits[field.name] = e.input_vals[fi][ri]
			}
			let flags = e.row_flags[ri]
			rows.push({
				pk: row_pk(ri),
				is_new: !!(flags & ROW_NEW),
				is_removed: !!(flags & ROW_REMOVED),
				vals: vals,
				edits: edits,
			})
		}
		return {rows: rows}
	}

	// Add a recorded row that the server didn't return, with its recorded
	// column values. Return its slot.
	function add_recorded_row(row) {
		let ri = alloc_slot()
		for (let field of rowset_fields) {
			let v = row.vals[field.name]
			if (v === undefined)
				set_cell_bit(e.unset_mask, ri, field.fi, true)
			field.col_storage.set(e.col_vals[field.fi], ri, v ?? null)
		}
		group_field.col_storage.set(e.col_vals[group_field.fi], ri, null)
		e.row_flags[ri] = row.is_new ? ROW_NEW | ROW_PASS | ROW_PINNED : ROW_PASS
		if (row.is_new)
			e.modified_n++
		return ri
	}

	// Write edit_state from get_edit_state() over the server rows that
	// load_rows() just loaded, finding each recorded row by pk:
	//   saved row found: write the edits and the deletion mark again.
	//   new row found: the server saved it, so it becomes that saved row, and
	//     its values that differ from the server's become edits (R4).
	//   saved row not found: drop it, unless the server didn't load it
	//     because it doesn't match the params.
	//   new row not found: add it again, unless it is marked for deletion,
	//     because then its insert never committed.
	function replay_edit_state(edit_state) {
		let added_ris = [] // recorded rows added again
		for (let row of edit_state.rows) {
			let ri = e.lookup(e.pk, row.pk)
			let edits = row.edits // {col: v}
			if (ri != null) {
				if (row.is_new)
					edits = assign({}, row.vals, row.edits)
			} else {
				if (row.is_new ? row.is_removed : is_requested_vals(row.vals))
					continue
				ri = add_recorded_row(row)
				added_ris.push(ri)
			}
			for (let col in edits) {
				let field = e.all_fields_map[col]
				set_input_val(ri, field.fi, edits[col])
				// an edit equal to the server value is gone: nothing to check.
				if (cell_bit(e.modified_mask, ri, field.fi))
					set_cell_errors(ri, field.fi, validate_cell(field, edits[col]))
			}
			if (row.is_removed) {
				let was_modified = is_row_modified(ri)
				set_bits(e.row_flags, ri, ROW_REMOVED, true)
				update_modified_n(ri, was_modified)
			}
			update_invalid(ri)
		}

		// append the added rows to the stored order and the indexes.
		let k = added_ris.length
		if (k) {
			e.base_ris = insert_into_list(e.base_ris, e.row_n, e.row_n,
				Uint32Array.from(added_ris), k)
			e.sorted_ris = e.base_ris
			e.row_n += k
			add_to_indexes(added_ris)
		}
	}

	// Copy the collapsed and children loaded flags to the rows with the
	// same pk. Both lists are sorted by pk, so walk them together. A tree's
	// pk is one column. Skip null pks: they don't say which row is which.
	function restore_tree_flags(old_rows) {
		let tree_bits = ROW_COLLAPSED | ROW_CHILDREN_LOADED
		let pk_field = e.pk_fields[0]
		let storage = pk_field.col_storage
		let pk_vals = e.col_vals[pk_field.fi]
		let pk_index = get_index(e.pk).ris // dynamic row index by pk
		let pk_ris = pk_index.array // rows sorted by pk
		let j = 0 // index into old_rows.pk_ris
		for (let i = 0; i < pk_index.len; i++) {
			let ri = pk_ris[i]
			while (j < old_rows.n) {
				let old_ri = old_rows.pk_ris[j]
				let old_pk = storage.get(old_rows.pk_vals, old_ri)
				let cmp = storage.compare_cell(pk_vals, ri, old_pk, pk_field)
				if (cmp < 0)
					break
				j++
				if (cmp == 0) {
					if (old_pk != null)
						e.row_flags[ri] = (e.row_flags[ri] & ~tree_bits)
							| (old_rows.row_flags[old_ri] & tree_bits)
					break
				}
			}
		}
	}

	// reload rs, but keep and re-apply pending changes, collapsed flag and
	// view view settings. falls back to load(rs) if rowset definition differs.
	e.reload_rowset = function(rs) {
		if (!is_same_rowset(rs)) {
			e.load(rs)
			return
		}
		let src_col_vals = rowset_col_vals(rs, rowset_fields.length)
		if (!src_col_vals)
			return
		client_rowset = is_server_rowset ? null : rs
		let edit_state = e.get_edit_state()
		// collapse flags on data rows matter only in a nav that can be a tree.
		let old_rows = null // rows before the reload, for restore_tree_flags()
		if (e.can_be_tree) {
			let pk_index = get_index(e.pk).ris // dynamic row index by pk
			old_rows = {
				pk_ris: pk_index.array, // rows sorted by pk
				n: pk_index.len,
				pk_vals: e.col_vals[e.pk_fields[0].fi],
				row_flags: e.row_flags,
			}
		}
		rowset_tree_col = rs.tree_col
		e.can_load_changed_rows = rs.can_load_changed_rows ?? false
		txn_id = rs.txn_id ?? null
		load_rows(src_col_vals, edit_state, old_rows)
	}

	/// partial loading -------------------------------------------------------

	// partial load: the server says that the row has children, and the nav
	// has not loaded them.
	function has_unloaded_children(ri) {
		return e.partial_load && e.can_be_tree
			&& !(e.row_flags[ri] & ROW_CHILDREN_LOADED)
			&& !!col_val(ri, e.has_children_field.fi)
	}

	function send_children_req(parent_ids, recursive) {
		send_request({
			exec: 'load',
			params: assign(obj(), param_vals, {[parent_param]: parent_ids}),
			recursive: recursive,
		}, function(rs) {
			if (!is_same_rowset(rowset_with_attrs(rs)))
				e.reload()
			else
				merge_children(rs.rows, parent_ids, recursive)
		}, true)
	}

	// Add the loaded rows and mark the parents as loaded. A recursive load
	// got the whole subtrees, so mark every row as loaded and expand it.
	function merge_children(rows, parent_ids, recursive) {
		let row_ris = recursive ? [] : null // slots of the loaded rows
		let is_placed = merge_server_rows({rows: rows}, row_ris)
		let row_flags = e.row_flags
		for (let id of parent_ids) {
			let ri = e.lookup(e.id_field.name, [id])
			if (ri != null)
				row_flags[ri] |= ROW_CHILDREN_LOADED
		}
		if (recursive)
			for (let ri of row_ris)
				row_flags[ri] = (row_flags[ri] | ROW_CHILDREN_LOADED)
					& ~ROW_COLLAPSED
		if (is_placed)
			update_tree_and_visible_ris(false)
		else if (recursive)
			update_visible_ris(false)
	}

	/// loading ---------------------------------------------------------------

	// Convert row arrays to col_n column arrays.
	function rows_to_cols(rows, col_n) {
		if (warn_if(!isarray(rows), e.id, 'invalid rows'))
			return null
		let cols = []
		for (let fi = 0; fi < col_n; fi++)
			cols.push(new Array(rows.length))
		for (let ri = 0; ri < rows.length; ri++) {
			let row = rows[ri]
			if (warn_if(!isarray(row), e.id, 'invalid row:', ri))
				return null
			for (let fi = 0; fi < col_n; fi++)
				cols[fi][ri] = row[fi]
		}
		return cols
	}

	// accept server values as one array per row or one array per column.
	function rowset_col_vals(rs, col_n) {
		if (rs.col_vals == null)
			return rows_to_cols(rs.rows, col_n)
		if (warn_if(!isarray(rs.col_vals) || rs.col_vals.length != col_n,
			e.id, 'invalid col_vals'))
			return null
		for (let fi = 0; fi < col_n; fi++) {
			let vals = rs.col_vals[fi]
			if (warn_if(!(isarray(vals)
				|| vals instanceof Float64Array
				|| vals instanceof Uint8Array),
				e.id, 'invalid col_vals:', fi))
				return null
		}
		return rs.col_vals
	}

	let valid_col_name_re = /^\$?[a-z_][a-z0-9_]*(?![\s\S])/

	function check_col_name(col) {
		let ok = isstr(col) && valid_col_name_re.test(col)
		warn_if(!ok, e.id, 'invalid field name: ', col)
		return ok
	}

	function check_cols(cols, all_fields_map) {
		let fields = []
		for (let col of cols) {
			if (!check_col_name(col))
				return null
			let field = all_fields_map[col]
			if (warn_if(!field, e.id, 'unknown column:', col))
				return null
			fields.push(field)
		}
		return fields
	}

	function col_field(col, all_fields_map) {
		if (col == null || !check_col_name(col))
			return
		let field = all_fields_map[col]
		if (warn_if(!field, e.id, 'unknown column:', col))
			return null
		return field
	}

	e.load = function(rs) {

		// validation: no state changes so we can early-return on failure.

		if (warn_if(!isarray(rs.fields), e.id, 'fields array required'))
			return
		if (warn_if(!rs.fields.length, e.id, 'no fields'))
			return
		let all_fields = [] // [field1, ...] by fi
		let all_fields_map = obj() // {col->field}
		for (let fi = 0; fi < rs.fields.length; fi++) {
			let field_opt = rs.fields[fi]
			let name = field_opt?.name
			if (!check_col_name(name))
				return
			if (warn_if(all_fields_map[name], e.id, 'duplicate field name:', name))
				return
			let rs_attrs = rs.field_attrs?.[name] // from ui.rowset_attrs
			let attrs = e.field_attrs?.[name]
			if (rs_attrs || attrs)
				field_opt = assign_opt({}, field_opt, rs_attrs, attrs)
			let field = ui.create_field(field_opt, e.id)
			if (!field)
				return
			field.fi = fi
			field.filter_field = create_filter_field(field)
			all_fields.push(field)
			all_fields_map[name] = field
		}

		let pk = isarray(rs.pk) ? rs.pk.join(' ') : rs.pk
		let pk_cols = isarray(rs.pk) ? rs.pk : words(rs.pk ?? '')
		if (warn_if(!(isarray(pk_cols) && pk_cols.length), e.id, 'pk required'))
			return
		let pk_fields = check_cols(pk_cols, all_fields_map)
		if (!pk_fields)
			return
		// a server rowset's pk is one auto_increment number field, whose ids
		// the nav reserves before saving, or fields that the user fills in.
		let is_reserved_pk = pk_fields.length == 1
			&& pk_fields[0].is_number && pk_fields[0].auto_increment
		let is_typed_pk = pk_fields.every(field =>
			field.not_null && !field.has_server_default)
		if (warn_if(is_server_rowset && !is_reserved_pk && !is_typed_pk, e.id,
			'pk must be one auto_increment number field,'
			+ ' or not_null fields without a server default'))
			return

		let pos_field     = col_field(rs.pos_col    , all_fields_map)
		let id_field = rs.id_col === false
			? null : col_field(rs.id_col, all_fields_map)
		let parent_field  = col_field(rs.parent_col , all_fields_map)
		let name_field = rs.name_col != null
			? col_field(rs.name_col, all_fields_map) : all_fields_map.name
		let has_children_field = col_field(rs.has_children_col, all_fields_map)
		let no_focus_field  = col_field(rs.no_focus_col , all_fields_map)
		let readonly_field  = col_field(rs.readonly_col , all_fields_map)
		let no_remove_field = col_field(rs.no_remove_col, all_fields_map)
		let no_save_field   = col_field(rs.no_save_col  , all_fields_map)

		if (
			   rs.pos_col     != null && !pos_field
			|| rs.id_col != null && rs.id_col !== false && !id_field
			|| rs.parent_col  != null && !parent_field
			|| rs.name_col != null && !name_field
			|| rs.has_children_col != null && !has_children_field
			|| rs.no_focus_col  != null && !no_focus_field
			|| rs.readonly_col  != null && !readonly_field
			|| rs.no_remove_col != null && !no_remove_field
			|| rs.no_save_col   != null && !no_save_field
		)
			return

		// id_col defaults to a one-column pk.
		if (rs.id_col == null && pk_fields.length == 1)
			id_field = pk_fields[0]

		if (warn_if(id_field && parent_field
				&& !(pk_fields.length == 1 && id_field == pk_fields[0]
					&& (is_reserved_pk || rs.can_add_rows == false
						&& id_field.readonly)), e.id,
			'tree id must be a single-column pk; auto_increment required'
			+ ' unless inserts are disabled and the id is readonly'))
			return

		// partial load asks the server for the children of given parents and
		// needs the server to tell which rows have children.
		let can_be_tree = !!(id_field && parent_field)
		let rs_parent_param = null // the param that filters parent_col
		if (can_be_tree)
			for (let name in rs.params)
				if (rs.params[name].for_cols == parent_field.name)
					rs_parent_param = name
		if (warn_if(e.partial_load && can_be_tree
				&& !(is_server_rowset && has_children_field && rs_parent_param),
			e.id, 'partial_load requires a server rowset with has_children_col'
			+ ' and a param with for_cols = parent_col'))
			return

		let has_client_filter = false
		for (let name in rs.params) {
			let def = rs.params[name]
			if (!def.client_filter)
				continue
			let cols = words(def.for_cols ?? '')
			if (warn_if(!cols.length, e.id, 'param', name,
				'client_filter requires for_cols'))
				return
			if (!check_cols(cols, all_fields_map))
				return
			has_client_filter = true
		}
		if (warn_if(has_client_filter && e.partial_load, e.id,
			'client_filter requires a fully loaded rowset'))
			return

		let src_col_vals = rowset_col_vals(rs, all_fields.length)
		if (!src_col_vals)
			return

		// init: from here on, no more returns.

		e.exit_edit()
		client_rowset = is_server_rowset ? null : rs
		if (!is_server_rowset)
			e.loaded = true
		rowset_def = rowset_def_json(rs)

		e.label = opt?.label ?? rs.label
			?? (e.rowset_name && display_name(e.rowset_name))
		e.info = rs.info ?? null
		e.sections = rs.sections ?? null
		e.tabs = rs.tabs ?? null

		e.params = rs.params ?? null
		// create an input on the param bar for each unbound non-col param.
		e.param_bar_fields = [] // [field, ...]
		e.master_domains = obj() // {param name -> domain}
		// the server sends params in no fixed order: sort them by name.
		for (let name of keys(e.params ?? empty_obj).sort()) {
			let is_bound = e.param_bindings?.[name] != null
			if (!e.params[name].for_cols && !is_bound) {
				let field_def = assign({name: name}, e.params[name])
				let field = ui.create_field(field_def, e.id)
				e.param_bar_fields.push(field)
			}
			let domain = e.params[name].domain
			if (!is_bound && domain)
				e.master_domains[name] = domain
		}
		// a param that is not auto-bound now: unbind its master.
		for (let name in e.param_sources)
			if (e.param_bindings?.[name] == null && !e.master_domains[name]) {
				delete e.param_sources[name]
				delete e.param_masters[name]
			}
		// client rowset: filter by the lists for the new defs.
		if (!is_server_rowset)
			param_vals = read_param_vals()

		if (e.all_fields)
			for (let field of e.all_fields)
				free_field_lookup_nav(field)
		for (let field of all_fields)
			init_field_lookup_nav(field)

		e.all_fields = all_fields
		e.all_fields_map = all_fields_map
		e.pk = pk
		e.pk_fields = pk_fields
		for (let field of pk_fields)
			field.immutable = true
		e.pos_field = pos_field
		e.id_field = id_field
		e.parent_field = parent_field
		e.name_field = name_field
		e.has_children_field = has_children_field
		e.no_focus_field = no_focus_field
		e.readonly_field = readonly_field
		e.no_remove_field = no_remove_field
		e.no_save_field = no_save_field
		parent_param = rs_parent_param

		// the nav as a master of the widgets that follow its rowset.
		e.rowset_masters = [{id: e.id, label: e.label, nav: e, is_pk: true}]
		// the nav's col groups as masters of params of their domain.
		e.master_sources = obj() // {domain->[{id, label, nav, cols, is_pk},...]}
		for (let cols in rs.domains) {
			let is_pk = cols == pk
			attr(e.master_sources, rs.domains[cols], Array).push({
				id: is_pk ? e.id : e.id+' '+cols, label: e.label, nav: e,
				cols: cols, is_pk: is_pk,
			})
		}
		for (let domain in e.master_sources) {
			let sources = e.master_sources[domain]
			if (sources.length == 1)
				continue
			for (let source of sources) { // col labels only when ambiguous.
				let col_labels = []
				for (let col of words(source.cols))
					col_labels.push(all_fields_map[col].label)
				source.label = e.label+': '+col_labels.join(', ')
			}
		}
		// the nav's file fields as masters of file viewers.
		e.file_sources = [] // [{id, label, nav, cols, is_pk}, ...]
		for (let field of all_fields)
			if (field.is_file)
				e.file_sources.push({
					id: e.id+' '+field.name, label: e.label, nav: e,
					cols: field.name, is_pk: false,
				})
		// field labels only when ambiguous.
		if (e.file_sources.length > 1)
			for (let source of e.file_sources)
				source.label = e.label+': '+all_fields_map[source.cols].label

		group_field = ui.create_field({
			name: '$group', label: 'Group', w: 12,
			is_group_field: true, readonly: true, nosave: true,
			movable: false, groupable: false, sortable: false,
		}, e.id)
		group_field.fi = e.all_fields.length // field index
		group_field.filter_field = create_filter_field(group_field)

		rowset_fields = e.all_fields.slice()
		rowset_cols = (rs.cols != null ? words(rs.cols)
			: rowset_fields.filter(field => !field.hidden)
				.map(field => field.name)).join(' ')
		rowset_tree_col = rs.tree_col
		e.all_fields.push(group_field)
		e.all_fields_map[group_field.name] = group_field

		e.rowset_can_add_rows    = rs.can_add_rows    != false
		e.rowset_can_remove_rows = rs.can_remove_rows != false
		e.rowset_can_change_rows = rs.can_change_rows != false
		e.can_load_changed_rows  = rs.can_load_changed_rows ?? false
		txn_id = rs.txn_id ?? null
		e.actions = rs.actions ?? []
		e.build_card = rs.build_card ?? null
		e.card_h = rs.card_h ?? null

		e.mask_word_n = (e.all_fields.length + 31) >>> 5
		all_fields_mask = fields_mask(e.all_fields)
		e.last_focused_fi = null

		e.cols = e.loaded ? saved_opt('cols') : null
		if (e.cols != null) {
			e.cols = words(e.cols).filter(col => {
				let field = all_fields_map[col]
				return field && !field.internal && field != group_field
			}).join(' ') || null
		}
		e.order_by = e.loaded ? saved_opt('order_by') : null
		e.can_be_tree = can_be_tree
		if (e.loaded && e.can_filter())
			for (let field of all_fields) {
			// filter text saved by the user, or undefined
			let saved_filter = ui.saved_state[e.id+'.col_filters']?.[field.name]
			if (saved_filter !== undefined)
					field.filter = saved_filter
			}
		e.start_expanded    = rs.start_expanded    ?? false
		e.keep_empty_groups = rs.keep_empty_groups ?? false
		let group_by = e.loaded ? saved_opt('group_by', rs.group_by) : null
		let group_levels = group_by ? parse_group_by(group_by) : []
		e.group_by = group_levels.length ? group_by : null
		e.group_cols = group_levels.flat()
		toggled_group_paths.clear()
		let aggs = e.loaded ? saved_opt('aggs') : null
		e.agg_cols = aggs ? parse_aggs(aggs) : []
		e.aggs = e.agg_cols.length ? aggs : null

		// abort/clear any current request.
		if (active_req) {
			cancel_request(true)
			want_save = false
			want_reload = false
			want_changes = false
		}
		end_save()

		load_rows(src_col_vals, null, null)
		return true
	}

	// load rows from src_col_vals and re-apply filters, order_by, group_by,
	// cols, flat mode, edit state, collapsed and children loaded flags.
	// resets focus, selection, quicksearch.
	function load_rows(src_col_vals, edit_state, old_rows) {
		e.exit_edit()
		e.ready = false
		e.row_n = src_col_vals[0].length
		// capacity of ri-indexed arrays: the replay adds at most one row per
		// recorded row, +1 for 1 free insert.
		cap = e.row_n + (edit_state ? edit_state.rows.length : 0) + 1
		e.col_vals = rowset_fields.map(field =>
			field.col_storage.load_col(src_col_vals[field.fi], cap))
		e.col_vals[group_field.fi] = new Array(e.row_n).fill(null)

		e.row_flags        = new Uint16Array(cap)
		e.parent_ri        = new Uint32Array(cap).fill(NONE)
		first_child_ri     = new Uint32Array(cap)
		next_sibling_ri    = new Uint32Array(cap)
		e.depth            = new Uint16Array(cap)
		e.desc_count       = new Uint32Array(cap)
		e.tree_i           = new Uint32Array(cap)
		tree_ris_buf       = new Uint32Array(cap)
		e.visible_i        = new Uint32Array(cap)
		e.visible_ris      = new Uint32Array(cap)
		prev_visible_ris   = new Uint32Array(cap)
		e.visible_n = 0

		// include every row before applying a filter.
		e.row_flags.fill(ROW_PASS)

		// Stage 1: init base_ris and sorted_ris.
		e.base_ris = new Uint32Array(e.row_n)
		for (let ri = 0; ri < e.row_n; ri++)
			e.base_ris[ri] = ri
		// Use pos order as stored order when pos_col is set.
		if (e.pos_field)
			e.base_ris = radix_sort(e.col_vals, e.base_ris, e.row_n,
				[{field: e.pos_field, desc: false}])

		e.sorted_ris = e.base_ris

		indexes = map()

		e.sel_mask = new Uint32Array(cap * e.mask_word_n)
		has_sel_bits = false
		set_focus(null, null)
		e.quicksearch_text = ''
		set_rect(null, null, null, null) // no selection rectangle

		e.modified_mask = new Uint32Array(cap * e.mask_word_n)
		e.unset_mask = new Uint32Array(cap * e.mask_word_n)
		e.modified_n = 0
		e.input_vals = []
		e.cell_errors = []
		e.row_errors = []

		slot_n = e.row_n
		free_ris = []
		has_failed_save = false // the replay settled a failed save
		e.needs_reload = false

		e.is_grouped = false
		e.group_ris = new Uint32Array(0)
		group_fis = new Set()

		if (edit_state)
			replay_edit_state(edit_state)

		if (e.can_be_tree)
			set_tree_parents()
		// put rows moved by pending parent_id or pos edits back in their
		// places. grouping below sets the parents of grouped rows again.
		if (edit_state) {
			let edited_parent_ris = [] // rows with parent_id edits
			let parent_fi = e.parent_field?.fi
			if (e.can_be_tree && e.input_vals[parent_fi])
				for (let i = 0; i < e.row_n; i++)
					if (cell_bit(e.modified_mask, e.base_ris[i], parent_fi))
						edited_parent_ris.push(e.base_ris[i])
			if (edited_parent_ris.length || e.pos_field)
				update_row_places(edited_parent_ris)
		}
		// rows the nav has not seen before start collapsed, unless
		// start_expanded, and always when their children are not loaded.
		// Recorded rows get their recorded flags back.
		if (e.can_be_tree) {
			for (let i = 0; i < e.row_n; i++) {
				let ri = e.base_ris[i]
				let p = e.parent_ri[ri]
				if (!e.start_expanded && p != NONE)
					e.row_flags[p] |= ROW_COLLAPSED
				if (has_unloaded_children(ri))
					e.row_flags[ri] |= ROW_COLLAPSED
			}
			if (old_rows)
				restore_tree_flags(old_rows)
		}
		sort_ris(e.order_by)
		update_row_filter()
		update_pass()
		if (e.group_by)
			add_groups(parse_group_by(e.group_by))
		update_visible_fields()
		update_is_tree()

		// Rebuild the tree before expanding ancestors: update_tree_ris()
		// clears circular parent links. Expand the collapsed ancestors of
		// modified rows, because the nav never hides an edited cell.
		update_tree_ris()
		if (e.is_tree && e.modified_n)
			for (let i = 0; i < e.row_n; i++) {
				let ri = e.base_ris[i]
				if (is_row_modified(ri))
					for (let p = e.parent_ri[ri]; p != NONE; p = e.parent_ri[p])
						e.row_flags[p] &= ~ROW_COLLAPSED
			}
		update_pass_desc()
		update_visible_ris()
		e.rows_change_no = ++rows_change_counter
		finish_load()
	}

	if (e.rowset_name && !is_server_rowset) {
		let is_accepted = e.load(ui.rowsets[e.rowset_name])
		assert(is_accepted, e.id, ': invalid rowset')
	} else if (is_server_rowset) {
		// Start with no rows until the first load.
		e.load({fields: [{name: 'id', hidden: true, not_null: true}], pk: 'id',
			rows: [],
			can_add_rows: false,
			can_remove_rows: false,
			can_change_rows: false,
		})
		listen_rowset_events()
		rowset_listeners[e.rowset_name] ??= new Set()
		rowset_listeners[e.rowset_name].add(load_changed_rows)
		reload_with_params(true)
	}

	if (can_be_master) {
		rowset_navs[e.rowset_name] ??= []
		rowset_navs[e.rowset_name].push(e)
		// details built earlier in the pass: bind them.
		ui.rebuild('nav_added')
	}

	return e
}

//// LOOKUP_INPUT ------------------------------------------------------------

function lookup_input_update(id, s) {
	s.interaction_value = undefined
	let interaction_value
	let field = s.field
	let ln = s.lookup_nav
	let disabled = s.readonly || !can_pick_lookup_val(field, ln)

	let clear = !disabled && !field.not_null && ui.clicked(id+'.clear')
	ui.dropdown_update(id, s, disabled, clear)

	if (clear) {
		ui.set_interaction_value(id, s, null)
		return
	}

	if (s.closed && !s.picked) {
		interaction_value = s.revert_value
	} else if (!disabled) {
		let ln_ri = ui.interaction_value(id+'.picker')
		if (ln_ri !== undefined)
			interaction_value = ln_ri != null
				? ln.cell_input_val(ln_ri, lookup_val_field(field, ln).fi) : null
	}

	if (!disabled && !field.not_null && ui.focused(id)
		&& ui.keydown('delete'))
		interaction_value = null

	// select with the arrow keys when dropdown is closed.
	if (!disabled && !s.open && ui.focused(id)) {
		let d =
			ui.keydown('arrowup'  ) && -1 ||
			ui.keydown('arrowdown') &&  1
			|| 0
		if (d) {
			let val_field = lookup_val_field(field, ln)
			let value = s.input_value
			let ln_ri0 = value != null ? ln.lookup(val_field.name, [value]) : null
			let [ln_ri1] = ln.first_focusable_cell(ln_ri0, null, d, 0)
			interaction_value = ln_ri1 != null
				? ln.cell_input_val(ln_ri1, val_field.fi) : null
		}
	}

	ui.set_interaction_value(id, s, interaction_value)
}

function free_lookup_input(s) {
	s.lookup_nav.unref()
}

// the lookup input of an is_values field: a checklist of the ids of the
// lookup nav's rows.
function lookup_values_input(id, s, value, field, fr, align, valign, no_box,
	readonly, want_open) {
	let ln = s.lookup_nav
	if (s.lookup_ids_change_no != ln.rows_change_no) {
		s.lookup_ids_change_no = ln.rows_change_no // of lookup_ids
		s.lookup_ids = [] // the ids of the visible rows of ln
		let val_field = lookup_val_field(field, ln)
		if (val_field)
			for (let i = 0; i < ln.visible_n; i++)
				s.lookup_ids.push(ln.cell_input_val(ln.visible_ris[i], val_field.fi))
	}
	readonly = readonly || !can_pick_lookup_val(field, ln)
	return ui.list_dropdown(id, s.lookup_ids, value, field, fr, align, valign,
		null, null, no_box, readonly, want_open)
}

ui.lookup_input = function(id, value, field, fr, align, valign, no_box,
	readonly, want_open) {
	let picker_id = id+'.picker'
	let s = ui.state(id)
	field ??= ui.input_field(id)
	if (!s.lookup_nav) {
		s.lookup_nav = lookup_nav(field.lookup_rowset_name)
		s.lookup_nav.ref()
		ui.on_free(id, free_lookup_input)
	}
	readonly ??= field.readonly
	if (field.is_values)
		return lookup_values_input(id, s, value, field, fr, align, valign, no_box,
			readonly, want_open)
	s.readonly = readonly
	s = ui.state(id, lookup_input_update)
	let ln = s.lookup_nav

	let disabled = readonly || !can_pick_lookup_val(field, ln)

	ui.focusable(id)
	let focused = ui.focused(id)
	let state = disabled
		? (focused ? 'readonly focused' : 'readonly')
		: (focused ? 'focused' : null)
	ui.default_min_w(ui.em(ui.input_min_w_em))
	let open = ui.dropdown(id, null, want_open && !disabled, fr, align, valign,
		no_box, state)
	if (!open && ui.focus_inside(picker_id))
		ui.focus(id)

	value = ui.set_value(id, s, value, field)
	if (ui.dropdown_opened(id))
		s.revert_value = s.input_value

	let val_field = lookup_val_field(field, ln)
	let name_field = lookup_name_field(field, ln)
	let ln_ri = ln.ready && value != null && val_field && name_field
		? ln.lookup(val_field.name, [value]) : null
	let text
	if (!ln.ready) {
		text = S('loading', 'loading...')
	} else if (value == null) {
		text = null
	} else if (ln_ri != null) {
		let name_v = ln.cell_input_val(ln_ri, name_field.fi)
		text = name_v == null ? null : name_field.to_text(name_v)
	} else {
		text = field.to_text(value)
	}

	if (text != null && ui.focused(id) && ui.keydown('ctrl c'))
		copy_to_clipboard(text)

	let clear_id = !disabled && !field.not_null && s.input_value != null
		? id+'.clear' : null
		ui.draw_value_row(text, null, s.pad_r, ui.em(1), null, 'l',
			null, clear_id, open, 'text', state)

	ui.dropdown_picker(id, 'b', null, ui.sp05())

		if (open) {
			ui.grid(picker_id, {nav: ln, value: ln_ri,
				max_w: ui.popup_max_w(), max_h: ui.em(12), resizable: true},
				0, 's', 's')
		}

	ui.end_dropdown(id)

	return ui.value(id)
}

}())
