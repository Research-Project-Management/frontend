'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
import {
  type Theme,
  type UiScale,
  type WeekStart,
  UI_SCALE_PRESETS,
  useTheme,
} from '@/shared/providers/theme-provider';

const COMMON_TIMEZONES = [
  { value: 'Asia/Ho_Chi_Minh', label: 'Ho Chi Minh (UTC+7)' },
  { value: 'Asia/Bangkok', label: 'Bangkok (UTC+7)' },
  { value: 'Asia/Singapore', label: 'Singapore (UTC+8)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (UTC+9)' },
  { value: 'Asia/Seoul', label: 'Seoul (UTC+9)' },
  { value: 'Australia/Sydney', label: 'Sydney (UTC+10)' },
  { value: 'UTC', label: 'UTC (UTC+0)' },
  { value: 'Europe/London', label: 'London (UTC+0)' },
  { value: 'Europe/Berlin', label: 'Berlin (UTC+1)' },
  { value: 'America/New_York', label: 'New York (UTC-5)' },
  { value: 'America/Chicago', label: 'Chicago (UTC-6)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (UTC-8)' },
] as const;

export function PreferencesTab() {
  const {
    theme,
    setTheme,
    uiScale,
    setUiScale,
    weekStart,
    setWeekStart,
    timezone,
    setTimezone,
    reduceMotion,
    setReduceMotion,
  } = useTheme();

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-8">
      <div className="space-y-1">
        <div className="pb-3 border-b border-border">
          <h3 className="text-14 font-semibold text-foreground tracking-tight">
            Appearance
          </h3>
          <p className="text-12 text-muted-foreground mt-1">
            Customize how the app looks on your device.
          </p>
        </div>

        <div className="divide-y divide-border">
          {/* Theme */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <span className="text-13 font-medium text-foreground">
                Theme
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Choose light, dark, or match your system.
              </span>
            </div>
            <Select
              value={theme}
              onValueChange={(val) => setTheme(val as Theme)}
            >
              <SelectTrigger
                size="sm"
                aria-label="Select theme"
                className="w-full sm:w-[200px] text-12 bg-background border border-border rounded-md shrink-0 cursor-pointer"
              >
                <SelectValue placeholder="Select theme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">System</SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Display scale */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <span className="text-13 font-medium text-foreground">
                Display scale
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Adjust the size of text and interface elements.
              </span>
            </div>
            <Select
              value={uiScale}
              onValueChange={(val) => setUiScale(val as UiScale)}
            >
              <SelectTrigger
                size="sm"
                aria-label="Select display scale"
                className="w-full sm:w-[200px] text-12 bg-background border border-border rounded-md shrink-0 cursor-pointer"
              >
                <SelectValue placeholder="Select display scale" />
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

          {/* Reduce motion */}
          <div className="flex items-center justify-between py-3.5 gap-4">
            <div className="flex flex-col min-w-0 pr-2">
              <span className="text-13 font-medium text-foreground">
                Reduce motion
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Minimize animations and interface transitions.
              </span>
            </div>
            <Switch
              aria-label="Reduce motion"
              checked={reduceMotion}
              onCheckedChange={setReduceMotion}
            />
          </div>
        </div>
      </div>

      {/* Language & region */}
      <div className="space-y-1">
        <div className="pb-3 border-b border-border">
          <h3 className="text-14 font-semibold text-foreground tracking-tight">
            Language &amp; region
          </h3>
          <p className="text-12 text-muted-foreground mt-1">
            Set language, calendar, and timezone preferences.
          </p>
        </div>

        <div className="divide-y divide-border">
          {/* Language */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <div className="flex items-center gap-2">
                <span className="text-13 font-medium text-foreground">
                  Language
                </span>
                <span className="inline-flex items-center rounded-md border border-border bg-muted px-1.5 py-0.5 text-11 font-medium text-muted-foreground">
                  Coming soon
                </span>
              </div>
              <span className="text-12 text-muted-foreground mt-0.5">
                Choose the display language for the interface.
              </span>
            </div>
            <Select value="en" disabled>
              <SelectTrigger
                size="sm"
                aria-label="Select language"
                className="w-full sm:w-[200px] text-12 bg-background border border-border rounded-md shrink-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Start of week */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <span className="text-13 font-medium text-foreground">
                Start of week
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Choose the first day of the week in calendars and date pickers.
              </span>
            </div>
            <Select
              value={String(weekStart)}
              onValueChange={(val) => setWeekStart(Number(val) as WeekStart)}
            >
              <SelectTrigger
                size="sm"
                aria-label="Select start of week"
                className="w-full sm:w-[200px] text-12 bg-background border border-border rounded-md shrink-0 cursor-pointer"
              >
                <SelectValue placeholder="Select day" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Monday</SelectItem>
                <SelectItem value="0">Sunday</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Timezone */}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2.5 sm:gap-4">
            <div className="flex flex-col min-w-0 sm:pr-2">
              <span className="text-13 font-medium text-foreground">
                Timezone
              </span>
              <span className="text-12 text-muted-foreground mt-0.5">
                Choose your preferred timezone for dates and times.
              </span>
            </div>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger
                size="sm"
                aria-label="Select timezone"
                className="w-full sm:w-[200px] text-12 bg-background border border-border rounded-md shrink-0 cursor-pointer"
              >
                <SelectValue placeholder="Select timezone" />
              </SelectTrigger>
              <SelectContent>
                {COMMON_TIMEZONES.map((tz) => (
                  <SelectItem key={tz.value} value={tz.value}>
                    {tz.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PreferencesTab;
