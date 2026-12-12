// Addresses live in their own table, matched to participants by slack_id, so the sensitive fields
// are never read by the public pages or anything that lists participants.
import {
	SHIPPING_TABLE,
	FINAL_SHIPPING_TABLE,
	END_FEEDBACK_TABLE,
	TABLES,
	F,
	PARTICIPANT_HAS_SLACK_ID,
	END_FORM_CLOSES_AT,
	END_FORM_NUDGE_AT,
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
	PRIZE_NAMES,
	cantReachNextPrize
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
	if (appEnv !== 'prod' || Date.now() >= END_FORM_CLOSES_AT.getTime()) return;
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
	if (participant.fields[F.participants.endFormDmAt]) return;
	if (await airtable.find(END_FEEDBACK_TABLE, airtable.eq(F.endFeedback.slackId, slackId))) return;
	await sendEndFormDm(participant);
}

/** @param {import('./airtable.js').AirtableRecord} participant */
async function sendEndFormDm(participant) {
	await slack.dmWithoutUnfurls(participant.fields[F.participants.slackId], messages.endFormDm());
	await airtable.update(TABLES.participants, participant.id, {
		[F.participants.endFormDmAt]: new Date().toISOString()
	});
}

// Hourly: DMs the /end link to anyone it opened early for because their next prize is out of reach.
export async function runEndFormDms() {
	if (appEnv !== 'prod' || Date.now() >= END_FORM_CLOSES_AT.getTime()) return { endFormDms: 0 };
	const participants = await airtable.list(TABLES.participants, {
		filterByFormula: `AND(${PARTICIPANT_HAS_SLACK_ID}, {${F.participants.endFormDmAt}} = BLANK())`
	});
	const due = participants.filter((p) => cantReachNextPrize(p.fields));
	if (!due.length) return { endFormDms: 0 };
	const [submissions, feedback] = await Promise.all([
		airtable.list(TABLES.submissions),
		airtable.list(END_FEEDBACK_TABLE)
	]);
	const accepted = acceptedDaysBySlackId(submissions);
	const submitted = new Set(feedback.map((r) => r.fields[F.endFeedback.slackId]));
	let sent = 0;
	for (const participant of due) {
		const slackId = participant.fields[F.participants.slackId];
		if (submitted.has(slackId)) continue;
		const lastMilestone = participant.fields[F.participants.lastMilestone];
		if (!prizesFor(slackId, lastMilestone, accepted.get(slackId) ?? 0).length) continue;
		try {
			await sendEndFormDm(participant);
			sent++;
		} catch (err) {
			console.error('end form dm failed', slackId, err);
		}
	}
	return { endFormDms: sent };
}

// Once, from END_FORM_NUDGE_AT: reminds everyone with a prize who hasn't claimed. end_form_dm_at
// moving past the nudge time marks who already got it.
export async function runEndFormNudge() {
	const now = Date.now();
	if (appEnv !== 'prod' || now < END_FORM_NUDGE_AT.getTime() || now >= END_FORM_CLOSES_AT.getTime()) {
		return { endFormNudges: 0 };
	}
	const [participants, submissions, feedback] = await Promise.all([
		airtable.list(TABLES.participants, { filterByFormula: PARTICIPANT_HAS_SLACK_ID }),
		airtable.list(TABLES.submissions),
		airtable.list(END_FEEDBACK_TABLE)
	]);
	const accepted = acceptedDaysBySlackId(submissions);
	const submitted = new Set(feedback.map((r) => r.fields[F.endFeedback.slackId]));
	let sent = 0;
	for (const participant of participants) {
		const slackId = participant.fields[F.participants.slackId];
		if (submitted.has(slackId)) continue;
		if (Date.parse(participant.fields[F.participants.endFormDmAt] ?? '') >= END_FORM_NUDGE_AT.getTime()) continue;
		const lastMilestone = participant.fields[F.participants.lastMilestone];
		if (!prizesFor(slackId, lastMilestone, accepted.get(slackId) ?? 0).length) continue;
		try {
			await slack.dmWithoutUnfurls(slackId, messages.endFormNudge());
			await airtable.update(TABLES.participants, participant.id, {
				[F.participants.endFormDmAt]: new Date().toISOString()
			});
			sent++;
		} catch (err) {
			console.error('end form nudge failed', slackId, err);
		}
	}
	return { endFormNudges: sent };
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
