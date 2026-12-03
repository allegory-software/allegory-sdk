
-- Construction Project Management Application Module.
--	Written by Cosmin Apreutesei. Public Domain.

db_schema:import(function()

	category'Project Management'

	tables.company = { icon'building', label'Companies',
		company      , idpk,
		name         , name, not_null, uk,
		address      , address,
		registration , name,
		phone        , phone,
		email        , email,
		website      , url,
		note         , note,
	}

	tables.contact = { icon'user', label'Contacts',
		contact   , idpk,
		name      , name, not_null, uk,
		phone     , phone,
		email     , email,
		position  , name, icon'briefcase',
		company   , id, fk,
		note      , note,
	}

	tables.project = { icon'briefcase', label'Projects',
		project    , idpk,
		name       , name, not_null, uk,
		client     , id, child_fk(company),
		note       , note,
	}

	tables.lot = { icon'home', label'Lots',
		lot     , idpk,
		project , id, not_null, child_fk,
		name    , name, not_null,
		note    , note,
		plan    , id, weak_fk, --agreed plan
	}

	tables.plan = { icon'map', label'Plans', internal,
		plan    , idpk,
		lot     , id, not_null, fk,
		user    , id, not_null, fk, server_default(function()
			return user()
		end), --owner
		name    , name,
		public  , bool0, icon'world',
		locked  , bool0, icon'lock',
		data    , json, not_null, internal,
			server_default'\'{"floors":[{"points":[],"lines":[]}]}\'',
		mtime   , mtime,
	}

	tables.model = { icon'map', label'3D Models', internal,
		model   , idpk,
		user    , id, not_null, fk, server_default(function()
			return user()
		end), --owner
		name    , name,
		public  , bool0, icon'world',
		locked  , bool0, icon'lock',
		data    , json, internal,
		mtime   , mtime,
	}

	types.unit = {str, w = 2, icon = 'ruler', maxlen = 16}

	tables.unit = { icon'ruler', label'Units',
		unit, unit, pk, name_col,
		note, note,
	}

	tables.measure = { icon'ruler', label'Measures',
		measure , idpk,
		name    , name, not_null, uk,
		unit    , unit, not_null, fk,
		note    , note,
	}

	tables.item = { icon'package', label'Items',
		item      , idpk,
		name      , name, not_null,
		code      , name, icon'code',
		type      ,
			enum'labor material service equipment other assembly',
			icon'category', {
				enum_icons = {
					labor = 'shovel', material = 'box', service = 'briefcase',
					equipment = 'crane', assembly = 'hierarchy-2', other = 'dots',
				},
			},
		'category', name, aka'phase',
		unit      , unit, fk,
		unit_cost , money,
		currency  , currency, fk, client_default'RON', server_default"'RON'",
		project   , id, fk, --custom item per project
		note      , note,
	}

	tables.item_part = { icon'components', label'Item Parts',
		item    , id, not_null, child_fk,
		part    , id, not_null, fk(item),
		measure , id, fk, --null: qty is per unit of item
		qty     , qty, not_null, --per unit of measure or of item, in part.unit
		pk(item, part),
	}

	tables.item_dep = { icon'arrows-shuffle',
		label'Item Dependencies',
		item         , id, child_fk,
		needs_item   , id, fk(item),
		type         , enum('FS SS FF SF', {
			FS = 'Finish-to-Start',
			SS = 'Start-to-Start',
			FF = 'Finish-to-Finish',
			SF = 'Start-to-Finish',
		}, {
			FS = [[
Most common: use it to enforce task succession and material requirements.
]],
			SS = [[
Less common. Examples:
- Laying underground pipes can start after excavation starts.
- Running wires and pipes can start after framing starts.
]],
			FF = [[
Example: cannot finish electrical inspection until wiring is finished.
]],
			SF = [[
Very rare. Example: shift handoffs.
]],
		}), not_null, client_default'FS', icon'category',
		delay        , duration,
		note         , note,
		pk(item, needs_item),
	}

	--cost estimates and cost tracking

	tables.zone = { icon'layout-board-split', label'Zones',
		zone , idpk,
		lot  , id, not_null, child_fk,
		name , name, not_null,
	}

	tables.zone_measure = { icon'ruler', label'Zone Measures',
		zone    , id, not_null, child_fk,
		measure , id, not_null, fk,
		qty     , qty, not_null,
		pk(zone, measure),
	}

	tables.zone_sel_item = { icon'list-check', label'Zone Selected Items',
		members,
		zone    , id, not_null, child_fk,
		item    , id, not_null, fk,
		measure , id, fk, --null: qty is in item.unit
		qty     , qty, --per unit of measure or in item.unit
		pk(zone, item),
	}

	tables.zone_item = { icon'progress-check', label'Zone Items',
		zone      , id, not_null, child_fk,
		item      , id, not_null, fk,
		est_qty   , qty,
		unit_cost , money, --snapshot of item.unit_cost
		done_qty  , qty,
		pk(zone, item),
	}

	tables.zone_item_log = { icon'clock', label'Work Log',
		zone_item_log , idpk,
		zone     , id, not_null, child_fk,
		item     , id, not_null, fk,
		start_at , time, icon'player-play',
		end_at   , time, icon'player-stop',
		hours    , duration,
		note     , note,
	}

	tables.zone_photo_log = { icon'photo', label'Photo Log',
		zone_photo_log , idpk,
		zone     , id, not_null, child_fk,
		pos      , pos, not_null,
		photo    , image, not_null, {metadata_cols = {time = 'time'}},
		time     , time,
		note     , note,
	}

	tables.purchase = { icon'shopping-cart', label'Purchases',
		purchase  , idpk,
		project   , id, not_null, child_fk,
		item      , id, not_null, fk,
		qty       , qty, not_null,
		unit_cost , money, --actual price paid
		currency  , currency, fk, client_default'RON', server_default"'RON'",
		date      , date,
		supplier  , id, fk(company),
		note      , note,
	}

end)

