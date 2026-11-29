<script lang="ts">
	import { formatDate, formatViews, initials } from '$lib/format';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { score } from '$lib/search';
	import { numberTape, sprite } from '$lib/asset_sheet';
	import { HELP_URL } from '$lib/help';
	import { SITE_URL } from '$lib/site';
	import PlatformSwitch from '$lib/platform_switch.svelte';
	import TimezoneModal from '../timezone/timezone_modal.svelte';

	let { data } = $props();

	const homeDescription =
		"Every video posted in Hack Club's Day One Of challenge, plus the longest streaks, top creators, and most-viewed videos.";

	type Sort = 'date' | 'views' | 'starred';
	type Tab = 'streak' | 'people' | 'videos';

	const sorts: { key: Sort; label: string }[] = [
		{ key: 'date', label: 'Newest' },
		{ key: 'views', label: 'Most viewed' },
		{ key: 'starred', label: '⭐ Starred' }
	];

	const tabs: { key: Tab; label: string }[] = [
		{ key: 'people', label: 'Top creators' },
		{ key: 'streak', label: 'Longest streak' },
		{ key: 'videos', label: 'Top videos' }
	];

	const linkedSort = page.url.searchParams.get('sort');
	let sort = $state<Sort>(sorts.find((s) => s.key === linkedSort)?.key ?? 'starred');
	let tab = $state<Tab>('streak');
	let picked = $state<Record<string, string>>({});

	const headings: Record<Sort, string> = {
		date: 'Newest reels',
		views: 'Most viewed reels',
		starred: 'Starred reels'
	};

	let query = $state(page.url.searchParams.get('q') ?? '');
	let searchBox = $state<HTMLInputElement>();

	const sorted = $derived(
		sort === 'views'
			? [...data.videos].sort((a, b) => b.views - a.views)
			: sort === 'starred'
				? data.videos.filter((v) => v.starred)
				: data.videos
	);
	// Best matches first; ties keep the chosen sort's order.
	const videos = $derived.by(() => {
		if (!query.trim()) return sorted;
		return sorted
			.map((video, i) => ({
				video,
				i,
				score: score({ names: [video.name, ...video.platforms.map((p) => p.handle)], titles: video.platforms.map((p) => p.title) }, query)
			}))
			.filter((r) => r.score > 0)
			.sort((a, b) => b.score - a.score || a.i - b.i)
			.map((r) => r.video);
	});

	function search(value: string) {
		query = value;
		const url = new URL(page.url);
		if (value.trim()) url.searchParams.set('q', value);
		else url.searchParams.delete('q');
		replaceState(url, page.state);
	}

	function onKey(event: KeyboardEvent) {
		const target = event.target as HTMLElement;
		if (event.key === '/' && !target.closest('input, textarea')) {
			event.preventDefault();
			searchBox?.focus();
		}
	}
</script>

