import { TABLES, F, PARTICIPANT_HAS_SLACK_ID, isAdmin, isReviewer } from '$lib/server/config.js';
import { isYswsEligible } from '$lib/server/verification.js';
import * as airtable from '$lib/server/airtable.js';
import { count } from '$lib/format';
import { buildWall, cap, NAME_MAX } from '$lib/server/wall.js';

export async function load({ locals }) {
	const [participants, allSubmissions] = await Promise.all([
		airtable.listCached(TABLES.participants, { filterByFormula: PARTICIPANT_HAS_SLACK_ID }),
		airtable.listCached(TABLES.submissions, {
			sort: [{ field: F.submissions.postedAt, direction: 'desc' }]
		})
	]);

	const session = locals.session;
	// The cached list can miss a first sign-in or a just-confirmed timezone, so those re-fetch.
	const cached = session
		? participants.find((p) => p.fields[F.participants.slackId] === session.slackId)
		: null;
	const me =
		session && !cached?.fields[F.participants.tzConfirmed]
			? await airtable.find(TABLES.participants, airtable.eq(F.participants.slackId, session.slackId))
			: cached;

	return {
		session,
		isAdmin: isAdmin(session?.slackId),
		isReviewer: isReviewer(session?.slackId),
		name: me ? cap(me.fields[F.participants.name], NAME_MAX) || null : null,
		avatar: me?.fields[F.participants.avatar] || '',
		tz: me?.fields[F.participants.tz] || 'America/New_York',
		tzConfirmed: !!me?.fields[F.participants.tzConfirmed],
		verified: isYswsEligible(me?.fields[F.participants.yswsEligible]),
		hasPosted:
			!!session &&
			(count(me?.fields[F.participants.daysCompleted]) > 0 ||
				allSubmissions.some((s) => s.fields[F.submissions.slackId] === session.slackId)),
		...buildWall(participants, allSubmissions)
	};
}
