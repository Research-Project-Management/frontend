import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const API_URL = 'http://127.0.0.1:18300';

const personalRoutes = ['/home', '/projects', '/work-items', '/milestones', '/drafts', '/stickies', '/pages', '/writing', '/library', '/experiments', '/your-work', '/ai', '/chat'];
const settingsRouteSuffixes = ['settings/general', 'settings/states', 'settings/labels', 'settings/approvals', 'archives', 'closeout'];

test.describe('Local space navigation matrix', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  let cleanupToken = '';
  let cleanupProjectId = '';

  async function createNavigationUserAndProject() {
    const stamp = Date.now().toString(36);
    const email = `e2e_navigation_${stamp}@flux.local`;
    const password = 'Navigation!2026';
    const register = await fetch(`${API_URL}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: `Navigation ${stamp}` }),
    });
    const registered = (await register.json()) as { data?: { accessToken?: string; token?: string } };
    let token = registered.data?.accessToken ?? registered.data?.token;
    if (!token) {
      const login = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const loggedIn = (await login.json()) as { data?: { accessToken?: string; token?: string } };
      token = loggedIn.data?.accessToken ?? loggedIn.data?.token;
    }
    if (!token) throw new Error('Navigation test could not authenticate a real local user');

    const createProject = await fetch(`${API_URL}/api/v1/projects`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `Navigation Matrix ${stamp}`, identifier: `NAV${stamp.slice(-6).toUpperCase()}` }),
    });
    const projectPayload = (await createProject.json()) as { data?: { id?: string; project?: { id?: string } }; id?: string };
    const projectId = projectPayload.data?.project?.id ?? projectPayload.data?.id ?? projectPayload.id;
    if (!createProject.ok || !projectId) throw new Error(`Navigation test could not create project (${createProject.status})`);
    cleanupToken = token;
    cleanupProjectId = projectId;
    return { token, projectId };
  }

  test.afterAll(async () => {
    if (cleanupToken && cleanupProjectId) {
      await fetch(`${API_URL}/api/v1/projects/${cleanupProjectId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${cleanupToken}` },
      });
    }
  });

  async function authenticatePage(page: Page, token: string) {
    await page.context().addCookies([
      ...['accessToken', 'token', 'flux_token'].map((name) => ({
        name,
        value: token,
        domain: '127.0.0.1',
        path: '/',
        httpOnly: false,
        secure: false,
        sameSite: 'Lax' as const,
      })),
    ]);
  }

  test('loads personal routes without project-context errors', async ({ page }) => {
    for (const route of personalRoutes) {
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), route).toBe(200);
      await expect(page.getByText('Project context is required to enforce project permissions')).toHaveCount(0);
    }
  });

  test('loads every project module from a real project link', async ({ page }) => {
    test.setTimeout(120_000);
    const { token, projectId } = await createNavigationUserAndProject();
    await authenticatePage(page, token);
    const response = await page.goto(`/projects/${projectId}/overview`, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);

    const moduleRoutes = await page.locator('nav[aria-label="Project modules"] a').evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLAnchorElement).href).pathname),
    );
    expect(moduleRoutes.length).toBeGreaterThan(0);
    for (const route of [...moduleRoutes, ...settingsRouteSuffixes.map((suffix) => `/projects/${projectId}/${suffix}`)]) {
      const routeResponse = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(routeResponse?.status(), route).toBe(200);
      await expect(page.getByText('Project context is required to enforce project permissions')).toHaveCount(0);
    }
  });
});
