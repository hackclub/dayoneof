// Table and field names only — no $env imports, so plain-node scripts can import this too.

/**
 * Both environments share one Airtable base — dev gets its own copy of each table under a `_dev`
 * suffix. Prod keeps the bare names, so the tables that already exist never have to be renamed,
 * and `_dev` matches the snake_case the field names already use.
 * @param {'dev' | 'prod'} appEnv
 */
export function tablesFor(appEnv) {
	const s = appEnv === 'prod' ? '' : '_dev';
	return {
		participants: `participants${s}`,
		days: `days${s}`,
		submissions: `submissions${s}`
	};
}

// Not in tablesFor, so only code that names this table reads addresses.
/** @param {'dev' | 'prod'} appEnv */
export function shippingTableFor(appEnv) {
	return appEnv === 'prod' ? 'shipping' : 'shipping_dev';
}

// Shipping details from /end only, kept apart from the earlier prize form's rows.
/** @param {'dev' | 'prod'} appEnv */
export function finalShippingTableFor(appEnv) {
	return appEnv === 'prod' ? 'final_shipping_details' : 'final_shipping_details_dev';
}

/** @param {'dev' | 'prod'} appEnv */
export function statsTableFor(appEnv) {
	return appEnv === 'prod' ? 'stats' : 'stats_dev';
}

/** @param {'dev' | 'prod'} appEnv */
export function feedbackTableFor(appEnv) {
	return appEnv === 'prod' ? 'feedback' : 'feedback_dev';
}

/** @param {'dev' | 'prod'} appEnv */
export function endFeedbackTableFor(appEnv) {
	return appEnv === 'prod' ? 'feedback2' : 'feedback2_dev';
}

