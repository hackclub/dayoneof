import { json } from '@sveltejs/kit';
import { isCronAuthorized } from '$lib/server/cron.js';
import { runRemind, runNudge } from '$lib/server/jobs.js';
import { runEndFormDms, runEndFormNudge } from '$lib/server/shipping.js';

export async function GET({ request }) {
	if (!isCronAuthorized(request)) {
		return json({ error: 'unauthorized' }, { status: 401 });
	}

	const result = await runRemind();
	const nudge = await runNudge();
	const endForm = await runEndFormDms();
	const endFormNudge = await runEndFormNudge();
	return json({ ok: true, ...result, ...nudge, ...endForm, ...endFormNudge });
}
