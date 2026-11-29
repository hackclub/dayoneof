<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { formatDate, formatViews } from '$lib/format';

	let { data, form } = $props();

	type Details = { caption: string; note: string };
	type Presence = {
		viewers: { slackId: string; id: string; drafting: boolean }[];
		decisions: Record<string, { by: string; decision: string }>;
	};

	const PRESENCE_EVERY_MS = 4000;
	// A double click shouldn't also decide the video that slides in under the cursor.
	const DOUBLE_CLICK_MS = 600;
	const REVIEWED_PAGE = 30;

	let index = $state(0);
	let currentId = $state('');
	let feedback = $state('');
	let busy = $state(false);
	let archiveFailed = $state<Record<string, boolean>>({});
	let details = $state<Record<string, Details | null>>({});
	let presence = $state<Presence>({ viewers: [], decisions: {} });
	let saving = $state<Record<string, boolean>>({});
	let saveError = $state('');
	let notice = $state('');
	let loadingMore = false;
	let lastDecisionAt = 0;
	let placed = false;

	const nameOf = (slackId: string) => data.names[slackId] ?? slackId;
	const others = (id: string | undefined) => presence.viewers.filter((v) => v.id === id && v.slackId !== data.me);
	const othersOn = (id: string | undefined) => others(id).map((v) => nameOf(v.slackId));
	const doneByOther = (id: string | undefined) => {
		const d = id ? presence.decisions[id] : undefined;
		return d && d.by !== data.me ? d : null;
	};
	// Someone else's decision drops a video from everyone's queue, except a suggestion for admins.
	const settled = (id: string) => {
		const d = doneByOther(id);
		return !!d && !(data.admin && d.decision.startsWith('suggest-'));
	};
	const isFree = (id: string) => !others(id).length && !doneByOther(id);

	const queue = $derived(data.videos.filter((v) => !saving[v.id] && !settled(v.id)));
	const count = $derived(queue.length);
	// Pinned to the open video, so decisions on videos before it don't shift you onto another one.
	const pinned = $derived(queue.findIndex((v) => v.id === currentId));
	const at = $derived(pinned !== -1 ? pinned : Math.min(index, Math.max(0, count - 1)));
	const video = $derived(queue[at]);
	const prev = $derived(at > 0 ? queue[at - 1] : null);
	const next = $derived(at < count - 1 ? queue[at + 1] : null);
	const useArchive = $derived(!!video?.archiveUrl && !archiveFailed[video.id]);

	const online = $derived([
		...new Set(presence.viewers.filter((v) => v.slackId !== data.me).map((v) => nameOf(v.slackId)))
	]);
	const watching = $derived(others(video?.id));
	const drafting = $derived(!!feedback.trim());
	const decided = $derived(doneByOther(video?.id));
	const nextFree = $derived(queue.findIndex((v, i) => i > at && isFree(v.id)));

	const decisionText: Record<string, string> = {
		pass: 'passed',
		warn: 'passed with a warning',
		star: 'starred',
		reject: 'rejected',
		'suggest-reject': 'suggested rejecting',
		'suggest-star': 'suggested starring'
	};

	const impactText: Record<string, (r: { streak: number; freezes: number }) => string> = {
		today: (r) => `It's today's video: their streak drops to ${r.streak}, and they can repost before 3am.`,
		freeze: (r) =>
			`It's from a past day: a freeze covers it, and their streak drops to ${r.streak} with ${r.freezes} freeze${r.freezes === 1 ? '' : 's'} left.`,
		break: () => 'It\'s from a past day and they have no freezes left, so their streak resets to 0.',
		none: () => "It didn't count toward their streak, so their streak won't change.",
		transfer: () => "Their other video from that day counts instead, so their streak won't change."
	};
	const impactOf = (r: { impact: string; streak: number; freezes: number; earnedFreeze: boolean }) =>
		`${impactText[r.impact](r)}${r.earnedFreeze ? ' The freeze this video earned is taken back.' : ''}`;

	async function loadDetails(id: string | undefined) {
		if (!id || id in details) return;
		details[id] = null;
		const res = await fetch(`/review/details?id=${id}`);
		if (res.ok) details[id] = await res.json();
		else delete details[id];
	}

	$effect(() => {
		loadDetails(video?.id);
		loadDetails(next?.id);
		loadDetails(prev?.id);
	});

	async function heartbeat(id: string, drafting: boolean) {
		const res = await fetch('/review/presence', { method: 'POST', body: JSON.stringify({ id, drafting }) }).catch(
			() => null
		);
		if (!res?.ok) return;
		const was = video;
		presence = await res.json();
		if (was && settled(was.id) && !saving[was.id]) {
			const d = doneByOther(was.id);
			notice = `${nameOf(d?.by ?? '')} just ${decisionText[d?.decision ?? ''] ?? 'reviewed'} ${was.name}'s video, so you've moved on to the next one.`;
			feedback = '';
		}
		// Start on a video nobody else has open, so two reviewers opening the page don't overlap.
		if (!placed) {
			placed = true;
			if (video && !isFree(video.id)) {
				const free = queue.findIndex((v) => isFree(v.id));
				if (free !== -1) place(free);
			}
		}
	}

	$effect(() => {
		index = at;
		currentId = video?.id ?? '';
	});

	function place(i: number) {
		index = i;
		currentId = queue[i]?.id ?? '';
	}

	$effect(() => {
		const id = video?.id ?? '';
		const draft = drafting;
		heartbeat(id, draft);
		const timer = setInterval(() => heartbeat(id, draft), PRESENCE_EVERY_MS);
		return () => clearInterval(timer);
	});

	function leave() {
		navigator.sendBeacon('/review/presence', JSON.stringify({ id: '' }));
	}

	function go(step: number) {
		const target = at + step;
		if (target < 0 || target >= count) return;
		place(target);
		feedback = '';
		notice = '';
		placed = true;
	}

	function goNextFree() {
		if (nextFree !== -1) go(nextFree - at);
	}

	function onKey(event: KeyboardEvent) {
		const target = event.target as HTMLElement;
		if (target.closest('textarea, input')) return;
		if (event.key === 'ArrowLeft') go(-1);
		if (event.key === 'ArrowRight') go(1);
	}

	function filterReviewer(event: Event) {
		const reviewer = (event.currentTarget as HTMLSelectElement).value;
		goto(reviewer ? `/review?show=reviewed&reviewer=${reviewer}` : '/review?show=reviewed', { noScroll: true });
	}

	async function showMore() {
		if (loadingMore) return;
		loadingMore = true;
		const url = new URL(page.url);
		url.searchParams.set('limit', String(data.reviewed.length + REVIEWED_PAGE));
		await goto(url, { noScroll: true, keepFocus: true, replaceState: true }).finally(() => (loadingMore = false));
	}

	function whenVisible(node: HTMLElement) {
		const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && showMore(), {
			rootMargin: '400px'
		});
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	const rejectQuestion = (submitter: HTMLElement | null) =>
		data.admin && (submitter as HTMLButtonElement | null)?.value === 'reject'
			? `Reject this video? ${impactOf(video.rejection)}`
			: '';
	const revertQuestion = () =>
		'Revert this review? Its feedback messages and reaction are deleted and it goes back in the queue.';

	// Moves on to the next video straight away and saves in the background. If the save fails,
	// the video comes back with its feedback so nothing is lost.
	const reviewEnhance: SubmitFunction = (input) => {
		const { submitter, formData, cancel } = input;
		if (formData.get('decision') === 'feedback') return submitEnhance(() => '')(input);
		const ask = rejectQuestion(submitter);
		if (Date.now() - lastDecisionAt < DOUBLE_CLICK_MS || (ask && !confirm(ask))) return cancel();
		lastDecisionAt = Date.now();
		const reviewed = video;
		const sent = feedback;
		saving[reviewed.id] = true;
		feedback = '';
		saveError = '';
		return async ({ result, update }) => {
			if (result.type === 'success' || result.type === 'redirect') return update({ reset: false });
			delete saving[reviewed.id];
			const back = queue.findIndex((v) => v.id === reviewed.id);
			if (back !== -1) {
				place(back);
				feedback = sent;
			}
			const reason = result.type === 'failure' ? result.data?.error : result.error?.message;
			saveError = `Couldn't save your decision on ${reviewed.name}'s video: ${reason ?? 'something went wrong'}`;
		};
	};

	// Confirms here rather than in onsubmit: enhance's own submit listener ignores preventDefault.
	const submitEnhance =
		(question: (submitter: HTMLElement | null) => string): SubmitFunction =>
		({ submitter, cancel }) => {
			const ask = question(submitter);
			if (ask && !confirm(ask)) return cancel();
			busy = true;
			return async ({ update }) => {
				await update();
				feedback = '';
				busy = false;
			};
		};
