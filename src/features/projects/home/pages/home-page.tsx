'use client';

import { useState, useMemo, useEffect } from "react";
import dynamic from "next/dynamic";
import { format } from "date-fns";

import { useAuth } from '@/features/auth/hooks/use-auth';
import { Skeleton } from "@/shared/components/ui/skeleton";
import { fixMojibake } from "@/shared/lib/utils";
import { APP_EVENTS, emitAppEvent } from "@/config/events";
import ChatAi from "../components/chat-ai";
import HomeProjectsSection from "../components/HomeProjectsSection";
import Recent from "../components/Recent";
import Quicklinks from "../components/quicklinks";
import Stickies from "../components/Stickies";
import { Section } from "../components/layouts/section";
import { Topbar } from "../components/layouts/topbar";
import { Shapes } from "lucide-react";

// Stickies imported statically above to avoid double skeleton waterfall
// (ssr: false removed)
// (loading fallback removed)
// (end dynamic Stickies)

const ManageWidgetsModal = dynamic(
  () =>
    import("../components/modals/manage-widgets-modal").then(
      (m) => m.ManageWidgetsModal
    ),
  { ssr: false }
);

// ─── Section registry ───────────────────────────────────────────────────────

const SECTION_REGISTRY = [
  {
    id: "quicklinks" as const,
    label: "Quicklinks",
    description: "Quick access links",
    component: Quicklinks,
  },
  {
    id: "recent" as const,
    label: "Recent",
    description: "Recently visited items",
    component: Recent,
  },
  {
    id: "stickies" as const,
    label: "Stickies",
    description: "Recent sticky notes",
    component: Stickies,
  },
];

import {
  loadSectionConfig,
  saveSectionConfig,
  defaultSectionConfig,
  getGreeting,
  type SectionConfig,
} from '../utils/home-page.util';
import { Button } from "@/shared/components/ui/button";

// ─── Main dashboard ──────────────────────────────────────────────────────────

let hasHydratedHome = false;

export default function HomePage() {
  const { user, isLoading: isUserLoading } = useAuth();
  const [mounted, setMounted] = useState(() => hasHydratedHome);
  const [now, setNow] = useState<Date>(() => new Date());
  const [config, setConfig] = useState<SectionConfig[]>(() =>
    hasHydratedHome ? loadSectionConfig() : defaultSectionConfig()
  );
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    hasHydratedHome = true;
    setMounted(true);
    setNow(new Date());
    setConfig(loadSectionConfig());
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('createProject') === '1') {
      emitAppEvent(APP_EVENTS.OPEN_CREATE_PROJECT);
      params.delete('createProject');
      const nextSearch = params.toString();
      const nextUrl = nextSearch
        ? `${window.location.pathname}?${nextSearch}`
        : window.location.pathname;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, []);

  const visibleSections = useMemo(
    () =>
      config
        .filter((c) => c.visible)
        .map((c) => SECTION_REGISTRY.find((d) => d.id === c.id)!)
        .filter(Boolean),
    [config],
  );

  const enrichedConfig = useMemo(
    () =>
      config.map((c) => ({
        ...c,
        ...SECTION_REGISTRY.find((d) => d.id === c.id)!,
      })),
    [config],
  );

  const fullName = fixMojibake(user?.name);
  const greeting = useMemo(() => getGreeting(now.getHours()), [now]);

  return (
    <div className="h-full flex flex-col overflow-clip">
      <Topbar onManageWidgetsClick={() => setSettingsOpen(true)} />
      
      {settingsOpen && (
        <ManageWidgetsModal
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          config={config}
          setConfig={setConfig}
          enrichedConfig={enrichedConfig}
          saveConfig={saveSectionConfig}
        />
      )}

      <main className="@container flex-1 overflow-y-auto no-scrollbar">
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-10 flex flex-col gap-10">
          {/* Greeting Section */}
          <div className="flex flex-col items-center justify-center text-center space-y-2 mt-6 mb-8">
            {!mounted || (isUserLoading && !user) ? (
              <div className="flex flex-col items-center gap-3">
                <Skeleton className="h-10 w-64 rounded-full motion-reduce:animate-none" />
                <Skeleton className="h-5 w-40 rounded-full motion-reduce:animate-none" />
              </div>
            ) : (
              <>
                <h1 className="text-24 md:text-26 font-semibold tracking-tight text-foreground leading-tight" suppressHydrationWarning>
                  {greeting.text}{fullName ? `, ${fullName}` : ""}
                </h1>
                <div className="flex items-center gap-2 text-12 font-medium text-muted-foreground mt-1.5" suppressHydrationWarning>
                  <span className="text-base">
                    {greeting.icon}
                  </span>
                  <span className="font-mono text-11 text-muted-foreground" suppressHydrationWarning>
                    {format(now, "EEEE, MMMM do, h:mm a")}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* AI Chat Block */}
          <Section title="AI Assistant">
            <ChatAi />
          </Section>

          {/* Project Spaces Discoverability */}
          <HomeProjectsSection />

          {visibleSections.length > 0 ? (
            visibleSections.map(({ id, component: Comp }) => (
              <Comp key={id} />
            ))
          ) : mounted ? (
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center mx-auto max-w-md">
              <div className="size-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
                <Shapes className="size-5 shrink-0" />
              </div>
              <h3 className="text-16 font-semibold text-foreground mb-1">
                It's Quiet Without Widgets
              </h3>
              <p className="text-13 text-muted-foreground max-w-[350px]">
                It looks like all your widgets are turned off. Enable them now to enhance your experience.
              </p>
              <Button
                type="button"
                onClick={() => setSettingsOpen(true)}
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-4 text-inherit hover:bg-transparent relative mt-5 px-4 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary-hover text-13 font-medium transition-colors cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none touch-manipulation sm:after:hidden after:absolute after:-inset-1.5 after:content-['']"
              >
                Enable Widgets
              </Button>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
