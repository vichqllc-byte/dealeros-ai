import { expect, test } from '@playwright/test';

// The whole life of one car, as a dealer does it. Uses the live NHTSA VIN service.
test('sign up, check a car, buy it, price it, sell it', async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const shot = (name: string) => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null;

  await page.goto('/dealer');
  await expect(page).toHaveURL(/\/$|\/\?/);
  await shot('01-landing');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('First name').fill('Test');
  await page.getByLabel('Last name').fill('Dealer');
  await page.getByLabel('Dealership name').fill('Sample Motors');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('a long enough sentence');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Test' })).toBeVisible();
  await shot('02-welcome');

  await page.goto('/dealer/settings');
  await page.getByLabel('Most you pay for a car').fill('2000');
  await page.getByLabel('Phone').fill('555-0100');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await shot('03-settings');

  await page.goto('/dealer/check');
  await page.getByLabel('VIN', { exact: true }).fill('1HGCM82633A004352');
  await page.getByRole('button', { name: 'Check this car' }).click();
  await expect(page.getByText(/Enter the mileage/)).toBeVisible();
  await page.getByLabel('Mileage').fill('142000');
  await page.getByLabel('Current bid or price').fill('1,400');
  await page.getByLabel('What you can sell it for').fill('4500');
  await page.getByLabel('Repairs').fill('500');
  await page.getByLabel('Transport').fill('200');
  await page.getByLabel('Auction fees').fill('300');
  await page.getByRole('button', { name: 'Check this car' }).click();
  await expect(page.getByText('Buy it', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('$2,000', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '2003 Honda Accord' })).toBeVisible();
  await shot('04-check');
  await page.getByRole('button', { name: 'I bought it' }).click();
  await page.getByRole('link', { name: 'Added. Open it' }).click();

  for (const stage of ['Inspecting', 'In repair', 'Pricing']) await page.getByRole('button', { name: `Move to ${stage}` }).click();
  await expect(page.getByRole('button', { name: 'Move to For sale' })).toBeVisible();
  await page.getByLabel('Set asking price').fill('4500');
  await page.getByRole('button', { name: 'Save price' }).click();
  await expect(page.getByText('$2,100').first()).toBeVisible(); // 4500 - 1400 - 1000
  await page.getByLabel('Title status').selectOption('Rebuilt');
  await expect(page.getByText(/Call or text 555-0100/)).toBeVisible();
  await shot('05-car');
  const carUrl = page.url();

  await page.goto('/dealer/customers');
  await page.getByRole('button', { name: 'Add a customer' }).click();
  await page.getByLabel('First name').fill('Ọlá');
  await page.getByLabel('Last name').fill('Buyer');
  await page.getByLabel('Phone').fill('555-0101');
  await page.getByLabel('What they want').fill('Sedan under $5,000');
  await page.getByRole('button', { name: 'Save customer' }).click();
  await page.getByRole('link', { name: /Ọlá Buyer/ }).click();
  await page.getByLabel('New note').fill('Wants to see it Saturday');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Wants to see it Saturday')).toBeVisible();
  await page.getByLabel('To do').fill('Call Ola back');
  await page.getByLabel('When').fill('2026-01-05T10:00');
  await page.getByRole('button', { name: 'Save reminder' }).click();
  await expect(page.getByText('Call Ola back', { exact: true })).toBeVisible();
  await shot('06-customer');

  await page.goto('/dealer/deals');
  await page.getByRole('button', { name: 'Start a deal' }).click();
  await page.getByLabel('Customer').selectOption({ label: 'Ọlá Buyer' });
  await page.getByLabel('Car', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Price discussed').fill('4300');
  await page.getByRole('button', { name: 'Save deal' }).click();
  await page.getByLabel('Stage for Ọlá Buyer').selectOption('NEGOTIATING');
  await expect(page.getByRole('heading', { name: /Negotiating/ })).toBeVisible();
  await shot('07-deals');

  await page.goto('/dealer');
  await expect(page.getByText('Call Ola back', { exact: true })).toBeVisible();
  await shot('08-today');

  await page.goto('/dealer/deals');
  await page.getByRole('button', { name: 'Do the paperwork' }).click();
  await expect(page.getByText('0 of 11 done')).toBeVisible();
  await page.getByLabel('Purchase agreement signed').click();
  await expect(page.getByText('1 of 11 done')).toBeVisible();
  await page.getByRole('button', { name: 'Make purchase agreement' }).click();
  const pdf = page.getByRole('link', { name: 'Purchase agreement (PDF)' });
  const response = await page.request.get((await pdf.getAttribute('href'))!);
  expect(response.headers()['content-type']).toBe('application/pdf');
  await page.getByLabel('Amount').fill('3000');
  await page.getByLabel('Rate (APR %)').fill('12');
  await page.getByLabel('Months').fill('24');
  await page.getByRole('button', { name: 'Work out the payment' }).click();
  await expect(page.getByText('$141.22 a month')).toBeVisible();
  await shot('09-sale');
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Mark as sold' }).click();
  await expect(page.getByText('Sold', { exact: true }).last()).toBeVisible();

  await page.goto('/dealer/reports');
  await expect(page.getByText('$1,900')).toBeVisible(); // 4300 - 1400 - 1000
  await shot('10-reports');

  await page.goto('/dealer/ask');
  await page.getByRole('button', { name: 'What is my profit?' }).click();
  await expect(page.getByText(/net profit is \$1,900/)).toBeVisible();

  const report = await page.request.get(`/api/vehicles/${carUrl.split('/').pop()}/report`);
  expect(report.headers()['content-type']).toBe('application/pdf');

  // A timed-out sign-in renews itself.
  await page.context().clearCookies({ name: 'access_token' });
  await page.goto('/dealer/inventory');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/dealer/, { timeout: 15_000 });

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goto('/dealer');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect(problems).toEqual([]);
});
