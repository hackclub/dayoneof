// Addresses live in their own table, matched to participants by slack_id, so the sensitive fields
// are never read by the public pages or anything that lists participants.
import {
	SHIPPING_TABLE,
	FINAL_SHIPPING_TABLE,
	END_FEEDBACK_TABLE,
	TABLES,
	F,
	PARTICIPANT_HAS_SLACK_ID,
	appEnv,
	config
} from './config.js';
import * as airtable from './airtable.js';
import * as slack from './slack.js';
import { messages } from './messages.js';
import {
	prizesEarned,
	acceptedDaysBySlackId,
	reviewedDaysBySlackId,
	FINISH_REVIEWED_DAYS,
	PRIZE_NAMES
} from './streak.js';

/**
 * @param {string | undefined} slackId
 * @param {number | null | undefined} lastMilestone
 * @param {number} acceptedDays
 */
export function prizesFor(slackId, lastMilestone, acceptedDays) {
	if (slackId && config.allPrizesSlackIds.includes(slackId)) return PRIZE_NAMES;
	return prizesEarned(lastMilestone, acceptedDays);
}

/** @param {string} slackId */
export function findShipping(slackId) {
	return airtable.find(FINAL_SHIPPING_TABLE, airtable.eq(F.shipping.slackId, slackId));
}

/**
 * @param {string} slackId
 * @param {Record<string, any>} fields
 */
export async function saveShipping(slackId, fields) {
	const record = {
		...fields,
		[F.shipping.slackId]: slackId,
		[F.shipping.submittedAt]: new Date().toISOString()
	};
	const existing = await findShipping(slackId);
	if (existing) await airtable.update(FINAL_SHIPPING_TABLE, existing.id, record);
	else await airtable.create(FINAL_SHIPPING_TABLE, record);
}

/** @param {import('./airtable.js').AirtableRecord | null | undefined} participant */
export async function prizesEarnedBy(participant) {
	return (await progressOf(participant)).prizes;
}

/** @param {import('./airtable.js').AirtableRecord | null | undefined} participant */
export async function progressOf(participant) {
	if (!participant) return { prizes: [], reviewedDays: 0 };
	const slackId = participant.fields[F.participants.slackId];
	const submissions = await airtable.list(TABLES.submissions, {
		filterByFormula: airtable.eq(F.submissions.slackId, slackId)
	});
	const accepted = acceptedDaysBySlackId(submissions).get(slackId) ?? 0;
	const reviewed = reviewedDaysBySlackId(submissions).get(slackId) ?? 0;
	return {
		prizes: prizesFor(slackId, participant.fields[F.participants.lastMilestone], accepted),
		reviewedDays: config.allPrizesSlackIds.includes(slackId) ? Math.max(reviewed, FINISH_REVIEWED_DAYS) : reviewed
	};
}

// DMs the /end link when this review is the one that takes them to FINISH_REVIEWED_DAYS.
// Prod only, so the dev bot never sends it.
/**
 * @param {import('./airtable.js').AirtableRecord} participant
 * @param {string} submissionId
 */
export async function sendEndFormIfFinished(participant, submissionId) {
	if (appEnv !== 'prod') return;
	const slackId = participant.fields[F.participants.slackId];
	const submissions = await airtable.list(TABLES.submissions, {
		filterByFormula: airtable.eq(F.submissions.slackId, slackId)
	});
	const after = reviewedDaysBySlackId(submissions).get(slackId) ?? 0;
	const before =
		reviewedDaysBySlackId(submissions.filter((s) => s.id !== submissionId)).get(slackId) ?? 0;
	if (before >= FINISH_REVIEWED_DAYS || after < FINISH_REVIEWED_DAYS) return;
	const accepted = acceptedDaysBySlackId(submissions).get(slackId) ?? 0;
	if (!prizesFor(slackId, participant.fields[F.participants.lastMilestone], accepted).length) return;
	if (await airtable.find(END_FEEDBACK_TABLE, airtable.eq(F.endFeedback.slackId, slackId))) return;
	await slack.dmWithoutUnfurls(slackId, messages.endFormDm());
}

// Keeps eligible_prizes in step with what each participant earned so the table can be worked from directly.
export async function syncEligiblePrizes() {
	const [participants, shipping, submissions] = await Promise.all([
		airtable.list(TABLES.participants, { filterByFormula: PARTICIPANT_HAS_SLACK_ID }),
		airtable.list(SHIPPING_TABLE),
		airtable.list(TABLES.submissions)
	]);
	const milestones = new Map(
		participants.map((p) => [p.fields[F.participants.slackId], p.fields[F.participants.lastMilestone]])
	);
	const accepted = acceptedDaysBySlackId(submissions);
	let updated = 0;
	for (const row of shipping) {
		const slackId = row.fields[F.shipping.slackId];
		const eligible = prizesFor(slackId, milestones.get(slackId), accepted.get(slackId) ?? 0);
		if ((row.fields[F.shipping.eligiblePrizes] ?? []).join() === eligible.join()) continue;
		await airtable.update(SHIPPING_TABLE, row.id, { [F.shipping.eligiblePrizes]: eligible });
		updated++;
	}
	return updated;
}
