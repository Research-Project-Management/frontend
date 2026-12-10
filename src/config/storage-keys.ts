/**
 * Global Browser Storage Keys Registry (localStorage / sessionStorage).
 *
 * Centralizes all persistence keys to prevent typos and cross-feature drift.
 * Existing string values are preserved verbatim to avoid breaking persisted user state.
 */
export const STORAGE_KEYS = {
  // Auth & Session
  CACHED_USER: 'flux_cached_user',
  OAUTH_REDIRECT: 'flux_oauth_redirect',
  AUTH_REDIRECT_ATTEMPT: 'flux_auth_redirect_attempt',

  // API / Runtime overrides
  API_BASE_URL_OVERRIDE: 'FLUX_API_BASE_URL',
  REALTIME_BASE_URL_OVERRIDE: 'FLUX_REALTIME_BASE_URL',

  // Theme & Appearance
  THEME: 'flux-theme',
  THEME_ACCENT: 'flux-accent',
  BRAND_HUE: 'flux-brand-hue',
  UI_SCALE: 'flux-ui-scale',
  WEEK_START: 'flux-week-start',
  TIMEZONE: 'flux-timezone',
  REDUCE_MOTION: 'flux-reduce-motion',

  // Workspace & Navigation
  ACTIVE_PROJECT_ID: 'flux_active_project_id',
  SIDEBAR_FAVORITES: 'sidebar_favorites',
  PROJECT_SIDEBAR_VISIBLE: 'flux:project-sidebar-visible',
  PAGES_SIDEBAR_VISIBLE: 'flux:pages-sidebar-visible',
  PROJECTS_VIEW_MODE: 'flux:projects-view-mode',

  // AI & Chat
  AI_WEB_SEARCH_SITES: 'flux_web_search_sites',
  AI_SELECTED_MODEL: 'flux:ai:selected-model',
  CHAT_LAST_CHANNEL_PREFIX: 'flux:chat:last-channel:',

  // Work Items
  WORK_ITEMS_VIEW_MODE: 'flux:work-items-view-mode',
  TIMELINE_SIDEBAR_WIDTH: 'flux:timeline_view:sidebar_width',
  TIMELINE_ZOOM: 'flux:timeline_view:zoom',

  // Experiments
  EXPERIMENTS_SIDEBAR_VISIBLE: 'flux:experiments-sidebar-visible',
  EXPERIMENTS_SIDEBAR_WIDTH: 'flux:experiments-sidebar-width',
  EXPERIMENTS_SIDEBAR_ADVANCED_OPEN: 'flux:experiments:sidebar-advanced-open',
  EXPERIMENTS_INSPECTOR_WIDTH: 'flux:experiments-inspector-width',
  EXPERIMENTS_DISPLAY_OPTIONS: 'flux:experiments-display-options',
  EXPERIMENTS_PAGE_SIZE: 'flux:experiments-page-size',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

export function getChatLastChannelKey(projectId: string): string {
  return `${STORAGE_KEYS.CHAT_LAST_CHANNEL_PREFIX}${projectId}`;
}

export function safeGetStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch (_err) {
    // Return null when storage is unavailable or restricted
    return null;
  }
}

export function safeSetStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch (_err) {
    // Ignore storage quota or restricted-context errors
  }
}
