CANVAS-UI INVARIANTS
==============================================================================

Read this before analysing or changing canvas-ui code. These are the rules a
fix has to keep. Do not re-derive them from the code you happen to be
reading: code under a bug looks like a rule.

The frame and the mechanism come from www/ui.js. The ownership rules are
Cosmin's.


THE FRAME
------------------------------------------------------------------------------

One frame, in order:

1. Hit phase, over the records the previous frame left: hit testing, pointer
	capture, focus on click, focus on tab, the default button's click.

2. Build pass: ui.main() runs all the widget code. Widget updates run here,
	and widgets add their commands.

3. Layout over those commands, then focusables are registered. If the focus
	changed during the build, the whole pass runs again, at most once.

4. The state of every id that no code touched during the pass is freed, and
	the free callback of each one runs.

5. Draw, then the DOM focus and the DOM selection are set to what the frame
	decided.

6. Pointer and key state are cleared and the build number is raised.

Between frames the browser runs its own handlers -- input, selectionchange,
focus, blur. They write widget state directly and ask for a frame.


WIDGET STATE AND UPDATES
------------------------------------------------------------------------------

ui.state(id) returns the state object for that id, creating it if needed, and
keeps it alive for this frame. ui.state(id, fn) also registers an update.

An update runs once per build pass, except in the pass that creates the
state, because nothing can have happened to the widget yet. In every other
pass, whoever touches that id's state first runs it, whether that is the
widget itself or some other code. So the update always reads what the
widget's last build stored.

That is the mechanism for reading a widget before it builds itself. A widget
that appears later in the frame is readable earlier through its update.

On the frame a widget first appears, no state object exists for its id and
its update is not registered yet, so ui.state_of(id) returns nothing and
runs nothing. That is the right answer. The hit phase ran over the previous
frame's records, which do not include the widget, and the browser has no
element of it to write into, so nothing can have happened to it yet: it has
no edge and no input value to report.

A saved-value model exists independently of its input. The app declares it
once with ui.saved_value_def(id, default, field), for a static id. The model
owns the field, validator, validation output and accepted value. On loading,
the model validates the stored value, or the default when nothing is stored.
It returns undefined for an invalid loaded value and leaves storage untouched.
ui.saved_value(id) reads the accepted value even when no input exists.

An input binds automatically to the model declared under its id. It uses the
model's field and keeps its own value and validation output. On each user
edit, the model validates the attempted value. It accepts and saves only valid
values. ui.set_saved_value(id, value) uses the same validation and saving
operation. ui.saved_value_validation(id) returns the model's validation
output for the latest attempted write or load. After a rejected write, the
model preserves its accepted value. The input preserves an invalid edit even
when app code changes the model's accepted value.

State survives between frames only while some code touches its id every
frame.


READING ANOTHER WIDGET'S STATE
------------------------------------------------------------------------------

Reading another widget's state is intended. That is what the update is for.

Always read through ui.state_of(id, key). Reading the state map directly
skips the update, so what comes back can be a frame old. A few places inside
ui.js do it on purpose, each because it must not run an update there. No
code outside ui.js may do it, ever, for any reason.

A widget's state fields are public but read-only: any code may read them,
only the widget itself writes them. The one exception is a parent seeding a
child, below.


WHO MAY CALL ui.state()
------------------------------------------------------------------------------

ui.state(id) does three things: it creates the state object if there is
none, it keeps the id alive for this frame, and it runs the update. Only the
widget that owns id calls it, from its build function and from its update.
All other code reads with ui.state_of(id, key), which creates nothing and
keeps nothing alive.

Two exceptions.

A parent may write a field of a child it is about to build in the same pass,
to seed the child before it builds: the scroll position of a picker the code
is about to open, the text of a box the user is about to edit, the item
labels of a list. The parent writes only on the frame the child first
appears, under the same condition that builds the child. Storing the
parent's own data on a child's state between frames is not this exception.

An id with no widget behind it is a shared namespace, and any code that
knows the id may call ui.state() on it. The toolboxes container's id is one.
An id is a shared namespace only while no code registers an update on it.


