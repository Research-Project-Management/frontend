import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from '@playwright/test';

const projectId = '36474c3b-8f53-4e5f-af5d-fc3396bd11f2';
const baseUrl = 'http://127.0.0.1:18295';
const userIds = [
  '01a29bb3-5c61-708e-8082-11c07499525c', '01a29bb3-5d0e-750d-81e4-69aeb0a9c4f2',
  '01a29bb3-5d39-774b-8fe8-1f4899457b09', '01a29bb3-5d65-739d-be0c-c4937b6702fa',
  '01a29bb3-5d92-710c-9746-d52d41b6f7bb', '01a29bb3-5dbe-70f8-bc5d-79615b8a6212',
  '01a29bb3-5dea-719f-8052-1efdcb9ab316', '01a29bb3-5e16-726e-890b-f74dbc5584a8',
  '01a29bb3-5e42-714b-96b8-579a1cadf091', '01a29bb3-5e6f-72bd-8a3a-d72678f97e12',
  '01a29bb3-5e9b-77bd-bca7-7fdc29cd52a7', '01a29bb3-5ec8-70db-8b93-cce43de7d79e',
  '01a29bb3-5ef4-71bd-9ade-72dcef7c5997', '01a29bb3-5f20-700c-9c2d-4a1f75b06ac6',
  '01a29bb3-5f50-7711-9e77-909c36bb2776', '01a29bb3-5f84-7028-9256-0f4271b3f301',
  '01a29bb3-5fb0-743a-83e0-e28ca508a2ee', '01a29bb3-6016-71ad-accb-7ea53a812def',
  '01a29bb3-604d-723a-afa9-9799a3c44004', '01a29bb3-6079-7098-b47b-8f8962b06803',
];

function readSecret() {
  const envPath = path.resolve(process.cwd(), '../backend/.env');
  const line = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find((value) => value.startsWith('JWT_SECRET='));
  if (!line) throw new Error('JWT_SECRET missing from local backend/.env');
  return line.slice('JWT_SECRET='.length).trim();
}

function signToken(userId, index, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    id: userId,
    email: `research-team-571d837a-${String(index + 1).padStart(2, '0')}@flux.local`,
    typ: 'access',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url');
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', secret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

async function openAsUser(browser, userId, index, secret, route) {
  const token = signToken(userId, index, secret);
  const context = await browser.newContext();
  await context.addCookies(['accessToken', 'token', 'flux_token'].map((name) => ({
    name, value: token, url: baseUrl,
  })));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const href = route.startsWith('/') ? route : `/projects/${projectId}/${route}`;
  const response = await page.goto(`${baseUrl}${href}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.waitForTimeout(1000);
  const body = await page.locator('body').innerText();
  const result = {
    user: index + 1,
    route,
    status: response?.status() ?? 0,
    hasProjectContextError: body.includes('Project context is required'),
    pageErrors: errors,
  };
  await context.close();
  return result;
}

const browser = await chromium.launch({ headless: true });
try {
  const secret = readSecret();
  const overview = [];
  for (let start = 0; start < userIds.length; start += userIds.length) {
    const batch = userIds.slice(start, start + userIds.length).map((id, offset) =>
      openAsUser(browser, id, start + offset, secret, 'overview'));
    overview.push(...await Promise.all(batch));
  }

  // Library is a shell-level module. It intentionally does not use the
  // project-nested URL pattern used by project modules.
  const representativeRoutes = ['work-items', 'writing', '/library', 'experiments'];
  const representatives = [0, 1, 3, 11, 16].flatMap((userIndex) =>
    representativeRoutes.map((route) => ({ userIndex, route })),
  );
  const moduleResults = [];
  for (let start = 0; start < representatives.length; start += representatives.length) {
    const batch = representatives.slice(start, start + representatives.length).map(({ userIndex, route }) =>
      openAsUser(browser, userIds[userIndex], userIndex, secret, route));
    moduleResults.push(...await Promise.all(batch));
  }

  const results = [...overview, ...moduleResults];
  const failed = results.filter((result) => result.status !== 200 || result.hasProjectContextError || result.pageErrors.length > 0);
  console.log(JSON.stringify({
    dataset: 'research-team-20',
    projectId,
    usersChecked: userIds.length,
    overviewChecks: overview.length,
    moduleChecks: moduleResults.length,
    failed: failed.length,
    failures: failed,
  }, null, 2));
  if (failed.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
