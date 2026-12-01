import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Visibility } from '../../lib/events/editor/types.js';
import { createAdapter, event, viewer } from './fixtures.js';
import VisibilityFixture from './VisibilityFixture.svelte';
import './theme.css';

const choice = (name: string) => page.getByRole('radio', { name, exact: true });
const chosen = () => page.getByRole('status', { name: 'Chosen visibility' });

async function publishedPreferences(adapter: ReturnType<typeof createAdapter>) {
	await page.getByRole('button', { name: 'Publish Event', exact: true }).click();
	await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
	const [{ record }] = adapter.putRecord.mock.calls[0];
	return record.preferences as { showInDiscovery?: boolean } | undefined;
}

describe('the editor visibility switch', () => {
	it('offers Public and Unlisted by default', async () => {
		render(VisibilityFixture, { adapter: createAdapter(), viewer });
		await expect.element(choice('Public')).toBeVisible();
		await expect.element(choice('Unlisted')).toBeVisible();
		expect(choice('Private').elements()).toHaveLength(0);
	});

	it('offers Private when the page lists it, and the bound value follows the pick', async () => {
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: ['public', 'unlisted', 'private']
		});
		await choice('Private').click();
		await expect.element(chosen()).toHaveTextContent('private');
		await expect.element(page.getByText('Only people you invite can see it.')).toBeVisible();
		await choice('Unlisted').click();
		await expect.element(chosen()).toHaveTextContent('unlisted');
	});

	it("keeps the kit's words for every choice the page doesn't word itself", async () => {
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: [
				'public',
				{ value: 'unlisted', description: 'Only people with the link can find it.' },
				{ value: 'private' }
			]
		});
		await expect
			.element(page.getByText('Anyone can view and it appears in discovery.'))
			.toBeVisible();
		await choice('Unlisted').click();
		await expect.element(page.getByText('Only people with the link can find it.')).toBeVisible();
		await choice('Private').click();
		await expect.element(page.getByText('Only people you invite can see it.')).toBeVisible();
	});

	it('names a choice and its line the way the page words them, and saves it as before', async () => {
		const adapter = createAdapter();
		render(VisibilityFixture, {
			adapter,
			viewer,
			visibilityOptions: [
				'public',
				'unlisted',
				{
					value: 'private',
					label: 'Members only',
					description: "Only the group's members can see it."
				}
			]
		});
		await choice('Members only').click();
		await expect.element(chosen()).toHaveTextContent('private');
		await expect.element(page.getByText("Only the group's members can see it.")).toBeVisible();
		expect(choice('Private').elements()).toHaveLength(0);
		expect(page.getByText('Only people you invite can see it.').elements()).toHaveLength(0);
		expect(await publishedPreferences(adapter)).toEqual({ showInDiscovery: false });
	});

	it("shows a choice the host can't pick, with the reason, and never picks it", async () => {
		const reason = 'Members-only events need an admin to give you the event writer role.';
		const confirmVisibility = vi.fn<(next: Visibility) => boolean>(() => true);
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: ['public', 'unlisted', { value: 'private', unavailable: reason }],
			confirmVisibility
		});
		await expect.element(choice('Private')).toBeDisabled();
		await expect.element(choice('Private')).toHaveAccessibleDescription(reason);
		await expect.element(page.getByText(reason)).toBeVisible();
		await choice('Private').click({ force: true });
		await choice('Unlisted').click();
		await expect.element(chosen()).toHaveTextContent('unlisted');
		expect(confirmVisibility.mock.calls.map(([next]) => next)).toEqual(['unlisted']);
	});

	it('shows a reason that two choices share once', async () => {
		const reason = "Your role in this group doesn't let you post public events.";
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibility: 'private',
			visibilityOptions: [
				{ value: 'public', unavailable: reason },
				{ value: 'unlisted', unavailable: reason },
				'private'
			]
		});
		await expect.element(choice('Public')).toHaveAccessibleDescription(reason);
		await expect.element(choice('Unlisted')).toHaveAccessibleDescription(reason);
		expect(page.getByText(reason).elements()).toHaveLength(1);
		await expect.element(choice('Private')).toHaveAttribute('aria-checked', 'true');
	});

	it("won't publish while the chosen visibility is one the host can't pick", async () => {
		const reason = "Your role in this group doesn't let you post public events.";
		const adapter = createAdapter();
		render(VisibilityFixture, {
			adapter,
			viewer,
			visibilityOptions: [{ value: 'public', unavailable: reason }, 'unlisted']
		});
		await page.getByRole('button', { name: 'Publish Event', exact: true }).click();
		await expect.element(page.getByText(reason, { exact: true }).last()).toBeVisible();
		expect(page.getByText(reason).elements()).toHaveLength(2);
		expect(adapter.putRecord).not.toHaveBeenCalled();
		await choice('Unlisted').click();
		expect(await publishedPreferences(adapter)).toEqual({ showInDiscovery: false });
	});

	it("doesn't pick a choice that became unavailable while the page was asking", async () => {
		let answer: (ok: boolean) => void = () => {};
		const confirmVisibility = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
		const props = {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: ['public', 'unlisted', 'private'] as const,
			confirmVisibility
		};
		const screen = render(VisibilityFixture, props);
		await choice('Private').click();
		await expect.poll(() => confirmVisibility.mock.calls.length).toBe(1);
		await screen.rerender({
			...props,
			visibilityOptions: ['public', 'unlisted', { value: 'private', unavailable: 'Not now.' }]
		});
		answer(true);
		await expect.element(choice('Private')).toBeDisabled();
		await expect.element(chosen()).toHaveTextContent('public');
	});

	it("keeps the kit's words for a blank label, line or reason", async () => {
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: [
				{ value: 'public', label: ' ', description: '  ', unavailable: ' \n ' },
				{ value: 'unlisted', label: '' }
			]
		});
		await expect.element(choice('Public')).toBeEnabled();
		await expect.element(choice('Public')).toHaveAttribute('aria-checked', 'true');
		await expect.element(choice('Unlisted')).toBeVisible();
		await expect
			.element(page.getByText('Anyone can view and it appears in discovery.'))
			.toBeVisible();
	});

	it('keeps the current choice when the page declines the change', async () => {
		const confirmVisibility = vi.fn<(next: Visibility) => boolean>(() => false);
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: ['public', 'unlisted', 'private'],
			confirmVisibility
		});
		await choice('Private').click();
		await expect.poll(() => confirmVisibility.mock.calls.length).toBe(1);
		expect(confirmVisibility).toHaveBeenCalledWith('private');
		await expect.element(chosen()).toHaveTextContent('public');
		await expect.element(choice('Public')).toHaveAttribute('aria-checked', 'true');
		await expect.element(choice('Private')).toHaveAttribute('aria-checked', 'false');
	});

	it('switches once the page accepts the change, however long it takes', async () => {
		let accept: (ok: boolean) => void = () => {};
		const confirmVisibility = vi.fn<(next: Visibility) => Promise<boolean>>(
			() => new Promise<boolean>((resolve) => (accept = resolve))
		);
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: ['public', 'unlisted', 'private'],
			confirmVisibility
		});
		await choice('Private').click();
		await expect.poll(() => confirmVisibility.mock.calls.length).toBe(1);
		await expect.element(chosen()).toHaveTextContent('public');
		accept(true);
		await expect.element(chosen()).toHaveTextContent('private');
		await expect.element(choice('Private')).toHaveAttribute('aria-checked', 'true');
	});

	it('asks before every change, and not when the host picks the current choice', async () => {
		const confirmVisibility = vi.fn<(next: Visibility) => boolean>(() => true);
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			visibilityOptions: ['public', 'unlisted', 'private'],
			confirmVisibility
		});
		await choice('Unlisted').click();
		await expect.element(chosen()).toHaveTextContent('unlisted');
		await choice('Public').click();
		await expect.element(chosen()).toHaveTextContent('public');
		await choice('Public').click();
		await expect.element(choice('Public')).toHaveAttribute('aria-checked', 'true');
		expect(confirmVisibility.mock.calls.map(([next]) => next)).toEqual(['unlisted', 'public']);
	});

	it('saves a private event as not in discovery', async () => {
		const adapter = createAdapter();
		render(VisibilityFixture, {
			adapter,
			viewer,
			visibilityOptions: ['public', 'unlisted', 'private']
		});
		await choice('Private').click();
		await expect.element(chosen()).toHaveTextContent('private');
		expect(await publishedPreferences(adapter)).toEqual({ showInDiscovery: false });
	});

	it('still saves a public event as in discovery', async () => {
		const adapter = createAdapter();
		render(VisibilityFixture, { adapter, viewer });
		expect(await publishedPreferences(adapter)).toEqual({ showInDiscovery: true });
	});

	it("sets the bound value from an existing event's record", async () => {
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			eventData: { ...event, preferences: { showInDiscovery: false } } as typeof event
		});
		await expect.element(chosen()).toHaveTextContent('unlisted');
		await expect.element(choice('Unlisted')).toHaveAttribute('aria-checked', 'true');
	});

	it('keeps Private for an existing event when the page sets it', async () => {
		render(VisibilityFixture, {
			adapter: createAdapter(),
			viewer,
			eventData: { ...event, preferences: { showInDiscovery: false } } as typeof event,
			visibilityOptions: ['public', 'unlisted', 'private'],
			visibility: 'private'
		});
		await expect.element(choice('Private')).toHaveAttribute('aria-checked', 'true');
		await expect.element(chosen()).toHaveTextContent('private');
		await expect.element(choice('Unlisted')).toHaveAttribute('aria-checked', 'false');
	});
});
