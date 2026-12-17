import { expect, type Page } from '@playwright/test';
import { axeViolations } from '../../../shared/dust-wave-platform/packages/test-core/src/rendering.js';

export async function expectNoAxeViolations(page: Page) {
  const violations = await axeViolations(page, { scriptPath: require.resolve('axe-core/axe.min.js') });
  expect(violations).toEqual([]);
}
