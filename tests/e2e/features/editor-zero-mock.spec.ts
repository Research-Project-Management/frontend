import { test, expect } from '@playwright/test';

const API_URL = (process.env.E2E_API_URL ?? 'http://127.0.0.1:18300').replace(/\/$/, '');

interface ApiEnvelope<T> {
  data?: T;
}

interface AuthPayload {
  accessToken?: string;
  token?: string;
  user?: { id?: string };
}

interface CreatedPagePayload {
  id?: string;
  page?: { id?: string };
}

function unwrapData<T>(payload: unknown): T | null {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const inner = (payload as ApiEnvelope<T>).data;
    if (inner !== undefined) return inner;
  }
  return (payload as T) ?? null;
}

async function createZeroMockUserAndPage(): Promise<{
  email: string;
  password: string;
  pageId: string;
}> {
  const stamp = Date.now().toString(36);
  const email = `e2e_editor_${stamp}@flux.local`;
  const password = 'ZeroMock!2026';

  const regRes = await fetch(`${API_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name: `E2E Editor ${stamp}` }),
  });
  let authData = unwrapData<AuthPayload>(await regRes.json().catch(() => null));

  if (!authData?.accessToken && !authData?.token) {
    const loginRes = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    authData = unwrapData<AuthPayload>(await loginRes.json().catch(() => null));
  }

  const token = authData?.accessToken ?? authData?.token;
  const userId = authData?.user?.id;
  if (!token || !userId) {
    throw new Error(`Zero-Mock setup failed to register/login test user (status=${regRes.status})`);
  }

  const pageRes = await fetch(`${API_URL}/api/v1/pages/spaces/${userId}/docs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: `Zero Mock Paper ${stamp}`,
      content: `\\documentclass{article}\n\\begin{document}\n\\section{Zero Mock}\nInitial content ${stamp}.\n\\end{document}\n`,
    }),
  });
  const pageData = unwrapData<CreatedPagePayload>(await pageRes.json().catch(() => null));
  const pageId = pageData?.page?.id ?? pageData?.id;
  if (!pageRes.ok || !pageId) {
    throw new Error(`Zero-Mock setup failed to create test page (status=${pageRes.status})`);
  }

  return { email, password, pageId };
}

test.describe('Editor Zero-Mock Live Integration Suite', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.skip(
    process.env.E2E_LIVE_BACKEND !== '1',
    'Requires live backend (:18300) and live frontend (:18295) with E2E_LIVE_BACKEND=1',
  );

  test('unauthenticated /privacy and /terms remain accessible without /login redirect', async ({
    page,
  }) => {
    for (const publicPath of ['/privacy', '/terms']) {
      const response = await page.goto(publicPath, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page).toHaveURL(new RegExp(`${publicPath}$`));
    }
  });

  test('authenticates, edits LaTeX with persistence, compiles PDF, and renders preview/history', async ({
    page,
  }) => {
    const { email, password, pageId } = await createZeroMockUserAndPage();
    const pageErrors: string[] = [];
    const friends404Urls: string[] = [];
    const ws400ConsoleErrors: string[] = [];

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() === 404 && res.url().includes('/friends/requests')) {
        friends404Urls.push(res.url());
      }
    });
    page.on('console', (msg) => {
      const text = msg.text();
      if (msg.type() === 'error' && text.includes('18314') && text.includes('400')) {
        ws400ConsoleErrors.push(text);
      }
    });

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await Promise.all([
      page.waitForURL((url) => !url.pathname.startsWith('/login'), { waitUntil: 'commit' }),
      page.getByRole('button', { name: 'Sign in', exact: true }).click(),
    ]);

    const skipOnboarding = page.getByRole('button', { name: 'Skip for now' });
    if (await skipOnboarding.isVisible({ timeout: 5000 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    const editorPath = `/writing/${pageId}`;
    const editorRes = await page.goto(editorPath, { waitUntil: 'domcontentloaded' });
    expect(editorRes?.status()).toBe(200);

    const cmContent = page.locator('.cm-content').first();
    await expect(cmContent).toBeVisible({ timeout: 30000 });

    const marker = `E2E_ZERO_MOCK_${Date.now().toString(36)}`;
    await cmContent.click();
    await page.keyboard.press('End');
    await page.keyboard.type(`\n% ${marker}`, { delay: 15 });
    await expect(cmContent).toContainText(marker);

    // Allow realtime Yjs outbox / REST autosave debounce to flush before reloading.
    await page.waitForResponse(
      (res) =>
        res.url().includes(`/api/v1/pages/docs/${pageId}`) &&
        res.request().method() === 'PUT' &&
        res.ok(),
      { timeout: 6000 },
    ).catch((err) => {
      // Realtime WebSocket path syncs via Yjs frames without issuing a REST PUT.
      void err;
    });
    await page.waitForTimeout(2500);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.cm-content').first()).toContainText(marker, { timeout: 25000 });

    const compileBtn = page.getByRole('button', { name: /Recompile document/i });
    await expect(compileBtn).toBeVisible();
    const compileResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/pages/clsi/compile') && res.request().method() === 'POST',
      { timeout: 45000 },
    );
    await compileBtn.click();
    const compileResponse = await compileResponsePromise;
    expect(compileResponse.status()).toBe(200);
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20000 });

    const previewRes = await page.goto(`/writing/${pageId}/preview`, { waitUntil: 'domcontentloaded' });
    expect(previewRes?.status()).toBe(200);

    const historyRes = await page.goto(`/writing/${pageId}/history`, { waitUntil: 'domcontentloaded' });
    expect(historyRes?.status()).toBe(200);

    expect(pageErrors).toEqual([]);
    expect(friends404Urls).toEqual([]);
    expect(ws400ConsoleErrors).toEqual([]);
  });
});
