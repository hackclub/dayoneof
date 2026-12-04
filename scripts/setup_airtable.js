// Creates (or tops up) the tables this app needs in an Airtable base, so standing up a second
// base for testing is one command instead of a couple dozen clicks. Safe to re-run: existing
// tables and fields are left alone, only missing ones are added.
//
//   node --env-file=.env scripts/setup_airtable.js dev
//   node --env-file=.env scripts/setup_airtable.js prod
//
// Needs a token with schema.bases:write on top of the data scopes the app itself uses.

import {
	tablesFor,
	shippingTableFor,
	finalShippingTableFor,
	statsTableFor,
	feedbackTableFor,
	endFeedbackTableFor,
	F,
	YES_MAYBE_NO,
	DAY_STATUSES,
	REVIEW_STATUSES,
	PARTICIPANT_STATUSES
} from '../src/lib/server/schema.js';
import { PRIZE_NAMES } from '../src/lib/server/streak.js';
import { SHIRT_SIZES } from '../src/lib/prizes.js';

const META = 'https://api.airtable.com/v0/meta/bases';

const text = { type: 'singleLineText' };
const int = { type: 'number', options: { precision: 0 } };
const check = { type: 'checkbox', options: { icon: 'check', color: 'greenBright' } };
const when = {
	type: 'dateTime',
	options: { timeZone: 'utc', dateFormat: { name: 'iso' }, timeFormat: { name: '24hour' } }
};
/** @param {string[]} names */
const select = (names) => ({
	type: 'singleSelect',
	options: { choices: names.map((name) => ({ name })) }
});
/** @param {string[]} names */
const multiSelect = (names) => ({
	type: 'multipleSelects',
	options: { choices: names.map((name) => ({ name })) }
});

