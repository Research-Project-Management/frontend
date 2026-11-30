'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import {
  type Theme,
  type UiScale,
  UI_SCALE_PRESETS,
  useTheme,
} from '@/shared/providers/theme-provider';

export function PreferencesTab() {
  const { theme, setTheme, uiScale, setUiScale } = useTheme();

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div className="space-y-1">
        <div className="pb-3 border-b border-border">
          <h3 className="text-14 font-semibold text-foreground tracking-tight">
            Interface & Appearance
          </h3>
          <p className="text-12 text-muted-foreground mt-1">
            Customize your interface theme and display density scale.
          </p>
        </div>

        <div className="divide-y divide-border">
          {/* Theme */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <span className="text-13 font-medium text-foreground">
                Interface Theme
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Select light, dark, or sync with your system preference.
              </span>
            </div>
            <Select
              value={theme}
              onValueChange={(val) => setTheme(val as Theme)}
            >
              <SelectTrigger
                aria-label="Select Theme"
                className="w-full sm:w-[160px] h-8 text-12 bg-background border border-border rounded-md shrink-0 cursor-pointer"
              >
                <SelectValue placeholder="Select Theme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">
                  <div className="flex items-center gap-2">
                    <div className="size-2 rounded-full bg-primary shrink-0" />
                    <span>System</span>
                  </div>
                </SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Interface Scale */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <span className="text-13 font-medium text-foreground">
                Interface Scale
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Adjust root UI density across typography, spacing, and panels.
              </span>
            </div>
            <Select
              value={uiScale}
              onValueChange={(val) => setUiScale(val as UiScale)}
            >
              <SelectTrigger
                aria-label="Select Interface Scale"
                className="w-full sm:w-[160px] h-8 text-12 bg-background border border-border rounded-md shrink-0 cursor-pointer"
              >
                <SelectValue placeholder="Select Scale" />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(UI_SCALE_PRESETS) as [UiScale, (typeof UI_SCALE_PRESETS)[UiScale]][]).map(
                  ([key, preset]) => (
                    <SelectItem key={key} value={key}>
                      {preset.label}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PreferencesTab;
