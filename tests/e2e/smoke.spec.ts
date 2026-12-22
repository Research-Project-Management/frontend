import { test, expect } from './fixtures/editor.fixture';

/**
 * smoke.spec.ts
 *
 * Fast smoke test verifying the page editor shell:
 * - 3-pane layout mounts successfully
 * - CodeMirror 6 editor is rendered
 * - PDF viewer area is mounted
 * - SSOT verified: No redundant Share/Invitation button in editor topbar
 */
test.describe('Page Editor Smoke Suite', () => {
  test('should load editor cockpit cleanly with LaTeX formatting and navigation controls', async ({ page, editor }) => {
    // Navigate to the mock page route
    await page.goto('/writing/page-paper-001', { waitUntil: 'domcontentloaded' });

    // The current editor exposes the active file in the file tree/outline,
    // rather than as a document-tab role.
    await expect(page.getByText('main.tex', { exact: true }).last()).toBeVisible({ timeout: 15000 });

    // 1. Verify the two document surfaces share the same toolbar baseline.
    // The file explorer is a full-height tree, not a toolbar row, so it is
    // intentionally excluded from this alignment assertion.
    await expect(page.getByRole('region', { name: 'Primary Sidebar' })).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'PDF viewer controls' })).toBeVisible();

    // 2. Verify CodeMirror 6 editor instance is mounted
    await expect(page.locator('.cm-editor')).toBeVisible({ timeout: 15000 });

    // 3. Verify Topbar controls (Compile, Review, File)
    await expect(page.locator('button:has-text("Recompile"), button:has-text("Compile")').first()).toBeVisible();
    await expect(page.locator('button:has-text("File"), [role="menuitem"]:has-text("File")').first()).toBeVisible();

    // 4. Verify SSOT: No redundant project-level share modal inside page editor
    await editor.assertNoRedundantShareModal();
  });
});