EDGES
------------------------------------------------------------------------------

An edge is what a widget reports about itself for one build pass: opened,
closed, picked. The widget keeps it in a field on its own state and clears it
at the top of its own update. So every reader in that pass gets the same
answer in any order, no reader takes it away from the next one, and every
later pass reads false.

Read an edge through the accessor -- ui.dropdown_open(id),
ui.dropdown_opened(id), ui.dropdown_closed(id), ui.dropdown_picked(id) --
which goes through ui.state_of and runs the owner's update first. The list,
the calendar and a grid built as a picker write picked the same way, so
ui.dropdown_picked reads a pick from any of them.

Whatever a reader makes of an edge, it stores in the pass it reads it. A
later pass reads false, so nothing may re-derive an answer from the edge in
the second pass of a rebuilt frame.

An edge decided before the build begins -- in the hit phase or in a DOM
handler -- cannot be cleared at the top of an update, because the clear would
wipe it before any reader runs. The frame clears those with the pointer and
key state at the end of the pass. The click that Enter or Escape sends to a
focus group's default button is one of them.

A widget that wants something from another widget calls it, such as
ui.set_dropdown_open(id, true). A widget that wants to know something reads
the other's state through an accessor. Reading runs the other's update first,
so the answer is current, no pass is repeated, and the order in which the two
are touched changes nothing.

That holds for an edge and for what the user did to a widget, because the
frame fixes both before the build starts. It does not hold for a value the
caller has not supplied yet: see THE INPUT CONTRACT.

One thing no reader can get this way: a decision another widget makes later
in the same pass, since that code has not run yet. Read the id of the widget
that decides the edge, not the id of the widget the edge is about.


VALUES IN AND OUT
------------------------------------------------------------------------------

A widget does not own its value. The caller passes the value in and takes
back what the widget returns. What the widget holds right now, any code reads
through ui.value(id).

One state object holds one value, so a widget that owns both a value of its
own and an editable box builds the box under a sub-id. ui.date_input does
that: one id carries the date and a sub-id carries the box.

The caller is always at least one frame behind for anything the browser
delivers between frames.


THE INPUT CONTRACT
------------------------------------------------------------------------------

An input is a widget that takes a value from the caller and returns one:
text, input, toggle, checkbox, slider, num_slider, radio_group, radio_list,
date_input, color_input.

tabs is not an input: its selected tab is view state, not a value the caller
publishes through ui.value(id) or ui.interaction_value(id).

sat_lum_square, hue_bar, list, list_dropdown, calendar and color_picker behave
the same way and publish the same way, so ui.value(id) and
ui.interaction_value(id) answer for them too. They are not inputs only in the
sense that a caller is not expected to reach for them by id: the widget that
builds one takes its return value. calendar is date_input's own picker the
same way color_picker is color_input's: date_input normalizes the value to a
day number or null before it ever reaches calendar, so calendar itself never
has to accept or preserve a value it cannot interpret.

A caller that passes undefined gets the input's own value back: the input
keeps what it holds, which starts as null.

null is a value -- database null, no value at all. Every input accepts null
and returns it, and the user clears an input to null with the Delete key
wherever clearing makes sense. An empty text box holds null: the empty
string is never a value, so a box the user has emptied reads the same as a
box that was given nothing. Drawing null differently is not done yet,
except in a slider: with no value it draws its thumb in the middle.

An input ignores the caller's value on any frame in which the user
interacted with it, and takes the caller's value on every other frame; an
input bound to a saved-value model takes its accepted value, except while
preserving an invalid edit (see WIDGET STATE).
With field.keep_valid, an input also preserves an invalid edit when the caller
passes its last valid value back. A different caller value replaces the edit.
It returns what it holds while valid. While invalid, it returns undefined, or
its last valid value with field.keep_valid. With no previous valid value, it
returns undefined. ui.value(id) answers the same on every call.

