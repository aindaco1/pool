import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const source = readFileSync('assets/js/pledge-result.js', 'utf8');

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/pledge-success/?orderId=pool-intent-result-test');
  document.body.innerHTML = '<section data-pledge-confirmation data-worker-base="https://worker.test"><span class="pledge-confirmation-spinner" aria-hidden="true" hidden></span><h1 data-delayed="Confirmation is taking longer">Confirming your pledge…</h1><p data-pledge-confirmation-message data-continuing="Still checking automatically" data-checking="Checking automatically" data-waiting="Check again"></p><div data-pledge-confirmation-help hidden><p data-pledge-confirmation-reference></p><button data-pledge-confirmation-retry>Check status</button></div></section><div data-pledge-confirmed hidden>Saved</div>';
});

describe('pledge result persistence boundary', () => {
  it('keeps success hidden while persistence is pending and allows a same-order retry', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ orderId: 'pool-intent-result-test', persisted: true })));
    vi.stubGlobal('fetch', fetchMock);
    window.eval(source);
    const spinner = document.querySelector('.pledge-confirmation-spinner') as HTMLElement;
    expect(spinner.hidden).toBe(false);
    await vi.waitFor(() => expect((document.querySelector('button') as HTMLButtonElement).disabled).toBe(false));
    expect(spinner.hidden).toBe(true);
    expect((document.querySelector('[data-pledge-confirmed]') as HTMLElement).hidden).toBe(true);
    expect((document.querySelector('[data-pledge-confirmation-help]') as HTMLElement).hidden).toBe(false);
    expect(document.querySelector('h1')?.textContent).toBe('Confirmation is taking longer');
    expect(document.querySelector('[data-pledge-confirmation-message]')?.textContent).toBe('Check again');
    (document.querySelector('button') as HTMLButtonElement).click();
    expect(spinner.hidden).toBe(false);
    expect(document.querySelector('h1')?.textContent).toBe('Confirming your pledge…');
    await vi.waitFor(() => expect((document.querySelector('[data-pledge-confirmed]') as HTMLElement).hidden).toBe(false));
    expect(spinner.hidden).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(fetchMock.mock.calls[1][0]);
  });

  it('shows the delay at 20 seconds while checking, then accepts a saved receipt immediately', async () => {
    vi.useFakeTimers();
    try {
      const receipt = Promise.withResolvers<Response>();
      const pending = () => new Promise<Response>(resolve => {
        setTimeout(() => resolve(new Response('{}')), 7000);
      });
      const fetchMock = vi.fn().mockImplementationOnce(pending).mockImplementationOnce(pending)
        .mockReturnValueOnce(receipt.promise);
      vi.stubGlobal('fetch', fetchMock);
      window.eval(source);
      const title = document.querySelector('h1')!;
      const message = document.querySelector('[data-pledge-confirmation-message]')!;
      const help = document.querySelector<HTMLElement>('[data-pledge-confirmation-help]')!;
      const retry = document.querySelector('button')!;

      await vi.advanceTimersByTimeAsync(19_999);
      expect(title.textContent).toBe('Confirming your pledge…');
      expect(message.textContent).toBe('Checking automatically');
      await vi.advanceTimersByTimeAsync(1);
      expect(title.textContent).toBe('Confirmation is taking longer');
      expect(message.textContent).toBe('Still checking automatically');
      expect(help.hidden).toBe(true);
      expect(retry.disabled).toBe(true);

      receipt.resolve(new Response(JSON.stringify({ orderId: 'pool-intent-result-test', persisted: true })));
      await vi.advanceTimersByTimeAsync(0);
      expect(document.querySelector<HTMLElement>('[data-pledge-confirmed]')!.hidden).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('invalidates old and versioned add-on inventory after a confirmed pledge', async () => {
    for (const key of ['pool_add_on_inventory', 'pool_add_on_inventory:v2', 'pool_stats_demo', 'pool_inventory_demo', 'campaign-draft']) {
      localStorage.setItem(key, 'saved');
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ orderId: 'pool-intent-result-test', persisted: true }))));
    window.eval(source);
    await vi.waitFor(() => expect((document.querySelector('[data-pledge-confirmed]') as HTMLElement).hidden).toBe(false));
    for (const key of ['pool_add_on_inventory', 'pool_add_on_inventory:v2', 'pool_stats_demo', 'pool_inventory_demo']) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('campaign-draft')).toBe('saved');
  });

  it('recovers a Stripe redirect using its existing session and removes the session from the URL', async () => {
    window.history.replaceState(null, '', '/pledge-success/?orderId=pool-intent-result-test&session_id=cs_test_return');
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ orderId: 'pool-intent-result-test', persisted: true })));
    vi.stubGlobal('fetch', fetchMock);
    window.eval(source);
    await vi.waitFor(() => expect((document.querySelector('[data-pledge-confirmed]') as HTMLElement).hidden).toBe(false));
    expect(window.location.search).not.toContain('session_id');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/checkout-intent\/complete$/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ orderId: 'pool-intent-result-test', sessionId: 'cs_test_return' });
  });
});
