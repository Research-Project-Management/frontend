/**
 * Shared class tokens for the panes rendered inside `AddFilesModal`
 * (upload, URL import, import from another page) so they stay visually in sync.
 */

export const PANE_BODY_CLASS = 'space-y-4';

export const FIELD_GROUP_CLASS = 'space-y-1.5';

export const FIELD_LABEL_CLASS = 'text-12 font-medium text-foreground';

export const FIELD_INPUT_CLASS =
  'h-8 text-12 bg-muted/40 rounded-md border-border/60 shadow-none focus:bg-background';

export const FIELD_SELECT_TRIGGER_CLASS =
  'h-8 w-full text-12 bg-muted/40 rounded-md border-border/60 shadow-none';

export const PANE_FOOTER_CLASS =
  'flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-4 border-t border-border mt-6';

export const PANE_CANCEL_BUTTON_CLASS =
  'w-full sm:w-auto h-8 px-4 text-12 font-medium cursor-pointer rounded-md border-border bg-background hover:bg-muted text-foreground shadow-none';

export const PANE_SUBMIT_BUTTON_CLASS =
  'w-full sm:w-auto h-8 px-4 text-12 font-medium cursor-pointer rounded-md bg-primary hover:bg-primary-hover text-primary-foreground shadow-none gap-1.5';
