(function() {
"use strict"

const ui = window.ui

ui.rowset_attrs.table_task = {
	group_by: 'task_list',
	keep_empty_groups: true,
	start_expanded: true,
	card_h: 8,
	build_card: function(nav, ri, focus_state) {
		ui.m(0, 0, 0, ui.sp1())
		ui.stack('', 1)
			ui.bb(focus_state ? 'item' : 'bg2', focus_state, 1, 'light', null,
				ui.sp075())
			ui.p(ui.sp2())
			let title = nav.cell_input_val(ri, nav.all_fields_map.title.fi)
			ui.text('', title, 0, 'l', 'c')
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
