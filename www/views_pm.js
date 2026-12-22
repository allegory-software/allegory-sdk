(function() {
"use strict"

const ui = window.ui

let tags_opt = {fg: 'link', align: 'l', fr: 1}
let user_opt = {fg: 'text' , align: 'r', full_width: true}

ui.rowset_attrs.table_task = {
	group_by: 'task_list',
	keep_empty_groups: true,
	start_expanded: true,
	field_attrs: {
		tags: {
			build: ui.build_color_tags,
			build_value: ui.build_color_tags_value,
			color_col: 'color',
		},
	},
	card_h: 8,
	build_card: function(nav, ri, focus_state) {
		ui.m(0, 0, 0, ui.sp1())
		ui.stack('', 1)
			ui.bb(focus_state ? 'item' : 'bg2', focus_state, 1, 'light', null,
				ui.sp075())
			ui.p(ui.sp2())
			ui.v(1, ui.sp())
				let title = nav.cell_input_val(ri, nav.all_fields_map.title.fi)
				ui.bold()
				ui.text('', title, 0, 'l', 'c')

				let note = nav.cell_input_val(ri, nav.all_fields_map.note.fi)
				ui.color('label')
				ui.min_h(0)
				ui.text_wrapped(nav.id+'.note.'+ri, note, 1, 'l', 't')
				ui.nohit(ui.last_i())

				ui.h(0, ui.sp2())
					nav.build_cell_val(ri, nav.all_fields_map.tags.fi, tags_opt)
					nav.build_cell_val(ri, nav.all_fields_map.assigned_to.fi, user_opt)
				ui.end_h()
			ui.end_v()
		ui.end_stack()
	},
}

ui.views.pm_kanban = {
	label: 'Kanban', icon: 'layout-kanban', category: 'Project Management',
	build: function(id) {
		let tasks = ui.master_toggle_bar(id, 'tasks', 'table_task', true, 'Tasks')?.nav
		let lists = tasks?.param_masters.task_list?.nav
		if (lists && tasks.group_by == 'task_list')
			ui.kanban(id+'.board', tasks, 20, lists)
	},
}

}())
