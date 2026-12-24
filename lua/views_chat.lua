--chats: messages with files, attached to entities of other modules.
--Written by Cosmin Apreutesei. Public domain.

db_schema:import(function()

	category'Chat'

	tables.chat = { icon'messages', label'Chats',
		chat , idpk,
		name , name,
	}

	--empty for a chat attached to an entity: anyone who can access the entity
	--can access its chat.
	tables.chat_users = { icon'users', members,
		chat , id, not_null, child_fk,
		user , id, not_null, child_fk, pk(chat, user),
	}

	tables.chat_message = { icon'message', label'Chat Messages',
		chat_message , idpk,
		chat         , id, not_null, child_fk,
		user         , id, weak_fk, server_default(function()
			return user()
		end),
		time         , ctime,
		text         , text,
		file         , file,
	}

end)
