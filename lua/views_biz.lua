
--shared company, contact and project tables.
--Written by Cosmin Apreutesei. Public domain.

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

end)
