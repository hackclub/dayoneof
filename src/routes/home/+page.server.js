import { TABLES, F, PARTICIPANT_HAS_SLACK_ID, isAdmin, isReviewer } from '$lib/server/config.js';
import { isYswsEligible } from '$lib/server/verification.js';
import * as airtable from '$lib/server/airtable.js';
import { count } from '$lib/format';
import { compareStreaks } from '$lib/server/streak.js';
import { groupByVideo, videoPlatforms } from '$lib/server/videos.js';

const BOARD_SIZE = 10;

// Names and titles arrive from Slack profiles and video captions, so nothing about their length is
// guaranteed. Truncating here rather than only in CSS keeps a 300-character display name from
// riding along in the payload and out of its box on every surface that renders it.
const NAME_MAX = 40;
const TITLE_MAX = 90;

/**
 * @param {unknown} value
 * @param {number} max
 */
function cap(value, max) {
	const text = String(value ?? '').trim();
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** @param {import('$lib/server/airtable.js').AirtableRecord[]} rows */
function warned(rows) {
	return rows.some((s) =>
		String(s.fields[F.submissions.reviewFeedback] ?? '')
			.split('\n')
			.some((line) => line.startsWith('Warning: '))
	);
}

export async function load({ locals }) {
	const [participants, allSubmissions] = await Promise.all([
		airtable.listCached(TABLES.participants, { filterByFormula: PARTICIPANT_HAS_SLACK_ID }),
		airtable.listCached(TABLES.submissions, {
			sort: [{ field: F.submissions.postedAt, direction: 'desc' }]
		})
	]);
	const submissions = allSubmissions.filter(
		(s) => !s.fields[F.submissions.deletedAt] && !s.fields[F.submissions.pendingCheck]
	);

	const nameBySlackId = new Map(
		participants.map((p) => [
			p.fields[F.participants.slackId],
			cap(p.fields[F.participants.name], NAME_MAX) || 'Unknown'
		])
	);

	const grouped = groupByVideo(submissions);
	const warnedKeys = new Set(grouped.filter(({ rows }) => warned(rows)).map(({ primary }) => primary.id));
	const videos = grouped.map(({ primary, rows, views }) => {
		const platforms = videoPlatforms(rows).map((p) => ({ ...p, title: cap(p.title, TITLE_MAX) }));
		return {
			key: primary.id,
			slackId: primary.fields[F.submissions.slackId],
			name: nameBySlackId.get(primary.fields[F.submissions.slackId]) ?? 'Unknown',
			url: platforms[0].url,
			platform: platforms[0].platform,
			title: platforms[0].title,
			platforms,
			postedAt: primary.fields[F.submissions.postedAt],
			starred: primary.fields[F.submissions.reviewStatus] === 'starred',
			views: count(views)
		};
	});

	const byStreak = participants
		.filter((p) => count(p.fields[F.participants.currentStreak]) > 0)
		.sort(compareStreaks)
		.slice(0, BOARD_SIZE)
		.map((p) => ({
			slackId: p.fields[F.participants.slackId],
			name: nameBySlackId.get(p.fields[F.participants.slackId]) ?? 'Unknown',
			streak: count(p.fields[F.participants.currentStreak]),
			freezes: count(p.fields[F.participants.streakFreezes])
		}));

	const byViews = participants
		.filter((p) => count(p.fields[F.participants.totalViews]) > 0)
		.sort(
			(a, b) =>
				count(b.fields[F.participants.totalViews]) - count(a.fields[F.participants.totalViews])
		)
		.slice(0, BOARD_SIZE)
		.map((p) => ({
			slackId: p.fields[F.participants.slackId],
			name: nameBySlackId.get(p.fields[F.participants.slackId]) ?? 'Unknown',
			views: count(p.fields[F.participants.totalViews])
		}));

	const byVideo = videos.filter((v) => v.views > 0).sort((a, b) => b.views - a.views).slice(0, BOARD_SIZE);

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
		videosPosted: videos.length,
		totalViews: videos.reduce((sum, v) => sum + v.views, 0),
		videos: videos.filter((v) => !warnedKeys.has(v.key)),
		byStreak,
		byViews,
		byVideo
	};
}
