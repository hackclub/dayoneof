// One-off nudge: DMs everyone on a live streak with more than 4 videos where at least one video is
// missing an Instagram or YouTube link. Skips anyone with reminders off, and anyone already in the
// sent log so a rerun can't double-DM.
//
//   node --env-file=.env scripts/nudge_platforms.js                 # print who would get it
//   node --env-file=.env scripts/nudge_platforms.js --to U0123ABC   # send only to one user (test)
//   node --env-file=.env scripts/nudge_platforms.js --apply         # send to everyone

import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
	tablesFor,
	PARTICIPANT_HAS_SLACK_ID,
	SUBMISSION_NOT_DELETED,
	SUBMISSION_CHECKED,
	F
} from '../src/lib/server/schema.js';

const API = 'https://api.airtable.com/v0';
const MIN_VIDEOS = 5;
const REQUIRED_PLATFORMS = ['instagram', 'youtube'];
const SEND_DELAY_MS = 1200;

/** @type {'dev' | 'prod'} */
const appEnv = process.env.APP_ENV?.trim().toLowerCase() === 'prod' ? 'prod' : 'dev';
const apply = process.argv.includes('--apply');
const toIndex = process.argv.indexOf('--to');
const testUser = toIndex === -1 ? null : process.argv[toIndex + 1];

/**
 * Mirrors config.js: NAME_DEV / NAME_PROD wins, unsuffixed name is the shared fallback.
 * @param {string} name
 */
function envVar(name) {
	const value = process.env[`${name}_${appEnv.toUpperCase()}`] || process.env[name];
	if (!value) throw new Error(`missing required env var: ${name} (APP_ENV=${appEnv})`);
	return value;
}

const slackToken = envVar('SLACK_BOT_TOKEN');

const logDir = process.env.BACKUP_DIR || 'backups';
const logPath = join(logDir, `nudge_platforms_${appEnv}.log`);

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {string} method
 * @param {Record<string, string>} params
 * @returns {Promise<any>}
 */
async function slack(method, params) {
	const res = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${slackToken}`,
			'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8'
		},
		body: new URLSearchParams(params)
	});
	if (res.status === 429) {
		await sleep((Number(res.headers.get('retry-after')) || 1) * 1000);
		return slack(method, params);
	}
	const data = await res.json();
	if (!data.ok) throw new Error(`slack ${method} failed: ${data.error}`);
	return data;
}

/**
 * @param {string} table
 * @param {string} filterByFormula
 * @param {string[]} fields
 * @returns {Promise<{ id: string, fields: Record<string, any> }[]>}
 */
async function airtableRows(table, filterByFormula, fields) {
	const token = envVar('AIRTABLE_TOKEN');
	const baseId = envVar('AIRTABLE_BASE_ID');
	const rows = [];
	let offset;
	do {
		const params = new URLSearchParams({ pageSize: '100', filterByFormula });
		for (const field of fields) params.append('fields[]', field);
		if (offset) params.set('offset', offset);
		const res = await fetch(`${API}/${baseId}/${encodeURIComponent(table)}?${params}`, {
			headers: { Authorization: `Bearer ${token}` }
		});
		if (!res.ok) throw new Error(`airtable GET ${table} failed: ${res.status} ${await res.text()}`);
		const page = await res.json();
		for (const record of page.records) rows.push({ id: record.id, fields: record.fields });
		offset = page.offset;
	} while (offset);
	return rows;
}

async function targetsWithCounts() {
	const tables = tablesFor(appEnv);
	const participants = await airtableRows(
		tables.participants,
		`AND(${PARTICIPANT_HAS_SLACK_ID}, {${F.participants.currentStreak}} > 0, NOT({${F.participants.remindersOff}}))`,
		[F.participants.slackId]
	);
	const streaking = new Set(participants.map((p) => p.fields[F.participants.slackId]));
	const submissions = await airtableRows(
		tables.submissions,
		`AND(${SUBMISSION_NOT_DELETED}, ${SUBMISSION_CHECKED})`,
		[F.submissions.slackId, F.submissions.platform, F.submissions.primarySubmission]
	);

	/** @type {Map<string, { slackId: string, platforms: Set<string> }>} */
	const videos = new Map();
	for (const s of submissions) {
		if (!s.fields[F.submissions.primarySubmission]) {
			videos.set(s.id, { slackId: s.fields[F.submissions.slackId], platforms: new Set() });
		}
	}
	for (const s of submissions) {
		const video = videos.get(s.fields[F.submissions.primarySubmission] || s.id);
		video?.platforms.add(String(s.fields[F.submissions.platform] ?? ''));
	}

	/** @type {Map<string, { total: number, missing: number }>} */
	const byUser = new Map();
	for (const { slackId, platforms } of videos.values()) {
		if (!streaking.has(slackId)) continue;
		const counts = byUser.get(slackId) ?? { total: 0, missing: 0 };
		counts.total++;
		if (!REQUIRED_PLATFORMS.every((p) => platforms.has(p))) counts.missing++;
		byUser.set(slackId, counts);
	}
	return [...byUser].filter(([, c]) => c.total >= MIN_VIDEOS && c.missing > 0);
}

function sentLog() {
	if (!existsSync(logPath)) return new Set();
	return new Set(readFileSync(logPath, 'utf8').split('\n').filter(Boolean));
}

const text = `hi! we noticed you don't upload your videos to both Instagram and Youtube. These platforms get the most engagement and in turn the most real-world feedback for you on how your videos do at capturing attention to showcase your work. We highly recommend uploading to both, and you can retroactively add links to the thread of each of your submission (for example, if you don't currently upload on Instagram, we recommend uploading your old videos twice a day to the account until you're caught up). Keep up the good work!`;

/** @param {string} user */
async function send(user) {
	const { channel } = await slack('conversations.open', { users: user });
	await slack('chat.postMessage', { channel: channel.id, text, unfurl_links: 'false', unfurl_media: 'false' });
}

console.log(`--- message ---\n${text}\n---------------`);

if (testUser) {
	await send(testUser);
	console.log(`sent test to ${testUser}`);
	process.exit(0);
}

const sent = sentLog();
const eligible = (await targetsWithCounts()).filter(([id]) => !sent.has(id));
const targets = eligible.map(([id]) => id);
console.log(`${targets.length} participants to nudge (APP_ENV=${appEnv}, ${sent.size} already sent)`);

if (!apply) {
	for (const [id, c] of eligible) console.log(`${id}  ${c.missing}/${c.total} videos missing a platform`);
	console.log('dry run, pass --apply to send');
	process.exit(0);
}

mkdirSync(logDir, { recursive: true });
let failed = 0;
for (const [i, user] of targets.entries()) {
	try {
		await send(user);
		appendFileSync(logPath, `${user}\n`);
		console.log(`  ${i + 1}/${targets.length} ${user}: ok`);
	} catch (err) {
		failed++;
		console.log(`  ${i + 1}/${targets.length} ${user}: ${err instanceof Error ? err.message : err}`);
	}
	await sleep(SEND_DELAY_MS);
}
console.log(`done, ${targets.length - failed} sent, ${failed} failed (log: ${logPath})`);
