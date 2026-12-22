--webb | translation rowset
--Written by Cosmin Apreutesei. Public Domain.

require'intl'
require'rowset'

local load_s_ids = memoize(function()

	--load html templates and scan them for S-ids.
	for _,name in ipairs(template()) do
		S_ids_add_html('template_'..name, template(name))
	end

	--scan Lua searchpath for Lua files and scan them for S-ids.
	local tsep = package.config:sub(3,3) --';'
	local wild = package.config:sub(5,5) --'?'
	local psep = package.config:sub(1,1) --'/'
	for patt in package.path:gmatch('[^'..esc(tsep)..']+') do
		local path = patt:gsub(esc(psep)..esc(wild)..'.*$', '')
		for sc in scandir(path, function(sc)
			return sc:name() ~= 'www' and sc:name() ~= 'var'
		end) do
			local name = sc:name()
			if sc:is'file' and path_ext(name) == 'lua' then
				S_ids_add_lua(sc:relpath(), load(sc:path()))
			end
		end
	end

	--scan www paths for HTML, JS and Lua files.
	for sc in scandir(wwwdirs()) do
		local name = sc:name()
		local ext = path_ext(name)
		if ext == 'html' then
			S_ids_add_html(sc:relpath(), load(sc:path()))
		elseif ext == 'js' then
			S_ids_add_js(sc:relpath(), load(sc:path()))
		elseif ext == 'lua' then
			S_ids_add_lua(sc:relpath(), load(sc:path()))
		end
	end

	--scan virtual www paths for the same.
	for file,s in pairs(wwwfile) do
		s = call(s)
		local ext = path_ext(file)
		if ext == 'html' then
			S_ids_add_html(file, s)
		elseif ext == 'js' then
			S_ids_add_js(file, s)
		elseif ext == 'lua' then
			S_ids_add_lua(file, s)
		end
	end

end)

virtual_rowset('S', function(self, ...)

	self.allow = 'admin'

	self.fields = db_types{
		{name = 'ext'       , readonly = true , },
		{name = 'id'        , readonly = true , },
		{name = 'en_text'   , readonly = true , label = 'English source text'},
		{name = 'text'      , readonly = false, },
		{name = 'sources'   , readonly = true , },
	}
	self.pk = 'ext id'
	self.cols = 'id en_text text sources'

	local function set_text_label(res)
		res.fields[4].label = S('text_in_language', 'Text in %s', lang'en_name')
	end

	local load = self.load
	function self:load(...)
		local res = load(self, ...)
		set_text_label(res)
		return res
	end

	function self:load_rows(rs, params)
		register_rowset_texts()
		load_s_ids()
		rs.rows = {}
		local lang = lang()
		for ext_id, t in sortedpairs(S_ids) do
			local ext, id = ext_id:match'^(.-):(.*)$'
			local s = S_texts(lang, ext)[id]
			add(rs.rows, {ext, id, t.en_s, s, cat(keys(t.sources, true), '\n')})
		end
	end

	local function update_key(vals)
		local ext  = checkarg(json_str_arg(vals['ext:old']))
		local id   = checkarg(json_str_arg(vals['id:old']))
		local lang = lang()
		return ext, id, lang
	end

	function self:update_row(vals)
		local ext, id, lang = update_key(vals)
		local text = json_str_arg(vals.text)
		S_texts_update(lang, ext, id, text)
	end
	local apply_changes = self.apply_changes
	function self:apply_changes(...)
		local res = apply_changes(self, ...)
		S_texts_save()
		return res
	end

	function self:load_row(vals)
		local ext, id, lang = update_key(vals)
		local t = S_ids[ext..':'..id]
		if not t then return end
		local s = S_texts(lang, ext)[id]
		return {ext, id, t.en_s, s, cat(keys(t.sources, true), '\n')}
	end

end)