The user interacted when the widget itself read an input event addressed to
it -- a click, a drag, a key -- or when the browser wrote into it between
frames. A gesture that leaves the value where it was still counts: dragging
a slider already at its maximum keeps the caller out for that frame, so the
pointer does not lose the thumb.

A widget decides that for itself. A widget built out of others asks each child
instead of deciding on the child's behalf: ui.interaction_value(id) gives what
the user made of that widget this pass, or nothing when the user did nothing
to it. The widget takes the value from whichever child reports one, and then
reports an interaction of its own, so the answer cascades outward to its own
caller.

The cascade runs the other way too. A widget built out of others passes each
child the child's own value back, unchanged, unless the widget's value
changed from somewhere other than that child -- then it passes its own
value, converted into what that child holds. So the box the user is typing
in keeps the characters the user typed and the slider the user is dragging
keeps the number the user dragged to, while the same widget's other children
take the new value. A child with no value yet takes the widget's value as
well.

So a caller cannot correct a value while the user is acting on it. A
validation, a clamp, or a value arriving from elsewhere takes effect on the
first frame after the user stops.

A valid value the caller passes comes back unchanged; an invalid one comes
back as undefined. An input does not clamp, round or otherwise normalize it:
a slider value outside its range draws the thumb pinned at one end and
returns the value it was given. An input normalizes only where showing the
value as given would leave it unusable -- a list index with no row to point
at is one of those.

Where an input normalizes, it changes only what it draws and what it uses to
start the next interaction -- never what it stores as the value or returns
from ui.value(id). A list with an out-of-range index highlights no row and
clamps arrow-key movement from that index, but keeps returning the caller's
index unchanged until the user picks a row.

An input accepts and displays a value it cannot interpret, and keeps it: text
that does not parse stays in the box as the user typed it, and
ui.interaction_value(id) gives it on the frame the user typed it. The input
returns undefined for it, or its last valid value with field.keep_valid, and
ui.value(id) answers the same. Nothing discards what the user is in the middle
of writing and nothing corrects it. A nav stores invalid cell edits. A
saved-value model accepts only valid writes.

Reading an input before it builds gives what the user has done to it so far.
That is the answer a reader wants, and the only one that does not change
with read order. It does not give a value the caller supplies later in the
pass.


CANCELLING A PICKER
------------------------------------------------------------------------------

Every input keeps the last value its caller supplied that the input did not
produce itself. That is the value to go back to, and two things use it: a
picker that closes without a pick, and Escape in a box the user has been
typing in. So cancelling gives back the caller's latest value, not the one
from before the caller last spoke.

An input moves that value forward when the user commits -- so Escape after a
commit does not undo the commit. Picking from a dropdown and confirming is a
commit. Typing in a box is not: nothing in a box says "done", so its value
to go back to never moves on its own and Escape undoes everything since the
caller last spoke. Whatever ends an edit around it -- a grid's exit_edit, a
form's blur -- is what commits there.

An input whose picker is a dropdown takes that value back when the dropdown
closes without a pick. It moves it forward on the frame the dropdown opens
rather than on the frame the user commits: by then the committed value is
already the input's own value, whereas on the commit frame it still lives in
the picker, in a different place for each input. The
dropdown supplies the four moments -- opened, closed, picked, canceled -- and
holds no value, because the value's owner is the input. In date_input the
dropdown's own id carries no value at all, so it could not hold one.

A multi-select input takes that value back only when the user cancels, with
Escape or the cancel button. Every change in its picker is a toggle the user
chose, so when the dropdown closes any other way, the input keeps the
toggles.

While the picker is up, the input reports what the user has moved to, not
what it held when the picker opened, so a caller reading the input follows
the user through the list.


PARSING WHAT THE USER TYPED
------------------------------------------------------------------------------

A widget that parses a box's text into a value never formats that value back
into the same box. Formatting drops what the user chose -- the spelling, and
any precision the text does not carry -- so the code would store a rounded
value and respell the box under the caret.

A box is a child like any other, so it takes back its own text unless the
value changed from a different input -- see THE INPUT CONTRACT. What is
particular to a box is that the widget formats the value when it writes one.

