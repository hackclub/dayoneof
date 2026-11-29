<script lang="ts">
	import { SHIRT_PRIZE } from '$lib/prizes';
	import Dashboard from './dashboard.svelte';

	let { data, form } = $props();

	let scoreFilter = $state<'all' | 'promoters' | 'passives' | 'detractors'>('all');
	const group = (score: number) => (score >= 9 ? 'promoters' : score >= 7 ? 'passives' : 'detractors');
	const shownFeedback = $derived(
		scoreFilter === 'all' ? data.feedback : data.feedback.filter((f) => group(f.score) === scoreFilter)
	);
	const groupCount = (g: string) => data.feedback.filter((f) => group(f.score) === g).length;

	function confirmNuke(event: SubmitEvent) {
		const ok = confirm(
			'This permanently deletes every row in every dev Airtable table (participants, days, submissions, shipping). There is no undo. Are you sure?'
		);
		if (!ok) event.preventDefault();
	}

	function confirmShipped(event: SubmitEvent) {
		if (!confirm('Mark every prize this person has unlocked as shipped?')) event.preventDefault();
	}

	const rejectImpactText: Record<string, string> = {
		today: 'their day is open again until 3am',
		freeze: 'a freeze covered the day',
		break: 'their streak was reset',
		none: "it didn't count toward their streak",
		transfer: 'their other video from that day counts instead'
	};

	function confirmReject(event: SubmitEvent) {
		const ok = confirm(
			'Rejects the video: undoes its streak day like a delete, edits the bot reply, removes the checkmark and DMs them your message. Continue?'
		);
		if (!ok) event.preventDefault();
	}

	function confirmRestore(event: SubmitEvent) {
		const ok = confirm(
			"Restores the video and resets this participant's streak, freezes, days and status to what they were just before the delete, overwriting anything since. Continue?"
		);
		if (!ok) event.preventDefault();
	}
</script>

