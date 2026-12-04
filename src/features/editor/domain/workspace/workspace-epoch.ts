/**
 * workspace-epoch.ts
 *
 * Global monotonic Workspace Epoch counter for fencing in-flight async
 * operations (REST saves, AI generations, buffered command replays, shortcuts)
 * across workspace switches and `resetEditorWorkspace()` teardowns.
 */

import { asWorkspaceEpoch, type WorkspaceEpoch } from '../types/mvcc-brands';

let currentWorkspaceEpoch = 1;

/** Returns the current monotonic workspace epoch. */
export function getWorkspaceEpoch(): WorkspaceEpoch {
  return asWorkspaceEpoch(currentWorkspaceEpoch);
}

/**
 * Increments and returns the new workspace epoch.
 * Called synchronously by `resetEditorWorkspace()` on workspace teardown/switch.
 */
export function bumpWorkspaceEpoch(): WorkspaceEpoch {
  currentWorkspaceEpoch += 1;
  return asWorkspaceEpoch(currentWorkspaceEpoch);
}

/**
 * Returns `true` if `capturedEpoch` still matches the active workspace epoch.
 * Async operations capture the epoch before awaiting and abort commit if false.
 */
export function isWorkspaceEpochCurrent(capturedEpoch: WorkspaceEpoch | number): boolean {
  return capturedEpoch === currentWorkspaceEpoch;
}
