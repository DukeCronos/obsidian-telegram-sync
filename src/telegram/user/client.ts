import { Api, TelegramClient } from "telegram";
import { StoreSession } from "telegram/sessions";
import { releaseVersion, versionALessThanVersionB } from "release-notes.mjs";
import TelegramBot from "node-telegram-bot-api";
import QRCode from "qrcode";
import os from "os";
import { convertBotFileToMessageMedia } from "../convertors/botFileToMessageMedia";
import { ProgressBarType, _3MB, createProgressBar, deleteProgressBar, updateProgressBar } from "../bot/progressBar";
import { getInputPeer, getMessage } from "../convertors/botMessageToClientMessage";
import { formatDateTime } from "src/utils/dateUtils";
import { LogLevel, Logger } from "telegram/extensions/Logger";
import { _1min, _5sec } from "src/utils/logUtils";
import * as config from "./config";
import bigInt from "big-integer";
import { PromisedWebSockets, PromisedNetSockets } from "telegram/extensions";
import type { ProxyInterface } from "telegram/network/connection/TCPMTProxy";
import { NewMessage, NewMessageEvent } from "telegram/events";
import { convertClientMsgToBotMsg } from "../convertors/clientMessageToBotMessage";
import { handleMessage } from "../bot/message/handlers";
import { enqueueByCondition } from "src/utils/queues";
import TelegramSyncPlugin from "src/main";

export type SessionType = "bot" | "user";

let client: TelegramClient | undefined;
let _botToken: string | undefined;
let _sessionType: SessionType;
let _sessionId: number;
export let clientUser: Api.User | undefined;
let _voiceTranscripts: Map<string, string> | undefined;
let lastReconnectTime = new Date();
let _userListenerRegistered = false;

const NotConnected = new Error("Can't connect to the Telegram Api");
const NotAuthorized = new Error("Not authorized");
const NotAuthorizedAsUser = new Error("Not authorized as user. You have to connect as user");

export function getNewSessionId(): number {
	return Number(formatDateTime(new Date(), "YYYYMMDDHHmmssSSS"));
}

// Stop the bot polling
export async function stop() {
	try {
		if (client) {
			client.setLogLevel(LogLevel.NONE);
			await client.destroy();
		}
	} catch {
		/* empty */
	} finally {
		client = undefined;
		_botToken = undefined;
		_voiceTranscripts = undefined;
		_userListenerRegistered = false;
	}
}

// init and connect to Telegram Api
export async function init(sessionId: number, sessionType: SessionType, deviceId: string, proxy?: ProxyInterface) {
	if (!client || _sessionType !== sessionType || _sessionId !== sessionId) {
		await stop();
		const logger = new Logger(LogLevel.ERROR);
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		logger.log = (level, message, color) => {
			console.log(`Telegram Sync => User connection error: ${message}`);
			// TODO in 2024: add user connection status checking and setting by controlling error and info logs
			//if (message == "Automatic reconnection failed 2 time(s)")
		};
		const session = new StoreSession(`${sessionType}_${sessionId}_${deviceId}`);
		_sessionId = sessionId;
		_sessionType = sessionType;
		client = new TelegramClient(session, config.dIipa, config.hsaHipa, {
			connectionRetries: 3,
			deviceModel: os.hostname() || os.type(),
			appVersion: releaseVersion,
			useWSS: !proxy,
			networkSocket: proxy ? PromisedNetSockets : PromisedWebSockets,
			baseLogger: logger,
			...(proxy ? { proxy } : {}),
		});
	}

	if (!client) throw NotConnected;
	if (!client.connected) {
		try {
			await client.connect();
			const authorized = await client.checkAuthorization();
			if (sessionType == "user" && authorized && (await client.isBot()))
				throw new Error("Stored session conflict. Try to log in again.");
			if (!authorized) clientUser = undefined;
			else if (!clientUser && authorized) clientUser = (await client.getMe()) as Api.User;
		} catch (e) {
			if (
				sessionType == "user" &&
				client.connected &&
				!(e instanceof Error && e.message.includes("Could not find a matching Constructor ID"))
			) {
				await init(_sessionId, "bot", deviceId, proxy);
				throw new Error(`Login as user failed. Error: ${e}`);
			} else throw e;
		}
	}
}

export function isConnected(): boolean {
	return Boolean(client?.connected);
}

