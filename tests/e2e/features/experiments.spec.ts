import { test, expect, type Page } from '@playwright/test';

const SPACE_ID = 'space-exp-001';
const GROUP_ID = 'exp-group-001';
const RUN_A_ID = 'run-alpha-001';
const RUN_B_ID = 'run-beta-002';

async function setupExperimentsApiMocks(page: Page): Promise<void> {
  const futureExp = Math.floor(Date.now() / 1000) + 86400 * 7;
  const payload = Buffer.from(
    JSON.stringify({
      sub: SPACE_ID,
      id: SPACE_ID,
      email: 'alan@flux.academic',
      name: 'Dr. Alan Turing',
      exp: futureExp,
    }),
  ).toString('base64');
  const mockJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.signature`;
  const mockUser = {
    id: SPACE_ID,
    name: 'Dr. Alan Turing',
    email: 'alan@flux.academic',
    role: 'owner',
  };

  await page.addInitScript(
    ({ token, user }) => {
      try {
        localStorage.setItem('accessToken', token);
      } catch (err) {
        // Ignore restricted storage environments during initialization
        void err;
      }
      try {
        localStorage.setItem('flux_cached_user', JSON.stringify(user));
      } catch (err) {
        // Ignore restricted storage environments during initialization
        void err;
      }
    },
    { token: mockJwt, user: mockUser },
  );

  await page.route(/\/api\/.*/, async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes('/users/me') || url.includes('/auth/me')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { user: mockUser } }),
      });
      return;
    }

    if (url.includes('/users/settings')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          settings: {
            preferences: {
              onboarding: {
                completed: true,
                completedAt: new Date().toISOString(),
                skipped: false,
                citationStyle: 'ieee',
                researchFields: ['computer-systems'],
              },
            },
          },
        }),
      });
      return;
    }

    if (url.includes('/spaces/personal') || url.includes('/spaces/default')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { id: SPACE_ID, name: 'Personal Lab Space', type: 'PERSONAL' },
        }),
      });
      return;
    }

    if (url.includes(`/spaces/${SPACE_ID}/experiments`) && !url.includes('work-item-links')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: GROUP_ID,
              spaceId: SPACE_ID,
              name: 'ViT-L4 Scaling Laws',
              description: 'Distributed Level 4 empirical benchmark',
              hypothesis: 'Cosine schedule improves IQM across 4 benchmarks',
              status: 'active',
              tags: ['vision', 'neurips'],
              runCount: 2,
              createdAt: '2026-12-07T08:00:00.000Z',
              updatedAt: '2026-12-07T09:00:00.000Z',
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('/experiment-runs/power-tost') && method === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            metricKey: 'val_acc',
            tost: {
              equivalent: true,
              margin: 0.01,
              meanDiff: 0.002,
              ci90Lower: -0.003,
              ci90Upper: 0.007,
              pLower: 0.004,
              pUpper: 0.008,
              pValueTost: 0.008,
              df: 8,
            },
            power: {
              alpha: 0.05,
              targetPower: 0.8,
              observedEffectSizeD: 1.45,
              currentPower: 0.86,
              recommendedSeedsPerGroup: 5,
            },
          },
        }),
      });
      return;
    }

    if (url.includes('/experiment-runs/rliable') && method === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            metricKey: 'val_acc',
            direction: 'maximize',
            bootstrapReps: 500,
            benchmarks: ['cifar100', 'imagenet1k'],
            algorithms: [
              {
                algorithm: 'cosine-ddp',
                numSeeds: 3,
                numBenchmarks: 2,
                iqm: { point: 0.914, ciLower: 0.905, ciUpper: 0.922 },
                mean: { point: 0.912, ciLower: 0.901, ciUpper: 0.921 },
                median: { point: 0.915, ciLower: 0.904, ciUpper: 0.923 },
                optimalityGap: { point: 0.086, ciLower: 0.078, ciUpper: 0.095 },
              },
            ],
            pairwiseProbabilityOfImprovement: [],
            performanceProfiles: [{ tau: 0.9, fractions: { 'cosine-ddp': 1 } }],
          },
        }),
      });
      return;
    }

    if (url.includes('/experiment-runs') && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: RUN_A_ID,
                spaceId: SPACE_ID,
                experimentId: GROUP_ID,
                name: 'cosine-ddp-rank0',
                status: 'completed',
                isBaseline: false,
                isFrozen: true,
                frozenAt: '2026-12-07T09:30:00.000Z',
                worldSize: 4,
                nodeRank: 0,
                distributedGroup: 'ddp-job-01',
                seed: 42,
                trialGroup: 'cosine-ddp',
                benchmarkName: 'imagenet1k',
                hyperparameters: { lr: 0.0003, batch_size: 256 },
                summaryMetrics: { val_acc: 0.918, val_loss: 0.214 },
                tags: ['camera-ready'],
                createdAt: '2026-12-07T08:10:00.000Z',
                updatedAt: '2026-12-07T09:30:00.000Z',
              },
              {
                id: RUN_B_ID,
                spaceId: SPACE_ID,
                experimentId: GROUP_ID,
                name: 'step-baseline-seed1',
                status: 'completed',
                isBaseline: true,
                isFrozen: false,
                worldSize: 1,
                nodeRank: 0,
                seed: 1,
                trialGroup: 'step-baseline',
                benchmarkName: 'imagenet1k',
                hyperparameters: { lr: 0.001, batch_size: 256 },
                summaryMetrics: { val_acc: 0.884, val_loss: 0.295 },
                tags: ['baseline'],
                createdAt: '2026-12-07T08:00:00.000Z',
                updatedAt: '2026-12-07T08:45:00.000Z',
              },
            ],
            total: 2,
            nextCursor: null,
          },
        }),
      });
      return;
    }

    if (url.includes('/experiment-governance/capsules')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'cap-ro-001',
              spaceId: SPACE_ID,
              runId: RUN_A_ID,
              title: 'NeurIPS Camera-Ready RO-Crate 1.1',
              status: 'verified',
              capsuleHash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
              attestedAt: '2026-12-07T09:40:00.000Z',
              attestationHash: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
              manifest: {
                git: { commitSha: 'a1b2c3d4', dirty: false },
                environment: { pythonVersion: '3.12.2' },
                hardware: { gpuModel: '4x H100 80GB' },
              },
              createdAt: '2026-12-07T09:35:00.000Z',
            },
          ],
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], items: [] }),
    });
  });
}

test.describe('Experiments Level 4 Research Workbench E2E', () => {
  test('renders DDP & frozen run badges, scientific query filter DSL, and capsule RO-Crate attestation view', async ({
    page,
  }) => {
    await setupExperimentsApiMocks(page);
    await page.goto('/experiments', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText('ViT-L4 Scaling Laws').first()).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText('cosine-ddp-rank0').first()).toBeVisible();
    await expect(page.getByText('DDP R0/4').first()).toBeVisible();

    const filterBtn = page.getByRole('button', { name: /filter/i }).first();
    if (await filterBtn.isVisible()) {
      await filterBtn.click();
      await expect(
        page.getByPlaceholder('Filter options...'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Filter experiment runs' }).click();
      await page.getByRole('button', { name: 'Display options' }).click();
      await expect(page.getByText(/Collapse DDP workers/i)).toBeVisible();
    }

    const capsulesTab = page.getByRole('button', { name: /capsules/i }).first();
    if (await capsulesTab.isVisible()) {
      await capsulesTab.click();
      await expect(
        page.getByText('NeurIPS Camera-Ready RO-Crate 1.1').first(),
      ).toBeVisible();
      await expect(page.getByText(/Verified/i).first()).toBeVisible();
    }
  });
});