A box therefore keeps the characters the user typed until another input
changes the value. "10, 50, 50" stays spelled that way after the caret leaves
it; nothing respells it.

Do not look for cases where the round trip is safe.


ONE OWNER
------------------------------------------------------------------------------

Every piece of state has exactly one owner. Two writers is a bug in the
second writer, not a case to accommodate. Finding one means reporting it, not
designing around it.

While an edit is open in a grid cell, the text in the input box is what the
user is working on, and the cell's value comes from parsing that text.
Nothing spells the value back into the box. Comparing a value against text to
decide what the user meant is what the decimals bug was.


TEXT INPUTS AND THE DOM
------------------------------------------------------------------------------

An editable text widget owns a real DOM input element placed over the canvas.
The browser writes what the user types into the widget's state between
frames. Freeing the widget's state removes the element.

ui.value(id) is the text that widget holds right now.


NAV
------------------------------------------------------------------------------

Order. The nav uses custom order (pos_col) only while no sort and no filter
are set. With a sort or a filter it uses sorted order, where hidden rows are
fine. A param filter is not a filter here: it scopes the rows, as a server
param does.

While grouped, the nav moves data rows only into groups of the last level.
When a row changes group, the target group's keys are written into the
row's grouping cells as edits. Ranged keys are never written, so the nav
refuses a move that changes a ranged key. With ev.input, the nav refuses a
change of group when one of the written grouping fields is readonly. The
nav groups by the edited keys, so a moved row is kept in its new group when
regrouped. When its grouping cell is reverted, the row is regrouped back
into its old group.

For flat server navs without pos_col, can_actually_move_rows() disables
movement. The server saves row order through pos_col. Client navs can
save array order.

For tree drop targets, row_can_have_children() rejects rows marked for
deletion, rows with no loaded id, and rows with can_have_children false.
The grid chooses allowed destinations through
state.can_drop(insert_ri, parent_row). The helper checks the drop range,
can_change_parent, and parent eligibility when changing parent. For a
same-parent move, it requires client array order or pos_col. The helper
does not repeat drag-start permission checks. The nav assumes an allowed
destination at completion. The helper also rejects parent changes when
the parent column is readonly. Same-parent reordering remains available.

start_move_selected_rows() reads the actual selected rows. It moves a
consecutive sequence of siblings with their subtrees and refuses gaps
containing unselected siblings or selections spanning unrelated parents.
Selected descendants move with their selected ancestor. Before detaching
the visible move range, it calls focus_cell() with select: 'set' to expand
the actual selection and keep focus unchanged. On refusal, it returns no
state and leaves the arrays unchanged. The up/down helpers finish only a
move that started.

In flat mode, child_rows and all_rows are initially the same array. The nav
copies all_rows into child_rows for the first sort. It reuses that copy for
explicit sorts and pos_col ordering, and rebuilds visible rows from it.
The nav sorts child_rows and keeps all_rows in stored order. On clearing
the sort, it restores stored order into the copy before pos_col ordering.

On a flat move in custom order, the nav commits the full display order as
stored order. With separate arrays, it moves child_rows and copies it into
all_rows. With one array, it moves all_rows directly.

On a same-parent tree move, the nav moves the selected sibling records in
that parent's complete child array, or in the root array for root records,
before copying stored order and numbering positions. The nav moves each
record together with its subtree, including collapsed children.

When changing parent in an unsorted tree, the nav reparents the selected
sibling rows and keeps their descendants attached to them. It inserts
them at the chosen position in the new parent's complete child array
before numbering positions or rebuilding client stored order.

When reparenting into a collapsed parent, the nav keeps the parent
collapsed and leaves the moved rows out of visible rows. It clears their
visible indices and clears hidden focus and selection through
focus_cell(). Expanded destinations show the moved rows.

When rebuilding the tree, the nav uses current input parent values,
with loaded values for unmodified cells, so unsaved parent changes are
preserved.

