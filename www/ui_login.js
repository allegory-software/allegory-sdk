(function() {

const {
	get, post, json_arg,
} = glue

ui.login_window = function() {

	let s = ui.state('login')
	if (!s.free) {
		s.request = null // session, code, sign-in or sign-out request or null
		s.request_kind = null // 'code'|'signin'|'user'
		s.load_error = null // session request error text or null
		s.email_field = ui.create_field({type: 'email', not_null: true})
		s.code_field = ui.create_field({
			label: 'Code', not_null: true, min_len: 6, max_len: 6,
			validator_digits: {
				validate: (e, v) => /^[0-9]*$/.test(v),
				error: (e, v) => 'Code must be digits only',
				rule: (e) => 'Code must be digits only',
			},
		})
		ui.on_free('login', function(s) {
			if (s.request) s.request.abort()
		})
	}
	s.email ??= null // submitted email or null before requesting a code
	s.email_error ??= false // show email validation error after Continue
	s.code ??= null // typed sign-in code, null before typing, undefined if invalid
	s.code_error ??= false // show code validation error after Sign in
	s.pending ??= false // pending view was built in the last frame

	// page rendered without a user: ask the server for the session.
	if (!window.user && !s.request && !s.load_error)
		s.request = get('/user.json', function(current_user) {
			s.request = null
			ui.switch_user(current_user)
		}, function(error, type) {
			if (type == 'abort') return
			s.request = null
			s.load_error = error
			ui.animate()
		}, {silent: true})

	let has_inputs = !!window.user && !user.signed_in
	if (has_inputs && !s.has_inputs)
		ui.focus_first('login')
	s.has_inputs = has_inputs

	// the pending view hides the input, which drops its focus: move focus
	// to the button or input that is visible after the switch.
	let pending = !!s.request // code or sign-in request pending
		&& (s.request_kind == 'code' || s.request_kind == 'signin')
	if (pending != s.pending)
		ui.focus(pending ? 'login_cancel_button'
			: s.email ? 'login_code' : 'login_email')
	s.pending = pending

	if (window.user && user.signed_in)
		return true

	ui.popup('login_window', 'modal', 'screen', 'ic', 'c')
		//ui.bg_dots('login_dots', 0.1)
		ui.shadow('modal')
		ui.bb('bg0', null, 1, 'light')
		ui.mb(ui.em(2))
		ui.pv(ui.em(3))
		ui.pt(ui.em(3.5))
		ui.ph(ui.em(2.5))
		ui.focus_group(true, null, 'login')
		ui.min_w(300)
		ui.v(1, 0, 'c', 'c')

			ui.font_size(4)
			ui.color('label')
			ui.icon('', 'user', 0, 'c', 't')

			ui.m(ui.sp8())
			ui.font('heading')
			ui.font_size(2.5)
			ui.text('', 'Sign In', 1, 'c', 't')

			if (!window.user) {

				ui.text('', s.load_error || 'Loading session...', 0, 'c', 't')

			} else {

				// the hidden stack keeps its size, so the window keeps its size
				// and the cancel button lands where the submit button was.
				ui.stack('', 0, 's', 's')
					ui.stack('', 0, 's', 's', pending)
						ui.v(0, 0, 's', 't')
						if (!s.email) {
							ui.pb(ui.sp())
							ui.text('', 'Email', 0, '[', 't')
							ui.input('login_email', undefined, s.email_field)
							// always built: an empty label keeps its line height.
							ui.error_label('login_email', null, 0, '[', 't',
								s.email_error ? undefined : [])
							ui.color('label')
							ui.pt(ui.sp())
							ui.pb(ui.sp2())
							ui.text_wrapped('login_hint',
								"Same for new and returning users: we'll find "+
								"your account or create one.", 0, '[', 't')
						} else {
							ui.pb(ui.sp())
							ui.text('', 'Enter the 6-digit code', 0, '[', 't')
							s.code = ui.input('login_code', s.code, s.code_field, 0)
							ui.error_label('login_code', null, 0, '[', 't',
								s.code_error || ui.input_value('login_code') != null
									? undefined : [])
						}
						ui.end_v()
					ui.end_stack()
					ui.stack('', 0, 's', 's', !pending)
						ui.text('', s.email ? 'Signing you in...'
							: 'Signing you up...', 0, 'c', 'c')
					ui.end_stack()
				ui.end_stack()

				ui.mt(ui.sp2())
				if (pending) {
					ui.cancel_button('login_cancel_button')
					if (ui.button('login_cancel_button', 'x', 'Cancel', 1, 's')) {
						s.request.abort()
						s.request = null
					}
				} else if (!s.email) {
					ui.default_button('login_send_button')
					if (ui.primary_button('login_send_button', 'mail-fast',
						'Continue', 1, 's')) {
						let email = ui.value('login_email') // undefined: invalid
						if (email == null) {
							s.email_error = true
						} else {
							s.request_kind = 'code'
							s.request = post('/gen_auth_code.json',
								{email: email},
								function(t) {
									s.request = null
									s.email = t.email
									s.code = null
									s.code_error = false
									if (t.code) console.log('Sign-in code:', t.code)
									ui.animate()
								},
								function(e, type) {
									if (type == 'abort') return
									s.request = null
									alert(e)
								}
							)
						}
					}
				} else {
					ui.default_button('login_signin_button')
					if (ui.primary_button('login_signin_button', 'key',
						'Sign in', 1, 's')) {
						let code = ui.value('login_code') // undefined: invalid
						if (code == null) {
							s.code_error = true
						} else {
							s.request_kind = 'signin'
							s.request = post('/login.json',
								{email: s.email, code: code},
								function(new_user) {
									s.request = null
									s.email = null
									ui.switch_user(new_user)
								},
								function(e, type) {
									if (type == 'abort') return
									s.request = null
									alert(e)
								}
							)
						}
					}
				}

			}

			if (window.user?.impersonating) {
				ui.mt(ui.sp2())
				if (ui.button('login_unimpersonate_button', 'user-x',
					'Stop impersonating', 1, 's'))
					ui.unimpersonate()
			}

		ui.end_v()
		ui.end_focus_group()
	ui.end_popup()

	return false
}

ui.switch_user = function(new_user) {
	user = new_user
	document.documentElement.lang = new_user.lang
	document.documentElement.setAttribute('country', new_user.country)
	ui.load_saved_state(json_arg(new_user.ui_state))
	ui.free_all_state()
	ui.animate()
}

function post_user(url, data) {
	let s = ui.state('login')
	if (s.request) return
	s.request_kind = 'user'
	s.request = post(url, data, function(new_user) {
		s.request = null
		ui.switch_user(new_user)
	}, function(e, type) {
		if (type == 'abort') return
		s.request = null
		alert(e)
	})
}

ui.unimpersonate = function() { post_user('/unimpersonate.json') }

ui.logout = function() { post_user('/logout.json') }

ui.impersonate_modal = function(rowset_name) {
	let grid_id = 'impersonate_grid'
	let uid, ok, cancel
	if (ui.modal('impersonate_modal', 'Impersonate')) {
		ui.m(ui.sp2())
		ui.min_wh(ui.em(32), ui.em(20))
		ui.v(1, ui.sp2(), 's', 's')
			ui.grid(grid_id, {rowset_name: rowset_name, cols: 'name email'})
			uid = ui.state_of(grid_id, 'nav')?.focused_row_cell_val('user')
			ui.h(0, ui.sp(), 's')
				ui.box(1)
				ui.default_button('impersonate_ok')
				ok = ui.primary_button('impersonate_ok', 'user-share',
					'Impersonate', 0, 'l', 'c', uid == null)
				cancel = ui.button('impersonate_cancel', 'x', 'Cancel')
			ui.end_h()
		ui.end_v()
		ui.end_modal()
	}
	if (ok) {
		post_user('/impersonate.json', {uid: uid})
	} else if (cancel) {
		ui.set_modal_open('impersonate_modal', false, true)
	}
}

}())