export const F = {
	participants: {
		slackId: 'slack_id',
		name: 'name',
		email: 'email',
		avatar: 'avatar',
		tz: 'tz',
		tzConfirmed: 'tz_confirmed',
		status: 'status',
		daysCompleted: 'days_completed',
		streakFreezes: 'streak_freezes',
		currentStreak: 'current_streak',
		verificationStatus: 'verification_status',
		yswsEligible: 'ysws_eligible',
		lastMilestone: 'last_milestone',
		lastMilestoneAt: 'last_milestone_at',
		remindersOff: 'reminders_off',
		lastReminderDay: 'last_reminder_day',
		nudgedAt: 'nudged_at',
		lastDay: 'last_day',
		totalViews: 'total_views',
		warnings: 'warnings',
		endFormDmAt: 'end_form_dm_at'
	},
	days: {
		slackId: 'slack_id',
		date: 'date',
		status: 'status',
		deletedAt: 'deleted_at'
	},
	submissions: {
		submissionId: 'submission_id',
		slackId: 'slack_id',
		url: 'url',
		platform: 'platform',
		videoId: 'video_id',
		postedAt: 'posted_at',
		day: 'day',
		countedTowardStreak: 'counted_toward_streak',
		channelId: 'channel_id',
		messageTs: 'message_ts',
		views: 'views',
		title: 'title',
		thumbnailUrl: 'thumbnail_url',
		archiveUrl: 'archive_url',
		unifiedId: 'unified_id',
		replyMessageTs: 'reply_message_ts',
		replyStats: 'reply_stats',
		streakAtPost: 'streak_at_post',
		freezesAtPost: 'freezes_at_post',
		deletedAt: 'deleted_at',
		preDeleteState: 'pre_delete_state',
		messageDeletedAt: 'message_deleted_at',
		primarySubmission: 'primary_submission',
		noHcMention: 'no_hc_mention',
		likes: 'likes',
		availability: 'availability',
		availabilityCheckedAt: 'availability_checked_at',
		durationSeconds: 'duration_seconds',
		publishedAt: 'published_at',
		repeatOf: 'repeat_of',
		repeatReason: 'repeat_reason',
		pendingCheck: 'pending_check',
		reviewRequestedAt: 'review_requested_at',
		reviewStatus: 'review_status',
		reviewedBy: 'reviewed_by',
		reviewedAt: 'reviewed_at',
		reviewFeedback: 'review_feedback',
		escalatedBy: 'escalated_by',
		escalatedAt: 'escalated_at',
		accountHandle: 'account_handle'
	},
	shipping: {
		slackId: 'slack_id',
		firstName: 'first_name',
		lastName: 'last_name',
		email: 'email',
		slackUsername: 'slack_username',
		addressLine1: 'address_line_1',
		addressLine2: 'address_line_2',
		city: 'city',
		state: 'state',
		zip: 'zip',
		country: 'country',
		birthday: 'birthday',
		shirtSize: 'shirt_size',
		phone: 'phone',
		eligiblePrizes: 'eligible_prizes',
		shippedPrizes: 'shipped_prizes',
		submittedAt: 'submitted_at'
	},
	// One row per Eastern day, rewritten each hour so it ends up holding that day's last numbers.
	stats: {
		date: 'date',
		takenAt: 'taken_at',
		signups: 'signups',
		verified: 'verified',
		started: 'ever_posted',
		live: 'live_streaks',
		active: 'active',
		frozen: 'frozen',
		broken: 'broken',
		notStarted: 'not_started',
		averageStreak: 'average_streak',
		longestStreak: 'longest_streak',
		freezesBanked: 'freezes_banked',
		daysCompleted: 'days_completed',
		warnings: 'warnings',
		remindersOff: 'reminders_off',
		videos: 'videos',
		links: 'links',
		views: 'views',
		likes: 'likes',
		youtubeViews: 'youtube_views',
		tiktokViews: 'tiktok_views',
		instagramViews: 'instagram_views',
		youtubeLinks: 'youtube_links',
		tiktokLinks: 'tiktok_links',
		instagramLinks: 'instagram_links',
		postedToday: 'posted_today',
		frozenToday: 'frozen_today',
		missedToday: 'missed_today',
		signupsToday: 'signups_today',
		videosToday: 'videos_today',
		starred: 'starred',
		passed: 'passed',
		rejected: 'rejected',
		unreviewed: 'unreviewed',
		escalated: 'escalated',
		pending: 'pending',
		deletedVideos: 'deleted_videos',
		unavailable: 'unavailable',
		noHcMention: 'no_hc_mention',
		repeats: 'repeats',
		shippingForms: 'shipping_forms',
		shirtsUnlocked: 'shirts_unlocked',
		shirtSizesIn: 'shirt_sizes_in',
		feedbackResponses: 'feedback_responses',
		nps: 'nps',
		details: 'details'
	},
	feedback: {
		slackId: 'slack_id',
		name: 'name',
		email: 'email',
		score: 'score',
		heardFrom: 'heard_from',
		doingWell: 'doing_well',
		doBetter: 'do_better',
		otherFeedback: 'other_feedback',
		currentStreak: 'current_streak',
		daysCompleted: 'days_completed',
		submittedAt: 'submitted_at'
	},
	// Answers from /end, the form people fill out once they finish.
	endFeedback: {
		slackId: 'slack_id',
		name: 'name',
		score: 'score',
		heardFrom: 'heard_from',
		improvedDays: 'improved_days',
		reviewsHelped: 'reviews_helped',
		doAgain: 'do_again',
		engagementHappy: 'engagement_happy',
		reviewsFair: 'reviews_fair',
		othersHelped: 'others_helped',
		minutesPerVideo: 'minutes_per_video',
		keepPosting: 'keep_posting',
		bestVideo: 'best_video',
		doingWell: 'doing_well',
		doBetter: 'do_better',
		nextProgram: 'next_program',
		currentStreak: 'current_streak',
		daysCompleted: 'days_completed',
		submittedAt: 'submitted_at'
	}
};

export const YES_MAYBE_NO = ['Yes', 'Maybe', 'No'];

// December 7's deadline: 3am Eastern the next morning.
export const PROGRAM_ENDS_AT = new Date('2026-12-08T08:00:00Z');

// /end stops taking claims at 11:59pm Eastern on December 14.
export const END_FORM_CLOSES_AT = new Date('2026-12-15T04:59:00Z');

// One last /end reminder from the hourly remind cron, from 3pm Eastern on December 13.
export const END_FORM_NUDGE_AT = new Date('2026-12-13T20:00:00Z');

export const DAY_STATUSES = ['posted', 'frozen', 'missed'];
export const REVIEW_STATUSES = ['starred', 'passed', 'rejected'];
export const PARTICIPANT_STATUSES = ['notStarted', 'active', 'frozen', 'broken'];

// Excludes blank rows (e.g. added by hand in Airtable) from any full-table participant listing.
export const PARTICIPANT_HAS_SLACK_ID = `NOT({${F.participants.slackId}} = "")`;

// Deleted submissions stay in the table for review but are hidden everywhere else.
export const SUBMISSION_NOT_DELETED = `{${F.submissions.deletedAt}} = BLANK()`;

// Extra platform links for a video point at its first submission, which holds the streak and reply.
// Waiting on a publish date or length, so it neither counts nor shows anywhere yet.
export const SUBMISSION_CHECKED = `NOT({${F.submissions.pendingCheck}})`;

export const SUBMISSION_IS_PRIMARY = `{${F.submissions.primarySubmission}} = BLANK()`;
