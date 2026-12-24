
--shared company, contact and project tables.
--Written by Cosmin Apreutesei. Public domain.

db_schema:import(function()

	category'Project Management'

	tables.industry = { icon'building-factory', label'Industries',
		industry , idpk,
		name     , name, not_null, uk,
	}

	tables.region = { icon'map', label'Regions',
		region  , idpk,
		country , country, not_null, fk,
		name    , name, not_null, uk(country, name),
	}

	tables.company = { icon'building', label'Companies',
		company      , idpk,
		name         , name, not_null, uk,
		industry     , id, weak_fk,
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

	tables.location = { icon'building-store', label'Locations',
		location , idpk,
		company  , id, not_null, child_fk,
		name     , name, not_null,
		code     , name, icon'code', --the company's own code for the location
		address  , address,
		city     , name,
		region   , id, weak_fk,
		lat      , f64, {min =  -90, max =  90},
		lng      , f64, {min = -180, max = 180},
		phone    , phone,
		manager  , id, weak_fk(contact),
		active   , bool1, icon'power',
		note     , note,
	}

	tables.project = { icon'briefcase', label'Projects',
		project    , idpk,
		name       , name, not_null, uk,
		client     , id, child_fk(company),
		note       , note,
	}

end)