// First field of each table is its primary field.
/** @param {'dev' | 'prod'} appEnv */
function schemaFor(appEnv) {
	const TABLES = tablesFor(appEnv);
	const shippingFields = [
		{ name: F.shipping.slackId, ...text },
		{ name: F.shipping.firstName, ...text },
		{ name: F.shipping.lastName, ...text },
		{ name: F.shipping.email, type: 'email' },
		{ name: F.shipping.slackUsername, ...text },
		{ name: F.shipping.addressLine1, ...text },
		{ name: F.shipping.addressLine2, ...text },
		{ name: F.shipping.city, ...text },
		{ name: F.shipping.state, ...text },
		{ name: F.shipping.zip, ...text },
		{ name: F.shipping.country, ...text },
		{ name: F.shipping.birthday, type: 'date', options: { dateFormat: { name: 'iso' } } },
		{ name: F.shipping.shirtSize, ...select(SHIRT_SIZES) },
		{ name: F.shipping.phone, type: 'phoneNumber' },
		{ name: F.shipping.eligiblePrizes, ...multiSelect(PRIZE_NAMES) },
		{ name: F.shipping.shippedPrizes, ...multiSelect(PRIZE_NAMES) },
			{ name: F.shipping.submittedAt, ...when }
	];
	return [
		{
			name: TABLES.participants,
			fields: [
				{ name: F.participants.slackId, ...text },
				{ name: F.participants.name, ...text },
				{ name: F.participants.email, type: 'email' },
				{ name: F.participants.avatar, ...text },
				{ name: F.participants.tz, ...text },
				{ name: F.participants.tzConfirmed, ...check },
				{ name: F.participants.status, ...select(PARTICIPANT_STATUSES) },
				{ name: F.participants.verificationStatus, ...text },
				{ name: F.participants.yswsEligible, ...check },
				{ name: F.participants.daysCompleted, ...int },
				{ name: F.participants.streakFreezes, ...int },
				{ name: F.participants.currentStreak, ...int },
				{ name: F.participants.lastMilestone, ...int },
				{ name: F.participants.lastMilestoneAt, ...when },
				{ name: F.participants.remindersOff, ...check },
				{ name: F.participants.lastReminderDay, ...text },
				{ name: F.participants.nudgedAt, ...when },
				{ name: F.participants.lastDay, ...text },
				{ name: F.participants.totalViews, ...int },
				{ name: F.participants.warnings, ...int },
				{ name: F.participants.endFormDmAt, ...when }
			]
		},
		{
			name: TABLES.days,
			fields: [
				{ name: F.days.slackId, ...text },
				{ name: F.days.date, ...text },
				{ name: F.days.status, ...select(DAY_STATUSES) },
				{ name: F.days.deletedAt, ...when }
			]
		},
		{
			name: TABLES.submissions,
			fields: [
				{ name: F.submissions.submissionId, type: 'autoNumber' },
				{ name: F.submissions.slackId, ...text },
				{ name: F.submissions.url, ...text },
				{ name: F.submissions.platform, ...text },
				{ name: F.submissions.videoId, ...text },
				{ name: F.submissions.postedAt, ...when },
				{ name: F.submissions.day, ...text },
				{ name: F.submissions.countedTowardStreak, ...check },
				{ name: F.submissions.channelId, ...text },
				{ name: F.submissions.messageTs, ...text },
				{ name: F.submissions.views, ...int },
				{ name: F.submissions.title, ...text },
				{ name: F.submissions.thumbnailUrl, ...text },
				{ name: F.submissions.archiveUrl, ...text },
				{ name: F.submissions.unifiedId, ...text },
				{ name: F.submissions.replyMessageTs, ...text },
				{ name: F.submissions.replyStats, ...text },
				{ name: F.submissions.streakAtPost, ...int },
				{ name: F.submissions.freezesAtPost, ...int },
				{ name: F.submissions.deletedAt, ...when },
				{ name: F.submissions.preDeleteState, type: 'multilineText' },
				{ name: F.submissions.messageDeletedAt, ...when },
				{ name: F.submissions.primarySubmission, ...text },
				{ name: F.submissions.noHcMention, ...check },
				{ name: F.submissions.likes, ...int },
				{ name: F.submissions.availability, ...text },
				{ name: F.submissions.availabilityCheckedAt, ...when },
				{ name: F.submissions.durationSeconds, type: 'number', options: { precision: 1 } },
				{ name: F.submissions.publishedAt, ...when },
				{ name: F.submissions.repeatOf, ...text },
				{ name: F.submissions.repeatReason, ...text },
				{ name: F.submissions.pendingCheck, ...check },
				{ name: F.submissions.reviewRequestedAt, ...when },
				{ name: F.submissions.reviewStatus, ...select(REVIEW_STATUSES) },
				{ name: F.submissions.reviewedBy, ...text },
				{ name: F.submissions.reviewedAt, ...when },
				{ name: F.submissions.reviewFeedback, type: 'multilineText' },
				{ name: F.submissions.escalatedBy, ...text },
				{ name: F.submissions.escalatedAt, ...when },
				{ name: F.submissions.accountHandle, ...text }
			]
		},
		{ name: shippingTableFor(appEnv), fields: shippingFields },
		{ name: finalShippingTableFor(appEnv), fields: shippingFields },
		{
			name: statsTableFor(appEnv),
			fields: Object.entries(F.stats).map(([key, name]) =>
				key === 'date'
					? { name, ...text }
					: key === 'takenAt'
						? { name, ...when }
						: key === 'details'
							? { name, type: 'multilineText' }
							: key === 'averageStreak' || key === 'nps'
								? { name, type: 'number', options: { precision: 1 } }
								: { name, ...int }
			)
		},
		{
			name: feedbackTableFor(appEnv),
			fields: [
				{ name: F.feedback.slackId, ...text },
				{ name: F.feedback.name, ...text },
				{ name: F.feedback.email, type: 'email' },
				{ name: F.feedback.score, ...int },
				{ name: F.feedback.heardFrom, type: 'multilineText' },
				{ name: F.feedback.doingWell, type: 'multilineText' },
				{ name: F.feedback.doBetter, type: 'multilineText' },
				{ name: F.feedback.otherFeedback, type: 'multilineText' },
				{ name: F.feedback.currentStreak, ...int },
				{ name: F.feedback.daysCompleted, ...int },
				{ name: F.feedback.submittedAt, ...when }
			]
		},
		{
			name: endFeedbackTableFor(appEnv),
			fields: [
				{ name: F.endFeedback.slackId, ...text },
				{ name: F.endFeedback.name, ...text },
				{ name: F.endFeedback.score, ...int },
				{ name: F.endFeedback.heardFrom, type: 'multilineText' },
				{ name: F.endFeedback.improvedDays, ...text },
				{ name: F.endFeedback.reviewsHelped, ...int },
				{ name: F.endFeedback.doAgain, ...select(YES_MAYBE_NO) },
				{ name: F.endFeedback.engagementHappy, ...int },
				{ name: F.endFeedback.reviewsFair, ...int },
				{ name: F.endFeedback.othersHelped, ...int },
				{ name: F.endFeedback.minutesPerVideo, ...int },
				{ name: F.endFeedback.keepPosting, ...select(YES_MAYBE_NO) },
				{ name: F.endFeedback.bestVideo, type: 'url' },
				{ name: F.endFeedback.doingWell, type: 'multilineText' },
				{ name: F.endFeedback.doBetter, type: 'multilineText' },
				{ name: F.endFeedback.nextProgram, type: 'multilineText' },
				{ name: F.endFeedback.currentStreak, ...int },
				{ name: F.endFeedback.daysCompleted, ...int },
				{ name: F.endFeedback.submittedAt, ...when }
			]
		}
	];
}

