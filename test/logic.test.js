import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	streakDay,
	addDays,
	isPostTooOld,
	freezesAfterPost,
	settleMissedDays,
	nextMilestone,
	viewMilestoneCrossed,
	afterDeletingPost,
	postEarnedFreeze,
	isSameDayUpload,
	cantReachNextPrize
} from '../src/lib/server/streak.js';

test('streakDay rolls over at 3am local time', () => {
	assert.equal(streakDay('UTC', new Date('2026-01-10T02:59:00Z')), '2026-01-09');
	assert.equal(streakDay('UTC', new Date('2026-01-10T03:00:00Z')), '2026-01-10');
	assert.equal(streakDay('America/New_York', new Date('2026-01-10T07:30:00Z')), '2026-01-09');
	assert.equal(streakDay('America/New_York', new Date('2026-01-10T08:00:00Z')), '2026-01-10');
	assert.equal(streakDay(undefined, new Date('2026-01-10T12:00:00Z')), '2026-01-10');
});

test('addDays crosses month and year boundaries', () => {
	assert.equal(addDays('2026-01-31', 1), '2026-02-01');
	assert.equal(addDays('2026-01-01', -1), '2025-12-31');
});

test('isPostTooOld rejects only past the given age limit', () => {
	const now = new Date('2026-01-10T12:00:00Z');
	assert.equal(isPostTooOld('2026-01-10T11:00:00Z', 2, now), false);
	assert.equal(isPostTooOld('2026-01-08T12:00:01Z', 2, now), false);
	assert.equal(isPostTooOld('2026-01-08T11:59:59Z', 2, now), true);
	assert.equal(isPostTooOld('2025-12-01T00:00:00Z', 2, now), true);
	assert.equal(isPostTooOld('2026-01-08T12:00:00+00:00', 2, now), false);
	assert.equal(isPostTooOld('2026-01-08T11:59:59Z', 5, now), false);
	assert.equal(isPostTooOld('2026-01-08T11:59:59Z', 1, now), true);
});

test('isPostTooOld allows a post whose age cannot be known', () => {
	const now = new Date('2026-01-10T12:00:00Z');
	assert.equal(isPostTooOld(null, 2, now), false);
	assert.equal(isPostTooOld(undefined, 2, now), false);
	assert.equal(isPostTooOld('', 2, now), false);
	assert.equal(isPostTooOld('not a date', 2, now), false);
});

test('freezesAfterPost banks one per two posted days, capped at three', () => {
	assert.equal(freezesAfterPost(0, 1), 0);
	assert.equal(freezesAfterPost(0, 2), 1);
	assert.equal(freezesAfterPost(1, 3), 1);
	assert.equal(freezesAfterPost(3, 10), 3);
});

test('freezesAfterPost does not refund a spent freeze', () => {
	assert.equal(freezesAfterPost(2, 7), 2);
});

test('settleMissedDays spends a freeze per missed day', () => {
	assert.deepEqual(settleMissedDays({ lastDay: '2026-01-01', freezes: 2, streak: 5 }, '2026-01-03'), {
		days: [
			{ date: '2026-01-02', status: 'frozen' },
			{ date: '2026-01-03', status: 'frozen' }
		],
		freezes: 0,
		streak: 5,
		broke: false
	});
});

test('settleMissedDays breaks the streak when freezes run out', () => {
	assert.deepEqual(settleMissedDays({ lastDay: '2026-01-01', freezes: 1, streak: 5 }, '2026-01-04'), {
		days: [
			{ date: '2026-01-02', status: 'frozen' },
			{ date: '2026-01-03', status: 'missed' }
		],
		freezes: 0,
		streak: 0,
		broke: true
	});
});

test('settleMissedDays does nothing when no day was missed', () => {
	assert.deepEqual(settleMissedDays({ lastDay: '2026-01-03', freezes: 1, streak: 5 }, '2026-01-03'), {
		days: [],
		freezes: 1,
		streak: 5,
		broke: false
	});
});

test('nextMilestone fires once per threshold crossed', () => {
	assert.equal(nextMilestone(2, null), 2);
	assert.equal(nextMilestone(2, 2), null);
	assert.equal(nextMilestone(10, 7), null);
	assert.equal(nextMilestone(15, 7), 15);
});

test('viewMilestoneCrossed returns the highest threshold newly passed', () => {
	assert.equal(viewMilestoneCrossed(9_999, 10_000), 10_000);
	assert.equal(viewMilestoneCrossed(10_000, 50_000), null);
	assert.equal(viewMilestoneCrossed(undefined, 600_000), 500_000);
	assert.equal(viewMilestoneCrossed(900_000, 2_000_000), 1_000_000);
});

test('afterDeletingPost rolls back a post from today', () => {
	const next = afterDeletingPost({ streak: 4, freezes: 2, daysCompleted: 4 }, '2026-01-10', '2026-01-10', true);
	assert.equal(next.impact, 'today');
	assert.equal(next.dayStatus, null);
	assert.deepEqual(next.fields, {
		current_streak: 3,
		streak_freezes: 1,
		days_completed: 3,
		status: 'active',
		last_day: '2026-01-09'
	});

	const capped = afterDeletingPost({ streak: 4, freezes: 3, daysCompleted: 4 }, '2026-01-10', '2026-01-10');
	assert.equal(capped.fields.streak_freezes, 3);
});

