'use client';

import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { cn } from "@/shared/lib/utils";
import { getWorkItemProject, type ProjectMap } from '../../utils/your-work.utils';
import type { YourWorkActivityEvent } from '../../schemas/your-work.schema';

export interface ActivityFeedItemProps {
  activity: YourWorkActivityEvent;
  onWorkItemClick?: (workItemId: string, fallbackProjectId?: string) => void;
  workItemProjectMap?: ProjectMap;
  className?: string;
}

export const ActivityFeedItem = React.memo<ActivityFeedItemProps>(function ActivityFeedItem({
  activity,
  onWorkItemClick,
  workItemProjectMap = {},
  className,
}: ActivityFeedItemProps) {
  const isWorkItemRelated =
    activity.itemId &&
    (activity.type?.startsWith('work_item') ||
      activity.type?.includes('work_item') ||
      activity.type?.includes('item') ||
      !activity.type);

  const timeDate = activity.time ? new Date(activity.time) : new Date();

  // Resolve project metadata
  let projectName: string | null = null;
  let resolvedProjectId: string | undefined;
  if (activity.project) {
    if (typeof activity.project === 'object') {
      projectName = activity.project.name || null;
      resolvedProjectId = activity.project.id || undefined;
    } else {
      projectName = activity.project;
    }
  } else if (activity.itemId) {
    const proj = getWorkItemProject(activity, workItemProjectMap);
    if (proj) {
      projectName = proj.name;
      resolvedProjectId = proj.id || undefined;
    }
  }

  const rawAct = activity as unknown as { actor?: { name?: string }; verb?: string };
  const actorName =
    activity.actorName || activity.user?.name || rawAct.actor?.name || 'You';
  const actionVerb = activity.actionVerb || rawAct.verb || 'updated';

  const handleClick = () => {
    if (isWorkItemRelated && activity.itemId) {
      onWorkItemClick?.(activity.itemId, resolvedProjectId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isWorkItemRelated && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      handleClick();
    }
  };

  return (
    <div
      role={isWorkItemRelated ? 'button' : undefined}
      tabIndex={isWorkItemRelated ? 0 : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        'flex items-start gap-3.5 px-5 py-4 transition-colors text-left select-none',
        isWorkItemRelated
          ? 'hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer group'
          : '',
        className,
      )}
    >
      <Avatar className="size-9 rounded-full shrink-0 mt-0.5">
        <AvatarImage
          src={activity.user?.avatar || undefined}
          alt={actorName}
        />
        <AvatarFallback className="rounded-full text-11 font-medium bg-muted text-foreground">
          {actorName.substring(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <p className="text-13 text-foreground leading-snug">
          <span className="font-semibold text-foreground mr-1.5">
            {actorName}
          </span>
          <span className="text-muted-foreground mr-1.5">{actionVerb}</span>
          {activity.targetIdentifier && (
            <span className="text-11 font-medium text-foreground mr-1.5 font-mono">
              {activity.targetIdentifier}
            </span>
          )}
          {activity.targetTitle && (
            <span className="font-normal text-foreground transition-colors">
              {activity.targetTitle}
            </span>
          )}
        </p>

        <div className="flex items-center gap-2 mt-1">
          <span className="text-12 text-muted-foreground font-normal">
            {formatDistanceToNow(timeDate, { addSuffix: true })}
          </span>
          {projectName && (
            <>
              <span className="text-muted-foreground text-12">•</span>
              <span className="text-12 font-medium text-muted-foreground truncate max-w-[200px]">
                {projectName}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
});

export default ActivityFeedItem;