In nav2, after walking a tree, the nav checks whether it reached every data
row. On a cycle, it warns, clears parent links, disables tree capability
and displays all rows flat. It does this on initial tree load and when
entering tree view after a flat load. In flat view, the nav does not walk
the hierarchy or check for cycles.

In nav2, the nav gives values in array columns the same sort rank when the
field's compare_vals function considers them equal. It uses later sort
columns to order those rows and preserves row order when all requested keys
are equal. The nav uses the same comparator equality for lookup comparisons
and for sort ranks.

Positions. With pos_col and no explicit sort or grouping, the nav numbers
complete sibling lists from 1. It includes records hidden by filtering or
collapse. UI inserts and physical removals renumber every sibling list;
moves renumber the old and new parents' lists. The nav does not renumber
existing positions while explicitly sorted or grouped.

Keys. There is no nullable pk. The server keeps pks immutable and marks pk
fields readonly; the client does not enforce that. A new row with no key
yet is a valid row. In ui_nav.js, the nav checks pk uniqueness when it
validates a row, only for new rows and rows the user edited, and skips the
check for a row with no key yet. e.lookup() by null returns the rows whose
value is null. In nav2, the nav does not check pk uniqueness. The server
refuses an insert with the pk of an existing row.

In nav2, load() requires a PK with at least one column, for both local
and server rowsets.

ui.nav2(id, opt) requires an ID and stores it as e.id. The nav includes its
ID in warnings and passes it to field creation.

In nav2, the nav checks field creation and structural column references
before replacing loaded state. On invalid configuration, it warns and
ignores the entire load. It preserves existing rows, edits, selection and
saving state. It rejects rowsets without fields, rowsets with missing or
duplicate field names, and rowsets with unknown referenced columns.
pos_col, id_col and parent_col each specify one column name. The nav resolves
each to one field. Only the PK accepts a list of columns.

ui.create_field(opt, nav_id) warns and returns null on invalid field
configuration. The caller can pass nav_id for warning messages.
Field types can define config_checks, a table of functions by option name.
Each function accepts the option value and returns whether it is valid.
Field creation checks the table and reports the nav ID, field name, option
name and invalid value. The client checks the options against its own
supported operations; the server enforces its schema constraints separately.
Numeric scale must be an integer from 1 to 1000000. Decimals must be an
integer from 0 to 6; magnitude_decimals must be an integer from 0 to 3.

In nav2, write_cell() replaces a new row's column value and clears the
cell's unset bit and pending edit. The nav reads the assigned value through
cell_input_val(), including an ID assigned during reservation. The nav still
counts the row as modified because it is new. For saved rows, write_cell()
stores an edit.

In nav2, validate_row() validates every current cell value of a new row,
including untouched and unset cells, except unset cells with
has_server_default. The nav skips all field validators for those cells,
including rules with check_null. The nav stores cell errors and preserves
the cell values and edit state during validation. The required validator
accepts null when has_server_default is true and rejects null and undefined
otherwise. For saved rows, validate_row() validates the edited cells and
clears the errors of the other cells. For every row, it clears the row
errors, so the next save sends a row that the server rejected again.

validator.validate(v, 'failed') formats result messages only when at least
one rule fails. It still parses and validates once and preserves result
statuses. In nav2, the nav requests this mode for cell validation and copies
results only for failed cells.

When selecting rules, the validator treats a missing applies() predicate
as true. When a rule defines applies(), the validator uses its result.

Each validator stores check status in its own result records. The validator
creates those records and resolves dependencies during creation. It checks
rules in dependency order and updates their records directly. It formats
messages in a separate pass only when the selected mode requests them.

Ops. A function's mode -- the operation it performs, such as insert or
upsert, delete or undelete -- is an explicit op, never inferred from another
option such as ev.input. insert_rows takes op: 'insert' (the default) or
'upsert'; it looks for an existing row by pk only for 'upsert', and the grid
passes 'insert'. remove_rows takes op: 'delete' (the default) or 'undelete'.