</script>

<svelte:window onkeydown={onKey} onpagehide={leave} />

<svelte:head>
	<title>Review · Day One Of</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="day-one">
	<main>
		<header class="top">
			<h1>Review</h1>
			<p>
				{#if count}<strong>{at + 1}</strong> of {count} to review · ← → to move ·{/if}
				{#if online.length}<span class="online">👀 Also reviewing: {online.join(', ')}</span> ·{/if}
				<a href={data.showReviewed ? '/review' : '/review?show=reviewed'}>
					{data.showReviewed ? 'Hide reviewed' : 'Recently reviewed'}
				</a>
			</p>
		</header>
		{#if notice}<p class="notice">{notice}</p>{/if}
		{#if saveError}<p class="error">{saveError}</p>
		{:else if form?.error}<p class="error">{form.error}</p>{/if}

		{#if video}
			<div class="carousel">
				<button class="arrow" type="button" onclick={() => go(-1)} disabled={!prev} aria-label="Previous video"
					>‹</button
				>

				<button class="peek" type="button" onclick={() => go(-1)} disabled={!prev} aria-label="Previous video">
					{#if prev?.thumbnail}<img src={prev.thumbnail} alt="" />{/if}
					{#if prev}<span>{prev.name}{othersOn(prev.id).length ? ' · 👀' : ''}</span>{/if}
				</button>

				{#key video.id}
					<div class="stage">
						{#if useArchive}
							<!-- svelte-ignore a11y_media_has_caption -->
							<video
								src={video.archiveUrl}
								poster={video.thumbnail || undefined}
								controls
								autoplay
								playsinline
								onerror={() => (archiveFailed[video.id] = true)}
							></video>
						{:else if video.embedUrl}
							<iframe
								src={video.embedUrl}
								title={video.title || 'Video'}
								allow="autoplay; encrypted-media; picture-in-picture"
								allowfullscreen
							></iframe>
						{/if}
						<span class="source">{useArchive ? 'archive' : video.platforms[0].platform}</span>
					</div>
				{/key}

				<button class="peek" type="button" onclick={() => go(1)} disabled={!next} aria-label="Next video">
					{#if next?.thumbnail}<img src={next.thumbnail} alt="" />{/if}
					{#if next}<span>{next.name}{othersOn(next.id).length ? ' · 👀' : ''}</span>{/if}
				</button>

				<button class="arrow" type="button" onclick={() => go(1)} disabled={!next} aria-label="Next video"
					>›</button
				>
			</div>

			<section class="panel">
				{#if decided}
					<p class="presence">
						{nameOf(decided.by)} just {decisionText[decided.decision] ?? 'reviewed'} this video.
						{#if nextFree !== -1}<button type="button" onclick={goNextFree}>Next free video →</button>{/if}
					</p>
				{:else if watching.length}
					<p class="presence" class:taken={watching.some((v) => v.drafting)}>
						{#each watching as v, i}{i ? ', ' : ''}{nameOf(v.slackId)}{v.drafting ? ' (writing feedback)' : ''}{/each}
						{watching.length === 1 ? 'is' : 'are'} on this video too.
						{#if nextFree !== -1}<button type="button" onclick={goNextFree}>Next free video →</button>{/if}
					</p>
				{/if}
				{#if video.escalation}
					<div class="escalation">
						{#each video.escalation.notes as note}
							<strong
								>{note.byName}
								{note.suggest === 'reject'
									? 'suggests rejecting this.'
									: note.suggest === 'star'
										? 'suggests starring this.'
										: 'asked for an extra decision.'}</strong
							>
							{#if note.shown}<p class="quote">{note.shown} -from @{note.byName}</p>{/if}
							<form method="POST" action="?/review" class="decide" use:enhance={reviewEnhance}>
								<input type="hidden" name="id" value={video.id} />
								<input type="hidden" name="feedback" value={note.text} />
								<input type="hidden" name="author" value={note.by} />
								{#if note.suggest !== 'star'}
									<button type="submit" name="decision" value="reject" class="reject" disabled={busy || !note.text}
										>Approve rejection</button
									>
								{/if}
								{#if note.suggest !== 'reject'}
									<button type="submit" name="decision" value="star" class="star" disabled={busy}>⭐ Approve star</button>
								{/if}
							</form>
						{:else}
							<strong>{video.escalation.byName} sent this to an admin.</strong>
						{/each}
					</div>
				{/if}
				<div class="who">
					<h2><a href="/user/{video.slackId}">{video.name}</a></h2>
					<p>
						Day {video.day}{video.streakAtPost ? ` · ${video.streakAtPost}-day streak` : ''} · posted
						{formatDate(video.postedAt)} · {formatViews(video.views)} views ·
						<span class:warned={video.warnings > 0}>{video.warnings} warning{video.warnings === 1 ? '' : 's'}</span>
					</p>
					<p class="links">
						{#each video.platforms as p}
							<a href={p.url} target="_blank" rel="noopener">{p.platform} ({formatViews(p.views)})</a>
						{/each}
						<a href={video.slackUrl} target="_blank" rel="noopener">Slack thread</a>
						{#if video.unifiedUrl}
							<a href={video.unifiedUrl} target="_blank" rel="noopener">Unified</a>
						{/if}
					</p>
				</div>

				{#if video.flags.length}
					<ul class="flags">
						{#each video.flags as flag}<li>⚠ {flag}</li>{/each}
					</ul>
				{:else}
					<p class="ok">✓ No flags</p>
				{/if}

				<div class="text">
					<div>
						<h3>Their note</h3>
						{#if details[video.id]}
							<p class="quote">{details[video.id]?.note || 'No message.'}</p>
						{:else}
							<p class="muted">Loading…</p>
						{/if}
					</div>
					<div>
						<h3>Caption</h3>
						{#if details[video.id]}
							<p class="quote">{details[video.id]?.caption || video.title || 'No caption yet.'}</p>
						{:else}
							<p class="muted">Loading…</p>
						{/if}
					</div>
				</div>

				<div class="history">
					<h3>Their other videos</h3>
					{#if video.history.length}
						<ul>
							{#each video.history as h}
								<li>
									<span class="muted-day">Day {h.day}</span>
									<a href={h.url} target="_blank" rel="noopener">{h.title || h.url}</a>
									<a href={h.slackUrl} target="_blank" rel="noopener">Slack thread</a>
									{#if h.status}<span class="status">{h.status}</span>{/if}
									{#if h.feedback}<p class="quote">{h.feedback}</p>{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<p class="muted">This is their first video.</p>
					{/if}
				</div>

				<form method="POST" action="?/review" autocomplete="off" use:enhance={reviewEnhance}>
					<input type="hidden" name="id" value={video.id} />
					<label for="feedback"><h3>Feedback</h3></label>
					<textarea
						id="feedback"
						name="feedback"
						rows="4"
						bind:value={feedback}
						placeholder={data.admin
							? 'Optional for star and pass. Posted as the bot in their thread. Required to warn, and to reject as the reason.'
							: 'Optional for pass and star. Posted as the bot in their thread. Required to warn, and to reject as the reason. Reject and star go to an admin first.'}
					></textarea>

					<div class="decide">
						<button type="submit" name="decision" value="reject" class="reject" disabled={busy || !feedback.trim()}
							>{data.admin ? 'Reject' : 'Suggest reject'}</button
						>
						<button
							type="submit"
							name="decision"
							value="feedback"
							class="quiet"
							disabled={busy || !feedback.trim()}>Just send feedback</button
						>
						<span class="spacer"></span>
						<button
							type="submit"
							name="decision"
							value="warn"
							class="warn"
							disabled={busy || !feedback.trim()}>Pass with warning</button
						>
						<button type="submit" name="decision" value="pass" disabled={busy}>Pass</button>
						<button type="submit" name="decision" value="star" class="star" disabled={busy}
							>⭐ {data.admin ? 'Star' : 'Suggest star'}</button
						>
					</div>
					<p class="impact">
						<strong>If rejected:</strong>
						{impactOf(video.rejection)}
						{#if !data.admin}An admin approves rejections and stars before they happen.{/if}
					</p>
				</form>
			</section>
		{:else}
			<section class="panel"><p>The queue's empty. Everything's been reviewed!</p></section>
		{/if}

		{#if data.showReviewed}
			<section class="panel">
				<h2>Reviewers</h2>
				<table>
					<thead>
						<tr><th>Reviewer</th><th>Total</th><th>Passed</th><th>Starred</th><th>Rejected</th></tr>
					</thead>
					<tbody>
						{#each data.reviewers as r}
							<tr class:selected={r.slackId === data.reviewer}>
								<td><a href="/review?show=reviewed&reviewer={r.slackId}">{r.name || r.slackId || 'unknown'}</a></td>
								<td>{r.total}</td>
								<td>{r.tally.passed ?? 0}</td>
								<td>{r.tally.starred ?? 0}</td>
								<td>{r.tally.rejected ?? 0}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</section>

			<section class="panel">
				<div class="reviewed-top">
					<h2>Recently reviewed</h2>
					<select aria-label="Reviewer" value={data.reviewer} onchange={filterReviewer}>
						<option value="">Everyone</option>
						{#each data.reviewers as r}
							<option value={r.slackId}>{r.name || r.slackId || 'unknown'}</option>
						{/each}
					</select>
				</div>
				<table>
					<thead>
						<tr><th>Who</th><th>Video</th><th>Result</th><th>By</th><th>When</th><th>Feedback</th><th></th></tr>
					</thead>
					<tbody>
						{#each data.reviewed as r}
							<tr>
								<td><a href="/user/{r.slackId}">{r.name || r.slackId}</a></td>
								<td>
									<a href={r.url} target="_blank" rel="noopener">{r.url}</a>
									· <a href={r.slackUrl} target="_blank" rel="noopener">Slack thread</a>
								</td>
								<td>{r.status}</td>
								<td><a href="/review?show=reviewed&reviewer={r.by}">{r.byName || r.by}</a></td>
								<td>{formatDate(r.at)}</td>
								<td>{r.feedback}</td>
								<td>
									<form method="POST" action="?/revert" use:enhance={submitEnhance(revertQuestion)}>
										<input type="hidden" name="id" value={r.id} />
										<button type="submit" class="revert" disabled={busy}>Revert</button>
									</form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if data.moreReviewed}
					{#key data.reviewed.length}<div use:whenVisible class="more">Loading more…</div>{/key}
				{/if}
			</section>
		{/if}
	</main>
</div>

<style>
	main {
		max-width: 1120px;
		margin-inline: auto;
		padding: 28px 20px 60px;
	}

	h1,
	h2,
	h3 {
		font-family: var(--font-hand);
		font-weight: 700;
	}

	h1 {
		font-size: 2.2rem;
		margin: 0;
	}

	h2 {
		font-size: 1.5rem;
		margin: 0;
	}

	h3 {
		font-size: 1.1rem;
		margin: 0 0 4px;
	}

	p,
	li {
		line-height: 1.5;
		color: var(--ink-soft);
	}

	a {
		color: var(--accent);
		font-weight: 600;
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.carousel {
		display: grid;
		grid-template-columns: auto 1fr minmax(240px, 340px) 1fr auto;
		align-items: center;
		gap: 16px;
		margin-top: 20px;
	}

	.stage {
		position: relative;
	}

	.stage video,
	.stage iframe {
		display: block;
		width: 100%;
		aspect-ratio: 9 / 16;
		border: 0;
		border-radius: 15px 8px 12px 9px/9px 13px 8px 15px;
		background: var(--ink);
		box-shadow: 6px 7px 0 var(--shadow);
	}

	.source {
		position: absolute;
		top: 8px;
		left: 8px;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--bg);
		background: rgb(0 0 0 / 0.55);
		border-radius: 999px;
		padding: 2px 10px;
		pointer-events: none;
	}

	.peek {
		all: unset;
		position: relative;
		justify-self: center;
		width: min(100%, 180px);
		aspect-ratio: 9 / 16;
		border-radius: 12px;
		overflow: hidden;
		background: var(--bg-2);
		opacity: 0.45;
		filter: grayscale(0.4);
		transform: scale(0.92);
		cursor: var(--cursor-pointer);
		transition:
			opacity 0.15s ease,
			transform 0.15s ease;
	}

	.peek:hover:not(:disabled) {
		opacity: 0.8;
		transform: scale(0.96);
	}

	.peek:disabled {
		visibility: hidden;
	}

	.peek img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.peek span {
		position: absolute;
		inset: auto 0 0;
		padding: 6px 8px;
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--bg);
		background: linear-gradient(transparent, rgb(0 0 0 / 0.7));
	}

	.arrow {
		all: unset;
		font-size: 2.6rem;
		font-weight: 700;
		line-height: 1;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		color: var(--bg);
		background: var(--ink);
		box-shadow: 3px 4px 0 var(--shadow);
		cursor: var(--cursor-pointer);
	}

	.arrow:disabled {
		opacity: 0.2;
		cursor: default;
	}

	@media (max-width: 760px) {
		.carousel {
			grid-template-columns: auto 1fr auto;
		}

		.peek {
			display: none;
		}
	}

	.panel {
		background: var(--paper), var(--pencil);
		border: 3px solid transparent;
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		box-shadow: 4px 5px 0 var(--shadow);
		padding: 20px 24px;
		margin-top: 28px;
		overflow-x: auto;
	}

	.who p {
		margin: 2px 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
	}

	.flags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 0;
		margin: 14px 0;
		list-style: none;
	}

	.flags li {
		font-size: 0.85rem;
		font-weight: 700;
		color: #6b4b00;
		background: #ffe9a8;
		border-radius: 999px;
		padding: 3px 12px;
	}

	.ok {
		font-weight: 700;
		color: #2e7d32;
		margin: 14px 0;
	}

	.text {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 20px;
		margin-bottom: 16px;
	}

	@media (max-width: 760px) {
		.text {
			grid-template-columns: 1fr;
		}
	}

	.quote {
		white-space: pre-wrap;
		margin: 0;
		padding: 8px 12px;
		border-left: 3px solid var(--line);
		max-height: 12em;
		overflow-y: auto;
	}

	.history {
		margin-bottom: 16px;
	}

	.history ul {
		list-style: none;
		padding: 0;
		margin: 0;
		max-height: 16em;
		overflow-y: auto;
	}

	.history li {
		padding: 6px 0;
		border-top: 1px dashed var(--line);
	}

	.history .quote {
		margin-top: 4px;
	}

	.muted-day {
		font-weight: 700;
		margin-right: 6px;
	}

	.status {
		font-size: 0.8rem;
		font-weight: 700;
		margin-left: 6px;
		padding: 1px 8px;
		border-radius: 999px;
		background: var(--bg-2);
	}

	.muted {
		font-style: italic;
		margin: 0;
	}

	textarea {
		font: inherit;
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		border: 3px solid transparent;
		border-radius: 10px;
		background: var(--paper), var(--pencil);
		color: var(--ink);
		resize: vertical;
	}

	textarea:focus-visible {
		outline: 3px solid var(--accent);
		outline-offset: 1px;
	}

	.decide {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 10px;
	}

	.spacer {
		flex: 1;
	}

	.decide button {
		font: inherit;
		font-weight: 700;
		font-size: 1rem;
		color: var(--bg);
		background: var(--ink);
		border: 2px solid var(--ink);
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		padding: 7px 18px 13px;
		cursor: var(--cursor-pointer);
		box-shadow: inset 0 -5px 0 var(--accent);
	}

	.decide button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.decide .star {
		color: var(--ink);
		background: #f5c518;
		border-color: #c99a00;
		box-shadow: inset 0 -5px 0 #c99a00;
	}

	.decide .reject {
		background: #c0392b;
		border-color: #922b21;
		box-shadow: inset 0 -5px 0 #922b21;
	}

	.presence {
		font-weight: 700;
		color: #6b4b00;
		background: #ffe9a8;
		border-radius: 10px;
		padding: 8px 12px;
		margin: 0 0 14px;
	}

	.presence.taken {
		color: #922b21;
		background: #f9d6d2;
	}

	.presence button {
		font: inherit;
		margin-left: 8px;
		padding: 2px 10px;
		color: var(--ink);
		background: var(--bg);
		border: 1px solid currentColor;
		border-radius: 6px;
		cursor: var(--cursor-pointer);
	}

	.escalation {
		margin-bottom: 14px;
		padding: 8px 12px;
		border: 2px dashed var(--ink);
		border-radius: 10px;
	}

	.escalation .quote {
		margin-top: 4px;
	}

	.notice {
		font-weight: 700;
	}

	.online {
		font-weight: 700;
	}

	.decide .warn {
		color: #6b4b00;
		background: #ffe9a8;
		border-color: #c99a00;
		box-shadow: inset 0 -5px 0 #c99a00;
	}

	.warned {
		font-weight: 700;
		color: #c0392b;
	}

	.decide .quiet {
		color: var(--ink);
		background: transparent;
		box-shadow: none;
	}

	.impact {
		font-size: 0.9rem;
		margin-bottom: 0;
	}

	.error {
		color: #c0392b;
		font-weight: 700;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}

	th {
		text-align: left;
		font-family: var(--font-hand);
		padding: 8px;
		border-bottom: 2px solid var(--ink);
	}

	td {
		padding: 6px 8px;
		border-top: 1px dashed var(--line);
		vertical-align: top;
	}

	.revert {
		padding: 2px 8px;
		font: inherit;
		color: var(--ink);
		background: transparent;
		border: 1px solid var(--line);
		border-radius: 6px;
		cursor: pointer;
	}

	.reviewed-top {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 12px;
	}

	.reviewed-top select {
		font: inherit;
		padding: 2px 8px;
		color: var(--ink);
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: 6px;
	}

	.more {
		padding: 12px 8px 0;
		font-style: italic;
		color: var(--ink-soft);
	}

	tr.selected td {
		font-weight: 700;
		background: var(--bg-2);
	}
</style>
