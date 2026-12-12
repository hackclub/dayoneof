import { redirect } from '@sveltejs/kit';
import { TABLES, F, PARTICIPANT_HAS_SLACK_ID, config, isPastClose } from '$lib/server/config.js';
import * as airtable from '$lib/server/airtable.js';
import { count } from '$lib/format';
import { hasSignedInBefore, rememberSignIn } from '$lib/server/session.js';
import { compareStreaks, acceptedDaysBySlackId } from '$lib/server/streak.js';
import { prizesFor } from '$lib/server/shipping.js';
import { buildWall, peakStreaksOf } from '$lib/server/wall.js';

const LEADERBOARD_SIZE = 8;

export async function load({ locals, cookies }) {
	const archived = config.programDone || isPastClose();
	if (!archived) {
		if (locals.session) {
			rememberSignIn(cookies);
			redirect(302, '/home');
		}
		if (hasSignedInBefore(cookies)) redirect(302, '/api/auth/login');
	}

	const [allSubmissions, participants] = await Promise.all([
		airtable.listCached(TABLES.submissions, {
			sort: [{ field: F.submissions.postedAt, direction: 'desc' }]
		}),
		airtable.listCached(TABLES.participants, { filterByFormula: PARTICIPANT_HAS_SLACK_ID })
	]);
	const submissions = allSubmissions.filter(
		(s) => !s.fields[F.submissions.deletedAt] && !s.fields[F.submissions.pendingCheck]
	);

	const views = submissions.map((s) => s.fields[F.submissions.views] ?? 0);

	const leaderboard = archived
		? []
		: [...participants]
				.sort(compareStreaks)
				.slice(0, LEADERBOARD_SIZE)
				.map((p) => ({
					slackId: p.fields[F.participants.slackId],
					name: p.fields[F.participants.name] || 'Unknown',
					streak: count(p.fields[F.participants.currentStreak])
				}));

	const wall = archived ? buildWall(participants, allSubmissions, { peakStreaks: true }) : null;

	return {
		totalViews: views.reduce((sum, v) => sum + v, 0),
		mostViewedVideo: views.reduce((max, v) => Math.max(max, v), 0),
		participants: participants.length,
		archived,
		leaderboard,
		wall,
		final: wall && finalStats(participants, allSubmissions, submissions, wall.videosPosted)
	};
}

/**
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} participants
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} allSubmissions
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} submissions
 * @param {number} videosPosted
 */
function finalStats(participants, allSubmissions, submissions, videosPosted) {
	const acceptedDays = acceptedDaysBySlackId(allSubmissions);
	const prizesGiven = participants.reduce((sum, p) => {
		const slackId = p.fields[F.participants.slackId];
		return sum + prizesFor(slackId, p.fields[F.participants.lastMilestone], acceptedDays.get(slackId) ?? 0).length;
	}, 0);
	const peaks = [...peakStreaksOf(participants, submissions).values()];
	return {
		posters: new Set(submissions.map((s) => s.fields[F.submissions.slackId])).size,
		videosPosted,
		prizesGiven,
		reached25: peaks.filter((streak) => streak >= 25).length
	};
}
