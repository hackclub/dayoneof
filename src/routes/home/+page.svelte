<script lang="ts">
	import { formatViews, initials } from '$lib/format';
	import { numberTape } from '$lib/asset_sheet';
	import { HELP_URL } from '$lib/help';
	import { SITE_URL } from '$lib/site';
	import VideoWall from '$lib/video_wall.svelte';
	import TimezoneModal from '../timezone/timezone_modal.svelte';

	let { data } = $props();

	const homeDescription =
		"Every video posted in Hack Club's Day One Of challenge, plus the longest streaks, top creators, and most-viewed videos.";
</script>

<svelte:head>
	<title>Every video and streak · Day One Of</title>
	<meta name="description" content={homeDescription} />
	<link rel="canonical" href="{SITE_URL}/home" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="{SITE_URL}/home" />
	<meta property="og:title" content="Every video and streak · Day One Of" />
	<meta property="og:description" content={homeDescription} />
	<meta property="og:image" content="{SITE_URL}/og-image.png" />
	<meta property="og:image:alt" content="Day One Of logo" />
	<meta name="twitter:card" content="summary" />
	<link rel="preconnect" href="https://archive.hackclub.com" />
</svelte:head>

<div class="dash day-one">
	<header class="bar">
		<a class="brand" href="/home">Day One Of{#if data.isDev}<span class="dev-tag">(DEV)</span>{/if}</a>
		<div class="bar-right">
			<span class="posted taped" style={numberTape('videos posted')}>{data.videosPosted} video{data.videosPosted === 1 ? '' : 's'} posted</span>
			<span class="posted taped" style={numberTape('total views')}>{formatViews(data.totalViews)} view{data.totalViews === 1 ? '' : 's'}</span>
			{#if data.session}
				{#if data.name}
					<a class="who" href="/user/{data.session.slackId}">
						{#if data.avatar}
							<img class="avatar" src={data.avatar} alt="" width="32" height="32" />
						{:else}
							<span class="avatar avatar-fallback" aria-hidden="true">{initials(data.name)}</span>
						{/if}
						<span class="who-name">{data.name}</span>
					</a>
				{/if}
				{#if data.tzConfirmed}
					<span class="tz" title="Your day ends at 3am in this timezone">{data.tz.replaceAll('_', ' ')}</span>
				{:else}
					<a class="tz" href="/timezone" title="Your day ends at 3am in this timezone. Click to confirm it.">{data.tz.replaceAll('_', ' ')}</a>
				{/if}
				{#if data.isReviewer}
					<a class="ghost-btn" href="/review">Review</a>
				{/if}
				{#if data.isAdmin}
					<a class="ghost-btn" href="/admin">Admin</a>
				{/if}
				<a class="ghost-btn" href="/api/auth/logout">Sign out</a>
			{:else}
				<a class="ghost-btn" href="/api/auth/login">Sign in with Hack Club</a>
			{/if}
		</div>
	</header>

	{#if data.session}
		<details class="guide" open={!data.hasPosted}>
			<summary>How to participate</summary>
			{#if !data.verified}
				<p class="guide-alert">
					Your Hack Club account isn't verified as 13–18 yet, so your posts won't count until it is.
				</p>
			{/if}
			<ol class="guide-steps">
				<li>
					<h2>Find the channel!</h2>
					<p>
						Post your links in
						<a href="https://hackclub.enterprise.slack.com/archives/C0C2UM7UCUB" target="_blank" rel="noopener"
							>#dayoneof-submissions</a
						>. For chatting, leaderboards, and announcements, use
						<a href="https://hackclub.enterprise.slack.com/archives/C0C2U1ANNP7" target="_blank" rel="noopener"
							>#dayoneof</a
						>, and ask questions in
						<a href={HELP_URL} target="_blank" rel="noopener">#dayoneof-help</a>!
					</p>
				</li>
				<li>
					<h2>Post every day</h2>
					<p>
						A YouTube Short, TikTok, or Instagram reel, 15+ seconds, from the same account every day. Say
						"this video was made doing the Day One Of challenge from Hack Club" somewhere in it, and explain
						what you're learning or working on, not just a timelapse (no Lapse or Hackatime needed). Submit
						it within a day of publishing, and keep it public, so no private, unlisted, or deleted videos.
						Post it before 3AM your time and the bot replies with your streak!
					</p>
				</li>
				<li>
					<h2>Post it everywhere</h2>
					<p>
						Uploaded the same video to more than one platform? Put all the links in your post, or reply
						to the bot in your post's thread with the others. Views from every platform add up, but it
						still only counts as one day.
					</p>
				</li>
				<li>
					<h2>Keep your streak</h2>
					<p>
						Every 2 days you post earns a freeze (hold up to 3). A missed day uses one automatically, which saves
						your streak but doesn't add to it. Miss a day with none left and your streak resets to 0 :(
					</p>
				</li>
				<li>
					<h2>Earn prizes</h2>
					<p>
						Stickers at 2 days, a t-shirt at 7,
						socks and a pin at 15, and an Orpheus plushie at 25. Most
						total views when the challenge ends on December 7 wins $500, and giving feedback on others' videos earns bonus stickers!
					</p>
				</li>
			</ol>
			<p class="guide-foot">You'll be signed in automatically next time you visit.</p>
		</details>
	{/if}

	<div class="columns">
		<VideoWall videos={data.videos} byStreak={data.byStreak} byViews={data.byViews} byVideo={data.byVideo} />
	</div>
</div>

{#if data.session && !data.tzConfirmed}
	<TimezoneModal current={data.tz} />
{/if}

<style>
	.dash {
		--frame: clamp(1.5rem, 2.6vw, 3.25rem);
		display: flex;
		flex-direction: column;
		height: 100dvh;
	}

	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: clamp(0.9rem, 2.1vh, 1.6rem) var(--frame);
		border-bottom: 2px solid var(--line);
	}

	.brand {
		font-family: var(--font-hand);
		font-weight: 700;
		font-size: clamp(1.6rem, 2.2vw, 2.4rem);
		color: var(--ink);
		text-decoration: none;
		white-space: nowrap;
	}

	.bar-right {
		display: flex;
		align-items: center;
		gap: clamp(0.75rem, 1.4vw, 1.5rem);
		min-width: 0;
	}

	.posted {
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--accent-ink);
		padding: 6px 14px;
		transform: rotate(-2deg);
		white-space: nowrap;
	}

	.who {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		font-weight: 700;
		font-size: clamp(1rem, 1.1vw, 1.2rem);
		color: var(--ink);
		text-decoration: none;
		min-width: 0;
	}

	.who-name {
		max-width: clamp(6rem, 14vw, 14rem);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.avatar {
		flex: 0 0 auto;
		width: clamp(1.9rem, 2.2vw, 2.4rem);
		height: clamp(1.9rem, 2.2vw, 2.4rem);
		border-radius: 50%;
		border: 3px solid transparent;
		object-fit: cover;
		background: var(--paper), var(--pencil);
	}

	.avatar-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--ink-soft);
	}

	.tz {
		font-size: 0.9rem;
		color: var(--ink-soft);
		white-space: nowrap;
	}

	.who:hover {
		color: var(--accent);
	}

	.ghost-btn {
		font-weight: 700;
		font-size: 0.95rem;
		color: var(--bg);
		background: var(--ink);
		border: 2px solid var(--ink);
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		padding: calc(0.5rem - 3px) 1.2rem calc(0.5rem + 3px);
		text-decoration: none;
		white-space: nowrap;
		box-shadow: inset 0 -5px 0 var(--accent);
		transform: rotate(-1deg);
		transition:
			transform 0.15s ease,
			padding 0.15s ease,
			box-shadow 0.15s ease,
			filter 0.15s ease;
	}

	.ghost-btn:hover {
		filter: brightness(1.08);
	}

	.ghost-btn:active {
		padding: 0.5rem 1.2rem;
		box-shadow: none;
		transform: none;
	}

	.guide {
		margin: clamp(1rem, 2.2vh, 1.75rem) var(--frame) 0;
		background: var(--paper), var(--pencil);
		border: 3px solid transparent;
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		box-shadow: 4px 5px 0 var(--shadow);
		padding: 1rem 1.25rem;
	}

	.guide summary {
		font-family: var(--font-hand);
		font-weight: 700;
		font-size: 1.2rem;
	}

	.guide p {
		margin: 0;
		line-height: 1.45;
	}

	.guide-alert {
		margin-top: 0.75rem;
		padding: 0.5rem 0.75rem;
		background: var(--grain) padding-box, linear-gradient(var(--note), var(--note)) padding-box, var(--pencil);
		border: 3px solid transparent;
		border-radius: 8px;
		font-weight: 600;
	}

	.guide-steps {
		list-style: none;
		counter-reset: step;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		gap: 1rem 1.5rem;
		margin: 0.75rem 0 0;
		padding: 0;
	}

	.guide-steps li {
		counter-increment: step;
	}

	.guide-steps h2 {
		font-size: 1rem;
		margin: 0 0 0.25rem;
	}

	.guide-steps h2::before {
		content: counter(step) '. ';
		color: var(--accent);
	}

	.guide-steps p,
	.guide-foot {
		font-size: 0.92rem;
		color: var(--ink-soft);
	}

	.guide a {
		color: var(--ink);
		font-weight: 700;
		background-image: linear-gradient(var(--tape), var(--tape));
		background-repeat: no-repeat;
		background-position: 0 88%;
		background-size: 0% 45%;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
		transition:
			background-size 0.25s ease,
			color 0.15s ease;
	}

	.guide a:hover {
		background-size: 100% 45%;
	}

	.guide-foot {
		margin-top: 0.75rem;
		font-style: italic;
	}

	.guide + .columns {
		padding-top: clamp(1rem, 2.2vh, 1.75rem);
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) clamp(23rem, 27vw, 32rem);
		gap: clamp(1.25rem, 2.2vw, 2.75rem);
		flex: 1 1 auto;
		min-height: 0;
		padding: clamp(1.75rem, 4.4vh, 3.5rem) var(--frame) clamp(1rem, 2.2vh, 1.75rem);
	}

	:global(.dash a:focus-visible),
	:global(.dash button:focus-visible) {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.ghost-btn {
			transition: none;
		}
	}

	@media (max-width: 60rem) {
		.dash {
			height: auto;
			min-height: 100dvh;
		}

		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 40rem) {
		.bar,
		.bar-right {
			flex-wrap: wrap;
		}
	}
</style>