export async function reconnect(checkInterval = true): Promise<boolean> {
	if (!client) return false;
	if (!client.connected && (!checkInterval || new Date().getTime() - lastReconnectTime.getTime() >= _1min)) {
		lastReconnectTime = new Date();
		await client.connect();
	}
	return client.connected || false;
}

export async function isAuthorizedAsUser(): Promise<boolean> {
	return (client && (await client.checkAuthorization()) && !(await client.isBot())) || false;
}

export async function signInAsBot(botToken: string) {
	if (!client) throw NotConnected;
	if (await client.checkAuthorization()) {
		if (!(await client.isBot())) throw new Error("Bot session is missed");
		if (!_botToken) _botToken = botToken;
		if (_botToken == botToken) return;
	}
	await client
		.signInBot(
			{
				apiId: config.dIipa,
				apiHash: config.hsaHipa,
			},
			{
				botAuthToken: botToken,
			},
		)
		.then(async (botUser) => {
			_botToken = botToken;
			clientUser = botUser as Api.User;
			return botUser;
		})
		.catch((e) => {
			_botToken = undefined;
			clientUser = undefined;
			throw new Error(e);
		});
}

export async function signInAsUserWithQrCode(container: HTMLDivElement, password?: string) {
	if (!client) throw NotConnected;
	if ((await client.checkAuthorization()) && (await client.isBot()))
		throw new Error("User session is missed. Try to restart the plugin or Obsidian");
	await client
		.signInUserWithQrCode(
			{ apiId: config.dIipa, apiHash: config.hsaHipa },
			{
				qrCode: async (qrCode) => {
					const url = "tg://login?token=" + qrCode.token.toString("base64");
					const qrCodeSvg = await QRCode.toString(url, { type: "svg" });
					const parser = new DOMParser();
					const svg = parser.parseFromString(qrCodeSvg, "image/svg+xml").documentElement;
					svg.setAttribute("width", "150");
					svg.setAttribute("height", "150");
					// Removes all children from `container`
					while (container.firstChild) {
						container.removeChild(container.firstChild);
					}
					container.appendChild(svg);
				},
				// eslint-disable-next-line @typescript-eslint/no-unused-vars
				password: async (hint) => {
					return password ? password : "";
				},
				onError: async (error) => {
					container.setText(`Error: ${error.message}`);
					console.log(`Telegram Sync => ${error}`);
					return true;
				},
			},
		)
		.then((user) => {
			clientUser = user as Api.User;
			return clientUser;
		})
		.catch((e) => {
			clientUser = undefined;
			console.log(`Telegram Sync => ${e}`);
		});
}

async function checkBotService(): Promise<TelegramClient> {
	if (!client || !(await reconnect())) throw NotConnected;
	if (!(await client.checkAuthorization())) throw NotAuthorized;
	return client;
}

export async function checkUserService(): Promise<{ checkedClient: TelegramClient; checkedUser: Api.User }> {
	const checkedClient = await checkBotService();
	if ((await checkedClient.isBot()) || !clientUser) throw NotAuthorizedAsUser;
	return { checkedClient, checkedUser: clientUser };
}

// download files > 20MB
export async function downloadMedia(
	bot: TelegramBot | undefined,
	botMsg: TelegramBot.Message,
	fileId: string,
	fileSize: number,
	botUser?: TelegramBot.User,
) {
	const checkedClient = await checkBotService();

	// user clients needs different file id
	let stage = 0;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let message: Api.Message | undefined = (botMsg as any).originalUserMsg || (botMsg as any).userMsg;
	if (!message && clientUser && botUser && (await isAuthorizedAsUser())) {
		const inputPeer = await getInputPeer(checkedClient, clientUser, botUser, botMsg);
		message = await getMessage(checkedClient, inputPeer, botMsg);
	}

	let progressBarMessage: TelegramBot.Message | undefined = undefined;
	if (bot && fileSize > _3MB) {
		try {
			progressBarMessage = await createProgressBar(bot, botMsg, ProgressBarType.DOWNLOADING);
		} catch {
			progressBarMessage = undefined;
		}
	}
	return await checkedClient
		.downloadMedia(message || convertBotFileToMessageMedia(fileId || "", fileSize), {
			progressCallback: async (receivedBytes, totalBytes) => {
				if (!bot || !progressBarMessage) return;
				stage = await updateProgressBar(
					bot,
					botMsg,
					progressBarMessage,
					totalBytes.toJSNumber() || fileSize,
					receivedBytes.toJSNumber(),
					stage,
				);
			},
		})
		.then(async (data) => {
			return data;
		})
		.finally(async () => {
			if (bot && progressBarMessage) {
				await deleteProgressBar(bot, botMsg, progressBarMessage).catch(() => {});
			}
		});
}

