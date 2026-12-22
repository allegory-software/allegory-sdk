
--Project lists and tasks.
--Written by Cosmin Apreutesei. Public domain.

require'views_biz'

db_schema:import(function()

	category'Project Management'

	tables.task_list = { icon'layout-kanban', label'Task Lists',
		task_list , idpk,
		project   , id, not_null, child_fk,
		name      , name, not_null,
		pos       , pos, not_null,
	}

	tables.task = { icon'list-check', label'Tasks',
		task        , idpk,
		task_list   , id, not_null, child_fk, label'List',
		title       , name, not_null,
		note        , note, {control = 'code_edit'},
		reported_by , id, weak_fk(user),
			client_default'user.id',
			server_default(function() return user() end),
		assigned_to , id, weak_fk(user),
		archived    , bool0,
		pos         , pos, not_null,
	}

	tables.task_checklist = { icon'checklist', label'Task Checklists',
		task_checklist , idpk,
		task           , id, not_null, child_fk,
		name           , name, not_null,
	}

	tables.tag = { icon'tags', label'Tags', lookup_extra_cols'color',
		tag   , idpk,
		name  , name, not_null,
		color , color,
	}

	tables.task_tags = { members_of(task, tags),
		task , id, not_null, child_fk,
		tag  , id, not_null, child_fk, pk(task, tag),
	}

end)