--plans and models ----------------------------------------------------------

require'rowset_mdbx'

local function can_see_document(row)
	return row.public or row.user == user()
end

local function document_rowset(opt)
	local tbl = opt.table
	local schema = assert(db_schema.tables[tbl])
	local detail = opt.detail == true
	local row_label = opt.row_label
	local cols = opt.cols
	if detail then cols = cols..', data' end
	local pk_filter = tbl..' = :'..tbl
	local old_pk = tbl..':old'
	local changed_scan
	return scan_rowset{
		label = opt.label,
		category = schema.category,
		icon = schema.icon,
		internal = detail,
		pk = tbl,
		--a detail shows the document of an editor: not a master of other navs.
		domains = detail and {} or nil,
		ro_cols = 'user',
		allow_unfiltered = not detail,
		params = detail and {
			[tbl] = {
				for_cols = tbl, accept_many = false, auto_bind = true,
				lookup_rowset_name = opt.list_rowset, lookup_cols = tbl,
				domain = tbl,
			},
		} or opt.list_params,
		allow = function()
			return user() ~= nil and not user'anonymous'
		end,
		scan = function(db, param_names)
			local scan = db:scan(tbl,
				detail and param_names[tbl] and pk_filter or '')
			return scan:filter('public, user', can_see_document):select(cols)
		end,
		on_rows_changed = function(self, changes, param_vals)
			if not changed_scan then
				changed_scan = (self.db or db()):scan(tbl, pk_filter)
					:filter('public, user', can_see_document):select(cols)
					:null_value(null)
			end
			local rows, removed_pks, seen = {}, {}, {}
			for changed_tbl, pk in changes do
				if changed_tbl == tbl and not seen[pk] then
					seen[pk] = true
					local row
					if not detail or param_vals[tbl] == pk then
						row = changed_scan:first('[]', {[tbl] = pk})
					end
					if row then
						add(rows, row)
					else
						add(removed_pks, {pk})
					end
				end
			end
			return {rows = rows, removed_pks = removed_pks}
		end,
		can_change_row = function(self, vals)
			local public, owner, locked = db():find(tbl,
				'public user locked', vals[old_pk])
			if not (public or owner == user()) then
				return false, row_label..' not found'
			end
			if detail and locked then
				return false, row_label..' is locked; save a copy'
			end
			local errors = self:validate_fields(vals, true)
			if errors then return false, nil, errors end
		end,
	}