test('afterDeletingPost takes back a freeze an earlier post earned', () => {
	const frozen = afterDeletingPost({ streak: 4, freezes: 2, daysCompleted: 5 }, '2026-01-08', '2026-01-10', true);
	assert.equal(frozen.dayStatus, 'frozen');
	assert.deepEqual(frozen.fields, { current_streak: 3, streak_freezes: 0, days_completed: 4 });

	const broke = afterDeletingPost({ streak: 4, freezes: 1, daysCompleted: 5 }, '2026-01-08', '2026-01-10', true);
	assert.equal(broke.dayStatus, 'missed');
	assert.deepEqual(broke.fields, { current_streak: 0, streak_freezes: 0, days_completed: 4, status: 'broken' });
});

test('postEarnedFreeze checks the posted day and the cap', () => {
	/** @type {(id: string, day: string, freezes: number) => { id: string, fields: Record<string, any> }} */
	const post = (id, day, freezes) => ({ id, fields: { day, freezes_at_post: freezes } });
	const counted = [post('a', '2026-01-01', 0), post('b', '2026-01-02', 1), post('c', '2026-01-03', 1)];
	assert.equal(postEarnedFreeze(counted[1], counted), true);
	assert.equal(postEarnedFreeze(counted[2], counted), false);

	const atCap = [post('a', '2026-01-01', 3), post('b', '2026-01-02', 3)];
	assert.equal(postEarnedFreeze(atCap[1], atCap), false);
	const reachedCap = [post('a', '2026-01-01', 2), post('b', '2026-01-02', 3)];
	assert.equal(postEarnedFreeze(reachedCap[1], reachedCap), true);
});

test('afterDeletingPost spends a freeze for an earlier day, or breaks without one', () => {
	const frozen = afterDeletingPost({ streak: 4, freezes: 1, daysCompleted: 5 }, '2026-01-08', '2026-01-10');
	assert.equal(frozen.dayStatus, 'frozen');
	assert.deepEqual(frozen.fields, { current_streak: 3, streak_freezes: 0, days_completed: 4 });

	const broke = afterDeletingPost({ streak: 4, freezes: 0, daysCompleted: 5 }, '2026-01-08', '2026-01-10');
	assert.equal(broke.dayStatus, 'missed');
	assert.deepEqual(broke.fields, { current_streak: 0, days_completed: 4, status: 'broken' });
});

test('isSameDayUpload accepts a video from the post\'s day, judged by the 3am rollover', () => {
	const la = 'America/Los_Angeles';
	// 23:14 PT on Nov 17, the edit that should have fixed the Nov 17 post
	assert.equal(isSameDayUpload(la, '2026-11-18T07:14:17Z', '2026-11-17'), true);
	// 02:30 PT on Nov 18 still belongs to Nov 17
	assert.equal(isSameDayUpload(la, '2026-11-18T10:30:00Z', '2026-11-17'), true);
	assert.equal(isSameDayUpload(la, '2026-11-18T12:00:00Z', '2026-11-17'), false);
	assert.equal(isSameDayUpload(la, '2026-11-16T20:00:00Z', '2026-11-17'), false);
});

test('isSameDayUpload also accepts the replaced video\'s upload day, and refuses unknown times', () => {
	const ny = 'America/New_York';
	assert.equal(isSameDayUpload(ny, '2026-11-16T23:00:00Z', '2026-11-17', '2026-11-16T22:00:00Z'), true);
	assert.equal(isSameDayUpload(ny, '2026-11-15T23:00:00Z', '2026-11-17', '2026-11-16T22:00:00Z'), false);
	assert.equal(isSameDayUpload(ny, null, '2026-11-17'), false);
	assert.equal(isSameDayUpload(ny, 'not a date', '2026-11-17'), false);
});

test('cantReachNextPrize counts the days left through the cutoff', () => {
	const now = new Date('2026-12-04T12:00:00Z');
	/**
	 * @param {number} lastMilestone
	 * @param {number} currentStreak
	 * @param {string} lastDay
	 */
	const p = (lastMilestone, currentStreak, lastDay) => ({
		last_milestone: lastMilestone,
		current_streak: currentStreak,
		last_day: lastDay,
		tz: 'UTC'
	});
	assert.equal(cantReachNextPrize(p(2, 0, '2026-12-01'), now), false);
	assert.equal(cantReachNextPrize(p(2, 0, '2026-12-01'), new Date('2026-12-05T12:00:00Z')), true);
	assert.equal(cantReachNextPrize(p(7, 9, '2026-12-04'), now), false);
	assert.equal(cantReachNextPrize(p(7, 8, '2026-12-04'), now), true);
	assert.equal(cantReachNextPrize(p(7, 8, '2026-12-03'), now), false);
	assert.equal(cantReachNextPrize(p(25, 30, '2026-12-04'), now), true);
});
