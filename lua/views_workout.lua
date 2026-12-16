
--workouts and daily tracking.
--Written by Cosmin Apreutesei. Public domain.

require'rowset_mdbx'

local function workout_owner()
	return user()
end

db_schema:import(function()
	category'Workout'

	tables.workout_exercise = {icon'dumbbell', label'Exercises',
		workout_exercise , idpk,
		name             , name, not_null, uk,
	}

	tables.workout_log = {icon'list-details', label'Workout Log', allow'admin',
		workout_log      , idpk,
		user             , id, not_null, fk, server_default(workout_owner),
		date             , date, not_null,
		workout_exercise , id, not_null, fk,
		progression      , str,
		reps             , u52,
		duration         , duration,
		note             , note,
		row_check('(row.reps ~= null) ~= (row.duration ~= null)',
			'Enter reps or duration'),
	}

	tables.workout_day = {icon'calendar', label'Daily Tracking', allow'admin',
		workout_day , idpk,
		user        , id, not_null, fk, server_default(workout_owner),
		date        , date, not_null,
		photo_front , image,
		photo_side  , image,
		calories    , u52,
		protein_g   , qty, {min = 0},
		sleep_at    , time,
		wakeup_at   , time,
		waist_cm    , qty, {min = 0},
		uk(user, date),
	}
end)

local function signed_in()
	return user() ~= nil and not user'anonymous'
end

local function tracking_rowset(tbl)
	local schema = db_schema.tables[tbl]
	local fk_name = db_schema:format_fk_name(tbl, {'user'})
	local rs = scan_rowset{
		label = schema.label,
		category = schema.category,
		icon = schema.icon,
		pk = tbl,
		ro_cols = 'user',
		allow = signed_in,
		scan = function(db)
			local schema = db:table_schema(tbl)
			local ix = schema.fks[fk_name].index
			return db:scan(ix.name, {{'user', '=', {get = user}}})
				:select(cat(schema.cols, ', '))
		end,
	}
	local function can_write_row(vals)
		local owner = db():find(tbl, 'user', vals[tbl..':old'])
		if owner ~= user() then return false, 'row not found' end
		return true
	end
	local can_change_row = rs.can_change_row
	function rs:can_change_row(vals)
		local can, err = can_write_row(vals)
		if not can then return can, err end
		return can_change_row(self, vals)
	end
	function rs:can_remove_row(vals)
		return can_write_row(vals)
	end
	return rs
end

rowset.workout_log = tracking_rowset'workout_log'
rowset.workout_day = tracking_rowset'workout_day'
