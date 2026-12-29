import { test, expect } from '@playwright/test';
import { cardStatementSettings } from '../../worker/src/card-statement.js';
import { expectNoAxeViolations } from './helpers/accessibility';
import fs from 'node:fs';
import path from 'node:path';
import { markdownToEditorHtml } from '../../shared/dust-wave-platform/packages/admin-shell/src/editor-codec.js';

const WORKER_BASE = 'http://127.0.0.1:8787';
const SITE_BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4000';
const JSON_HEADERS = {
  'content-type': 'application/json',
  'access-control-allow-origin': SITE_BASE,
  'access-control-allow-credentials': 'true'
};
const performanceBudgets = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'config', 'performance-budgets.json'), 'utf8'));
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

const campaignSummary = {
  slug: 'hand-relations',
  title: 'Hand Relations',
  state: 'live',
  effectiveState: 'live',
  goalAmount: 25000,
  pledgedAmount: 12000,
  pledgeCount: 3,
  percentFunded: 48
};

type AdminRole = 'super_admin' | 'campaign_user';

function withFieldHelp<T extends { label: string; help?: string }>(row: T): T {
  return {
    ...row,
    help: row.help || `Explains the ${row.label} field.`
  };
}

async function routeAdminWorker(page: any, options: { role?: AdminRole } = {}) {
  const role = options.role || 'super_admin';
  const calls: Record<string, any[]> = {
    authStart: [],
    authExchange: [],
    summary: [],
    supporters: [],
    reportPreview: [],
    reportCsv: [],
    reportSend: [],
    inventoryRead: [],
    inventoryWrite: [],
    analytics: [],
    planUsage: [],
    adminSessions: [],
    adminSessionRevoke: [],
    adminAudit: [],
    adminAuditCsv: [],
    settings: [],
    settingsPreview: [],
    settingsPublish: [],
    adminUsersSave: [],
    logoUpload: [],
    imageUpload: [],
    marketingReferrals: [],
    marketingDraft: [],
    abandonedHealth: [],
    abandonedSuppression: [],
    mediaLibrary: [],
    liveSnapshots: [],
    contentLoad: [],
    contentPreview: [],
    contentPublish: [],
    projectSave: [],
    projectPublish: [],
    previewPublish: []
  };
  const user = {
    email: role === 'super_admin' ? 'admin@example.com' : 'creator@example.com',
    role,
    campaignSlugs: role === 'super_admin' ? [] : ['hand-relations']
  };
  let marketingReferralRows = [{
    code: 'test',
    referrer: 'test',
    url: `${SITE_BASE}/campaigns/hand-relations/?utm_source=test&utm_medium=test&utm_campaign=hand-relations&utm_content=test&ref=test`,
    qrCode: {
      format: 'qr-code',
      url: `${SITE_BASE}/campaigns/hand-relations/?utm_source=test&utm_medium=test&utm_campaign=hand-relations&utm_content=test&ref=test`
    },
    createdAt: '2026-05-24T12:00:00.000Z'
  }];
  const revokedSessionIds = new Set<string>();
  let workingCampaign: any = { slug: 'hand-relations', title: 'Hand Relations', shortBlurb: 'Existing blurb.', longContent: [{ type: 'text', body: 'Existing body with **[Terms](/terms/)**.' }], baseRevision: 'live:e2e', hasWorkingCopy: false, hasUnpublishedChanges: false, isPublished: true };

  await page.route('https://i.ytimg.com/**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: tinyPng
    });
  });

  await page.route(`${WORKER_BASE}/admin/**`, async (route: any) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const body = url.pathname === '/admin/settings/video-upload'
      ? { ...Object.fromEntries(url.searchParams), contentType: request.headers()['content-type'], bytes: request.postDataBuffer()?.length }
      : request.postData() ? JSON.parse(request.postData() || '{}') : {};
    const fulfillJson = (payload: Record<string, any>, status = 200, extraHeaders: Record<string, string> = {}) => route.fulfill({
      status,
      headers: { ...JSON_HEADERS, ...extraHeaders },
      body: JSON.stringify(payload)
    });

    if (url.pathname === '/admin/session') {
      return fulfillJson({ error: 'Unauthorized' }, 401);
    }
    if (url.pathname === '/admin/auth/start') {
      calls.authStart.push(body);
      return fulfillJson({ success: true, sent: true, loginUrl: SITE_BASE + '/admin/?admin_login=test-token' });
    }
    if (url.pathname === '/admin/auth/exchange') {
      calls.authExchange.push(body);
      return fulfillJson({
        success: true,
        user,
        csrfToken: 'csrf-test-token',
        expiresAt: '2026-05-16T23:00:00.000Z'
      }, 200, {
        'set-cookie': 'pool_admin_session=session-test; Path=/admin; HttpOnly; SameSite=Lax'
      });
    }
    if (url.pathname === '/admin/dashboard/summary') {
      calls.summary.push({ method, receivedAt: Date.now() });
      return fulfillJson({
        user,
        totals: {
          campaignCount: 1,
          pledgedAmount: 12000,
          pledgeCount: 3
        },
        campaigns: [campaignSummary],
        writeBudget: { readOnly: true, kvWritesExpected: 0 }
      });
    }
    if (url.pathname === '/admin/sessions' && method === 'GET') {
      calls.adminSessions.push({ method });
      const active = [{
        id: 'session-current',
        email: 'admin@example.com',
        createdAt: '2026-05-16T21:00:00.000Z',
        expiresAt: '2026-05-16T23:00:00.000Z',
        current: true,
        active: true,
        networkId: 'network-current',
        client: { browser: 'Chrome', operatingSystem: 'macOS', device: 'Desktop' }
      }, {
        id: 'session-other',
        email: 'other-admin@example.com',
        createdAt: '2026-05-16T20:00:00.000Z',
        expiresAt: '2026-05-16T22:00:00.000Z',
        current: false,
        active: true,
        networkId: 'network-other',
        client: { browser: 'Safari', operatingSystem: 'iOS', device: 'Mobile' }
      }].filter((session) => !revokedSessionIds.has(session.id));
      return fulfillJson({
        active,
        recent: active.concat([{
          id: 'session-expired',
          email: 'admin@example.com',
          createdAt: '2026-05-14T18:00:00.000Z',
          expiresAt: '2026-05-14T20:00:00.000Z',
          active: false,
          networkId: 'network-prior',
          client: { browser: 'Firefox', operatingSystem: 'Linux', device: 'Desktop' }
        }]),
        retentionDays: 30,
        privacy: {
          storesFullIp: false,
          storesFullUserAgent: false,
          storesPreciseLocation: false,
          networkIdentifier: 'keyed fingerprint'
        }
      });
    }
    if (url.pathname === '/admin/sessions/revoke' && method === 'POST') {
      calls.adminSessionRevoke.push({
        body,
        csrf: request.headers()['x-pool-admin-csrf']
      });
      revokedSessionIds.add(body.id);
      return fulfillJson({ success: true, revoked: { id: body.id, email: 'other-admin@example.com' } });
    }
    if (url.pathname === '/admin/audit.csv') {
      calls.adminAuditCsv.push(Object.fromEntries(url.searchParams.entries()));
      return route.fulfill({
        status: 200,
        headers: {
          ...JSON_HEADERS,
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="pool-admin-audit-2026-05-16.csv"',
          'access-control-expose-headers': 'Content-Disposition'
        },
        body: 'created_at,action,admin_email,campaign_slug\n2026-05-16T20:00:00.000Z,settings:publish,admin@example.com,hand-relations\n'
      });
    }
    if (url.pathname === '/admin/audit') {
      const params = Object.fromEntries(url.searchParams.entries());
      calls.adminAudit.push(params);
      return fulfillJson({
        rows: [
          {
            key: 'admin-audit:2026-05-16:settings-publish:e2e',
            createdAt: '2026-05-16T20:00:00.000Z',
            action: 'settings:publish',
            adminEmail: 'admin@example.com',
            adminRole: 'super_admin',
            campaignSlug: 'hand-relations',
            orderId: '',
            productId: '',
            source: 'dashboard',
            status: 'published',
            changedFields: ['title', 'description']
          },
          {
            key: 'admin-audit:2026-05-16:future-widget-sync-started:e2e',
            createdAt: '2026-05-16T19:00:00.000Z',
            action: 'future_widget:sync_started',
            adminEmail: 'admin@example.com',
            adminRole: 'super_admin',
            campaignSlug: '',
            orderId: '',
            productId: '',
            source: 'dashboard',
            status: 'started',
            changedFields: []
          },
          {
            key: 'admin-audit:2026-05-16:film-stripe-summary-read:e2e',
            createdAt: '2026-05-16T18:00:00.000Z',
            action: 'film_stripe_summary_adapter:read',
            adminEmail: '',
            adminRole: '',
            campaignSlug: '',
            orderId: '',
            productId: '',
            source: 'pool',
            status: 'empty',
            changedFields: []
          },
          {
            key: 'admin-audit:2026-05-16:local-campaign-created:e2e',
            createdAt: '2026-05-16T17:00:00.000Z',
            action: 'campaign:create_new',
            adminEmail: 'admin@example.com',
            adminRole: 'super_admin',
            campaignSlug: 'codex-local-no-user-1781471804598',
            orderId: '',
            productId: '',
            source: 'dashboard',
            status: 'succeeded',
            changedFields: []
          }
        ],
        page: { matched: 4, returned: 4, limit: 100, truncated: false }
      });
    }
    if (url.pathname === '/admin/settings') {
      const params = Object.fromEntries(url.searchParams.entries());
      calls.settings.push({ method, params, receivedAt: Date.now() });
      return fulfillJson({
        user,
        scope: role === 'super_admin' ? 'platform' : 'campaign',
        sections: role === 'super_admin'
          ? [{
              title: 'Platform',
              rows: [
                { label: 'Name', value: 'The Pool', rawValue: 'The Pool', editable: true, path: 'platform.name', type: 'string', input: 'text' },
                { label: 'Site author', value: 'Dust Wave', rawValue: 'Dust Wave', editable: true, path: 'author', type: 'string', input: 'text' },
                { label: 'Site description', value: 'Creative crowdfunding.', rawValue: 'Creative crowdfunding.', editable: true, path: 'description', type: 'string', input: 'textarea' },
                { label: 'Production site URL', value: SITE_BASE, rawValue: SITE_BASE, editable: true, path: 'platform.site_url', type: 'string', input: 'url' },
                { label: 'Production Worker URL', value: WORKER_BASE, rawValue: WORKER_BASE, editable: true, path: 'platform.worker_url', type: 'string', input: 'url' },
                { label: 'Default timezone', value: 'America/Denver', rawValue: 'America/Denver', editable: true, path: 'platform.timezone', type: 'string', input: 'select', options: [{ value: 'America/Denver', label: 'America/Denver' }, { value: 'Europe/London', label: 'Europe/London' }] },
                { label: 'App mode', value: 'test' },
                { label: 'CORS allowed origin', value: SITE_BASE }
              ].map(withFieldHelp)
            }, {
              title: 'Brand & SEO',
              rows: [
                {
                  label: 'Return policy country', value: 'US', rawValue: 'US', editable: true,
                  path: 'seo.merchant_return_policy.applicable_country', type: 'string', input: 'select',
                  layoutGroup: 'brand-return-policy',
                  options: [{ value: 'US', label: 'United States' }, { value: 'CA', label: 'Canada' }],
                  help: 'Two-letter country code emitted with the no-returns merchant policy in Shopping product structured data.'
                },
                {
                  label: 'Return policy type', value: 'Returns not permitted', rawValue: 'Returns not permitted',
                  editable: false, path: '', type: 'string', input: 'text', layoutGroup: 'brand-return-policy',
                  help: 'Pool currently publishes a no-returns policy. Add matching Terms and structured-data support before enabling a different return model.'
                }
              ]
            }, {
              title: 'Checkout',
              rows: [
                {
                  label: 'Stripe publishable key', value: 'pk_test_pool', rawValue: 'pk_test_pool', editable: true,
                  path: 'checkout.stripe_publishable_key', type: 'string', input: 'stripe-publishable-key'
                }
              ].map(withFieldHelp)
            }, {
              title: 'Pricing',
              rows: [
                { label: 'Sales Tax Rate', value: '0.07625', rawValue: '0.07625', editable: true, path: 'pricing.sales_tax_rate', type: 'number', input: 'percent', min: 0, max: 1, step: 0.0001, displayMultiplier: 100, submitDivisor: 100 },
                { label: 'Default Platform Tip Percent', value: '5', rawValue: '5', editable: true, path: 'pricing.default_tip_percent', type: 'number', input: 'percent', min: 0, max: 100, step: 1 }
              ].map(withFieldHelp)
            }, {
              title: 'Tax',
              rows: [
                {
                  label: 'Provider',
                  value: 'flat',
                  rawValue: 'flat',
                  editable: true,
                  path: 'tax.provider',
                  type: 'string',
                  input: 'select',
                  options: [
                    { value: 'flat', label: 'Flat rate' },
                    { value: 'offline_rules', label: 'Offline rules' },
                    { value: 'nm_grt', label: 'New Mexico GRT' },
                    { value: 'zip_tax', label: 'ZIP.TAX' }
                  ]
                },
                {
                  label: 'Origin country',
                  value: 'US',
                  rawValue: 'US',
                  editable: true,
                  path: 'tax.origin_country',
                  type: 'string',
                  input: 'select',
                  options: [{ value: 'US', label: 'United States' }, { value: 'CA', label: 'Canada' }]
                },
                {
                  label: 'New Mexico GRT API base',
                  value: 'https://grt.edacnm.org',
                  rawValue: 'https://grt.edacnm.org',
                  help: 'The New Mexico GRT lookup API base URL used when the New Mexico tax provider is active.',
                  visibleWhen: { path: 'tax.provider', value: 'nm_grt' }
                },
                {
                  label: 'ZIP.TAX API base',
                  value: 'https://api.zip-tax.com',
                  rawValue: 'https://api.zip-tax.com',
                  help: 'The ZIP.TAX API base URL used when ZIP-level tax lookup is active.',
                  visibleWhen: { path: 'tax.provider', value: 'zip_tax' }
                }
              ].map(withFieldHelp)
            }, {
              title: 'Shipping',
              rows: [
                { label: 'Origin country', value: 'US', rawValue: 'US', editable: true, path: 'shipping.origin_country', type: 'string', input: 'select', options: [{ value: 'US', label: 'United States' }, { value: 'CA', label: 'Canada' }] },
                { label: 'USPS enabled', value: 'No', rawValue: 'false', editable: true, path: 'shipping.usps.enabled', type: 'boolean', input: 'boolean' },
                { label: 'USPS client ID', value: 'Not configured', rawValue: '', editable: true, path: 'shipping.usps.client_id', type: 'string', input: 'text', visibleWhen: { path: 'shipping.usps.enabled', value: 'true' } },
                { label: 'USPS API base', value: 'Not configured', rawValue: '', editable: true, path: 'shipping.usps.api_base', type: 'string', input: 'url', placeholder: 'Default: https://apis.usps.com', visibleWhen: { path: 'shipping.usps.enabled', value: 'true' }, help: 'Optional override. Leave blank to use the production USPS default: https://apis.usps.com.' }
              ].map(withFieldHelp)
            }, {
              title: 'Campaign runner reports',
              rows: [
                {
                  label: 'Enabled',
                  value: 'Yes',
                  rawValue: true,
                  editable: true,
                  path: 'reports.campaign_runner.enabled',
                  type: 'boolean',
                  input: 'boolean',
                  help: 'Whether scheduled campaign-runner reports are enabled for the platform.'
                },
                {
                  label: 'Send Time',
                  value: '7',
                  rawValue: '7',
                  editable: true,
                  path: 'reports.campaign_runner.send_hour',
                  type: 'number',
                  input: 'time',
                  help: 'The platform timezone clock time when scheduled campaign-runner reports should be sent.',
                  visibleWhen: { path: 'reports.campaign_runner.enabled', value: 'true' },
                  timeParts: {
                    hourPath: 'reports.campaign_runner.send_hour',
                    minutePath: 'reports.campaign_runner.send_minute',
                    hour: 7,
                    minute: 0
                  }
                }
              ]
            }, {
              title: 'Design',
              rows: [
                { label: 'Logo', value: '/assets/images/defaults/dust-wave-square.png', rawValue: '/assets/images/defaults/dust-wave-square.png', editable: true, path: 'platform.logo_path', type: 'string', input: 'image-upload', layoutGroup: 'brand-logo-footer-logo' },
                { label: 'Body font', value: '"Inter", sans-serif', rawValue: '"Inter", sans-serif', editable: true, path: 'design.font_body', type: 'string', input: 'text', placeholder: '"Inter", sans-serif', layoutGroup: 'design-fonts' },
                { label: 'Heading font', value: '"gambado-sans", sans-serif', rawValue: '"gambado-sans", sans-serif', editable: true, path: 'design.font_display', type: 'string', input: 'text', placeholder: '"gambado-sans", sans-serif', layoutGroup: 'design-fonts' },
                { label: 'Text Color', value: '#252930', rawValue: '#252930', editable: true, path: 'design.color_text', type: 'string', input: 'color', layoutGroup: 'design-colors' },
                { label: 'Muted Color', value: '#5d6573', rawValue: '#5d6573', editable: true, path: 'design.color_text_muted', type: 'string', input: 'color', layoutGroup: 'design-colors' },
                { label: 'Surface Color', value: '#f0f1ed', rawValue: '#f0f1ed', editable: true, path: 'design.color_surface_subtle', type: 'string', input: 'color', layoutGroup: 'design-colors' },
                { label: 'Border Color', value: '#d2d7df', rawValue: '#d2d7df', editable: true, path: 'design.color_border', type: 'string', input: 'color', layoutGroup: 'design-colors' },
                { label: 'Primary Color', value: '#101215', rawValue: '#101215', editable: true, path: 'design.color_primary', type: 'string', input: 'color', layoutGroup: 'design-colors' },
                { label: 'Button Radius', value: '6px', rawValue: '6px', editable: true, path: 'design.radius_lg', type: 'string', input: 'text' }
              ].map(withFieldHelp)
            }, {
              title: 'Users',
              rows: [
                {
                  label: 'Users',
                  value: '1 user',
                  rawValue: [
                    { name: 'Admin User', email: 'admin@example.com', role: 'super_admin', campaigns: [] },
                    { name: 'Other Admin', email: 'other-admin@example.com', role: 'super_admin', campaigns: [] },
                    { name: 'Creator User', email: 'creator@example.com', role: 'campaign_user', campaigns: ['hand-relations'] }
                  ],
                  editable: true,
                  path: 'admin.users',
                  type: 'admin_users',
                  input: 'admin-users',
                  campaignOptions: [{ label: 'Hand Relations', value: 'hand-relations' }],
                  currentUserEmail: 'admin@example.com',
                  help: 'Admin accounts allowed to sign in. Super admins can manage the whole platform; campaign users can manage only selected campaigns.'
                }
              ]
            }, {
              title: 'Admin sessions',
              rows: [{
                label: '', value: '', rawValue: '', editable: false, path: '', type: 'string',
                input: 'admin-session-review', hideLabel: true,
                help: 'Review active and recent administrator sign-ins, then revoke sessions that should no longer have access.'
              }]
            }, {
              title: 'Audit log',
              rows: [{
                label: '', value: '', rawValue: '', editable: false, path: '', type: 'string',
                input: 'admin-audit-review', hideLabel: true,
                help: 'Search redacted administrator activity and export the same filtered events as a private CSV.'
              }]
            }, {
              title: 'Platform add-ons',
              rows: [
                { label: 'Enabled', value: 'Yes', rawValue: true, editable: true, path: 'add_ons.enabled', type: 'boolean', input: 'boolean', layoutGroup: 'add-ons-enabled-stock' },
                { label: 'Low stock threshold', value: '5', rawValue: 5, editable: true, path: 'add_ons.low_stock_threshold', type: 'number', input: 'integer', min: 0, step: 1, layoutGroup: 'add-ons-enabled-stock', visibleWhen: { path: 'add_ons.enabled', value: 'true' } },
                {
                  label: 'Products',
                  value: '2 products',
                  rawValue: [
                    {
                      id: 'dust-wave-sticker',
                      name: 'DUST WAVE Sticker',
                      description: 'A vinyl sticker.',
                      image_url: '/assets/images/add-ons/sticker.png',
                      price: 3,
                      category: 'physical',
                      shipping_preset: 'sticker',
                      inventory: 50,
                      source_url: 'https://shop.example.test/sticker',
                      variants: []
                    },
                    {
                      id: 'dust-wave-shirt',
                      name: 'DUST WAVE Shirt',
                      description: 'A soft shirt.',
                      image_url: '/assets/images/add-ons/shirt.png',
                      price: 25,
                      category: 'physical',
                      shipping_preset: 'shirt',
                      variant_option_name: 'Size',
                      variants: [
                        { id: 's', label: 'Small', inventory: 2 },
                        { id: 'm', label: 'Medium', inventory: 4 }
                      ]
                    }
                  ],
                  editable: true,
                  path: 'add_ons.products',
                  type: 'add_on_products',
                  input: 'add-on-products',
                  visibleWhen: { path: 'add_ons.enabled', value: 'true' }
                }
              ].map(withFieldHelp)
            }, {
              title: 'Plan usage',
              rows: [{
                label: '',
                value: '',
                rawValue: '',
                editable: false,
                path: '',
                type: 'string',
                input: 'plan-usage',
                hideLabel: true
              }]
            }, {
              title: 'Advanced performance',
              rows: [
                { label: 'Intent prefetch enabled', value: 'true', rawValue: 'true', editable: true, path: 'performance.intent_prefetch_enabled', type: 'boolean', input: 'boolean', layoutGroup: 'intent-prefetch-enabled' },
                { label: 'Intent prefetch delay ms', value: '90', rawValue: '90', editable: true, path: 'performance.intent_prefetch_delay_ms', type: 'number', input: 'integer', min: 0, step: 10, layoutGroup: 'intent-prefetch-tuning' },
                { label: 'Intent prefetch limit', value: '3', rawValue: '3', editable: true, path: 'performance.intent_prefetch_limit', type: 'number', input: 'integer', min: 0, step: 1, layoutGroup: 'intent-prefetch-tuning' },
                { label: 'Live stats cache TTL seconds', value: '300', rawValue: '300', editable: true, path: 'cache.live_stats_ttl_seconds', type: 'number', input: 'integer', layoutGroup: 'cache-live-ttl' },
                { label: 'Live inventory cache TTL seconds', value: '300', rawValue: '300', editable: true, path: 'cache.live_inventory_ttl_seconds', type: 'number', input: 'integer', layoutGroup: 'cache-live-ttl' }
              ].map(withFieldHelp)
            }, {
              title: 'Debug',
              rows: [
                { label: 'Console logging enabled', value: 'Yes', rawValue: true, editable: true, path: 'debug.console_logging_enabled', type: 'boolean', input: 'boolean', layoutGroup: 'debug-logging' },
                { label: 'Verbose console logging', value: 'Yes', rawValue: true, editable: true, path: 'debug.verbose_console_logging', type: 'boolean', input: 'boolean', layoutGroup: 'debug-logging' }
              ].map(withFieldHelp)
            }, {
              title: 'Secrets & credentials',
              rows: [
                { label: 'Stripe secret key', value: 'Configured' },
                { label: 'Checkout intent secret', value: 'Configured' },
                { label: 'Magic link secret', value: 'Configured' }
              ].map(withFieldHelp)
            }, {
              title: 'Runtime diagnostics',
              rows: [
                { label: 'Current site base', value: SITE_BASE },
                { label: 'Current Worker base', value: WORKER_BASE },
                { label: 'CORS allowed origin', value: SITE_BASE }
              ].map(withFieldHelp)
            }]
          : [],
        cardStatement: cardStatementSettings({}, role === 'super_admin' ? 'DUST WAVE' : ''),
        campaigns: [{
          title: 'Hand Relations',
          rows: [
            { label: 'Title', value: 'Hand Relations', rawValue: 'Hand Relations', editable: true, path: 'title', type: 'string', input: 'string', layoutGroup: 'campaign-title-creator', campaignSlug: 'hand-relations' },
            { label: 'Creator name', value: 'Dust Wave', rawValue: 'Dust Wave', editable: true, path: 'creator_name', type: 'string', input: 'string', layoutGroup: 'campaign-title-creator', campaignSlug: 'hand-relations' },
            { label: 'Short blurb', value: 'Existing <em>short</em> blurb.', rawValue: 'Existing <em>short</em> blurb.', editable: true, path: 'short_blurb', type: 'string', input: 'rich-text-inline', campaignSlug: 'hand-relations' },
            { label: 'Slug', value: 'hand-relations', rawValue: 'hand-relations', editable: false, path: 'slug', type: 'string', input: 'slug-derived', layoutGroup: 'campaign-slug-url' },
            { label: 'URL', value: '/campaigns/hand-relations/', rawValue: '/campaigns/hand-relations/', editable: false, path: 'url', type: 'string', input: 'url-derived', layoutGroup: 'campaign-slug-url' },
            { label: 'Hero video', value: '/assets/videos/defaults/hand-relations.webm', rawValue: '/assets/videos/defaults/hand-relations.webm', editable: true, path: 'hero_video', type: 'string', input: 'video-upload', layoutGroup: 'campaign-hero-video-creator-image', campaignSlug: 'hand-relations' },
            { label: 'Creator image', value: '/assets/images/defaults/dust-wave-square.png', rawValue: '/assets/images/defaults/dust-wave-square.png', editable: true, path: 'creator_image', type: 'string', input: 'image-upload', layoutGroup: 'campaign-hero-video-creator-image', campaignSlug: 'hand-relations' },
            { label: 'Category', value: 'Short Film', rawValue: 'Short Film', editable: true, path: 'category', type: 'string', input: 'select', layoutGroup: 'campaign-category-instagram', options: [{ label: 'Short Film', value: 'Short Film' }, { label: 'Feature Film', value: 'Feature Film' }], campaignSlug: 'hand-relations' },
            { label: 'Instagram URL', value: 'https://instagram.com/dustwave', rawValue: 'https://instagram.com/dustwave', editable: true, path: 'instagram', type: 'string', input: 'url', layoutGroup: 'campaign-category-instagram', campaignSlug: 'hand-relations' },
            { label: 'Start date', value: '2026-01-01', rawValue: '2026-01-01', editable: true, path: 'start_date', type: 'string', input: 'date', layoutGroup: 'campaign-dates', campaignSlug: 'hand-relations' },
            { label: 'Goal deadline', value: '2026-02-01', rawValue: '2026-02-01', editable: true, path: 'goal_deadline', type: 'string', input: 'date', layoutGroup: 'campaign-dates', campaignSlug: 'hand-relations' },
            { label: 'Goal amount', value: '25000', rawValue: 25000, editable: true, path: 'goal_amount', type: 'number', input: 'currency', min: 0, step: 1, layoutGroup: 'campaign-goal-charged', campaignSlug: 'hand-relations' },
            { label: 'Charged', value: 'No', layoutGroup: 'campaign-goal-charged' },
            { label: 'Card statement name', value: '', rawValue: '', editable: true, path: 'statement_descriptor_suffix', type: 'string', input: 'card-statement', campaignSlug: 'hand-relations' },
            { label: 'Test campaign', value: 'No', rawValue: false, editable: true, path: 'test_only', type: 'boolean', input: 'boolean', layoutGroup: 'campaign-test-state', campaignSlug: 'hand-relations' },
            { label: 'State', value: 'live', layoutGroup: 'campaign-test-state' },
            { label: 'Single tier mode', value: 'No', rawValue: false, editable: true, path: 'single_tier_only', type: 'boolean', input: 'boolean', layoutGroup: 'campaign-tier-ongoing', campaignSlug: 'hand-relations' },
            { label: 'Show ongoing support', value: 'No', rawValue: false, editable: true, path: 'show_ongoing', type: 'boolean', input: 'boolean', layoutGroup: 'campaign-tier-ongoing', campaignSlug: 'hand-relations' },
            { label: 'Hide locked stretch goals', value: 'Yes', rawValue: true, editable: true, path: 'stretch_hidden', type: 'boolean', input: 'boolean', layoutGroup: 'campaign-stretch-late-support', campaignSlug: 'hand-relations' },
            { label: 'Custom late support', value: 'No', rawValue: false, editable: true, path: 'custom_late_support', type: 'boolean', input: 'boolean', layoutGroup: 'campaign-stretch-late-support', campaignSlug: 'hand-relations' },
            { label: 'Shipping fallback flat rate', value: '5', rawValue: 5, editable: true, path: 'shipping_fallback_flat_rate', type: 'number', input: 'currency', min: 0, step: 0.01, layoutGroup: 'campaign-shipping-free', campaignSlug: 'hand-relations' },
            { label: 'Free shipping override', value: 'inherit', rawValue: 'inherit', editable: true, path: 'free_shipping', type: 'string', input: 'select', layoutGroup: 'campaign-shipping-free', options: [{ label: 'Inherit deployment default', value: 'inherit' }, { label: 'Free shipping', value: 'true' }, { label: 'Paid shipping', value: 'false' }], campaignSlug: 'hand-relations' },
            { label: 'Shipping', value: 'Signature required', rawValue: ['signature_required'], editable: true, path: 'shipping_options', type: 'list', input: 'checkbox-list', options: [{ label: 'Signature required', value: 'signature_required' }, { label: 'Adult signature required', value: 'adult_signature_required' }], campaignSlug: 'hand-relations' },
            { label: 'Campaign user reports', value: 'optedout@example.com', rawValue: ['optedout@example.com', 'former@example.com'], editable: true, path: 'runner_report_excluded_emails', type: 'list', input: 'checkbox-list', invertSelection: true, includeStandardOption: false, options: [{ label: 'Assigned runner', value: 'assigned@example.com' }, { label: 'Opted-out runner', value: 'optedout@example.com' }], campaignSlug: 'hand-relations' },
            { label: 'Additional report emails', value: 'runner@example.com', rawValue: ['runner@example.com'], editable: true, path: 'runner_report_emails', type: 'list', input: 'email-list', campaignSlug: 'hand-relations' },
            { label: 'Hero image', value: '/assets/images/campaigns/hand-hero.jpg', rawValue: '/assets/images/campaigns/hand-hero.jpg', editable: true, path: 'hero_image', type: 'string', input: 'image-upload', layoutGroup: 'hero-images', campaignSlug: 'hand-relations' },
            { label: 'Hero image wide', value: '/assets/images/campaigns/hand-hero-wide.jpg', rawValue: '/assets/images/campaigns/hand-hero-wide.jpg', editable: true, path: 'hero_image_wide', type: 'string', input: 'image-upload', layoutGroup: 'hero-images', campaignSlug: 'hand-relations' },
            { label: 'Campaign background', value: '/assets/images/campaigns/bg.jpg', rawValue: '/assets/images/campaigns/bg.jpg', editable: true, path: 'campaign_background', type: 'string', input: 'image-upload', layoutGroup: 'background-images', campaignSlug: 'hand-relations' },
            { label: 'Progress background', value: '/assets/images/campaigns/progress.jpg', rawValue: '/assets/images/campaigns/progress.jpg', editable: true, path: 'progress_background', type: 'string', input: 'image-upload', layoutGroup: 'background-images', campaignSlug: 'hand-relations' },
            { label: 'Content editor', value: '', rawValue: '', editable: true, path: 'content_editor', type: 'content_editor', input: 'content-editor', campaignSlug: 'hand-relations' },
            { label: 'Featured tier', value: 'frame-slot', rawValue: 'frame-slot', editable: true, path: 'featured_tier_id', type: 'string', input: 'select', options: [{ label: 'None', value: '' }, { label: '$5 - Buy 1 Frame (frame-slot)', value: 'frame-slot' }], campaignSlug: 'hand-relations' },
            { label: 'Tiers', value: '1 tier', rawValue: [{ id: 'frame-slot', name: 'Buy 1 Frame', price: 5, image: '/assets/images/defaults/tier-frame.png', description: 'Sponsor a <strong>frame</strong>.', stackable: true, category: 'digital', late_support: false }], editable: true, path: 'tiers', type: 'campaign_collection', input: 'campaign-collection', collection: 'tiers', campaignSlug: 'hand-relations' },
            { label: 'Support items', value: '1 support item', rawValue: [{ id: 'location-scouting', label: 'Location Scouting', need: 'travel + permits', target: 1000, late_support: true }], editable: true, path: 'support_items', type: 'campaign_collection', input: 'campaign-collection', collection: 'support_items', campaignSlug: 'hand-relations' },
            { label: 'Campaign add-ons', value: '1 add-on', rawValue: [{ id: 'poster-pack', name: 'Poster Pack', description: 'Two campaign posters.', image_url: '/assets/images/add-ons/poster.png', price: 15, inventory: 20, category: 'physical', shipping_preset: 'poster', source_url: 'https://shop.example/poster-pack', variant_option_name: 'Finish', variants: [{ id: 'matte', label: 'Matte', inventory: 10 }] }], editable: true, path: 'campaign_add_ons', type: 'add_on_products', input: 'add-on-products', campaignSlug: 'hand-relations' },
            { label: 'Stretch goals', value: '1 stretch goal', rawValue: [{ title: 'Festival cut', threshold: 30000, description: 'Unlock a longer festival cut.', status: 'locked' }], editable: true, path: 'stretch_goals', type: 'campaign_collection', input: 'campaign-collection', collection: 'stretch_goals', campaignSlug: 'hand-relations' },
            { label: 'Ongoing items', value: '1 ongoing item', rawValue: [{ label: 'Post-production', remaining: 5000 }], editable: true, path: 'ongoing_items', type: 'campaign_collection', input: 'campaign-collection', collection: 'ongoing_items', campaignSlug: 'hand-relations' },
            { label: 'Diary entries', value: '2 diary entries', rawValue: [
              { title: 'Older production note', date: '2025-10-01T09:00:00-06:00', phase: 'production', content: [{ type: 'text', body: 'Earlier update.' }] },
              { title: 'Campaign page live!', date: '2025-10-18T12:00:00-06:00', phase: 'fundraising', content: [{ type: 'text', body: '**We launched.**\n\n- **$1** — diary frame\n- **$5** — diary credit' }] }
            ], editable: true, path: 'diary', type: 'campaign_collection', input: 'campaign-collection', collection: 'diary', campaignSlug: 'hand-relations' },
            { label: 'Decisions', value: '1 decision', rawValue: [{ id: 'poster', type: 'vote', title: 'Official Poster', deadline: '2026-01-10', options: [{ label: 'A', image: '/poster-a.jpg' }, { label: 'B', image: '/poster-b.jpg' }], eligible: 'backers', status: 'open' }], editable: true, path: 'decisions', type: 'campaign_collection', input: 'campaign-collection', collection: 'decisions', campaignSlug: 'hand-relations' }
          ].map(withFieldHelp)
        }],
        writeBudget: { readOnly: true, kvWritesExpected: 0 }
      });
    }
    if (url.pathname === '/admin/settings/preview') {
      calls.settingsPreview.push(body);
      return fulfillJson({
        user,
        dryRun: true,
        valid: true,
        changeCount: body.changes?.length || 0,
        changes: body.changes || [],
        errors: [],
        warnings: ['Publishing commits changes to GitHub and starts a deploy. Changes may take a few minutes to appear.'],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/settings/logo-upload') {
      calls.logoUpload.push(body);
      return fulfillJson({
        success: true,
        path: '/assets/images/defaults/logo-e2e.png',
        githubPath: 'assets/images/defaults/logo-e2e.png',
        commitSha: 'logo-commit',
        writeBudget: { readOnly: false, kvWritesExpected: 0 }
      });
    }
    if (url.pathname === '/admin/settings/image-upload') {
      calls.imageUpload.push(body);
      const imagePath = body.kind === 'decision-option'
        ? '/assets/images/campaigns/hand-relations/decision-option-e2e.png'
        : body.kind === 'add-on'
          ? '/assets/images/add-ons/add-on-e2e.png'
          : '/assets/images/campaigns/hand-relations/image-e2e.png';
      return fulfillJson({
        success: true,
        path: imagePath,
        githubPath: imagePath.replace(/^\//, ''),
        commitSha: 'image-commit',
        writeBudget: { readOnly: false, kvWritesExpected: 0 }
      });
    }
    if (url.pathname === '/admin/settings/video-upload') {
      calls.imageUpload.push(body);
      return fulfillJson({
        success: true,
        path: '/assets/videos/campaigns/hand-relations/video-e2e.mp4',
        githubPath: 'assets/videos/campaigns/hand-relations/video-e2e.mp4',
        commitSha: 'video-commit',
        writeBudget: { readOnly: false, kvWritesExpected: 0 }
      });
    }
    if (url.pathname === '/admin/settings/publish') {
      calls.settingsPublish.push(body);
      return fulfillJson({
        success: true,
        published: true,
        changeCount: body.changes?.length || 0,
        commits: [{ path: '_config.yml', commitSha: 'settings-commit' }],
        rebuild: { triggered: true },
        deployNotice: 'Publishing commits changes to GitHub and starts a deploy. Changes may take a few minutes to appear.',
        writeBudget: { readOnly: false, kvWritesExpected: 0 }
      });
    }
    if (url.pathname === '/admin/users') {
      calls.adminUsersSave.push(body);
      return fulfillJson({
        success: true,
        users: body.users || [],
        writeBudget: { readOnly: false, kvWritesExpected: 1 }
      });
    }
    if (url.pathname === '/admin/supporters') {
      calls.supporters.push(Object.fromEntries(url.searchParams.entries()));
      return fulfillJson({
        user,
        supporters: [
          {
            orderId: 'order-e2e-1',
            email: 'supporter@example.com',
            pledgeStatus: 'active',
            amount: 5000,
            hasPhysicalReward: true,
            createdAt: '2026-04-01T12:00:00.000Z'
          }
        ],
        page: {
          nextCursor: null,
          limit: 25,
          cursor: 0,
          returned: 1,
          matched: 1
        },
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/reports/campaign-runner/preview') {
      calls.reportPreview.push(Object.fromEntries(url.searchParams.entries()));
      return fulfillJson({
        dryRun: true,
        campaignSlug: 'hand-relations',
        campaignTitle: 'Hand Relations',
        reportType: url.searchParams.get('reportType') || 'pledge',
        rowCount: 1,
        recipientCount: 1,
        platformRowCount: 0,
        alreadyMarked: false,
        csvFilename: 'hand-relations-pledge-report-2026-05-16.csv',
        header: ['email', 'campaign', 'items'],
        previewRows: [['supporter@example.com', 'hand-relations', 'Digital Pass']],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/reports/campaign-runner.csv') {
      calls.reportCsv.push(Object.fromEntries(url.searchParams.entries()));
      return route.fulfill({
        status: 200,
        headers: {
          ...JSON_HEADERS,
          'content-type': 'text/csv',
          'content-disposition': 'attachment; filename="hand-relations-pledge-report-2026-05-16.csv"'
        },
        body: 'email,campaign,items\nsupporter@example.com,hand-relations,Digital Pass\n'
      });
    }
    if (url.pathname === '/admin/reports/campaign-runner/send') {
      calls.reportSend.push(body);
      return fulfillJson({
        success: true,
        campaignSlug: 'hand-relations',
        reportType: body.reportType || 'pledge',
        sent: 1,
        markedAsSent: body.markAsSent !== false,
        auditKey: 'admin-audit:e2e',
        writeBudget: { readOnly: false, kvWritesExpected: 2, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/add-ons/inventory' && method === 'GET') {
      calls.inventoryRead.push({ method });
      return fulfillJson({
        rows: [
          {
            productId: 'dust-wave-sticker',
            variantId: '',
            label: 'DUST WAVE Sticker',
            configuredInventory: 50,
            inventory: 50,
            sold: 2,
            remaining: 48,
            hasOverride: false
          }
        ],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 1 }
      });
    }
    if (url.pathname === '/admin/add-ons/inventory' && method === 'POST') {
      calls.inventoryWrite.push(body);
      return fulfillJson({
        success: true,
        mutation: {
          action: body.action,
          productId: body.productId,
          before: { inventory: 50 },
          after: { inventory: 55 }
        },
        auditKey: 'admin-audit:inventory',
        writeBudget: { readOnly: false, kvWritesExpected: 2, kvListExpected: 2 }
      });
    }
    if (url.pathname === '/admin/analytics') {
      calls.analytics.push(Object.fromEntries(url.searchParams.entries()));
      return fulfillJson({
        scope: url.searchParams.get('campaignSlug') ? 'campaign' : 'portfolio',
        totals: {
          pledgedAmount: 12000,
          chargedAmount: 5000,
          uniqueSupporters: 2,
          pledgeCount: 3,
          campaignRevenue: 11000,
          platformAddOnRevenue: 600,
          platformTipRevenue: 400,
          platformRevenue: 1000,
          processorFeeAllocatedToCampaignRevenue: 320,
          processorFeeAllocatedToPlatformRevenue: 30,
          netCampaignRevenue: 10680,
          netPlatformRevenue: 970,
          paymentFailedAmount: 0
        },
        campaigns: [{
          ...campaignSummary,
          totals: {
            pledgedAmount: 12000,
            uniqueSupporters: 2,
            campaignRevenue: 11000,
            platformRevenue: 1000,
            platformAddOnRevenue: 600,
            platformTipRevenue: 400,
            netCampaignRevenue: 10680,
            netPlatformRevenue: 970,
            paymentFailedAmount: 0
          }
        }],
        statusBreakdown: [{ key: 'active', count: 2, amount: 12000 }],
        referralBreakdown: [{ key: 'newsletter', count: 1, amount: 5000 }],
        languageBreakdown: [{ key: 'en', count: 1, amount: 5000 }],
        utmSourceBreakdown: [{ key: 'email', count: 1, amount: 5000 }],
        channelBreakdown: [{ key: 'email', count: 1, amount: 5000 }],
        utmMediumBreakdown: [{ key: 'newsletter', count: 1, amount: 5000 }],
        utmCampaignBreakdown: [{ key: 'hand-relations', count: 1, amount: 5000 }],
        utmContentBreakdown: [{ key: 'launch-list', count: 1, amount: 5000 }],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/plan-usage') {
      calls.planUsage.push({ method });
      return fulfillJson({
        thresholds: { warning: 80, critical: 95 },
        providers: [{
          id: 'cloudflare',
          name: 'Cloudflare',
          planName: 'Workers Paid',
          planKey: 'standard',
          planSource: 'cloudflare-subscriptions',
          status: 'ok',
          statusMessage: 'Usage refreshed from Cloudflare GraphQL Analytics.',
          upgradeUrl: 'https://dash.cloudflare.com/?to=/:account/workers/plans',
          scope: 'Worker script: pool-worker',
          metrics: [
            { id: 'cloudflare-workers-requests', label: 'Workers requests', period: 'monthly', used: 25000, limit: 10000000, unit: 'requests', percent: 0.25, severity: 'ok', help: 'Worker invocation requests this month.' },
            { id: 'cloudflare-kv-writes', label: 'KV writes', period: 'monthly', used: 80, limit: 1000000, unit: 'operations', percent: 0.008, severity: 'ok', help: 'Workers KV write operations this month.' }
          ]
        }, {
          id: 'resend',
          name: 'Resend',
          planName: 'Pro',
          planKey: 'pro',
          planSource: 'resend-quota-headers',
          status: 'ok',
          statusMessage: 'Usage refreshed from Resend response headers.',
          upgradeUrl: 'https://resend.com/settings/billing',
          links: [{ labelKey: 'plan_usage_resend_usage', label: 'Usage', url: 'https://resend.com/settings/usage' }],
          scope: 'Team email quota',
          metrics: [
            { id: 'resend-monthly-emails', label: 'Monthly emails', period: 'monthly', used: null, limit: 50000, unit: 'emails', percent: null, severity: 'unknown', help: 'Sent and received emails counted against the current monthly quota.' },
            { id: 'resend-daily-emails', label: 'Daily emails', period: 'daily', used: null, limit: null, unit: 'emails', percent: null, severity: 'ok', unlimited: true, help: 'Paid Resend transactional plans do not have a daily email quota.' }
          ]
        }],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 },
        generatedAt: '2026-06-11T12:00:00.000Z'
      });
    }
    if (url.pathname === '/admin/marketing/referrals') {
      calls.marketingReferrals.push({ method, query: Object.fromEntries(url.searchParams.entries()), body });
      if (method === 'DELETE') {
        marketingReferralRows = marketingReferralRows.filter((row) => row.code !== body.code);
      }
      if (method === 'POST') {
        const nextReferral = {
          code: body.code,
          referrer: body.referrer || body.name || body.code,
          url: body.url,
          qrCode: body.qrCode || { format: 'qr-code', url: body.url },
          createdAt: '2026-05-24T12:00:00.000Z'
        };
        marketingReferralRows = marketingReferralRows
          .filter((row) => row.code !== (body.originalCode || body.code));
        marketingReferralRows.unshift(nextReferral);
      }
      return fulfillJson({
        user,
        campaignSlug: url.searchParams.get('campaignSlug') || body.campaignSlug || 'hand-relations',
        referrals: marketingReferralRows,
        writeBudget: { readOnly: method === 'GET', kvWritesExpected: method === 'GET' ? 0 : 1, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/marketing/draft') {
      calls.marketingDraft.push({ method, query: Object.fromEntries(url.searchParams.entries()), body });
      const surface = url.searchParams.get('surface') || body.surface || 'marketing';
      const campaignSlug = url.searchParams.get('campaignSlug') || body.campaignSlug || 'hand-relations';
      return fulfillJson({
        user,
        campaignSlug,
        surface,
        draft: method === 'GET' ? null : {
          campaignSlug,
          surface,
          draft: body.draft || {},
          revision: 'draft-revision-e2e',
          updatedAt: '2026-06-18T12:00:00.000Z',
          updatedBy: user.email,
          expiresAt: '2026-06-25T12:00:00.000Z'
        },
        ttlSeconds: 604800,
        writeBudget: { readOnly: method === 'GET', kvWritesExpected: method === 'GET' ? 0 : 1, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/abandoned-checkout/health') {
      calls.abandonedHealth.push({ method, query: Object.fromEntries(url.searchParams.entries()) });
      const campaignSlug = url.searchParams.get('campaignSlug') || 'hand-relations';
      return fulfillJson({
        user,
        scope: 'campaign',
        campaignSlug,
        queue: { hasPending: false, nextDueAt: '', updatedAt: '2026-06-18T12:00:00.000Z' },
        totals: { queued: 1, pending: 0, sent: 1, skipped: 0, failed: 0, suppressed: 0, completed: 1, alreadySent: 0, invalid: 0 },
        campaign: {
          slug: campaignSlug,
          title: 'Hand Relations',
          totals: { queued: 1, pending: 0, sent: 1, skipped: 0, failed: 0, suppressed: 0, completed: 1, alreadySent: 0, invalid: 0 },
          recentOutcomes: []
        },
        recentOutcomes: [],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 },
        generatedAt: '2026-06-18T12:00:00.000Z'
      });
    }
    if (url.pathname === '/admin/abandoned-checkout/suppression') {
      calls.abandonedSuppression.push({ method, body });
      return fulfillJson({
        success: true,
        suppressed: method === 'POST',
        campaignSlug: body.campaignSlug || 'hand-relations',
        emailHash: 'hash-e2e',
        auditKey: 'admin-audit:abandoned-suppression',
        writeBudget: { readOnly: false, kvWritesExpected: method === 'POST' ? 3 : 2, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/media/library') {
      calls.mediaLibrary.push({ method, query: Object.fromEntries(url.searchParams.entries()) });
      const campaignSlug = url.searchParams.get('campaignSlug') || 'hand-relations';
      return fulfillJson({
        user,
        campaignSlug,
        images: [{
          name: 'hero.png',
          label: 'hero',
          path: `/assets/images/campaigns/${campaignSlug}/hero.png`,
          githubPath: `assets/images/campaigns/${campaignSlug}/hero.png`,
          scope: 'campaign'
        }],
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 },
        generatedAt: '2026-06-18T12:00:00.000Z'
      });
    }
    if (url.pathname === '/admin/campaign-preview/publish') {
      calls.previewPublish.push(body);
      return fulfillJson({ success: true, currentUserPreview: { previewUrl: SITE_BASE + '/campaigns/hand-relations/preview/?t=fixture', expiresAt: new Date(Date.now() + 86400000).toISOString() }, reviewerEmails: [], emails: [] });
    }
    if (url.pathname === '/admin/campaigns/deployment') return fulfillJson({ deployment: { status: 'completed', conclusion: 'success', runId: 123, url: 'https://github.com/aindaco1/pool/actions/runs/123' } });
    if (url.pathname === '/admin/campaigns/draft') {
      if (method === 'GET') {
        calls.contentLoad.push(Object.fromEntries(url.searchParams.entries()));
        return fulfillJson({ campaign: workingCampaign });
      }
      if (body.intent === 'save') {
        calls.projectSave.push(body);
        workingCampaign = { ...workingCampaign, ...body.draft, baseRevision: 'draft:e2e-' + calls.projectSave.length, hasWorkingCopy: true, hasUnpublishedChanges: true };
      } else {
        calls.projectPublish.push(body);
        workingCampaign.hasUnpublishedChanges = false;
        workingCampaign.isPublished = true;
      }
      return fulfillJson({ success: true, ...workingCampaign, repositoryMode: 'github', deployment: { commitSha: 'a'.repeat(40), requestedAt: new Date().toISOString(), triggered: true }, rebuild: { triggered: body.intent === 'publish' } });
    }
    if (url.pathname === '/admin/content/campaign') {
      calls.contentLoad.push(Object.fromEntries(url.searchParams.entries()));
      return fulfillJson({
        user,
        campaign: {
          slug: 'hand-relations',
          title: 'Hand Relations',
          shortBlurb: 'Existing blurb.',
          longContent: [{ type: 'text', body: 'Existing body with **[Terms](/terms/)**.' }]
        },
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 }
      });
    }
    if (url.pathname === '/admin/content/preview') {
      calls.contentPreview.push(body);
      const blocks = body.draft?.longContent || [];
      const hasUnsafe = JSON.stringify(blocks).includes('<script');
      const videoBlock = blocks.find((block: any) => block?.type === 'video');
      const imageBlocks = blocks.filter((block: any) => block?.type === 'image');
      const previewBody = videoBlock
        ? videoBlock.provider === 'local'
          ? `<div class="video-embed video-embed--local"><video controls preload="metadata" playsinline><source src="${videoBlock.src || ''}" type="video/webm"></video></div>`
          : `<div class="hero__video hero__video--youtube hero__video--youtube-facade"><img class="hero__video-poster" src="https://i.ytimg.com/vi/${encodeURIComponent(videoBlock.video_id || '')}/maxresdefault.jpg" alt="" loading="lazy" decoding="async" data-youtube-poster-fallback="https://i.ytimg.com/vi/${encodeURIComponent(videoBlock.video_id || '')}/hqdefault.jpg"><a class="hero__video-play hero__video-play--youtube" href="https://www.youtube.com/watch?v=${encodeURIComponent(videoBlock.video_id || '')}" target="_blank" rel="noopener noreferrer" aria-label="YouTube: ${videoBlock.video_id || ''}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z"/></svg></a></div>`
        : imageBlocks.length
          ? imageBlocks.map((block: any) => `<figure class="admin-content-preview__block"><img src="${String(block.src || '').replace(/"/g, '&quot;')}" alt=""></figure>`).join('')
          : blocks.filter((block: any) => block.type === 'text').map((block: any) => markdownToEditorHtml(block.body)).join('');
      return fulfillJson({
        user,
        campaignSlug: 'hand-relations',
        dryRun: true,
        valid: !hasUnsafe,
        errors: hasUnsafe ? ['block 1 includes raw <script> HTML, which is not allowed.'] : [],
        warnings: [],
        normalizedDraft: body.draft,
        preview: {
          html: `<!doctype html><html><head><link rel="stylesheet" href="${SITE_BASE}/assets/main.css"><link rel="stylesheet" href="${SITE_BASE}/assets/admin.css"></head><body class="admin-content-preview"><main><h1>Hand Relations</h1>${previewBody}</main></body></html>`
        },
        writeBudget: { readOnly: true, kvWritesExpected: 0, kvListExpected: 0 }
      }, hasUnsafe ? 422 : 200);
    }
    if (url.pathname === '/admin/content/publish') {
      calls.contentPublish.push(body);
      return fulfillJson({
        success: true,
        campaignSlug: 'hand-relations',
        rebuild: { triggered: true },
        commitSha: 'commit-e2e',
        auditKey: 'admin-audit:content',
        writeBudget: { readOnly: false, kvWritesExpected: 1, kvListExpected: 0 }
      });
    }

    throw new Error(`Unexpected admin route: ${method} ${url.pathname}`);
  });

  await page.route(`${WORKER_BASE}/live/**`, async (route: any) => {
    const request = route.request();
    const url = new URL(request.url());
    const slug = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || 'hand-relations');
    calls.liveSnapshots.push({ slug });
    return route.fulfill({
      status: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        campaign: {
          slug,
          title: slug === 'their-love' ? 'Their Love' : 'Hand Relations',
          url: `/campaigns/${slug}/`,
          creatorName: 'James Clare',
          category: 'Drama, Romance, Short Film',
          shortBlurbHtml: 'Eric and Sam ask what it means to truly love.',
          heroVideo: 'https://www.youtube.com/watch?v=XCQWR9cNsgY',
          heroImage: '/assets/images/campaigns/their-love/hero-square.png',
          heroImageWide: '/assets/images/campaigns/their-love/hero-wide.png',
          heroImageAlt: 'Their Love campaign video still',
          goalAmount: 2500,
          goalDeadline: '2026-07-26',
          effectiveState: 'live',
          stretchHidden: false,
          stretchGoals: [
            {
              threshold: 5000,
              title: 'Crew Pay + Production Polish',
              status: 'locked'
            }
          ]
        },
        stats: {
          pledgedAmount: 12500,
          goalAmount: 2500,
          goalDeadline: '2026-07-26',
          effectiveState: 'live',
          isFunded: false
        }
      })
    });
  });

  return calls;
}

async function signInWithMagicToken(page: any, role: AdminRole = 'super_admin') {
  const calls = await routeAdminWorker(page, { role });
  await page.goto(role === 'campaign_user' ? '/admin/?admin_login=creator-token' : '/admin/?admin_login=admin-token');
  await expect(page.locator('#admin-app')).toBeVisible();
  await expect(page.locator('#admin-tab-settings')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#admin-tab-campaigns')).toHaveText('Campaigns');
  await expect.poll(() => calls.summary.length).toBeGreaterThan(0);
  await expect.poll(() => calls.settings.length).toBeGreaterThan(0);
  await selectAdminSection(page, 'Campaigns');
  await expect(page.locator('#admin-campaign-settings-tab-hand-relations')).toHaveAttribute('aria-selected', 'true');
  await selectAdminSection(page, 'Settings');
  return calls;
}

async function allowSessionReload(page: any) {
  await page.route(`${WORKER_BASE}/admin/session`, async (route: any) => {
    await route.fulfill({
      status: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        user: { email: 'admin@example.com', role: 'super_admin', campaignSlugs: [] },
        csrfToken: 'csrf-test-token',
        expiresAt: '2026-05-16T23:00:00.000Z'
      })
    });
  });
}

async function selectSettingsSection(page: any, name: string) {
  const tab = page.locator('#admin-settings-section-tabs button').filter({ hasText: name }).first();
  if (await tab.isVisible().catch(() => false)) {
    await tab.click();
  } else {
    await page.locator('#admin-settings-section-tabs + .admin-mobile-tab-select select').selectOption({ label: name });
  }
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

async function selectAdminSection(page: any, name: string) {
  const tab = page.locator('[data-admin-tabs] > .admin-tabs__list button').filter({ hasText: name }).first();
  if (await tab.isVisible().catch(() => false)) {
    await tab.click();
  } else {
    await page.locator('[data-admin-tabs] > .admin-mobile-tab-select select').selectOption({ label: name });
  }
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

test.describe('Admin Dashboard', () => {
  test('sends only the reviewed corrected payment email and clears stale selections', async ({ page }) => {
    await signInWithMagicToken(page);
    const requests: any[] = [];
    await page.route(WORKER_BASE + '/admin/reconciliation/hand-relations/withdraw-duplicate', async route => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      expect(route.request().headers()['x-pool-admin-csrf']).toBeTruthy();
      const input = route.request().postDataJSON();
      requests.push(input);
      await route.fulfill({ headers: JSON_HEADERS, json: input.mode === 'preview'
        ? { eligible: true, canEmail: true, duplicateStatus: 'cancelled', tierName: 'Reward', tip: 225,
          orderId: 'later', keptOrderId: 'original', amount: 8639, keptAmount: 8489 }
        : { queued: true, keptAmount: 8489 } });
    });
    await selectAdminSection(page, 'Reports');
    await page.locator('#admin-report-campaign').selectOption('hand-relations');
    await page.locator('#admin-pair summary').click();
    const email = page.locator('#admin-pair-email');
    const preview = page.locator('#admin-pair-form button');
    const send = page.locator('#admin-pair-send');
    const status = page.locator('#admin-pair-status');
    await email.fill('first@example.com');
    await preview.click();
    await expect(status).toContainText('$84.89');
    await expect(send).toBeVisible();
    await expect(page.locator('#admin-pair-apply')).toBeHidden();
    await email.fill('backer@example.com');
    await expect(send).toBeHidden();
    await preview.click();
    await expect(status).toContainText('$2.25');
    await send.click();
    await expect(status).toContainText('queued');
    await expect(send).toBeHidden();
    expect(requests.map(x => x.mode)).toEqual(['preview', 'preview', 'email']);
    expect(requests[2]).toMatchObject({ supporterEmail: 'backer@example.com', keptAmount: 8489,
      expectedAmount: 8639, keptOrderId: 'original', orderId: 'later', failedPair: true });
  });

  test('keeps dashboard readiness, tab switching, and supporter table rendering within budgets', async ({ page }) => {
    const calls = await routeAdminWorker(page);
    const readyStartedAt = Date.now();
    await page.goto('/admin/?admin_login=admin-token', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#admin-app')).toBeVisible();
    await expect.poll(() => calls.summary.length).toBeGreaterThan(0);
    await expect.poll(() => calls.settings.length).toBeGreaterThan(0);
    const applicationReadyAt = Math.max(
      Number(calls.summary[0]?.receivedAt || 0),
      Number(calls.settings[0]?.receivedAt || 0)
    );
    expect(applicationReadyAt).toBeGreaterThanOrEqual(readyStartedAt);
    expect(
      applicationReadyAt - readyStartedAt,
      'initial readiness should measure the application request chain, not host-side assertion polling'
    ).toBeLessThanOrEqual(performanceBudgets.dashboard.initialReadyMs);

    const tabStartedAt = Date.now();
    await selectAdminSection(page, 'Analytics');
    await expect(page.locator('#admin-panel-analytics')).toBeVisible();
    expect(Date.now() - tabStartedAt).toBeLessThanOrEqual(performanceBudgets.dashboard.tabSwitchMs);

    const tableStartedAt = Date.now();
    await selectAdminSection(page, 'Supporters');
    await expect(page.locator('.admin-supporters__table')).toBeVisible();
    expect(Date.now() - tableStartedAt).toBeLessThanOrEqual(performanceBudgets.dashboard.tableRenderMs);
  });

  test('reviews admin sessions and searches the redacted audit log from Settings', async ({ page }) => {
    const calls = await signInWithMagicToken(page);

    await selectSettingsSection(page, 'Admin sessions');
    await expect.poll(() => calls.adminSessions.length).toBe(1);
    const sessionReview = page.locator('[data-admin-session-review]');
    await expect(sessionReview.locator('[data-table-count="sessions"]')).toHaveText('2 rows');
    await expect(sessionReview).toContainText('without full IP addresses, full user agents, or precise location');
    await expect(sessionReview).toContainText('Current session');
    const otherSession = sessionReview.locator('tr').filter({ hasText: 'other-admin@example.com' }).first();
    page.once('dialog', (dialog) => dialog.accept());
    await otherSession.getByRole('button', { name: 'Revoke' }).click();
    await expect.poll(() => calls.adminSessionRevoke.length).toBe(1);
    expect(calls.adminSessionRevoke[0]).toEqual({
      body: { id: 'session-other' },
      csrf: 'csrf-test-token'
    });
    await expect.poll(() => calls.adminSessions.length).toBe(2);
    await expect(sessionReview).toContainText('Session revoked.');
    await expect(sessionReview.locator('tr').filter({ hasText: 'other-admin@example.com' })).toHaveCount(0);

    await selectSettingsSection(page, 'Audit log');
    await expect.poll(() => calls.adminAudit.length).toBe(1);
    const auditReview = page.locator('[data-admin-audit-review]');
    await expect(auditReview).toContainText('Sensitive event payloads are excluded.');
    const publishedSettingsAction = auditReview.locator('td[data-raw-action="settings:publish"]');
    const publishedSettingsRow = publishedSettingsAction.locator('..');
    await expect(publishedSettingsAction).toHaveText('Platform settings published');
    await expect(publishedSettingsAction).toHaveAttribute('title', 'Internal action: settings:publish');
    await expect(auditReview).toContainText('Future widget sync started');
    const campaignTarget = publishedSettingsRow.locator('td[data-raw-target="hand-relations"]');
    await expect(campaignTarget).toHaveText('Campaign: Hand Relations');
    await expect(campaignTarget).toHaveAttribute('title', 'Internal target: campaign=hand-relations');
    await expect(publishedSettingsRow.locator('td').nth(4)).toHaveText('Published · Fields changed: Title, Description');
    const futureAction = auditReview.locator('td[data-raw-action="future_widget:sync_started"]');
    const futureRow = futureAction.locator('..');
    await expect(futureRow.locator('td[data-raw-target="dashboard"]')).toHaveText('Admin dashboard');
    await expect(futureRow.locator('td').nth(4)).toHaveText('Started');
    const filmStripeRow = auditReview.locator('td[data-raw-action="film_stripe_summary_adapter:read"]').locator('..');
    await expect(filmStripeRow.locator('td[data-raw-target="pool"]')).toHaveText('The Pool platform');
    await expect(filmStripeRow.locator('td').nth(4)).toHaveText('No matching summary data');
    const localCampaignTarget = auditReview.locator('td[data-raw-target="codex-local-no-user-1781471804598"]');
    await expect(localCampaignTarget).toHaveText('Campaign: Local test campaign (unassigned)');
    await expect(localCampaignTarget).toHaveAttribute('title', 'Internal target: campaign=codex-local-no-user-1781471804598');
    const auditHelpButtons = auditReview.locator('.admin-settings__help-button');
    await expect(auditHelpButtons).toHaveCount(6);
    await expect(auditReview.locator('label .admin-settings__help-button')).toHaveCount(0);
    const dateHelpButton = auditReview.getByRole('button', { name: 'About Date' });
    const dateHelpId = await dateHelpButton.getAttribute('aria-describedby');
    expect(dateHelpId).toBeTruthy();
    const dateHelp = auditReview.locator(`#${dateHelpId}`);
    await expect(dateHelp).toHaveText('Show events recorded on one calendar date.');
    await expect(dateHelp).toBeHidden();
    await dateHelpButton.hover();
    await expect(dateHelp).toBeVisible();
    await expect(auditReview.getByRole('button', { name: 'About Action' })).toBeVisible();
    await expect(auditReview.getByRole('button', { name: 'About Admin email' })).toBeVisible();
    await expect(auditReview.getByRole('button', { name: 'About Campaign' })).toBeVisible();
    await expect(auditReview.getByRole('button', { name: 'About Search' })).toBeVisible();
    const statusHelpButton = auditReview.getByRole('button', { name: 'About Status / changes' });
    await expect(statusHelpButton).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(auditReview.locator('[name="date"]')).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(auditReview.locator('[name="action"]')).toContainText('Platform settings published');
    await expect(auditReview.locator('[name="email"]')).toHaveAttribute('placeholder', 'admin@example.com');
    await expect(auditReview.locator('[name="campaignSlug"]')).toContainText('Hand Relations');
    await expect(auditReview.locator('[name="q"]')).toHaveAttribute('placeholder', 'Target, status, or changed field');
    await auditReview.locator('[name="date"]').fill('2026-05-16');
    await auditReview.locator('[name="action"]').selectOption('settings:publish');
    await auditReview.locator('[name="email"]').fill('admin@example.com');
    await auditReview.locator('[name="campaignSlug"]').selectOption('hand-relations');
    await auditReview.locator('[name="q"]').fill('published');
    await auditReview.getByRole('button', { name: 'Apply filters' }).click();
    await expect.poll(() => calls.adminAudit.length).toBe(2);
    const filters = {
      date: '2026-05-16',
      action: 'settings:publish',
      email: 'admin@example.com',
      campaignSlug: 'hand-relations',
      q: 'published'
    };
    expect(calls.adminAudit[1]).toEqual({ ...filters, limit: '25' });
    await auditReview.getByRole('button', { name: 'All', exact: true }).click();
    await expect.poll(() => calls.adminAudit.at(-1)).toEqual({ ...filters, limit: 'all' });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      auditReview.getByRole('button', { name: 'Export filtered CSV' }).click()
    ]);
    expect(download.suggestedFilename()).toBe('pool-admin-audit-2026-05-16.csv');
    await expect.poll(() => calls.adminAuditCsv.length).toBe(1);
    expect(calls.adminAuditCsv[0]).toEqual(filters);
    await expect(auditReview).toContainText('Audit CSV download started.');
    await expectNoAxeViolations(page);
  });

  test('keeps admin session and audit reviews contained and readable across responsive viewports', async ({ page }) => {
    await signInWithMagicToken(page);

    for (const viewport of [
      { name: 'desktop', width: 1440, height: 1000 },
      { name: 'tablet', width: 912, height: 1368 },
      { name: 'mobile', width: 390, height: 844 }
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await selectSettingsSection(page, 'Admin sessions');
      const sessionReview = page.locator('[data-admin-session-review]');
      const otherSession = sessionReview.locator('tr').filter({ hasText: 'other-admin@example.com' }).first();
      await expect(otherSession.getByRole('button', { name: 'Revoke' })).toBeVisible();
      await expect(sessionReview).toContainText('The current session stays protected.');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), viewport.name).toBe(true);

      const sessionTable = sessionReview.locator('.admin-settings-review__table').first();
      if (viewport.name === 'mobile') {
        await expect(sessionTable.locator('td').first()).toHaveAttribute('data-label', 'Admin');
        expect(await sessionTable.evaluate((table) => getComputedStyle(table).display)).toBe('block');
        expect(await sessionTable.locator('thead').evaluate((head) => getComputedStyle(head).position)).toBe('absolute');
        expect(await sessionReview.locator('.admin-app__muted').first().evaluate((summary) => summary.getBoundingClientRect().width)).toBeGreaterThan(250);
      } else {
        expect(await sessionTable.evaluate((table) => getComputedStyle(table).display)).toBe('table');
      }

      await selectSettingsSection(page, 'Audit log');
      const auditReview = page.locator('[data-admin-audit-review]');
      await expect(auditReview.getByRole('button', { name: 'Apply filters' })).toBeVisible();
      await expect(auditReview.getByRole('button', { name: 'Export filtered CSV' })).toBeVisible();
      await expect(auditReview.locator('.admin-settings__help-button')).toHaveCount(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), viewport.name).toBe(true);
      expect(await auditReview.evaluate((review) => {
        const group = review.closest('.admin-settings__group');
        const filters = review.querySelector('.admin-audit-review__filters');
        if (!(group instanceof HTMLElement) || !(filters instanceof HTMLElement)) return false;
        return filters.getBoundingClientRect().right <= group.getBoundingClientRect().right + 2;
      }), viewport.name).toBe(true);

      const auditTable = auditReview.locator('.admin-settings-review__table').first();
      if (viewport.name === 'mobile') {
        await expect(auditTable.locator('td').first()).toHaveAttribute('data-label', 'Time');
        expect(await auditTable.evaluate((table) => getComputedStyle(table).display)).toBe('block');
      } else {
        expect(await auditTable.evaluate((table) => getComputedStyle(table).display)).toBe('table');
      }
    }
  });

  test('starts magic-link login and supports keyboard tab navigation with no obvious axe violations', async ({ page }) => {
    test.setTimeout(120000);
    const calls = await routeAdminWorker(page);

    await page.goto('/admin/');
    await expect(page.locator('#admin-auth-panel')).toBeVisible();
    await page.locator('#admin-email').fill('admin@example.com');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');

    await expect.poll(() => calls.authStart.length).toBe(1);
    expect(calls.authStart[0]).toMatchObject({ email: 'admin@example.com', preferredLang: 'en' });
    const localAdminLink = page.getByRole('link', { name: 'Open admin' });
    await expect(page.locator('#admin-auth-status')).toContainText('Development login link is ready.');
    await expect(page.locator('#admin-auth-status')).not.toContainText('?admin_login=');
    await expect(localAdminLink).toHaveAttribute('href', `${SITE_BASE}/admin/?admin_login=test-token`);
    await localAdminLink.click();
    await expect.poll(() => calls.authExchange.length).toBe(1);
    await expect(page.locator('#admin-app')).toBeVisible();
    await expect(page.getByText('Signed in as admin@example.com')).toBeVisible();
    await expect(page.getByRole('tab').nth(0)).toHaveText('Settings');
    await expect(page.getByRole('tab').nth(1)).toHaveText('Add-ons');
    await expect(page.getByRole('tab', { name: 'Campaigns' })).toBeVisible();
    await expect.poll(() => calls.summary.length).toBeGreaterThan(0);
    await expect.poll(() => calls.settings.length).toBeGreaterThan(0);
    await expect.poll(() => calls.settings[0]?.params?.preferredLang).toBe('en');
    await expect(page.locator('#admin-settings-section-tabs button')).toHaveText([
      'Platform',
      'Brand & SEO',
      'Checkout',
      'Pricing',
      'Tax',
      'Shipping',
      'Campaign runner reports',
      'Design',
      'Users',
      'Admin sessions',
      'Audit log',
      'Plan usage',
      'Advanced performance',
      'Debug',
      'Secrets & credentials',
      'Runtime diagnostics'
    ]);
    await selectSettingsSection(page, 'Platform');
    await expect(page.locator('#admin-settings-publish')).toBeVisible();
    const settingsHeaderHeight = await page.locator('#admin-panel-settings .admin-settings__header').evaluate((element: HTMLElement) => element.getBoundingClientRect().height);
    await expect(page.getByRole('button', { name: 'About Production Worker URL' })).toBeVisible();
    await expect(page.locator('label .admin-settings__help-button')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="platform.site_url"]')).toHaveValue('https://pool.dustwave.xyz');
    await expect(page.locator('[data-settings-path="platform.worker_url"]')).toHaveValue('https://pledge.dustwave.xyz');
    const workerHelp = page.getByRole('button', { name: 'About Production Worker URL' });
    await workerHelp.focus();
    const workerTip = page.getByRole('tooltip');
    await expect(workerTip).toBeVisible();
    const workerHelpId = await workerTip.getAttribute('id');
    expect(workerHelpId).toMatch(/^admin-setting-help-/);
    await expect(page.locator('[data-settings-path="platform.worker_url"]')).toHaveAttribute('aria-describedby', workerHelpId!);
    await workerHelp.press('Escape');
    await expect(workerTip).toBeHidden();
    await expect(workerHelp).toBeFocused();
    await selectSettingsSection(page, 'Runtime diagnostics');
    await expect(page.locator('#admin-settings-publish')).toBeHidden();
    await expect(page.locator('#admin-panel-settings .admin-settings__header')).toHaveJSProperty('offsetHeight', Math.round(settingsHeaderHeight));
    await expect(page.locator('#admin-settings-results')).toContainText('Current site base');
    await expect(page.locator('#admin-settings-results')).toContainText(SITE_BASE);
    await selectSettingsSection(page, 'Tax');
    await expect(page.locator('[data-settings-path="tax.provider"]')).toHaveValue('flat');
    await expect(page.locator('[data-settings-path="tax.provider"] option')).toHaveText(['Flat rate', 'Offline rules', 'New Mexico GRT', 'ZIP.TAX']);
    await expect(page.locator('[data-settings-row-label="New Mexico GRT API base"]')).toBeHidden();
    await expect(page.locator('[data-settings-row-label="ZIP.TAX API base"]')).toBeHidden();
    await page.locator('[data-settings-path="tax.provider"]').selectOption('nm_grt');
    await expect(page.locator('[data-settings-row-label="New Mexico GRT API base"]')).toBeVisible();
    await expect(page.locator('[data-settings-row-label="ZIP.TAX API base"]')).toBeHidden();
    await page.locator('[data-settings-path="tax.provider"]').selectOption('zip_tax');
    await expect(page.locator('[data-settings-row-label="New Mexico GRT API base"]')).toBeHidden();
    await expect(page.locator('[data-settings-row-label="ZIP.TAX API base"]')).toBeVisible();
    await page.locator('[data-settings-path="tax.provider"]').selectOption('flat');
    await expect(page.locator('[data-settings-row-label="New Mexico GRT API base"]')).toBeHidden();
    await expect(page.locator('[data-settings-row-label="ZIP.TAX API base"]')).toBeHidden();
    await selectSettingsSection(page, 'Pricing');
    await expect(page.locator('[data-settings-path="pricing.sales_tax_rate"]')).toHaveValue('7.625');
    await selectSettingsSection(page, 'Shipping');
    await expect(page.locator('[data-settings-path="shipping.origin_country"]')).toHaveValue('US');
    await expect(page.locator('[data-settings-row-label="USPS client ID"]')).toBeHidden();
    await expect(page.locator('[data-settings-row-label="USPS API base"]')).toBeHidden();
    await page.locator('[data-settings-path="shipping.usps.enabled"]').selectOption('true');
    await expect(page.locator('[data-settings-row-label="USPS client ID"]')).toBeVisible();
    await expect(page.locator('[data-settings-row-label="USPS API base"]')).toBeVisible();
    await expect(page.locator('[data-settings-path="shipping.usps.api_base"]')).toHaveValue('');
    await expect(page.locator('[data-settings-path="shipping.usps.api_base"]')).toHaveAttribute('placeholder', 'Default: https://apis.usps.com');
    await page.locator('[data-settings-path="shipping.usps.enabled"]').selectOption('false');
    await expect(page.locator('[data-settings-row-label="USPS API base"]')).toBeHidden();
    await selectSettingsSection(page, 'Campaign runner reports');
    await expect(page.locator('#admin-settings-publish')).toBeVisible();
    await expect(page.locator('[data-settings-path="reports.campaign_runner.enabled"]')).toHaveValue('true');
    await expect(page.locator('[data-settings-row-label="Send Time"]')).toBeVisible();
    await page.locator('[data-settings-path="reports.campaign_runner.enabled"]').selectOption('false');
    await expect(page.locator('[data-settings-row-label="Send Time"]')).toBeHidden();
    await page.locator('[data-settings-path="reports.campaign_runner.enabled"]').selectOption('true');
    await expect(page.locator('[data-settings-row-label="Send Time"]')).toBeVisible();
    await expect(page.locator('#admin-settings-results [data-settings-path="add_ons.enabled"]')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="reports.campaign_runner.send_hour"]')).toHaveAttribute('type', 'time');
    await expect(page.locator('[data-settings-path="reports.campaign_runner.send_hour"]')).toHaveValue('07:00');
    await selectSettingsSection(page, 'Advanced performance');
    await expect(page.locator('[data-settings-path="performance.intent_prefetch_enabled"]')).toHaveValue('true');
    await expect(page.locator('[data-settings-path="performance.intent_prefetch_delay_ms"]')).toHaveValue('90');
    await expect(page.locator('[data-settings-path="performance.intent_prefetch_limit"]')).toHaveValue('3');
    await page.locator('[data-settings-path="performance.intent_prefetch_enabled"]').selectOption('false');
    await expect(page.locator('#admin-settings-publish')).toBeVisible();
    await page.locator('[data-settings-path="performance.intent_prefetch_enabled"]').selectOption('true');
    await selectSettingsSection(page, 'Plan usage');
    await expect(page.locator('#admin-settings-publish')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Refresh usage' })).toHaveCount(0);
    await expect.poll(() => calls.planUsage.length).toBe(1);
    await expect(page.locator('#admin-settings-results')).not.toContainText('Cloudflare and Resend usage');
    await expect(page.locator('#admin-settings-results')).not.toContainText('settings_readonly_value_label');
    await expect(page.locator('#admin-settings-results')).not.toContainText('settings_readonly_value_help');
    await expect(page.locator('#admin-settings-results')).toContainText('Cloudflare');
    await expect(page.locator('#admin-settings-results')).toContainText('Workers Paid');
    await expect(page.locator('#admin-settings-results')).toContainText('25,000 of 10,000,000 requests');
    await expect(page.locator('#admin-settings-results')).toContainText('Resend');
    await expect(page.locator('#admin-settings-results')).toContainText('Pro');
    await expect(page.locator('#admin-settings-results')).toContainText('50,000 emails limit');
    await expect(page.locator('#admin-settings-results')).not.toContainText('Not available of 50,000 emails');
    await expect(page.locator('#admin-settings-results')).toContainText('Unlimited');
    const resendProvider = page.locator('.admin-plan-usage__provider').filter({ hasText: 'Resend' });
    await expect(resendProvider.getByRole('link', { name: 'Usage' })).toHaveAttribute('href', 'https://resend.com/settings/usage');
    await expect(resendProvider.locator('.admin-plan-usage__links a')).toHaveText(['Usage', 'Manage plan']);
    await expect(page.locator('#admin-settings-results')).not.toContainText('Usage refreshed');
    await selectSettingsSection(page, 'Users');
    const adminUsersEditor = page.locator('[data-settings-path="admin.users"]');
    await expect(adminUsersEditor).toBeVisible();
    await expect(adminUsersEditor.locator('[data-admin-user-card]')).toHaveCount(3);
    const selfAdminUser = adminUsersEditor.locator('[data-admin-user-card]').first();
    await expect(selfAdminUser.locator('[data-admin-user-field="email"]')).toHaveValue('admin@example.com');
    await expect(selfAdminUser.locator('[data-admin-user-field="email"]')).toHaveAttribute('readonly', '');
    await expect(selfAdminUser.locator('[data-admin-user-field="role"]')).toBeDisabled();
    await expect(selfAdminUser.getByRole('button', { name: /Delete admin user admin@example.com/ })).toBeDisabled();
    const otherAdminUser = adminUsersEditor.locator('[data-admin-user-card]').nth(1);
    await expect(otherAdminUser.locator('[data-admin-user-field="role"]')).toBeEnabled();
    await otherAdminUser.locator('[data-admin-user-field="role"]').selectOption('campaign_user');
    const otherAdminCampaigns = otherAdminUser.locator('.admin-settings__user-campaigns .admin-settings__checkbox-list');
    await expect(otherAdminCampaigns.locator('legend')).toContainText('Campaigns');
    await expect(otherAdminCampaigns).toHaveAttribute('aria-labelledby', /admin-user-campaigns-/);
    await expect.poll(async () => {
      const box = await otherAdminUser.locator('[data-admin-user-campaign="hand-relations"]').boundingBox();
      return box?.width || 0;
    }).toBeLessThan(40);
    await otherAdminUser.locator('[data-admin-user-campaign="hand-relations"]').check();
    await expect(otherAdminUser.getByRole('button', { name: /Delete admin user other-admin@example.com/ })).toBeEnabled();
    const campaignAdminUser = adminUsersEditor.locator('[data-admin-user-card]').nth(2);
    await expect(campaignAdminUser.getByRole('button', { name: /Delete admin user creator@example.com/ })).toBeEnabled();
    await adminUsersEditor.getByRole('button', { name: 'Add user' }).click();
    const newAdminUser = adminUsersEditor.locator('[data-admin-user-card]').first();
    await newAdminUser.locator('[data-admin-user-field="name"]').fill('Campaign Editor');
    await newAdminUser.locator('[data-admin-user-field="email"]').fill('editor@example.com');
    await newAdminUser.locator('[data-admin-user-field="role"]').selectOption('campaign_user');
    await newAdminUser.locator('[data-admin-user-campaign="hand-relations"]').check();
    await expect.poll(async () => JSON.parse(await adminUsersEditor.evaluate((element: any) => element.value))[0]).toMatchObject({
      name: 'Campaign Editor',
      email: 'editor@example.com',
      role: 'campaign_user',
      campaigns: ['hand-relations']
    });
    await expect(page.locator('#admin-settings-publish')).toBeHidden();
    await expect(adminUsersEditor.getByRole('button', { name: 'Save users' })).toBeEnabled();
    await adminUsersEditor.getByRole('button', { name: 'Save users' }).click();
    await expect.poll(() => calls.adminUsersSave.length).toBe(1);
    expect(calls.adminUsersSave[0].users[0]).toMatchObject({
      name: 'Campaign Editor',
      email: 'editor@example.com',
      role: 'campaign_user',
      campaigns: ['hand-relations']
    });
    await expect(adminUsersEditor.locator('[data-admin-users-status]')).toContainText('Users saved');
    await expect(adminUsersEditor.getByRole('button', { name: 'Save users' })).toBeDisabled();
    await expect(page.locator('#admin-settings-publish')).toBeHidden();
    await expectNoAxeViolations(page);
    await selectSettingsSection(page, 'Secrets & credentials');
    await expect(page.locator('#admin-settings-publish')).toBeHidden();
    await selectSettingsSection(page, 'Platform');
    await expect(page.locator('#admin-settings-publish')).toBeVisible();
    await selectAdminSection(page, 'Campaigns');
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-campaign-tabs')).toHaveCSS('flex-direction', 'column');
    await expect(page.getByRole('tab', { name: 'Hand Relations', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="settings"]')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(async () => {
      const createButton = await page.locator('#admin-campaign-create').boundingBox();
      const campaignTab = await page.getByRole('tab', { name: 'Hand Relations', exact: true }).boundingBox();
      const sectionTabs = await page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs').boundingBox();
      if (!createButton || !campaignTab || !sectionTabs) return false;
      return createButton.y < campaignTab.y && campaignTab.x < sectionTabs.x;
    }).toBe(true);
    await expect.poll(async () => {
      return page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs').evaluate((element: HTMLElement) => element.scrollWidth <= element.clientWidth + 1);
    }).toBe(true);
    await expect(page.getByRole('button', { name: 'About Goal amount' })).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    const titleBox = await page.locator('[data-settings-path="title"]').boundingBox();
    const creatorNameBox = await page.locator('[data-settings-path="creator_name"]').boundingBox();
    expect(Math.abs((titleBox?.y || 0) - (creatorNameBox?.y || 0))).toBeLessThan(4);
    await expect(page.locator('#admin-campaign-settings-results [data-settings-row-label="State"]')).toContainText(/live/i);
    await expect(page.locator('[data-settings-path="state"][data-settings-campaign="hand-relations"]')).toHaveCount(0);
    await expect(page.locator('#admin-campaign-settings-results [data-settings-row-label="Slug"] output')).toContainText('hand-relations');
    await expect(page.locator('#admin-campaign-settings-results [data-settings-row-label="URL"] output')).toContainText('/campaigns/hand-relations/');
    const goalAmountRow = page.locator('#admin-campaign-settings-results [data-settings-row-label="Goal amount"]').first();
    const goalAmountLabelBox = await goalAmountRow.locator('.admin-settings__label').boundingBox();
    const goalAmountInputBox = await goalAmountRow.locator('[data-settings-path="goal_amount"]').boundingBox();
    expect((goalAmountInputBox?.y || 0)).toBeGreaterThan((goalAmountLabelBox?.y || 0));
    await expect(page.locator('[data-settings-path="start_date"]')).toHaveAttribute('type', 'date');
    const startDateBox = await page.locator('[data-settings-path="start_date"]').boundingBox();
    const goalDeadlineBox = await page.locator('[data-settings-path="goal_deadline"]').boundingBox();
    expect(Math.abs((startDateBox?.y || 0) - (goalDeadlineBox?.y || 0))).toBeLessThan(4);
    await expect(page.locator('[data-settings-path="goal_amount"]')).toHaveAttribute('type', 'number');
    await expect(page.locator('[data-settings-path="goal_amount"]').locator('xpath=preceding-sibling::*[contains(@class, "admin-settings__affix")]')).toContainText('$');
    await page.locator('[data-settings-path="goal_amount"]').fill('26000');
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await page.locator('[data-settings-path="goal_amount"]').fill('25000');
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-content-publish')).toBeDisabled();
    await expect(page.locator('[data-settings-path="slug"][data-settings-campaign="hand-relations"]')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="short_blurb"] em')).toContainText('short');
    const shortBlurbEditor = page.locator('[data-settings-path="short_blurb"]');
    await shortBlurbEditor.locator('.admin-settings__rich-inline-editor em').evaluate((node: HTMLElement) => {
      const textNode = node.firstChild;
      if (!textNode) throw new Error('Expected emphasized short blurb text');
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    await expect(shortBlurbEditor.getByLabel('Italic')).toHaveClass(/is-active/);
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await shortBlurbEditor.locator('.admin-settings__rich-inline-editor').click();
    await page.keyboard.type('x');
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await expect(page.locator('#admin-content-save-draft')).toBeEnabled();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Z' : 'Control+Z');
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-content-publish')).toBeDisabled();
    await expect(page.locator('#admin-content-save-draft')).toBeDisabled();
    const shippingChoices = page.locator('[data-settings-path="shipping_options"]');
    await expect(shippingChoices.getByRole('checkbox', { name: 'Standard', exact: true })).toBeChecked();
    await expect(shippingChoices.getByRole('checkbox', { name: 'Standard', exact: true })).toBeDisabled();
    await expect(shippingChoices.getByRole('checkbox', { name: 'Signature required', exact: true })).toBeChecked();
    await shippingChoices.getByRole('checkbox', { name: 'Adult signature required', exact: true }).check();
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await shippingChoices.getByRole('checkbox', { name: 'Adult signature required', exact: true }).uncheck();
    await expect(page.locator('#admin-content-publish')).toBeDisabled();
    const reportUsers = page.locator('[data-settings-path="runner_report_excluded_emails"]');
    await expect(reportUsers.getByRole('checkbox', { name: 'Assigned runner', exact: true })).toBeChecked();
    await expect(reportUsers.getByRole('checkbox', { name: 'Opted-out runner', exact: true })).not.toBeChecked();
    await expect(reportUsers.getByRole('checkbox')).toHaveCount(2);
    await reportUsers.getByRole('checkbox', { name: 'Assigned runner', exact: true }).uncheck();
    expect(await reportUsers.evaluate((node: any) => node.value)).toBe('assigned@example.com, optedout@example.com, former@example.com');
    await expect(page.locator('#admin-campaign-save')).toBeEnabled();
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await reportUsers.getByRole('checkbox', { name: 'Assigned runner', exact: true }).check();
    await expect(page.locator('#admin-campaign-save')).toBeDisabled();
    await reportUsers.getByRole('checkbox', { name: 'Opted-out runner', exact: true }).check();
    expect(await reportUsers.evaluate((node: any) => node.value)).toBe('former@example.com');
    await reportUsers.getByRole('checkbox', { name: 'Opted-out runner', exact: true }).uncheck();
    await page.locator('[data-settings-path="runner_report_emails"] input[type="email"]').fill('second@example.com,');
    await expect(page.locator('[data-settings-path="runner_report_emails"]')).toContainText('second@example.com');
    const heroImageBox = await page.locator('[data-settings-path="hero_image"]').boundingBox();
    const heroWideBox = await page.locator('[data-settings-path="hero_image_wide"]').boundingBox();
    expect(Math.abs((heroImageBox?.y || 0) - (heroWideBox?.y || 0))).toBeLessThan(4);
    const heroImagePreviewBox = await page.locator('[data-settings-path="hero_image"] .admin-settings__image-preview').boundingBox();
    const heroWidePreviewBox = await page.locator('[data-settings-path="hero_image_wide"] .admin-settings__image-preview').boundingBox();
    const heroImageUploadBox = await page.locator('[data-settings-path="hero_image"] .admin-settings__image-upload').boundingBox();
    const heroWideUploadBox = await page.locator('[data-settings-path="hero_image_wide"] .admin-settings__image-upload').boundingBox();
    expect(Math.abs((heroImagePreviewBox?.y || 0) - (heroWidePreviewBox?.y || 0))).toBeLessThan(4);
    expect(Math.abs((heroImageUploadBox?.y || 0) - (heroWideUploadBox?.y || 0))).toBeLessThan(4);
    expect((heroImageUploadBox?.y || 0)).toBeGreaterThan((heroImagePreviewBox?.y || 0) + (heroImagePreviewBox?.height || 0) - 2);
    expect(Math.abs((heroImagePreviewBox?.width || 0) - (heroImageUploadBox?.width || 0))).toBeLessThan(4);
    const campaignBackgroundBox = await page.locator('[data-settings-path="campaign_background"]').boundingBox();
    const progressBackgroundBox = await page.locator('[data-settings-path="progress_background"]').boundingBox();
    expect(Math.abs((campaignBackgroundBox?.y || 0) - (progressBackgroundBox?.y || 0))).toBeLessThan(4);
    await expect(page.locator('[data-settings-path="hero_video"] video')).toBeVisible();
    await expect(page.locator('[data-settings-path="hero_video"] video source')).toHaveAttribute('src', '/assets/videos/defaults/hand-relations.webm');
    const heroVideoPlayback = await page.locator('[data-settings-path="hero_video"] video').evaluate(async (video: HTMLVideoElement) => {
      video.muted = true;
      video.currentTime = 0;
      await video.play();
      await new Promise((resolve) => window.setTimeout(resolve, 500));
      return {
        paused: video.paused,
        currentTime: video.currentTime,
        ended: video.ended,
        readyState: video.readyState
      };
    });
    expect(heroVideoPlayback.paused).toBe(false);
    expect(heroVideoPlayback.ended).toBe(false);
    expect(heroVideoPlayback.currentTime).toBeGreaterThan(0);
    const heroVideoField = page.locator('[data-settings-path="hero_video"]');
    await heroVideoField.locator('.admin-settings__image-url').fill('https://www.youtube.com/watch?v=XCQWR9cNsgY');
    const heroVideoFacade = heroVideoField.locator('.admin-settings__video-embed-preview .hero__video--youtube-facade');
    await expect(heroVideoFacade).toBeVisible();
    const heroVideoPoster = heroVideoFacade.locator('.hero__video-poster');
    await expect(heroVideoPoster).toHaveAttribute('data-video-thumbnail-fallback', 'https://i.ytimg.com/vi/XCQWR9cNsgY/hqdefault.jpg');
    // The thumbnail fixture decodes as a small placeholder, so load must fall back.
    await expect(heroVideoPoster).toHaveAttribute('src', 'https://i.ytimg.com/vi/XCQWR9cNsgY/hqdefault.jpg');
    const heroVideoFacadeBox = await heroVideoFacade.boundingBox();
    expect(heroVideoFacadeBox?.width || 0).toBeGreaterThan(100);
    expect(heroVideoFacadeBox?.height || 0).toBeGreaterThan(50);
    await page.locator('[data-settings-video-upload-input]').setInputFiles({
      name: 'hero.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from('video')
    });
    await expect.poll(() => calls.imageUpload.at(-1)?.contentType).toBe('video/mp4');
    expect(calls.imageUpload.at(-1)).toMatchObject({ size: '5', bytes: 5, campaignSlug: 'hand-relations' });
    expect(calls.imageUpload.at(-1)?.content).toBeUndefined();
    await expect(page.locator('[data-settings-path="hero_video"] video source')).toHaveAttribute('src', '/assets/videos/campaigns/hand-relations/video-e2e.mp4');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]').click();
    const featuredTier = page.locator('[data-settings-path="featured_tier_id"]');
    await expect(featuredTier).toBeVisible();
    await expect(featuredTier).toHaveValue('frame-slot');
    await expect(featuredTier.locator('option')).toHaveText(['None', '$5 - Buy 1 Frame (frame-slot)']);
    const tiersFieldLabels = page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="tiers"] .admin-settings__field-stack > .admin-settings__label');
    await expect(tiersFieldLabels).toHaveCount(1);
    await expect(tiersFieldLabels).toContainText('Featured tier');
    await expect(page.locator('[data-settings-path="tiers"][data-settings-campaign="hand-relations"]')).toBeVisible();
    await expect(page.locator('[data-settings-path="tiers"][data-settings-campaign="hand-relations"] img').first()).toHaveAttribute('src', /tier-frame/);
    const tierEditor = page.locator('[data-settings-path="tiers"][data-settings-campaign="hand-relations"]');
    await expect.poll(async () => {
      const panel = await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="tiers"]').boundingBox();
      const editor = await tierEditor.boundingBox();
      const card = await tierEditor.locator('.admin-settings__product-card').first().boundingBox();
      if (!panel || !editor || !card) return false;
      return editor.width >= panel.width * 0.85 && card.width >= editor.width * 0.9;
    }).toBe(true);
    await expect(tierEditor.locator(':scope > .btn').first()).toHaveText('Add item');
    await expect.poll(async () => {
      const card = await tierEditor.locator('.admin-settings__product-card').first().boundingBox();
      const moveButton = await tierEditor.getByLabel('Move item up').first().boundingBox();
      const name = await tierEditor.locator('[data-collection-field="name"]').first().boundingBox();
      if (!card || !moveButton || !name) return false;
      return moveButton.y < name.y && moveButton.x > card.x + card.width / 2;
    }).toBe(true);
    await expect(tierEditor.getByLabel('Move item up').first()).toBeDisabled();
    await expect(tierEditor.getByLabel('Move item down').first()).toBeDisabled();
    await tierEditor.locator(':scope > .btn').first().click();
    await tierEditor.locator('[data-collection-field="name"]').first().fill('Reorder Test Tier');
    await expect.poll(async () => {
      const value = await tierEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].name;
    }).toBe('Reorder Test Tier');
    await tierEditor.getByLabel('Move item down').first().click();
    await tierEditor.getByRole('button', { name: 'Delete' }).last().click();
    await expect(tierEditor.locator('.admin-settings__product-card')).toHaveCount(1);
    await expect.poll(async () => tierEditor.locator('.admin-settings__help-button').count()).toBeGreaterThanOrEqual(10);
    await expect(tierEditor.locator('[data-collection-derived-id]').first()).toContainText('frame-slot');
    await expect(tierEditor.getByRole('textbox', { name: 'ID' })).toHaveCount(0);
    await expect(tierEditor.locator('[data-collection-field="description"]')).toContainText('Sponsor a frame.');
    await expect(tierEditor.getByRole('spinbutton', { name: 'Price (USD)' }).first()).toHaveValue('5');
    await expect(tierEditor.getByRole('button', { name: 'About Quantity limit' })).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(tierEditor.getByText(/For non-stackable tiers/)).toBeAttached();
    await expect.poll(async () => {
      const card = tierEditor.locator('[data-campaign-collection-card]').first();
      const bounds = await card.evaluate((element) => {
        function rectFor(selector: string) {
          const field = element.querySelector(selector);
          const wrap = field?.closest('.admin-settings__product-field, .admin-settings__product-image');
          if (!(wrap instanceof HTMLElement)) return null;
          const rect = wrap.getBoundingClientRect();
          return { x: rect.x, y: rect.y };
        }
        return {
          name: rectFor('[data-collection-field="name"]'),
          id: rectFor('[data-collection-derived-id]'),
          description: rectFor('[data-collection-field="description"]'),
          image: rectFor('[data-collection-field="image"]'),
          price: rectFor('[data-collection-field="price"]'),
          threshold: rectFor('[data-collection-field="requires_threshold"]'),
          category: rectFor('[data-collection-field="category"]'),
          stackable: rectFor('[data-collection-field="stackable"]'),
          quantityLimit: rectFor('[data-collection-field="limit_total"]'),
          lateSupport: rectFor('[data-collection-field="late_support"]')
        };
      });
      const { name, id, description, image, price, threshold, category, stackable, quantityLimit, lateSupport } = bounds;
      if (!name || !id || !description || !image || !price || !threshold || !category || !stackable || !quantityLimit || !lateSupport) return false;
      return Math.abs(name.y - id.y) < 8
        && Math.abs(description.y - image.y) < 8
        && Math.abs(price.y - threshold.y) < 8
        && Math.abs(category.y - stackable.y) < 8
        && Math.abs(quantityLimit.y - lateSupport.y) < 8
        && description.y > name.y
        && price.y > description.y
        && category.y > price.y
        && quantityLimit.y > category.y;
    }).toBe(true);
    await expect.poll(async () => {
      const card = tierEditor.locator('[data-campaign-collection-card]').first();
      return card.evaluate((element) => {
        const descriptionLabel = element.querySelector('[data-collection-field="description"]')?.closest('.admin-settings__product-field')?.querySelector('.admin-settings__product-label');
        const imageLabel = element.querySelector('[data-collection-field="image"]')?.closest('.admin-settings__product-image')?.querySelector('.admin-settings__product-label');
        const toolbar = element.querySelector('[data-collection-field="description"] .admin-settings__rich-inline-toolbar');
        const editor = element.querySelector('[data-collection-field="description"] .admin-settings__rich-inline-editor');
        if (!(descriptionLabel instanceof HTMLElement) || !(imageLabel instanceof HTMLElement) || !(toolbar instanceof HTMLElement) || !(editor instanceof HTMLElement)) return false;
        const descriptionLabelBox = descriptionLabel.getBoundingClientRect();
        const imageLabelBox = imageLabel.getBoundingClientRect();
        const toolbarBox = toolbar.getBoundingClientRect();
        const editorBox = editor.getBoundingClientRect();
        return Math.abs(descriptionLabelBox.y - imageLabelBox.y) < 8 && toolbarBox.height < 56 && editorBox.height > 180;
      });
    }).toBe(true);
    const tierDescriptionEditor = tierEditor.locator('[data-collection-field="description"]').first();
    await tierDescriptionEditor.locator('.admin-settings__rich-inline-editor strong').evaluate((node: HTMLElement) => {
      const textNode = node.firstChild;
      if (!textNode) throw new Error('Expected bold tier description text');
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    await expect(tierDescriptionEditor.getByLabel('Bold')).toHaveClass(/is-active/);
    await tierDescriptionEditor.locator('.admin-settings__rich-inline-editor').evaluate((editor: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(editor);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
      const data = new DataTransfer();
      data.setData('text/html', '<b style="font-weight:normal"><p>Regular text with <span style="font-weight: 700;">Word bold paste</span></p></b>');
      editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    });
    await expect(tierDescriptionEditor.locator('.admin-settings__rich-inline-editor strong')).toContainText('Word bold paste');
    await expect.poll(async () => {
      const value = await tierEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].description;
    }).toContain('Regular text with **Word bold paste**');
    await expect(tierEditor.getByRole('button', { name: 'About Category' })).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(tierEditor.getByRole('spinbutton', { name: 'Quantity limit' }).first()).toBeVisible();
    await expect(tierEditor.locator('[data-collection-field="remaining"]')).toHaveCount(0);
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="support_items"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="support_items"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="support_items"][data-settings-campaign="hand-relations"]')).toBeVisible();
    const supportItemsEditor = page.locator('[data-settings-path="support_items"][data-settings-campaign="hand-relations"]');
    await expect(supportItemsEditor.locator('.admin-settings__help-button')).toHaveCount(7);
    await expect(supportItemsEditor.getByLabel('Move item up').first()).toBeDisabled();
    await expect(supportItemsEditor.getByLabel('Move item down').first()).toBeDisabled();
    await expect(supportItemsEditor.getByRole('textbox', { name: 'Name' })).toHaveValue('Location Scouting');
    await expect(supportItemsEditor.locator('[data-collection-derived-id]').first()).toContainText('location-scouting');
    await expect(supportItemsEditor.getByRole('textbox', { name: 'ID' })).toHaveCount(0);
    await expect(supportItemsEditor.getByRole('textbox', { name: 'Description' }).first()).toHaveValue('travel + permits');
    await expect.poll(async () => {
      const card = supportItemsEditor.locator('[data-campaign-collection-card]').first();
      const bounds = await card.evaluate((element) => {
        function rectFor(selector: string) {
          const field = element.querySelector(selector);
          const wrap = field?.closest('.admin-settings__product-field');
          if (!(wrap instanceof HTMLElement)) return null;
          const rect = wrap.getBoundingClientRect();
          return { x: rect.x, y: rect.y };
        }
        return {
          name: rectFor('[data-collection-field="label"]'),
          id: rectFor('[data-collection-derived-id]'),
          description: rectFor('[data-collection-field="need"]'),
          target: rectFor('[data-collection-field="target"]'),
          lateSupport: rectFor('[data-collection-field="late_support"]'),
          category: rectFor('[data-collection-field="category"]')
        };
      });
      const { name, id, description, target, lateSupport, category } = bounds;
      if (!name || !id || !description || !target || !lateSupport || !category) return false;
      return Math.abs(name.y - id.y) < 8
        && Math.abs(description.y - target.y) < 8
        && Math.abs(lateSupport.y - category.y) < 8
        && description.y > name.y
        && lateSupport.y > description.y;
    }).toBe(true);
    await expect.poll(async () => {
      const add = await supportItemsEditor.getByRole('button', { name: 'Add item' }).boundingBox();
      const remove = await supportItemsEditor.getByRole('button', { name: 'Delete' }).first().boundingBox();
      if (!add || !remove) return false;
      return Math.abs(add.height - remove.height) < 1;
    }).toBe(true);
    await supportItemsEditor.getByRole('textbox', { name: 'Name' }).fill('Location Scouting Updated');
    await expect(supportItemsEditor.locator('[data-collection-derived-id]').first()).toContainText('location-scouting');
    await expect(supportItemsEditor.getByRole('spinbutton', { name: 'Target (USD)' }).first()).toHaveValue('1000');
    await supportItemsEditor.getByRole('button', { name: 'Add item' }).click();
    await supportItemsEditor.getByRole('textbox', { name: 'Name' }).first().fill('New Support Need');
    await expect(supportItemsEditor.locator('[data-collection-derived-id]').first()).toContainText('new-support-need');
    await expect(supportItemsEditor.locator('select[data-collection-field="shipping_preset"]').first()).toBeVisible();
    await supportItemsEditor.locator('select[data-collection-field="category"]').first().selectOption('digital');
    await expect(supportItemsEditor.locator('select[data-collection-field="shipping_preset"]').first()).toBeHidden();
    await supportItemsEditor.locator('select[data-collection-field="category"]').first().selectOption('physical');
    await expect(supportItemsEditor.locator('select[data-collection-field="shipping_preset"]').first()).toBeVisible();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]')).toHaveText('Content');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="campaign_add_ons"]')).toHaveText('Add-Ons');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="stretch_goals"]')).toHaveText('Stretch Goals');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="ongoing_items"]')).toHaveText('Ongoing Items');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="campaign_add_ons"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="campaign_add_ons"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    const campaignAddOnsEditor = page.locator('[data-settings-path="campaign_add_ons"][data-settings-campaign="hand-relations"]');
    await expect(campaignAddOnsEditor).toBeVisible();
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-field="name"]').first()).toHaveValue('Poster Pack');
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-derived-id]').first()).toContainText('poster-pack');
    await expect(campaignAddOnsEditor.locator('input[type="text"][data-add-on-product-field="id"]')).toHaveCount(0);
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-row]').first()).toBeVisible();
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-field="label"]').first()).toHaveValue('Matte', { timeout: 10000 });
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-derived-id]').first()).toContainText('matte');
    await expect(campaignAddOnsEditor.locator('input[type="text"][data-add-on-variant-field="id"]')).toHaveCount(0);
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-row]').first().locator(':scope > .admin-settings__variant-field').nth(0)).toContainText('Label');
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-row]').first().locator(':scope > .admin-settings__variant-field').nth(1)).toContainText('ID');
    await expect.poll(async () => {
      return campaignAddOnsEditor.locator('.admin-settings__variants').first().evaluate((element: Element) => {
        const add = Array.from(element.children).find((child) => child.textContent?.trim() === 'Add variant');
        const rows = element.querySelector('.admin-settings__variant-list');
        return Boolean(add && rows && (add.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING));
      });
    }).toBe(true);
    await expect.poll(async () => {
      return campaignAddOnsEditor.locator('[data-add-on-variant-row]').first().evaluate((row: Element) => {
        const cells = Array.from(row.querySelectorAll(':scope > .admin-settings__variant-field'));
        const remove = row.querySelector(':scope > button');
        if (cells.length < 4 || !(remove instanceof HTMLElement)) return false;
        const columns = getComputedStyle(row).gridTemplateColumns.split(' ').filter(Boolean);
        const removeStyle = getComputedStyle(remove);
        const labels = cells.map((cell) => cell.querySelector('.admin-settings__product-label')?.getBoundingClientRect());
        const widths = columns.map((column) => Number.parseFloat(column));
        const derived = row.querySelector('[data-add-on-variant-derived-id]')?.getBoundingClientRect();
        const price = row.querySelector('[data-add-on-variant-field="price"]')?.getBoundingClientRect();
        const inventory = row.querySelector('[data-add-on-variant-field="inventory"]')?.getBoundingClientRect();
        if (labels.some((label) => !label)) return false;
        return columns.length === 4
          && widths.every((width) => Math.abs(width - widths[0]) < 2)
          && removeStyle.gridColumnStart === '1'
          && removeStyle.gridColumnEnd === '-1'
          && Math.abs((labels[0]?.y || 0) - (labels[1]?.y || 0)) < 4
          && Math.abs((labels[0]?.y || 0) - (labels[2]?.y || 0)) < 4
          && Math.abs((labels[0]?.y || 0) - (labels[3]?.y || 0)) < 4
          && Boolean(derived && price && inventory
            && Math.abs((derived.y + derived.height / 2) - (price.y + price.height / 2)) < 4
            && Math.abs((derived.y + derived.height / 2) - (inventory.y + inventory.height / 2)) < 4)
          && cells.every((cell) => cell.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
    }).toBe(true);
    await expect.poll(async () => {
      const card = campaignAddOnsEditor.locator('[data-add-on-product-card]').first();
      const name = await card.locator('[data-add-on-product-field="name"]').boundingBox();
      const id = await card.locator('[data-add-on-product-derived-id]').boundingBox();
      if (!name || !id) return false;
      return Math.abs(name.y - id.y) < 8 && name.x < id.x;
    }).toBe(true);
    await expect.poll(async () => {
      const card = campaignAddOnsEditor.locator('[data-add-on-product-card]').first();
      const description = await card.locator('[data-add-on-product-field="description"]').evaluate((element: Element) => {
        const rect = element.closest('.admin-settings__product-field')?.getBoundingClientRect();
        return rect ? { x: rect.x, y: rect.y } : null;
      });
      const image = await card.locator('[data-add-on-product-field="image_url"]').evaluate((element: Element) => {
        const rect = element.getBoundingClientRect();
        return { x: rect.x, y: rect.y };
      });
      if (!description || !image) return false;
      return Math.abs(description.y - image.y) < 12 && description.x < image.x;
    }).toBe(true);
    await expect.poll(async () => {
      const card = campaignAddOnsEditor.locator('[data-add-on-product-card]').first();
      const source = await card.locator('[data-add-on-product-field="source_url"]').boundingBox();
      const variantOptionName = await card.locator('[data-add-on-product-field="variant_option_name"]').boundingBox();
      if (!source || !variantOptionName) return false;
      return Math.abs(source.y - variantOptionName.y) < 8 && source.x < variantOptionName.x;
    }).toBe(true);
    for (const label of ['ID', 'Name', 'Description', 'Image', 'Price', 'Category', 'Shipping preset', 'Inventory', 'Source URL', 'Variant option name', 'Variants', 'Label']) {
      await expect(campaignAddOnsEditor.getByRole('button', { name: `About ${label}` }).first()).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    }
    await campaignAddOnsEditor.locator('[data-add-on-variant-field="label"]').first().fill('Matte Updated');
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-derived-id]').first()).toContainText('matte');
    await campaignAddOnsEditor.locator('[data-add-on-variant-field="label"]').first().fill('Matte');
    await campaignAddOnsEditor.getByRole('button', { name: 'Add variant' }).first().click();
    await campaignAddOnsEditor.locator('[data-add-on-variant-field="label"]').first().fill('Gloss Finish');
    await expect(campaignAddOnsEditor.locator('[data-add-on-variant-derived-id]').first()).toContainText('gloss-finish');
    await campaignAddOnsEditor.getByRole('button', { name: 'Delete variant' }).first().click();
    await campaignAddOnsEditor.locator('[data-add-on-product-field="name"]').first().fill('Poster Pack Updated');
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-derived-id]').first()).toContainText('poster-pack');
    await campaignAddOnsEditor.getByRole('button', { name: 'Add product' }).click();
    await campaignAddOnsEditor.locator('[data-add-on-product-field="name"]').first().fill('Digital Extras');
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-derived-id]').first()).toContainText('digital-extras');
    await campaignAddOnsEditor.getByRole('button', { name: /Delete product/ }).first().click();
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-field="shipping_preset"]').first()).toBeVisible();
    await campaignAddOnsEditor.locator('[data-add-on-product-field="category"]').first().selectOption('digital');
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-field="shipping_preset"]').first()).toBeHidden();
    await campaignAddOnsEditor.locator('[data-add-on-product-field="category"]').first().selectOption('physical');
    await expect(campaignAddOnsEditor.locator('[data-add-on-product-field="shipping_preset"]').first()).toBeVisible();
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="stretch_goals"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="stretch_goals"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="stretch_goals"][data-settings-campaign="hand-relations"]')).toBeVisible();
    await expect(page.locator('[data-settings-path="stretch_goals"][data-settings-campaign="hand-relations"] [data-collection-field="title"]').first()).toHaveValue('Festival cut');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="ongoing_items"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="ongoing_items"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="ongoing_items"][data-settings-campaign="hand-relations"]')).toBeVisible();
    await expect(page.locator('[data-settings-path="ongoing_items"][data-settings-campaign="hand-relations"] [data-collection-field="label"]').first()).toHaveValue('Post-production');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="decisions"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="decisions"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="decisions"][data-settings-campaign="hand-relations"]')).toBeVisible();
    const decisionsEditor = page.locator('[data-settings-path="decisions"][data-settings-campaign="hand-relations"]');
    await expect(decisionsEditor.locator('.admin-settings__help-button')).toHaveCount(7);
    await expect(decisionsEditor.locator('[data-collection-derived-id]').first()).toContainText('poster');
    await expect(decisionsEditor.getByRole('textbox', { name: 'ID' })).toHaveCount(0);
    await expect(decisionsEditor.locator('select[data-collection-field="eligible"]').first()).toHaveValue('backers');
    await expect(decisionsEditor.locator('select[data-collection-field="eligible"] option')).toHaveText(['Campaign supporters', 'Charged campaign supporters']);
    await expect(decisionsEditor.locator('select[data-collection-field="status"]')).toHaveCount(0);
    await expect(decisionsEditor.locator('[data-decision-derived-status]').first()).toContainText('Closed');
    await decisionsEditor.locator('[data-collection-field="deadline"]').first().fill('2027-01-10');
    await expect(decisionsEditor.locator('[data-decision-derived-status]').first()).toContainText('Open');
    await expect(decisionsEditor.locator('[data-decision-option-row]')).toHaveCount(2);
    await expect(decisionsEditor.locator('[data-decision-option-field="label"]').first()).toHaveValue('A');
    await expect.poll(async () => {
      return decisionsEditor.locator('[data-decision-option-row]').first().evaluate((row) => {
        const label = row.querySelector('[data-decision-option-field="label"]')?.closest('.admin-settings__variant-field');
        const preview = row.querySelector('.admin-settings__image-preview');
        const upload = row.querySelector('.admin-settings__image-upload');
        const uploadButton = row.querySelector('.admin-settings__image-upload .btn');
        const remove = row.querySelector('.admin-settings__decision-option-delete');
        if (!(label instanceof HTMLElement) || !(preview instanceof HTMLElement) || !(upload instanceof HTMLElement) || !(uploadButton instanceof HTMLElement) || !(remove instanceof HTMLElement)) return false;
        const rowBox = row.getBoundingClientRect();
        const labelBox = label.getBoundingClientRect();
        const previewBox = preview.getBoundingClientRect();
        const uploadBox = upload.getBoundingClientRect();
        const uploadButtonBox = uploadButton.getBoundingClientRect();
        const removeBox = remove.getBoundingClientRect();
        const sameColumn = [labelBox, previewBox, uploadBox, removeBox].every((box) => Math.abs(box.left - rowBox.left) < 4 && Math.abs(box.width - rowBox.width) < 8);
        return sameColumn
          && labelBox.bottom <= previewBox.top
          && previewBox.bottom <= uploadBox.top
          && uploadBox.bottom <= removeBox.top
          && Math.abs(uploadButtonBox.height - removeBox.height) < 1;
      });
    }).toBe(true);
    const decisionOptionPreviewBox = await decisionsEditor.locator('[data-decision-option-row] .admin-settings__image-preview').first().boundingBox();
    expect(Math.abs((decisionOptionPreviewBox?.height || 0) - (heroImagePreviewBox?.height || 0))).toBeLessThan(4);
    await expect(decisionsEditor.locator('[data-decision-option-field="image"] img').first()).toHaveAttribute('src', /poster-a/);
    await decisionsEditor.locator('[data-decision-option-image-upload]').first().setInputFiles({
      name: 'decision-option.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgo=', 'base64')
    });
    await expect.poll(() => calls.imageUpload.some((call: any) => call.kind === 'decision-option')).toBe(true);
    expect(calls.imageUpload.find((call: any) => call.kind === 'decision-option')).toMatchObject({ filename: 'decision-option.png', contentType: 'image/png', kind: 'decision-option' });
    await expect.poll(async () => {
      const value = await decisionsEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].options[0].image;
    }).toBe('/assets/images/campaigns/hand-relations/decision-option-e2e.png');
    await decisionsEditor.getByRole('button', { name: 'Add option' }).click();
    await decisionsEditor.locator('[data-decision-option-field="label"]').last().fill('C');
    await expect.poll(async () => {
      const value = await decisionsEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].options.at(-1).label;
    }).toBe('C');
    await decisionsEditor.getByRole('button', { name: 'Delete option' }).last().click();
    await expect(decisionsEditor.getByLabel('Move item up').first()).toBeDisabled();
    await expect(decisionsEditor.getByLabel('Move item down').first()).toBeDisabled();
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="diary"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="diary"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    await expect(page.locator('[data-settings-path="diary"][data-settings-campaign="hand-relations"]')).toBeVisible();
    const diaryEditor = page.locator('[data-settings-path="diary"][data-settings-campaign="hand-relations"]');
    await expect(diaryEditor.locator('.admin-settings__help-button')).toHaveCount(8);
    await expect(diaryEditor.locator('[data-collection-field="title"]').first()).toHaveValue('Campaign page live!');
    const diaryDateInput = diaryEditor.locator('input[type="datetime-local"]').first();
    await expect(diaryDateInput).toHaveAttribute('type', 'datetime-local');
    await expect(diaryDateInput).toHaveValue('2025-10-18T12:00');
    const diaryPhaseSelect = diaryEditor.locator('select[data-collection-field="phase"]').first();
    await expect(diaryPhaseSelect).toHaveValue('fundraising');
    await diaryPhaseSelect.selectOption('production');
    await expect(diaryPhaseSelect).toHaveValue('production');
    await expect.poll(async () => {
      const value = await diaryEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].phase;
    }).toBe('production');
    await diaryDateInput.fill('2025-10-19T14:30');
    await expect.poll(async () => {
      const value = await diaryEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].date;
    }).toBe('2025-10-19T14:30-06:00');
    const diaryContentEditor = diaryEditor.locator('[data-diary-content-editor]').first();
    await expect.poll(async () => {
      const chrome = diaryContentEditor.locator('.admin-content-block__chrome').first();
      const typeBox = await chrome.locator('.admin-content-block__toolbar-group--type').boundingBox();
      const actionsBox = await chrome.locator('.admin-content-block__toolbar-group--block-actions').boundingBox();
      const formatBox = await chrome.locator('.admin-content-block__actions').boundingBox();
      if (!typeBox || !actionsBox || !formatBox) return false;
      const actionsRight = actionsBox.x + actionsBox.width;
      const formatRight = formatBox.x + formatBox.width;
      return Math.abs(typeBox.y - actionsBox.y) < 4
        && actionsBox.x > typeBox.x
        && formatBox.y > typeBox.y + typeBox.height - 2
        && Math.abs(actionsRight - formatRight) < 4;
    }).toBe(true);
    await expect(diaryContentEditor.locator('[data-content-field="body"]').first()).toContainText('We launched.');
    await expect(diaryContentEditor.locator('[data-content-field="body"]').first()).toHaveCSS('text-transform', 'none');
    await expect(diaryContentEditor.locator('[data-content-field="body"]').first()).not.toHaveCSS('font-weight', '700');
    await expect(diaryContentEditor.locator('[data-content-field="body"] strong').first()).toContainText('We launched.');
    await expect(diaryContentEditor.locator('[data-content-field="body"] ul')).toBeVisible();
    await expect(diaryContentEditor.locator('[data-content-field="body"] li').first()).toContainText('$1');
    await expect(diaryContentEditor.getByLabel('Unordered list').first()).toBeVisible();
    await expect(diaryContentEditor.getByLabel('Numbered list').first()).toBeVisible();
    const diaryTopInsert = diaryContentEditor.locator('.admin-content-insert').first();
    await diaryTopInsert.hover({ position: { x: 8, y: 14 } });
    await diaryTopInsert.getByLabel('Add content block').click();
    await expect(diaryContentEditor.locator('.content-block')).toHaveCount(2);
    const insertedDiaryBody = diaryContentEditor.locator('[data-content-index="0"][data-content-field="body"]');
    await expect(insertedDiaryBody).toBeFocused();
    await expect(insertedDiaryBody.locator('p')).toHaveCount(1);
    const insertedDiaryTypography = await insertedDiaryBody.locator('p').evaluate((element) => {
      const style = window.getComputedStyle(element);
      return { fontSize: style.fontSize, lineHeight: style.lineHeight };
    });
    const existingDiaryTypography = await diaryContentEditor.locator('[data-content-index="1"][data-content-field="body"] p').first().evaluate((element) => {
      const style = window.getComputedStyle(element);
      return { fontSize: style.fontSize, lineHeight: style.lineHeight };
    });
    expect(insertedDiaryTypography).toEqual(existingDiaryTypography);
    // Blank editing placeholders stay visible but must not become invalid saved blocks.
    await expect.poll(async () => {
      const value = await diaryEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].content.length;
    }).toBe(1);
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toBeDisabled();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Z' : 'Control+Z');
    await expect(diaryContentEditor.locator('.content-block')).toHaveCount(1);
    await expect(page.locator('#admin-content-preview')).toHaveCount(0);
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toBeDisabled();
    await diaryContentEditor.locator('[data-content-field="body"]').first().fill('Diary WYSIWYG update');
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toHaveClass(/is-dirty/);
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toBeEnabled();
    await expect.poll(async () => {
      const value = await diaryEditor.evaluate((element: any) => element.value);
      return JSON.parse(value)[0].content[0].body;
    }).toBe('**Diary WYSIWYG update**');
    await diaryEditor.getByRole('button', { name: 'Save draft' }).first().click();
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toBeDisabled();
    await diaryContentEditor.locator('[data-content-field="body"]').first().evaluate((editor: HTMLElement) => {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node && !(node.textContent || '').includes('Diary WYSIWYG update')) node = walker.nextNode();
      if (!node) throw new Error('Expected diary text node');
      const range = document.createRange();
      range.setStart(node, 'Diary'.length);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
    });
    await page.keyboard.type(' ');
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toBeEnabled();
    await page.keyboard.press('Backspace');
    await expect(diaryEditor.getByRole('button', { name: 'Save draft' }).first()).toBeDisabled();
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]').click();
    const tierShippingPreset = tierEditor.locator('select[data-collection-field="shipping_preset"]').first();
    const tierShippingFields = tierEditor.locator('[data-collection-shipping-fields]').first();
    await expect(tierShippingPreset).toBeHidden();
    await expect(tierShippingFields).toBeHidden();
    await tierEditor.locator('[data-collection-field="category"]').first().selectOption('physical');
    await expect(tierShippingPreset).toBeVisible();
    await expect(tierShippingFields).toBeVisible();
    await expect(tierEditor.getByRole('spinbutton', { name: 'Quantity limit' }).first()).toBeVisible();
    await tierEditor.locator('[data-collection-field="category"]').first().selectOption('digital');
    await expect(tierShippingPreset).toBeHidden();
    await expect(tierShippingFields).toBeHidden();
    await expect(tierEditor.getByRole('spinbutton', { name: 'Quantity limit' }).first()).toBeVisible();
    await page.locator('[data-settings-path="tiers"][data-settings-campaign="hand-relations"] [data-collection-field="name"]').first().fill('Buy One Frame Updated');
    await selectAdminSection(page, 'Settings');
    await selectSettingsSection(page, 'Debug');
    await expect(page.locator('[data-settings-path="debug.console_logging_enabled"]')).toHaveValue('true');
    await page.locator('[data-settings-path="debug.verbose_console_logging"]').selectOption('false');
    await selectSettingsSection(page, 'Design');
    await expect(page.locator('[data-settings-path="platform.logo_path"] img')).toHaveAttribute('src', /dust-wave-square/);
    await expect(page.locator('[data-logo-path-input]')).toHaveCount(0);
    await page.locator('[data-logo-upload-input]').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgo=', 'base64')
    });
    await expect.poll(() => calls.logoUpload.length).toBe(1);
    expect(calls.logoUpload[0]).toMatchObject({ filename: 'logo.png', contentType: 'image/png' });
    await expect(page.locator('[data-settings-path="platform.logo_path"] img')).toHaveAttribute('src', /^blob:/);
    await expect(page.locator('[data-settings-path="design.color_text"]')).toHaveAttribute('type', 'color');
    await selectSettingsSection(page, 'Platform');
    await page.locator('[data-settings-path="platform.name"]').fill('The Pool Updated');
    await page.locator('[data-settings-path="platform.timezone"]').selectOption('Europe/London');
    await selectSettingsSection(page, 'Tax');
    await page.locator('[data-settings-path="tax.provider"]').selectOption('offline_rules');
    await selectSettingsSection(page, 'Pricing');
    await page.locator('[data-settings-path="pricing.sales_tax_rate"]').fill('8.125');
    await selectSettingsSection(page, 'Campaign runner reports');
    await page.locator('[data-settings-path="reports.campaign_runner.send_hour"]').fill('09:30');
    await selectAdminSection(page, 'Add-ons');
    await expect(page.locator('#admin-addons-results [data-settings-path="add_ons.enabled"]')).toHaveValue('true');
    await expect(page.locator('#admin-addons-results [data-settings-row-label="Low stock threshold"]')).toBeVisible();
    await expect(page.locator('#admin-addons-results [data-settings-row-label="Products"]')).toBeVisible();
    await page.locator('#admin-addons-results [data-settings-path="add_ons.enabled"]').selectOption('false');
    await expect(page.locator('#admin-addons-results [data-settings-row-label="Low stock threshold"]')).toBeHidden();
    await expect(page.locator('#admin-addons-results [data-settings-row-label="Products"]')).toBeHidden();
    await page.locator('#admin-addons-results [data-settings-path="add_ons.enabled"]').selectOption('true');
    await expect(page.locator('#admin-addons-results [data-settings-row-label="Low stock threshold"]')).toBeVisible();
    await expect(page.locator('#admin-addons-results [data-settings-path="add_ons.low_stock_threshold"]')).toHaveValue('5');
    await page.locator('#admin-addons-results [data-settings-path="add_ons.low_stock_threshold"]').fill('4');
    await expect(page.locator('#admin-addons-results [data-add-on-product-field="name"]').first()).toHaveValue('DUST WAVE Sticker');
    await expect(page.locator('#admin-addons-results [data-add-on-product-field="image_url"] img').first()).toHaveAttribute('src', /sticker/);
    await page.locator('#admin-addons-results [data-add-on-product-image-upload]').first().setInputFiles({
      name: 'add-on.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgo=', 'base64')
    });
    await expect.poll(() => calls.imageUpload.some((call: any) => call.kind === 'add-on')).toBe(true);
    expect(calls.imageUpload.find((call: any) => call.kind === 'add-on')).toMatchObject({ filename: 'add-on.png', contentType: 'image/png', kind: 'add-on' });
    await expect(page.locator('#admin-addons-results [data-add-on-product-field="image_url"] img').first()).toHaveAttribute('src', /^blob:/);
    await page.locator('#admin-addons-results [data-add-on-product-field="name"]').first().fill('DUST WAVE Sticker Updated');
    await expect(page.locator('#admin-addons-results [data-add-on-product-field="shipping_preset"]').first()).toHaveValue('sticker');
    await page.locator('#admin-addons-results [data-add-on-product-field="shipping_preset"]').first().selectOption('tshirt');
    await expect(page.locator('#admin-addons-results [data-add-on-variant-field="label"]').first()).toHaveValue('Small');
    await page.getByRole('button', { name: 'Add product' }).click();
    const newPlatformAddOn = page.locator('#admin-addons-results [data-add-on-product-card]').first();
    await newPlatformAddOn.locator('[data-add-on-product-field="name"]').fill('Digital Zine');
    await expect(newPlatformAddOn.locator('[data-add-on-product-derived-id]')).toContainText('digital-zine');
    await newPlatformAddOn.locator('[data-add-on-product-field="description"]').fill('Downloadable launch zine.');
    await newPlatformAddOn.locator('[data-add-on-product-field="price"]').fill('5');
    await newPlatformAddOn.locator('[data-add-on-product-field="category"]').selectOption('digital');
    await expect(page.getByRole('button', { name: 'Validate changes' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Load settings' })).toHaveCount(0);
    page.once('dialog', (dialog) => {
      expect(dialog.message()).toContain('They may take a few minutes to appear.');
      dialog.accept();
    });
    await expect(page.locator('#admin-addons-publish')).toBeEnabled();
    await page.locator('#admin-addons-publish').click();
    await expect.poll(() => calls.settingsPreview.length).toBe(1);
    await expect(page.locator('#admin-addons-status')).toContainText('Changes published');
    await expect.poll(() => calls.settingsPublish.length).toBe(1);
    expect(calls.settingsPublish[0].changes[0]).toMatchObject({ path: 'platform.name', value: 'The Pool Updated' });
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'platform.timezone', value: 'Europe/London' }));
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'pricing.sales_tax_rate', value: '0.08125' }));
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'tax.provider', value: 'offline_rules' }));
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'reports.campaign_runner.send_hour', value: '9' }));
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'reports.campaign_runner.send_minute', value: '30' }));
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'platform.logo_path', value: '/assets/images/defaults/logo-e2e.png' }));
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'debug.verbose_console_logging', value: 'false' }));
    expect(calls.settingsPublish[0].changes).not.toContainEqual(expect.objectContaining({ path: 'slug' }));
    expect(calls.settingsPublish[0].changes).not.toContainEqual(expect.objectContaining({ path: 'admin.users' }));
    expect(calls.settingsPublish[0].changes.some((change: any) => change.campaignSlug)).toBe(false);
    expect(calls.projectPublish).toHaveLength(0);
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'add_ons.low_stock_threshold', value: '4' }));
    const addOnProductsChange = calls.settingsPublish[0].changes.find((change: any) => change.path === 'add_ons.products');
    expect(JSON.parse(addOnProductsChange.value)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'dust-wave-sticker', name: 'DUST WAVE Sticker Updated', image_url: '/assets/images/add-ons/add-on-e2e.png', shipping_preset: 'tshirt' }),
      expect.objectContaining({ id: 'digital-zine', name: 'Digital Zine', category: 'digital', price: 5 })
    ]));
    await page.locator('#admin-tab-settings').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Add-ons', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Campaigns', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-admin-tabs] > .admin-tabs__list').getByRole('tab', { name: 'Analytics', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: 'Refresh' })).toHaveCount(0);

    await expectNoAxeViolations(page);
  });

  test('restores the last allowed dashboard tab and subtab after session reload', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await selectSettingsSection(page, 'Advanced performance');
    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]')).toHaveAttribute('aria-selected', 'true');

    await expect.poll(() => page.evaluate(() => {
      return JSON.parse(window.localStorage.getItem('pool-admin-dashboard-state:v1') || '{}');
    })).toMatchObject({
      tab: 'campaigns',
      settingsSection: 'advanced-performance',
      campaignSlug: 'hand-relations',
      campaignSubtab: 'tiers',
      campaignSubtabs: {
        'hand-relations': 'tiers'
      }
    });

    await allowSessionReload(page);
    await page.reload();
    await expect(page.locator('#admin-app')).toBeVisible();
    await expect(page.locator('#admin-tab-campaigns')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#admin-campaign-settings-tab-hand-relations')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]')).toHaveAttribute('aria-selected', 'true');
    await selectAdminSection(page, 'Settings');
    await expect(page.locator('#admin-settings-section-tabs button').filter({ hasText: 'Advanced performance' }).first()).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => calls.summary.length).toBeGreaterThan(1);
    await expect.poll(() => calls.settings.length).toBeGreaterThan(1);
  });

  test('remembers campaign filters including All and drops unavailable selections', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await allowSessionReload(page);
    await selectAdminSection(page, 'Reports');
    await page.locator('#admin-report-campaign').selectOption('hand-relations');
    await selectAdminSection(page, 'Supporters');
    const campaign = page.locator('#admin-supporter-campaign');
    await campaign.focus();
    await expect(campaign).toHaveCSS('background-image', /linear-gradient/);
    await expect(campaign).toHaveCSS('background-position-x', /14px/);
    await campaign.selectOption('hand-relations');
    await campaign.selectOption('');
    await page.reload();
    await expect(page.locator('#admin-tab-supporters')).toHaveAttribute('aria-selected', 'true');
    await expect(campaign.locator('option')).toHaveCount(2);
    await expect(campaign).toHaveValue('');
    await expect(page.locator('#admin-report-campaign')).toHaveValue('hand-relations');
    await expect.poll(() => calls.reportPreview.at(-1)?.campaignSlug).toBe('hand-relations');
    await page.evaluate(() => {
      const key = 'pool-admin-dashboard-state:v1';
      const state = JSON.parse(localStorage.getItem(key)!);
      state.campaignFilters.supporters = 'no-longer-assigned';
      localStorage.setItem(key, JSON.stringify(state));
    });
    await page.reload();
    await expect(campaign.locator('option')).toHaveCount(2);
    await expect(campaign).toHaveValue('');
    await expect(campaign.locator('option[value="no-longer-assigned"]')).toHaveCount(0);
  });

  test('loads the chosen supporter batch and follows every cursor for All', async ({ page }) => {
    await signInWithMagicToken(page);
    await allowSessionReload(page);
    const requests: number[][] = [];
    const supporters = Array.from({ length: 137 }, (_, index) => ({
      orderId: 'order-' + index, pledgeStatus: 'active', amount: index + 1
    }));
    await page.route(`${WORKER_BASE}/admin/supporters?**`, async route => {
      const params = new URL(route.request().url()).searchParams;
      const cursor = Number(params.get('cursor'));
      const limit = Number(params.get('limit'));
      requests.push([cursor, limit]);
      const matches = params.get('q') ? [] : supporters;
      const batch = matches.slice(cursor, cursor + limit);
      await route.fulfill({ headers: JSON_HEADERS, json: {
        supporters: batch, page: { matched: matches.length, nextCursor: cursor + limit < matches.length ? cursor + limit : null }
      } });
    });
    await selectAdminSection(page, 'Supporters');
    await page.locator('#admin-supporter-campaign').selectOption('hand-relations');
    const rows = page.locator('#admin-supporters-results tbody tr');
    const control = page.locator('[data-table-rows="supporters"]');
    const next = page.locator('#admin-supporters-next');
    const count = page.locator('[data-table-count="supporters"]');
    await expect(rows).toHaveCount(25);
    await expect(count).toHaveText('1–25 of 137 supporters');
    await control.getByRole('button', { name: '50' }).click();
    await expect(rows).toHaveCount(50);
    await expect(count).toHaveText('1–50 of 137 supporters');
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.locator('#admin-supporters-export').click()
    ]);
    const csv = fs.readFileSync((await download.path())!, 'utf8').trimEnd().split('\n');
    expect(csv).toHaveLength(51);
    expect(csv.at(-1)).toContain('order-49');
    await next.click();
    await expect(rows).toHaveCount(100);
    await expect(count).toHaveText('1–100 of 137 supporters');
    await control.getByRole('button', { name: '100' }).click();
    await expect.poll(() => requests.at(-1)).toEqual([0, 100]);
    await control.getByRole('button', { name: 'All' }).click();
    await expect(rows).toHaveCount(137);
    await expect(count).toHaveText('137 supporters');
    await expect(next).toBeHidden();
    await expect(rows.last()).toContainText('order-136');
    expect(requests.slice(-2)).toEqual([[0, 100], [100, 100]]);
    await page.reload();
    await expect(rows).toHaveCount(137);
    await expect(control.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#admin-supporter-campaign')).toHaveValue('hand-relations');
    await control.getByRole('button', { name: '25' }).click();
    await expect(rows).toHaveCount(25);
    await page.locator('#admin-supporter-query').fill('no matches');
    await expect(count).toHaveText('0 supporters');
    await expect(rows).toHaveCount(0);
  });

  test('discards an unfinished All request after changing campaign', async ({ page }) => {
    await signInWithMagicToken(page);
    const campaign = page.locator('#admin-supporter-campaign');
    const rows = page.locator('#admin-supporters-results tbody tr');
    await selectAdminSection(page, 'Supporters');
    await campaign.selectOption('hand-relations');
    await expect(rows).toHaveCount(1);
    let release!: () => void;
    const paused = new Promise<void>(resolve => { release = resolve; });
    let waiting = false;
    await page.route(`${WORKER_BASE}/admin/supporters?**`, async route => {
      const params = new URL(route.request().url()).searchParams;
      const scoped = Boolean(params.get('campaignSlug'));
      if (scoped && params.has('cursor')) {
        waiting = true;
        await paused;
      }
      await route.fulfill({ headers: JSON_HEADERS, json: {
        supporters: [{ orderId: scoped ? 'old-campaign-row' : 'portfolio-row' }],
        page: { nextCursor: scoped && !params.has('cursor') ? 1 : null }
      } });
    });
    await page.locator('[data-table-rows="supporters"]').getByRole('button', { name: 'All' }).click();
    await expect.poll(() => waiting).toBe(true);
    try {
      await campaign.selectOption('');
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText('portfolio-row');
    } finally {
      release();
    }
    await expect(rows.first()).toContainText('portfolio-row');
    await expect(page.locator('#admin-supporters-status')).toBeEmpty();
  });

  test('limits and sorts the full preview and remembers each report’s row count', async ({ page }) => {
    await signInWithMagicToken(page);
    await allowSessionReload(page);
    const records = Array.from({ length: 115 }, (_, index) => [String(index).padStart(3, '0')]);
    await page.route(`${WORKER_BASE}/admin/reports/campaign-runner/preview?**`, async route => {
      await route.fulfill({ headers: JSON_HEADERS, json: { rowCount: records.length, header: ['Order'], rows: records } });
    });
    await selectAdminSection(page, 'Reports');
    await page.locator('#admin-report-campaign').selectOption('hand-relations');
    const exportQueries: Record<string, string>[] = [];
    await page.route(`${WORKER_BASE}/admin/reports/campaign-runner.csv?**`, route => {
      exportQueries.push(Object.fromEntries(new URL(route.request().url()).searchParams));
      return route.fulfill({ headers: { ...JSON_HEADERS, 'content-type': 'text/csv' },
        body: ['Order', ...records.map(row => row[0])].join('\n') });
    });
    const control = page.locator('#admin-panel-reports').getByRole('group', { name: 'Rows' });
    const type = page.locator('#admin-report-type');
    const visible = page.locator('.admin-reports__table tbody tr:visible');
    const more = page.locator('#admin-report-preview').getByRole('button', { name: 'Load more' });
    await expect(visible).toHaveCount(25);
    for (const report of ['pledge', 'fulfillment']) {
      const summary = page.locator('[data-table-count="report-' + report + '"]');
      await type.selectOption(report);
      await expect(visible).toHaveCount(25);
      await expect(summary).toHaveText('1–25 of 115 rows');
      const [download] = await Promise.all([
        page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()
      ]);
      expect(exportQueries.at(-1)).toEqual({ campaignSlug: 'hand-relations', reportType: report });
      expect(fs.readFileSync((await download.path())!, 'utf8').split('\n')).toHaveLength(116);
      await more.click();
      await expect(visible).toHaveCount(50);
      await more.click();
      await expect(visible).toHaveCount(75);
      await expect(summary).toHaveText('1–75 of 115 rows');
      await expect(control.getByRole('button', { name: '25', exact: true })).toHaveAttribute('aria-pressed', 'true');
      for (const count of [50, 100, 115]) {
        await control.getByRole('button', { name: count === 115 ? 'All' : String(count), exact: true }).click();
        await expect(visible).toHaveCount(count);
        await expect(summary).toHaveText(count === 115 ? '115 rows' : '1–' + count + ' of 115 rows');
      }
      await expect(more).toBeHidden();
      if (report === 'pledge') {
        await control.getByRole('button', { name: '50', exact: true }).click();
        await more.click();
        await expect(visible).toHaveCount(100);
        await more.click();
        await expect(visible).toHaveCount(115);
        await expect(more).toBeHidden();
      }
    }
    await page.reload();
    await type.selectOption('pledge');
    await expect(visible).toHaveCount(50);
    const sort = page.locator('.admin-reports__table th button').first();
    await sort.click();
    await sort.click();
    await expect(visible.first()).toHaveText('114');
    await expect(visible.last()).toHaveText('065');
    await more.click();
    await expect(visible.last()).toHaveText('015');
    await type.selectOption('fulfillment');
    await expect(visible).toHaveCount(115);
    await expect(control.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('offers another analytics page only when matching campaigns remain and exports the visible rows', async ({ page }) => {
    await signInWithMagicToken(page);
    let count = 25;
    await page.route(`${WORKER_BASE}/admin/analytics*`, route => route.fulfill({
      headers: JSON_HEADERS, json: {
        scope: new URL(route.request().url()).searchParams.has('campaignSlug') ? 'campaign' : 'portfolio',
        campaigns: Array.from({ length: count }, (_, index) => ({ title: 'Campaign ' + index }))
      }
    }));
    await selectAdminSection(page, 'Analytics');
    const campaign = page.locator('#admin-analytics-campaign');
    const panel = page.locator('#admin-panel-analytics');
    const more = panel.getByRole('button', { name: 'Load more' });
    const rows = panel.locator('tbody tr:visible');
    const summary = panel.locator('[data-table-count="analytics"]');
    for (const [total, label] of [[0, '0 campaigns'], [1, '1 campaign'], [12, '12 campaigns'], [25, '25 campaigns'], [26, '1–25 of 26 campaigns']] as const) {
      count = total;
      await campaign.selectOption('hand-relations');
      await expect(panel.getByRole('table')).toHaveCount(0);
      await campaign.selectOption('');
      await expect(rows).toHaveCount(Math.min(25, count));
      await expect(summary).toHaveText(label);
      if (count === 25) await expect(more).toBeHidden();
    }
    await more.click();
    await expect(rows).toHaveCount(26);
    await expect(summary).toHaveText('26 campaigns');
    await expect(more).toBeHidden();
    const [download] = await Promise.all([
      page.waitForEvent('download'), panel.getByRole('button', { name: 'Export CSV' }).click()
    ]);
    expect(fs.readFileSync((await download.path())!, 'utf8').trimEnd().split('\n')).toHaveLength(27);
    await panel.getByRole('button', { name: '50', exact: true }).click();
    await expect(rows).toHaveCount(26);
    await expect(more).toBeHidden();
  });

  test('pages the two session tables independently on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInWithMagicToken(page);
    const sessions = Array.from({ length: 52 }, (_, index) => ({ id: String(index), email: 'admin-' + index + '@example.test' }));
    await page.route(`${WORKER_BASE}/admin/sessions`, route => route.fulfill({
      headers: JSON_HEADERS, json: { active: sessions.slice(0, 25), recent: sessions }
    }));
    await selectSettingsSection(page, 'Admin sessions');
    const active = page.getByRole('table', { name: 'Active administrator sessions' });
    const logins = page.getByRole('table', { name: 'Recent administrator logins' });
    const more = page.locator('[data-admin-session-results]').getByRole('button', { name: 'Load more' });
    await expect(active.locator('tbody tr:visible')).toHaveCount(25);
    await expect(logins.locator('tbody tr:visible')).toHaveCount(25);
    await expect(more).toHaveCount(1);
    await more.click();
    await expect(logins.locator('tbody tr:visible')).toHaveCount(50);
    await more.click();
    await expect(logins.locator('tbody tr:visible')).toHaveCount(52);
    await expect(more).toBeHidden();
  });

  test('pages audit matches in the applied search and starts at the saved size for a new search', async ({ page }) => {
    await signInWithMagicToken(page);
    const requests: Array<{ q: string | null; limit: string | null }> = [];
    await page.route(`${WORKER_BASE}/admin/audit?**`, route => {
      const params = new URL(route.request().url()).searchParams;
      const limit = params.get('limit');
      const q = params.get('q');
      requests.push({ q, limit });
      const matched = q ? 25 : 63;
      const returned = Math.min(matched, Number(limit) || Infinity);
      return route.fulfill({ headers: JSON_HEADERS, json: {
        rows: Array.from({ length: returned }, (_, index) => ({ action: 'event-' + index })),
        page: { matched, returned }
      } });
    });
    await selectSettingsSection(page, 'Audit log');
    const review = page.locator('[data-admin-audit-review]');
    const more = review.getByRole('button', { name: 'Load more' });
    const rows = review.locator('tbody tr:visible');
    const count = review.locator('[data-table-count="audit"]');
    await expect(rows).toHaveCount(25);
    await expect(count).toHaveText('1–25 of 63 rows');
    await review.locator('[name="q"]').fill('new search');
    await more.click();
    await expect(rows).toHaveCount(50);
    await expect(count).toHaveText('1–50 of 63 rows');
    await more.click();
    await expect(rows).toHaveCount(63);
    await expect(more).toBeHidden();
    expect(requests).toEqual([{ q: null, limit: '25' }, { q: null, limit: 'all' }]);
    await review.getByRole('button', { name: 'Apply filters' }).click();
    await expect(rows).toHaveCount(25);
    await expect(more).toBeHidden();
    expect(requests.at(-1)).toEqual({ q: 'new search', limit: '25' });
    await expect(count).toHaveText('25 rows');
  });

  for (const width of [390, 768, 1280]) {
    test(`keeps dashboard filters still during loading at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const calls = await signInWithMagicToken(page);
      await expect.poll(() => calls.supporters.length).toBeGreaterThan(0);
      for (const [tab, campaign, status, endpoint] of [
        ['Supporters', '#admin-supporter-campaign', '#admin-supporters-status', '/admin/supporters'],
        ['Reports', '#admin-report-campaign', '#admin-report-status', '/admin/reports/campaign-runner/preview'],
        ['Analytics', '#admin-analytics-campaign', '#admin-analytics-status', '/admin/analytics']
      ]) {
        await selectAdminSection(page, tab);
        const panel = page.getByRole('tabpanel', { name: tab, exact: true });
        const rows = panel.getByRole('group', { name: 'Rows' });
        const filter = page.locator(campaign);
        const feedback = page.locator(status);
        const pattern = `${WORKER_BASE}${endpoint}?**`;
        if (tab === 'Reports') {
          const records = Array.from({ length: 150 }, (_, index) => [String(index)]);
          await page.route(pattern, route => route.fulfill({ headers: JSON_HEADERS, json: {
            rowCount: records.length, header: ['Order'], rows: records
          } }));
          await page.locator('#admin-report-type').selectOption('fulfillment');
          await expect(panel.locator('tbody tr')).toHaveCount(records.length);
        }
        await expect(feedback).toBeEmpty();
        await expect(rows).toBeVisible();
        const header = panel.locator('.admin-table-header');
        const count = header.locator('[data-table-count]');
        await expect(count).toHaveText(/\d/);
        const countBox = (await count.boundingBox())!;
        const controlBox = (await rows.boundingBox())!;
        const headerBox = (await header.boundingBox())!;
        expect(countBox.x).toBeCloseTo(headerBox.x, 0);
        expect(countBox.x + countBox.width).toBeLessThanOrEqual(controlBox.x);
        expect(countBox.y + countBox.height / 2).toBeCloseTo(controlBox.y + controlBox.height / 2, 0);
        expect(controlBox.x + controlBox.width).toBeCloseTo(headerBox.x + headerBox.width, 0);
        if (tab === 'Analytics') {
          const summary = panel.locator('#admin-analytics-summary');
          const table = panel.getByRole('table', { name: 'Campaign analytics' });
          const { top, bottom } = await rows.evaluate(el => el.getBoundingClientRect().toJSON());
          expect(top).toBeGreaterThanOrEqual(await summary.evaluate(el => el.getBoundingClientRect().bottom));
          expect(bottom).toBeLessThanOrEqual(await table.evaluate(el => el.getBoundingClientRect().top));
        }
        await filter.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 40));
        const top = (element: Element) => Math.round(element.getBoundingClientRect().top + window.scrollY);
        const viewportTop = (element: Element) => Math.round(element.getBoundingClientRect().top);
        const filterTop = await filter.evaluate(top);
        const rowsTop = await rows.evaluate(top);
        const filterViewportTop = await filter.evaluate(viewportTop);
        let resume!: () => void;
        const pending = new Promise<void>(resolve => { resume = resolve; });
        await page.route(pattern, async route => { await pending; await route.fallback(); }, { times: 1 });
        try {
          await filter.selectOption('hand-relations');
          const message = feedback.locator('.admin-loading-message');
          await expect(message).toBeVisible();
          expect(await filter.evaluate(top)).toBe(filterTop);
          expect(await filter.evaluate(viewportTop)).toBe(filterViewportTop);
          expect(await rows.evaluate(top)).toBe(rowsTop);
          expect(await message.evaluate(top)).toBeGreaterThanOrEqual(
            await rows.evaluate(el => Math.round(el.getBoundingClientRect().bottom + window.scrollY))
          );
          expect(await message.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeLessThan(
            await panel.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
          );
        } finally {
          resume();
        }
        await expect(feedback).toBeEmpty();
        if (tab === 'Analytics') {
          await expect(rows).toBeHidden();
          await expect(panel.getByRole('table')).toHaveCount(0);
          await filter.selectOption('');
          await expect(rows).toBeVisible();
        }
        expect(await rows.evaluate(top)).toBe(rowsTop);
      }
    });
  }

  test('keeps row choices available for empty reports and preserves the previous shared preference', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pool-admin-dashboard-state:v1', JSON.stringify({ tableRows: { reports: '100' } })));
    await signInWithMagicToken(page);
    await page.route(`${WORKER_BASE}/admin/reports/campaign-runner/preview?**`, route =>
      route.fulfill({ headers: JSON_HEADERS, json: { rowCount: 0, header: ['Order'], rows: [] } })
    );
    await selectAdminSection(page, 'Reports');
    await page.locator('#admin-report-campaign').selectOption('hand-relations');
    const control = page.locator('#admin-report-row-control').getByRole('group', { name: 'Rows' });
    for (const report of ['pledge', 'fulfillment']) {
      await page.locator('#admin-report-type').selectOption(report);
      await expect(page.locator('#admin-report-preview')).toContainText('No report rows');
      await expect(page.locator('#admin-report-row-control [data-table-count]')).toHaveText('0 rows');
      await expect(control.getByRole('button', { name: '100', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await control.getByRole('button', { name: '25', exact: true }).click();
      await expect(control.getByRole('button', { name: '25', exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('does not restore campaign users into super-admin-only dashboard tabs', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('pool-admin-dashboard-state:v1', JSON.stringify({
        tab: 'settings',
        settingsSection: 'users',
        campaignSlug: 'hand-relations',
        campaignSubtab: 'tiers',
        campaignSubtabs: {
          'hand-relations': 'tiers'
        }
      }));
    });
    await routeAdminWorker(page, { role: 'campaign_user' });

    await page.goto('/admin/?admin_login=creator-token');
    await expect(page.locator('#admin-app')).toBeVisible();
    await expect(page.locator('#admin-tab-settings')).toBeHidden();
    await expect(page.locator('#admin-tab-addons')).toBeHidden();
    await expect(page.locator('#admin-tab-campaigns')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]')).toHaveAttribute('aria-selected', 'true');
  });

  test('keeps admin layouts responsive on tablet and mobile viewports', async ({ page }) => {
    await page.setViewportSize({ width: 912, height: 1368 });
    await signInWithMagicToken(page);
    await selectAdminSection(page, 'Campaigns');
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs')).toBeVisible();
    await expect.poll(() => page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs').evaluate((element: HTMLElement) => {
      return element.scrollWidth <= element.clientWidth + 1;
    })).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);
    await expect.poll(() => page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="ongoing_items"]').evaluate((element: HTMLElement) => {
      return window.getComputedStyle(element, '::after').content.replace(/^"|"$/g, '');
    })).toBe('Ongoing');
    await expect.poll(() => page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="diary"]').evaluate((element: HTMLElement) => {
      return window.getComputedStyle(element, '::after').content.replace(/^"|"$/g, '');
    })).toBe('Diary');

    await page.setViewportSize({ width: 768, height: 1024 });
    await selectAdminSection(page, 'Settings');
    await expect.poll(async () => {
      const panel = await page.locator('#admin-panel-settings').boundingBox();
      const results = await page.locator('#admin-settings-results').boundingBox();
      if (!panel || !results) return false;
      return results.width >= panel.width - 2;
    }).toBe(true);
    await selectAdminSection(page, 'Add-ons');
    await expect.poll(async () => {
      const panel = await page.locator('#admin-panel-addons').boundingBox();
      const results = await page.locator('#admin-addons-results').boundingBox();
      if (!panel || !results) return false;
      return results.width >= panel.width - 2;
    }).toBe(true);
    await selectAdminSection(page, 'Campaigns');
    await expect(page.locator('[data-admin-tabs] > .admin-tabs__list')).toBeHidden();
    await expect(page.locator('[data-admin-tabs] > .admin-mobile-tab-select select')).toBeVisible();
    await expect(page.locator('#admin-campaign-tabs')).toBeHidden();
    await expect.poll(async () => {
      const panel = await page.locator('#admin-panel-campaigns').boundingBox();
      const results = await page.locator('#admin-campaign-settings-results').boundingBox();
      if (!panel || !results) return false;
      return results.width >= panel.width - 2;
    }).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);
    await page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs + .admin-mobile-tab-select select').selectOption({ label: 'Tiers' });
    await expect.poll(async () => {
      const panel = await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="tiers"]').boundingBox();
      const editor = await page.locator('[data-settings-path="tiers"][data-settings-campaign="hand-relations"]').boundingBox();
      const card = await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="tiers"] .admin-settings__product-card').first().boundingBox();
      if (!panel || !editor || !card) return false;
      return editor.width >= panel.width * 0.9 && card.width >= editor.width - 2;
    }).toBe(true);
    await expect.poll(async () => {
      const card = await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="tiers"] .admin-settings__product-card').first().evaluate((element: HTMLElement) => {
        return getComputedStyle(element).gridTemplateColumns.split(' ').length;
      });
      return card;
    }).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/?admin_login=admin-token-mobile');
    await expect(page.locator('#admin-app')).toBeVisible();
    await selectAdminSection(page, 'Settings');
    await selectSettingsSection(page, 'Platform');
    const mobileSettingsPanel = page.locator('#admin-settings-results [data-settings-section-panel]:not([hidden])');
    const mobileSettingsGroup = mobileSettingsPanel.locator('.admin-settings__group');
    await expect.poll(async () => {
      const group = await mobileSettingsGroup.boundingBox();
      const input = await mobileSettingsPanel.locator('.admin-settings__input').first().boundingBox();
      if (!group || !input) return false;
      return input.width >= group.width * 0.72;
    }).toBe(true);
    await selectSettingsSection(page, 'Design');
    await expect.poll(async () => {
      const group = await mobileSettingsGroup.boundingBox();
      const preview = await mobileSettingsPanel.locator('.admin-settings__image-preview').first().boundingBox();
      if (!group || !preview) return false;
      return preview.width >= group.width * 0.72;
    }).toBe(true);
    const mobileSettingsActions = page.locator('#admin-panel-settings .admin-settings__actions').first();
    await selectSettingsSection(page, 'Platform');
    await expect(mobileSettingsActions).toHaveCSS('display', 'flex');
    for (const sectionName of ['Users', 'Secrets & credentials', 'Runtime diagnostics']) {
      await selectSettingsSection(page, sectionName);
      await expect(mobileSettingsActions).toHaveClass(/is-placeholder/);
      await expect(mobileSettingsActions).toHaveCSS('display', 'none');
    }
    await selectAdminSection(page, 'Campaigns');
    await expect(page.locator('[data-admin-tabs] > .admin-tabs__list')).toBeHidden();
    await expect(page.locator('[data-admin-tabs] > .admin-mobile-tab-select select')).toBeVisible();
    await expect(page.locator('#admin-campaign-tabs')).toBeHidden();
    const campaignSubtabSelect = page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs + .admin-mobile-tab-select select');
    await expect(campaignSubtabSelect).toBeVisible();
    await campaignSubtabSelect.selectOption({ label: 'Tiers' });
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="tiers"]')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);
    await expect(page.locator('#admin-content-preview-mobile')).toBeHidden();
    await campaignSubtabSelect.selectOption({ label: 'Content' });
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'image', src: '/assets/images/hand-relations/poster.jpg', alt: 'Poster', caption: '', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const mobileMediaBlock = page.locator('#admin-content-blocks .content-block--image');
    const mobileMediaSettings = mobileMediaBlock.locator('[data-content-action="toggle-media-settings"]');
    await mobileMediaBlock.locator('img').click();
    await expect(mobileMediaBlock.locator('.admin-content-block__chrome')).toHaveCSS('display', 'grid');
    await expect(mobileMediaSettings).toBeHidden();
    await page.locator('#admin-panel-campaigns').click({ position: { x: 6, y: 6 } });
    await expect(mobileMediaSettings).toBeVisible();
    await mobileMediaSettings.click();
    await expect(mobileMediaBlock.locator('.admin-content-block__settings-panel')).toBeVisible();
    await expect(mobileMediaBlock.locator('.admin-content-block__chrome')).toHaveCSS('display', 'none');
    await expect(mobileMediaSettings).toBeHidden();
    await page.locator('#admin-panel-campaigns').click({ position: { x: 6, y: 6 } });
    await expect(mobileMediaBlock.locator('.admin-content-block__settings-panel')).toBeHidden();
    await expect(mobileMediaBlock.locator('.admin-content-block__chrome')).toHaveCSS('display', 'none');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{
        type: 'gallery',
        layout: 'grid',
        caption_style: 'overlay',
        images: [{
          src: '/assets/images/campaigns/their-love/crew-james.png',
          alt: 'James Clare',
          caption: 'James Clare'
        }],
        caption: '',
        align: 'left'
      }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const mobileGalleryBlock = page.locator('#admin-content-blocks .content-block--gallery');
    await expect(mobileGalleryBlock.getByRole('button', { name: 'Media settings' })).toHaveCount(0);
    await mobileGalleryBlock.getByRole('button', { name: 'Gallery image caption settings' }).first().click();
    const mobileGalleryPanel = mobileGalleryBlock.locator('.admin-content-block__settings-panel--gallery-image').first();
    await expect(mobileGalleryPanel).toBeVisible();
    await expect.poll(async () => {
      const item = await mobileGalleryBlock.locator('.gallery__item').first().boundingBox();
      const panel = await mobileGalleryPanel.boundingBox();
      if (!item || !panel) return false;
      return Math.abs(panel.y - item.y) <= 2
        && Math.abs(panel.height - item.height) <= 2
        && panel.width >= item.width - 2;
    }).toBe(true);
    await expect(mobileGalleryBlock.locator('.admin-content-block__chrome')).toHaveCSS('display', 'none');
    await page.locator('#admin-panel-campaigns').click({ position: { x: 6, y: 6 } });
    await expect(mobileGalleryPanel).toBeHidden();
  });

  test('loads the Spanish admin route and keeps campaign users out of platform inventory', async ({ page }) => {
    await routeAdminWorker(page, { role: 'campaign_user' });

    await page.goto('/es/admin/?admin_login=creator-token');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('#admin-app')).toBeVisible();
    await expect(page.locator('#admin-session-summary')).toContainText('creator@example.com');
    await expect(page.locator('#admin-tab-settings')).toBeHidden();
    await expect(page.locator('#admin-tab-addons')).toBeHidden();
    await expect(page.locator('#admin-tab-campaigns')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#admin-panel-settings')).toBeHidden();
    await expect(page.locator('#admin-panel-campaigns')).toBeVisible();
    await expect(page.locator('#admin-inventory-section')).toBeHidden();

    const statement = page.getByRole('combobox', { name: 'Nombre en el estado de cuenta' });
    await statement.fill('CINE');
    await expect(page.locator('.admin-settings__statement')).toContainText('Prefijo de Stripe no disponible · CINE');
    await expect(page.locator('.admin-settings__statement')).toContainText('4 / 10 caracteres');
    await statement.clear();
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="diary"]').click();
    const diaryPhase = page.locator('[data-settings-path="diary"][data-settings-campaign="hand-relations"] select[data-collection-field="phase"]').first();
    await expect(diaryPhase.locator('option')).toHaveText(['Lanzamiento', 'Recaudación', 'Producción', 'Postproducción', 'Cumplimiento']);
    await diaryPhase.selectOption({ label: 'Postproducción' });
    await expect(diaryPhase).toHaveValue('post-production');
    await page.locator('#admin-campaign-save').click();
    await expect(page.locator('#admin-campaign-status')).toContainText('Proyecto guardado.');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-content-publish').click();
    await expect(page.locator('#admin-campaign-status')).toContainText('Tus cambios están en línea.');
    await expect(page.locator('#admin-campaign-status [data-state="complete"]')).toContainText(['Guardado', 'Publicando', 'En línea']);
  });

  test('keeps Spanish admin tabs compact on tablet viewports', async ({ page }) => {
    const calls = await routeAdminWorker(page);
    await page.setViewportSize({ width: 912, height: 1368 });

    await page.goto('/es/admin/?admin_login=admin-token-es-tablet');
    await expect(page.locator('#admin-app')).toBeVisible();
    await expect.poll(() => calls.summary.length).toBeGreaterThan(0);

    const tabs = page.locator('[data-admin-tabs] > .admin-tabs__list');
    await expect(tabs).toBeVisible();
    await expect.poll(() => tabs.evaluate((element: HTMLElement) => {
      return element.scrollWidth <= element.clientWidth + 1;
    })).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);
    await expect(page.locator('#admin-tab-settings')).toHaveAttribute('aria-label', 'Configuración');
    await expect.poll(() => page.locator('#admin-tab-settings').evaluate((element: HTMLElement) => {
      return window.getComputedStyle(element, '::after').content.replace(/^"|"$/g, '');
    })).toBe('Config.');
    await expect.poll(() => page.locator('#admin-tab-supporters').evaluate((element: HTMLElement) => {
      return window.getComputedStyle(element, '::after').content.replace(/^"|"$/g, '');
    })).toBe('Patroc.');
    await expect.poll(() => page.locator('#admin-tab-marketing').evaluate((element: HTMLElement) => {
      return window.getComputedStyle(element, '::after').content.replace(/^"|"$/g, '');
    })).toBe('Promo');
    await selectSettingsSection(page, 'Marca y SEO');
    await expect(page.getByLabel('País de la política de devoluciones', { exact: true })).toHaveValue('US');
    await expect(page.locator('#admin-settings-results')).toContainText('No se permiten devoluciones');
    await selectSettingsSection(page, 'Sesiones de administración');
    await expect.poll(() => calls.adminSessions.length).toBe(1);
    await expect(page.locator('[data-table-count="sessions"]')).toHaveText('2 filas');
    await expect(page.locator('[data-admin-session-review]')).toContainText('Sesión actual');
    await expect(page.getByRole('button', { name: 'Actualizar sesiones' })).toBeVisible();
    await selectSettingsSection(page, 'Registro de auditoría');
    await expect.poll(() => calls.adminAudit.length).toBe(1);
    const localizedAction = page.locator('[data-admin-audit-review] td[data-raw-action="settings:publish"]');
    const localizedRow = localizedAction.locator('..');
    await expect(localizedAction).toHaveText('Configuración de la plataforma publicada');
    await expect(localizedAction).toHaveAttribute('title', 'Acción interna: settings:publish');
    await expect(localizedRow.locator('td[data-raw-target="hand-relations"]')).toHaveText('Campaña: Hand Relations');
    await expect(localizedRow.locator('td').nth(4)).toHaveText('Publicado · Campos modificados: Título, Descripción');
    const localizedAudit = page.locator('[data-admin-audit-review]');
    await expect(localizedAudit.locator('td[data-raw-target="codex-local-no-user-1781471804598"]')).toHaveText('Campaña: Campaña de prueba local (sin asignar)');
    await expect(localizedAudit.locator('.admin-settings__help-button')).toHaveCount(6);
    await expect(localizedAudit.getByRole('button', { name: 'Acerca de Fecha' })).toBeVisible();
    await expect(localizedAudit.getByRole('button', { name: 'Acerca de Estado / cambios' })).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(localizedAudit.locator('[name="action"]')).toContainText('Configuración de la plataforma publicada');
    await expect(localizedAudit.locator('[name="campaignSlug"]')).toContainText('Hand Relations');
    await expect(localizedAudit.locator('[name="email"]')).toHaveAttribute('placeholder', 'admin@ejemplo.com');
    await expect(localizedAudit.locator('[name="q"]')).toHaveAttribute('placeholder', 'Objetivo, estado o campo modificado');
    await expect(page.getByRole('textbox', { name: 'Correo del administrador', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar CSV filtrado' })).toBeVisible();
    const reportRows = Array.from({ length: 40 }, (_, index) => [String(index + 1)]);
    await page.route(`${WORKER_BASE}/admin/reports/campaign-runner/preview?**`, route =>
      route.fulfill({ headers: JSON_HEADERS, json: { header: ['Pedido'], rows: reportRows } })
    );
    await selectAdminSection(page, 'Reportes');
    await page.locator('#admin-report-type').selectOption('fulfillment');
    const count = page.locator('[data-table-count="report-fulfillment"]');
    await expect(count).toHaveText('1–25 de 40 filas');
    await page.locator('#admin-report-row-control').getByRole('button', { name: '50', exact: true }).click();
    await expect(count).toHaveText('40 filas');
  });

  test('previews reports and downloads CSVs', async ({ page }) => {
    const calls = await signInWithMagicToken(page);

    await selectAdminSection(page, 'Reports');
    await page.locator('#admin-report-campaign').selectOption('hand-relations');
    await page.locator('#admin-report-preview-form').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect.poll(() => calls.reportPreview.length).toBeGreaterThanOrEqual(1);
    await expect(page.locator('#admin-report-preview')).toContainText('supporter@example.com');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    await expect(page.locator('#admin-report-status')).toContainText('CSV download started.');
    await expect.poll(() => calls.reportCsv.length).toBe(1);
    expect(calls.reportCsv[0]).toMatchObject({ campaignSlug: 'hand-relations', reportType: 'pledge' });

  });

  for (const pasteTarget of ['body', 'nested']) test(`preserves Google Docs emphasis and paragraphs when pasting into ${pasteTarget}`, async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
    const body = page.locator('#admin-content-blocks [data-content-field="body"]').first();
    // Google Docs uses a non-bold <b> wrapper around the entire clipboard fragment.
    const html = '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-fixture">'
      + '<p><span style="font-weight:400">Hello supporters,</span></p><br>'
      + '<p><span style="font-weight:700">An update</span><span style="font-weight:400"> with </span>'
      + '<span style="font-weight:400;font-style:italic">italics</span><span style="font-weight:400"> and </span>'
      + '<span style="font-weight:700;font-style:italic">both</span><span style="font-weight:400">.</span></p><br>'
      + '<p><span style="font-weight:700">What happens next?</span></p><p><span style="font-weight:400">The answer starts on its own line.</span></p>'
      + '<p><strong style="font-weight:400">Still normal.</strong> <b>Still bold.</b></p>'
      + '<ul><li><span style="font-weight:400">A list with </span><a href="https://example.com/"><span style="font-weight:400">a link</span></a></li></ul></b>';
    const expected = 'Hello supporters,\n\n**An update** with *italics* and ***both***.\n\n**What happens next?**\n\nThe answer starts on its own line.\n\nStill normal. **Still bold.**\n\n- A list with [a link](https://example.com/)';
    await body.evaluate((editor: HTMLElement, { clipboardHtml, pasteTarget }) => {
      editor.focus();
      const range = document.createRange();
      range.selectNodeContents(editor);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      const data = new DataTransfer();
      data.setData('text/html', clipboardHtml);
      const target = pasteTarget === 'nested' ? editor.querySelector('p')! : editor;
      target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    }, { clipboardHtml: html, pasteTarget });
    await expect.poll(async () => JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toBe(expected);
    await expect(body.locator('p').first()).toHaveText('Hello supporters,');
    await expect(body.locator('p').first()).not.toHaveCSS('font-weight', '700');
    await expect(body.locator('strong')).toHaveText(['An update', 'both', 'What happens next?', 'Still bold.']);
    await expect(body.locator('em')).toHaveText(['italics', 'both']);
    await expect(body.locator('ul li a')).toHaveAttribute('href', 'https://example.com/');
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    expect(calls.projectSave[0].draft.longContent[0].body).toBe(expected);
    expect(calls.projectPublish).toHaveLength(0);
    // Re-render the saved Markdown, as reopening a saved project does.
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement, blocks) => {
      textarea.value = JSON.stringify(blocks);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    }, calls.projectSave[0].draft.longContent);
    await expect(body.locator('p')).toHaveText(['Hello supporters,', 'An update with italics and both.', 'What happens next?', 'The answer starts on its own line.', 'Still normal. Still bold.']);
    const headingBox = await body.locator('p').nth(2).boundingBox();
    const answerBox = await body.locator('p').nth(3).boundingBox();
    expect(answerBox!.y).toBeGreaterThan(headingBox!.y + headingBox!.height);
  });

  test('keeps marketing local and validates content preview/publish flows', async ({ page }) => {
    const calls = await signInWithMagicToken(page);

    await selectAdminSection(page, 'Marketing');
    await expect(page.locator('#admin-marketing-campaign')).toHaveAttribute('aria-describedby', 'admin-marketing-help-campaign');
    await expect(page.locator('#admin-marketing-referrer')).toHaveAttribute('aria-describedby', 'admin-marketing-help-referrer');
    await expect(page.locator('#admin-marketing-url')).toHaveAttribute('aria-describedby', 'admin-marketing-help-url');
    await page.locator('#admin-marketing-referrer').fill('Launch List');
    await page.locator('#admin-marketing-source').fill('newsletter');
    await page.locator('#admin-marketing-medium').fill('email');
    await expect(page.locator('#admin-marketing-url')).toHaveValue(/utm_source=newsletter/);
    await expect(page.locator('#admin-marketing-url')).toHaveValue(/utm_campaign=hand-relations/);
    await expect(page.locator('#admin-marketing-url')).toHaveValue(/ref=launch-list/);
    for (const extension of ['svg', 'png']) {
      const event = page.waitForEvent('download');
      await page.locator('#admin-marketing-qr-download-' + extension).click();
      const file = await event;
      expect(file.suggestedFilename()).toMatch(new RegExp('\\.' + extension + '$'));
      const bytes = fs.readFileSync((await file.path())!);
      if (extension === 'svg') {
        expect(bytes.toString()).toContain('role="img" aria-label=');
        expect(bytes.toString()).toContain('fill="#000"');
      } else {
        expect(bytes.readUInt32BE(0)).toBe(0x89504e47);
        expect(bytes.readUInt32BE(16)).toBe(bytes.readUInt32BE(20));
      }
    }
    await expect.poll(() => calls.liveSnapshots.length).toBeGreaterThan(0);
    const embedPreview = page.locator('#admin-panel-marketing .campaign-embed-widget');
    await expect(embedPreview.locator('.campaign-embed-card__media img')).toBeVisible();
    await expect(embedPreview.locator('.campaign-embed-card__media iframe[src*="youtube-nocookie.com"]')).toHaveCount(0);
    await expect(embedPreview.locator('.progress-bar > span')).toHaveClass(/u-width-pct-/);
    await expect(embedPreview.locator('.progress-bar > span')).not.toHaveAttribute('style', /width/);
    const embedMarkers = embedPreview.locator('.progress-marker');
    await expect(embedMarkers.first()).toHaveClass(/u-left-pct-/);
    await expect(embedMarkers.first()).not.toHaveAttribute('style', /left/);
    const markerPositions = await embedMarkers.evaluateAll((markers) => markers.map((marker) => {
      const rect = marker.getBoundingClientRect();
      return Math.round(rect.left);
    }));
    expect(new Set(markerPositions).size).toBeGreaterThan(1);

    await selectAdminSection(page, 'Analytics');
    await expect.poll(() => calls.analytics.length).toBe(1);
    await expect(page.locator('#admin-analytics-results')).toContainText('Pledged');
    const channelCard = page.locator('.admin-analytics__card').filter({ hasText: 'Top campaign channels' });
    await expect(channelCard.locator('li')).toContainText('Email');
    await expect(page.locator('#admin-analytics-results')).toContainText('UTM mediums');

    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
    await expect(page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab-panel="content"] .admin-settings__field-stack > .admin-settings__label')).toHaveCount(0);
    await expect(page.locator('#admin-content-status')).not.toContainText('Campaign content loaded into the local draft.');
    await expect.poll(() => calls.contentPreview.length).toBeGreaterThanOrEqual(1);
    await expect(page.locator('#admin-content-blocks [data-content-field="body"]')).toContainText('Existing body with Terms.');
    await expect(page.locator('#admin-content-blocks .admin-content-block__chrome').first()).toHaveCSS('display', 'grid');
    const firstContentChrome = page.locator('#admin-content-blocks .admin-content-block__chrome').first();
    await expect(firstContentChrome).toHaveAttribute('aria-hidden', 'true');
    await expect(firstContentChrome.locator('button').first()).toHaveAttribute('tabindex', '-1');
    await page.locator('#admin-content-blocks [data-content-field="body"]').click();
    await expect(firstContentChrome).toHaveAttribute('aria-hidden', 'false');
    await expect(firstContentChrome.locator('button').first()).not.toHaveAttribute('tabindex', '-1');
    await expect(page.locator('#admin-content-blocks').getByLabel('Align left').first()).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#admin-content-blocks [data-content-field="body"]')).not.toContainText('[Terms](/terms/)');
    await expect(page.locator('#admin-content-blocks [data-content-field="body"] a[href="/terms/"]')).toContainText('Terms');
    await page.locator('#admin-content-blocks [data-content-field="body"] a[href="/terms/"]').click();
    const activeLinkPanel = page.locator('#admin-content-blocks .admin-content-block__link-panel:not([hidden])');
    await expect(page.locator('#admin-content-blocks').getByLabel('Link').first()).toHaveClass(/is-active/);
    await expect(activeLinkPanel.getByLabel('Link URL')).toHaveValue('/terms/');
    await activeLinkPanel.getByLabel('Link URL').fill('/terms/#creative');
    await activeLinkPanel.getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('#admin-content-blocks [data-content-field="body"] a[href="/terms/#creative"]')).toContainText('Terms');
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toContain('**[Terms](/terms/#creative)**');
    await page.locator('#admin-content-blocks [data-content-field="body"]').evaluate((editor: HTMLElement) => {
      const textNode = editor.querySelector('p')?.firstChild;
      if (!textNode) throw new Error('Expected leading text node');
      const range = document.createRange();
      range.setStart(textNode, 0);
      range.setEnd(textNode, 8);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
    });
    await expect(page.locator('#admin-content-blocks .admin-content-block__link-panel:not([hidden])')).toHaveCount(0);
    await expect(page.locator('#admin-content-blocks').getByLabel('Link').first()).not.toHaveClass(/is-active/);
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'text', body: 'The tiers are the story.\n\n- **$1** — one frame\n- **$5** — writer credit', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#admin-content-blocks [data-content-field="body"] ul')).toBeVisible();
    await expect(page.locator('#admin-content-blocks [data-content-field="body"] li')).toHaveCount(2);
    await expect(page.locator('#admin-content-blocks [data-content-field="body"] li').first()).toContainText('$1');
    await expect(page.locator('#admin-content-blocks [data-content-field="body"] li strong').first()).toContainText('$1');
    await expect(page.locator('#admin-content-blocks').getByLabel('Unordered list').first()).toBeVisible();
    await expect(page.locator('#admin-content-blocks').getByLabel('Numbered list').first()).toBeVisible();
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toContain('- **$1**');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'text', body: 'First item\n\nSecond item', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const listButtonEditor = page.locator('#admin-content-blocks [data-content-field="body"]').first();
    await listButtonEditor.evaluate((editor: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(editor);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
      editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
    });
    await page.locator('#admin-content-blocks').getByLabel('Numbered list').first().click();
    await expect(listButtonEditor.locator('ol')).toBeVisible();
    await expect(listButtonEditor.locator('ol li')).toHaveCount(2);
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toContain('1. First item');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'text', body: 'Alpha item\n\nBeta item', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await listButtonEditor.evaluate((editor: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(editor);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
      editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
    });
    await page.locator('#admin-content-blocks').getByLabel('Unordered list').first().click();
    await expect(listButtonEditor.locator('ul')).toBeVisible();
    await expect(listButtonEditor.locator('ul li')).toHaveCount(2);
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toContain('- Alpha item');
    await listButtonEditor.evaluate((editor: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(editor);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
      const data = new DataTransfer();
      data.setData('text/html', '<p><span style="font-weight: 700;">Docs bold paste</span></p><ul><li><span style="font-style: italic;">Docs list item</span></li></ul>');
      editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    });
    await expect(listButtonEditor.locator('strong')).toContainText('Docs bold paste');
    await expect(listButtonEditor.locator('ul li em')).toContainText('Docs list item');
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toContain('**Docs bold paste**');
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].body).toContain('- *Docs list item*');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'image', src: '', alt: '', caption: '', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-content-publish')).toHaveClass(/is-dirty/);
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await expect(page.locator('#admin-content-save-draft')).toBeEnabled();
    expect(await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    })).toBe(true);
    await page.locator('#admin-content-save-draft').click();
    await expect(page.locator('#admin-content-status')).toContainText('Draft saved in this browser.');
    await expect(page.locator('#admin-content-publish')).toHaveText('Publish');
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await expect(page.locator('#admin-content-save-draft')).toBeDisabled();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'text', body: 'Alpha body', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#admin-content-save-draft').click();
    await expect(page.locator('#admin-content-save-draft')).toBeDisabled();
    const draftBodyEditor = page.locator('#admin-content-blocks [data-content-field="body"]').first();
    await draftBodyEditor.evaluate((editor: HTMLElement) => {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node && !(node.textContent || '').includes('Alpha body')) node = walker.nextNode();
      if (!node) throw new Error('Expected Alpha body text node');
      const range = document.createRange();
      range.setStart(node, 'Alpha'.length);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
    });
    await page.keyboard.type(' ');
    await expect(page.locator('#admin-content-save-draft')).toBeEnabled();
    await page.keyboard.press('Backspace');
    await expect(page.locator('#admin-content-save-draft')).toBeDisabled();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'image', src: '', alt: '', caption: '', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const mediaBlock = page.locator('#admin-content-blocks .content-block--image');
    await expect(mediaBlock.getByText('Open media settings to preview this block.')).toBeVisible();
    await expect(mediaBlock.getByLabel('Caption')).toHaveAttribute('data-placeholder', 'Optional caption - hidden unless filled');
    await expect(mediaBlock.locator('.admin-content-block__settings-panel')).toBeHidden();
    const settingsButton = mediaBlock.locator('[data-content-action="toggle-media-settings"]');
    await expect(settingsButton).toHaveAttribute('aria-label', 'Media settings');
    await expect(settingsButton).toHaveAttribute('aria-expanded', 'false');
    await settingsButton.click();
    await expect(settingsButton).toHaveAttribute('aria-expanded', 'true');
    await expect(mediaBlock.locator('.admin-content-block__settings-panel')).toBeVisible();
    await expect(settingsButton).toBeHidden();
    await expect(mediaBlock.locator('.admin-content-block__chrome')).toHaveCSS('opacity', '0');
    await expect(mediaBlock.locator('.admin-content-block__settings-panel')).toHaveAttribute('role', 'group');
    await expect(mediaBlock.locator('.admin-content-block__settings-panel')).toHaveAttribute('aria-labelledby', /admin-content-media-settings-/);
    await mediaBlock.getByRole('textbox', { name: 'Source URL' }).fill('/assets/images/hand-relations/poster.jpg');
    await mediaBlock.getByRole('textbox', { name: 'Alt text' }).fill('Hand Relations poster');
    await expect(page.locator('#admin-content-long-content')).toHaveValue(/Hand Relations poster/);
    await mediaBlock.getByRole('textbox', { name: 'Alt text' }).press('Escape');
    await expect(settingsButton).toHaveAttribute('aria-expanded', 'false');
    await expect(mediaBlock.locator('.admin-content-block__settings-panel')).toBeHidden();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{
        type: 'gallery',
        layout: 'grid',
        caption_style: 'overlay',
        images: [{
          src: '/assets/images/campaigns/their-love/crew-james.png',
          alt: 'James Clare',
          caption: '<strong>James Clare - Writer/Director</strong><br>Lead <em>actor</em>'
        }],
        caption: '',
        align: 'left'
      }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const galleryBlock = page.locator('#admin-content-blocks .content-block--gallery');
    await expect(galleryBlock).toHaveClass(/gallery--caption-overlay/);
    await expect(galleryBlock.locator('.gallery__item-caption-text strong')).toContainText('James Clare - Writer/Director');
    await expect(galleryBlock.locator('.gallery__item-caption-text em')).toContainText('actor');
    await expect(galleryBlock.locator('.gallery__item-caption-text')).not.toContainText('</strong>');
    await expect(galleryBlock.getByRole('button', { name: 'Media settings' })).toHaveCount(0);
    await expect(galleryBlock.getByRole('button', { name: 'Gallery settings' })).toHaveCount(1);
    const galleryImageSettings = galleryBlock.getByRole('button', { name: 'Gallery image caption settings' }).first();
    await galleryImageSettings.click();
    const galleryHoverCaption = galleryBlock.getByRole('textbox', { name: 'Hover caption' }).first();
    const galleryImagePanel = galleryBlock.locator('.admin-content-block__settings-panel--gallery-image').first();
    await expect.poll(async () => {
      const item = await galleryBlock.locator('.gallery__item').first().boundingBox();
      const panel = await galleryImagePanel.boundingBox();
      if (!item || !panel) return false;
      return Math.abs(panel.y - item.y) <= 2
        && Math.abs(panel.height - item.height) <= 2
        && panel.width >= item.width - 2;
    }).toBe(true);
    await expect(galleryImagePanel).toHaveCSS('overflow-y', 'auto');
    await expect(galleryImagePanel.getByRole('button', { name: 'About Hover caption' })).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(galleryHoverCaption).toHaveAttribute('aria-describedby', /admin-setting-help-/);
    await expect(galleryHoverCaption).toContainText('James Clare - Writer/Director');
    await expect(galleryImagePanel.getByLabel('Bold')).toBeVisible();
    await expect(galleryImagePanel.getByLabel('Italic')).toBeVisible();
    await expect(galleryImagePanel.getByLabel('Underline')).toBeVisible();
    await galleryHoverCaption.fill('Updated **hover** caption');
    await expect(galleryBlock.locator('.gallery__item-caption-text')).toContainText('hover');
    await expect.poll(async () => {
      const value = await page.locator('#admin-content-long-content').inputValue();
      return JSON.parse(value)[0].images[0].caption;
    }).toContain('hover');
    await galleryHoverCaption.fill('Styled caption');
    await galleryHoverCaption.evaluate((editor: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(editor);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.focus();
    });
    await galleryImagePanel.getByLabel('Bold').click();
    await expect.poll(async () => {
      const value = await page.locator('#admin-content-long-content').inputValue();
      return JSON.parse(value)[0].images[0].caption;
    }).toContain('Styled caption');
    const captionTouchState = await galleryBlock.locator('.gallery__item-caption-text').evaluate((caption: HTMLElement) => {
      const event = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' });
      caption.dispatchEvent(event);
      return {
        defaultPrevented: event.defaultPrevented,
        userSelect: window.getComputedStyle(caption).userSelect
      };
    });
    expect(captionTouchState).toEqual({ defaultPrevented: false, userSelect: 'text' });
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'text', body: 'Existing body.', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const editableTouchState = await page.locator('#admin-content-blocks [data-content-field="body"]').first().evaluate((editor: HTMLElement) => {
      editor.closest('.admin-content-block')?.classList.remove('is-active');
      const event = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' });
      editor.dispatchEvent(event);
      return {
        defaultPrevented: event.defaultPrevented,
        activeImmediately: editor.closest('.admin-content-block')?.classList.contains('is-active') || false,
        userSelect: window.getComputedStyle(editor).userSelect
      };
    });
    expect(editableTouchState).toEqual({ defaultPrevented: false, activeImmediately: false, userSelect: 'text' });

    await page.locator('#admin-content-blocks [data-content-field="body"]').fill('<script>alert(1)</script>');
    await page.locator('#admin-content-editor').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect(page.locator('#admin-content-status')).toContainText('Preview needs changes before it can publish.');
    await expect(page.locator('#admin-content-validation')).toContainText('use the formatting toolbar or a content block');
    await expect(page.locator('#admin-content-validation')).not.toContainText('raw <script> HTML');

    const bodyEditor = page.locator('#admin-content-blocks [data-content-field="body"]');
    await bodyEditor.fill('Safe updated body.');
    await expect.poll(async () => {
      try {
        const blocks = JSON.parse(await page.locator('#admin-content-long-content').inputValue());
        return blocks?.[0]?.body || '';
      } catch (_error) {
        return '';
      }
    }).toContain('Safe updated body.');
    await page.locator('#admin-content-editor').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect.poll(() => calls.contentPreview.at(-1)?.draft.longContent?.[0]?.body).toContain('Safe updated body.');
    await bodyEditor.press('End');
    await bodyEditor.press('Enter');
    await bodyEditor.pressSequentially('/quote');
    await page.keyboard.press('Enter');
    await bodyEditor.selectText();
    const campaignContentBlocks = page.locator('#admin-content-blocks');
    await expect.poll(async () => {
      const chrome = campaignContentBlocks.locator('.admin-content-block__chrome').first();
      const typeBox = await chrome.locator('.admin-content-block__toolbar-group--type').boundingBox();
      const actionsBox = await chrome.locator('.admin-content-block__toolbar-group--block-actions').boundingBox();
      const formatBox = await chrome.locator('.admin-content-block__actions').boundingBox();
      if (!typeBox || !actionsBox || !formatBox) return false;
      const actionsRight = actionsBox.x + actionsBox.width;
      const formatRight = formatBox.x + formatBox.width;
      return Math.abs(typeBox.y - actionsBox.y) < 4
        && actionsBox.x > typeBox.x
        && formatBox.y > typeBox.y + typeBox.height - 2
        && Math.abs(actionsRight - formatRight) < 4;
    }).toBe(true);
    await campaignContentBlocks.getByLabel('Bold').first().click();
    await expect(campaignContentBlocks.getByLabel('Bold').first()).toHaveClass(/is-active/);
    await campaignContentBlocks.getByLabel('Bold').first().click();
    await expect(campaignContentBlocks.getByLabel('Bold').first()).not.toHaveClass(/is-active/);
    page.once('dialog', (dialog) => dialog.accept('https://example.com'));
    await campaignContentBlocks.getByLabel('Link').first().click();
    await campaignContentBlocks.locator('.admin-content-block__format-select').first().selectOption('h2');
    await expect(campaignContentBlocks.locator('.admin-content-block__format-select').first()).toHaveValue('h2');
    await campaignContentBlocks.getByLabel('Align center').first().click();
    await expect(campaignContentBlocks.getByLabel('Align center').first()).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Z' : 'Control+Z');
    await expect(page.locator('#admin-content-blocks .content-block')).toHaveCount(2);
    await expect(campaignContentBlocks.locator('[data-content-action="delete"]').first().locator('svg')).toHaveCount(1);
    await expect(campaignContentBlocks.locator('[data-content-action="delete"]').first()).toHaveText('');
    const topInsertControl = page.locator('#admin-content-blocks .admin-content-insert').first();
    const topInsertButton = topInsertControl.getByLabel('Add content block');
    await topInsertControl.hover({ position: { x: 8, y: 14 } });
    await topInsertButton.click();
    await expect(page.locator('#admin-content-blocks .content-block')).toHaveCount(3);
    const insertedCampaignBody = page.locator('#admin-content-blocks [data-content-index="0"][data-content-field="body"]');
    await expect(insertedCampaignBody).toBeFocused();
    await expect(insertedCampaignBody.locator('p')).toHaveCount(1);
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Z' : 'Control+Z');
    await expect(page.locator('#admin-content-blocks .content-block')).toHaveCount(2);
    const insertControl = page.locator('#admin-content-blocks .admin-content-insert').nth(1);
    const insertButton = insertControl.getByLabel('Add content block');
    await expect(insertButton).toHaveCSS('opacity', '0');
    await insertControl.hover({ position: { x: 8, y: 14 } });
    await expect(insertButton).toHaveCSS('opacity', '1');
    await expect.poll(async () => insertControl.evaluate((control) => {
      const button = control.querySelector('.admin-content-insert__button');
      if (!(button instanceof HTMLElement)) return false;
      const controlRect = control.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      return buttonRect.left >= controlRect.left && buttonRect.right <= controlRect.right;
    })).toBe(true);
    await insertButton.click();
    await expect(page.locator('#admin-content-blocks .content-block')).toHaveCount(3);
    await expect(page.locator('#admin-content-blocks [data-content-index="1"][data-content-field="body"]')).toBeFocused();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([
        { type: 'text', body: '## [Safe updated body.](https://example.com)', align: 'left' },
        { type: 'quote', text: '', author: '', align: 'left' }
      ]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#admin-content-blocks [data-content-field="body"]').first().click();
    await expect(campaignContentBlocks.locator('.admin-content-block__format-select').first()).toHaveValue('h2');
    await expect(campaignContentBlocks.locator('.admin-content-block__chrome').first()).toHaveCSS('opacity', '1');
    await expect(campaignContentBlocks.locator('.admin-content-block__chrome').first()).toHaveAttribute('aria-hidden', 'false');
    await page.locator('#admin-session-summary').click();
    await expect(campaignContentBlocks.locator('.admin-content-block__chrome').first()).toHaveCSS('opacity', '0');
    await expect(campaignContentBlocks.locator('.admin-content-block__chrome').first()).toHaveAttribute('aria-hidden', 'true');
    await expect(campaignContentBlocks.locator('.admin-content-block__chrome button').first()).toHaveAttribute('tabindex', '-1');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([
        { type: 'text', body: '## Mixed heading\n\nMixed paragraph', align: 'left' },
        { type: 'quote', text: '', author: '', align: 'left' }
      ]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#admin-content-blocks [data-content-field="body"]').first().evaluate((editor: HTMLElement) => {
      const heading = editor.querySelector('h2')?.firstChild;
      const paragraph = editor.querySelector('p')?.firstChild;
      if (!heading || !paragraph) throw new Error('Expected heading and paragraph nodes');
      const range = document.createRange();
      range.setStart(heading, 0);
      range.setEnd(paragraph, paragraph.textContent?.length || 0);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editor.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await expect(campaignContentBlocks.locator('.admin-content-block__format-select').first()).toHaveValue('multiple');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([
        { type: 'text', body: '## [Safe updated body.](https://example.com)', align: 'left' },
        { type: 'quote', text: '', author: '', align: 'left' }
      ]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#admin-content-blocks [data-content-field="body"]').first().click();
    await campaignContentBlocks.getByLabel('Align center').first().click();
    const quoteEditor = page.locator('#admin-content-blocks [data-content-field="text"]');
    await quoteEditor.click();
    await expect(page.locator('#admin-content-blocks .content-block--quote [data-content-action="up"]')).toHaveCSS('font-style', 'normal');
    await quoteEditor.fill('A thoughtful pull quote.');
    await quoteEditor.selectText();
    await campaignContentBlocks.getByLabel('Italic').last().click();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'video', provider: 'local', src: '/assets/videos/campaigns/their-love/video.webm', caption: 'Proof of concept video', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#admin-content-blocks .content-block--video video source')).toHaveAttribute('src', '/assets/videos/campaigns/their-love/video.webm');
    await expect(page.locator('#admin-content-blocks .content-block--video video source')).toHaveAttribute('type', 'video/webm');
    await expect.poll(async () => page.locator('#admin-content-preview-mobile').evaluate((iframe: HTMLIFrameElement) => iframe.srcdoc)).toContain('video-embed--local');
    const localVideoBlock = page.locator('#admin-content-blocks .content-block--video');
    await localVideoBlock.getByRole('button', { name: 'Media settings' }).click();
    await expect(localVideoBlock.getByRole('combobox', { name: 'Provider' })).toHaveValue('local');
    await expect(localVideoBlock.getByRole('textbox', { name: 'Source URL' })).toHaveValue('/assets/videos/campaigns/their-love/video.webm');
    await expect(localVideoBlock.getByLabel('Upload poster image')).toBeVisible();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'video', provider: 'youtube', video_id: 'demo-video', caption: '', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect.poll(() => calls.contentPreview.at(-1)?.draft.longContent?.[0]?.type).toBe('video');
    await expect.poll(async () => page.locator('#admin-content-preview-mobile').evaluate((iframe: HTMLIFrameElement) => iframe.srcdoc)).toContain('https://www.youtube.com/watch?v=demo-video');
    await expect.poll(async () => page.locator('#admin-content-preview-mobile').evaluate((iframe: HTMLIFrameElement) => iframe.srcdoc)).not.toContain('https://www.youtube-nocookie.com/embed/demo-video');
    await expect(page.locator('#admin-content-blocks .content-block--video iframe')).toHaveCount(0);
    await expect(page.locator('#admin-content-blocks .content-block--video a[href="https://www.youtube.com/watch?v=demo-video"]')).toBeVisible();
    const videoBlock = page.locator('#admin-content-blocks .content-block--video');
    await videoBlock.getByRole('button', { name: 'Media settings' }).click();
    await videoBlock.getByRole('combobox', { name: 'Provider' }).selectOption('local');
    await expect(videoBlock.locator('.admin-content-block__settings-panel')).toBeVisible();
    await expect(videoBlock.getByRole('textbox', { name: 'Source URL' })).toBeVisible();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'video', provider: 'youtube', video_id: 'demo-video', caption: '', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await videoBlock.locator('.hero__video--youtube-facade').click({ position: { x: 20, y: 20 } });
    await expect(videoBlock).toHaveClass(/is-active/);
    await expect(videoBlock.locator('.admin-content-block__chrome')).toHaveCSS('opacity', '1');
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([
        { type: 'text', body: '## [Safe updated body.](https://example.com)', align: 'center' },
        { type: 'quote', text: 'A thoughtful pull quote.', author: '', align: 'left' }
      ]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#admin-content-editor').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect(page.locator('#admin-content-status')).toContainText('Preview is ready.');

    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('#admin-content-publish').click();
    await expect(page.locator('#admin-campaign-status')).toContainText('Published. Your changes are live.');
    await expect.poll(() => calls.projectPublish.length).toBe(1);

    expect(calls.contentPreview.length).toBeGreaterThanOrEqual(2);
    expect(calls.contentPreview.at(-1)?.draft.longContent).toEqual([
      { type: 'text', body: '## [Safe updated body.](https://example.com)', align: 'center' },
      { type: 'quote', text: 'A thoughtful pull quote.', author: '', align: 'left' }
    ]);
    expect(calls.authStart).toHaveLength(0);
  });

  for (const width of [1280, 390]) test(`tracks campaign deployment and preserves retry at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const calls = await signInWithMagicToken(page);
    let conclusion = '';
    await page.route('**/admin/campaigns/deployment?**', route => route.fulfill({
      headers: JSON_HEADERS,
      body: JSON.stringify({ deployment: { status: conclusion ? 'completed' : 'in_progress', conclusion, runId: 123, url: 'https://github.com/aindaco1/pool/actions/runs/123' } })
    }));
    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-settings-path="runner_report_excluded_emails"]').getByRole('checkbox', { name: 'Assigned runner', exact: true }).uncheck();
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-content-publish').click();
    const status = page.locator('#admin-campaign-status');
    await expect(status).toContainText('Building and deploying', { timeout: 12000 });
    await expect(status.locator('progress')).not.toHaveAttribute('value');
    await expect(status.locator('[data-state="complete"]')).toContainText(['Saved']);
    await expect(status.locator('[aria-current="step"]')).toContainText('Deploying');
    await expect(page.locator('#admin-content-publish')).toBeDisabled();
    expect(await status.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('publishing-progress.png') });
    conclusion = 'failure';
    await expect(status).toContainText('deployment failed', { timeout: 12000 });
    await expect(status).toHaveAttribute('role', 'alert');
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    expect(calls.projectSave).toHaveLength(1);
    conclusion = 'success';
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-content-publish').click();
    await expect(status).toContainText('Your changes are live.');
    await expect(status.locator('progress')).toHaveCount(0);
    expect(calls.projectSave).toHaveLength(1);
    expect(calls.projectPublish).toHaveLength(2);
  });

  test('follows a replacement deployment without reporting failure or publishing again', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    const deployments = [
      { status: 'queued', conclusion: '', runId: 123, replacementPending: true },
      { status: 'in_progress', conclusion: '', runId: 456 },
      { status: 'completed', conclusion: 'success', runId: 456 }
    ];
    const trackedIds: (string | null)[] = [];
    await page.route('**/admin/campaigns/deployment?**', route => {
      trackedIds.push(new URL(route.request().url()).searchParams.get('runId'));
      const deployment = deployments[Math.min(trackedIds.length - 1, deployments.length - 1)];
      return route.fulfill({ headers: JSON_HEADERS, body: JSON.stringify({ deployment: { ...deployment, url: 'https://github.com/aindaco1/pool/actions/runs/' + deployment.runId } }) });
    });
    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-settings-path="runner_report_excluded_emails"]').getByRole('checkbox', { name: 'Assigned runner', exact: true }).uncheck();
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-content-publish').click();
    const status = page.locator('#admin-campaign-status');
    await expect(status).toContainText('Waiting for deployment');
    await expect(status).not.toHaveAttribute('role', 'alert');
    await expect(status).toContainText('Your changes are live.', { timeout: 18000 });
    expect(trackedIds.slice(0, 3)).toEqual([null, '123', '456']);
    await expect(status.getByRole('link', { name: 'View deployment' })).toHaveAttribute('href', 'https://github.com/aindaco1/pool/actions/runs/456');
    expect(calls.projectSave).toHaveLength(1);
    expect(calls.projectPublish).toHaveLength(1);
  });

  test('shares email entry across campaign reports and reminder suppression', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await selectAdminSection(page, 'Campaigns');
    const recipients = page.locator('[data-settings-path="runner_report_emails"]');
    const input = recipients.locator('input');
    const save = page.locator('#admin-campaign-save');
    await input.fill('second@example.com,runner@example.com,third@example.com');
    await expect(recipients.getByRole('button')).toHaveCount(3);
    await input.press('Backspace');
    await recipients.getByRole('button', { name: 'Remove email second@example.com' }).click();
    await expect(input).toBeFocused();
    await expect(save).toBeDisabled();
    await input.fill('pending@example.com');
    await expect(save).toBeEnabled();
    await expect(input).toHaveValue('pending@example.com');
    await save.click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    expect(calls.projectSave[0].changes).toContainEqual(expect.objectContaining({
      path: 'runner_report_emails', value: 'runner@example.com, pending@example.com'
    }));
    await expect(save).toBeDisabled();
    await selectAdminSection(page, 'Marketing');
    const suppression = page.locator('input[name="abandonedCheckoutEmail"]');
    await expect(suppression).toHaveAccessibleDescription(/Suppress stops abandoned-checkout reminders/);
    await suppression.fill('first@example.com');
    await suppression.press('Enter');
    expect(calls.abandonedSuppression).toHaveLength(0);
    await suppression.fill('second@example.com');
    await page.locator('[data-abandoned-suppression-action="suppress"]').click();
    await expect.poll(() => calls.abandonedSuppression.map(call => call.body.email))
      .toEqual(['first@example.com', 'second@example.com']);
    await expect(page.locator('.admin-marketing__suppression-email-list .admin-items__item')).toHaveCount(0);
  });

  test('previews and counts the editable card suffix and rejects invalid saves', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await selectAdminSection(page, 'Campaigns');
    const field = page.getByRole('combobox', { name: 'Card statement name', exact: true });
    const preview = page.locator('.admin-settings__statement');
    const title = page.locator('[data-settings-path="title"][data-settings-campaign="hand-relations"]');
    await expect(field).toHaveValue('');
    await expect(preview).toContainText('DUST WAVE* HANDRELATI');
    await expect(preview).toContainText('10 / 11 characters');
    await title.fill('Tubers');
    await expect(field).toHaveAttribute('placeholder', 'TUBERSPOOL');
    await expect(preview).toContainText('DUST WAVE* TUBERSPOOL');
    await expect(page.locator('datalist[id$="-suggestions"] option')).toHaveAttribute('value', 'TUBERS-POOL');
    await field.fill('TUBERS-POOL');
    await title.fill('El Río');
    await expect(preview).toContainText('DUST WAVE* TUBERS-POOL');
    await field.clear();
    await expect(preview).toContainText('DUST WAVE* ELRIO-POOL');
    await title.fill('Hand Relations');
    await field.fill('123*');
    await expect(preview).toContainText('Include a letter');
    await field.fill('HAND RELATIONS');
    await expect(preview).toContainText('14 / 11 characters');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await page.locator('#admin-campaign-save').click();
    await expect(field).toBeFocused();
    expect(calls.projectSave).toHaveLength(0);
    await field.fill('hand-pool 1');
    await expect(preview).toContainText('DUST WAVE* HAND-POOL 1');
    await expect(preview).toContainText('11 / 11 characters');
    await expect(field).toHaveAttribute('aria-invalid', 'false');
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    expect(calls.projectSave[0].changes).toContainEqual(expect.objectContaining({
      campaignSlug: 'hand-relations', path: 'statement_descriptor_suffix', value: 'hand-pool 1'
    }));
    expect(calls.projectPublish).toHaveLength(0);
  });

  test('saves assigned campaign runner opt-outs before publishing them', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await selectAdminSection(page, 'Campaigns');
    const reportUsers = page.locator('[data-settings-path="runner_report_excluded_emails"]');
    await reportUsers.getByRole('checkbox', { name: 'Assigned runner', exact: true }).uncheck();
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    expect(calls.projectSave[0].changes).toContainEqual(expect.objectContaining({
      campaignSlug: 'hand-relations',
      path: 'runner_report_excluded_emails',
      value: 'assigned@example.com, optedout@example.com, former@example.com'
    }));
    expect(calls.projectPublish).toHaveLength(0);
    await expect(page.locator('#admin-campaign-save')).toBeDisabled();
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-content-publish').click();
    await expect.poll(() => calls.projectPublish.length).toBe(1);
    expect(calls.projectPublish[0].baseRevision).toBe('draft:e2e-1');
  });

  test('preserves a saved unpublished campaign draft across browser refresh', async ({ page }) => {
    const calls = await routeAdminWorker(page, { role: 'campaign_user' });
    await page.route(`${WORKER_BASE}/admin/session`, route => route.fulfill({
      headers: JSON_HEADERS,
      body: JSON.stringify({ user: { email: 'creator@example.com', role: 'campaign_user', campaignSlugs: ['hand-relations'] }, csrfToken: 'csrf-test-token' })
    }));
    await page.goto('/admin/');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
    const body = page.locator('#admin-content-blocks [data-content-field="body"]').first();
    await expect(body).toContainText('Existing body');
    await body.fill('Campaign text that must survive a refresh.');
    await page.locator('#admin-content-save-draft').click();
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await expect(page.locator('#admin-content-status')).toContainText('These changes have not been published.');
    const dialog = page.waitForEvent('dialog');
    const reload = page.reload();
    const warning = await dialog;
    expect(warning.type()).toBe('beforeunload');
    await warning.accept();
    await reload;
    await expect(body).toContainText('Campaign text that must survive a refresh.');
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await expect(page.locator('#admin-content-status')).toContainText('Browser draft restored.');
    expect(calls.contentPublish).toHaveLength(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pool-admin-content-draft:en:hand-relations') || '{}').longContent[0].body)).toContain('Campaign text that must survive a refresh.');
  });

  for (const language of ['en', 'es']) {
    test(`keeps a conflicting browser draft from overwriting another creator through Preview after refresh (${language})`, async ({ page }) => {
      const calls = await routeAdminWorker(page, { role: 'campaign_user' });
      await page.route(`${WORKER_BASE}/admin/session`, route => route.fulfill({
        headers: JSON_HEADERS,
        body: JSON.stringify({ user: { email: 'creator@example.com', role: 'campaign_user', campaignSlugs: ['hand-relations'] }, csrfToken: 'csrf-test-token' })
      }));
      await page.goto((language === 'es' ? '/es' : '') + '/admin/');
      await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
      const body = page.locator('#admin-content-blocks [data-content-field="body"]').first();
      await expect(body).toContainText('Existing body');
      await body.fill('Older local paragraph');
      const storedKey = `pool-admin-content-draft:${language}:hand-relations`;
      const original = await page.evaluate(key => localStorage.getItem(key), storedKey);
      const saves: any[] = [];
      const collaborator = { slug: 'hand-relations', title: 'Hand Relations', shortBlurb: 'Existing blurb.',
        longContent: [{ type: 'text', body: 'Another creator’s complete campaign' }],
        baseRevision: 'draft:collaborator', hasWorkingCopy: true, hasUnpublishedChanges: true };
      await page.route(`${WORKER_BASE}/admin/campaigns/draft**`, async route => {
        if (route.request().method() === 'GET') {
          await route.fulfill({ headers: JSON_HEADERS, body: JSON.stringify({ campaign: collaborator }) });
          return;
        }
        const submitted = route.request().postDataJSON();
        saves.push(submitted);
        const stale = submitted.baseRevision !== collaborator.baseRevision;
        await route.fulfill({ status: stale ? 409 : 200, headers: JSON_HEADERS,
          body: JSON.stringify(stale ? { code: 'campaign_revision_conflict', error: 'Project changed; edits kept.' } : { success: true, ...collaborator }) });
      });
      page.on('dialog', dialog => dialog.accept());
      await page.reload();
      await expect(body).toContainText('Older local paragraph');
      await expect(page.locator('#admin-content-status')).toContainText(language === 'es' ? 'Compáralos con el proyecto guardado' : 'Compare them with the saved project');
      for (const width of language === 'es' ? [390] : [1280, 834, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.locator('#admin-content-status').scrollIntoViewIfNeeded();
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(document.getAnimations().filter(animation =>
            animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})));
        });
        await page.screenshot({ path: `tmp/campaign-draft-conflict-${language}-${width}.png` });
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await body.fill('Older local paragraph with another edit');
      await page.reload();
      await expect(body).toContainText('Older local paragraph with another edit');
      await page.locator('#admin-campaign-preview-publish').click();
      await expect.poll(() => saves.length).toBe(1);
      expect(saves[0].baseRevision).toBe('live:e2e');
      await expect(page.locator('#admin-campaign-status')).toContainText(language === 'es' ? 'Se guardó una versión más reciente' : 'A newer version was saved elsewhere');
      expect(calls.previewPublish).toHaveLength(0);
      expect(calls.projectPublish).toHaveLength(0);
      const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}'), storedKey);
      expect(after.publishedSnapshot).toBe(JSON.parse(original!).publishedSnapshot);
      expect(after.longContent[0].body).toContain('another edit');
    });
  }

  test('saves revisions before sharing a preview while keeping Publish separate', async ({ page }) => {
    const calls = await signInWithMagicToken(page);
    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
    const body = page.locator('#admin-content-blocks [data-content-field="body"]').first();
    await expect(body).toContainText('Existing body');
    await body.fill('Saved working revision for a friend.');
    await page.locator('#admin-content-save-draft').click();
    await expect(page.locator('#admin-campaign-save')).toBeEnabled();
    await page.locator('#admin-campaign-save').click();
    await expect(page.locator('#admin-campaign-save')).toBeDisabled();
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    expect(calls.projectPublish).toHaveLength(0);
    await body.fill('Latest revision included automatically in Preview.');
    await page.locator('#admin-campaign-preview-publish').click();
    const dialog = page.locator('dialog.admin-action-dialog');
    await expect(dialog).toBeVisible();
    expect(calls.projectSave).toHaveLength(2);
    expect(calls.projectSave[1].draft.longContent[0].body).toContain('Latest revision');
    const reviewers = dialog.locator('[data-campaign-preview-reviewers] input');
    await reviewers.fill('reviewer@example.com');
    await reviewers.press('Enter');
    await reviewers.fill('other@example.com');
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog).toHaveCount(0);
    expect(calls.previewPublish[0].reviewerEmails).toBe('reviewer@example.com, other@example.com');
    expect(calls.previewPublish[0].workingRevision).toBe('draft:e2e-2');
    expect(calls.projectPublish).toHaveLength(0);
    await expect(page.locator('#admin-campaign-save')).toBeDisabled();
    await expect(page.locator('#admin-content-publish')).toBeEnabled();
    await page.screenshot({ path: 'tmp/project-save-preview.png' });
  });

  for (const view of [
    { name: 'desktop', width: 1280, lang: 'en' },
    { name: 'tablet', width: 834, lang: 'en' },
    { name: 'mobile', width: 390, lang: 'en' },
    { name: 'mobile-es', width: 390, lang: 'es' }
  ]) {
    test(`keeps project save controls usable on ${view.name}`, async ({ page }) => {
      await page.setViewportSize({ width: view.width, height: 1000 });
      await routeAdminWorker(page, { role: 'campaign_user' });
      await page.goto((view.lang === 'es' ? '/es' : '') + '/admin/?admin_login=admin-token');
      const contentTab = page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]');
      await expect(contentTab).toBeAttached();
      if (await contentTab.isVisible()) {
        await contentTab.click();
      } else {
        await page.locator('[data-campaign-settings-panel="hand-relations"] .admin-campaign-section-tabs + .admin-mobile-tab-select select').selectOption('content');
      }
      const body = page.locator('#admin-content-blocks [data-content-field="body"]').first();
      await expect(body).toContainText('Existing body');
      await body.fill('Working project revision.');
      await page.locator('#admin-content-save-draft').click();
      await expect(page.locator('#admin-campaign-save')).toBeEnabled();
      const boxes = await Promise.all(['#admin-campaign-save', '#admin-campaign-preview-publish', '#admin-content-publish'].map(id => page.locator(id).boundingBox()));
      expect(boxes.every(box => box && box.x >= 0 && box.x + box.width <= view.width)).toBe(true);
      expect(Math.max(...boxes.map(box => box!.y)) - Math.min(...boxes.map(box => box!.y))).toBeLessThan(2);
      await page.locator('#admin-campaign-save').click();
      await expect(page.locator('#admin-campaign-save')).toBeDisabled();
      await expect(page.locator('#admin-content-publish')).toBeEnabled();
      await page.screenshot({ path: `tmp/project-save-${view.name}.png` });
    });
  }

  test('lets an assigned campaign user upload an add-on photo and publish a live campaign revision', async ({ page }) => {
    const calls = await routeAdminWorker(page, { role: 'campaign_user' });
    await page.goto('/admin/?admin_login=creator-token');
    await expect(page.locator('#admin-app')).toBeVisible();
    const panel = page.locator('[data-campaign-settings-panel="hand-relations"]');
    await panel.locator('[data-campaign-settings-subtab="campaign_add_ons"]').click();
    const addOns = panel.locator('[data-settings-path="campaign_add_ons"]');
    // Existing and newly added products inherit the owning campaign, even
    // though individual product records have no campaign_slug field.
    for (const isNew of [false, true]) {
      if (isNew) {
        await addOns.getByRole('button', { name: 'Add product', exact: true }).click();
        await addOns.locator('[data-add-on-product-field="name"]').first().fill('New print');
      }
      await addOns.locator('[data-add-on-product-image-upload]').first().setInputFiles({
        name: isNew ? 'new-print.png' : 'poster.png', mimeType: 'image/png', buffer: tinyPng
      });
      await expect.poll(() => calls.imageUpload.length).toBe(isNew ? 2 : 1);
      expect(calls.imageUpload.at(-1)).toMatchObject({ kind: 'campaign-add-on', campaignSlug: 'hand-relations' });
    }
    await expect(page.locator('#admin-campaign-save')).toBeEnabled();
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    const change = calls.projectSave[0].changes.find((change: any) => change.path === 'campaign_add_ons');
    expect(JSON.parse(change.value).map((product: any) => product.image_url)).toEqual([
      '/assets/images/campaigns/hand-relations/image-e2e.png',
      '/assets/images/campaigns/hand-relations/image-e2e.png'
    ]);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-content-publish').click();
    await expect.poll(() => calls.projectPublish.length).toBe(1);
    expect(calls.projectPublish[0].baseRevision).toBe('draft:e2e-1');
  });

  test('stages content editor media locally and uploads it only when publishing', async ({ page }) => {
    const calls = await signInWithMagicToken(page);

    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
    await expect.poll(() => calls.contentPreview.length).toBeGreaterThanOrEqual(1);

    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([{ type: 'image', src: '', alt: 'Uploaded still', caption: '', align: 'left' }]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const imageBlock = page.locator('#admin-content-blocks .content-block--image');
    await imageBlock.getByRole('button', { name: 'Media settings' }).click();
    const uploadInput = imageBlock.locator('input[data-content-action="select-media-upload"]');
    await expect(uploadInput).toHaveAttribute('aria-label', 'Upload image');
    await expect(uploadInput).toHaveAttribute('aria-describedby', /admin-content-media-status-/);
    await uploadInput.setInputFiles({
      name: 'content-upload.png',
      mimeType: 'image/png',
      buffer: tinyPng
    });

    await expect.poll(() => calls.imageUpload.length).toBe(0);
    const previewImage = imageBlock.locator('img');
    await expect(previewImage).toHaveAttribute('src', /^blob:/);
    await expect.poll(async () => previewImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(JSON.parse(await page.locator('#admin-content-long-content').inputValue())[0].src).toBe('');
    await expect(page.locator('#admin-content-publish')).toBeEnabled();

    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('#admin-content-publish').click();
    await expect.poll(() => calls.imageUpload.length).toBe(1);
    expect(calls.imageUpload[0]).toMatchObject({
      filename: 'content-upload.png',
      contentType: 'image/png',
      kind: 'campaign-content',
      campaignSlug: 'hand-relations',
      collection: 'content',
      fieldPath: 'long_content[0].src'
    });
    await expect.poll(() => calls.projectPublish.length).toBe(1);
    expect(calls.projectSave[0].draft.longContent[0]).toMatchObject({
      type: 'image',
      src: '/assets/images/campaigns/hand-relations/image-e2e.png',
      alt: 'Uploaded still'
    });
  });

  for (const lang of ['en', 'es']) {
    test(`${lang}: keeps uploaded hero previews visible before deployment and localizes upload errors`, async ({ page }) => {
      const calls = await routeAdminWorker(page);
      await page.goto(`${lang === 'es' ? '/es' : ''}/admin/?admin_login=admin-token`);
      await expect(page.locator('#admin-app')).toBeVisible();
      await page.locator('#admin-tab-campaigns').click();
      const hero = page.locator('[data-settings-path="hero_image"][data-settings-campaign="hand-relations"]');
      const imageData = await page.evaluate(() => {
        const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#47654c'; context.fillRect(0, 0, 640, 360);
        context.fillStyle = '#ffffff'; context.font = '32px sans-serif'; context.fillText('Local image preview', 150, 190);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await hero.locator('input[type="file"]').setInputFiles({ name: 'new-hero.png', mimeType: 'image/png', buffer: Buffer.from(imageData, 'base64') });
      await expect.poll(() => calls.imageUpload.length).toBe(1);
      await expect(hero.locator('img')).toHaveAttribute('src', /^blob:/);
      await hero.locator('img').scrollIntoViewIfNeeded();
      await expect.poll(() => hero.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      await expect(hero.locator('input[type="file"]')).toBeEnabled();
      const previewUrl = await hero.locator('img').getAttribute('src');
      await page.route(`${WORKER_BASE}/admin/settings/image-upload`, route => route.fulfill({
        status: 413, headers: JSON_HEADERS, body: JSON.stringify({ error: 'Request body too large' })
      }));
      await hero.locator('input[type="file"]').setInputFiles({ name: 'rejected.png', mimeType: 'image/png', buffer: tinyPng });
      await expect(hero.locator('.admin-settings__image-status')).toContainText(lang === 'es' ? 'El archivo supera el tamaño permitido' : 'This upload is too large');
      await expect(hero.locator('img')).toHaveAttribute('src', previewUrl!);
      await page.locator('#admin-campaign-save').click();
      await expect.poll(() => calls.projectSave.length).toBe(1);
      expect(JSON.stringify(calls.projectSave)).toContain('/assets/images/campaigns/hand-relations/image-e2e.png');
      expect(JSON.stringify(calls.projectSave)).not.toMatch(/blob:|data:image/);
      await expect(hero.locator('img')).toHaveAttribute('src', /^blob:/);
      await hero.screenshot({ path: `tmp/shared-hero-preview-${lang}.png` });
    });

    test(`${lang}: renders nested Markdown and turns technical validation into readable feedback`, async ({ page }) => {
      await routeAdminWorker(page);
      await page.goto(`${lang === 'es' ? '/es' : ''}/admin/?admin_login=admin-token`);
      await expect(page.locator('#admin-app')).toBeVisible();
      await page.locator('#admin-tab-campaigns').click();
      await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
      await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
        textarea.value = JSON.stringify([{ type: 'text', body: '- **Dinosaurs ... *enough said***' }]);
        textarea.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const editor = page.locator('#admin-content-blocks [data-content-field="body"]');
      await expect(editor.locator('li strong em')).toHaveText('enough said');
      await expect(editor).not.toContainText('**');
      const preview = page.frameLocator('#admin-content-preview-mobile');
      await expect(preview.locator('li strong em')).toHaveText('enough said');
      await page.locator('#admin-content-preview-mobile').screenshot({ path: `tmp/shared-nested-markdown-${lang}.png` });
      await page.route(`${WORKER_BASE}/admin/campaigns/draft`, route => {
        if (route.request().method() !== 'POST') return route.fallback();
        return route.fulfill({ status: 422, headers: JSON_HEADERS, body: JSON.stringify({
          error: 'changes[1]: Diary entry "Cast!" content is invalid: longContent[0].src is required.'
        }) });
      });
      await page.locator('#admin-campaign-save').click();
      const status = page.locator('#admin-campaign-status');
      await expect(status).toContainText(lang === 'es' ? 'Bloque de contenido 1' : 'Content block 1');
      await expect(status).toContainText(lang === 'es' ? 'añade un valor' : 'add a value');
      await expect(status).toContainText('Cast!');
      await expect(status).not.toContainText('longContent[');
      await expect(status).not.toContainText('changes[');
      await expect(editor.locator('li strong em')).toHaveText('enough said');
    });
  }

  for (const lang of ['en', 'es']) test(`${lang}: removes saved and staged images without deleting their fields`, async ({ page }) => {
    const calls = await routeAdminWorker(page);
    await page.goto(`${lang === 'es' ? '/es' : ''}/admin/?admin_login=admin-token`);
    await expect(page.locator('#admin-app')).toBeVisible();
    await page.locator('#admin-tab-campaigns').click();
    const campaign = page.locator('[data-campaign-settings-panel="hand-relations"]');
    for (const path of ['hero_image', 'hero_image_wide', 'creator_image', 'campaign_background', 'progress_background']) {
      const field = campaign.locator(`[data-settings-path="${path}"]`);
      await field.getByRole('button', { name: lang === 'es' ? 'Quitar imagen' : 'Remove image', exact: true }).click();
      await expect(field.locator('img')).not.toHaveAttribute('src', /.+/);
      expect(await field.evaluate((element: any) => element.value)).toBe('');
    }
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    for (const path of ['hero_image', 'hero_image_wide', 'creator_image', 'campaign_background', 'progress_background']) {
      expect(calls.projectSave[0].changes).toContainEqual(expect.objectContaining({ path, value: '' }));
    }
    await campaign.locator('[data-campaign-settings-subtab="content"]').click();
    const json = page.locator('#admin-content-long-content');
    await json.evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([
        { type: 'image', src: '/assets/images/old.png', alt: 'Keep description', caption: 'Keep caption' },
        { type: 'gallery', images: [{ src: '/assets/images/gallery.png', alt: 'Gallery' }] },
        { type: 'video', provider: 'local', src: '/assets/videos/clip.mp4', poster: '/assets/images/poster.png' }
      ]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const blocks = page.locator('#admin-content-blocks');
    const image = blocks.locator('.content-block--image');
    await image.locator('[data-content-action="toggle-media-settings"]').click();
    await image.locator('input[type="file"]').setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgo=', 'base64') });
    await image.locator('[data-content-action="toggle-media-settings"]').click();
    await image.locator('[data-content-action="remove-media"]').click();
    await expect(image.locator('img')).toHaveCount(0);
    const gallery = blocks.locator('.content-block--gallery');
    await gallery.locator('[data-content-action="toggle-gallery-image-settings"]').click();
    await gallery.locator('[data-content-action="remove-media"]').click();
    await expect(gallery.locator('img')).toHaveCount(0);
    const video = blocks.locator('.content-block--video');
    await video.locator('[data-content-action="toggle-media-settings"]').click();
    await video.locator('[data-content-action="remove-media"]').click();
    const value = JSON.parse(await json.inputValue());
    expect(value[0]).toMatchObject({ src: '', alt: 'Keep description', caption: 'Keep caption' });
    expect(value[1].images[0].src).toBe('');
    expect(value[2]).toMatchObject({ src: '/assets/videos/clip.mp4', poster: '' });
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(2);
    expect(calls.projectSave[1].draft.longContent[0].src).toBe('');
    expect(calls.imageUpload).toHaveLength(0);
  });

  test('removes tier, product, and decision images while preserving their entries', async ({ page }) => {
    const calls = await routeAdminWorker(page);
    await page.goto('/admin/?admin_login=admin-token');
    await expect(page.locator('#admin-app')).toBeVisible();
    await page.locator('#admin-tab-campaigns').click();
    const campaign = page.locator('[data-campaign-settings-panel="hand-relations"]');
    for (const [tab, path] of [['tiers', 'tiers'], ['campaign_add_ons', 'campaign_add_ons'], ['decisions', 'decisions']]) {
      await campaign.locator(`[data-campaign-settings-subtab="${tab}"]`).click();
      const editor = campaign.locator(`[data-settings-path="${path}"]`);
      for (const remove of await editor.locator('[data-settings-media-remove]').all()) {
        await remove.click();
        await expect(remove).toBeDisabled();
      }
    }
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    const changes = calls.projectSave[0].changes;
    expect(JSON.parse(changes.find((change: any) => change.path === 'tiers').value)[0]).toMatchObject({ id: 'frame-slot', image: '' });
    expect(JSON.parse(changes.find((change: any) => change.path === 'campaign_add_ons').value)[0]).toMatchObject({ id: 'poster-pack', image_url: '' });
    expect(JSON.parse(changes.find((change: any) => change.path === 'decisions').value)[0].options).toEqual([{ label: 'A', image: '' }, { label: 'B', image: '' }]);
    await selectAdminSection(page, 'Add-ons');
    const products = page.locator('[data-settings-path="add_ons.products"]');
    for (const remove of await products.locator('[data-settings-media-remove]').all()) await remove.click();
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-addons-publish').click();
    await expect.poll(() => calls.settingsPublish.length).toBe(1);
    const value = JSON.parse(calls.settingsPublish[0].changes.find((change: any) => change.path === 'add_ons.products').value);
    expect(value.map((product: any) => product.image_url)).toEqual(['', '']);
    expect(value.map((product: any) => product.id)).toEqual(['dust-wave-sticker', 'dust-wave-shirt']);
  });

  test('shared image removal keeps Diary and Blast editor contexts separate', async ({ page }) => {
    const calls = await routeAdminWorker(page);
    await page.route('**/admin/marketing/announcements**', route => route.fulfill({ status: 200, headers: JSON_HEADERS, body: JSON.stringify({ announcements: [] }) }));
    await page.goto('/admin/?admin_login=admin-token');
    await expect(page.locator('#admin-app')).toBeVisible();
    await page.locator('#admin-tab-campaigns').click();
    const campaign = page.locator('[data-campaign-settings-panel="hand-relations"]');
    for (const tab of ['diary', 'blast']) {
      await campaign.locator(`[data-campaign-settings-subtab="${tab}"]`).click();
      const editor = campaign.locator(tab === 'diary' ? '[data-diary-content-editor]' : '[data-marketing-announcement-content-editor]').first();
      await editor.locator('select[data-content-action="type"]').first().selectOption('image');
      const block = editor.locator('.content-block--image').first();
      await block.locator('[data-content-action="toggle-media-settings"]').click();
      await block.locator('[data-content-field="alt"]').fill(`${tab} description`);
      await block.locator('input[type="file"]').setInputFiles({ name: `${tab}.png`, mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgo=', 'base64') });
      await block.locator('[data-content-action="toggle-media-settings"]').click();
      await block.locator('[data-content-action="remove-media"]').click();
      await expect(block.locator('img')).toHaveCount(0);
      const state = await editor.evaluate((element: any) => element.__contentBlocks);
      expect(state[0]).toMatchObject({ type: 'image', src: '', alt: `${tab} description` });
      expect(state[0]._pendingUpload).toBeUndefined();
    }
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    const diary = JSON.parse(calls.projectSave[0].changes.find((change: any) => change.path === 'diary').value);
    expect(diary[0].content[0]).toMatchObject({ src: '', alt: 'diary description' });
    expect(calls.imageUpload).toHaveLength(0);
  });

  test('removing an image wins over a late upload response', async ({ page }) => {
    const calls = await routeAdminWorker(page);
    let finishUpload: () => void = () => {};
    const pending = new Promise<void>(resolve => { finishUpload = resolve; });
    let requested = false;
    await page.route('**/admin/settings/logo-upload', async route => {
      requested = true;
      await pending;
      await route.fulfill({ status: 200, headers: JSON_HEADERS, body: JSON.stringify({ path: '/assets/images/late.png' }) });
    });
    await page.goto('/admin/?admin_login=admin-token');
    await expect(page.locator('#admin-app')).toBeVisible();
    await selectAdminSection(page, 'Settings');
    await selectSettingsSection(page, 'Design');
    const field = page.locator('[data-settings-path="platform.logo_path"]');
    await field.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgo=', 'base64') });
    await expect.poll(() => requested).toBe(true);
    await field.getByRole('button', { name: 'Remove image', exact: true }).click();
    finishUpload();
    await expect(field.locator('input[type="file"]')).toBeEnabled();
    await expect(field.locator('img')).not.toHaveAttribute('src', /.+/);
    expect(await field.evaluate((element: any) => element.value)).toBe('');
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#admin-settings-publish').click();
    await expect.poll(() => calls.settingsPublish.length).toBe(1);
    expect(calls.settingsPublish[0].changes).toContainEqual(expect.objectContaining({ path: 'platform.logo_path', value: '' }));
  });

  for (const lang of ['en', 'es']) test(`${lang}: keeps media panels contained and previews selected images before upload`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    const calls = await routeAdminWorker(page);
    await page.goto(`${lang === 'es' ? '/es' : ''}/admin/?admin_login=admin-token`);
    await expect(page.locator('#admin-app')).toBeVisible();
    await page.locator('#admin-tab-campaigns').click();
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="content"]').click();
    await page.locator('#admin-content-long-content').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = JSON.stringify([
        { type: 'image', src: '', alt: '', decorative: false, align: 'left' },
        { type: 'gallery', layout: 'grid', images: [{ src: '/assets/images/defaults/dust-wave-square.png', alt: '' }, { src: '/assets/images/defaults/dust-wave-square.png', alt: '' }] }
      ]);
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const imageBlock = page.locator('#admin-content-blocks .content-block--image');
    await imageBlock.locator('[data-content-action="toggle-media-settings"]').click();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1600; canvas.height = 900;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#47654c'; ctx.fillRect(0, 0, 1600, 900);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await imageBlock.locator('input[type="file"]').setInputFiles({
      name: '748568022_18053899544565356_1688649881038302047_n.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64')
    });
    await imageBlock.locator('[data-content-action="toggle-media-settings"]').click();
    const panel = imageBlock.locator('.admin-content-block__settings-panel');
    for (const width of [1280, 820, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      if (width < 724) await expect(page.locator('#mobile-nav')).toBeHidden();
      await expect(panel).toBeVisible();
      expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      const bounds = await panel.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
      await panel.evaluate(element => element.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `tmp/editor-media-full-${lang}-${width}.png` });
      const headingHit = await panel.locator('h3').evaluate(heading => {
        const box = heading.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + 5, box.top + 5);
        return { correct: heading.contains(hit), hit: hit?.outerHTML.slice(0, 400) };
      });
      expect(headingHit, JSON.stringify(headingHit)).toMatchObject({ correct: true });
      await panel.screenshot({ path: `tmp/editor-media-panel-${lang}-${width}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 1000 });
    const galleryButton = page.locator('#admin-content-blocks .admin-content-block__settings-button--gallery-image').nth(1);
    await galleryButton.scrollIntoViewIfNeeded();
    await expect.poll(async () => {
      const buttonBox = await galleryButton.boundingBox();
      if (!buttonBox) return false;
      return panel.evaluate((element, rect) => {
        const box = element.getBoundingClientRect();
        const x = Math.max(box.left, rect.x) + 5;
        const y = Math.max(box.top, rect.y) + 5;
        if (x >= Math.min(box.right, rect.x + rect.width) || y >= Math.min(box.bottom, rect.y + rect.height)) return true;
        return element.contains(document.elementFromPoint(x, y));
      }, buttonBox);
    }).toBe(true);
    const frame = page.frameLocator('#admin-content-preview-mobile');
    const previewImage = frame.locator('img').first();
    await expect(previewImage).toHaveAttribute('src', /^data:image\//);
    await expect.poll(() => previewImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(960);
    await expect.poll(() => previewImage.evaluate(image => image.getBoundingClientRect().width <= document.documentElement.clientWidth)).toBe(true);
    await expect.poll(() => previewImage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(calls.imageUpload).toHaveLength(0);
    expect(await page.locator('#admin-content-long-content').inputValue()).not.toContain('preview-');
    expect(JSON.stringify(calls.contentPreview)).not.toContain('data:image');
    expect(JSON.stringify(calls.contentPreview)).not.toContain('blob:');
    await page.screenshot({ path: `tmp/editor-media-panel-${lang}-desktop.png`, fullPage: true });
    await page.locator('#admin-content-preview-mobile').screenshot({ path: `tmp/editor-image-mobile-preview-${lang}.png` });
    await page.locator('#admin-campaign-save').click();
    await expect.poll(() => calls.projectSave.length).toBe(1);
    await imageBlock.locator('img').first().scrollIntoViewIfNeeded();
    await expect.poll(() => imageBlock.locator('img').first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1600);
    await expect(previewImage).toHaveAttribute('src', /^data:image\//);
    await expect.poll(() => previewImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(960);
    expect(JSON.stringify(calls.projectSave)).not.toMatch(/blob:|data:image/);
  });

  test('uploads diary entry staged media before saving the whole project', async ({ page }) => {
    const calls = await signInWithMagicToken(page);

    await selectAdminSection(page, 'Campaigns');
    await page.locator('[data-campaign-settings-panel="hand-relations"] [data-campaign-settings-subtab="diary"]').click();

    const diaryField = page.locator('[data-settings-path="diary"][data-settings-campaign="hand-relations"]');
    const diaryPhase = diaryField.locator('select[data-collection-field="phase"]').first();
    await expect(diaryPhase.locator('option')).toHaveText(['Launch', 'Fundraising', 'Production', 'Post-Production', 'Fulfillment']);
    await diaryPhase.selectOption({ label: 'Post-Production' });
    const diaryContentEditor = diaryField.locator('[data-diary-content-editor]').first();
    await diaryContentEditor.locator('select[data-content-action="type"]').first().selectOption('image');

    const imageBlock = diaryContentEditor.locator('.content-block--image').first();
    await imageBlock.getByRole('button', { name: 'Media settings' }).click();
    await imageBlock.locator('input[data-content-action="select-media-upload"]').setInputFiles({
      name: 'diary-still.png',
      mimeType: 'image/png',
      buffer: tinyPng
    });

    await expect.poll(() => calls.imageUpload.length).toBe(0);
    await expect.poll(async () => imageBlock.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('#admin-content-publish')).toBeEnabled();

    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('#admin-content-publish').click();

    await expect.poll(() => calls.imageUpload.length).toBe(1);
    expect(calls.imageUpload[0]).toMatchObject({
      filename: 'diary-still.png',
      contentType: 'image/png',
      kind: 'campaign-content',
      campaignSlug: 'hand-relations',
      collection: 'diary',
      fieldPath: 'diary[0].content[0].src'
    });

    await expect.poll(() => calls.projectSave.length).toBe(1);
    const previewDiaryChange = calls.projectSave[0].changes.find((change: any) => change.path === 'diary');
    expect(JSON.parse(previewDiaryChange.value)[0].phase).toBe('post-production');
    expect(JSON.parse(previewDiaryChange.value)[0].content[0]).toMatchObject({
      type: 'image',
      src: '/assets/images/campaigns/hand-relations/image-e2e.png'
    });
    await expect.poll(() => calls.projectPublish.length).toBe(1);
  });

  test('shows saved marketing referral links as full-width rows on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInWithMagicToken(page);

    await selectAdminSection(page, 'Marketing');
    const savedReferralRow = page.locator('#admin-marketing-referrals tbody tr').first();
    const savedReferralLinkCell = savedReferralRow.locator('td').nth(0);
    const savedReferralQrCell = savedReferralRow.locator('td').nth(1);
    const savedReferralLink = savedReferralLinkCell.locator('.admin-marketing__referral-link');
    await expect(savedReferralRow).toBeVisible();
    await expect(savedReferralLinkCell).toHaveAttribute('data-label', 'Link');
    await expect(savedReferralLink).toHaveText('test');
    await expect(savedReferralLink).toHaveAttribute('href', /\/campaigns\/hand-relations\//);
    await expect(savedReferralLink).toHaveCSS('display', 'block');
    await expect(savedReferralQrCell).toHaveAttribute('data-label', 'QR code');
    await expect(savedReferralQrCell.getByRole('button', { name: 'Download QR code PNG for test' })).toBeVisible();
    await expect(savedReferralQrCell.getByRole('button', { name: 'Download QR code SVG for test' })).toBeVisible();

    const rowBox = await savedReferralRow.boundingBox();
    const linkBox = await savedReferralLinkCell.boundingBox();
    expect(rowBox).not.toBeNull();
    expect(linkBox).not.toBeNull();
    expect(linkBox!.width).toBeGreaterThan(rowBox!.width * 0.8);
  });
});