export async function sendReaction(botUser: TelegramBot.User, botMsg: TelegramBot.Message, emoticon: string) {
	const { checkedClient, checkedUser } = await checkUserService();
	const inputPeer = await getInputPeer(checkedClient, checkedUser, botUser, botMsg);
	const message = await getMessage(checkedClient, inputPeer, botMsg);
	await checkedClient.invoke(
		new Api.messages.SendReaction({
			peer: inputPeer,
			msgId: message.id,
			reaction: [new Api.ReactionEmoji({ emoticon })],
		}),
	);
}

export async function transcribeAudio(
	bot: TelegramBot,
	botMsg: TelegramBot.Message,
	botUser?: TelegramBot.User,
	mediaId?: string,
	limit = 15, // minutes for waiting transcribing (not for the audio)
): Promise<string> {
	if (botMsg.text || !(botMsg.voice || botMsg.video_note)) {
		return "";
	}
	if (!_voiceTranscripts) _voiceTranscripts = new Map();
	if (_voiceTranscripts.size > 100) _voiceTranscripts.clear();
	if (_voiceTranscripts.has(`${botMsg.chat.id}_${botMsg.message_id}`))
		return _voiceTranscripts.get(`${botMsg.chat.id}_${botMsg.message_id}`) || "";

	const { checkedClient, checkedUser } = await checkUserService();
	if (!checkedUser.premium) {
		throw new Error(
			"Transcribing voices available only for Telegram Premium subscribers! Remove {{voiceTranscript}} from current template or login with a premium user.",
		);
	}
	if (!botUser) return "";
	const inputPeer = await getInputPeer(checkedClient, checkedUser, botUser, botMsg);
	const message = await getMessage(checkedClient, inputPeer, botMsg, mediaId);
	let transcribedAudio: Api.messages.TranscribedAudio | undefined;

	let stage = 0;
	const progressBarMessage = await createProgressBar(bot, botMsg, ProgressBarType.TRANSCRIBING);
	try {
		// to avoid endless loop, limited waiting
		for (let i = 1; i <= limit * 14; i++) {
			transcribedAudio = await checkedClient.invoke(
				new Api.messages.TranscribeAudio({
					peer: inputPeer,
					msgId: message.id,
				}),
			);
			stage = await updateProgressBar(bot, botMsg, progressBarMessage, 14, i, stage);
			if (transcribedAudio.pending)
				await new Promise((resolve) => setTimeout(resolve, _5sec)); // 5 sec delay between updates
			else if (i == limit * 14)
				throw new Error("Very long audio. Transcribing can't be longer then 15 min lasting.");
			else break;
		}
	} finally {
		await deleteProgressBar(bot, botMsg, progressBarMessage);
	}
	if (!transcribedAudio) throw new Error("Can't transcribe the audio");
	if (!_voiceTranscripts.has(`${botMsg.chat.id}_${botMsg.message_id}`))
		_voiceTranscripts.set(`${botMsg.chat.id}_${botMsg.message_id}`, transcribedAudio.text);
	return transcribedAudio.text;
}

export function startUserListener(plugin: TelegramSyncPlugin) {
	if (!client || _userListenerRegistered) return;
	_userListenerRegistered = true;

	client.addEventHandler(async (event: NewMessageEvent) => {
		try {
			const clientMsg = event.message;
			if (!clientMsg) return;
			const botMsg = convertClientMsgToBotMsg(clientMsg);
			const isChannel = clientMsg.post || false;
			await enqueueByCondition(
				!plugin.settings.parallelMessageProcessing,
				handleMessage,
				plugin,
				botMsg,
				isChannel,
			);
		} catch (e) {
			console.error("Telegram Sync => User event handler error:", e);
		}
	}, new NewMessage({}));
	console.log("Telegram Sync => User MTProto message listener active.");
}
