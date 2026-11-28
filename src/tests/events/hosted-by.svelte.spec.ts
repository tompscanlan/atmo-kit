import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { UserRound, Users } from '@sketchyicons/svelte';
import Icon from '../../lib/components/Icon.svelte';
import EventHostedBy from '../../lib/events/event-view/EventHostedBy.svelte';
import type { HostProfile } from '../../lib/events/contrail.js';
import './theme.css';

const did = 'did:plc:hosthosthosthosthosthost';

async function iconMarkup(img: typeof Users) {
	const { container } = await render(Icon, { img });
	return container.querySelector('svg')!.innerHTML;
}

async function hostAvatar(hostProfile: HostProfile) {
	await render(EventHostedBy, { hostProfile, hostUrl: '/host', did });
	const name = hostProfile.displayName!;
	return page.getByRole('img', { name, exact: true }).element().querySelector('svg')!.innerHTML;
}

describe('EventHostedBy', () => {
	it('shows a person icon for a host without a picture', async () => {
		const person = await iconMarkup(UserRound);
		expect(await hostAvatar({ did, displayName: 'Mika' })).toBe(person);
	});

	it('shows a group icon for a group host without a picture', async () => {
		const group = await iconMarkup(Users);
		expect(await hostAvatar({ did, displayName: 'Walking Club', kind: 'group' })).toBe(group);
	});
});
