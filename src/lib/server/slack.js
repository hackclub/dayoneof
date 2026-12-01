import { createHmac, timingSafeEqual } from 'node:crypto';
import { config, requireEnv } from './config.js';

// Form-encoded, not JSON: Slack only accepts a JSON body on some write methods, and answers the
// rest as if the body were empty — users.info with a JSON body returns user_not_found for a user
// that plainly exists. Form encoding is accepted by every Web API method.
const MAX_RATE_LIMIT_RETRIES = 3;

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {string} method
 * @param {Record<string, unknown>} params
 * @param {number} [attempt]
 * @returns {Promise<any>}
 */
async function call(method, params, attempt = 0) {
	const body = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		// A skipped optional (an unthreaded message's thread_ts) would otherwise be sent as the
		// literal string "undefined".
		if (value === undefined || value === null) continue;
		body.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
	}

	const res = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${config.slackBotToken}`,
			'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8'
		},
		body
	});
	if (res.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
		await sleep((Number(res.headers.get('retry-after')) || 1) * 1000);
		return call(method, params, attempt + 1);
	}
	const data = await res.json();
	if (!data.ok) throw new Error(`slack ${method} failed: ${data.error}`);
	return data;
}

/**
 * @param {string} rawBody
 * @param {string | null} timestamp
 * @param {string | null} signature
 */
export function verifySignature(rawBody, timestamp, signature) {
	if (!timestamp || !signature) return false;
	if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 60 * 5) return false;
	const base = `v0:${timestamp}:${rawBody}`;
	const secret = requireEnv('SLACK_SIGNING_SECRET', config.slackSigningSecret);
	const expected = `v0=${createHmac('sha256', secret).update(base).digest('hex')}`;
	const a = Buffer.from(signature);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * @param {string} channel
 * @param {string} text
 * @param {string} [thread_ts]
 * @param {unknown[]} [blocks]
 */
export function postMessage(channel, text, thread_ts, blocks) {
	return call('chat.postMessage', { channel, text, thread_ts, blocks });
}

// For channel posts whose links shouldn't expand into previews.
/**
 * @param {string} channel
 * @param {string} text
 */
export function postMessageWithoutUnfurls(channel, text) {
	return call('chat.postMessage', { channel, text, unfurl_links: false, unfurl_media: false });
}

/**
 * @param {string} channel
 * @param {string} ts
 * @param {string} text
 * @param {unknown[]} [blocks]
 */
export function updateMessage(channel, ts, text, blocks) {
	return call('chat.update', { channel, ts, text, blocks });
}

/**
 * @param {string} user
 * @param {string} text
 * @param {unknown[]} [blocks]
 */
export async function dm(user, text, blocks) {
	return postMessage(await dmChannel(user), text, undefined, blocks);
}

// For DMs whose links shouldn't expand into previews.
/**
 * @param {string} user
 * @param {string} text
 * @param {unknown[]} [blocks]
 */
export async function dmWithoutUnfurls(user, text, blocks) {
	return call('chat.postMessage', {
		channel: await dmChannel(user),
		text,
		blocks,
		unfurl_links: false,
		unfurl_media: false
	});
}

/** @param {string} user */
export async function dmChannel(user) {
	const { channel } = await call('conversations.open', { users: user });
	return /** @type {string} */ (channel.id);
}

/**
 * @param {string} channel
 * @param {string} timestamp
 * @param {string} name
 */
export function addReaction(channel, timestamp, name) {
	return call('reactions.add', { channel, timestamp, name });
}

/**
 * @param {string} channel
 * @param {string} timestamp
 * @param {string} name
 */
export function removeReaction(channel, timestamp, name) {
	return call('reactions.remove', { channel, timestamp, name });
}

// The bot token can only delete the bot's own messages.
/**
 * @param {string} channel
 * @param {string} ts
 */
export function deleteMessage(channel, ts) {
	return call('chat.delete', { channel, ts });
}

// A deleted message is either gone or, if its thread still has replies, left as a tombstone.
/**
 * @param {string} channel
 * @param {string} ts
 */
export async function messageExists(channel, ts) {
	const message = await getMessage(channel, ts);
	return !!message && message.subtype !== 'tombstone';
}

/**
 * @param {string} channel
 * @param {string} ts
 * @returns {Promise<{ ts: string, text?: string, subtype?: string } | null>}
 */
export async function getMessage(channel, ts) {
	const { messages } = await call('conversations.history', {
		channel,
		latest: ts,
		oldest: ts,
		inclusive: true,
		limit: 1
	});
	const message = messages?.[0];
	return message?.ts === ts ? message : null;
}

/**
 * @param {string} method
 * @param {Record<string, unknown>} params
 * @returns {Promise<SlackMessage[]>}
 */
async function pages(method, params) {
	/** @type {SlackMessage[]} */
	const all = [];
	let cursor;
	do {
		const data = await call(method, { ...params, limit: 200, cursor });
		all.push(...(data.messages ?? []));
		cursor = data.response_metadata?.next_cursor || undefined;
	} while (cursor);
	return all;
}

/** @typedef {{ ts: string, text?: string, user?: string, bot_id?: string, reactions?: { name: string, users?: string[] }[] }} SlackMessage */

// The parent and every reply. An unthreaded message comes back on its own.
/**
 * @param {string} channel
 * @param {string} ts
 */
export function threadMessages(channel, ts) {
	return pages('conversations.replies', { channel, ts });
}

/**
 * @param {string} channel
 * @param {string} oldest a Slack ts
 */
export function historySince(channel, oldest) {
	return pages('conversations.history', { channel, oldest });
}

/**
 * @param {string} channel
 * @param {string} ts
 */
export function permalink(channel, ts) {
	return `https://hackclub.enterprise.slack.com/archives/${channel}/p${ts.replace('.', '')}`;
}

/** @param {string} userId */
export async function usersInfo(userId) {
	const { user } = await call('users.info', { user: userId });
	return user;
}

/** Identifies the bot itself — used to tell "the bot joined a channel" apart from a human. */
export async function authTest() {
	return call('auth.test', {});
}

// Cached across requests — the bot's own id never changes for a given token.
/** @type {string | undefined} */
let cachedBotUserId;

export async function botUserId() {
	cachedBotUserId ??= /** @type {string} */ ((await authTest()).user_id);
	return cachedBotUserId;
}

/**
 * @param {string} channel
 * @param {string[]} users
 */
export function inviteToChannel(channel, users) {
	return call('conversations.invite', { channel, users: users.join(',') });
}
