(function () {
"use strict"
const G = window

const {
	isarray,
	round, mod, abs, sign, min, max, clamp, floor, ceil, sqrt, tan, atan,
	sin, cos, rad,
	assert, warn_once, log, push_log, pop_log, push_log_if,
	insert, remove_value, uniq_sorted, map, assign, clock, json,
	profile_time, empty_array, array_set,
} = glue

const {bbox2, poly2, v2, mat3} = Math3D

G.DEBUG_PLAN = 1
G.DEBUG_PLAN_LOAD = 0

const PLAN_VERSION = 1

const INDOOR  = 1
const OUTDOOR = 2

function poly_get_point(i, out) {
	out[0] = this[i][0]
	out[1] = this[i][1]
	return out
}

// everything is in mm!
let defaults = {
	floor_h: 2500,
	int_wall_thickness: 150, // brick + plaster (120 + 2x 15 mm)
		// alt: 100: metal studs + drywall (75 + 2x 12.5 mm)
	ext_wall_thickness: 400, // brick + insulation + plaster (250 + 100 + 2x 25 mm)
	slab_thickness: 280, // slab + screed + finish + susp.ceiling (150 + 50 + 20 + 60 mm)
	roof_thickness: 380,
		// drywall + vapor + CD60 + rafters + sheathing + membrane + c.battens + battens + tiles
		// (12.5 + 1 + 50 + 200 + 25 + 1 + 30 + 30 + 30 mm)
	half_wall_h: 1000, // of the half-walls around terraces, above the slab
	grid_x: 0, // checker grid origin
	grid_y: 0,
}

function house_plan(t) {

	//// STATE ----------------------------------------------------------------

	// house
	let t0 = profile_time() // start of loading, for profile_time()
	let house = {} // the house: settings, floors, ground objects, operations
	house.edit_no = 0 // increments on each committed edit, undo and redo
	house.roof_geometry_no = 0 // includes changes during drag previews
	let object_types = {} // {type name -> object type}, set per type

	// edit history
	let edit0 // the floor's saved state at the start of the edit
	let edit0_ground_objects // house.ground_objects at the start of the edit
	let edit0_floor1_objects // the floor above's objects at the start, if any
	let undo_stack = [] // [{op:, ...}, ...]
	let redo_stack = [] // [{op:, ...}, ...]

	// scratch
	let slab_crossings = [] // temporary crossings in is_slab_side_covered()
	let object_matrix = mat3() // temporary rotation matrix
	let object_point = v2() // temporary point
	let object_point1 = v2() // temporary point
	let local_box = [0, 0, 0, 0] // temporary local box
	let origin_box = [0, 0, 0, 0] // temporary plan box for the origin
	let origin_local_box = [0, 0, 0, 0] // temporary local box for the origin
	let origin_point = v2() // temporary origin for coordinate conversions
	let box = [0, 0, 0, 0] // temporary bounding box for placing and resizing

	function snap_length(x) {
		return x == null ? x : round(x)
	}

	function copy_roof(roof) {
		roof ??= {pitch: 20}
		let edge_points = []
		for (let edge_point of roof.edge_points ?? [])
			edge_points.push({x: snap_length(edge_point.x),
				y: snap_length(edge_point.y), pitch: edge_point.pitch,
				overhang: snap_length(edge_point.overhang),
				eave_h: snap_length(edge_point.eave_h)})
		return {pitch: roof.pitch, overhang: snap_length(roof.overhang ?? 600),
			eave_h: snap_length(roof.eave_h ?? -220),
			max_overhang: snap_length(roof.max_overhang ?? 1500),
			edge_points: edge_points}
	}

	function copy_objects(objects) {
		let a = []
		for (let object of objects) {
			let object_type = object_types[object.type]
			if (!object_type) {
				warn_once('unknown object type:', object.type)
				continue
			}
			let object1 = {
				type: object.type,
				x: snap_length(object.x),
				y: snap_length(object.y),
				rot: object.rot,
				w: snap_length(object.w ?? object_type.w),
				seg_i: object.seg_i ?? null,
			}
			for (let name in object_type.fields) {
				let value = object[name] ?? object_type.fields[name]
				object1[name] = isarray(value) ? value.slice() : value
			}
			push_object(a, object1)
		}
		return a
	}

	// insert the object after the last object with the same or a lower
	// z_index, so that objects with a higher z_index are placed after it and
	// drawn over it.
	function push_object(objects, object) {
		let z_index = object_types[object.type].z_index ?? 0
		let i = objects.length
		while (i > 0 && (object_types[objects[i-1].type].z_index ?? 0) > z_index)
			i--
		insert(objects, i, object)
	}

	// add one object to the ground for each type that has none there. each
	// goes in its type's place in a row, in the top third of the initial view
	// of an empty plan. copy_objects adds the type's width and fields.
	function replenish_ground_objects() {
		let ground_types = new Set()
		for (let object of house.ground_objects)
			ground_types.add(object.type)
		let x = -750
		for (let type in object_types) {
			if (!ground_types.has(type))
				push_object(house.ground_objects, copy_objects(
					[{type: type, x: x, y: -2000, rot: 0}])[0])
			x += 1500
		}
	}

	// the saved state of an object, for copying it.
	house.save_object = function(object) {
		return copy_objects([object])[0]
	}

	house.save_state = function() {
		let floors = []
		for (let floor of house.floors) {
			let state = floor.save_state()
			state.h = floor.fixed_h
			floors.push(state)
		}
		let state = {version: PLAN_VERSION}
		for (let k in defaults)
			state[k] = house[k]
		state.ground_objects = copy_objects(house.ground_objects)
		state.floors = floors
		return state
	}

	function begin_edit(floor) {
		assert(!edit0)
		edit0 = floor.save_state()
		edit0_ground_objects = copy_objects(house.ground_objects)
		let floor1 = house.floors[floor.i+1]
		edit0_floor1_objects = floor1 && copy_objects(floor1.objects)
	}

	// place the floor's stairs and the floor above's objects again, then end
	// the edit. The floor above's objects depend on this floor (terraces).
	function finish_edit(floor) {
		assert(edit0)
		floor.fix_objects(true)
		let floor1 = house.floors[floor.i+1]
		floor1?.fix_objects()
		commit_edit(floor)
	}

	// end the edit: push it on the undo stack if it changed the floor, the
	// ground objects or the floor above's objects. Objects are not placed.
	function commit_edit(floor) {
		assert(edit0)
		let floor1 = house.floors[floor.i+1]
		if (json(floor.save_state()) != json(edit0)
			|| json(copy_objects(house.ground_objects))
				!= json(edit0_ground_objects)
			|| floor1 && json(copy_objects(floor1.objects))
				!= json(edit0_floor1_objects)
		) {
			undo_stack.push({
				op: 'edit',
				floor: floor,
				state: edit0,
				ground_objects: edit0_ground_objects,
				floor1_objects: edit0_floor1_objects,
			})
			redo_stack.length = 0
			house.edit_no++
		}
		edit0 = null
	}

	function house_bb() {
		let bb = bbox2()
		for (let floor of house.floors)
			if (floor.bb[0] <= floor.bb[2])
				bb.add_bbox2(...floor.bb)
		return bb
	}

	// the x (if v) or y coordinates of all floors' points, or with for_grid,
	// of all wall face corners and object boxes.
	function snap_lines_for(v, for_grid) {
		let mi = v ? 0 : 1
		let ms = []
		for (let floor of house.floors) {
			if (for_grid) {
				for (let comp of floor.comps)
					for (let c of comp.cycles)
						for (let p of c.edges)
							ms.push(p[mi])
				for (let object of floor.objects) {
					get_object_box(floor, object, box)
					ms.push(box[mi], box[mi+2])
				}
			} else {
				for (let p of floor.ps) {
					let m = p[mi]
					ms.push(m)
				}
			}
		}
		return make_snap_lines(v, ms)
	}

	// sort and dedupe coordinates ms and add ms.snap(m, snap_d), which returns
	// the nearest coordinate within snap_d of m, or undefined.
	function make_snap_lines(v, ms) {
		ms.sort((m1, m2) => m1 - m2)
		uniq_sorted(ms)

		ms.snap = function(m, snap_d) {
			let min_d = 1/0
			let min_m
			for (let m1 of ms) {
				let d = abs(m - m1)
				if (d <= snap_d && d < min_d) {
					min_d = d
					min_m = m1
				}
			}
			return min_m
		}

		ms.v = v

		return ms
	}

	house.snap_lines = [] // [x lines, y lines] of all the floors

	function fix_snap_lines() {
		let t0 = profile_time()
		house.snap_lines[0] = snap_lines_for(1)
		house.snap_lines[1] = snap_lines_for(0)
		profile_time('plan.snap_lines', t0)
	}

	function create_floor(t, floor_i) {

		//// STATE -------------------------------------------------------------

		let floor = plane_graph()

		floor.orthogonal = true

		floor.house = house
		// {pitch:, overhang:, eave_h:, max_overhang:,
		// edge_points: [{x:, y:, pitch:, overhang:, eave_h:}, ...]}
		// overhang: of gables. eave_h: eave height of sloped sides relative to
		// the wall top (<= 0). max_overhang: largest overhang of sloped sides;
		// beyond it, the eave is raised. Edge point values: null = the roof's.
		floor.roof = copy_roof(t.roof)
		floor.i = floor_i
		floor.id = 'floor'+floor_i
		floor.h = snap_length(t.h ?? house.floor_h)
		floor.fixed_h = snap_length(t.h)
		floor.bb = bbox2()
		floor.open_rooms = new Set() // {cycle} rooms with an open_room tag
		/* objects on this floor: [object, ...]. object fields:
			type: the name of an object type in house.object_types.
			x, y: the object's position in whole millimetres. For furniture,
			     stairs and countertops, this is the corner of the plan bounding
			     box with the smallest x and y. For an opening, this is the end
			     with the smaller coordinate along the wall, on its centre
			     line. For a tag, this is the tag's point.
			rot: rotation in degrees, from 0 up to but not including 360.
			     Use multiples of 90, or an additional 45 for a corner chair.
			w: width in millimetres, for types that have a width.
			seg_i: the index in floor.segs of the opening's wall, or null.
			side_x: the vertical room side that the object snapped to, or null.
			side_y: the horizontal room side that the object snapped to, or
			     null. The placement functions set these fields. Neither is
			     saved. A room side is [dir, c, m1, m2]:
			       dir: direction towards the wall: 0 north, 1 east, 2 south,
			            3 west.
			       c: the wall face's x coordinate for a vertical side, or its
			          y coordinate for a horizontal side.
			       m1, m2: the endpoints' y coordinates for a vertical side, or
			               their x coordinates for a horizontal side. From m1
			               towards m2, the room interior is on the left.
			snap_side: the first room side that the furniture snapped to,
			     before snapping to a perpendicular side. Null if absent.
			     Not saved.
			on_floor: true if the object belongs to floor.objects; false if it
			     belongs to house.ground_objects. Invalid objects stay on the
			     floor while their bounding box touches the house. Not saved.
			is_valid: true if the type's place() function accepted the
			     placement, before the floor membership check. Not saved.
			blocked_sides: for a rect_table, a bit mask of its local sides
			     (bit 0 top, 1 right, 2 bottom, 3 left, clockwise) with no room
			     for chairs beyond them. Absent: none. The type's place()
			     function sets it. Not saved.
		*/
		floor.objects = copy_objects(t.objects ?? [])
		let wall_geometry
		let roof_geometry // floor.make_roof_geometry()'s result
		let roof_geometry_no // house.roof_geometry_no of roof_geometry
		let move_box = [0, 0, 0, 0] // [x1, y1, x2, y2] of the moved object
		let wall_rects = [] // [x1, y1, x2, y2, ...] wall bodies, then junctions

		floor.room_sides = [] // [[dir, c, m1, m2], ...] free space on the left

		//// FIX ---------------------------------------------------------------

		floor._after_fix = function() {
			create_edges()
			fix_snap_lines()
			fix_objects()
		}

		// place the objects again in order, or only stairs with
		// connects_below_only. Objects off the floor move to the ground.
		function fix_objects(connects_below_only = false) {
			let t0 = profile_time()
			let objects = floor.objects
			for (let object of objects)
				if (!connects_below_only
					|| object_types[object.type].connects_below)
					object.seg_i = null
			let i = 0
			while (i < objects.length) {
				let object = objects[i]
				let object_type = object_types[object.type]
				if (connects_below_only && !object_type.connects_below) {
					i++
					continue
				}
				place_object_on_floor(object, 0)
				if (object.on_floor) {
					i++
				} else {
					objects.splice(i, 1)
					push_object(house.ground_objects, object)
					if (object_type.marks_terrace) // the floor below's roof.
						house.roof_geometry_no++
				}
			}
			profile_time('plan.objects', t0)
		}
		floor.fix_objects = fix_objects

		//// WALLS AND EDGES ---------------------------------------------------

		// the cycle on the lower or the upper side of seg (across its axis).
		function get_face_cycle(seg, is_lower) {
			let is_a1 = seg.is_v ? seg[1][1] < seg[0][1]
				: seg[1][0] > seg[0][0]
			return is_lower == is_a1 ? seg.cycle1 : seg.cycle2
		}

		// set each wall's face coordinates: seg.wall_a1 on the lower side of
		// the line, seg.wall_a2 on the upper side. Room faces are at
		// int_wall_thickness/2 from the line; exterior walls are
		// ext_wall_thickness thick. Open walls (outside on both sides) are
		// exterior walls with the room on seg.marks.room_side: -1 lower,
		// 1 upper (default -1). Other walls have no room_side.
		function set_wall_faces() {
			let o_int = house.int_wall_thickness / 2
			let o_ext = house.ext_wall_thickness - o_int
			for (let seg of floor.segs) {
				let c1 = get_face_cycle(seg, true)
				let c2 = get_face_cycle(seg, false)
				let in_room1 = !c1.outer || c1.comp.inside
				let in_room2 = !c2.outer || c2.comp.inside
				let o1 = o_int
				let o2 = o_int
				if (!in_room1 && !in_room2) {
					if ((seg.marks?.room_side ?? -1) < 0)
						o2 = o_ext
					else
						o1 = o_ext
				} else {
					if (!in_room1) o1 = o_ext
					if (!in_room2) o2 = o_ext
					if (seg.marks?.room_side != null) {
						delete seg.marks.room_side
						if (!count_keys(seg.marks, 1))
							seg.marks = null
					}
				}
				seg.wall_a1 = seg.axis - o1
				seg.wall_a2 = seg.axis + o2
			}
		}

		// for poly2.offset(): the distance from edge p0-p1's line to the face
		// on the cycle's side.
		function set_cycle_offset(p0, p1) {
			for (let seg of p0.segs) {
				if (seg[0] != p1 && seg[1] != p1)
					continue
				// going up or right: the lower face.
				let is_a1 = seg.is_v ? p1[1] < p0[1] : p1[0] > p0[0]
				let d = is_a1 ? seg.wall_a1 - seg.axis : seg.axis - seg.wall_a2
				return d
			}
		}

		// set seg.is_overlapping on segs whose body or end junction overlaps
		// that of a wall it's not connected to. Touching doesn't count.
		function check_wall_overlaps() {
			let segs = floor.segs
			let ps = floor.ps
			let seg_n = segs.length
			for (let i = 0; i < seg_n; i++) {
				let seg = segs[i]
				seg.is_overlapping = false
				wall_rects[4*i+0] = seg.is_v ? seg.wall_a1 : seg.wall_m1
				wall_rects[4*i+1] = seg.is_v ? seg.wall_m1 : seg.wall_a1
				wall_rects[4*i+2] = seg.is_v ? seg.wall_a2 : seg.wall_m2
				wall_rects[4*i+3] = seg.is_v ? seg.wall_m2 : seg.wall_a2
			}
			let rect_n = seg_n + ps.length
			for (let i = 0; i < rect_n; i++) {
				let ax1 = wall_rects[4*i+0]
				let ay1 = wall_rects[4*i+1]
				let ax2 = wall_rects[4*i+2]
				let ay2 = wall_rects[4*i+3]
				let a_segs = i < seg_n ? segs : ps[i - seg_n].segs
				let ai1 = i < seg_n ? i : 0
				let ai2 = i < seg_n ? i + 1 : a_segs.length
				pairs:
				for (let j = i + 1; j < rect_n; j++) {
					let bx1 = wall_rects[4*j+0]
					let by1 = wall_rects[4*j+1]
					let bx2 = wall_rects[4*j+2]
					let by2 = wall_rects[4*j+3]
					if (ax2 <= bx1 || bx2 <= ax1 || ay2 <= by1 || by2 <= ay1)
						continue
					let b_segs = j < seg_n ? segs : ps[j - seg_n].segs
					let bi1 = j < seg_n ? j : 0
					let bi2 = j < seg_n ? j + 1 : b_segs.length
					for (let ai = ai1; ai < ai2; ai++) {
						let a = a_segs[ai]
						for (let bi = bi1; bi < bi2; bi++) {
							let b = b_segs[bi]
							if (a[0] == b[0] || a[0] == b[1]
								|| a[1] == b[0] || a[1] == b[1])
								continue pairs
						}
					}
					for (let ai = ai1; ai < ai2; ai++)
						a_segs[ai].is_overlapping = true
					for (let bi = bi1; bi < bi2; bi++)
						b_segs[bi].is_overlapping = true
				}
			}
		}

		function create_edges() {

			let t0 = profile_time()
			wall_geometry = null

			set_wall_faces()

			// set seg.wall_m1, seg.wall_m2: where the wall body starts and ends,
			// outside the walls joined at its ends. Store each point's junction
			// rect in wall_rects, after the wall bodies.
			let r = 4 * floor.segs.length
			for (let p of floor.ps) {
				let x1 = p[0]
				let x2 = p[0]
				let y1 = p[1]
				let y2 = p[1]
				for (let seg of p.segs) {
					if (seg.is_v) {
						x1 = max(x1, seg.wall_a2)
						x2 = min(x2, seg.wall_a1)
					} else {
						y1 = max(y1, seg.wall_a2)
						y2 = min(y2, seg.wall_a1)
					}
				}
				for (let seg of p.segs) {
					if (seg.p1 == p)
						seg.wall_m1 = seg.is_v ? y1 : x1
					else
						seg.wall_m2 = seg.is_v ? y2 : x2
				}
				wall_rects[r+0] = x2
				wall_rects[r+1] = y2
				wall_rects[r+2] = x1
				wall_rects[r+3] = y1
				r += 4
			}
			check_wall_overlaps()
			let room_sides = floor.room_sides
			let side_n = 0

			for (let comp of floor.comps) {
				for (let c of comp.cycles) {
					c.invalidate()
					let edges = poly2()
					edges.get_point = poly_get_point
					c.edges = c.offset(set_cycle_offset, edges)

					// the faces of an inner cycle or of an island are room faces.
					if (!c.outer || c.comp.inside) {
						let ring = c.edges
						for (let i = 0, n = ring.length; i < n; i++) {
							room_sides[side_n] = read_wall_side(ring[i],
								ring[(i+1) % n], room_sides[side_n] ?? [])
							side_n++
						}
					}
				}
			}
			room_sides.length = side_n

			// compute the level plan bbox now that we have outer skins.
			floor.bb.reset()
			for (let co of floor.comps)
				floor.bb.add_bbox2(...co.outer_cycle.edges.bbox())

			// recompute house plan bbox.
			house.bb = house_bb()
			profile_time('plan.offsets', t0)

			fix_open_rooms()
			house.roof_geometry_no++

		}

		floor.make_wall_geometry = function() {
			if (!wall_geometry) {
				let t0 = profile_time()
				let {intersect, difference, FillRule} = clipper2
				let EO = FillRule.EvenOdd
				let uncut_wall_paths = add_skin_paths(floor, [])
				let cut_wall_paths = uncut_wall_paths
				let hole_groups = make_hole_groups(floor)
				let hole_paths = []
				for (let group of hole_groups) {
					for (let path of group.paths)
						hole_paths.push(path)
					group.paths = intersect(cut_wall_paths, group.paths, EO)
				}
				if (hole_groups.length)
					cut_wall_paths = difference(cut_wall_paths, hole_paths, EO)
				wall_geometry = {
					cut_wall_paths: cut_wall_paths,
					uncut_wall_paths: uncut_wall_paths,
					hole_groups: hole_groups,
				}
				profile_time('wall.openings', t0)
			}
			return wall_geometry
		}

		//// ROOMS -------------------------------------------------------------

		// a room is open if it holds an open-room tag.
		function fix_open_rooms() {
			let t0 = profile_time()
			floor.open_rooms.clear()
			for (let object of floor.objects) {
				if (!object_types[object.type].opens_room)
					continue
				let c = floor.hit_cycle_edges(object.x, object.y)
				if (!c) // the tag is in a wall or outside the rooms.
					continue
				floor.open_rooms.add(c)
			}
			profile_time('plan.rooms', t0)
		}

		//// ROOF AREAS --------------------------------------------------------

		// the parts of the floor's outlines not covered by the floor above:
		// [{paths, kind}, ...]. paths: grid paths, outline first, then holes.
		// kind: 'terrace' if a terrace tag of the floor above is inside, else
		// 'roof'.
		floor.make_areas = function() {
			let t0 = profile_time()
			let {Clipper64, PolyTree64, ClipType, FillRule, pointInPolygon,
				PointInPolygonResult} = clipper2
			let scale = prism_union.grid_scale
			let floor1 = house.floors[floor.i+1]

			// one ring per outline: only the outer face's corners, without the
			// points where walls join it.
			let rings = []
			for (let comp of floor) { // the comps that are not islands.
				let eps = comp.outer_cycle.edges
				let ring = []
				for (let i = 0, n = eps.length; i < n; i++) {
					let [x0, y0] = eps[(i+n-1) % n]
					let [x1, y1] = eps[i]
					let [x2, y2] = eps[(i+1) % n]
					if (x0 == x1 && x1 == x2 || y0 == y1 && y1 == y2)
						continue
					ring.push([x1, y1])
				}
				rings.push(ring)
			}

			let paths = []
			for (let ring of rings)
				add_ring_path(paths, ring)
			let clipper = new Clipper64()
			// keeps the point where an area's side goes from the outline to a
			// wall of the floor above.
			clipper.addSubject(paths)
			if (floor1)
				clipper.addClip(add_outline_paths(floor1, []))
			let tree = new PolyTree64()
			clipper.execute(ClipType.Difference, FillRule.NonZero, tree)

			let areas = []
			let {IsInside, IsOutside} = PointInPolygonResult
			for (let group of add_path_groups(tree, [])) {
				let is_terrace = false
				for (let object of floor1?.objects ?? empty_array) {
					if (!object_types[object.type].marks_terrace)
						continue
					let p = {
						x: round(object.x * scale),
						y: round(object.y * scale),
					}
					if (pointInPolygon(p, group[0]) != IsInside)
						continue
					let in_hole = false
					for (let i = 1; i < group.length; i++)
						if (pointInPolygon(p, group[i]) != IsOutside)
							in_hole = true
					if (in_hole)
						continue
					is_terrace = true
				}
				areas.push({
					paths: group,
					kind: is_terrace ? 'terrace' : 'roof',
				})
			}
			profile_time('roof.areas', t0)
			return areas
		}

		// the half-walls around the floor's terraces, on the slab above, as
		// grid paths: the floor's exterior walls inside terrace_areas.
		floor.make_half_wall_paths = function(terrace_areas) {
			let {intersect, FillRule} = clipper2
			let EO = FillRule.EvenOdd
			let o_int = house.int_wall_thickness / 2
			let wall_paths = [] // each outline's outer face and inner face
			for (let comp of floor) { // the comps that are not islands.
				let c = comp.outer_cycle
				let inner_edges = poly2()
				inner_edges.get_point = poly_get_point
				add_ring_path(wall_paths, c.edges)
				add_ring_path(wall_paths, c.offset(o_int, inner_edges))
			}
			let terrace_paths = []
			for (let area of terrace_areas)
				for (let path of area.paths)
					terrace_paths.push(path)
			return intersect(wall_paths, terrace_paths, EO)
		}

		//// ROOF FACES --------------------------------------------------------

		// the faces of the roof over the floor's roof areas, as returned by
		// roof_skeleton(). roof_areas: from make_areas(). Area sides facing
		// the outside are eave sides; the others run along the walls of the
		// floor above and stay vertical. The roof's edges are the eave sides
		// moved out by their overhang. An edge point sets the pitch, overhang
		// and eave height of the nearest eave side; with two or more, the
		// side uses the roof's. Each sloped plane passes through the wall top
		// at the outer face, so overhang = eave height / slope, up to
		// max_overhang; beyond that, the eave is raised.
		// eave_sides: optional array, receives the eave sides:
		// [{nx, ny, c, wall_c, m1, m2, e1, e2, d, pitch, eave_z, is_eave,
		// edge_point, is_only_slope}, ...] in grid units, see `sides`.
		// edge_point: undefined if none, null if two or more. is_only_slope:
		// the only sloped eave side of its area.
		// Each face also gets `sides`: the eave sides in its plane.
		// shared_edges: optional array, as in roof_skeleton().
		floor.make_roof_faces = function(roof_areas, eave_sides, shared_edges) {
			let t0 = profile_time()
			let roof = floor.roof
			let wall_z = floor.z + floor.h
			let scale = prism_union.grid_scale
			let {pointInPolygon, PointInPolygonResult} = clipper2

			// the side p-q of an area path has the outside next to its middle.
			let outline_paths = add_outline_paths(floor, [])
			function is_eave_side(p, q) {
				let x = round((p.x + q.x) / 2) + sign(q.y - p.y)
				let y = round((p.y + q.y) / 2) - sign(q.x - p.x)
				for (let path of outline_paths)
					if (pointInPolygon({x: x, y: y}, path)
						!= PointInPolygonResult.IsOutside)
						return false
				return true
			}

			let sides = [] // [{nx, ny, c, wall_c, m1, m2, e1, e2, d, pitch,
				// is_eave, edge_point}, ...] (nx, ny): outward normal. wall_c:
				// side line. c: roof edge line, d out from wall_c. m1..m2: side
				// extent. e1..e2: roof edge extent.
			let sides_by_path = [] // [[side, ...], ...] per area path
			for (let area of roof_areas)
				for (let path of area.paths) {
					let ring_sides = []
					for (let i = 0, n = path.length; i < n; i++) {
						let p = path[i]
						let q = path[(i+1) % n]
						let is_v = p.x == q.x
						let side = {
							nx: sign(q.y - p.y),
							ny: -sign(q.x - p.x),
							wall_c: is_v ? p.x : p.y,
							m1: is_v ? min(p.y, q.y) : min(p.x, q.x),
							m2: is_v ? max(p.y, q.y) : max(p.x, q.x),
							is_eave: is_eave_side(p, q),
							edge_point: undefined,
						}
						ring_sides.push(side)
						sides.push(side)
					}
					sides_by_path.push(ring_sides)
				}

			for (let edge_point of roof.edge_points) {
				let x = edge_point.x * scale
				let y = edge_point.y * scale
				let min_d = 1/0
				let found_side
				for (let side of sides) {
					if (!side.is_eave)
						continue
					let dx = side.nx ? abs(side.wall_c - x)
						: max(side.m1 - x, 0, x - side.m2)
					let dy = side.nx ? max(side.m1 - y, 0, y - side.m2)
						: abs(side.wall_c - y)
					let d = dx * dx + dy * dy
					if (d >= min_d)
						continue
					min_d = d
					found_side = side
				}
				if (found_side)
					found_side.edge_point = found_side.edge_point !== undefined
						? null : edge_point
			}

			// the roof's outline, on the grid: the areas, plus a strip outside
			// each side that moves out, plus a rect at each outside corner
			// between two such sides. Sloped sides move out. Gable sides move
			// out only with outside corners at both ends: at an inside corner,
			// the gable line bounds the faces inside the house. Areas closer
			// than twice the overhang merge.
			let paths = []
			// the corner at path[i] of a ccw path is an outside corner.
			function is_convex(path, i) {
				let n = path.length
				let p0 = path[(i+n-1) % n]
				let p1 = path[i]
				let p2 = path[(i+1) % n]
				return (p1.x - p0.x) * (p2.y - p1.y)
					- (p1.y - p0.y) * (p2.x - p1.x) > 0
			}
			let path_i = 0
			for (let area of roof_areas) {
				let only_sloped_side
				for (let path of area.paths) {
					paths.push(path)
					let n = path.length
					let ring_sides = sides_by_path[path_i++]
					for (let i = 0; i < n; i++) {
						let side = ring_sides[i]
						let {nx, ny, wall_c, is_eave, edge_point} = side
						let pitch = is_eave ? edge_point?.pitch ?? roof.pitch : 90
						let is_moving = is_eave && (pitch != 90
							|| is_convex(path, i) && is_convex(path, (i+1) % n))
						let d
						let eave_z
						if (pitch == 90) {
							let overhang = edge_point?.overhang ?? roof.overhang
							d = is_moving ? round(overhang * scale) : 0
							eave_z = wall_z
						} else {
							// eaves are level, so the overhang follows the pitch.
							let slope = tan(pitch * rad)
							let eave_h = edge_point?.eave_h ?? roof.eave_h
							let overhang = -eave_h / slope // infinite for pitch 0
							if (overhang < roof.max_overhang) {
								d = round(overhang * scale)
								eave_z = wall_z + eave_h
							} else {
								d = round(roof.max_overhang * scale)
								eave_z = wall_z - roof.max_overhang * slope
							}
						}
						side.c = wall_c + (nx + ny) * d
						side.d = d
						side.pitch = pitch
						side.eave_z = eave_z
						if (is_eave)
							eave_sides?.push(side)
						if (is_eave && pitch != 90)
							only_sloped_side = only_sloped_side === undefined
								? side : null
					}
					// each roof edge ends where the neighbours' roof edges cross
					// it, or at the side's corner if a neighbour is collinear.
					for (let i = 0; i < n; i++) {
						let side = ring_sides[i]
						let side0 = ring_sides[(i+n-1) % n]
						let side1 = ring_sides[(i+1) % n]
						let is_v = !!side.nx
						let p = path[i]
						let q = path[(i+1) % n]
						let e0 = !!side0.nx != is_v ? side0.c : is_v ? p.y : p.x
						let e1 = !!side1.nx != is_v ? side1.c : is_v ? q.y : q.x
						side.e1 = min(e0, e1)
						side.e2 = max(e0, e1)
					}
					for (let i = 0; i < n; i++) {
						let p = path[i]
						let q = path[(i+1) % n]
						let {nx, ny, d} = ring_sides[i]
						if (d) // the overhang strip, ccw.
							paths.push([p, {x: p.x + nx * d, y: p.y + ny * d},
								{x: q.x + nx * d, y: q.y + ny * d}, q])
						let side0 = ring_sides[(i+n-1) % n]
						if (d && side0.d && is_convex(path, i)) { // corner, ccw.
							let dx0 = side0.nx * side0.d
							let dy0 = side0.ny * side0.d
							paths.push([p, {x: p.x + dx0, y: p.y + dy0},
								{x: p.x + dx0 + nx * d, y: p.y + dy0 + ny * d},
								{x: p.x + nx * d, y: p.y + ny * d}])
						}
					}
				}
				if (only_sloped_side)
					only_sloped_side.is_only_slope = true
			}
			let {Clipper64, PolyTree64, ClipType, FillRule} = clipper2
			let clipper = new Clipper64()
			clipper.addSubject(paths) // keeps the points where strips end.
			let tree = new PolyTree64()
			clipper.execute(ClipType.Union, FillRule.NonZero, tree)

			// the area side that outline side a-b comes from: same roof edge
			// line, same facing, nearest along it. None: a-b is vertical (a
			// strip end or a side along the floor above's wall).
			let vertical_side = {pitch: 90, d: 0}
			function find_side(a, b) {
				let is_v = a.x == b.x
				let nx = sign(b.y - a.y)
				let ny = -sign(b.x - a.x)
				let c = is_v ? a.x : a.y
				let m = is_v ? (a.y + b.y) / 2 : (a.x + b.x) / 2
				let min_d = 1/0
				let found_side
				for (let side of sides) {
					if (side.nx != nx || side.ny != ny || side.c != c)
						continue
					let d = max(side.m1 - m, 0, m - side.m2)
					if (d >= min_d)
						continue
					min_d = d
					found_side = side
				}
				return found_side ?? vertical_side
			}

			let faces = []
			for (let group of add_path_groups(tree, [])) {
				let group_rings = []
				let pitches = []
				let eave_zs = []
				let edge_sides = [] // [side, ...] per edge, like pitches
				for (let path of group) {
					let ring = []
					for (let i = 0, n = path.length; i < n; i++) {
						let p = path[i]
						let side = find_side(p, path[(i+1) % n])
						let {pitch, eave_z} = side
						ring.push([p.x / scale, p.y / scale])
						pitches.push(pitch)
						eave_zs.push(pitch == 90 ? wall_z : eave_z)
						edge_sides.push(side)
					}
					group_rings.push(ring)
				}
				let roof_faces = roof_skeleton(group_rings, pitches, eave_zs,
					shared_edges)
				for (let face of roof_faces) {
					face.sides = [] // [side, ...] eave sides in the face's plane
					for (let edge_i of face.edge_is)
						if (!face.sides.includes(edge_sides[edge_i]))
							face.sides.push(edge_sides[edge_i])
					faces.push(face)
				}
			}
			profile_time('roof.faces', t0)
			return faces
		}

		// the roof and the half-walls around the terraces, remade when
		// house.roof_geometry_no changes: {roof_paths, terrace_paths,
		// roof_faces, eave_sides, shared_edges, half_wall_paths}.
		// roof_paths, terrace_paths: grid paths of the roof and terrace areas.
		// eave_sides, shared_edges: as in make_roof_faces().
		floor.make_roof_geometry = function() {
			if (roof_geometry_no == house.roof_geometry_no)
				return roof_geometry

			// split the areas into roof areas and terrace areas.
			let roof_areas = []
			let terrace_areas = []
			let roof_paths = []
			let terrace_paths = []
			for (let area of floor.make_areas()) {
				if (area.kind == 'roof') {
					roof_areas.push(area)
					for (let path of area.paths)
						roof_paths.push(path)
				} else {
					terrace_areas.push(area)
					for (let path of area.paths)
						terrace_paths.push(path)
				}
			}

			// the roof over the roof areas and the half-walls around the
			// terraces.
			let eave_sides = []
			let shared_edges = []
			roof_geometry = {
				roof_paths: roof_paths,
				terrace_paths: terrace_paths,
				roof_faces: roof_areas.length
					? floor.make_roof_faces(roof_areas, eave_sides, shared_edges)
					: [],
				eave_sides: eave_sides,
				shared_edges: shared_edges,
				half_wall_paths: terrace_areas.length
					? floor.make_half_wall_paths(terrace_areas) : [],
			}
			roof_geometry_no = house.roof_geometry_no
			return roof_geometry
		}

		//// ROOF EDITING ------------------------------------------------------

		// the point on an eave side's wall line across from (x, y). An edge
		// point there belongs to that side.
		function wall_point(side, x, y) {
			let c = side.wall_c / prism_union.grid_scale
			return {x: snap_length(side.nx ? c : x),
				y: snap_length(side.nx ? y : c)}
		}

		// replace the roof with a copy of roof0, so each drag move starts from
		// the roof at the drag start.
		function reset_roof(roof0) {
			floor.roof = copy_roof(roof0)
			house.roof_geometry_no++
			return floor.roof
		}

		// the roof's edge point at index i, or a new one on the eave side's
		// wall line across from (x, y).
		function get_edge_point(roof, i, side, x, y) {
			let edge_point = roof.edge_points[i]
			if (!edge_point) {
				edge_point = wall_point(side, x, y)
				roof.edge_points.push(edge_point)
			}
			return edge_point
		}

		// apply fn to the roof's value k and to every edge point's own value k.
		function shift_roof_values(roof, k, fn) {
			roof[k] = fn(roof[k])
			for (let edge_point of roof.edge_points)
				if (edge_point[k] != null)
					edge_point[k] = fn(edge_point[k])
		}

		// can't toggle a side with two or more edge points, or the area's only
		// sloped side (the area would have no roof).
		floor.can_toggle_gable = function(side) {
			return side.edge_point !== null && !side.is_only_slope
		}

		// toggle gable. No edge point on the side: add a gable point across
		// from (x, y). One point: switch it between gable and the roof's pitch.
		floor.toggle_gable = function(side, x, y) {
			if (!floor.can_toggle_gable(side))
				return
			let edge_point = side.edge_point
			begin_edit(floor)
			if (edge_point) {
				edge_point.pitch = edge_point.pitch == 90 ? null : 90
			} else {
				edge_point = wall_point(side, x, y)
				edge_point.pitch = 90
				floor.roof.edge_points.push(edge_point)
			}
			house.roof_geometry_no++
			finish_edit(floor)
		}

		floor.remove_edge_point = function(edge_point) {
			begin_edit(floor)
			remove_value(floor.roof.edge_points, edge_point)
			house.roof_geometry_no++
			finish_edit(floor)
		}

		// reset the faces meeting at a line or point to the roof's pitch by
		// clearing their sides' edge point pitches.
		floor.reset_faces = function(faces) {
			begin_edit(floor)
			for (let face of faces)
				for (let side of face.sides)
					if (side.edge_point)
						side.edge_point.pitch = null
			house.roof_geometry_no++
			finish_edit(floor)
		}

		// move the eave side in or out. Gable: all overhangs change by the
		// same distance (the roof's and every edge point's own). Sloped side:
		// all eave heights change by the same amount. With is_one, only this
		// side changes, through its edge point (added across from (x, y) if
		// none); is_one can change between moves. Overhang stays within
		// 0..max_overhang and no eave goes above the wall top. With is_one, a
		// side with two or more edge points can't move: returns false. With
		// is_one, the eave line snaps within snap_d to snap_cs ([c, ...] in
		// plan units) and to the roof's value, which clears the side's own.
		floor.start_move_eave = function(side, x, y, snap_cs) {
			let s = start_edit()
			let roof0 = edit0.roof
			let scale = prism_union.grid_scale
			let edge_point_i = floor.roof.edge_points.indexOf(side.edge_point)
			s.move = function(dx, dy, is_one, snap_d) {
				let roof = reset_roof(roof0)
				if (is_one && side.edge_point === null)
					return false
				let dd = dx * side.nx + dy * side.ny

				let is_roof_value = false
				if (is_one && snap_d) {
					let slope = tan(side.pitch * rad)
					let d0 = side.pitch != 90 ? side.d / scale // start overhang
						: side.edge_point?.overhang ?? roof.overhang
					let wall_c = side.wall_c / scale
					let min_d = snap_d
					let snapped_dd = dd
					for (let c of snap_cs) {
						let d1 = (c - wall_c) * (side.nx + side.ny) // overhang at c
						if (abs(d1 - d0) < 1e-2) // the side's own eave line
							continue
						let snap_dd = abs(d1 - (d0 + dd))
						if (snap_dd >= min_d)
							continue
						min_d = snap_dd
						snapped_dd = d1 - d0
					}
					let roof_d = side.pitch != 90
						? min(-roof.eave_h / slope, roof.max_overhang)
						: roof.overhang
					if (abs(roof_d - (d0 + dd)) <= min_d) {
						snapped_dd = roof_d - d0
						is_roof_value = true
					}
					dd = snapped_dd
				}

				let k, value // with is_one: the side's own value
				if (side.pitch != 90) {
					let slope = tan(side.pitch * rad)
					let d = clamp(side.d / scale + dd, 0,
						roof.max_overhang) // new overhang
					let eave_h = snap_length(-d * slope)
					if (!is_one) {
						let dz = eave_h - (side.edge_point?.eave_h ?? roof.eave_h)
						// stop when the highest eave reaches the wall top.
						let max_eave_h = roof.eave_h
						for (let edge_point of roof.edge_points)
							if (edge_point.eave_h != null)
								max_eave_h = max(max_eave_h, edge_point.eave_h)
						dz = min(dz, -max_eave_h)
						shift_roof_values(roof, 'eave_h',
							eave_h => snap_length(eave_h + dz))
						return true
					}
					k = 'eave_h'
					value = eave_h
				} else {
					if (!is_one) {
						shift_roof_values(roof, 'overhang',
							overhang => snap_length(max(0, overhang + dd)))
						return true
					}
					let edge_point = roof.edge_points[edge_point_i]
					k = 'overhang'
					value = snap_length(max(0,
						(edge_point?.overhang ?? roof.overhang) + dd))
				}

				if (is_roof_value) {
					let edge_point = roof.edge_points[edge_point_i]
					if (edge_point)
						edge_point[k] = null
					return true
				}
				get_edge_point(roof, edge_point_i, side, x, y)[k] = value
				return true
			}
			return s
		}

		// the line or point where the faces meet can't move if grabbed at or
		// below the wall top, or if a side has two or more edge points (no own
		// pitch).
		floor.can_move_faces = function(faces, z) {
			if (z <= floor.z + floor.h)
				return false
			for (let face of faces)
				for (let side of face.sides)
					if (side.edge_point === null)
						return false
			return true
		}

		// move the line or point where the faces meet, grabbed at height z:
		// each face's pitch is set so its plane passes through (x, y) at z,
		// stored in its sides' edge points (added on the wall line if none).
		// A face with (x, y) on or past its wall line goes vertical. If all
		// would, move() returns false.
		floor.start_move_faces = function(faces, z) {
			if (!floor.can_move_faces(faces, z))
				return
			let s = start_edit()
			let roof0 = edit0.roof
			let wall_z = floor.z + floor.h
			let scale = prism_union.grid_scale
			let edge_point_is = [] // [edge_point_i|-1, ...] per side, in roof0
			for (let face of faces)
				for (let side of face.sides)
					edge_point_is.push(
						floor.roof.edge_points.indexOf(side.edge_point))
			s.move = function(x, y) {
				let roof = reset_roof(roof0)
				let pitches = [] // [pitch, ...] per face
				let is_vertical = true // all faces
				for (let face of faces) {
					let {nx, ny, wall_c} = face.sides[0]
					let a = nx ? x : y // across the side
					let d = (wall_c / scale - a) * (nx + ny) // inward
					pitches.push(d > 0 ? atan((z - wall_z) / d) / rad : 90)
					if (d > 0)
						is_vertical = false
				}
				if (is_vertical)
					return false
				let i = 0
				for (let face_i = 0; face_i < faces.length; face_i++) {
					for (let side of faces[face_i].sides) {
						let m = (side.m1 + side.m2) / 2 / scale
						get_edge_point(roof, edge_point_is[i++], side, m, m)
							.pitch = pitches[face_i]
					}
				}
				return true
			}
			return s
		}

		// change a face's pitch by d_pitch degrees: the roof's pitch and every
		// edge point's own sloped pitch, all within 1..89. With is_one, only
		// this face's, stored in its sides' edge points (added at the side's
		// middle if none); is_one can change between moves. With is_one, a
		// face with a side with two or more edge points can't change: move()
		// returns false.
		floor.start_move_pitch = function(face) {
			let s = start_edit()
			let roof0 = edit0.roof
			let scale = prism_union.grid_scale
			let pitch0 = face.sides[0].pitch
			let edge_point_is = [] // [edge_point_i|-1, ...] per side, in roof0
			for (let side of face.sides)
				edge_point_is.push(
					floor.roof.edge_points.indexOf(side.edge_point))
			s.move = function(d_pitch, is_one) {
				let roof = reset_roof(roof0)

				if (is_one) {
					for (let side of face.sides)
						if (side.edge_point === null)
							return false
					let pitch = clamp(pitch0 + d_pitch, 1, 89)
					for (let i = 0; i < face.sides.length; i++) {
						let side = face.sides[i]
						let m = (side.m1 + side.m2) / 2 / scale
						get_edge_point(roof, edge_point_is[i], side, m, m)
							.pitch = pitch
					}
					return true
				}

				// stop at 1 for the shallowest pitch and 89 for the steepest.
				let min_pitch = roof.pitch != 90 ? roof.pitch : 1/0
				let max_pitch = roof.pitch != 90 ? roof.pitch : -1/0
				for (let edge_point of roof.edge_points) {
					let pitch = edge_point.pitch
					if (pitch == null || pitch == 90)
						continue
					min_pitch = min(min_pitch, pitch)
					max_pitch = max(max_pitch, pitch)
				}
				d_pitch = clamp(d_pitch, 1 - min_pitch, 89 - max_pitch)
				shift_roof_values(roof, 'pitch',
					pitch => pitch == 90 ? pitch : pitch + d_pitch)
				return true
			}
			return s
		}

		//// MODEL STATE -------------------------------------------------------

		floor.save_state = function() {
			let points = []
			let lines = []
			let point_indices = map()
			for (let p of floor.ps) {
				point_indices.set(p, points.length)
				points.push([p[0], p[1], p.id])
			}
			let marks = {} // {seg_id -> {name -> value}}
			for (let seg of floor.segs) {
				lines.push(seg.id, point_indices.get(seg[0]),
					point_indices.get(seg[1]))
				if (seg.marks)
					marks[seg.id] = {...seg.marks}
			}
			return {
				h: floor.fixed_h,
				points: points,
				lines: [lines],
				marks: marks,
				objects: copy_objects(floor.objects),
				roof: copy_roof(floor.roof),
			}
		}

		function snap_points() {
			for (let p of floor.ps) {
				p[0] = snap_length(p[0])
				p[1] = snap_length(p[1])
			}
		}

		// marks: {seg_id -> {name -> value}} from save_state().
		function load_marks(marks) {
			for (let seg of floor.segs) {
				let seg_marks = marks?.[seg.id]
				seg.marks = seg_marks && {...seg_marks}
			}
		}

		// load a save_state() state without fix(): cycles, faces and objects
		// placement are not rebuilt.
		function load_state(state) {
			floor.fixed_h = state.h
			floor.h = state.h ?? house.floor_h
			fix_floor_heights()
			floor.load(state.points, state.lines)
			load_marks(state.marks)
			snap_points()
			floor.objects = copy_objects(state.objects)
			floor.roof = copy_roof(state.roof)
		}

		floor.load_state = function(state) {
			load_state(state)
			floor.fix()
		}

		//// HEIGHTS -----------------------------------------------------------

		floor.roof_height = function() {
			let wall_z = floor.z + floor.h
			let z = max_face_z(floor.make_roof_geometry().roof_faces, wall_z)
			return z - wall_z
		}

		floor.start_move_height = function(is_roof) {
			let h0 = is_roof ? floor.roof_height() : floor.h
			if (is_roof && !h0)
				return
			let s = start_edit()
			if (is_roof) {
				let roof0 = edit0.roof
				let min_scale = 0
				let max_scale = 1/0
				function pitch_limits(pitch) {
					if (pitch == null || pitch == 90)
						return
					let slope = tan(pitch * rad)
					min_scale = max(min_scale, tan(rad) / slope)
					max_scale = min(max_scale, tan(89*rad) / slope)
				}
				pitch_limits(roof0.pitch)
				for (let p of roof0.edge_points)
					pitch_limits(p.pitch)
				let scale0 = 1
				s.move = function(dh) {
					let scale = clamp((h0 + snap_length(dh)) / h0,
						min_scale, max_scale)
					if (scale == scale0)
						return false
					scale0 = scale
					let roof = floor.roof
					function scale_pitch(pitch) {
						return pitch == null || pitch == 90 || scale == 1
							? pitch : atan(tan(pitch * rad) * scale) / rad
					}
					roof.pitch = scale_pitch(roof0.pitch)
					for (let i = 0; i < roof.edge_points.length; i++) {
						let p0 = roof0.edge_points[i]
						roof.edge_points[i].pitch = scale_pitch(p0.pitch)
					}
					house.roof_geometry_no++
					return true
				}
			} else {
				s.move = function(dh) {
					let h = max(house.slab_thickness + 1, snap_length(h0 + dh))
					if (floor.h == h)
						return false
					floor.fixed_h = h == h0 ? edit0.h : h
					floor.h = h
					fix_floor_heights()
					return true
				}
			}
			return s
		}

		//// EDIT HISTORY ------------------------------------------------------

		// load the floor's state (edit0, or a state saved during the edit) and
		// put back the ground objects and the floor above's objects from
		// begin_edit(), without fix(), keeping the edit open. Returns the
		// floor above, whose objects the caller places again.
		function restore_edit(state) {
			assert(edit0)
			load_state(state)
			house.ground_objects = copy_objects(edit0_ground_objects)
			let floor1 = house.floors[floor.i+1]
			if (floor1)
				floor1.objects = copy_objects(edit0_floor1_objects)
			return floor1
		}

		// restore the state from begin_edit(), rebuild it once, end the edit.
		function cancel_edit() {
			let floor1 = restore_edit(edit0)
			floor.fix()
			floor1?.fix_objects()
			edit0 = null
		}

		//// OBJECTS -----------------------------------------------------------

		// the object changed: update its wall's holes, the open rooms and the
		// floor below's terraces.
		function fix_walls_and_rooms(object) {
			let object_type = object_types[object.type]
			if (object_type.in_wall)
				wall_geometry = null
			if (object_type.opens_room)
				fix_open_rooms()
			if (object_type.marks_terrace)
				house.roof_geometry_no++
		}

		// place the object with its box centre near the pointer at (x, y), so
		// an object turned by placement stays under the pointer.
		function move_object(object, x, y, snap_d, snap_margin) {
			let [x1, y1, x2, y2] = get_object_box(floor, object, move_box)
			object.x = snap_length(object.x + x - (x1 + x2) / 2)
			object.y = snap_length(object.y + y - (y1 + y2) / 2)
			place_object(object, snap_d, snap_margin)
		}

		function place_object_on_floor(object, snap_d, snap_margin) {
			let object_type = object_types[object.type]
			let allow = object_type.allow ?? INDOOR
			object_type.place?.(floor, object, snap_d, snap_margin)
			object_type.fix_placed?.(floor, object)
			object.is_valid = object.on_floor && !!(allow & INDOOR)
			if (!object.on_floor) {
				let [x1, y1, x2, y2] = get_object_box(floor, object, move_box)
				object.on_floor = floor.is_rect_touching_house(x1, y1, x2, y2)
				object.is_valid = !object.on_floor && !!(allow & OUTDOOR)
			}
		}

		// let the object's type place it, then move it to the floor's or the
		// ground's object list.
		function place_object(object, snap_d, snap_margin) {
			let objects0 = object.on_floor ? floor.objects : house.ground_objects
			place_object_on_floor(object, snap_d, snap_margin)
			let objects = object.on_floor ? floor.objects : house.ground_objects
			if (objects != objects0) {
				remove_value(objects0, object)
				push_object(objects, object)
			}
			fix_walls_and_rooms(object)
		}

		// begin an edit of the floor: s.stop() commits it, s.cancel() reverts it.
		function start_edit() {
			begin_edit(floor)
			return {stop: stop_edit, cancel: cancel_edit}
		}

		function stop_edit() {
			finish_edit(floor)
		}

		// the rect x1, y1, x2, y2 touches or overlaps the floor's outlines.
		floor.is_rect_touching_house = function(x1, y1, x2, y2) {
			for (let comp of floor.comps) {
				if (comp.inside)
					continue
				let ring = comp.outer_cycle.edges
				let is_odd = false
				for (let i = 0, n = ring.length; i < n; i++) {
					let p1 = ring[i]
					let p2 = ring[(i+1) % n]
					let is_v = p1[0] == p2[0]
					let c = is_v ? p1[0] : p1[1]
					let m_lo = min(is_v ? p1[1] : p1[0], is_v ? p2[1] : p2[0])
					let m_hi = max(is_v ? p1[1] : p1[0], is_v ? p2[1] : p2[0])
					if (c >= (is_v ? x1 : y1) && c <= (is_v ? x2 : y2)
						&& m_lo <= (is_v ? y2 : x2) && m_hi >= (is_v ? y1 : x1)
					)
						return true
					// odd count of sides right of (x1, y1): the corner is inside.
					if (is_v && c > x1 && m_lo <= y1 && y1 < m_hi)
						is_odd = !is_odd
				}
				if (is_odd)
					return true
			}
			return false
		}

		// start moving an object, which is on this floor or on the ground.
		// s.move(dx, dy, snap_d, snap_margin = 0) places its box centre near
		// the start centre moved by (dx, dy).
		// s.stop() commits the move as one edit.
		floor.start_move_object = function(object) {
			let s = start_edit()
			s.move = make_move_object_fn(object)
			return s
		}

		// the move() function for moving the object from where it is.
		function make_move_object_fn(object) {
			let [x1, y1, x2, y2] = get_object_box(floor, object, move_box)
			let x0 = (x1 + x2) / 2, y0 = (y1 + y2) / 2
			return function(dx, dy, snap_d, snap_margin = 0) {
				move_object(object, x0 + dx, y0 + dy, snap_d, snap_margin)
			}
		}

		// start moving a copy of an object, which is on this floor or on the
		// ground. Like start_move_object, with the copy in s.object.
		// s.cancel() removes the copy.
		floor.start_copy_object = function(object) {
			let s = start_edit()
			let copy = copy_objects([object])[0]
			push_object(house.ground_objects, copy)
			s.object = copy
			s.move = make_move_object_fn(copy)
			return s
		}

		// start resizing an object, which is on this floor or on the ground,
		// along its width (axis 'w') by dragging its end on `side` (1 or -1
		// along the axis), or along its length (axis 'l') by dragging its
		// bottom end (side 1), while the other end stays in place.
		// s.resize(dx, dy) moves the dragged end by the pointer's displacement
		// (dx, dy) since the press, as far as the type's limit_size allows and
		// to the nearest size in the type's sizes. s.stop() commits the
		// resize as one edit.
		floor.start_resize_object = function(object, side, axis = 'w') {
			begin_edit(floor)
			let s = object_types[object.type]
				.start_resize(floor, object, side, axis)
			let resize = s.resize
			s.resize = function(dx, dy, snap_d, nosnap) {
				resize(dx, dy, snap_d, nosnap)
				place_object(object, 0)
			}
			s.stop = stop_edit
			s.cancel = cancel_edit
			return s
		}

		// remove an object, which is on this floor or on the ground.
		floor.remove_object = function(object) {
			begin_edit(floor)
			let objects = object.on_floor ? floor.objects : house.ground_objects
			remove_value(objects, object)
			fix_walls_and_rooms(object)
			finish_edit(floor)
		}

		// change an object (on this floor or the ground) with fn(object), as
		// one undoable edit.
		floor.update_object = function(object, fn) {
			begin_edit(floor)
			fn(object)
			fix_walls_and_rooms(object)
			finish_edit(floor)
		}

		// add an object from a save_object() state, its box centre at (x, y)
		// or snapped within snap_d, as one undoable edit.
		floor.add_object = function(state, x, y, snap_d) {
			let object = copy_objects([state])[0]
			if (!object)
				return
			// ignore the state's position: the move starts at (x, y).
			object.x = x
			object.y = y
			begin_edit(floor)
			push_object(house.ground_objects, object)
			move_object(object, x, y, snap_d)
			finish_edit(floor)
		}

		//// SEGMENT DELETION --------------------------------------------------

		// set room_side on the walls that become open when exterior wall seg
		// is disconnected: the walls of its room with the outside on their
		// other side. Needs the cycles, so call it before disconnecting.
		function set_opening_sides(seg) {
			let c1 = get_face_cycle(seg, true)
			let c2 = get_face_cycle(seg, false)
			let in_room1 = !c1.outer || c1.comp.inside
			let in_room2 = !c2.outer || c2.comp.inside
			if (in_room1 == in_room2)
				return
			let room = in_room1 ? c1 : c2
			for (let seg1 of floor.segs) {
				let d1 = get_face_cycle(seg1, true)
				let d2 = get_face_cycle(seg1, false)
				if (d1 != room && d2 != room)
					continue
				let d = d1 == room ? d2 : d1 // the other side
				if (!d.outer || d.comp.inside)
					continue
				seg1.marks ??= {}
				seg1.marks.room_side = d1 == room ? -1 : 1
			}
		}

		floor.delete_seg = function(seg) {
			begin_edit(floor)
			set_opening_sides(seg)
			floor.rem_seg(seg)
			floor.fix()
			finish_edit(floor)
		}

		//// PLAN VIEW UI OPS --------------------------------------------------

		// colinear segs directly end-to-end tied to the segment we want to move
		// must be separated by addidng a _|_ seg in between so they're not dragged along.
		// Keep coincident points separate until the move is applied.
		function detach_seg_at(seg, i) {
			push_log('detach seg:', seg.id)
			let p  = seg[i]
			let new_p = floor.add_point(p[0], p[1])

			floor.set_seg_point(seg, i, new_p, 1)
			let new_seg = floor.add_seg(p, new_p)
			new_seg.marks = seg.marks && {...seg.marks}
			pop_log()
		}
		function points_equal(p1, p2) { return p1[0] == p2[0] && p1[1] == p2[1] }
		function opposite_seg(seg, i) {
			let v = seg.is_v
			let p = seg[i]
			for (let seg1 of p.segs) { // each segment connected to that end-point
				if (seg1 == seg) // itself
					continue
				if (seg1.is_v != v) // not colinear
					continue
				if (points_equal(seg1[0], seg1[1])) // just added
					continue
				return seg1
			}
		}
		function detach_opposite_seg(seg, i) {
			let seg1 = opposite_seg(seg, i)
			if (!seg1) return
			let p = seg[i]
			if (seg1[0] == p) detach_seg_at(seg1, 0)
			else
			if (seg1[1] == p) detach_seg_at(seg1, 1)
		}
		function detach_colinear_segs(seg) {
			detach_opposite_seg(seg, 0)
			detach_opposite_seg(seg, 1)
		}

		function segs_overlap(am1, am2, bm1, bm2) { // check if two segments overlap
			return !(am2 <= bm1 || bm2 <= am1)
		}

		// add to segs the floor's segs on line a (vertical if v) that overlap
		// m1..m2 along it.
		function add_line_segs(segs, v, a, m1, m2) {
			for (let seg of floor.segs) {
				if (seg.is_v != v)
					continue
				if (seg.axis != a)
					continue
				if (segs_overlap(seg.m1, seg.m2, m1, m2))
					segs.push(seg)
			}
		}

		// [line, face] of the nearest wall of g that blocks seg moving across
		// (sign -1: smaller coordinate, 1: larger): its line and its face
		// toward seg. For a perpendicular wall, both are its nearest end.
		// None: [sign * 1/0, sign * 1/0].
		function seg_move_bump_limit(g, seg, sign) {
			let v = seg.is_v
			let a = seg.axis
			let min_a1 = sign * 1/0
			let min_face = sign * 1/0
			let s_m1 = seg.m1
			let s_m2 = seg.m2
			for (let seg1 of g.segs) {
				let s1_m1 = seg1.m1
				let s1_m2 = seg1.m2
				let a1 = seg1.axis
				let face = sign < 0 ? seg1.wall_a2 : seg1.wall_a1
				if (seg1.is_v != v) {
					let closest_m = sign < 0 ? max(s1_m1, s1_m2) : min(s1_m1, s1_m2)
					s1_m1 = a1
					s1_m2 = a1
					a1 = closest_m
					face = closest_m
				}
				if (sign * a1 > sign * a && sign * a1 < sign * min_a1) {
					if (segs_overlap(s_m1, s_m2, s1_m1, s1_m2)) {
						min_a1 = a1
						min_face = face
					}
				}
			}
			return [min_a1, min_face]
		}

		// the nearest wall of g that blocks a wall end at p (wall vertical if
		// v) moving along (sign -1: smaller coordinate, 1: larger): a
		// perpendicular seg past p that crosses the wall's line, or undefined.
		function seg_resize_bump_limit(g, v, p, sign) {
			let a = p[v ? 1 : 0]
			let m = p[v ? 0 : 1]
			let min_a1 = sign * 1/0
			let min_seg
			for (let seg1 of g.segs) {
				if (seg1.is_v != v) {
					let a1 = seg1.axis
					if (sign * a1 > sign * a && sign * a1 < sign * min_a1) {
						let m1 = seg1.m1
						let m2 = seg1.m2
						if (m >= m1 && m <= m2) {
							min_a1 = a1
							min_seg = seg1
						}
					}
				}
			}
			return min_seg
		}

		// the room (inner cycle) that cycle c's faces face, or null for the
		// outside. c: an inner cycle, an island's outer cycle or a root outer
		// cycle.
		function get_room_cycle(c) {
			return c?.outer ? c.comp.parent_cycle : c
		}

		// snap lines for aligning faces: the face coordinates (vertical if v)
		// of g in rooms c1 and c2 (the room and its islands), or for null, the
		// outlines. dir 1 or -1: only faces with the room on that side; 0: all.
		// Skips the moving wall's faces (between exclude_p_id1 and
		// exclude_p_id2).
		function room_snap_lines(g, v, c1, c2, dir,
			exclude_p_id1, exclude_p_id2) {
			let ms = []
			let mi = v ? 0 : 1

			function add_ring(ring) {
				for (let i = 0, n = ring.length; i < n; i++) {
					let p1 = ring[i]
					let p2 = ring[(i+1) % n]
					if (p1[mi] != p2[mi])
						continue
					if (p1[1-mi] == p2[1-mi])
						continue
					let p_id1 = p1.p.id
					let p_id2 = p2.p.id
					if ((p_id1 == exclude_p_id1 || p_id1 == exclude_p_id2)
						&& (p_id2 == exclude_p_id1 || p_id2 == exclude_p_id2))
						continue
					// the room is on the (dy, -dx) side of every face edge.
					let space_d = mi ? p1[0] - p2[0] : p2[1] - p1[1]
					if (dir * space_d < 0)
						continue
					ms.push(p1[mi])
				}
			}

			function add_cycle(c) {
				if (c)
					add_ring(c.edges)
				for (let comp of c ? c.islands : g)
					add_ring(comp.outer_cycle.edges)
			}

			add_cycle(c1)
			if (c2 != c1)
				add_cycle(c2)
			return make_snap_lines(v, ms)
		}

		// snap a wall at line a: its lower face (a - o1) to lines1 or its upper
		// face (a + o2) to lines2, whichever is closer. Sets s.snap_a to the
		// snapped face or null. Returns the wall's line.
		function snap_wall_faces(a, o1, o2, lines1, lines2, s, snap_d) {
			let a1 = a - o1
			let a2 = a + o2
			let sa1 = lines1.snap(a1, snap_d)
			let sa2 = lines2.snap(a2, snap_d)
			if (sa1 != null && sa2 != null)
				if (abs(sa1 - a1) <= abs(sa2 - a2))
					sa2 = null
				else
					sa1 = null
			s.snap_a = sa1 ?? sa2 ?? null
			if (sa1 != null)
				return snap_length(sa1 + o1)
			if (sa2 != null)
				return snap_length(sa2 - o2)
			return snap_length(a)
		}

		// start moving seg and move it by (dx, dy) before returning.
		function start_move_seg(seg0, dx, dy, snap_d) {

			push_log('START MOVE SEG:', seg0.id)

			begin_edit(floor)

			pop_log()

			// the floor at the start, for lookups during the drag.
			let floor0 = plane_graph().swap(floor)

			let s = {
				segs: [seg0], // [seg1, ...] the moved wall's segs after fix()
				snap_a: undefined, // snapped line, or null
				snap_v: seg0.is_v, // the snap guide is vertical
			}

			// the lines that stop the move, and their faces toward seg.
			let [min_a, min_face] = seg_move_bump_limit(floor0, seg0, -1)
			let [max_a, max_face] = seg_move_bump_limit(floor0, seg0,  1)
			let v = seg0.is_v
			let o1 = seg0.axis - seg0.wall_a1 // line to lower face
			let o2 = seg0.wall_a2 - seg0.axis // line to upper face
			let p_id1 = seg0[0].id
			let p_id2 = seg0[1].id
			let c1 = get_room_cycle(get_face_cycle(seg0, true)) // lower room
			let c2 = get_room_cycle(get_face_cycle(seg0, false)) // upper room
			// snap lines for the lower and upper face.
			let snap_lines1 = room_snap_lines(floor0, v, c1, c1, -1, p_id1, p_id2)
			let snap_lines2 = room_snap_lines(floor0, v, c2, c2,  1, p_id1, p_id2)

			let seg_id = seg0.id
			let seg_i = floor0.segs.indexOf(seg0) // kept by restore_edit()
			let dx0 // the last move() args
			let dy0
			let snap_d0

			// restore the edit's start, move the seg by the last move() args,
			// fix() once and collect the moved wall's segs.
			function apply_move() {
				s.segs.length = 0
				let floor1 = restore_edit(edit0)
				let seg = floor.segs[seg_i]
				detach_colinear_segs(seg)
				let dx = dx0 ?? 0
				let dy = dy0 ?? 0
				let snap_d = snap_d0 ?? 0

				let clamped_a = clamp(seg0.axis + (v ? dx : dy), min_a, max_a)
				let snapped_a
				// a face within snap_d of the blocking wall's face, or past it:
				// merge into that wall. Otherwise snapping moves less than
				// snap_d, so it can't reach the blocking walls.
				if (clamped_a - o1 <= min_face + snap_d) {
					s.snap_a = min_face
					snapped_a = min_a
				} else if (clamped_a + o2 >= max_face - snap_d) {
					s.snap_a = max_face
					snapped_a = max_a
				} else {
					snapped_a = snap_wall_faces(clamped_a, o1, o2,
						snap_lines1, snap_lines2, s, snap_d)
				}

				seg.axis = snapped_a

				let seg_dx = seg[0][0] - seg0[0][0]
				let seg_dy = seg[0][1] - seg0[0][1]
				for (let object of floor.objects) {
					if (object.seg_i == seg_i) {
						object.x += seg_dx
						object.y += seg_dy
					}
				}
				let a = seg.axis
				let m1 = seg.m1
				let m2 = seg.m2
				floor.fix()
				floor1?.fix_objects()
				add_line_segs(s.segs, v, a, m1, m2)
			}

			s.move = function(dx, dy, snap_d = 200) {
				if (dx == dx0 && dy == dy0 && snap_d == snap_d0)
					return
				dx0 = dx
				dy0 = dy
				snap_d0 = snap_d
				apply_move()
			}

			s.stop = function() {
				push_log('STOP MOVE SEG:', seg_id)
				commit_edit(floor)
				floor0.free()
				pop_log()
			}
			s.cancel = function() {
				s.segs.length = 0
				cancel_edit()
				floor0.free()
			}

			dx0 = dx
			dy0 = dy
			snap_d0 = snap_d
			apply_move()

			return s
		}
		floor.start_move_seg = start_move_seg

		// start resizing a wall or drawing one from a drag point of the plan
		// view, grabbed at face point (x0, y0), along (sdx, sdy); resize it by
		// (dx, dy) before returning. drag_point: null: a new wall in empty
		// space; 'face': a new wall from face seg_side (-1: wall_a1, 1: wall_a2)
		// of seg; 'cap': seg's free end p; 'seam': seg detached at junction p;
		// 'cap_corner': a new wall from the corner of seg's free end p on face
		// seg_side; 'outer_corner': a new wall continuing a wall of L point p.
		// A new wall's drag line is its room face, on the right of the drag.
		// Returns null if the drag point can't be dragged along (sdx, sdy).
		function start_resize_seg(drag_point, p, seg, seg_side, x0, y0,
			dx, dy, sdx, sdy, snap_d) {

			let v = !!sdy // the resized seg is vertical
			let sd = sdx || sdy // the drag's sign along its axis

			if (drag_point == 'cap' || drag_point == 'seam') {
				if (seg.is_v != v) // across the wall
					return null
			} else if (drag_point == 'cap_corner') {
				if (seg.is_v == v) // along the wall
					return null
			} else if (drag_point == 'face') {
				if (seg.is_v == v || sd != seg_side) // not away from the face
					return null
			}

			// the room on the right of the drag (plan y is down): inside when
			// drawing clockwise.
			let room_side = sdx || -sdy
			if (drag_point == 'outer_corner') {
				// the wall of p on the drag's axis, going away from the drag,
				// continued with its room side.
				let mi = v ? 1 : 0
				let seg1
				for (let seg2 of p.segs) {
					let p2 = seg2[1-seg2.pi(p)]
					if (seg2.is_v == v && sign(p2[mi] - p[mi]) == -sd)
						seg1 = seg2
				}
				if (!seg1) // back along a face
					return null
				let c = get_face_cycle(seg1, true)
				let in_room1 = !c.outer || c.comp.inside
				room_side = seg1.marks?.room_side ?? (in_room1 ? -1 : 1)
			}

			// from a cap corner: the free end moves to the new wall's line,
			// cap_d away from the corner's face, forward or back along the wall
			// (cap_e), so that face is continued by the new wall.
			let cap_e
			let cap_d
			let cap_room_side
			if (drag_point == 'cap_corner') {
				let mi = seg.is_v ? 1 : 0
				cap_e = sign(p[mi] - seg[1-seg.pi(p)][mi])
				cap_d = abs((seg_side < 0 ? seg.wall_a1 : seg.wall_a2) - seg.axis)
				cap_room_side = seg.marks?.room_side ?? -1
			}

			push_log('START RESIZE SEG')

			begin_edit(floor)

			x0 = snap_length(x0)
			y0 = snap_length(y0)
			let m0 = v ? y0 : x0 // the grab point along the drag
			// the start of the seg's line: a new wall's line is half the
			// interior thickness left of the drag line; from a face, it starts
			// on the wall's line.
			let o_int = house.int_wall_thickness / 2
			let p0
			if (!drag_point)
				p0 = v ? [x0 + sdy * o_int, y0] : [x0, y0 - sdx * o_int]
			else if (drag_point == 'face')
				p0 = v ? [x0 + sdy * o_int, seg.axis] : [seg.axis, y0 - sdx * o_int]
			else
				p0 = [p[0], p[1]]
			let is_free_end = drag_point == 'cap'
			// the seg to resize at its end p.
			let seg0 = drag_point == 'cap' || drag_point == 'seam' ? seg : null

			// the blocking walls, past the grab point. A cap corner's own wall
			// is not in the new wall's way.
			let end0 = drag_point == 'cap_corner' ? p0
				: v ? [p0[0], m0] : [m0, p0[1]]
			let min_seg = seg_resize_bump_limit(floor, v, end0, -1)
			let max_seg = seg_resize_bump_limit(floor, v, end0,  1)
			let min_a = min_seg?.axis ?? -1/0 // their lines: the end stops there
			let max_a = max_seg?.axis ?? 1/0
			let min_face = min_seg?.wall_a2 ?? -1/0 // their faces: the end joins
			let max_face = max_seg?.wall_a1 ?? 1/0
			// the seg's other end: reaching it gives a zero-length seg, which
			// fix() removes.
			let pi = seg0 ? seg0.pi(p) : 1 // the moving end
			let other_p = seg0 ? seg0[1-pi] : p0
			// the rooms on the seg's sides, or for a new seg, toward min_seg and
			// toward max_seg.
			let c1 = get_room_cycle(seg0?.cycle1
				?? (min_seg && get_face_cycle(min_seg, false)))
			let c2 = get_room_cycle(seg0?.cycle2
				?? (max_seg && get_face_cycle(max_seg, true)))
			// snap lines for the moving end below and above other_a: faces
			// facing the same way as the end's cap, without the faces at the
			// end being resized.
			let cap_p_id = is_free_end ? p.id : null
			let snap_lines = room_snap_lines(floor, !v, c1,
				seg0 ? c2 : c1, -1, cap_p_id)
			let max_snap_lines = room_snap_lines(floor, !v, seg0 ? c1 : c2,
				c2, 1, cap_p_id)
			// from a cap corner, no wall is at the grab point.
			let other_a = drag_point == 'cap_corner' ? m0 : other_p[v ? 1 : 0]
			snap_lines.push(other_a)
			max_snap_lines.push(other_a)

			// the seg to resize: seg0 at its free end, seg0 detached at p, or a
			// new seg from p0. From a cap corner, the new seg is added on every
			// resize, since its line depends on the drag's sign.
			if (seg0 && !is_free_end) {
				// detach seg0 at branch point p so we can then resize it
				// by its free end-point.
				set_opening_sides(seg0)
				floor.set_seg_point(seg0, pi, floor.add_point(p[0], p[1]))
			}
			let seg_id = seg0?.id
			let end_p_id = seg0?.[pi].id // the moving end
			if (!seg0 && drag_point != 'cap_corner') {
				let [x1, y1] = p0
				let x2 = snap_length(x1 + dx * abs(sdx))
				let y2 = snap_length(y1 + dy * abs(sdy))
				let p1 = drag_point == 'outer_corner' ? p : floor.add_point(x1, y1)
				let new_seg = floor.add_seg(p1, floor.add_point(x2, y2))
				new_seg.marks = {room_side: room_side}
				seg_id = new_seg.id
				end_p_id = new_seg[pi].id
			}
			let p_id = p?.id
			// the floor with the seg to resize, loaded on every resize.
			let drag0 = drag_point != 'cap_corner' ? floor.save_state() : null
			let end_p = [] // [x, y] the last resized end on the drag line

			pop_log()

			let s = {
				segs: [], // [seg1, ...] the resized wall's segs after fix()
				snap_a: undefined, // snapped line, or null
				snap_v: !v, // the snap guide is vertical
			}

			s.resize = function(dx, dy, snap_d = 300) {
				let a = snap_length(m0 + (v ? dy : dx))
				if (a <= min_face + snap_d) {
					s.snap_a = min_face
					a = min_a
				} else if (a >= max_face - snap_d) {
					s.snap_a = max_face
					a = max_a
				} else {
					let lines = a < other_a ? snap_lines : max_snap_lines
					let sa = lines.snap(a, snap_d)
					s.snap_a = sa ?? null
					a = snap_length(sa ?? a)
				}
				let x1 = v ? x0 : a
				let y1 = v ? a : y0
				if (end_p[0] == x1 && end_p[1] == y1)
					return end_p
				end_p[0] = x1
				end_p[1] = y1
				s.segs.length = 0
				let floor1
				let seg // the resized seg
				if (drag_point == 'cap_corner') {
					floor1 = restore_edit(edit0)
					if (a != m0) {
						// dragged across the old wall, the old wall is shortened
						// by the new wall's width; dragged away, lengthened.
						let g = sign(a - m0)
						let mi = v ? 0 : 1 // along the old wall
						let p = floor.ps_ids.get(p_id)
						let line_m = p0[mi] + cap_e * cap_d * g * seg_side
						// the corner's face is on this side of the new line, and
						// is kept as a room face or an outer face.
						let face_side = -cap_e * g * seg_side
						p[mi] = line_m
						seg = floor.add_seg(p,
							floor.add_point(v ? line_m : a, v ? a : line_m))
						seg.marks = {
							room_side: seg_side == cap_room_side
								? face_side : -face_side,
						}
					}
				} else {
					floor1 = restore_edit(drag0)
					let p = floor.ps_ids.get(end_p_id)
					seg = p.segs[0]
					p[v ? 1 : 0] = a
				}
				let axis = seg?.axis
				let m1 = seg?.m1
				let m2 = seg?.m2
				floor.fix()
				floor1?.fix_objects()
				if (seg && m1 < m2)
					add_line_segs(s.segs, v, axis, m1, m2)
				return end_p
			}

			s.stop = function() {
				push_log('STOP RESIZE SEG:', seg_id)
				commit_edit(floor)
				pop_log()
			}
			s.cancel = function() {
				s.segs.length = 0
				cancel_edit()
			}

			s.resize(dx, dy, snap_d)
			log('resizing seg:', seg_id)

			return s
		}
		floor.start_resize_seg = start_resize_seg

		// flip the room side of seg0 and the segs joined end to end with it on
		// its line, keeping their faces: the line moves by o2 - o1. Only if
		// all are open walls with the same room side and the moved run does
		// not overlap another wall segment on its destination line.
		floor.flip_seg = function(seg0) {
			let run_segs = [seg0]
			for (let i = 0; i < 2; i++) {
				let seg = seg0
				let p = seg0[i]
				let seg1 = opposite_seg(seg, seg.pi(p))
				while (seg1) {
					run_segs.push(seg1)
					seg = seg1
					p = seg[1-seg.pi(p)]
					seg1 = opposite_seg(seg, seg.pi(p))
				}
			}
			let room_side = seg0.marks?.room_side ?? -1
			let m1 = seg0.m1
			let m2 = seg0.m2
			for (let seg of run_segs) {
				let c1 = get_face_cycle(seg, true)
				let c2 = get_face_cycle(seg, false)
				if (!c1.outer || c1.comp.inside)
					return
				if (!c2.outer || c2.comp.inside)
					return
				if ((seg.marks?.room_side ?? -1) != room_side)
					return
				m1 = min(m1, seg.m1)
				m2 = max(m2, seg.m2)
			}
			let v = seg0.is_v
			let d = (seg0.wall_a2 - seg0.axis) - (seg0.axis - seg0.wall_a1)
			let a = seg0.axis + d
			if (a != seg0.axis)
				for (let seg of floor.segs)
					if (seg.is_v == v && seg.axis == a
						&& segs_overlap(m1, m2, seg.m1, seg.m2))
						return
			begin_edit(floor)
			for (let object of floor.objects) {
				let seg = object.seg_i != null && floor.segs[object.seg_i]
				if (!seg || !run_segs.includes(seg))
					continue
				if (v)
					object.x += d
				else
					object.y += d
			}
			for (let seg of run_segs) {
				seg.marks ??= {}
				seg.marks.room_side = -room_side
				seg.axis = a
			}
			floor.fix()
			finish_edit(floor)
		}

		//// INIT --------------------------------------------------------------

		push_log('LOADING LEVEL', floor.i)
		floor.load(t.points, t.lines)
		load_marks(t.marks)
		snap_points()
		pop_log()

		return floor
	}

	//// WALLS AND SLABS ------------------------------------------------------

	// Walls and slabs are made as prisms, which prism_union() merges into
	// faces. A floor's walls stand on its slab and cover its outlines minus
	// the rooms, plus the islands minus their rooms. Slab i is at the bottom
	// of floor i, under the outlines of floors i-1 and i, except where an
	// open room of floor i is over a room of floor i-1, and under the roofs
	// of floor i-1. An open room's islands are not part of it. Each floor
	// has a roof over the parts of its outlines not covered by the floor
	// above, except over terraces. Roof bodies are cut out of the walls and
	// slabs under them, so walls under a roof end at its underside. The top
	// floor's terraces get a slab on top.

	// add a plan ring of [x, y] points to clipper paths on prism_union()'s
	// grid.
	function add_ring_path(paths, ring) {
		let scale = prism_union.grid_scale
		let path = []
		for (let [x, y] of ring)
			path.push({x: round(x * scale), y: round(y * scale)})
		paths.push(path)
		return paths
	}

	// the highest point of the roof faces, at least z.
	function max_face_z(faces, z) {
		for (let face of faces) {
			let [a, b, c] = face.plane
			for (let ring of face.rings)
				for (let [x, y] of ring)
					z = max(z, a*x + b*y + c)
		}
		return z
	}

	// add the polygons of a clipper PolyTree64 to `groups` as
	// [outline, hole, ...], islands as groups of their own.
	function add_path_groups(node, groups) {
		for (let i = 0; i < node.count; i++) {
			let outline = node.child(i)
			let group = [outline.polygon]
			for (let j = 0; j < outline.count; j++) {
				let hole = outline.child(j)
				group.push(hole.polygon)
				add_path_groups(hole, groups) // islands
			}
			groups.push(group)
		}
		return groups
	}

	function add_outline_paths(floor, paths) {
		for (let comp of floor) // the comps that are not islands.
			add_ring_path(paths, comp.outer_cycle.edges)
		return paths
	}

	function add_skin_paths(floor, paths) {
		for (let comp of floor.comps)
			for (let c of comp.cycles)
				add_ring_path(paths, c.edges)
		return paths
	}

	function add_open_room_paths(floor, paths) {
		for (let c of floor.open_rooms) {
			add_ring_path(paths, c.edges)
			for (let comp of c.islands)
				add_ring_path(paths, comp.outer_cycle.edges)
		}
		return paths
	}

	// intersect upper open rooms with lower rooms to locate slab openings.
	function make_opening_paths(floor0, floor1, outline0) {
		let {intersect, difference, FillRule} = clipper2
		let EO = FillRule.EvenOdd
		outline0 ??= add_outline_paths(floor0, [])
		let rooms0 = difference(outline0, add_skin_paths(floor0, []), EO)
		return intersect(add_open_room_paths(floor1, []), rooms0, EO)
	}

	// the holes that the floor's objects cut in its walls, grouped by
	// height: [{sill, head, paths}, ...] with the grid paths of the holes.
	function make_hole_groups(floor) {
		let groups = map() // {'sill head' -> group}
		let box = [0, 0, 0, 0] // [x1, y1, x2, y2] of the hole
		for (let object of floor.objects) {
			let {in_wall, sill, head} = object_types[object.type]
			if (!in_wall || object.seg_i == null)
				continue
			let key = sill + ' ' + head
			let group = groups.get(key)
			if (!group) {
				group = {sill: sill, head: head, paths: []}
				groups.set(key, group)
			}
			let [x1, y1, x2, y2] = get_object_box(floor, object, box)
			add_ring_path(group.paths,
				[[x1, y1], [x2, y1], [x2, y2], [x1, y2]])
		}
		return Array.from(groups.values())
	}

	// test full rectangle coverage on the slab grid, including any holes.
	function is_rect_in_paths(paths, x1, y1, x2, y2) {
		let scale = prism_union.grid_scale
		let rect = [[
			{x: round(x1 * scale), y: round(y1 * scale)},
			{x: round(x2 * scale), y: round(y1 * scale)},
			{x: round(x2 * scale), y: round(y2 * scale)},
			{x: round(x1 * scale), y: round(y2 * scale)},
		]]
		return !clipper2.difference(rect, paths, clipper2.FillRule.EvenOdd).length
	}

	// the slab paths cover the edge m1..m2 on line c (vertical if is_v) on
	// side dir of the line (1: up, -1: down). Paths that only touch the line
	// count only on the dir side, so no test strip is needed.
	function is_slab_side_covered(paths, is_v, c, m1, m2, dir) {
		let scale = prism_union.grid_scale
		c = round(c * scale)
		m1 = round(m1 * scale)
		m2 = round(m2 * scale)
		let crossings = slab_crossings
		crossings.length = 0
		for (let path of paths) {
			for (let i = 0; i < path.length; i++) {
				let p = path[i], q = path[(i + 1) % path.length]
				let a1 = is_v ? p.x : p.y
				let a2 = is_v ? q.x : q.y
				let lo = min(a1, a2), hi = max(a1, a2)
				let is_crossing = dir > 0 ? lo <= c && c < hi
					: lo < c && c <= hi
				if (is_crossing)
					crossings.push(is_v ? p.y : p.x)
			}
		}
		crossings.sort((a, b) => a - b)
		let end = m1
		for (let i = 0; i < crossings.length; i += 2) {
			let lo = crossings[i], hi = crossings[i + 1]
			if (hi <= end)
				continue
			if (lo > end)
				return false
			end = hi
			if (end >= m2)
				return true
		}
		return false
	}

	// grid paths of the slab between floor0 below, which can be null, and
	// floor1 above. roof_paths0: the grid paths of floor0's roof areas.
	function slab_paths(floor0, floor1, roof_paths0, open_rooms) {
		let {union, difference, FillRule} = clipper2
		let EO = FillRule.EvenOdd
		let paths
		if (!floor0) {
			paths = add_outline_paths(floor1, [])
		} else {
			let outline0 = add_outline_paths(floor0, [])
			let outline1 = add_outline_paths(floor1, [])
			open_rooms ??= make_opening_paths(floor0, floor1, outline0)
			paths = difference(union(outline0, outline1, EO),
				[...open_rooms, ...roof_paths0], EO)
		}
		return paths
	}

	// make the faces of the walls, slabs and roofs of floors 0..top_floor,
	// tagged 'walls' (walls and slabs), 'roof', or 'wall_footprints'.
	// no_roof: leave out top_floor's roofs and terraces.
	// no_external_walls: replace top_floor's exterior walls with footprints.
	house.make_faces = function(top_floor, no_roof, no_external_walls) {
		let t0 = profile_time()
		let prisms = []
		let slab_t = house.slab_thickness
		let roof_t = house.roof_thickness
		let floors = house.floors
		let floor_n = top_floor.i + 1
		let {intersect, difference, FillRule} = clipper2
		let EO = FillRule.EvenOdd
		let footprint_paths
		if (no_external_walls) {
			let inner_paths = []
			for (let comp of top_floor) {
				let edges = poly2()
				edges.get_point = poly_get_point
				add_ring_path(inner_paths,
					comp.outer_cycle.offset(house.int_wall_thickness / 2, edges))
			}
			footprint_paths = difference(add_outline_paths(top_floor, []),
				inner_paths, EO)
		}

		// add a level prism of grid paths from z1 to z2.
		function add_level_prism(paths, z1, z2) {
			prisms.push({
				paths: paths,
				bottom: [0, 0, z1],
				top: [0, 0, z2],
				tag: 'walls',
			})
		}

		// add a roof body of grid paths with the plane on top, roof_thickness
		// thick at right angles to it.
		function add_roof_prism(paths, plane) {
			let [a, b, c] = plane
			prisms.push({
				paths: paths,
				bottom: [a, b, c - roof_t * sqrt(1 + a * a + b * b)],
				top: plane,
				tag: 'roof',
				is_cutter: true,
			})
		}

		// add the floor's wall prisms from its slab top up to top_z: the walls
		// minus the holes, plus the wall under and over each hole. Only inside
		// roof_paths with under_roof, else only outside.
		function add_wall_prisms(floor, geometry, roof_paths, top_z,
			under_roof
		) {
			let {cut_wall_paths, hole_groups} = geometry
			if (no_external_walls && floor == top_floor)
				cut_wall_paths = difference(cut_wall_paths, footprint_paths, EO)
			let clip = under_roof ? intersect : difference
			if (roof_paths.length)
				cut_wall_paths = clip(cut_wall_paths, roof_paths, EO)
			let bottom_z = floor.z + slab_t
			if (hole_groups.length) {
				for (let {sill, head, paths: hole_paths} of hole_groups) {
					let wall_paths = roof_paths.length
						? clip(hole_paths, roof_paths, EO) : hole_paths
					if (no_external_walls && floor == top_floor)
						wall_paths = difference(wall_paths, footprint_paths, EO)
					if (!wall_paths.length)
						continue
					if (sill > 0)
						add_level_prism(wall_paths, bottom_z,
							min(bottom_z + sill, top_z))
					if (bottom_z + head < top_z)
						add_level_prism(wall_paths, bottom_z + head, top_z)
				}
			}
			add_level_prism(cut_wall_paths, bottom_z, top_z)
		}

		// collect the roof areas of each floor and the terraces of top_floor.
		let roof_paths_by_floor = [] // [[path, ...], ...] grid paths
		let roof_faces_by_floor = [] // [faces, ...]
		let eave_sides_by_floor = [] // [[side, ...], ...] from make_roof_faces()
		let terrace_paths = empty_array // grid paths of top_floor's terraces
		for (let floor_i = 0; floor_i < floor_n; floor_i++) {
			let floor = floors[floor_i]

			// with no_roof, top_floor gets no roof areas and no terraces.
			if (floor == top_floor && no_roof) {
				roof_paths_by_floor.push(empty_array)
				eave_sides_by_floor.push(empty_array)
				roof_faces_by_floor.push(empty_array)
				continue
			}

			let roof_geometry = floor.make_roof_geometry()

			// top_floor's terraces get a slab on top (below). Other floors'
			// terraces get half-walls around them, on the slab above.
			if (floor == top_floor) {
				terrace_paths = roof_geometry.terrace_paths
			} else if (roof_geometry.half_wall_paths.length) {
				let z = floors[floor_i+1].z + slab_t
				add_level_prism(roof_geometry.half_wall_paths,
					z, z + house.half_wall_h)
			}

			roof_paths_by_floor.push(roof_geometry.roof_paths)
			eave_sides_by_floor.push(roof_geometry.eave_sides)
			roof_faces_by_floor.push(roof_geometry.roof_faces)
		}

		// walls: from the floor's slab top to the floor's top. Under its roofs,
		// up to the roof's highest point, then cut by the roof bodies.
		for (let floor_i = 0; floor_i < floor_n; floor_i++) {
			let floor = floors[floor_i]
			let geometry = floor.make_wall_geometry()
			let roof_paths = roof_paths_by_floor[floor_i]
			let top_z = floor.z + floor.h
			if (roof_paths.length) {
				let roof_z = max_face_z(roof_faces_by_floor[floor_i], -1/0)
				add_wall_prisms(floor, geometry, roof_paths, roof_z, true)
				add_wall_prisms(floor, geometry, roof_paths, top_z, false)
			} else {
				add_wall_prisms(floor, geometry, roof_paths, top_z)
			}
		}

		// slabs. Slab i is at the bottom of floor i.
		for (let i = 0; i < floor_n; i++) {
			let floor = floors[i]
			add_level_prism(
				slab_paths(floors[i-1], floor, roof_paths_by_floor[i-1]),
				floor.z, floor.z + slab_t)
		}

		// a slab on top of top_floor's terraces.
		if (terrace_paths.length) {
			let z = top_floor.z + top_floor.h
			add_level_prism(terrace_paths, z, z + slab_t)
		}

		// roofs: one body per face, with the face on top, roof_thickness thick
		// at right angles to it. It cuts the walls and slabs under it. Faces
		// with different pitches leave a step in the underside.
		for (let roof_faces of roof_faces_by_floor) {
			for (let face of roof_faces) {
				let paths = []
				for (let ring of face.rings)
					add_ring_path(paths, ring)
				add_roof_prism(paths, face.plane)
			}
		}

		// where the overhang strips of two perpendicular sloped sides with
		// different eave heights overlap, add a body with the lower eave's
		// plane to fill the gap under the higher eave. prism_union() keeps the
		// higher top.
		for (let floor_i = 0; floor_i < floor_n; floor_i++) {
			let sides = eave_sides_by_floor[floor_i]
			let side_planes = map() // {side -> plane of the side's face}
			for (let face of roof_faces_by_floor[floor_i])
				for (let side of face.sides)
					side_planes.set(side, face.plane)
			for (let i = 0; i < sides.length; i++) {
				for (let j = i+1; j < sides.length; j++) {
					let side1 = sides[i]
					let side2 = sides[j]
					if (side1.pitch == 90 || side2.pitch == 90
						|| !side1.nx == !side2.nx || side1.eave_z == side2.eave_z)
						continue
					// the strips' overlap. Strip: wall_c..c across, m1..m2 along.
					let x1 = -1/0, y1 = -1/0, x2 = 1/0, y2 = 1/0
					for (let side of [side1, side2]) {
						let c1 = min(side.wall_c, side.c)
						let c2 = max(side.wall_c, side.c)
						x1 = max(x1, side.nx ? c1 : side.m1)
						x2 = min(x2, side.nx ? c2 : side.m2)
						y1 = max(y1, side.nx ? side.m1 : c1)
						y2 = min(y2, side.nx ? side.m2 : c2)
					}
					if (x2 <= x1 || y2 <= y1)
						continue
					let plane = side_planes.get(
						side1.eave_z < side2.eave_z ? side1 : side2)
					if (!plane) // the lower eave's side has no face.
						continue
					add_roof_prism([[{x: x1, y: y1}, {x: x2, y: y1},
						{x: x2, y: y2}, {x: x1, y: y2}]], plane)
				}
			}
		}

		profile_time('prism.build', t0)
		let faces = prism_union(prisms)
		if (!no_external_walls)
			return faces

		// split the exposed slab top into floor and exterior wall footprints.
		let z = top_floor.z + slab_t
		let scale = prism_union.grid_scale
		let split_faces = []
		for (let face of faces) {
			let on_slab = face.tag == 'walls'
			for (let ring of face.rings)
				for (let p of ring)
					if (p[2] != z)
						on_slab = false
			let paths = []
			if (on_slab) {
				for (let ring of face.rings)
					add_ring_path(paths, ring)
				on_slab = clipper2.area(paths[0]) > 0
			}
			if (!on_slab) {
				split_faces.push(face)
				continue
			}
			for (let is_footprint of [false, true]) {
				let clipper = new clipper2.Clipper64()
				clipper.addSubject(paths)
				clipper.addClip(footprint_paths)
				let tree = new clipper2.PolyTree64()
				let op = is_footprint ? clipper2.ClipType.Intersection
					: clipper2.ClipType.Difference
				clipper.execute(op, EO, tree)
				for (let group of add_path_groups(tree, [])) {
					let rings = []
					for (let path of group) {
						let ring = []
						for (let p of path)
							ring.push([p.x / scale, p.y / scale, z])
						rings.push(ring)
					}
					split_faces.push({rings: rings,
						tag: is_footprint ? 'wall_footprints' : face.tag})
				}
			}
		}
		return split_faces
	}

	//// ROOM SIDES -----------------------------------------------------------

	// the room edge p1-p2 as a room side [dir, c, m1, m2], in out.
	function read_wall_side(p1, p2, out) {
		let is_v = p1[0] == p2[0]
		let m1 = is_v ? p1[1] : p1[0]
		let m2 = is_v ? p2[1] : p2[0]
		out[0] = is_v ? (m2 > m1 ? 3 : 1) : (m2 > m1 ? 2 : 0)
		out[1] = is_v ? p1[0] : p1[1]
		out[2] = m1
		out[3] = m2
		return out
	}

	// the rect of half sizes (hx, hy) around (x, y) overlaps the side along
	// its length.
	function wall_side_overlaps(side, x, y, hx, hy) {
		let is_v = side[0] % 2 == 1
		let along = is_v ? y : x
		let h_along = is_v ? hy : hx
		return along + h_along > min(side[2], side[3])
			&& along - h_along < max(side[2], side[3])
	}

	// the lower coordinate across the side of a (w, h) rect resting against
	// it in the room.
	function wall_side_min(side, w, h) {
		let [dir, c] = side
		let size = dir % 2 ? w : h
		return dir == 1 || dir == 2 ? c - size : c
	}

	//// OBJECTS --------------------------------------------------------------

	/// geometry queries ------------------------------------------------------

	// the room side [dir, c, m1, m2] within snap_d nearest to the rect of
	// half sizes (hx, hy) around (x, y), among the vertical (want_v) or
	// horizontal (want_h) sides overlapping it along. Stored in out if given,
	// else allocated only if found. The room is on the left of its sides
	// (m1 to m2), the wall on the right.
	function find_wall_side(floor, x, y, hx, hy, snap_d,
		want_v, want_h, out) {
		let min_gap = 1/0
		let found_side
		for (let side of floor.room_sides) {
			let is_v = side[0] % 2 == 1
			if (is_v ? !want_v : !want_h)
				continue
			if (!wall_side_overlaps(side, x, y, hx, hy))
				continue
			let gap = abs(wall_side_min(side, 2 * hx, 2 * hy)
				- (is_v ? x - hx : y - hy))
			if (gap <= snap_d && gap < min_gap) {
				min_gap = gap
				found_side = array_set(found_side ?? out ?? [], side)
			}
		}
		return found_side
	}

	// the rect of half sizes (hx, hy) around (x, y) is inside the rooms
	// (touching is ok): no side crosses it and its centre is inside an odd
	// number of room rings.
	function is_rect_in_rooms(floor, x, y, hx, hy) {
		let is_odd = false
		for (let side of floor.room_sides) {
			let [dir, c, m1, m2] = side
			let is_v = dir % 2 == 1
			let m_lo = min(m1, m2)
			let m_hi = max(m1, m2)
			let across = is_v ? x : y
			let h_across = is_v ? hx : hy
			if (c > across - h_across && c < across + h_across
				&& wall_side_overlaps(side, x, y, hx, hy)
			)
				return false
			if (is_v && c > x && m_lo <= y && y < m_hi)
				is_odd = !is_odd
		}
		return is_odd
	}

	/// object coordinates ----------------------------------------------------

	// the rotation matrix for rot degrees (one reused matrix). Quarter turns
	// are rounded to keep wall alignment exact.
	function object_rotation(rot) {
		let m = object_matrix.reset().rotate(-rot * rad)
		if (rot % 90 == 0) {
			m[0] = round(m[0]); m[1] = round(m[1])
			m[3] = round(m[3]); m[4] = round(m[4])
		}
		return m
	}

	// convert a displacement from object coordinates to plan coordinates.
	function object_vector_to_plan(object, x, y, out) {
		return object_point.set(x, y).transform(object_rotation(object.rot), out)
	}

	// convert a displacement from plan coordinates to object coordinates.
	function plan_vector_to_object(object, x, y, out) {
		return object_point.set(x, y).transform(object_rotation(-object.rot),
			out)
	}

	// return the object's plan bounding box [x1, y1, x2, y2]: the type's own
	// box, or its local box with its min corner at object.x, object.y. Swap
	// width and length for quarter turns. For diagonal chairs, use the same
	// box as before the additional 45-degree turn.
	function get_object_box(plan, object, out) {
		let object_type = object_types[object.type]
		if (object_type.box)
			return object_type.box(plan, object, out)
		let [x1, y1, x2, y2] = object_type.local_box(plan, object, out)
		let w = x2 - x1, l = y2 - y1
		let is_turned = object.rot % 180 >= 90
		out[0] = object.x
		out[1] = object.y
		out[2] = object.x + (is_turned ? l : w)
		out[3] = object.y + (is_turned ? w : l)
		return out
	}

	// return the plan point of the object's local (0, 0). The type's local box
	// turns by rot around the centre of the plan box, so for quarter turns
	// (0, 0) is a corner of the plan box.
	function get_object_origin(plan, object, out) {
		let [x1, y1, x2, y2] = get_object_box(plan, object, origin_box)
		let [lx1, ly1, lx2, ly2] = object_types[object.type]
			.local_box(plan, object, origin_local_box)
		object_vector_to_plan(object,
			(lx1 + lx2) / 2,
			(ly1 + ly2) / 2, out)
		return out.set(
			(x1 + x2) / 2 - out[0],
			(y1 + y2) / 2 - out[1])
	}

	// local box of a w by l rectangle.
	function rect_local_box(plan, object, out) {
		out[0] = 0
		out[1] = 0
		out[2] = object.w
		out[3] = object.l
		return out
	}

	function square_local_box(plan, object, out) {
		out[0] = 0
		out[1] = 0
		out[2] = object.w
		out[3] = object.w
		return out
	}

	// convert a point from object coordinates to plan coordinates.
	function object_to_plan(plan, object, x, y, out) {
		let [ox, oy] = get_object_origin(plan, object, origin_point)
		let m = object_rotation(object.rot).translate(ox, oy)
		return object_point.set(x, y).transform(m, out)
	}

	// convert a point from plan coordinates to object coordinates.
	function plan_to_object(plan, object, x, y, out) {
		let [ox, oy] = get_object_origin(plan, object, origin_point)
		return plan_vector_to_object(object, x - ox, y - oy, out)
	}

	// calculate a plan bounding box after rotating local bounds by rot degrees
	// and translating their origin to plan coordinates (x, y).
	function rotated_box(x, y, bounds, rot, out) {
		let m = object_rotation(rot).translate(x, y)
		let [x1, y1, x2, y2] = bounds
		let hx = (x2 - x1) / 2
		let hy = (y2 - y1) / 2
		object_point.set(
			(x1 + x2) / 2,
			(y1 + y2) / 2
		).transform(m)
		let wx = abs(m[0]) * hx + abs(m[3]) * hy
		let wy = abs(m[1]) * hx + abs(m[4]) * hy
		out[0] = object_point[0] - wx
		out[1] = object_point[1] - wy
		out[2] = object_point[0] + wx
		out[3] = object_point[1] + wy
		return out
	}

	/// rectangle resizing ----------------------------------------------------

	// return the allowed size nearest to size without exceeding max_size.
	// Accept a list or range of sizes. Return null if no allowed size fits.
	// With nosnap, allow any whole size between the smallest and the largest.
	function snap_object_size(sizes, size, max_size, nosnap) {
		if (nosnap) {
			let lo = isarray(sizes) ? min(...sizes) : sizes.min
			let hi = isarray(sizes) ? max(...sizes) : sizes.max ?? 1/0
			let size1 = min(round(clamp(size, lo, hi)), Math.floor(max_size))
			return size1 < lo ? null : size1
		}
		if (isarray(sizes)) {
			let size1 = null
			for (let size2 of sizes)
				if (size2 <= max_size
					&& (size1 == null || abs(size2 - size) < abs(size1 - size))
				)
					size1 = size2
			return size1
		}
		let range = sizes
		size = clamp(size, range.min, range.max ?? 1/0)
		let size1 = range.min
			+ round((size - range.min) / range.step) * range.step
		if (size1 > max_size)
			size1 = range.min
				+ Math.floor((max_size - range.min) / range.step) * range.step
		return size1 < range.min ? null : size1
	}

	// resize the rectangular object while keeping the opposite end fixed.
	// When dragging the end with the smaller plan coordinate, update x or y too.
	function start_resize_rect(plan, object, side, axis = 'w') {
		let object_type = object_types[object.type]
		let is_l = axis == 'l'
		// convert the direction of the dragged end to plan coordinates.
		let [ux, uy] = object_vector_to_plan(object,
			is_l ? 0 : side, is_l ? side : 0, object_point1)
		let [x1, y1, x2, y2] = get_object_box(plan, object, box)
		let size0 = ux ? x2 - x1 : y2 - y1
		let x0 = object.x, y0 = object.y
		let sizes = object_type.sizes[axis]
		let limit = object_type.limit_size
		let max_size = limit ? limit(plan, object, ux, uy) : 1/0
		let snap = is_l ? object_type.snap_l : null
		return {resize: function(dx, dy, snap_d = 0, nosnap = false) {
			let size = snap_object_size(sizes, size0 + dx * ux + dy * uy,
				max_size, nosnap)
			if (size == null)
				return
			if (snap)
				size = snap(plan, object, size, snap_d)
			object[axis] = size
			object.x = x0 + min(ux, 0) * (size - size0)
			object.y = y0 + min(uy, 0) * (size - size0)
		}}
	}

	function start_resize_square(plan, object, side, axis = 'w') {
		let w0 = object.w, x0 = object.x, y0 = object.y
		let is_l = axis == 'l'
		let [ux, uy] = object_vector_to_plan(object,
			is_l ? 0 : side, is_l ? side : 0, object_point1)
		let sizes = object_types[object.type].sizes.w
		return {resize: function(dx, dy, snap_d, nosnap = false) {
			let w = snap_object_size(sizes, w0 + 2 * (dx * ux + dy * uy),
				1/0, nosnap)
			object.w = w
			object.x = x0 - (w - w0) / 2
			object.y = y0 - (w - w0) / 2
		}}
	}

	/// window and door -------------------------------------------------------

	// test whether the opening runs along the plan y axis.
	function opening_is_v(object) {
		return object.rot % 180 == 90
	}

	// compare positions of openings on the same wall segment. Their x
	// coordinates match on a vertical wall; their y coordinates match
	// otherwise.
	function compare_seg_objects(object1, object2) {
		return object1.x - object2.x || object1.y - object2.y
	}

	// the opening's plan box from its start on the wall line: object.w along
	// the wall, face to face across it. Off a wall: exterior thickness,
	// centred on the line.
	function opening_box(plan, object, out) {
		let is_v = opening_is_v(object)
		let a1 = -house.ext_wall_thickness / 2
		let a2 = -a1
		if (object.seg_i != null) {
			let seg = plan.segs[object.seg_i]
			a1 = seg.wall_a1 - seg.axis
			a2 = seg.wall_a2 - seg.axis
		}
		out[0] = is_v ? object.x + a1 : object.x
		out[1] = is_v ? object.y : object.y + a1
		out[2] = is_v ? object.x + a2 : object.x + object.w
		out[3] = is_v ? object.y + object.w : object.y + a2
		return out
	}

	// local box: the width along the wall and its thickness across it.
	function opening_local_box(plan, object, out) {
		let [x1, y1, x2, y2] = opening_box(plan, object, out)
		let t = opening_is_v(object) ? x2 - x1 : y2 - y1
		out[0] = 0; out[1] = 0
		out[2] = object.w; out[3] = t
		return out
	}

	// snap the opening to the nearest wall that its box touches and that has
	// space, keeping the box centre along the wall, turning it if needed.
	// Else leave it in place. Returns the snapped axes (1: x, 2: y): 3 on a
	// wall, 0 off.
	function place_opening(plan, object) {

		// the nearest seg that the box touches with space for the opening.
		// The box centre is (cx, cy).
		let [x1, y1, x2, y2] = get_object_box(plan, object, box)
		let cx = (x1 + x2) / 2
		let cy = (y1 + y2) / 2
		let w = object.w
		let is_v0 = opening_is_v(object)
		let half_t = (is_v0 ? x2 - x1 : y2 - y1) / 2
		object.seg_i = null
		let seg_i1
		let m1
		let min_d = 1/0
		for (let seg_i = 0; seg_i < plan.segs.length; seg_i++) {
			let seg = plan.segs[seg_i]

			// skip segs whose wall the box doesn't touch, or farther than the
			// nearest so far. m: the start along the seg, centred on the box.
			let is_v = seg.is_v
			let ca = is_v ? cx : cy
			let cm = is_v ? cy : cx
			let gap_a = max(seg.wall_a1 - ca, 0, ca - seg.wall_a2)
			let gap_m = max(seg.wall_m1 - cm, 0, cm - seg.wall_m2)
			if (gap_a > half_t || gap_m > w / 2)
				continue
			let d = Math.hypot(gap_a, gap_m)
			if (d > min_d)
				continue
			let m = round(cm - w / 2)

			// the other openings on seg, in order along it.
			let seg_objects = []
			for (let object1 of plan.objects)
				if (object1 != object && object1.seg_i == seg_i)
					seg_objects.push(object1)
			seg_objects.sort(compare_seg_objects)

			// the start nearest to m where the opening fits between the
			// others, or null.
			let fit_m
			let lo = seg.wall_m1
			for (let i = 0; i <= seg_objects.length; i++) {
				let object1 = seg_objects[i]
				let hi = seg.wall_m2
				if (object1)
					hi = is_v ? object1.y : object1.x
				let m2 = hi - object.w
				if (lo <= m2) {
					let m_gap = clamp(m, lo, m2)
					if (fit_m == null || abs(m_gap - m) < abs(fit_m - m))
						fit_m = m_gap
				}
				if (object1)
					lo = (is_v ? object1.y : object1.x) + object1.w
			}
			if (fit_m == null)
				continue

			// the nearest segment with space so far.
			min_d = d
			seg_i1 = seg_i
			m1 = fit_m
		}

		// on a wall: on the floor, along the wall, at the found start.
		object.on_floor = seg_i1 != null
		if (object.on_floor) {
			let seg1 = plan.segs[seg_i1]
			object.seg_i = seg_i1
			if (opening_is_v(object) != seg1.is_v) // turn along the wall.
				object.rot = seg1.is_v ? 90 : 0
			object.x = seg1.is_v ? seg1.axis : m1
			object.y = seg1.is_v ? m1 : seg1.axis
		} else {
			object.x = is_v0 ? cx : cx - w / 2
			object.y = is_v0 ? cy - w / 2 : cy
		}
		return object.on_floor ? 3 : 0
	}

	// return the maximum width while keeping the opposite end fixed.
	// Stop at the next opening or wall endpoint in the resize direction.
	// Return 1/0 if the opening is not on a wall.
	function limit_opening_w(plan, object, ux, uy) {
		let seg_i = object.seg_i
		if (seg_i == null)
			return 1/0
		let seg = plan.segs[seg_i]
		let is_v = seg.is_v
		let dir = is_v ? uy : ux // resize direction along the wall
		let m = is_v ? object.y : object.x
		let end_m = dir > 0 ? m : m + object.w // the fixed end
		let limit_m = dir > 0 ? seg.wall_m2 : seg.wall_m1
		for (let object1 of plan.objects) {
			if (object1 == object || object1.seg_i != seg_i)
				continue
			let m1 = is_v ? object1.y : object1.x
			let edge_m = dir > 0 ? m1 : m1 + object1.w // its near end
			if (dir * (edge_m - end_m) >= 0 && dir * (edge_m - limit_m) < 0)
				limit_m = edge_m
		}
		return dir * (limit_m - end_m)
	}

	object_types.window = {
		w: 1200,
		sill: 900, // height above the top of the slab, in mm
		head: 2100,
		in_wall: true,
		sizes: {w: {min: 300, step: 1}},
		place: place_opening,
		limit_size: limit_opening_w,
		box: opening_box,
		local_box: opening_local_box,
		start_resize: start_resize_rect,
	}

	object_types.door = {
		w: 900,
		sill: 0, // height above the top of the slab, in mm
		head: 2100,
		fields: {mirror: false}, // false: use the unmirrored door drawing
		in_wall: true,
		sizes: {w: {min: 600, max: 1100, step: 100}},
		place: place_opening,
		limit_size: limit_opening_w,
		box: opening_box,
		local_box: opening_local_box,
		start_resize: start_resize_rect,
	}

	/// furniture -------------------------------------------------------------

	// snap the furniture's snap_faces to room walls within snap_d, turning it
	// around its centre if needed; the turn stays after leaving the wall.
	// Returns the snapped axes: 1 for side_x, 2 for side_y.
	function place_furniture(plan, object, snap_d, snap_margin = 0) {

		// forget the previous snaps.
		let object_type = object_types[object.type]
		let faces = object_type.snap_faces
		let side0 = object.snap_side
		object.snap_side = null
		object.side_x = null
		object.side_y = null

		if (faces) {

			// find a room side and rotation that put a snap face against it.
			// The previous side wins unless another is nearer by snap_margin.
			let [x1, y1, x2, y2] = get_object_box(plan, object, box)
			let cx = (x1 + x2) / 2, cy = (y1 + y2) / 2
			let [lx1, ly1, lx2, ly2] = object_type.local_box(plan, object, box)
			let w = lx2 - lx1, h = ly2 - ly1
			let min_gap = 1/0
			let found_side, found_rot
			let found_old = false
			for (let side of plan.room_sides) {
				let [dir, c, m1, m2] = side
				let is_v = dir % 2 == 1
				let face = (dir - object.rot / 90 + 4) % 4
				let rot = faces.includes(face) ? object.rot
					: (dir - faces[0] + 4) % 4 * 90
				let is_turned = rot % 180 == 90
				let hx = (is_turned ? h : w) / 2
				let hy = (is_turned ? w : h) / 2
				if (!wall_side_overlaps(side, cx, cy, hx, hy))
					continue
				let gap = abs(wall_side_min(side, 2 * hx, 2 * hy)
					- (is_v ? cx - hx : cy - hy))
				if (gap > snap_d)
					continue
				let is_old = side0 && side0[0] == dir && side0[1] == c
					&& side0[2] == m1 && side0[3] == m2
				if (is_old)
					gap -= snap_margin
				let is_old_tie = gap == min_gap && is_old && !found_old
				if (gap < min_gap || is_old_tie) {
					min_gap = gap
					found_side = array_set(found_side ?? [], side)
					found_rot = rot
					found_old = is_old
				}
			}

			if (found_side) {

				// turn the box around its centre.
				object.rot = found_rot
				let [bx1, by1, bx2, by2] = get_object_box(plan, object, box)
				let w = bx2 - bx1, h = by2 - by1
				object.x = round(cx - w / 2)
				object.y = round(cy - h / 2)
				object.snap_side = found_side

				// snap to the chosen wall, then to the nearest perpendicular wall.
				rest_on_side(plan, object, found_side, w, h)
				let is_x = found_side[0] % 2 == 1
				let side = find_wall_side(plan, object.x + w / 2,
					object.y + h / 2, w / 2, h / 2, snap_d, !is_x, is_x)
				if (side)
					rest_on_side(plan, object, side, w, h)
			}
		}

		return (object.side_x ? 1 : 0) | (object.side_y ? 2 : 0)
	}

	// set on_floor according to whether the whole box fits inside the rooms.
	function fix_placed_furniture(plan, object) {
		// on the floor: the whole box is inside the rooms.
		let [x1, y1, x2, y2] = get_object_box(plan, object, box)
		object.on_floor = is_rect_in_rooms(plan, (x1 + x2) / 2, (y1 + y2) / 2,
			(x2 - x1) / 2, (y2 - y1) / 2)
	}

	// move the object against the room side and record it in side_x or
	// side_y. w and h are the object's width and height along the plan axes.
	function rest_on_side(plan, object, side, w, h) {
		if (side[0] % 2) {
			object.side_x = side
			object.x = wall_side_min(side, w, h)
		} else {
			object.side_y = side
			object.y = wall_side_min(side, w, h)
		}
	}

	// return the maximum width or length while keeping the opposite end fixed.
	// Stop at the nearest room wall in the resize direction.
	// Return 1/0 if the furniture is not on the floor.
	function limit_furniture_size(plan, object, ux, uy) {
		if (!object.on_floor)
			return 1/0

		// the resize direction along the plan axes and the fixed end.
		let is_x = !!ux // resize along plan x
		let dir = ux || uy
		let [x1, y1, x2, y2] = get_object_box(plan, object, box)
		let end = dir > 0 ? (is_x ? x1 : y1) : (is_x ? x2 : y2) // fixed end

		// the nearest room side across the resize axis, beyond the fixed end.
		let x = (x1 + x2) / 2, y = (y1 + y2) / 2
		let hx = (x2 - x1) / 2, hy = (y2 - y1) / 2
		let limit_c = dir * (1/0)
		for (let room_side of plan.room_sides) {
			if ((room_side[0] % 2 == 1) != is_x)
				continue
			if (!wall_side_overlaps(room_side, x, y, hx, hy))
				continue
			let c = room_side[1]
			if (dir * (c - end) > 0 && dir * (c - limit_c) < 0)
				limit_c = c
		}
		return dir * (limit_c - end)
	}

	/// bed -------------------------------------------------------------------

	object_types.bed = {
		w: 1400,
		fields: {l: 2000},
		sizes: {w: [900, 1400, 1600, 1800], l: [1900, 2000]},
		snap_faces: [0], // snap the head of the bed to walls
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		limit_size: limit_furniture_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	/// bathtub ---------------------------------------------------------------

	object_types.bathtub = {
		w: 750,
		fields: {l: 1700},
		sizes: {
			w: {min:  600, max: 1200, step: 50},
			l: {min: 1200, max: 2200, step: 50},
		},
		snap_faces: [0, 1, 2, 3],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		limit_size: limit_furniture_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	/// wardrobe --------------------------------------------------------------

	object_types.wardrobe = {
		w: 1800,
		fields: {l: 600},
		sizes: {
			w: {min:  400, max: 4000, step: 50},
			l: {min:  400, max: 1000, step: 50},
		},
		snap_faces: [0],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		limit_size: limit_furniture_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	/// fridge ----------------------------------------------------------------

	object_types.fridge = {
		w: 600,
		fields: {l: 650},
		sizes: {
			w: {min:  450, max: 1200, step: 50},
			l: {min:  450, max:  900, step: 50},
		},
		snap_faces: [0],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		limit_size: limit_furniture_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	/// rug -------------------------------------------------------------------

	object_types.rug = {
		w: 2000,
		fields: {l: 3000},
		sizes: {
			w: {min:  400, max: 6000, step: 50},
			l: {min:  400, max: 6000, step: 50},
		},
		z_index: -1,
		snap_faces: [0, 1, 2, 3],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		limit_size: limit_furniture_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	/// potted plant ----------------------------------------------------------

	object_types.potted_plant = {
		w: 600,
		allow: INDOOR | OUTDOOR,
		fields: {plant_name: 'rosette'},
		sizes: {w: {min: 200, max: 2000, step: 50}},
		snap_faces: [0, 1, 2, 3],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		local_box: square_local_box,
		start_resize: start_resize_square,
	}

	/// bathroom sink ---------------------------------------------------------

	object_types.bathroom_sink = {
		w: 600,
		fields: {l: 450},
		sizes: {
			w: {min:  350, max: 1200, step: 50},
			l: {min:  300, max:  700, step: 10},
		},
		snap_faces: [0],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		limit_size: limit_furniture_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	/// couch -----------------------------------------------------------------

	object_types.couch = {
		w: 2000,
		fields: {l: 900, futon_side: 0, futon_length: 0},
		sizes: {
			w: {min:  800, max: 3200, step: 50},
			l: {min:  750, max: 1200, step: 50},
			futon_length: {min: 0, max: 1000, step: 50},
		},
		snap_faces: [0],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		local_box: couch_local_box,
		start_resize: start_resize_couch,
	}

	function couch_local_box(plan, object, out) {
		rect_local_box(plan, object, out)
		out[3] += object.futon_length
		return out
	}

	function start_resize_couch(plan, object, side, axis) {
		let is_futon = abs(side) == 2
		let field = is_futon ? 'futon_length' : axis
		let size0 = object[field], x0 = object.x, y0 = object.y
		let extent0 = size0
		if (is_futon && sign(side) != object.futon_side)
			size0 = 0
		let [ux, uy] = object_vector_to_plan(object,
			axis == 'w' ? side : 0, axis == 'l' ? 1 : 0,
			object_point1)
		let max_size = limit_furniture_size(plan, object, ux, uy)
		if (axis == 'l')
			max_size -= is_futon ? object.l : object.futon_length
		let sizes = object_types.couch.sizes[field]
		return {resize: function(dx, dy, snap_d, nosnap = false) {
			let size = snap_object_size(sizes, size0 + dx * ux + dy * uy,
				max_size, nosnap)
			if (size == null)
				return
			object[field] = size
			if (is_futon)
				object.futon_side = size ? sign(side) : 0
			object.x = x0 + min(ux, 0) * (size - extent0)
			object.y = y0 + min(uy, 0) * (size - extent0)
		}}
	}

	/// chair -----------------------------------------------------------------

	object_types.chair = {
		w: 450,
		fields: {l: 450},
		snap_faces: [0], // snap the back of the chair to walls
		place: place_chair,
		fix_placed: fix_placed_furniture,
		local_box: rect_local_box,
	}

	// call place_furniture(), then turn the chair diagonally if it is in a
	// corner. Point its back towards the corner. Keep its plan box square.
	function place_chair(plan, object, snap_d, snap_margin = 0) {
		let fixed_axes = place_furniture(plan, object, snap_d, snap_margin)
		let {side_x, side_y} = object
		if (!(side_x && side_y))
			return fixed_axes
		let [dir_x, wall_x, y1, y2] = side_x
		let [dir_y, wall_y, x1, x2] = side_y
		// check that both wall faces end at their shared corner.
		if (
			!(y1 == wall_y || y2 == wall_y) ||
			!(x1 == wall_x || x2 == wall_x)
		)
			return fixed_axes
		object.rot = dir_x * 90 + (dir_x == dir_y + 1 ? -45 : 45)
		return fixed_axes
	}

	/// wc --------------------------------------------------------------------

	object_types.wc = {
		w: 400,
		fields: {l: 700},
		snap_faces: [0], // snap the toilet tank to walls
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		local_box: rect_local_box,
	}

	/// round table -----------------------------------------------------------

	function round_table_local_box(plan, object, out) {
		out[0] = 0
		out[1] = 0
		out[2] = object.w + 750
		out[3] = object.w + 750
		return out
	}

	object_types.round_table = {
		w: 1200,
		sizes: {w: {min: 800, max: 2000, step: 50}},
		snap_faces: [0, 1, 2, 3],
		place: place_furniture,
		fix_placed: fix_placed_furniture,
		local_box: round_table_local_box,
		start_resize: start_resize_square,
	}

	/// rectangular table -----------------------------------------------------

	object_types.rect_table = {
		w: 1600,
		fields: {l: 900},
		sizes: {
			w: {min: 500, max: 3000, step: 50},
			l: {min: 500, max: 1500, step: 50},
		},
		snap_faces: [0, 1, 2, 3],
		place: place_furniture,
		fix_placed: fix_placed_rect_table,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	function fix_placed_rect_table(plan, object) {
		fix_placed_furniture(plan, object)
		// find blocked_sides which hides chairs on sides too close to walls.
		// blocked_sides is table-local 0 top, 1 right, 2 bottom, 3 left.
		let chair_depth = 500
		let blocked_sides = 0
		if (object.on_floor) {
			let [ox, oy] = get_object_origin(plan, object, origin_point)
			for (let k = 0; k < 4; k++) {
				let bounds = rect_local_box(plan, object, local_box)
				if (k == 0) {
					bounds[3] = 0
					bounds[1] = -chair_depth
				} else if (k == 1) {
					bounds[0] = object.w
					bounds[2] = object.w + chair_depth
				} else if (k == 2) {
					bounds[1] = object.l
					bounds[3] = object.l + chair_depth
				} else {
					bounds[2] = 0
					bounds[0] = -chair_depth
				}
				let [x1, y1, x2, y2] = rotated_box(ox, oy, bounds,
					object.rot, box)
				if (!is_rect_in_rooms(plan,
						(x1 + x2) / 2, (y1 + y2) / 2,
						(x2 - x1) / 2, (y2 - y1) / 2))
					blocked_sides |= 1 << k
			}
		}
		object.blocked_sides = blocked_sides
	}

	/// countertop ------------------------------------------------------------

	object_types.countertop = {
		fields: {contour: [0, 600, 0, 0, 1800, 0, 1800, 600]},
		place: place_countertop,
		fix_placed: fix_placed_countertop,
		local_box: countertop_local_box,
		start_resize: start_resize_countertop,
	}

	// contour contains clockwise local coordinates [x, y, ...]. The two free
	// ends start at coordinate offsets 0 and contour.length / 2.
	function countertop_local_box(plan, object, out) {
		let a = object.contour
		let x1 =  1/0
		let y1 =  1/0
		let x2 = -1/0
		let y2 = -1/0
		for (let i = 0; i < a.length; i += 2) {
			x1 = min(x1, a[i]); y1 = min(y1, a[i+1])
			x2 = max(x2, a[i]); y2 = max(y2, a[i+1])
		}
		out[0] = x1
		out[1] = y1
		out[2] = x2
		out[3] = y2
		return out
	}

	function get_countertop_points(plan, object, out) {
		let a = object.contour
		let [ox, oy] = get_object_origin(plan, object, object_point1)
		out.length = a.length
		for (let i = 0; i < a.length; i += 2) {
			let [dx, dy] = object_vector_to_plan(object, a[i], a[i+1], object_point1)
			out[i  ] = ox + dx
			out[i+1] = oy + dy
		}
		return out
	}

	function split_countertop_rects(points, out) {
		let n = points.length
		let ys = [], xs = []
		out.length = 0
		for (let i = 1; i < n; i += 2)
			ys.push(points[i])
		ys.sort((a, b) => a - b)
		for (let k = 1; k < ys.length; k++) {
			let y1 = ys[k-1]
			let y2 = ys[k]
			let y = (y1 + y2) / 2
			if (y1 == y2)
				continue
			xs.length = 0
			for (let i = 0; i < n; i += 2) {
				let j = (i+2) % n
				if ((points[i+1] > y) != (points[j+1] > y))
					xs.push(points[i])
			}
			xs.sort((a, b) => a - b)
			for (let i = 0; i < xs.length; i += 2)
				if (xs[i] != xs[i+1])
					out.push(xs[i], y1, xs[i+1], y2)
		}
		return out
	}

	function get_object_rects(plan, object, out) {
		if (object.type == 'countertop') {
			let points = get_countertop_points(plan, object, [])
			return split_countertop_rects(points, out)
		} else if (object.type == 'couch') {
			let rot = Math.floor(object.rot / 90) * 90
			let [bx1, by1, bx2, by2] = get_object_box(plan, object, box)
			let ox = rot ==  90 || rot == 180 ? bx2 : bx1
			let oy = rot == 180 || rot == 270 ? by2 : by1
			rect_local_box(plan, object, local_box)
			rotated_box(ox, oy, local_box, rot, out)
			out.length = 4
			if (object.futon_length) {
				let n = clamp(round((object.w - 200) / 600), 1, 4)
				let seat_w = (object.w - 200) / n
				local_box[0] = object.futon_side < 0
					? 0 : object.w - 100 - seat_w
				local_box[1] = object.l
				local_box[2] = object.futon_side < 0
					? 100 + seat_w : object.w
				local_box[3] = object.l + object.futon_length
				let [x1, y1, x2, y2] = rotated_box(ox, oy,
					local_box, rot, box)
				out.push(x1, y1, x2, y2)
			}
			return out
		} else {
			get_object_box(plan, object, out)
			out.length = 4
			return out
		}
	}

	function place_countertop(plan, object, snap_d) {
		let points = get_countertop_points(plan, object, [])
		let n = points.length
		object.side_x = null; object.side_y = null
		for (let axis = 0; axis < 2; axis++) {
			let shift = 0, gap = snap_d, found
			for (let i = 0; i < n; i += 2) {
				let j = (i+2) % n
				let x = (points[i] + points[j]) / 2
				let y = (points[i+1] + points[j+1]) / 2
				let hx = abs(points[i] - points[j]) / 2
				let hy = abs(points[i+1] - points[j+1]) / 2
				if (axis ? hy != 0 : hx != 0)
					continue
				let side = find_wall_side(plan, x, y, hx, hy, gap,
					!axis, !!axis)
				if (side) {
					shift = side[1] - (axis ? y : x)
					gap = abs(shift)
					found = side
				}
			}
			if (axis) { object.y += shift; object.side_y = found ?? null }
			else { object.x += shift; object.side_x = found ?? null }
			for (let i = axis; i < n; i += 2)
				points[i] += shift
		}
		return (object.side_x ? 1 : 0) | (object.side_y ? 2 : 0)
	}

	function fix_placed_countertop(plan, object) {
		let points = get_countertop_points(plan, object, [])
		let rects = split_countertop_rects(points, [])
		object.on_floor = true
		for (let i = 0; i < rects.length; i += 4) {
			let x1 = rects[i], y1 = rects[i+1]
			let x2 = rects[i+2], y2 = rects[i+3]
			if (!is_rect_in_rooms(plan, (x1 + x2) / 2, (y1 + y2) / 2,
				(x2 - x1) / 2, (y2 - y1) / 2)) {
				object.on_floor = false
				return
			}
		}
	}

	// encode a handle as edge_index * 3 + zone + 1.
	// zone is 0 for the middle, 1 for the start and 2 for the end of the edge.
	function get_countertop_edge(object, handle, out) {
		let a = object.contour, n = a.length / 2
		let i = floor((handle-1) / 3), zone = (handle-1) % 3
		let p = i*2, q = (p+2) % a.length
		let ux = sign(a[q] - a[p]), uy = sign(a[q+1] - a[p+1])
		let length = abs(a[q] - a[p]) + abs(a[q+1] - a[p+1])
		let start = i == 1 || i == n/2+1
		let end = i == n-1 || i == n/2-1
		let prev = (p+a.length-2) % a.length, next = (q+2) % a.length
		let w1 = start ? abs(a[p]-a[prev]) + abs(a[p+1]-a[prev+1]) : 0
		let w2 = end ? abs(a[q]-a[next]) + abs(a[q+1]-a[next+1]) : 0
		w1 = min(w1, end ? floor(length/2) : length)
		w2 = min(w2, start ? floor(length/2) : length)
		let lo = zone == 1 ? 0 : zone == 2 ? length-w2 : w1
		let hi = zone == 1 ? w1 : zone == 2 ? length : length-w2
		out[0] = a[p] + ux*lo; out[1] = a[p+1] + uy*lo
		out[2] = a[p] + ux*hi; out[3] = a[p+1] + uy*hi
		return hi > lo ? out : null
	}

	const countertop_depth_range = {min: 400, max: 1200, step: 50}

	function start_resize_countertop(plan, object, handle) {

		// the contour at the press, the dragged edge i..j, the handle's part
		// of it and its outward normal.
		let a = object.contour.slice(), n = a.length
		let i = floor((handle-1) / 3)*2, j = (i+2) % n
		let zone = (handle-1) % 3
		let nx = sign(a[j+1]-a[i+1]), ny = -sign(a[j]-a[i])
		let [x1, y1, x2, y2] = get_countertop_edge(object, handle, [])
		let [ox, oy] = get_object_origin(plan, object, object_point1)

		// how far the edge can move before it passes its neighbours' ends,
		// and the countertop's depth across it.
		let prev = (i+n-2) % n, next = (j+2) % n
		let l1 = (a[i]-a[prev])*nx + (a[i+1]-a[prev+1])*ny
		let l2 = (a[j]-a[next])*nx + (a[j+1]-a[next+1])*ny
		let min_d = max(l1 >= 0 ? -l1 : -1/0,
			l2 >= 0 ? -l2 : -1/0)
		let max_d = min(l1 < 0 ? -l1 : 1/0, l2 < 0 ? -l2 : 1/0)
		let is_depth = !zone && i != 0 && i != n/2
		let opposite = (n-i) % n
		let depth = (a[i]-a[opposite])*nx + (a[i+1]-a[opposite+1])*ny
		let s = {edge_i: null} // the moved edge's index in contour, or null
		s.resize = function(dx, dy, snap_d = 0, nosnap = false) {

			// the pointer's displacement across the edge.
			let [local_dx, local_dy] = plan_vector_to_object(object,
				dx, dy, object_point1)
			let d = round(local_dx*nx + local_dy*ny)

			// snap the moved edge to the nearest room side across it.
			if (snap_d > 0 && !(is_depth && !nosnap)) {
				let [ux, uy] = object_vector_to_plan(object, nx, ny, object_point1)
				let [mx, my] = object_vector_to_plan(object,
					(x1+x2)/2, (y1+y2)/2, object_point1)
				let hx = abs(x2-x1)/2, hy = abs(y2-y1)/2
				if (object.rot % 180) { let h = hx; hx = hy; hy = h }
				let x = ox+mx+ux*d
				let y = oy+my+uy*d
				let is_x = !!ux
				let across = is_x ? x : y
				let min_gap = snap_d, shift = 0
				for (let side of plan.room_sides) {
					if ((side[0] % 2 == 1) != is_x)
						continue
					if (!wall_side_overlaps(side, x, y, hx, hy))
						continue
					let gap = side[1] - across
					if (abs(gap) <= min_gap) {
						min_gap = abs(gap)
						shift = (ux || uy) * gap
					}
				}
				d += shift
			}

			// keep the edge between its neighbours' ends; snap the depth.
			if (!zone) {
				d = clamp(d, min_d, max_d)
				if (is_depth && !nosnap) {
					let size = snap_object_size(countertop_depth_range, depth+d,
						depth+max_d)
					if (size == null || size-depth < min_d)
						return
					d = size-depth
				}
			}

			// rebuild the contour from the one at the press. A corner dragged
			// out adds a leg; an edge's middle moves the edge; a free end
			// dragged past a neighbour's end removes that leg.
			let b = object.contour
			b.length = n
			for (let k = 0; k < n; k++) b[k] = a[k]
			if (zone && d > 0) {
				if (zone == 1)
					b.splice(i, 2, x1+nx*d, y1+ny*d, x2+nx*d, y2+ny*d,
						x2, y2)
				else
					b.splice(j, 2, x1, y1, x1+nx*d, y1+ny*d,
						x2+nx*d, y2+ny*d)
				if (zone == 1 ? i == 2 : j == 0)
					b.push(...b.splice(0, 2))
				s.edge_i = zone == 1 ? (i == 2 ? 0 : i) : (i == n-2 ? 0 : i+4)
			} else if (!zone) {
				b[i] += nx*d; b[i+1] += ny*d
				b[j] += nx*d; b[j+1] += ny*d
				s.edge_i = i
				if (n > 8 && (i == 0 || i == n/2)) {
					if (l1 > 0 && d <= -l1) {
						b[j] = a[j]-nx*l1; b[j+1] = a[j+1]-ny*l1
						if (i == 0) { b.splice(n-2, 2); b.splice(0, 2) }
						else b.splice(prev, 4)
						s.edge_i = i == 0 ? 0 : b.length/2
					} else if (l2 > 0 && d <= -l2) {
						b[i] = a[i]-nx*l2; b[i+1] = a[i+1]-ny*l2
						b.splice(j, 4)
						if (i == 0) b.unshift(...b.splice(b.length-2, 2))
						s.edge_i = i == 0 ? 0 : b.length/2
					}
				}
			} else {
				s.edge_i = null
			}

			// keep the origin in place: move the box corner with the contour.
			let bounds = countertop_local_box(plan, object, local_box)
			let [bx1, by1] = rotated_box(0, 0, bounds, object.rot, box)
			object.x = ox + bx1; object.y = oy + by1
		}
		return s
	}

	/// kitchen sink and stovetop ---------------------------------------------

	object_types.kitchen_sink = {
		w: 600,
		fields: {l: 450},
		sizes: {
			w: {min: 300, max: 1200, step: 50},
			l: {min: 300, max: 600, step: 10},
		},
		z_index: 1, // placed and drawn after countertops
		placed_on: 'countertop', // overlapping countertops is allowed
		countertop_inset: 50, // from the front edge
		place: place_on_countertop,
		limit_size: limit_countertop_object_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	object_types.stovetop = {
		w: 600,
		fields: {l: 520},
		sizes: {
			w: {min: 300, max: 900, step: 50},
			l: {min: 300, max: 600, step: 10},
		},
		z_index: 1, // placed and drawn after countertops
		placed_on: 'countertop', // overlapping countertops is allowed
		place: place_on_countertop,
		limit_size: limit_countertop_object_size,
		local_box: rect_local_box,
		start_resize: start_resize_rect,
	}

	// find the countertop slab with room for the object nearest to its box
	// centre, within snap_d. A slab: between a front edge (not a free end,
	// not against a wall) and the opposite edge, where both overlap. Returns
	// [x, y, rot, lo, hi, depth]: the object's box corner, its rotation
	// facing the front edge, the slab's extent along the edge and its depth,
	// or null. The object is inset by its type's countertop_inset from the
	// front edge, or centred in depth without one.
	function find_countertop_slab(plan, object, snap_d) {
		let inset = object_types[object.type].countertop_inset
		let w = object.w, l = object.l
		let [x1, y1, x2, y2] = get_object_box(plan, object, box)
		let cx = (x1 + x2) / 2, cy = (y1 + y2) / 2
		let min_d   = 1/0
		let min_gap = 1/0
		let found = null
		for (let countertop of plan.objects) {
			if (countertop.type != 'countertop')
				continue
			let a = get_countertop_points(plan, countertop, [])
			let n = a.length
			for (let i = 2; i < n; i += 2) {
				if (i == n/2) // free end
					continue

				// the edge i..j and the opposite edge k..k2: their coordinates
				// across (c, c2) and their overlap along (lo..hi).
				let j = (i+2) % n, k = n-i, k2 = (k+2) % n
				let is_v = a[i] == a[j]
				let m = is_v ? 1 : 0 // index of the coordinate along
				let c = a[i+1-m], c2 = a[k+1-m]
				let lo = max(min(a[i+m], a[j+m]), min(a[k+m], a[k2+m]))
				let hi = min(max(a[i+m], a[j+m]), max(a[k+m], a[k2+m]))
				let depth = abs(c - c2)
				if (w > hi - lo || l + (inset ?? 0) > depth)
					continue

				// the distance from the box centre to the slab.
				let mc = is_v ? cy : cx, ac = is_v ? cx : cy
				let d = Math.hypot(max(lo - mc, 0, mc - hi),
					max(min(c, c2) - ac, 0, ac - max(c, c2)))
				if (d > snap_d || d > min_d)
					continue

				// an edge against a wall is not a front edge.
				let hx = abs(a[i+0] - a[j+0]) / 2
				let hy = abs(a[i+1] - a[j+1]) / 2
				if (find_wall_side(plan,
						(a[i+0] + a[j+0]) / 2,
						(a[i+1] + a[j+1]) / 2,
						hx, hy, 0, is_v, !is_v))
					continue

				// the box corner across (am) and along (mm), and the rotation
				// turning the object's local bottom toward the front edge. On a
				// tie, prefer the nearer front edge, then the current rotation.
				let dir = sign(c - c2) // from the opposite edge to the edge
				let rot = is_v ? (dir > 0 ? 270 : 90) : (dir > 0 ? 0 : 180)
				let am = inset == null ? round((c + c2 - l) / 2)
					: dir > 0 ? c - inset - l : c + inset
				let mm = clamp(round(mc - w / 2), lo, hi - w)
				let gap = abs(am + l / 2 - ac)
				if (d == min_d
					&& !(gap < min_gap || gap == min_gap && rot == object.rot))
					continue
				min_d = d
				min_gap = gap
				found ??= []
				found[0] = is_v ? am : mm; found[1] = is_v ? mm : am
				found[2] = rot; found[3] = lo; found[4] = hi; found[5] = depth
			}
		}
		return found
	}

	// put the object on the slab that find_countertop_slab() finds. Without
	// one, leave it in place and not on the floor.
	function place_on_countertop(plan, object, snap_d) {
		let slab = find_countertop_slab(plan, object, snap_d)
		object.on_floor = !!slab
		if (slab) {
			let [x, y, rot] = slab
			object.x = x; object.y = y; object.rot = rot
		}
		return slab ? 3 : 0
	}

	// return the maximum width or length on the object's slab while keeping
	// the opposite end fixed. Return 1/0 if the object is off a slab.
	function limit_countertop_object_size(plan, object, ux, uy) {
		let slab = find_countertop_slab(plan, object, 0)
		if (!slab)
			return 1/0
		let [, , rot, lo, hi, depth] = slab
		let is_v = rot % 180 == 90 // the front edge runs along plan y
		if (is_v ? ux : uy) // across the slab
			return depth - (object_types[object.type].countertop_inset ?? 0)
		let [x1, y1, x2, y2] = get_object_box(plan, object, box)
		return (ux || uy) > 0 ? hi - (is_v ? y1 : x1) : (is_v ? y2 : x2) - lo
	}

	/// stair -----------------------------------------------------------------

	object_types.stair = {
		w: 900,
		fields: {riser_height: 175, tread_depth: 280, l: null},
		connects_below: true,
		sizes: {w: {min: 1, step: 1}, l: {min: 1, step: 1}},
		snap_l: snap_stair_l,
		place: place_stair,
		local_box: stair_local_box,
		start_resize: start_resize_rect,
	}

	// calculate step heights and depths for the distance between floors.
	// Cache the results for placement, drawing and editing.
	function stair_shape(plan, object) {
		let height = house.floors[plan.i-1]?.h ?? house.floor_h
		let s = object.stair ??= {}
		if (s.height == height && s.riser_height == object.riser_height
			&& s.tread_depth == object.tread_depth && s.fixed_l == object.l)
			return s
		s.height = height
		s.riser_height = object.riser_height
		s.tread_depth = object.tread_depth
		s.fixed_l = object.l
		s.n = 0
		let min_difference = 1/0
		let min_distance   = 1/0
		let n = max(2, ceil(height / 190))
		let max_n = floor(height / 150)
		for (; n <= max_n; n++) {
			let rise = round(height / n / 5) * 5
			let bottom_rise = height - (n - 1) * rise
			if (rise < 150 || rise > 190 || bottom_rise < 150
				|| bottom_rise > 190)
				continue
			let difference = abs(bottom_rise - rise)
			let distance = abs(rise - object.riser_height)
			if (difference > min_difference
				|| difference == min_difference && distance >= min_distance)
				continue
			min_difference = difference
			min_distance = distance
			s.n = n
			s.rise = rise
			s.bottom_rise = bottom_rise
		}
		let tread_n = max(1, s.n - 1)
		s.depth = round((object.l == null ? object.tread_depth
			: object.l / tread_n) / 5) * 5
		s.l = object.l ?? tread_n * s.depth
		s.bottom_depth = s.l - (tread_n - 1) * s.depth
		return s
	}

	// local box with the top edge at y = 0. Local +y points down the stairs.
	function stair_local_box(plan, object, out) {
		out[0] = 0; out[1] = 0
		out[2] = object.w; out[3] = stair_shape(plan, object).l
		return out
	}

	// place the stairs in an opening of the slab under their (upper) floor.
	function place_stair(plan, object, snap_d) {
		let s = stair_shape(plan, object)
		object.on_floor = false
		if (!plan.i || !s.n || s.depth <= 0 || s.bottom_depth <= 0)
			return 0

		// the openings in the slab under the floor, and the slab.
		let floor0 = house.floors[plan.i-1]
		let openings = make_opening_paths(floor0, plan)
		if (!openings.length)
			return 0
		let roof_paths0 = floor0.make_roof_geometry().roof_paths
		let slab = slab_paths(floor0, plan, roof_paths0, openings)

		// find a wall face for the landing edge, with room for the stairs in
		// the opening and slab along the whole edge past the wall. (x, y): the
		// landing edge's middle, which stays when the stairs turn.
		let w = object.w, l = s.l
		let [x, y] = object_to_plan(plan, object, w / 2, 0, object_point1)
		let min_gap = 1/0
		let found_x
		let found_y
		let found_rot
		for (let seg of plan.segs) {
			let is_v = seg.is_v
			let along = is_v ? y : x
			let m1 = round(along - w / 2), m2 = m1 + w
			if (m1 < seg.wall_m1 || m2 > seg.wall_m2)
				continue
			for (let side = 0; side < 2; side++) {
				let c = side ? seg.wall_a2 : seg.wall_a1
				let rot = is_v ? (side ? 270 : 90) : (side ? 0 : 180)
				if (!snap_d && rot != object.rot)
					continue
				let gap = abs(c - (is_v ? x : y))
				if (gap > snap_d)
					continue
				if (gap >= min_gap)
					continue
				let end = c + (side ? l : -l)
				let lo = min(c, end), hi = max(c, end)
				if (!is_rect_in_paths(openings,
					is_v ? lo : m1, is_v ? m1 : lo,
					is_v ? hi : m2, is_v ? m2 : hi))
					continue
				let beyond = side ? seg.wall_a1 : seg.wall_a2
				if (!is_slab_side_covered(slab, is_v, beyond, m1, m2,
					side ? -1 : 1))
					continue
				min_gap = gap
				found_x = is_v ? lo : m1
				found_y = is_v ? m1 : lo
				found_rot = rot
			}
		}
		if (found_rot == null)
			return 0

		object.x = found_x
		object.y = found_y
		object.rot = found_rot
		object.on_floor = true
		return 3
	}

	// snap the bottom of the stairs to a wall face that spans the stairs'
	// width, near the requested length.
	function snap_stair_l(plan, object, l, snap_d) {
		let w = object.w
		let [x, y] = object_to_plan(plan, object, w / 2, 0, object_point1)
		let r = object.rot * rad
		let ux = round(cos(r)), uy = round(sin(r))
		let length1 = l
		let min_gap = snap_d
		for (let seg of plan.segs) {
			if (seg.is_v != !!uy)
				continue
			let along = seg.is_v ? y : x
			if (along - w / 2 < seg.wall_m1
				|| along + w / 2 > seg.wall_m2)
				continue
			let c = seg.is_v ? x : y
			let sign = seg.is_v ? -uy : ux
			for (let face of [seg.wall_a1, seg.wall_a2]) {
				let length = (face - c) * sign
				let gap = abs(length - l)
				if (length > 0 && gap <= min_gap) {
					min_gap = gap
					length1 = length
				}
			}
		}
		return length1
	}

	/// tags ------------------------------------------------------------------

	object_types.open_room = {
		opens_room: true,
		fix_placed: fix_placed_open_room,
		local_box: tag_local_box,
	}

	object_types.terrace = {
		marks_terrace: true,
		fix_placed: fix_placed_terrace,
		local_box: tag_local_box,
	}

	// assign the tag to this floor if its point is inside a room.
	function fix_placed_open_room(plan, object) {
		object.on_floor = !!plan.hit_cycle_edges(object.x, object.y)
	}

	// assign the terrace tag to this floor if its point is over the floor
	// below and outside this floor's outline.
	function fix_placed_terrace(plan, object) {
		let plan0 = house.floors[plan.i-1]
		let x = object.x, y = object.y
		object.on_floor = !!plan0 && plan0.is_rect_touching_house(x, y, x, y)
			&& !plan.is_rect_touching_house(x, y, x, y)
	}

	// use a zero-size box at the tag point.
	function tag_local_box(plan, object, out) {
		out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0
		return out
	}

	/// exports ---------------------------------------------------------------

	house.object_types = object_types
	house.get_object_box = get_object_box
	house.get_object_rects = get_object_rects
	house.get_object_origin = get_object_origin
	house.object_to_plan = object_to_plan
	house.plan_to_object = plan_to_object
	house.object_vector_to_plan = object_vector_to_plan
	house.plan_vector_to_object = plan_vector_to_object
	house.opening_is_v = opening_is_v
	house.get_countertop_edge = get_countertop_edge
	house.stair_shape = stair_shape

	//// FLOORS ---------------------------------------------------------------

	function fix_floor_heights() {
		let z = 0
		for (let floor of house.floors) {
			floor.z = z // height of the floor's bottom from the ground
			z += floor.h
		}
		house.h = z
		house.roof_geometry_no++
	}

	function number_floors() {
		for (let i = 0; i < house.floors.length; i++) {
			let floor = house.floors[i]
			floor.i = i
			floor.id = 'floor'+i
		}
	}

	// add a copy of floor0's walls, objects and height directly above it.
	house.add_floor = function(floor0) {
		assert(!edit0)
		let state = floor0.save_state()
		state.h = floor0.fixed_h
		let floor = create_floor(state, floor0.i+1)
		insert(house.floors, floor.i, floor)
		number_floors()
		fix_floor_heights()
		floor.fix()
		undo_stack.push({op: 'add_floor', floor: floor})
		redo_stack.length = 0
		house.edit_no++
		return floor
	}

	// remove the floor. The undo entry keeps the floor, so undo can put it
	// back and older entries that load into it stay valid.
	house.remove_floor = function(floor) {
		assert(!edit0)
		assert(house.floors.length > 1)
		undo_stack.push(pop_floor(floor))
		redo_stack.length = 0
		house.edit_no++
	}

	// put a floor back at its index from pop_floor()'s entry. The floor is
	// unchanged; the floor above and the ground get their objects back.
	// Returns the entry that removes it again.
	function push_floor(entry) {
		let floor = entry.floor
		insert(house.floors, floor.i, floor)
		number_floors()
		fix_floor_heights()
		house.bb = house_bb()
		fix_snap_lines()
		let floor1 = house.floors[floor.i+1]
		house.ground_objects = copy_objects(entry.ground_objects)
		if (floor1) {
			floor1.objects = copy_objects(entry.floor1_objects)
			floor1.fix_objects()
		}
		return {op: 'add_floor', floor: floor}
	}

	// take the floor out; it keeps its index for push_floor(). The floor
	// above's objects are placed again on the floor below. Returns the entry
	// that puts it all back.
	function pop_floor(floor) {
		let floor1 = house.floors[floor.i+1]
		let entry = {
			op: 'remove_floor',
			floor: floor,
			ground_objects: copy_objects(house.ground_objects),
			floor1_objects: floor1 && copy_objects(floor1.objects),
		}
		remove_value(house.floors, floor)
		number_floors()
		fix_floor_heights()
		house.bb = house_bb()
		fix_snap_lines()
		floor1?.fix_objects()
		return entry
	}

	//// SETTINGS -------------------------------------------------------------

	// rebuild the floors' heights and wall edges after changing settings.
	function fix_settings() {
		for (let floor of house.floors)
			floor.h = floor.fixed_h ?? house.floor_h
		fix_floor_heights()
		for (let floor of house.floors)
			floor.fix()
	}

	house.set_setting = function(name, value) {
		assert(!edit0)
		value = snap_length(value)
		if (house[name] != value) {
			house[name] = value
			fix_settings()
		}
	}

	house.record_settings_edit = function(settings0) {
		assert(!edit0)
		for (let name in settings0) {
			if (house[name] != settings0[name]) {
				undo_stack.push({op: 'settings', settings: settings0})
				redo_stack.length = 0
				house.edit_no++
				break
			}
		}
	}

	//// GRID ORIGIN ----------------------------------------------------------

	house.start_move_grid_origin = function() {
		assert(!edit0)
		let x0 = house.grid_x
		let y0 = house.grid_y
		let x_lines = snap_lines_for(1, true)
		let y_lines = snap_lines_for(0, true)
		let s = {}
		s.move = function(dx, dy, snap_d) {
			let x = x0 + dx
			let y = y0 + dy
			let sx = x_lines.snap(x, snap_d)
			let sy = y_lines.snap(y, snap_d)
			house.grid_x = snap_length(sx ?? x)
			house.grid_y = snap_length(sy ?? y)
			return (sx != null ? 1 : 0) | (sy != null ? 2 : 0)
		}
		s.cancel = function() {
			house.grid_x = x0
			house.grid_y = y0
		}
		s.stop = function() {
			if (house.grid_x == x0 && house.grid_y == y0)
				return
			undo_stack.push({op: 'grid_origin', x: x0, y: y0})
			redo_stack.length = 0
			house.edit_no++
		}
		return s
	}

	//// INIT -----------------------------------------------------------------

	function init(t) {

		assign(house, defaults, t)
		for (let k in defaults)
			house[k] = snap_length(house[k])

		let t0 = clock()
		push_log_if(DEBUG_PLAN_LOAD, 'LOADING PLAN')

		house.ground_objects = copy_objects(t.ground_objects ?? [])
			// objects on no floor, shown on all
		replenish_ground_objects()
		house.floors = []

		for (let n = t.floors?.length ?? 0, i = n-1; i >= 0; i--) {
			let floor = create_floor(t.floors[i], i)
			house.floors[i] = floor
		}

		fix_floor_heights()

		for (let floor of house.floors)
			floor.fix()

		house.bb = house_bb()

		let dt = round((clock() - t0) * 1000)
		log('TIME', ('*').repeat(dt), dt, 'ms')

		pop_log()
	}
	init(t)

	//// HISTORY --------------------------------------------------------------

	// the current settings and floors, for a load's undo entry. It keeps the
	// floor objects so older entries stay valid.
	function take_state() {
		let state = {
			floors: house.floors,
			ground_objects: house.ground_objects,
		}
		for (let k in defaults)
			state[k] = house[k]
		return state
	}

	function put_state(state) {
		assign(house, state)
		fix_floor_heights()
		house.bb = house_bb()
		fix_snap_lines()
	}

	// replace the settings and floors with a save_state() result, as one
	// edit. On a bad state, the old state is restored and the error rethrown.
	house.load_state = function(state) {
		assert(!edit0)
		let state0 = take_state()
		try {
			init(state)
		} catch (e) {
			put_state(state0)
			throw e
		}
		undo_stack.push({op: 'load', state: state0})
		redo_stack.length = 0
		house.edit_no++
	}

	// revert an entry and return the entry that reverts that, for the other
	// stack: undo and redo are the same operation.
	function revert_entry(entry) {
		let {op, floor} = entry
		if (op == 'edit') {
			let floor1 = house.floors[floor.i+1]
			let state = floor.save_state()
			let ground_objects = copy_objects(house.ground_objects)
			let floor1_objects = floor1 && copy_objects(floor1.objects)
			floor.load_state(entry.state)
			house.ground_objects = copy_objects(entry.ground_objects)
			if (floor1) {
				floor1.objects = copy_objects(entry.floor1_objects)
				floor1.fix_objects()
			}
			return {
				op: 'edit',
				floor: floor,
				state: state,
				ground_objects: ground_objects,
				floor1_objects: floor1_objects,
			}
		} else if (op == 'add_floor') {
			return pop_floor(floor)
		} else if (op == 'remove_floor') {
			return push_floor(entry)
		} else if (op == 'load') {
			let state = take_state()
			put_state(entry.state)
			return {op: 'load', state: state}
		} else if (op == 'grid_origin') {
			let x = house.grid_x
			let y = house.grid_y
			house.grid_x = entry.x
			house.grid_y = entry.y
			return {op: 'grid_origin', x: x, y: y}
		} else if (op == 'settings') {
			let settings0 = {}
			for (let name in entry.settings) {
				settings0[name] = house[name]
				house[name] = entry.settings[name]
			}
			fix_settings()
			return {op: 'settings', settings: settings0}
		}
	}

	// undo and redo return the entry of the operation that they performed,
	// {op:, floor:, ...}, or null if there is nothing to undo or redo.
	house.undo = function() {
		assert(!edit0)
		if (!undo_stack.length)
			return null
		let entry = revert_entry(undo_stack.pop())
		redo_stack.push(entry)
		house.edit_no++
		return entry
	}

	house.redo = function() {
		assert(!edit0)
		if (!redo_stack.length)
			return null
		let entry = revert_entry(redo_stack.pop())
		undo_stack.push(entry)
		house.edit_no++
		return entry
	}

	profile_time('plan.load', t0)
	return house
}

G.house_plan = house_plan
house_plan.INDOOR  = INDOOR
house_plan.OUTDOOR = OUTDOOR

}()) // module scope.
