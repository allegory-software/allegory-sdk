--mystery shopping: shoppers, questionnaires, assignments, visits, payments.
--Written by Cosmin Apreutesei. Public domain.

require'views_biz'
require'views_chat'

db_schema:import(function()

	category'Mystery Shopping'

	--shoppers

	tables.shopper = { icon'user-search', label'Shoppers',
		shopper      , id, pk, child_fk(user),
		code         , name, icon'code',
		status       , enum'applicant active inactive banned', not_null,
			client_default"'applicant'", server_default"'applicant'",
		address      , address,
		city         , name,
		region       , id, weak_fk,
		lat          , f64, {min =  -90, max =  90},
		lng          , f64, {min = -180, max = 180},
		max_distance , qty, {min = 0}, --km the shopper is willing to travel
		education    , enum'primary secondary college university postgraduate',
		occupation   , name,
		has_car      , bool0, icon'car',
		national_id  , str,
		tax_id       , str,
		iban         , str,
		priority     , u8, --staff-set order for offering assignments
		confirm_assignments , bool0, --shopper must accept each assignment
		availability , note,
		notify_email , bool0, icon'mail',
		notify_sms   , bool0, icon'message',
		note         , note,
	}

	tables.shopper_region = { icon'map', label'Shopper Regions',
		shopper   , id, not_null, child_fk,
		region    , id, not_null, child_fk, pk(shopper, region),
		preferred , bool0,
	}

	tables.shopper_blocked_client = { icon'ban', label'Shopper Blocked Clients',
		shopper , id, not_null, child_fk,
		company , id, not_null, child_fk, pk(shopper, company),
		note    , note,
	}

	tables.shopper_blocked_location = { icon'ban',
		label'Shopper Blocked Locations',
		shopper  , id, not_null, child_fk,
		location , id, not_null, child_fk, pk(shopper, location),
		note     , note,
	}

	--roles and permissions

	--each all_* flag gives access to all rows of its kind; when off, the user
	--accesses only the rows assigned to them in the user_* tables.
	tables.role = { icon'shield', label'Roles',
		role               , idpk,
		name               , name, not_null, uk,
		all_roles          , bool0, --off: manages users of role_role roles
		all_features       , bool0, --off: opens role_feature features
		all_projects       , bool0,
		all_clients        , bool0,
		all_locations      , bool0,
		all_questionnaires , bool0,
	}

	tables.role_role = { icon'shield', label'Role Managed Roles',
		role         , id, not_null, child_fk,
		manages_role , id, not_null, child_fk(role), pk(role, manages_role),
	}

	tables.role_feature = { icon'shield', label'Role Features',
		role    , id, not_null, child_fk,
		feature , str, not_null, pk(role, feature), --rowset or action name
	}

	tables.user_role = { icon'shield', label'User Roles',
		user , id, not_null, child_fk,
		role , id, not_null, child_fk, pk(user, role),
	}

	tables.user_project = { icon'briefcase', label'User Projects',
		user    , id, not_null, child_fk,
		project , id, not_null, child_fk, pk(user, project),
	}

	tables.user_company = { icon'building', label'User Clients',
		user    , id, not_null, child_fk,
		company , id, not_null, child_fk, pk(user, company),
	}

	tables.user_location = { icon'building-store', label'User Locations',
		user     , id, not_null, child_fk,
		location , id, not_null, child_fk, pk(user, location),
	}

	tables.user_questionnaire = { icon'forms', label'User Questionnaires',
		user          , id, not_null, child_fk,
		questionnaire , id, not_null, child_fk, pk(user, questionnaire),
	}

	--questionnaires

	--texts are in the questionnaire's lang; *_text tables hold the other langs.

	tables.questionnaire = { icon'forms', label'Questionnaires',
		questionnaire      , idpk,
		project            , id, not_null, child_fk,
		name               , name, not_null,
		lang               , lang, not_null, fk,
			client_default"'en'", server_default"'en'",
		instructions       , note,
		--test that a shopper must pass before filling this questionnaire.
		cert_questionnaire , id, weak_fk(questionnaire),
		cert_pass_score    , percent,
	}

	tables.questionnaire_text = { icon'language', label'Questionnaire Texts',
		questionnaire , id, not_null, child_fk,
		lang          , lang, not_null, fk, pk(questionnaire, lang),
		name          , name,
		instructions  , note,
	}

	tables.qn_section = { icon'section', label'Questionnaire Sections',
		qn_section    , idpk,
		questionnaire , id, not_null, child_fk,
		parent        , id, child_fk(qn_section),
		name          , name, not_null,
		instructions  , note,
		show_if       , id, weak_fk(question_option), --null: always shown
		pos           , pos, not_null,
	}
	tables.qn_section.parent_col = 'parent'

	tables.qn_section_text = { icon'language', label'Section Texts',
		qn_section   , id, not_null, child_fk,
		lang         , lang, not_null, fk, pk(qn_section, lang),
		name         , name,
		instructions , note,
	}

	tables.question = { icon'help-circle', label'Questions',
		question          , idpk,
		qn_section        , id, not_null, child_fk, label'Section',
		text              , long_name, not_null, name_col,
		type              ,
			enum'choice multi_choice text number date time money', not_null,
		instructions      , note,
		optional          , bool0,
		allow_na          , bool0, --N/A answers are excluded from the score
		allow_other       , bool0, --choice with a typed answer besides the options
		no_score          , bool0,
		points_rule       , enum'sum min max avg', --combines multi_choice points
		evidence          , enum'photo audio video receipt document',
		evidence_required , bool0,
		show_if           , id, weak_fk(question_option), --null: always shown
		valid_from        , date,
		valid_to          , date,
		pos               , pos, not_null,
	}

	tables.question_text = { icon'language', label'Question Texts',
		question     , id, not_null, child_fk,
		lang         , lang, not_null, fk, pk(question, lang),
		text         , long_name,
		instructions , note,
	}

	tables.question_option = { icon'list', label'Question Options',
		question_option , idpk,
		question        , id, not_null, child_fk,
		name            , name, not_null,
		points          , qty,
		needs_comment   , bool0,
		pos             , pos, not_null,
	}

	tables.question_option_text = { icon'language', label'Question Option Texts',
		question_option , id, not_null, child_fk,
		lang            , lang, not_null, fk, pk(question_option, lang),
		name            , name,
	}

	--a scale is a saved list of options, copied into a question's options.
	tables.scale = { icon'list-numbers', label'Scales',
		scale , idpk,
		name  , name, not_null, uk,
	}

	tables.scale_option = { icon'list', label'Scale Options',
		scale_option , idpk,
		scale        , id, not_null, child_fk,
		name         , name, not_null,
		points       , qty,
		pos          , pos, not_null,
	}

	--one filling of a questionnaire: a visit, a certification test, a survey.
	tables.submission = { icon'file-check', label'Submissions',
		submission    , idpk,
		questionnaire , id, not_null, fk,
		user          , id, not_null, child_fk,
		visit         , id, child_fk, --null: a test or a survey
		submitted_at  , time, --null: not submitted yet
	}

	tables.shopper_cert = { icon'certificate', label'Shopper Certifications',
		shopper       , id, not_null, child_fk,
		questionnaire , id, not_null, child_fk, pk(shopper, questionnaire),
		submission    , id, weak_fk, --the passed test; null: staff override
		score         , percent,
		expires       , date,
		certified_by  , id, weak_fk(user), --staff override without a test
		ctime         , ctime,
	}

	--projects

	tables.holiday = { icon'calendar-off', label'Holidays',
		country , country, not_null, fk,
		date    , date, not_null, pk(country, date),
		name    , name,
	}

	--waves are repeated rounds of a project, with dates.
	tables.wave = { icon'calendar-repeat', label'Waves',
		wave       , idpk,
		project    , id, not_null, child_fk,
		name       , name, not_null,
		start_date , date, not_null,
		end_date   , date, not_null,
	}

	tables.scenario = { icon'script', label'Scenarios',
		scenario      , idpk,
		project       , id, not_null, child_fk,
		name          , name, not_null,
		visit_type    , enum'in_person phone online email chat', not_null,
			client_default"'in_person'", server_default"'in_person'",
		questionnaire , id, not_null, fk,
		instructions  , note,
		duration      , duration, --expected visit duration
		sla           , duration, --time from assignment to submission
		weekdays      , tags, --allowed days: mon tue wed thu fri sat sun
		time_from     , timeofday,
		time_to       , timeofday,
		sex           , enum'M F', --null: any
		min_age       , u8,
		max_age       , u8,
		note          , note,
	}

	tables.scenario_text = { icon'language', label'Scenario Texts',
		scenario     , id, not_null, child_fk,
		lang         , lang, not_null, fk, pk(scenario, lang),
		name         , name,
		instructions , note,
	}

	--visits per wave that each location gets.
	tables.scenario_location = { icon'building-store',
		label'Scenario Locations',
		scenario , id, not_null, child_fk,
		location , id, not_null, child_fk, pk(scenario, location),
		visits   , count,
	}

	--what a shopper can claim for a visit: fee, bonus, fuel, purchase, etc.
	tables.pay_slot = { icon'receipt', label'Pay Slots',
		pay_slot         , idpk,
		scenario         , id, not_null, child_fk,
		name             , name, not_null,
		unit_price       , money, --null: the shopper enters the amount
		max_qty          , qty,
		max_amount       , money,
		currency         , currency, fk,
			client_default"'RON'", server_default"'RON'",
		requires_receipt , bool0,
	}

	--assignments and visits

	types.assignment_status = enum(
		'open assigned accepted declined expired in_progress submitted '..
		'approved_internal approved rejected cancelled', {
			open              = 'Open',
			assigned          = 'Assigned',
			accepted          = 'Accepted',
			declined          = 'Declined',
			expired           = 'Expired',
			in_progress       = 'In Progress',
			submitted         = 'Submitted',
			approved_internal = 'Approved Internally',
			approved          = 'Approved',
			rejected          = 'Rejected',
			cancelled         = 'Cancelled',
		})

	tables.assignment = { icon'clipboard-list', label'Assignments',
		assignment   , idpk,
		wave         , id, not_null, child_fk,
		scenario     , id, not_null, fk,
		location     , id, not_null, fk,
		shopper      , id, fk, --null: not assigned yet
		status       , assignment_status, not_null,
			client_default"'open'", server_default"'open'",
		on_job_board , bool0, --open to any eligible shopper
		window_start , date,
		window_end   , date,
		assigned_by  , id, weak_fk(user),
		assigned_at  , time,
		replaces     , id, weak_fk(assignment), --the rejected assignment
		note         , note,
	}

	tables.assignment_log = { icon'history', label'Assignment Log',
		assignment_log , idpk,
		assignment     , id, not_null, child_fk,
		time           , ctime,
		user           , id, weak_fk, server_default(function()
			return user()
		end),
		status         , assignment_status, not_null,
		comment        , note,
	}

	tables.visit = { icon'walk', label'Visits',
		visit        , id, pk, child_fk(assignment),
		started_at   , time, icon'player-play',
		ended_at     , time, icon'player-stop',
		lat          , f64, {min =  -90, max =  90},
		lng          , f64, {min = -180, max = 180},
		staff_name   , name, --the location's employee who served the shopper
		staff_description , note,
		qa_note      , note,
		note         , note,
	}

	--track of the shopper's position during the visit.
	tables.visit_track = { icon'route', label'Visit Tracks',
		visit , id, not_null, child_fk,
		time  , time, not_null, pk(visit, time),
		lat   , f64, {min =  -90, max =  90},
		lng   , f64, {min = -180, max = 180},
	}

	tables.qa_criterion = { icon'star', label'QA Criteria',
		qa_criterion , idpk,
		name         , name, not_null, uk,
		weight       , qty,
	}

	--QA's grades of the shopper's work on a visit.
	tables.visit_rating = { icon'star', label'Visit Ratings',
		visit        , id, not_null, child_fk,
		qa_criterion , id, not_null, child_fk, pk(visit, qa_criterion),
		value        , u8,
	}

	tables.response = { icon'message-check', label'Responses',
		submission  , id, not_null, child_fk,
		question    , id, not_null, fk, pk(submission, question),
		value       , text, --typed answer, or the "other" text of a choice
		na          , bool0,
		points      , qty, --snapshot of the chosen options' points
		comment     , note,
		answered_at , time,
		corrected_by , id, weak_fk(user), --QA user who changed the answer
	}

	tables.response_option = { icon'list-check', label'Response Options',
		submission      , id, not_null, child_fk,
		question_option , id, not_null, fk, pk(submission, question_option),
	}

	tables.evidence = { icon'photo', label'Evidence',
		evidence       , idpk,
		submission     , id, not_null, child_fk,
		question       , id, weak_fk, --null: evidence for the whole submission
		kind           , enum'photo audio video receipt document', not_null,
		file           , file, not_null,
		time           , time,
		lat            , f64, {min =  -90, max =  90},
		lng            , f64, {min = -180, max = 180},
		client_visible , bool0,
		note           , note,
	}

	--payments

	tables.payment = { icon'cash', label'Payments',
		payment   , idpk,
		shopper   , id, not_null, fk,
		paid_on   , date, --null: not paid yet
		method    , enum'bank cash paypal',
		reference , name,
		note      , note,
	}

	tables.shopper_pay = { icon'receipt', label'Shopper Pay',
		shopper_pay , idpk,
		assignment  , id, not_null, child_fk,
		pay_slot    , id, not_null, fk,
		qty         , qty,
		amount      , money, not_null, --in pay_slot.currency
		receipt     , id, weak_fk(evidence),
		payment     , id, weak_fk, --null: not paid yet
		note        , note,
	}

	--messages to users: notifications and newsletters

	tables.message_template = { icon'template', label'Message Templates',
		name    , str, not_null,
		lang    , lang, not_null, fk, pk(name, lang),
		subject , long_name,
		body    , text,
	}

	tables.message = { icon'mail', label'Messages',
		message  , idpk,
		channel  , enum'email sms app', not_null,
		subject  , long_name,
		body     , text,
		sent_by  , id, weak_fk(user),
		sent_at  , time, --null: not sent yet
	}

	tables.message_recipient = { icon'mail-opened', label'Message Recipients',
		message , id, not_null, child_fk,
		user    , id, not_null, child_fk, pk(message, user),
		read_at , time,
	}

	--reports

	tables.report = { icon'report', label'Reports',
		report    , idpk,
		project   , id, not_null, child_fk,
		wave      , id, weak_fk, --null: whole project
		name      , name, not_null,
		file      , file,
		published , bool0, icon'world', --visible to the client
		ctime     , ctime,
	}

	--chats: each chat belongs to the one entity set in its row.

	add_cols('chat', {
		project          , id, child_fk,
		assignment       , id, child_fk, --chat with the shopper
		staff_assignment , id, child_fk(assignment), --staff-only chat
		payment          , id, child_fk,
		submission       , id, --with question: comments about one answer
		question         , id,
	})
	add_child_fk('chat', 'submission question', 'response')

end)
