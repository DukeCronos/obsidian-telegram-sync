import TelegramBot, { Message, MessageEntity, MessageEntityType } from "node-telegram-bot-api"; // Import the Message interface from node-telegram-bot-api
import { Api } from "telegram";
import { Entity } from "telegram/define";

function getChatType(entity: Entity | undefined): TelegramBot.ChatType {
	return entity instanceof Api.User
		? "private"
		: entity instanceof Api.Chat
		  ? "supergroup"
		  : entity instanceof Api.Channel
		    ? "channel"
		    : "group";
}

export function getUser(entity: Entity): TelegramBot.User | undefined {
	// Api.User | Api.Chat | Api.Channel
	if (entity instanceof Api.User)
		return {
			id: entity.id.toJSNumber(),
			username: entity.username,
			first_name: entity.firstName || entity.id.toString(),
			last_name: entity.lastName,
			is_bot: entity.bot || false,
			language_code: entity.langCode,
		};
	else if (entity instanceof Api.Chat)
		return {
			id: entity.id.toJSNumber(),
			username: undefined,
			first_name: entity.title,
			is_bot: false,
		};
	else if (entity instanceof Api.Channel)
		return {
			id: entity.id.toJSNumber(),
			username: entity.username,
			first_name: entity.title,
			is_bot: false,
		};
	else return undefined;
}

export function getChat(entity: Entity): TelegramBot.Chat | undefined {
	// Api.User | Api.Chat | Api.Channel
	if (entity instanceof Api.User)
		return {
			id: entity.id.toJSNumber(),
			username: entity.username,
			title: entity.firstName + " " + entity.lastName,
			first_name: entity.firstName,
			last_name: entity.lastName,
			type: getChatType(entity),
		};
	else if (entity instanceof Api.Chat)
		return {
			id: entity.id.toJSNumber(),
			username: undefined,
			title: entity.title,
			type: getChatType(entity),
		};
	else if (entity instanceof Api.Channel)
		return {
			id: entity.id.toJSNumber(),
			username: entity.username,
			title: entity.title,
			type: getChatType(entity),
		};
	else return undefined;
}

// Mapping function
export function convertClientMsgToBotMsg(clientMsg: Api.Message): Message {
	const botChatType: TelegramBot.ChatType = getChatType(clientMsg.chat);
	const resolvedChat = clientMsg.chat ? getChat(clientMsg.chat) : undefined;
	const botChat: TelegramBot.Chat = resolvedChat || { id: clientMsg.chatId?.toJSNumber() || 0, type: botChatType };
	if (!botChat.id && clientMsg.chatId) botChat.id = clientMsg.chatId.toJSNumber();
	const botMsg: Message = { chat: botChat, date: clientMsg.date, message_id: clientMsg.id };
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(botMsg as any).clientId = clientMsg.id;

	// Map similar fields
	// _TODO text must be undefined if message with file
	botMsg.text = clientMsg.message;
	botMsg.caption = clientMsg.text;
	// _TODO convert reply_markup
	//botMsg.reply_markup = clientMsg.replyMarkup;
	// Converting entities
	if (clientMsg.entities) {
		const mappedEntities = clientMsg.entities.map((entity) => {
			let entityType: MessageEntityType = "bold";
			let url: string | undefined = undefined;

			if (entity instanceof Api.MessageEntityBold) {
				entityType = "bold";
			} else if (entity instanceof Api.MessageEntityItalic) {
				entityType = "italic";
			} else if (entity instanceof Api.MessageEntityCode) {
				entityType = "code";
			} else if (entity instanceof Api.MessageEntityPre) {
				entityType = "pre";
			} else if (entity instanceof Api.MessageEntityTextUrl) {
				entityType = "text_link";
				url = (entity as Api.MessageEntityTextUrl).url;
			} else if (entity instanceof Api.MessageEntityUrl) {
				entityType = "url";
			} else if (entity instanceof Api.MessageEntityUnderline) {
				entityType = "underline";
			} else if (entity instanceof Api.MessageEntityStrike) {
				entityType = "strikethrough";
			} else if (entity instanceof Api.MessageEntitySpoiler) {
				entityType = "spoiler";
			}

			const messageEntity: MessageEntity = {
				type: entityType,
				offset: entity.offset,
				length: entity.length,
				...(url ? { url } : {}),
			};
			return messageEntity;
		});

		botMsg.entities = mappedEntities;
		botMsg.caption_entities = mappedEntities;
	}

	// For forum-related fields, these might not be directly mappable.
	// Placeholder, may require more API calls
	botMsg.forum_topic_created = undefined;
	botMsg.forum_topic_edited = undefined;

	// Map sender / from
	if (clientMsg.sender) {
		const sender = getUser(clientMsg.sender);
		if (sender) botMsg.from = sender;
	} else if (clientMsg.fromId instanceof Api.PeerUser) {
		botMsg.from = {
			id: clientMsg.fromId.userId.toJSNumber(),
			is_bot: false,
			first_name: "User",
		};
	}

	// Map document
	if (clientMsg.document instanceof Api.Document) {
		botMsg.document = {
			file_id: clientMsg.document.id.toString(),
			file_unique_id: clientMsg.document.id.toString(),
			file_size: clientMsg.document.size?.toJSNumber() || 0,
			file_name: clientMsg.file?.name || "file",
			mime_type: clientMsg.document.mimeType,
		};
	}

	// Map photo
	if (clientMsg.photo instanceof Api.Photo) {
		botMsg.photo = [
			{
				file_id: clientMsg.photo.id.toString(),
				file_unique_id: clientMsg.photo.id.toString(),
				width: 0,
				height: 0,
			},
		];
	}

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(botMsg as any).originalUserMsg = clientMsg;

	botMsg.forward_date = clientMsg.date;
	botMsg.forward_from = undefined;
	botMsg.forward_from_chat = undefined;
	botMsg.forward_from_message_id = undefined;
	botMsg.forward_sender_name = clientMsg.postAuthor;
	botMsg.forward_signature = undefined;
	botMsg.media_group_id = clientMsg.groupedId?.toString();
	botMsg.message_thread_id = undefined;

	return botMsg;
}
