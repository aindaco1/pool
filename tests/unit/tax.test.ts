import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getTaxProvider, normalizeTaxDestination, quoteTax } from '../../worker/src/tax.js';

describe('tax engine scaffold', () => {
  beforeEach(() => vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-27T12:00:00Z')));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('defaults to the flat provider when unset', () => {
    expect(getTaxProvider({})).toBe('flat');
    expect(getTaxProvider({ TAX_PROVIDER: 'weird' })).toBe('flat');
    expect(getTaxProvider({ TAX_PROVIDER: 'external' })).toBe('zip_tax');
  });

  it('quotes flat tax using the configured sales tax rate', async () => {
    const quote = await quoteTax({ SALES_TAX_RATE: '0.05' }, {
      subtotalCents: 2000,
      shippingCents: 300,
      destination: {
        country: 'US',
        postalCode: '80205'
      }
    });

    expect(quote).toMatchObject({
      provider: 'flat',
      taxCents: 100,
      effectiveRate: 0.05,
      taxableSubtotalCents: 2000,
      taxableShippingCents: 0,
      shippingTaxed: false,
      shippingCents: 300,
      destination: {
        country: 'US',
        postalCode: '80205'
      }
    });
  });

  it('quotes offline rules for international VAT', async () => {
    const quote = await quoteTax({ TAX_PROVIDER: 'offline_rules', TAX_ORIGIN_COUNTRY: 'US' }, {
      subtotalCents: 2000,
      destination: {
        country: 'DE',
        postalCode: '10115'
      }
    });

    expect(quote).toMatchObject({
      provider: 'offline_rules',
      source: 'offline_rules',
      taxCents: 380,
      effectiveRate: 0.19,
      destination: {
        country: 'DE',
        postalCode: '10115'
      }
    });
  });

  it('quotes zip-tax lookups with shipping taxability', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      metadata: {
        version: 'v60',
        response: {
          code: 100,
          message: 'Successful API Request.'
        }
      },
      shipping: {
        taxable: 'Y',
        description: 'Freight taxable'
      },
      taxSummaries: [
        {
          taxType: 'SALES_TAX',
          rate: 0.0875,
          displayRates: [
            { name: 'State', rate: 0.04 },
            { name: 'County', rate: 0.0175 },
            { name: 'City', rate: 0.03 }
          ]
        }
      ],
      addressDetail: {
        normalizedAddress: '123 Main St, Denver, CO 80205-1234, United States',
        incorporated: 'true',
        address: {
          countryCode: 'US',
          stateCode: 'CO',
          county: 'Denver',
          city: 'Denver',
          postalCode: '80205-1234'
        }
      }
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })) as typeof fetch);

    const quote = await quoteTax({
      TAX_PROVIDER: 'zip_tax',
      ZIP_TAX_API_KEY: 'zip_tax_test_key'
    }, {
      subtotalCents: 2000,
      shippingCents: 300,
      destination: {
        country: 'US',
        state: 'CO',
        postalCode: '80205'
      }
    });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('https://api.zip-tax.com/request/v60?address='),
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-API-KEY': 'zip_tax_test_key'
        })
      })
    );
    expect(quote).toMatchObject({
      provider: 'zip_tax',
      source: 'zip_tax_v60',
      effectiveRate: 0.0875,
      shippingTaxed: true,
      taxableShippingCents: 300,
      taxCents: 201,
      jurisdiction: {
        state: 'CO',
        county: 'Denver',
        city: 'Denver'
      }
    });
  });

  it('quotes vendored New Mexico GRT starter data by city and postal code', async () => {
    const quote = await quoteTax({
      TAX_PROVIDER: 'nm_grt',
      SALES_TAX_RATE: '0.05'
    }, {
      subtotalCents: 2000,
      destination: {
        country: 'US',
        state: 'NM',
        city: 'Santa Fe',
        postalCode: '87501'
      }
    });

    expect(quote).toMatchObject({
      provider: 'nm_grt',
      source: 'nm_grt_starter_dataset',
      taxCents: 164,
      effectiveRate: 0.081875,
      locationCode: '01-123',
      jurisdiction: {
        state: 'NM',
        city: 'Santa Fe',
        locationCode: '01-123'
      }
    });
  });

  it('uses the free New Mexico API when a full street address is available', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      results: [
        {
          success: true,
          tax_rate: '8.6875',
          location_code: '17-215',
          source: 'Intuit',
          county: 'Rio Arriba'
        }
      ]
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })) as typeof fetch);

    const quote = await quoteTax({
      TAX_PROVIDER: 'nm_grt',
      NM_GRT_API_BASE: 'https://grt.edacnm.org'
    }, {
      subtotalCents: 2000,
      destination: {
        country: 'US',
        state: 'NM',
        city: 'Española',
        postalCode: '87532',
        line1: '123 Main St'
      }
    });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('https://grt.edacnm.org/api/by_address?'),
      expect.objectContaining({
        method: 'GET'
      })
    );
    expect(quote).toMatchObject({
      provider: 'nm_grt',
      source: 'nm_grt_api_intuit',
      effectiveRate: 0.086875,
      taxCents: 174,
      locationCode: '17-215'
    });
  });

  it('quotes Corrales tax in a Worker-compatible fetch runtime instead of using the flat fallback', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_input, init) => {
      if (!['follow', 'manual'].includes(init?.redirect)) {
        throw new TypeError('Cloudflare fetch only supports follow or manual redirects');
      }
      return new Response(JSON.stringify({ results: [{
        success: true, tax_rate: '7.5625', location_code: '29-504', source: 'Intuit'
      }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch);

    const quote = await quoteTax({ TAX_PROVIDER: 'nm_grt', SALES_TAX_RATE: '0.07625' }, {
      subtotalCents: 15600,
      shippingCents: 517,
      destination: { country: 'US', state: 'NM', city: 'Corrales', postalCode: '87048', line1: '123 Main St' }
    });
    expect(quote).toMatchObject({ source: 'nm_grt_api_intuit', taxCents: 1180,
      effectiveRate: 0.075625, locationCode: '29-504' });
  });

  it('normalizes the minimal billing destination shape', () => {
    expect(normalizeTaxDestination({
      country: 'us',
      postal_code: '80205',
      state: 'co'
    })).toMatchObject({
      valid: true,
      destination: {
        country: 'US',
        postalCode: '80205',
        state: 'CO'
      }
    });
  });

  it('rejects incomplete billing destinations', () => {
    expect(normalizeTaxDestination({ country: 'US' })).toMatchObject({
      valid: false,
      error: 'Billing postal code is required'
    });
  });
});


