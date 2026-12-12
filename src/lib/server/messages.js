import { config, F } from './config.js';
import { HELP_CHANNEL_ID } from '../help.js';
import { prizeFor } from './streak.js';

const CLAIM_LATER =
	"you'll be able to give us your shipping details to claim it in a form at the end of the program!";
const NOT_TRACKED = 'Stats: not tracked yet, check back later.';
const OTHER_PLATFORMS = 'Upload it to other platforms too! You can link them in a reply to this thread.';

/** @type {Record<string, string>} */
const PLATFORM_NAMES = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };

const NUDGE_REEL_URL = 'https://www.instagram.com/reel/DfQG0eVhhuv/';
// Redirects to a freshly signed thumbnail; the og:image URLs expire after a few days.
const NUDGE_REEL_THUMB_URL = 'https://www.instagram.com/p/DfQG0eVhhuv/media/?size=l';
const NUDGE_SHOUTOUTS = [
	'https://www.instagram.com/reel/DfOWgW_iNUw/',
	'https://www.youtube.com/watch?v=_x1-gTdwZ7Q',
	'https://www.youtube.com/watch?v=quxUg0_tU-w'
];

/** @param {string} [reviewer] */
export function fromReviewer(reviewer) {
	return reviewer ? ` -from <@${reviewer}>` : '';
}

/** @typedef {{ views: number, likes: number, shares: number | null, watchHours: number | null, watchHoursEstimated: boolean }} PostStats */

/** @param {PostStats | null | undefined} stats */
export function statsLine(stats) {
	if (!stats) return NOT_TRACKED;
	const parts = [`${stats.views} views`, `${stats.likes} likes`];
	if (stats.shares != null) parts.push(`${stats.shares} shares`);
	if (stats.watchHours != null) {
		parts.push(`${stats.watchHoursEstimated ? '~' : ''}${stats.watchHours.toFixed(1)} watch hours`);
	}
	return `Stats: ${parts.join(' · ')}`;
}

