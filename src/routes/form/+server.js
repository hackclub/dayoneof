import { redirect } from '@sveltejs/kit';

// Prizes are claimed on /end once the program ends, so old links to the milestone form land there.
export function GET() {
	redirect(308, '/end');
}