Policy. ev.input is not a mode: it marks a call that the user made. Policy
options (can_add_rows, can_remove_rows, can_change_rows, can_move_rows, a
row's readonly and no_remove, and the like) stop only those calls. App code
calls without ev.input, and policy options never stop it.

Parameters. A detail nav takes whichever values it needs from the focused
row of each master nav. When inserting a row, the detail nav fills the
row's parameter fields with the current parameter values.

The nav filters rows by parameter values like by any other filter, so it
keeps showing modified rows after the parameter values change. A server
nav loads only the rows matching the parameter values. reload_rowset() then
drops a saved row missing from the reply unless the row has edits and its
server values do not match the parameter values, because the reload did
not request that row.

Server consistency. The server keeps the tree consistent, with a foreign
key or without: it rejects removing a row that still has children, or it
removes them too. Keeping the tree consistent is not the client's job.

Focus and selection. focus_cell() owns focus and selection. All other code
changes them by calling focus_cell() with options that say what it wants,
never by writing the fields itself. Only visible rows and cols can be
focused or selected: a hidden focused row or a hidden selected row is a
bug. On a plain move, focus_cell() selects the focused cell and nothing
else. After a move and after an update from the server it keeps the
selection and drops only what is now hidden; after any other change to the
visible rows or cols it resets the selection to the focused cell. The code
that changes the visible rows chooses
which, through update_parts(). On Ctrl+A the grid keeps focus unchanged
and selects all rows.

focus_cell(true, true, 0, 0, {select: 'set', select_ri1, select_ri2})
replaces the selection with the given visible row range, keeping focus
unchanged. select_ri1 is inclusive and select_ri2 is exclusive. The nav
applies the existing selection restrictions. In row-select mode, it stores
true for each selected row. In cell-select mode, it stores a set of all
selectable visible fields for each selected row. It clears the previous
selection anchor.

In nav2, the nav frees each removed row slot once, after compacting stored
rows and indexes or while removing group rows. The nav clears the row's edits
and errors when freeing its slot. Before reusing a slot, the nav commits the
selection rectangle, clears the removed row's visible index, and calls
focus_cell(ri, fi, 'deselect_hidden').

In nav2, a data row is modified when it is new, marked for deletion, or has
an edited cell. The nav counts all such rows in modified_n. Only saving is
affected by no_save. When setting no_save, the nav preserves the row's
values, its modified bits, and modified_n.

For an explicit sort, the nav places modified data rows first in stored order
before rebuilding the tree and visible rows. The nav sorts unmodified data
rows by the requested order. When filtering, the nav marks every modified
data row as passing the filter. The nav includes no_save rows in both
operations.

revert_changes() drops new rows, unmarks deleted rows, and reverts edited
cells, including on no_save rows. It marks a new row of the pending save
batch for deletion instead of dropping it. The nav clears the edits
before discarding the input_vals and cell_errors arrays, and discards them
only when no modified row remains.

In nav2, the nav allows grouping from tree view and restores tree view when
ungrouping the last column. The nav preserves the flat option while grouped.
The nav refuses enabling or changing grouping with pending changes in a
tree-capable nav, including in flat view. For an ordinary flat nav, it
refuses grouping with edited grouping columns. The nav always allows
ungrouping.

In nav2, calendar range grouping uses column[/offset]/unit/frequency,
with day, week, month or year as the unit. Frequency and offset are
measured in that calendar unit. The nav calculates continuous interval
boundaries from January 1970 plus the offset, in UTC for date fields and in
local time for other time fields. It does not restart monthly intervals each
January. Weeks start on the first day of the week of the app's country.
Group keys are timestamps at the start of the intervals.
For example, date/1/month/3
groups February-April, May-July, August-October and November-January.

In nav2, numeric range grouping uses column[/offset]/frequency. Offset and
frequency are measured in the column's units. The nav calculates interval
boundaries from offset plus multiples of frequency and uses interval starts
as group keys. For amount/5/10, the nav groups value 17 under key 15.

In nav2, lookup indexes use column storage, not pending edited values. When
inserting rows, the nav initializes their positions before adding them to
indexes and preserves existing cached indexes. When moving or renumbering
an already inserted new row, the nav invalidates cached indexes using the
written column. It rebuilds each invalidated index on its next use. It
preserves indexes using only other columns.

Deleting. If any selected row is marked for deletion, Shift+Delete undeletes
the marked rows in the selection. Otherwise, Shift+Delete deletes the selected
rows. The grid deletes rows without asking for confirmation.
can_remove_row() decides for the user only; code that drives the nav
is not checked.

A record can be removed only if every record under it can be. When the user
may not remove a record, the nav keeps that record's ancestors too.
remove_rows with op 'undelete' unmarks only marked records, and their
marked parents too, so that no kept record is left under a deleted parent.
The nav drops a deleted new row outright, since the server has nothing to
delete. A new row of the pending save batch is the exception: the server
may be inserting it, so the nav marks it for deletion. After a failed save,
the next save fetches first and drops the marked new rows that the server
doesn't have. The nav sends deletes to the server
children first.

Group rows are not records. Deleting a group row means deleting the rows
grouped under it: the nav never marks, queues or drops the group row
itself, and removes a group row once no rows are left in it.

Inserting. The nav refuses to insert a row for the user under a parent
marked for deletion. When inserting into a sorted grid, the nav keeps the
new row at the insertion position. Without an explicit sort, it inserts
before the same existing row in stored order and in full sibling order.
While explicitly sorted, UI inserts append in stored order under the same
parent.
With pos_col, the nav initializes their positions after all existing
siblings, including hidden records. It preserves the chosen insertion
point in full displayed sibling order and in visible rows.

Editing. The nav owns the edit state: whether the focused cell is being
edited, the text selection to start with, and whether to open the editor's
dropdown. The grid owns the editor widget. Each frame the grid compares the
nav's edit state with the editor it built: it removes the editor of an edit
that ended and focuses the editor of an edit that started. In row-select
mode the nav keeps no focused field, so
the user cannot edit.

The nav ends the edit before any operation that changes rows, fields or
values: sort, filter, collapse, flat view, grouping, insert, remove,
undelete, move, revert, set null and load. focus_cell() ends it when
the focus moves to another cell. Ending the edit commits it. Escape ends
the edit when exit_edit_on_escape is enabled. Outside inline editing,
Ctrl+Z reverts the selected cells.

Focus changes do not end edits. Stage 5 and the nav's own operations
write focus and selection through set_focus(), which also reports focus
changes by raising focus_change_no. Each grid and board keeps the number
it last handled. On a new one, the grid queues a scroll request for the
current focus during build and requests a rebuild, and the kanban board
scrolls the focused card into view in its update.

Saving is manual: the app or the UI calls save(). The nav validates the
row on every cell edit, so a new row shows its missing required values
after the first edit.

The nav never hides an edited cell. Filters keep modified rows, sorting puts
them first, and set_collapsed() leaves a row expanded while a modified row is
in its subtree. Hiding a column with edits is refused. reload_rowset() still
drops a saved row that the server no longer has, edits included.

reload_rowset() ends the edit. It expands the collapsed ancestors of every
modified row.


WHEN A FIX DOESN'T FIT
------------------------------------------------------------------------------

If a fix seems to need reaching past one of these rules, stop and say which
rule it wants to break and why. Do not add state, a flag, an accessor or a
callback to keep a broken shape working.


NOT SETTLED
------------------------------------------------------------------------------

Cosmin decides these; do not fill them in by reading code.

- Input arrives in order and the code reads it out of order. ui.key_events
	keeps every key down and up of the frame in arrival order, but widgets
	ask ui.keydown(key), which reads a set, and the characters you type into
	an editable text reach the widget's state through the browser's input
	event instead of that list. So the grid cannot tell that a character
	came before the Enter that ends the edit, and it takes the box's text
	early to put them back in order by hand. A queue that holds key events
	and text changes together, consumed in order, would settle it.
	For now, we'll just assume that frames can't render slower than typing.

- A parent seeds a child's state with ui.state(). That also keeps the id
	alive, that's ok, but prefer to pass the value into the child's build.