<svelte:head>
	<title>Admin · Day One Of</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="day-one">
	<main>
		<h1>Admin</h1>
		<p>
			Participant fields (streak, freezes, status, etc.) are correctable directly in Airtable, so
			this page doesn't duplicate that. Everything for debugging lives here now, not in Slack.
		</p>
		<p>{data.videosPosted} videos posted · {data.videosTracked} tracked by unified-socials</p>
		{#if data.metricsUrl}
			<p><a href={data.metricsUrl} target="_blank" rel="noopener">Site metrics (GoatCounter)</a></p>
		{/if}

		<section>
			<Dashboard history={data.history} />

			<h3>Milestones reached</h3>
			<p>
				{#each data.stats.milestones as m, i}{i ? ' · ' : ''}{m.milestone} days ({m.name}): <strong>{m.reached}</strong>{/each}
			</p>

			<h3>Per platform</h3>
			<p>
				{#each data.stats.platforms as p, i}{i ? ' · ' : ''}{p.platform}: <strong>{p.links}</strong> links, {p.views.toLocaleString()} views{/each}
			</p>

			<h3>Reviews</h3>
			<p>
				{#each data.stats.reviews as r, i}{i ? ' · ' : ''}{r.status}: <strong>{r.count}</strong>{/each}
			</p>

			<h3>Current streaks</h3>
			<table>
				<thead>
					<tr>
						<th>Streak</th>
						{#each data.stats.streaks as s}<th>{s.streak}</th>{/each}
					</tr>
				</thead>
				<tbody>
					<tr>
						<td>People</td>
						{#each data.stats.streaks as s}<td>{s.count}</td>{/each}
					</tr>
				</tbody>
			</table>

			<h3>Days posted (all time)</h3>
			<table>
				<thead>
					<tr>
						<th>Days</th>
						{#each data.stats.daysCompletedSpread as d}<th>{d.days}</th>{/each}
					</tr>
				</thead>
				<tbody>
					<tr>
						<td>People</td>
						{#each data.stats.daysCompletedSpread as d}<td>{d.count}</td>{/each}
					</tr>
				</tbody>
			</table>

			<h3>Per day</h3>
			<table>
				<thead>
					<tr>
						<th>Day</th>
						<th>Posted</th>
						<th>Frozen</th>
						<th>Missed</th>
						<th>Streaks alive</th>
						<th>Videos</th>
						<th>Links</th>
						<th>Views</th>
						<th>Signups</th>
					</tr>
				</thead>
				<tbody>
					{#each data.stats.byDate as d}
						<tr>
							<td>{d.date}</td>
							<td>{d.posted}</td>
							<td>{d.frozen}</td>
							<td>{d.missed}</td>
							<td>{d.alive}</td>
							<td>{d.videos}</td>
							<td>{d.links}</td>
							<td>{d.views.toLocaleString()}</td>
							<td>{d.signups}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>

		<section>
			<h2>Feedback ({data.feedback.length})</h2>
			<p>
				Answers from <a href="/feedbackform">/feedbackform</a>, newest first. NPS:
				<strong>{data.stats.nps ?? '—'}</strong>. Promoters gave 9–10, passives 7–8, detractors 1–6.
			</p>
			<p class="filters">
				{#each ['all', 'promoters', 'passives', 'detractors'] as const as g}
					<button type="button" class="filter" class:active={scoreFilter === g} onclick={() => (scoreFilter = g)}>
						{g === 'all' ? `All (${data.feedback.length})` : `${g[0].toUpperCase()}${g.slice(1)} (${groupCount(g)})`}
					</button>
				{/each}
			</p>
			{#if shownFeedback.length === 0}
				<p>None yet.</p>
			{:else}
				<div class="responses">
					{#each shownFeedback as f (f.id)}
						<article class="response">
							<header>
								<span class="score {group(f.score)}">{f.score}</span>
								<span class="who">
									{#if f.slackId}
										<a href="/user/{f.slackId}">{f.name || f.slackId}</a>
										{#if f.currentStreak != null}· {f.currentStreak}-day streak, {f.daysCompleted} days posted{/if}
									{:else}
										Anonymous
									{/if}
									{#if f.email}· <a href="mailto:{f.email}">{f.email}</a>{/if}
								</span>
								<span class="when">{new Date(f.submittedAt).toLocaleString()}</span>
							</header>
							<dl>
								<dt>Heard about it from</dt>
								<dd>{f.heardFrom || '—'}</dd>
								{#if f.doingWell}<dt>Doing well</dt><dd>{f.doingWell}</dd>{/if}
								{#if f.doBetter}<dt>Could do better</dt><dd>{f.doBetter}</dd>{/if}
								{#if f.otherFeedback}<dt>Other feedback</dt><dd>{f.otherFeedback}</dd>{/if}
							</dl>
						</article>
					{/each}
				</div>
			{/if}
		</section>

		<section>
			<h2>Jobs</h2>
			<ul>
				<li>
					<strong>reconcile</strong>: for anyone active/frozen whose day ended (3am their time)
					without a post, spends a freeze (or breaks their streak if they have none left). Skips
					anyone with a post waiting on data. Runs hourly.
				</li>
				<li>
					<strong>views</strong>: hourly, refreshes view counts from unified-socials for every
					submission, edits each changed reply, resyncs totals, and announces videos passing 10k/100k/500k/1M views.
					Every 6 hours per video it also checks the platforms for removed, private or unlisted videos.
				</li>
				<li>
					<strong>leaderboard</strong>: refreshes view counts from unified-socials for every
					submission (editing each submission's original reply in place with the fresh numbers),
					then posts the streak, views, and top-videos boards to the announce channel, plus a message
					mentioning anyone who unlocked a prize since the last board (skipped if nobody did). The cron
					only posts at 9pm Eastern every other day once submissions open; the button below always posts.
				</li>
				<li>
					<strong>remind</strong>: once submissions open, the hourly cron DMs anyone with a streak
					of 1+ who hasn't posted today and hasn't turned reminders off, at 8pm their time. The
					button below is a pure test blast. It DMs <em>everyone</em>, ignoring the hour, whether they've posted
					today, and whether they were already reminded, and it doesn't mark anyone as reminded,
					so it can't suppress a real reminder later today.
				</li>
				<li>
					<strong>pending</strong>: every few minutes with previews, counts or rejects posts that
					were waiting on a publish date or length, oldest first. Asks for a manual review of any still
					unknown after 6 hours.
				</li>
				<li>
					<strong>backup</strong>: hourly, writes every Airtable table (prod and dev) to one JSON
					file on the server's backup volume, keeping the last 30 days. Then saves today's program
					numbers to the stats table, filling any earlier day it's missing from the backups.
				</li>
				<li>
					<strong>sweep deleted messages</strong>: manual only. Checks every submission's Slack
					message and, for any the participant deleted, logs it below and deletes the bot's reply.
					Catches deletions from before the bot listened for them.
				</li>
			</ul>

			<form class="inline" method="POST" action="?/runReconcile">
				<button type="submit">Run reconcile</button>
			</form>
			<form class="inline" method="POST" action="?/runViews">
				<button type="submit">Run views</button>
			</form>
			<form class="inline" method="POST" action="?/runLeaderboard">
				<button type="submit">Run leaderboard</button>
			</form>
			<form class="inline" method="POST" action="?/runRemind">
				<button type="submit">Run remind</button>
			</form>
			<form class="inline" method="POST" action="?/runPending">
				<button type="submit">Run pending</button>
			</form>
			<form class="inline" method="POST" action="?/runBackup">
				<button type="submit">Run backup</button>
			</form>
			<form class="inline" method="POST" action="?/runStats">
				<button type="submit">Run stats snapshot</button>
			</form>
			<form class="inline" method="POST" action="?/runSweepDeleted">
				<button type="submit">Sweep deleted messages</button>
			</form>

			<details>
				<summary>Download a backup ({data.backups.length} most recent)</summary>
				{#if data.backups.length}
					<ul>
						{#each data.backups as file}
							<li><a href="/admin/backups/{file}" download>{file}</a></li>
						{/each}
					</ul>
				{:else}
					<p>No backups on this server yet.</p>
				{/if}
			</details>

			{#if form?.error}
				<p><strong>{form.ranJob} failed:</strong> {form.error}</p>
			{:else if form?.ranJob}
				<pre>{form.ranJob}: {JSON.stringify(form.result)}</pre>
			{/if}
			{#if form?.verified}
				<p>Force-verified participant {form.verified}.</p>
			{/if}
		</section>

		<section>
			<h2>Check unified-socials stats</h2>
			<p>Paste a submitted video's URL to see its live view/like count right now.</p>
			<form method="POST" action="?/checkStats">
				<input type="text" name="url" placeholder="https://..." size="40" />
				<button type="submit">Check stats</button>
			</form>
			{#if form?.statsError}
				<p><strong>Failed:</strong> {form.statsError}</p>
			{:else if form?.statsChecked}
				<p>
					{form.statsChecked}:
					{#if form.stats}
						{form.stats.views} views · {form.stats.likes} likes
					{:else}
						no unified-socials match yet
					{/if}
				</p>
			{/if}
		</section>

		<section>
			<h2>Reject a video</h2>
			<p>
				Paste any of its platform links. The streak day is undone the same way as deleting it from the
				site, and it shows up under deleted videos, where it can be restored. Restoring rewrites the
				reply with fresh stats, but the DM stays sent.
			</p>
			<form method="POST" action="?/rejectVideo" onsubmit={confirmReject}>
				<input type="text" name="url" placeholder="https://..." size="40" required />
				<br />
				<textarea name="reason" rows="3" cols="60" placeholder="Why it was rejected" required></textarea>
				<br />
				<button type="submit">Reject</button>
			</form>
			{#if form?.rejectError}
				<p><strong>Failed:</strong> {form.rejectError}</p>
			{:else if form?.rejected}
				<p>Rejected {form.rejected}: {rejectImpactText[form.rejectImpact]}.</p>
			{/if}
		</section>

		<section>
			<h2>Participants</h2>
			<table>
				<thead>
					<tr>
						<th>Name</th>
						<th>Slack</th>
						<th>Status</th>
						<th>HCA verification</th>
						<th>Streak</th>
						<th>Freezes</th>
						<th>Days</th>
						<th>Videos</th>
						<th>Views</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{#each data.participants as p}
						<tr>
							<td><a href="/user/{p.slackId}">{p.name}</a></td>
							<td>{p.slackId}</td>
							<td>{p.status}</td>
							<td>{p.verificationStatus || 'none'}</td>
							<td>{p.currentStreak}</td>
							<td>{p.streakFreezes}</td>
							<td>{p.daysCompleted}</td>
							<td>{p.videosPosted}</td>
							<td>{p.totalViews}</td>
							<td>
								{#if !p.verified}
									<form class="inline" method="POST" action="?/forceVerify">
										<input type="hidden" name="id" value={p.id} />
										<button type="submit">Force verify</button>
									</form>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>

		<section>
			<h2>Prize shipping</h2>
			<p>
				From the <a href="/end">/end</a> and old /form submissions. Prizes come from each participant's
				<code>last_milestone</code> and accepted days; shipped ones from <code>shipped_prizes</code>, which you can
				also edit in Airtable.
			</p>
			{#if form?.shipped}
				<p>Marked {form.shipped} as shipped.</p>
			{/if}
			{#if data.shippingMissing}
				<p><strong>No shipping table yet.</strong> Run <code>npm run setup:airtable</code>.</p>
			{:else if data.shipping.length === 0}
				<p>No addresses submitted yet.</p>
			{:else}
				<p>
					{data.shipping.filter((s) => s.toShip.length).length} of {data.shipping.length} need something
					shipped.
				</p>
				<table>
					<thead>
						<tr>
							<th>Name</th>
							<th>Slack</th>
							<th>Email</th>
							<th>Address</th>
							<th>Birthday</th>
							<th>Shirt</th>
							<th>Unlocked</th>
							<th>Stars</th>
							<th>Shipped</th>
							<th>To ship</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{#each data.shipping as s}
							<tr>
								<td>{s.name}</td>
								<td>
									<a href="/user/{s.slackId}">{s.slackUsername || s.slackId}</a>
								</td>
								<td>{s.email}</td>
								<td>
									{#each s.address as line}<div>{line}</div>{/each}
								</td>
								<td>{s.birthday}</td>
								<td>{s.shirtSize || (s.eligible.includes(SHIRT_PRIZE) ? 'missing' : '')}</td>
								<td>{s.eligible.join(', ') || 'none'}</td>
								<td>{s.stars}</td>
								<td>{s.shipped.join(', ') || 'none'}</td>
								<td><strong>{s.toShip.join(', ')}</strong></td>
								<td>
									{#if s.toShip.length}
										<form class="inline" method="POST" action="?/markShipped" onsubmit={confirmShipped}>
											<input type="hidden" name="id" value={s.id} />
											<button type="submit">Mark shipped</button>
										</form>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
			{#if data.awaitingAddress.length}
				<h3>Unlocked a prize, no address yet</h3>
				<ul>
					{#each data.awaitingAddress as p}
						<li><a href="/user/{p.slackId}">{p.name}</a>: {p.prizes.join(', ')}</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section>
			<h2>No Hack Club mention</h2>
			<p>
				Live videos unified-socials has coded with no Hack Club content (<code>hc_share</code> of 0),
				refreshed by the views job. Videos it hasn't coded yet aren't listed. Participants never see this.
			</p>
			{#if data.noHcMention.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Slack</th>
							<th>Video</th>
							<th>Platform</th>
							<th>Day</th>
							<th>Views</th>
						</tr>
					</thead>
					<tbody>
						{#each data.noHcMention as v}
							<tr>
								<td><a href="/user/{v.slackId}">{v.slackId}</a></td>
								<td><a href={v.url} target="_blank" rel="noopener">{v.url}</a></td>
								<td>{v.platform}</td>
								<td>{v.day}</td>
								<td>{v.views}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Waiting on data</h2>
			<p>
				Counted or rejected automatically once its age and length are known. After 6 hours the bot
				asks for a manual review: check the video, then count it here or reject it above.
			</p>
			{#if data.pending.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Slack</th>
							<th>Video</th>
							<th>Platform</th>
							<th>Day</th>
							<th>Posted</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{#each data.pending as v}
							<tr>
								<td><a href="/user/{v.slackId}">{v.slackId}</a></td>
								<td><a href={v.url} target="_blank" rel="noopener">{v.url}</a></td>
								<td>{v.platform}</td>
								<td>{v.day}</td>
								<td>{v.postedAt}</td>
								<td>
									{#if v.needsReview}
										<form class="inline" method="POST" action="?/approvePending">
											<input type="hidden" name="id" value={v.id} />
											<button type="submit">Count it</button>
										</form>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Too short or too old</h2>
			<p>
				Under 15 seconds, or published more than a day before it was submitted. Only posts from
				before submit-time checks covered every platform should show up here.
			</p>
			{#if data.brokenRules.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Slack</th>
							<th>Video</th>
							<th>Platform</th>
							<th>Day</th>
							<th>Counted</th>
							<th>Why</th>
						</tr>
					</thead>
					<tbody>
						{#each data.brokenRules as v}
							<tr>
								<td><a href="/user/{v.slackId}">{v.slackId}</a></td>
								<td><a href={v.url} target="_blank" rel="noopener">{v.url}</a></td>
								<td>{v.platform}</td>
								<td>{v.day}</td>
								<td>{v.counted ? 'yes' : 'no'}</td>
								<td>{v.reasons.join(', ')}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Removed, private or unlisted</h2>
			<p>
				Checked against each platform's public page every 6 hours by the views job. Removed means
				deleted or private. Unlisted is YouTube only, read from the Data API. Instagram hides
				posts from scrapers at times, so double-check those before acting.
			</p>
			{#if data.unavailable.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Slack</th>
							<th>Video</th>
							<th>Platform</th>
							<th>Day</th>
							<th>Status</th>
							<th>Checked</th>
						</tr>
					</thead>
					<tbody>
						{#each data.unavailable as v}
							<tr>
								<td><a href="/user/{v.slackId}">{v.slackId}</a></td>
								<td><a href={v.url} target="_blank" rel="noopener">{v.url}</a></td>
								<td>{v.platform}</td>
								<td>{v.day}</td>
								<td>{v.availability}</td>
								<td>{v.checkedAt ? new Date(v.checkedAt).toLocaleString() : ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Under 5 likes after 24 hours</h2>
			<p>Likes are combined across a video's platforms, counted from when it was submitted.</p>
			{#if data.lowLikes.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Slack</th>
							<th>Video</th>
							<th>Day</th>
							<th>Likes</th>
							<th>Views</th>
						</tr>
					</thead>
					<tbody>
						{#each data.lowLikes as v}
							<tr>
								<td><a href="/user/{v.slackId}">{v.slackId}</a></td>
								<td>
									{#each v.urls as url}<div><a href={url} target="_blank" rel="noopener">{url}</a></div>{/each}
								</td>
								<td>{v.day}</td>
								<td>{v.likes}</td>
								<td>{v.views}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Possible repeats</h2>
			<p>
				A video submitted again on a later day under a new link, usually re-uploaded to another
				platform. Matched on an identical caption (and length, when known), or the same length (within 1.5s) plus overlapping
				unified-socials screenplays, which also catches roughly 1 in 50 different videos, so check
				both links. Dismissing stops the pair being flagged again. Delete a confirmed repeat from
				Airtable or ask the participant to.
			</p>
			{#if form?.dismissed}
				<p>Dismissed {form.dismissed}.</p>
			{/if}
			{#if data.repeats.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Slack</th>
							<th>Video</th>
							<th>Day</th>
							<th>Counted</th>
							<th>Same as</th>
							<th>Why</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{#each data.repeats as r}
							<tr>
								<td><a href="/user/{r.slackId}">{r.slackId}</a></td>
								<td><a href={r.url} target="_blank" rel="noopener">{r.url}</a></td>
								<td>{r.day}</td>
								<td>{r.counted ? 'yes' : 'no'}</td>
								<td><a href={r.repeatOf} target="_blank" rel="noopener">{r.repeatOf}</a></td>
								<td>{r.reason}</td>
								<td>
									<form class="inline" method="POST" action="?/dismissRepeat">
										<input type="hidden" name="id" value={r.id} />
										<button type="submit">Dismiss</button>
									</form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Deleted videos</h2>
			<p>
				Deleted by participants from their profile. Rows stay in Airtable with
				<code>deleted_at</code> set. Restoring doesn't re-post the bot's deleted Slack reply.
			</p>
			{#if form?.restored}
				<p>Restored {form.restored}.</p>
			{/if}
			{#if data.deletedVideos.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Deleted</th>
							<th>Slack</th>
							<th>Video</th>
							<th>Day</th>
							<th>Counted</th>
							<th>Reposted</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{#each data.deletedVideos as v}
							<tr>
								<td>{new Date(v.at).toLocaleString()}</td>
								<td><a href="/user/{v.slackId}">{v.slackId}</a></td>
								<td><a href={v.url} target="_blank" rel="noopener">{v.url}</a></td>
								<td>{v.day}</td>
								<td>{v.counted ? 'yes' : 'no'}</td>
								<td>{v.reposted ? 'yes' : 'no'}</td>
								<td>
									<form class="inline" method="POST" action="?/restoreVideo" onsubmit={confirmRestore}>
										<input type="hidden" name="id" value={v.id} />
										<button type="submit">Restore</button>
									</form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section>
			<h2>Deleted Slack messages</h2>
			<p>Submissions whose original Slack message the participant deleted themselves.</p>
			{#if data.deletedMessages.length === 0}
				<p>None.</p>
			{:else}
				<table>
					<thead>
						<tr>
							<th>Deleted</th>
							<th>Slack</th>
							<th>Video</th>
							<th>Day</th>
							<th>Counted</th>
							<th>Video deleted</th>
						</tr>
					</thead>
					<tbody>
						{#each data.deletedMessages as m}
							<tr>
								<td>{new Date(m.at).toLocaleString()}</td>
								<td><a href="/user/{m.slackId}">{m.slackId}</a></td>
								<td><a href={m.url} target="_blank" rel="noopener">{m.url}</a></td>
								<td>{m.day}</td>
								<td>{m.counted ? 'yes' : 'no'}</td>
								<td>{m.deleted ? 'yes' : 'no'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		{#if data.canNuke}
			<section>
				<h2>Danger zone</h2>
				<p>Deletes every row in every dev Airtable table, shipping included. Dev only, and there is no undo.</p>
				{#if form?.nuked}
					<p>Deleted {form.deleted} rows.</p>
				{/if}
				<form method="POST" action="?/nukeAllData" onsubmit={confirmNuke}>
					<button type="submit">⚠️ Nuke all data</button>
				</form>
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
	h2 {
		font-family: var(--font-hand);
		font-weight: 700;
	}

	h3 {
		font-family: var(--font-hand);
		margin: 20px 0 8px;
	}

	h1 {
		font-size: 2.2rem;
		margin: 0 0 16px;
	}

	h2 {
		font-size: 1.4rem;
		margin: 0 0 14px;
	}

	p,
	li {
		line-height: 1.5;
		color: var(--ink-soft);
	}

	strong {
		color: var(--ink);
	}

	a {
		color: var(--accent);
		font-weight: 600;
	}

	section {
		background: var(--paper), var(--pencil);
		border: 3px solid transparent;
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		box-shadow: 4px 5px 0 var(--shadow);
		padding: 20px 24px;
		margin-top: 28px;
		overflow-x: auto;
	}

	.inline {
		display: inline;
	}

	button {
		font: inherit;
		font-weight: 700;
		font-size: 0.9rem;
		color: var(--bg);
		background: var(--ink);
		border: 2px solid var(--ink);
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		padding: 5px 14px 11px;
		margin: 4px 6px 4px 0;
		cursor: var(--cursor-pointer);
		box-shadow: inset 0 -5px 0 var(--accent);
		transform: rotate(-1deg);
		transition:
			transform 0.15s ease,
			padding 0.15s ease,
			box-shadow 0.15s ease,
			filter 0.15s ease;
	}

	button:hover {
		filter: brightness(1.08);
	}

	button:active {
		padding: 8px 14px;
		box-shadow: none;
		transform: none;
	}

	input[type='text'] {
		font: inherit;
		padding: 8px 12px;
		border: 3px solid transparent;
		border-radius: 10px;
		background: var(--paper), var(--pencil);
		color: var(--ink);
		max-width: 100%;
	}

	input[type='text']:focus-visible {
		outline: 3px solid var(--accent);
		outline-offset: 1px;
	}

	pre {
		background: var(--bg);
		border: 1px dashed var(--line);
		border-radius: 8px;
		padding: 10px 12px;
		white-space: pre-wrap;
		word-break: break-all;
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
		border-image: url('/pencil.svg') 40 / 0 0 2px / 0 repeat;
	}

	td {
		padding: 6px 8px;
		border-top: 1px dashed var(--line);
		font-variant-numeric: tabular-nums;
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.filter {
		color: var(--ink);
		background: transparent;
		box-shadow: none;
		border: 2px solid var(--line);
		padding: 3px 12px;
		margin: 0;
		transform: none;
	}

	.filter.active {
		color: var(--accent-ink);
		background: var(--accent);
		border-color: var(--accent);
	}

	.responses {
		display: flex;
		flex-direction: column;
		gap: 12px;
		max-height: 40rem;
		overflow-y: auto;
	}

	.response {
		padding: 12px 14px;
		border: 2px solid var(--line);
		border-radius: 12px 6px 10px 6px/6px 12px 6px 10px;
		background: var(--bg-2);
	}

	.response header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.response .who {
		flex: 1 1 auto;
		color: var(--ink-soft);
	}

	.response .when {
		font-size: 0.8rem;
		color: var(--ink-soft);
	}

	.score {
		display: grid;
		place-items: center;
		width: 2.2rem;
		height: 2.2rem;
		font-family: var(--font-hand);
		font-weight: 700;
		font-size: 1.2rem;
		border-radius: 8px;
		border: 2px solid var(--ink);
	}

	.score.promoters {
		background: #d8efd5;
	}

	.score.passives {
		background: #ffe9a8;
	}

	.score.detractors {
		background: #f9d6d2;
	}

	.response dl {
		margin: 10px 0 0;
		display: grid;
		grid-template-columns: 10rem 1fr;
		gap: 6px 12px;
	}

	.response dt {
		font-weight: 700;
		font-size: 0.85rem;
	}

	.response dd {
		margin: 0;
		white-space: pre-wrap;
		color: var(--ink);
	}

	@media (max-width: 640px) {
		.response dl {
			grid-template-columns: 1fr;
		}
	}

	td button {
		margin: 0;
		padding: 2px 10px 8px;
		font-size: 0.8rem;
	}

	td button:active {
		padding: 5px 10px;
	}
</style>