describe('shared local-tax adapter in Pool', () => {
  it('resolves an edited ZIP independently of old state, flags fallback and refuses conflicts', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-27T12:00:00Z'));
    try {
      const env = { TAX_PROVIDER: 'offline_rules', TAX_ORIGIN_COUNTRY: 'US' };
      const quote = await quoteTax(env, { subtotalCents: 2000, destination: { country: 'US', postalCode: '10467', state: 'NY' } });
      expect(quote).toMatchObject({ provider: 'open_us', estimated: true, coverage: 'zip_local', taxCents: 178, effectiveRate: 0.08875 });
      expect(quote.breakdown.reduce((sum, row) => sum + row.taxCents, 0)).toBe(quote.taxCents);
      expect(await quoteTax(env, { subtotalCents: 2000, destination: { country: 'US', postalCode: '80205', state: 'CO' } })).toMatchObject({ estimated: true, coverage: 'state_only' });
      expect(normalizeTaxDestination({ country: 'US', postalCode: '10467', state: 'NM' }).valid).toBe(false);
      expect(normalizeTaxDestination({ country: 'US', postalCode: '1046' }).valid).toBe(false);
    } finally { vi.restoreAllMocks(); }
  });
});

describe('reviewed Platform state editions', () => {
  afterEach(() => vi.restoreAllMocks());

  it('quotes the pinned state rate offline and falls back when that state expires', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-27T12:00Z'));
    const env = { TAX_PROVIDER: 'nm_grt', TAX_ORIGIN_COUNTRY: 'US' };
    const input = { subtotalCents: 10000, destination: { country: 'US', state: 'IL', postalCode: '60601' } };
    const quote = await quoteTax(env, input);
    expect(quote).toMatchObject({
      provider: 'open_us', source: 'state_agency_zip_snapshot', coverage: 'zip_local',
      estimated: true, taxCents: 1050, dataVersion: expect.stringMatching(/^state-IL:[a-f0-9]{64}$/),
      sourceUpdatedAt: '2026-11-25T16:56:40Z'
    });
    const florida = { ...input, destination: { country: 'US', state: 'FL', postalCode: '33101' } };
    expect(await quoteTax(env, florida)).toMatchObject({ estimated: true, coverage: 'state_only' });
    clock.mockReturnValue(Date.parse('2027-01-01T12:00Z'));
    expect(await quoteTax(env, florida)).toMatchObject({ source: 'state_agency_zip_snapshot', taxCents: 700 });
    clock.mockReturnValue(Date.parse('2027-02-24T00:00Z'));
    expect(await quoteTax(env, input)).toMatchObject({ estimated: true, coverage: 'state_only' });
  });

  it('uses reviewed whole-ZIP rates only in the applicable period and below local limits', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-28T12:00Z'));
    const env = { TAX_PROVIDER: 'nm_grt', TAX_ORIGIN_COUNTRY: 'US' };
    const quote = (state: string, postalCode: string, subtotalCents = 10000) =>
      quoteTax(env, { subtotalCents, destination: { country: 'US', state, postalCode } });
    const fallback = { estimated: true, coverage: 'state_only' };
    expect(await quote('VA', '22314')).toMatchObject({ taxCents: 600, coverage: 'zip_local' });
    expect(await quote('VA', '23185')).toMatchObject(fallback);
    // The existing sales-tax policy sets charge.direct=false for Alaska.
    // A verified borough rate must not override that collection decision.
    expect(await quote('AK', '99801')).toMatchObject({
      taxCents: 0, effectiveRate: 0, coverage: 'zip_local', source: 'state_agency_zip_snapshot',
      dataVersion: expect.stringMatching(/^state-AK:[a-f0-9]{64}$/)
    });
    expect(await quote('AK', '99801', 50001)).toMatchObject(fallback);
    expect(await quote('WA', '98101')).toMatchObject(fallback);
    clock.mockReturnValue(Date.parse('2027-01-01T12:00Z'));
    expect(await quote('WA', '98101-1234')).toMatchObject({
      estimated: true, taxCents: 1066, coverage: 'zip_local', source: 'state_agency_zip_snapshot',
      dataVersion: expect.stringMatching(/^state-WA:[a-f0-9]{64}$/)
    });
    expect(await quote('WA', '98001')).toMatchObject(fallback);
    expect(await quote('WY', '82930')).toMatchObject(fallback);
    expect(await quote('TN', '37406')).toMatchObject({ taxCents: 925, coverage: 'zip_local' });
    expect(await quote('TN', '37406', 30001)).toMatchObject(fallback);
    clock.mockReturnValue(Date.parse('2027-02-23T00:00Z'));
    expect(await quote('WA', '98101')).toMatchObject(fallback);
  });
});