/**
 * Mirrors config.js: NAME_DEV / NAME_PROD wins, unsuffixed name is the shared fallback.
 * @param {string} name
 * @param {'dev' | 'prod'} appEnv
 */
function envVar(name, appEnv) {
	const value = process.env[`${name}_${appEnv.toUpperCase()}`] || process.env[name];
	if (!value) throw new Error(`missing required env var: ${name} (APP_ENV=${appEnv})`);
	return value;
}

/**
 * @param {string} token
 * @param {string} url
 * @param {RequestInit} [init]
 */
async function api(token, url, init) {
	const res = await fetch(url, {
		...init,
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
	});
	const body = await res.text();
	if (!res.ok) throw new Error(`airtable ${init?.method ?? 'GET'} ${url} failed: ${res.status} ${body}`);
	return JSON.parse(body);
}

async function main() {
	const arg = (process.argv[2] ?? process.env.APP_ENV ?? 'dev').trim().toLowerCase();
	if (arg !== 'dev' && arg !== 'prod') throw new Error(`usage: setup_airtable.js [dev|prod]`);
	const appEnv = /** @type {'dev' | 'prod'} */ (arg);

	const token = envVar('AIRTABLE_TOKEN', appEnv);
	const baseId = envVar('AIRTABLE_BASE_ID', appEnv);
	console.log(`setting up ${appEnv} tables in base ${baseId}`);

	const { tables: existing } = await api(token, `${META}/${baseId}/tables`);

	for (const table of schemaFor(appEnv)) {
		const found = existing.find(/** @param {{ name: string }} t */ (t) => t.name === table.name);
		if (!found) {
			await api(token, `${META}/${baseId}/tables`, {
				method: 'POST',
				body: JSON.stringify(table)
			});
			console.log(`  created ${table.name} (${table.fields.length} fields)`);
			continue;
		}

		const have = new Set(
			found.fields.map(/** @param {{ name: string }} f */ (f) => f.name)
		);
		const missing = table.fields.filter((f) => !have.has(f.name));
		for (const field of missing) {
			await api(token, `${META}/${baseId}/tables/${found.id}/fields`, {
				method: 'POST',
				body: JSON.stringify(field)
			});
		}
		console.log(
			missing.length
				? `  ${table.name} existed, added ${missing.map((f) => f.name).join(', ')}`
				: `  ${table.name} already up to date`
		);
	}

	console.log('done');
}

main().catch((err) => {
	const message = String(err.message);
	console.error(message);
	if (message.includes('INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND')) {
		console.error(
			'\nhint: Airtable returns this for both "no access" and "not found", so check all three at\n' +
				'https://airtable.com/create/tokens — the token needs the schema.bases:read AND\n' +
				'schema.bases:write scopes (read is separate; write does not imply it), plus this base\n' +
				'listed under its access, and the base id has to match.'
		);
	}
	if (message.includes('PRIMARY_FIELD')) {
		console.error(
			'hint: if Airtable rejects an autoNumber primary field, create that table by hand with ' +
				'submission_id as an Autonumber primary field, then re-run to add the rest.'
		);
	}
	// Not process.exit(): exiting from inside a rejection handler while fetch's handles are still
	// closing trips a libuv assertion on Windows.
	process.exitCode = 1;
});