<svelte:window onkeydown={onKey} />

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
		<section class="feed">
			<div class="feed-head">
				<h1>{query.trim() ? `${videos.length} result${videos.length === 1 ? '' : 's'}` : headings[sort]}</h1>
				<div class="feed-tools">
				<label class="search">
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg
					>
					<input
						bind:this={searchBox}
						type="search"
						value={query}
						oninput={(e) => search(e.currentTarget.value)}
						onkeydown={(e) => e.key === 'Escape' && search('')}
						placeholder="Search titles, @handles, names"
						aria-label="Search videos by title, platform username or Slack name"
						autocomplete="off"
						spellcheck="false"
					/>
					{#if query}
						<button type="button" class="clear" aria-label="Clear search" onclick={() => search('')}>×</button>
					{/if}
				</label>
				<div class="segmented" role="group" aria-label="Sort videos">
					{#each sorts as option}
						<button
							type="button"
							class="segment"
							class:active={sort === option.key}
							aria-pressed={sort === option.key}
							onclick={() => (sort = option.key)}
						>
							{option.label}
						</button>
					{/each}
				</div>
				</div>
			</div>

			{#if videos.length === 0}
				<p class="empty">
					{query.trim()
						? `Nothing matches "${query.trim()}". Try a creator's name, their @handle, or a word from a title.`
						: sort === 'starred'
						? 'No starred reels yet. The reviewers star the best ones, so check back soon!'
						: 'No videos yet. Post a link in the Slack channel to start the wall!'}
				</p>
			{:else}
				<div class="grid">
					{#each videos as video, i (video.key)}
						{@const shown =
							video.platforms.find((p) => p.platform === picked[video.key]) ?? video.platforms[0]}
						<article class="card" class:starred={video.starred}>
							<a class="tile" href={shown.url} target="_blank" rel="noopener">
								{#if video.starred}
									<span class="star" title="Starred by the reviewers" style={sprite('pin')}></span>
								{/if}
								{#if shown.thumbnail}
									<!-- Lazy images inside the scrolling grid never start loading in Chrome until it
									     scrolls, so the first screenful is eager and the rest lazy. -->
									<img
										class="thumb"
										src={shown.thumbnail}
										alt=""
										loading={i < 12 ? 'eager' : 'lazy'}
										fetchpriority={i < 4 ? 'high' : 'auto'}
										decoding="async"
									/>
								{/if}
								<span class="play" aria-hidden="true"><span style={sprite('badge_arrow')}></span></span>
								<span class="tile-foot">
									{#if video.starred}
										<span class="starred-label taped" style={numberTape('starred', i)}>Starred</span>
									{/if}
									{#if shown.title}<span class="tile-title">{shown.title}</span>{/if}
									<span class="tile-views">{formatViews(video.views)} views</span>
								</span>
							</a>
							<div class="meta">
								<a class="author" href="/user/{video.slackId}">{video.name}</a>
								<PlatformSwitch platforms={video.platforms} bind:value={picked[video.key]} />
								<span class="when">{formatDate(video.postedAt)}</span>
							</div>
						</article>
					{/each}
				</div>
			{/if}
		</section>

		<aside class="board">
			<div class="tabs" role="group" aria-label="Leaderboard">
				{#each tabs as option}
					<button
						type="button"
						class="tab"
						class:active={tab === option.key}
						aria-pressed={tab === option.key}
						onclick={() => (tab = option.key)}
					>
						{option.label}
					</button>
				{/each}
			</div>

			{#if tab === 'streak'}
				<ol class="rows">
					{#each data.byStreak as person, i}
						<li class="row row-{i + 1}">
							<span class="rank rank-{i + 1}">{i + 1}</span>
							<a class="row-name" href="/user/{person.slackId}">
								<span class="row-title">{person.name}</span>
								{#if person.freezes}
									<span class="row-sub">{person.freezes} freeze{person.freezes === 1 ? '' : 's'} left</span>
								{/if}
							</a>
							<span class="row-value" class:taped={i === 0} style={i === 0 ? numberTape('streak') : undefined}
								>{person.streak}d</span
							>
						</li>
					{:else}
						<li class="empty-row">Nobody's started a streak yet.</li>
					{/each}
				</ol>
			{:else if tab === 'people'}
				<ol class="rows">
					{#each data.byViews as person, i}
						<li class="row row-{i + 1}">
							<span class="rank rank-{i + 1}">{i + 1}</span>
							<a class="row-name" href="/user/{person.slackId}">
								<span class="row-title">{person.name}</span>
							</a>
							<span class="row-value" class:taped={i === 0} style={i === 0 ? numberTape('people') : undefined}
								>{formatViews(person.views)}</span
							>
						</li>
					{:else}
						<li class="empty-row">No views counted yet.</li>
					{/each}
				</ol>
			{:else}
				<ol class="rows">
					{#each data.byVideo as video, i}
						<li class="row row-{i + 1}">
							<span class="rank rank-{i + 1}">{i + 1}</span>
							<a class="row-name" href={video.url} target="_blank" rel="noopener">
								<span class="row-title">{video.title || video.platform}</span>
								<span class="row-sub">{video.name}</span>
							</a>
							<span class="row-value" class:taped={i === 0} style={i === 0 ? numberTape('videos') : undefined}
								>{formatViews(video.views)}</span
							>
						</li>
					{:else}
						<li class="empty-row">No videos posted yet.</li>
					{/each}
				</ol>
			{/if}
		</aside>
	</div>
</div>

{#if data.session && !data.tzConfirmed}
	<TimezoneModal current={data.tz} />
{/if}

<style>
	.dash {
		--frame: clamp(1.5rem, 2.6vw, 3.25rem);
		--tile-gap: clamp(0.8rem, 1.3vw, 1.35rem);
		--meta-h: 1.45rem;
		/* Everything above the wall: bar, column padding, the feed heading and its gap. */
		--feed-chrome: clamp(11rem, 23.5vh, 15.5rem);
		/* Sized so two rows fit and the third peeks, which is what says "keep scrolling". */
		--peek: clamp(1.75rem, 4.4vh, 3.25rem);
		--tile-h: calc(
			(100dvh - var(--feed-chrome) - var(--peek) - 2 * var(--tile-gap) - 2 * var(--meta-h)) / 2
		);
		--tile-w: calc(var(--tile-h) * 9 / 16);
		--row-min: clamp(2.6rem, 4.6vh, 3.4rem);
		--row-max: clamp(3.4rem, 6.4vh, 4.6rem);

		display: flex;
		flex-direction: column;
		height: 100dvh;
	}

	h1 {
		font-family: var(--font-hand);
		font-weight: 700;
		margin: 0;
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

	.feed {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		gap: clamp(0.6rem, 1.6vh, 1.25rem);
	}

	.feed-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
	}

	.feed-tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.search {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: min(17rem, 100%);
		padding: 0.15rem 0.5rem 0.15rem 0.7rem;
		background: var(--paper), var(--pencil);
		border: 3px solid transparent;
		border-radius: 10px;
		box-shadow: 3px 3px 0 var(--shadow);
	}

	.search:focus-within {
		outline: 3px solid var(--accent);
		outline-offset: 1px;
	}

	.search svg {
		flex: 0 0 auto;
		width: 1.1rem;
		height: 1.1rem;
		fill: none;
		stroke: var(--ink-soft);
		stroke-width: 2.5;
		stroke-linecap: round;
	}

	.search input {
		flex: 1 1 auto;
		min-width: 0;
		font: inherit;
		font-size: clamp(0.9rem, 1vw, 1.05rem);
		font-weight: 600;
		color: var(--ink);
		background: none;
		border: none;
		outline: none;
		padding: 0.4rem 0;
	}

	.search input::placeholder {
		color: var(--ink-soft);
		font-family: 'Figtree', system-ui, sans-serif;
		font-size: 0.85em;
		font-weight: 700;
	}

	.search input::-webkit-search-cancel-button {
		display: none;
	}

	.clear {
		flex: 0 0 auto;
		font: inherit;
		font-size: 1.3rem;
		line-height: 1;
		color: var(--ink-soft);
		background: none;
		border: none;
		padding: 0 0.2rem;
		cursor: var(--cursor-pointer);
	}

	.clear:hover {
		color: var(--accent);
	}

	.feed-head h1 {
		font-size: clamp(1.45rem, 1vh + 1.1vw, 2.1rem);
	}

	.segmented,
	.tabs {
		display: flex;
		gap: 3px;
		padding: 3px;
		background: var(--paper), var(--pencil);
		border: 3px solid transparent;
		border-radius: 10px;
		box-shadow: 3px 3px 0 var(--shadow);
	}

	.segment,
	.tab {
		font: inherit;
		font-weight: 700;
		color: var(--ink-soft);
		background: none;
		border: none;
		border-radius: 7px;
		cursor: var(--cursor-pointer);
		transition:
			background-color 0.12s ease,
			color 0.12s ease;
	}

	.segment {
		font-size: clamp(0.9rem, 1vw, 1.05rem);
		padding: 0.45rem 1.2rem;
	}

	.segment:hover,
	.tab:hover {
		color: var(--ink);
	}

	.segment.active,
	.tab.active {
		background: var(--accent);
		color: var(--accent-ink);
	}

	/* Six fixed columns: tile width follows the column, and 9:16 gives the height, so tracks never
	   stretch — a wall of three videos keeps the same tiles as a wall of thirty. */
	.grid {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		grid-auto-rows: max-content;
		align-content: start;
		gap: var(--tile-gap);
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		padding: 6px 12px 12px 4px;
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		width: 100%;
		min-width: 0;
	}

	.tile {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 9 / 16;
		border: 3px solid transparent;
		border-radius: 15px 8px 12px 9px/9px 13px 8px 15px;
		overflow: hidden;
		background: linear-gradient(160deg, var(--bg) 0%, var(--bg-2) 100%) padding-box, var(--pencil);
		box-shadow: 4px 5px 0 var(--shadow);
		text-decoration: none;
		transition:
			transform 0.12s ease,
			box-shadow 0.12s ease;
	}

	.card.starred .tile {
		background: linear-gradient(160deg, var(--bg) 0%, var(--bg-2) 100%) padding-box, #f5c518;
		box-shadow:
			0 0 0 4px #f5c518,
			6px 7px 0 var(--accent);
	}

	.card.starred .tile:hover {
		box-shadow:
			0 0 0 4px #f5c518,
			9px 10px 0 var(--accent);
	}

	.star {
		position: absolute;
		top: 6px;
		right: 6px;
		z-index: 2;
		width: clamp(2.2rem, 3.4vh, 3rem);
		height: clamp(2.2rem, 3.4vh, 3rem);
		transform: rotate(14deg);
		filter: drop-shadow(2px 3px 0 var(--shadow));
	}

	.starred-label {
		align-self: flex-start;
		margin: 0 0 0.3rem 0.2rem;
		font-size: clamp(0.8rem, 0.85vw, 0.95rem);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.card:nth-child(odd) .tile {
		transform: rotate(-1deg);
	}

	.card:nth-child(even) .tile {
		transform: rotate(1deg);
	}

	.card .tile:hover {
		animation: flutter 0.6s ease forwards;
		box-shadow: 7px 8px 0 var(--shadow);
	}

	@keyframes flutter {
		30% {
			transform: rotate(-3deg) scale(1.02);
		}
		55% {
			transform: rotate(2deg) scale(1.03);
		}
		80% {
			transform: rotate(-0.8deg) scale(1.03);
		}
		100% {
			transform: rotate(0) scale(1.03);
		}
	}

	.thumb {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.play {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: clamp(2.1rem, 3.2vh, 2.9rem);
		height: clamp(2.1rem, 3.2vh, 2.9rem);
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		background: var(--grain), var(--bg-2);
		opacity: 0.9;
		transition:
			transform 0.12s ease,
			opacity 0.12s ease;
	}

	.play span {
		position: absolute;
		inset: -14%;
	}

	.tile:hover .play {
		transform: translate(-50%, -50%) rotate(-12deg) scale(1.1);
		opacity: 1;
	}

	.tile-foot {
		position: absolute;
		inset: auto 0 0 0;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding: clamp(1.6rem, 3.4vh, 2.6rem) 0.75rem 0.65rem;
		/* Reels are often bright at the bottom edge — white on a thin veil disappears entirely, so
		   the scrim goes near-opaque at the base and the type carries its own shadow. */
		background: linear-gradient(
			to top,
			rgb(43 34 22 / 0.94),
			rgb(43 34 22 / 0.72) 45%,
			rgb(43 34 22 / 0.3) 75%,
			transparent
		);
		color: var(--accent-ink);
		text-shadow: 0 1px 3px rgb(43 34 22 / 0.9);
	}

	.tile-title {
		font-size: clamp(0.9rem, 0.95vw, 1.1rem);
		font-weight: 700;
		line-height: 1.25;
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.tile-views {
		font-size: clamp(0.85rem, 0.9vw, 1.05rem);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		opacity: 0.92;
	}

	.meta {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		font-size: clamp(0.9rem, 0.95vw, 1.05rem);
		height: var(--meta-h);
		min-width: 0;
	}

	.author {
		font-family: var(--font-hand);
		font-weight: 700;
		color: var(--ink);
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.author:hover {
		color: var(--accent);
	}

	.when {
		margin-left: auto;
		color: var(--ink-soft);
		white-space: nowrap;
	}

	.empty {
		color: var(--ink-soft);
		font-size: 1.1rem;
		margin: 16px 0 0;
	}

	.board {
		display: flex;
		flex-direction: column;
		min-height: 0;
		gap: clamp(0.6rem, 1.4vh, 1.1rem);
		background: var(--paper), var(--pencil);
		border: 3px solid transparent;
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		box-shadow: 4px 5px 0 var(--shadow);
		padding: clamp(0.75rem, 1.6vh, 1.25rem);
		transform: rotate(0.6deg);
	}

	.tab {
		flex: 1 1 0;
		font-size: clamp(0.85rem, 0.92vw, 1rem);
		padding: 0.5rem 0.4rem;
	}

	/* Rows share the panel height, but only up to --row-max — without the cap a board with two
	   people on it renders two pills the height of the panel. */
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
	}

	.row {
		display: flex;
		align-items: center;
		gap: clamp(0.7rem, 1.1vw, 1.1rem);
		flex: 1 1 auto;
		min-height: var(--row-min);
		max-height: var(--row-max);
		border-top: 1px dashed var(--line);
		padding: 0.3rem 0.55rem;
		min-width: 0;
	}

	.row:first-child {
		border-top: none;
	}

	.row-1 .row-title {
		font-size: 1.08em;
	}

	.row-1 .row-value {
		padding: 3px 12px;
		color: var(--accent-ink);
	}

	.rank {
		flex: 0 0 auto;
		width: 1.6rem;
		text-align: right;
		font-family: var(--font-hand);
		font-weight: 700;
		color: var(--ink-soft);
		font-variant-numeric: tabular-nums;
		font-size: clamp(0.9rem, 1.5vh, 1.15rem);
	}

	.rank-1 {
		color: var(--accent);
	}

	.row-name {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-direction: column;
		font-weight: 700;
		font-size: clamp(1rem, 1.8vh, 1.3rem);
		color: var(--ink);
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.row-name:hover {
		color: var(--accent);
	}

	.row-value {
		flex: 0 0 auto;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		font-size: clamp(1rem, 1.8vh, 1.3rem);
		color: var(--ink);
	}

	.row-title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.row-sub {
		font-weight: 400;
		font-size: clamp(0.8rem, 1.3vh, 0.95rem);
		color: var(--ink-soft);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.empty-row {
		color: var(--ink-soft);
		font-size: 1rem;
		padding: 8px;
	}

	:global(.dash a:focus-visible),
	:global(.dash button:focus-visible) {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.tile,
		.play,
		.ghost-btn {
			transition: none;
		}

		.card .tile:hover {
			animation: none;
			transform: none;
		}

		.tile:hover .play {
			transform: translate(-50%, -50%);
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

		.grid,
		.rows {
			overflow-y: visible;
		}

		.row {
			flex: 0 0 auto;
		}

		.board {
			order: -1;
			transform: none;
		}
	}

	@media (max-width: 40rem) {
		.bar,
		.bar-right {
			flex-wrap: wrap;
		}

		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (max-width: 30rem) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
