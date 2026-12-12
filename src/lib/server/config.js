import { env } from '$env/dynamic/private';
// PUBLIC_SITE_URL needs the public env module — $env/dynamic/private excludes PUBLIC_-prefixed vars.
import { env as publicEnv } from '$env/dynamic/public';

import {
	tablesFor,
	shippingTableFor,
	finalShippingTableFor,
	statsTableFor,
	feedbackTableFor,
	endFeedbackTableFor
} from './schema.js';

export {
	F,
	PARTICIPANT_HAS_SLACK_ID,
	SUBMISSION_NOT_DELETED,
	SUBMISSION_IS_PRIMARY,
	SUBMISSION_CHECKED,
	PROGRAM_ENDS_AT,
	END_FORM_CLOSES_AT,
	END_FORM_NUDGE_AT
} from './schema.js';

/** @type {'dev' | 'prod'} */
export const appEnv = env.APP_ENV?.trim().toLowerCase() === 'prod' ? 'prod' : 'dev';

// One base, two sets of tables — dev reads and writes the `_dev` copies.
export const TABLES = tablesFor(appEnv);
export const SHIPPING_TABLE = shippingTableFor(appEnv);
export const FINAL_SHIPPING_TABLE = finalShippingTableFor(appEnv);
export const STATS_TABLE = statsTableFor(appEnv);
export const FEEDBACK_TABLE = feedbackTableFor(appEnv);
export const END_FEEDBACK_TABLE = endFeedbackTableFor(appEnv);

/**
 * Every var may be suffixed `_DEV`/`_PROD` so the test and production Airtable base, Slack app and
 * site URL can sit side by side in one file; the unsuffixed name is the shared fallback for the
 * ones that don't differ between the two. Defaults to dev, so a missing APP_ENV never picks prod.
 * @param {Record<string, string | undefined>} source
 * @param {string} name
 * @returns {string | undefined}
 */
function envVar(source, name) {
	return source[`${name}_${appEnv.toUpperCase()}`] || source[name];
}

/** @param {string} name */
const priv = (name) => envVar(env, name);

/** @param {string} name */
const pub = (name) => envVar(publicEnv, name);

/** @param {string | undefined} list */
function slackIds(list) {
	return (list ?? '')
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean);
}

export const config = {
	// Trailing slash stripped — every use appends a rooted path, and `.dev//api/auth/callback`
	// doesn't match the redirect URI registered with HCA.
	siteUrl: pub('PUBLIC_SITE_URL')?.replace(/\/$/, ''),
	// Blank switches tracking off entirely. Dev leaves it blank on purpose: a Funnel host is not
	// localhost, so count.js would report local browsing straight into the real site's numbers.
	goatcounterUrl: pub('PUBLIC_GOATCOUNTER_URL')?.replace(/\/$/, ''),
	goatcounterDashboardUrl: priv('GOATCOUNTER_DASHBOARD_URL'),
	airtableToken: priv('AIRTABLE_TOKEN'),
	airtableBaseId: priv('AIRTABLE_BASE_ID'),
	slackBotToken: priv('SLACK_BOT_TOKEN'),
	slackSigningSecret: priv('SLACK_SIGNING_SECRET'),
	submissionChannelId: priv('SLACK_SUBMISSION_CHANNEL_ID'),
	announceChannelId: priv('SLACK_ANNOUNCE_CHANNEL_ID'),
	hcaIssuer: (priv('HCA_ISSUER') || 'https://auth.hackclub.com').replace(/\/$/, ''),
	hcaClientId: priv('HCA_CLIENT_ID'),
	hcaClientSecret: priv('HCA_CLIENT_SECRET'),
	hcaScope: priv('HCA_SCOPE') || 'openid email name slack_id verification_status',
	sessionSecret: priv('SESSION_SECRET'),
	cronSecret: priv('CRON_SECRET'),
	backupDir: priv('BACKUP_DIR') || 'backups',
	unifiedSocialsToken: priv('UNIFIED_SOCIALS_TOKEN'),
	unifiedSocialsApiUrl:
		priv('UNIFIED_SOCIALS_API_URL') || 'https://unified-socials-db.hackclub.com/api/v1',
	// Opt-in because submitting a post to unified-socials-db starts paid work. Off in both
	// environments until it is set to exactly "true" — see trackPost in unified.js.
	youtubeApiKey: priv('YOUTUBE_API_KEY'),
	unifiedSocialsTrackPosts: priv('UNIFIED_SOCIALS_TRACK_POSTS') === 'true',
	// Falls back on anything unparseable rather than passing NaN on: every age comparison against
	// NaN is false, which would let any old video through.
	// Flipped by hand once the channel reaches 200 members; until then only admins' posts count.
	submissionsOpen: priv('SUBMISSIONS_OPEN') === 'true',
	maxPostAgeDays: Number(priv('MAX_POST_AGE_DAYS')) || 1,
	minVideoSeconds: 15,
	adminSlackIds: slackIds(priv('ADMIN_SLACK_IDS')),
	reviewerSlackIds: slackIds(priv('REVIEWER_SLACK_IDS')),
	// Granted every prize with /end open, whatever their streak or reviews.
	allPrizesSlackIds: slackIds(priv('ALL_PRIZES_SLACK_IDS')),
	// One instant (ISO 8601) submissions close for everyone, e.g. 2026-12-12T03:00:00-05:00.
	submissionsCloseAt: dateOrNull(priv('SUBMISSIONS_CLOSE_AT')),
	// Set to exactly "true" once prizes are claimed: only the landing page and profiles stay up.
	programDone: priv('PROGRAM_DONE') === 'true'
};

/** @param {string | undefined} value */
function dateOrNull(value) {
	const date = value ? new Date(value) : null;
	if (date && Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`);
	return date;
}

export function isPastClose(now = new Date()) {
	return !!config.submissionsCloseAt && now >= config.submissionsCloseAt;
}

/** @param {string | undefined} slackId */
export function isReviewer(slackId) {
	return !!slackId && config.reviewerSlackIds.includes(slackId);
}

/** @param {string | undefined} slackId */
export function isAdmin(slackId) {
	return !!slackId && config.adminSlackIds.includes(slackId);
}

/**
 * @param {string} name
 * @param {string | undefined} value
 * @returns {string}
 */
export function requireEnv(name, value) {
	if (!value) throw new Error(`missing required env var: ${name} (APP_ENV=${appEnv})`);
	return value;
}
