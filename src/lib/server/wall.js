import { F } from '$lib/server/config.js';
import { count } from '$lib/format';
import { compareStreaks } from '$lib/server/streak.js';
import { groupByVideo, videoPlatforms } from '$lib/server/videos.js';

const BOARD_SIZE = 10;

// Names and titles arrive from Slack profiles and video captions, so nothing about their length is
// guaranteed. Truncating here rather than only in CSS keeps a 300-character display name from
// riding along in the payload and out of its box on every surface that renders it.
export const NAME_MAX = 40;
const TITLE_MAX = 90;

/**
 * @param {unknown} value
 * @param {number} max
 */
export function cap(value, max) {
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

/**
 * Each participant's highest streak, from what their live posts recorded and their current one.
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} participants
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} submissions
 */
export function peakStreaksOf(participants, submissions) {
	/** @type {Map<string, number>} */
	const peaks = new Map(
		participants.map((p) => [p.fields[F.participants.slackId], count(p.fields[F.participants.currentStreak])])
	);
	for (const s of submissions) {
		const id = s.fields[F.submissions.slackId];
		const streak = count(s.fields[F.submissions.streakAtPost]);
		if (streak > (peaks.get(id) ?? 0)) peaks.set(id, streak);
	}
	return peaks;
}

/**
 * The video wall and leaderboards. `peakStreaks` ranks by the highest streak anyone reached.
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} participants
 * @param {import('$lib/server/airtable.js').AirtableRecord[]} allSubmissions
 * @param {{ peakStreaks?: boolean }} [options]
 */
export function buildWall(participants, allSubmissions, { peakStreaks = false } = {}) {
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

	const peakBySlackId = peakStreaks ? peakStreaksOf(participants, submissions) : new Map();
	/** @param {import('$lib/server/airtable.js').AirtableRecord} p */
	const peak = (p) => peakBySlackId.get(p.fields[F.participants.slackId]) ?? 0;

	const byStreak = participants
		.filter((p) => (peakStreaks ? peak(p) : count(p.fields[F.participants.currentStreak])) > 0)
		.sort(peakStreaks ? (a, b) => peak(b) - peak(a) : compareStreaks)
		.slice(0, BOARD_SIZE)
		.map((p) => ({
			slackId: p.fields[F.participants.slackId],
			name: nameBySlackId.get(p.fields[F.participants.slackId]) ?? 'Unknown',
			streak: peakStreaks ? peak(p) : count(p.fields[F.participants.currentStreak]),
			freezes: peakStreaks ? 0 : count(p.fields[F.participants.streakFreezes])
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

	return {
		videosPosted: videos.length,
		totalViews: videos.reduce((sum, v) => sum + v.views, 0),
		videos: videos.filter((v) => !warnedKeys.has(v.key)),
		byStreak,
		byViews,
		byVideo
	};
}
