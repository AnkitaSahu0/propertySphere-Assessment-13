import { expect, test } from '@playwright/test';

test('home page renders residences and navigates to listings and login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Architectural Residences/i })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Residences' }).first()).toBeVisible();

  await page.getByRole('link', { name: 'Sign In' }).first().click();
  await expect(page).toHaveURL(/\/auth\/login/);
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
});