end

local plan_cols = 'plan, lot, user, name, public, locked, mtime'
rowset.plans = document_rowset{
	table = 'plan',
	label = 'Plans',
	row_label = 'Plan',
	cols = plan_cols,
	list_params = {
		lot = {
			for_cols = 'lot', accept_many = true, auto_bind = true,
			lookup_rowset_name = 'table_lot', lookup_cols = 'lot',
			domain = 'lot', client_filter = true,
		},
	},
}
rowset.plan_data = document_rowset{
	detail = true,
	table = 'plan',
	label = 'Plan',
	row_label = 'Plan',
	list_rowset = 'plans',
	cols = plan_cols,
}

local model_cols = 'model, user, name, public, locked, mtime'
rowset.models = document_rowset{
	table = 'model',
	label = '3D Models',
	row_label = 'Model',
	cols = model_cols,
}
rowset.model_data = document_rowset{
	detail = true,
	table = 'model',
	label = 'Model',
	row_label = 'Model',
	list_rowset = 'models',
	cols = model_cols,
}

--items tree -----------------------------------------------------------------

--a copy of a schema field, for its type, format and enum values.
local function schema_field(tbl, col, name)
	local f = update({}, db_schema.tables[tbl].fields[col])
	f.name = name or col
	return f
end

--items unfolded along item_part, one row per path from a root item: a part
--used by many items appears under each of them.
rowset.item_tree = virtual_rowset(function(rs)
	rs.label = 'Items Tree'
	rs.category = 'Project Management'
	rs.icon = 'list-tree'
	rs.fields = {
		{
			name = 'id', label = 'Path', not_null = true,
			readonly = true, hidden = true,
		},
		{name = 'parent_id', label = 'Parent path'},
		schema_field('item', 'item'),
		schema_field('item', 'name'),
		schema_field('item', 'type'),
		schema_field('item', 'unit'),
		schema_field('measure', 'name', 'measure'),
		schema_field('item_part', 'qty'),
		schema_field('item', 'unit_cost'),
		schema_field('item', 'currency'),
	}
	rs.pk = 'id'
	rs.parent_col = 'parent_id'
	rs.tree_col = 'name'
	rs.can_move_rows = false
	function rs:load_rows(res)
		local items = {} -- {item -> {name=, type=, unit=, unit_cost=, currency=}}
		local measure_names = {} -- {measure -> name}
		local parts = {} -- {item -> [{part, measure, qty}, ...]}
		local is_part = {} -- {item -> true}
		db():atomic('r', function()
			for _, row in db():each('item', '{}') do
				items[row.item] = {
					name = row.name,
					type = row.type,
					unit = row.unit,
					unit_cost = row.unit_cost,
					currency = row.currency,
				}
			end
			for _, row in db():each('measure', '{}') do
				measure_names[row.measure] = row.name
			end
			for _, row in db():each('item_part', '{}') do
				add(attr(parts, row.item), {
					part = row.part,
					measure = row.measure,
					qty = row.qty,
				})
				is_part[row.part] = true
			end
		end)
		local rows = {} -- [{id, parent_id, item, name, type, unit, measure,
			--   qty, unit_cost, currency}, ...]
		local function add_rows(item, parent_id, measure, qty)
			local id = parent_id == null and tostring(item)
				or parent_id..'/'..item -- path of item ids
			local t = items[item]
			add(rows, {
				id, parent_id, item, t.name, t.type or null, t.unit or null,
				measure and measure_names[measure] or null, qty or null,
				t.unit_cost or null, t.currency or null,
			})
			for _, p in ipairs(parts[item] or empty) do
				add_rows(p.part, id, p.measure, p.qty)
			end
		end
		for item in sortedpairs(items) do
			if not is_part[item] then
				add_rows(item, null)
			end
		end
		res.rows = rows
	end
end)