export const messages = {
	/** @param {string} slackId */
	unsupportedLink(slackId) {
		return `<@${slackId}> that doesn't look like a YouTube, TikTok, or Instagram link. Post a link to today's video to keep your streak going.`;
	},
	/** @param {string} slackId */
	notLaunched(slackId) {
		return `<@${slackId}> the challenge hasn't started yet. Submissions open once 200 people have joined this channel, so invite your friends!`;
	},
	/** @param {string} slackId */
	submissionsClosed(slackId) {
		return `<@${slackId}> #dayoneof has ended, so submissions are closed. Thanks so much for taking part!`;
	},
	/** @param {string} slackId */
	notSignedIn(slackId) {
		return `<@${slackId}> you need to sign in with Hack Club Auth before your posts count. Sign in at ${config.siteUrl}/api/auth/login, then post your link again.`;
	},
	/**
	 * @param {string} slackId
	 * @param {string | undefined} status
	 */
	notVerified(slackId, status) {
		return `<@${slackId}> your Hack Club Auth account isn't verified as eligible yet (status: ${status ?? 'unknown'}). Only verified teens aged 13–18 can take part, so posts won't count until it is. Check ${config.siteUrl}/api/auth/login once you're verified.`;
	},
	// The post may or may not have been recorded when this fires, so it deliberately doesn't
	// promise either way — reconcile is what actually settles the day.
	/** @param {string} slackId */
	submissionFailed(slackId) {
		return `<@${slackId}> something went wrong on our end handling that post, so it might not have counted. Try posting it again in a minute, and if it still doesn't work, ask for help in <#${HELP_CHANNEL_ID}>!`;
	},
	// An old video is the rule working, not a failure, so this doesn't point at #dayoneof-help.
	/**
	 * @param {string} slackId
	 * @param {number} maxAgeDays
	 */
	postTooOld(slackId, maxAgeDays) {
		const ago = maxAgeDays === 1 ? 'a day' : `${maxAgeDays} days`;
		const span = maxAgeDays === 1 ? 'day' : `${maxAgeDays} days`;
		return `<@${slackId}> that video was published more than ${ago} ago, so it can't count toward your streak. Post something you've made in the last ${span}!`;
	},
	/**
	 * @param {string} slackId
	 * @param {number} minSeconds
	 */
	videoTooShort(slackId, minSeconds) {
		return `<@${slackId}> that video is shorter than ${minSeconds} seconds, so it can't count toward your streak. Post a video that's at least ${minSeconds} seconds long!`;
	},
	// Points at #dayoneof-help since only a human can check a repost the poster believes is new.
	/**
	 * @param {string} slackId
	 * @param {string} platform
	 */
	awaitingData(slackId, platform) {
		const tip =
			platform === 'instagram'
				? '\nInstagram-only posts take about an hour to confirm. Reply here with its YouTube or TikTok link to count it right away!'
				: '';
		return `<@${slackId}> waiting on data to count your streak, check back in around an hour!${tip}`;
	},
	/** @param {string} slackId */
	otherPlatformAwaitingData(slackId) {
		return `<@${slackId}> waiting on data to add that link, check back in around an hour!`;
	},
	manualReview() {
		const reviewers = config.reviewerSlackIds.map((id) => `<@${id}>`).join(' ');
		return `${reviewers} this video needs manual review, bot couldn't verify!`;
	},
	/**
	 * @param {string} slackId
	 * @param {string} feedback
	 * @param {string} reviewer
	 */
	reviewFeedback(slackId, feedback, reviewer) {
		return `<@${slackId}> feedback from the reviewers: ${feedback}${fromReviewer(reviewer)}`;
	},
	/**
	 * @param {string} slackId
	 * @param {string} originalUrl
	 */
	mergedIntoEarlier(slackId, originalUrl) {
		return `<@${slackId}> this looks like the same video as one you already posted, so I added it as another platform for that one. It won't count as a new day. Next time, reply in <${originalUrl}|your original post's thread> with the other links instead!`;
	},
	/** @param {string} slackId */
	duplicateVideo(slackId) {
		return `<@${slackId}> that video has already been posted, so it can't count toward your streak. Post a different video, and if you think this is a mistake, send a message in <#${HELP_CHANNEL_ID}>!`;
	},
	/**
	 * @param {number} streak
	 * @param {number} freezesRemaining
	 * @param {PostStats | null} [stats]
	 */
	streakUpdate(streak, freezesRemaining, stats) {
		const day = streak === 1 ? 'day' : 'days';
		return `Day ${streak} logged! 🔥 ${streak}-${day} streak · ${freezesRemaining} freeze${freezesRemaining === 1 ? '' : 's'} in the bank.\n${statsLine(stats)}\n${OTHER_PLATFORMS}`;
	},
	/**
	 * @param {string} slackId
	 * @param {number} streak
	 * @param {number} freezesRemaining
	 * @param {PostStats | null} [stats]
	 */
	duplicatePost(slackId, streak, freezesRemaining, stats) {
		return `<@${slackId}> you've already posted today, so this one's saved but won't count toward your streak. Still at ${streak} days · ${freezesRemaining} freeze${freezesRemaining === 1 ? '' : 's'}.\n${statsLine(stats)}\n${OTHER_PLATFORMS}`;
	},
	/**
	 * @param {string} slackId
	 * @param {string} platform
	 */
	platformAlreadyLinked(slackId, platform) {
		return `<@${slackId}> this video already has a ${PLATFORM_NAMES[platform] ?? platform} link, so that one wasn't added. Link it from a different platform!`;
	},
	/** @param {string} slackId */
	linkEdited(slackId) {
		return `<@${slackId}> got your edit, this post now counts the new video instead!`;
	},
	/** @param {string} slackId */
	editNotSameDay(slackId) {
		return `<@${slackId}> Editing links to videos not uploaded on the same day doesn't work! Please ask in <#${HELP_CHANNEL_ID}> if you need help.`;
	},
	/** @param {string} slackId */
	otherPlatformDuplicate(slackId) {
		return `<@${slackId}> that video has already been posted, so it wasn't added as another platform. If you think this is a mistake, send a message in <#${HELP_CHANNEL_ID}>!`;
	},
	/** @param {string} slackId */
	otherPlatformTooOld(slackId) {
		return `<@${slackId}> that video was published well before this one, so it wasn't added. Only link this same video on other platforms!`;
	},
	/**
	 * @param {string} slackId
	 * @param {number} minSeconds
	 */
	otherPlatformTooShort(slackId, minSeconds) {
		return `<@${slackId}> that video is shorter than ${minSeconds} seconds, so it wasn't added.`;
	},
	/**
	 * @param {string} slackId
	 * @param {number} milestone
	 */
	milestoneAnnounce(slackId, milestone) {
		return `<@${slackId}> just hit a ${milestone}-day streak! 🎉`;
	},
	/** @param {number} milestone */
	milestoneDm(milestone) {
		return `you've unlocked the ${milestone}-day prize (${prizeFor(milestone)})! ${CLAIM_LATER}`;
	},
	/**
	 * @param {string} slackId
	 * @param {number} milestone
	 */
	milestoneThread(slackId, milestone) {
		return `<@${slackId}> you've unlocked the ${milestone}-day prize (${prizeFor(milestone)})! ${CLAIM_LATER}`;
	},
	/**
	 * @param {string} slackId
	 * @param {string} url
	 * @param {number} milestone
	 */
	viewMilestoneAnnounce(slackId, url, milestone) {
		return `<@${slackId}>'s video just passed ${milestone.toLocaleString('en-US')} views! 🎉 ${url}`;
	},
	endFormDm() {
		return `hi! thanks so much for participating in #dayoneof, and congratulations on reaching the end of the program!! this was my first program for hackclub, so it means a lot that you participated in it &lt;3. you can claim your prizes in this form, and give feedback about the event. once again, a reminder that hackclub cannot pay for any customs fees from shipping this to you, so keep that in mind. please fill this form out as soon as you see this, so we can ship it to you immediately, thanks!! ${config.siteUrl}/end`;
	},
	endFormNudge() {
		return `Hi! You haven't filled in the end of program form yet! Please do it as soon as possible, or you risk losing the prizes you earned! The deadline for the form is Monday the 14th at 11:59pm EST, and after that, we won't be able to ship you your prize.\n${config.siteUrl}/end`;
	},
	reminder() {
		return "Haven't seen today's video yet. Post it before 3am your time to keep your streak alive.";
	},
	/** @param {number} freezesRemaining */
	dayFrozen(freezesRemaining) {
		return `You missed yesterday, so a freeze saved your streak (frozen days don't add to it). ${freezesRemaining} freeze${freezesRemaining === 1 ? '' : 's'} left.`;
	},
	/**
	 * @param {string} day
	 * @param {string} reason
	 * @param {string} [reviewer]
	 */
	rejectedDm(day, reason, reviewer) {
		return `Your #dayoneof submission on ${day} has been rejected: ${reason}${fromReviewer(reviewer)}`;
	},
	/**
	 * @param {string} reason
	 * @param {string} [reviewer]
	 */
	rejectedReply(reason, reviewer) {
		return `This submission was rejected and doesn't count toward your streak: ${reason}${fromReviewer(reviewer)}`;
	},
	nudgeIntro() {
		return `hey!! you signed up for day one of but haven't posted your first video yet. day one is the hardest part, so here's <${NUDGE_REEL_URL}|what you're getting into>`;
	},
	// danger is the only red Slack allows, the closest match to the site's accent.
	/** @param {string} text */
	nudgeIntroBlocks(text) {
		return [
			{ type: 'section', text: { type: 'mrkdwn', text } },
			{ type: 'image', image_url: NUDGE_REEL_THUMB_URL, alt_text: 'the day one of reel' },
			{
				type: 'actions',
				elements: [
					{ type: 'button', text: { type: 'plain_text', text: 'watch the reel' }, url: NUDGE_REEL_URL, style: 'danger' }
				]
			}
		];
	},
	nudgeBody() {
		const [a, b, c] = NUDGE_SHOUTOUTS;
		return `nobody starts out good at this. people who started on day one have already gotten way better, just look at <${a}|this>, <${b}|this> and <${c}|this>!! you can <${config.siteUrl}/home?sort=starred|explore all the starred reels on the site> too.

it doesn't need to be polished. film whatever you're building, learning or up to today, put it on youtube shorts, tiktok or instagram, and drop the link in <#${config.submissionChannelId}>.

post 2 days and you get stickers. a week gets you a t-shirt, then socks + a pin at 15 days and an orpheus plushie at 25. the most-viewed creator also gets a $500 fund

post today and you're on day one!! stuck on what to film? ask in <#${HELP_CHANNEL_ID}>.`;
	},
	streakBroken() {
		return 'You missed yesterday and had no freezes left, so your streak reset. Post today to start a new one.';
	},
	/** @param {boolean} remindersOn */
	reminderToggled(remindersOn) {
		return remindersOn
			? "Reminders are back on. I'll nudge you at 8pm your time if you haven't posted."
			: "Reminders are off. I won't nudge you anymore.";
	},
	// Until a participant confirms their timezone, every submission reply carries the picker link.
	/**
	 * @param {string} text
	 * @param {Record<string, any> | undefined} participantFields
	 */
	submissionBlocks(text, participantFields) {
		/** @type {unknown[]} */
		const blocks = [{ type: 'section', text: { type: 'mrkdwn', text } }];
		if (participantFields?.[F.participants.tzConfirmed]) return blocks;
		blocks.push({
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: `Please confirm your timezone on the site! <${config.siteUrl}/timezone|Pick your timezone>`
				}
			]
		});
		return blocks;
	},
	/**
	 * @param {string} text
	 * @param {boolean} remindersOn
	 */
	reminderBlocks(text, remindersOn) {
		return [
			{ type: 'section', text: { type: 'mrkdwn', text } },
			{
				type: 'actions',
				elements: [
					{
						type: 'button',
						action_id: 'toggle_reminders',
						text: { type: 'plain_text', text: remindersOn ? 'Turn off reminders' : 'Turn reminders back on' },
						value: remindersOn ? 'off' : 'on'
					}
				]
			}
		];
	}
};
