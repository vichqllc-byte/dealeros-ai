import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'a long enough sentence';

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('owner invites a buyer, who sees the lot but not the sales desk', async ({ browser }) => {
  const stamp = Date.now();
  const owner = await (await browser.newContext()).newPage();
  await owner.goto('/');
  await owner.getByRole('button', { name: 'Create an account' }).click();
  await owner.getByLabel('First name').fill('Olive');
  await owner.getByLabel('Last name').fill('Owner');
  await owner.getByLabel('Dealership name').fill('Team Motors');
  await owner.getByLabel('Email').fill(`owner-${stamp}@example.com`);
  await owner.getByLabel('Password').fill(PASSWORD);
  await owner.getByRole('button', { name: 'Create account' }).click();
  await expect(owner.getByRole('heading', { name: 'Welcome, Olive' })).toBeVisible();

  await owner.goto('/dealer/settings');
  await owner.getByLabel('Add someone by email').fill(`buyer-${stamp}@example.com`);
  await owner.getByRole('button', { name: 'Make an invite link' }).click();
  const link = await owner.getByText(/accept-invitation\?token=/).textContent();

  const buyer = await (await browser.newContext()).newPage();
  await buyer.goto(new URL(link!).pathname + new URL(link!).search);
  await buyer.getByLabel('First name').fill('Ben');
  await buyer.getByLabel('Last name').fill('Buyer');
  await buyer.getByLabel('Choose a password').fill(PASSWORD);
  await buyer.getByRole('button', { name: 'Join' }).click();
  await expect(buyer.getByRole('heading', { name: 'You are on the team' })).toBeVisible();
  await signIn(buyer, `buyer-${stamp}@example.com`, PASSWORD);
  await expect(buyer.getByRole('heading', { name: 'Welcome, Ben' })).toBeVisible();
  await expect(buyer.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Sales' })).toHaveCount(0);
  await buyer.goto('/dealer/settings');
  await expect(buyer.getByText('Only the owner can change these.')).toBeVisible();

  await buyer.getByLabel('Current password').fill(PASSWORD);
  await buyer.getByLabel('New password').fill('another long sentence');
  await buyer.getByRole('button', { name: 'Change password' }).click();
  await expect(buyer.getByText(/Password changed/)).toBeVisible();
  await buyer.getByRole('button', { name: 'Sign out' }).click();
  await expect(buyer.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await signIn(buyer, `buyer-${stamp}@example.com`, PASSWORD);
  await expect(buyer.getByText('Invalid email or password')).toBeVisible();
});
