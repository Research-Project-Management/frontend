'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  CalendarCheck,
  ChevronDown,
  Clock,
  Diamond,
  ExternalLink,
  FileText,
  FlaskConical,
  LibraryBig,
  Link2,
  Paperclip,
  PenLine,
  Plus,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkItemsIcon } from '@/shared/components/icons';
import { ProjectOverviewData } from '../types/overview.types';

export interface ProjectOverviewRightRailProps {
  projectId: string;
  overview: ProjectOverviewData;
  isInProjectOpen: boolean;
  setIsInProjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
  workItemsTotal: number;
  milestonesTotal: number;
  experimentsTotal: number;
  isUploadingAttachment: boolean;
  attachmentInputRef: React.RefObject<HTMLInputElement | null>;
  handleAttachmentFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  resources?: {
    links: Array<{ id: string; title?: string; url: string }>;
    attachments: Array<{ id: string; filename?: string; url: string }>;
  };
  setIsAddingLink: React.Dispatch<React.SetStateAction<boolean>>;
  removeResourceMutation: { mutate: (id: string) => void; isPending: boolean };
}

export function ProjectOverviewRightRail({
  projectId,
  overview,
  isInProjectOpen,
  setIsInProjectOpen,
  workItemsTotal,
  milestonesTotal,
  experimentsTotal,
  isUploadingAttachment,
  attachmentInputRef,
  handleAttachmentFileChange,
  resources,
  setIsAddingLink,
  removeResourceMutation,
}: ProjectOverviewRightRailProps) {
  const [isDetailsOpen, setIsDetailsOpen] = useState(true);
  const [isLinksOpen, setIsLinksOpen] = useState(true);
  const [isAttachmentsOpen, setIsAttachmentsOpen] = useState(true);
  return (
            <aside className="w-full lg:w-72 xl:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-background overflow-y-auto p-4 space-y-4">
              <h2 className="text-14 font-semibold tracking-tight text-foreground">
                Properties
              </h2>

              {/* Details (Collapsible) */}
              <div className="space-y-3 pb-4 border-b border-border/60">
                <button
                  type="button"
                  onClick={() => setIsDetailsOpen((v) => !v)}
                  className="flex items-center gap-1.5 text-13 font-semibold text-foreground cursor-pointer"
                  aria-expanded={isDetailsOpen}
                >
                  <span>Details</span>
                  <ChevronDown
                    className={`size-3.5 text-muted-foreground transition-transform ${
                      !isDetailsOpen ? '-rotate-90' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isDetailsOpen && (
                  <div className="space-y-0.5 text-13">
                    <Link
                      href={`/projects/${projectId}/settings/members`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <User className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Lead</span>
                      </span>
                      <span className="text-foreground truncate">
                        {overview.members?.find(
                          (m) => m.role.toLowerCase() === 'owner',
                        )?.name ?? 'None'}
                      </span>
                    </Link>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="w-full grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-2 text-muted-foreground">
                            <Users className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span>Members</span>
                          </span>
                          <span className="text-foreground">
                            {overview.members?.length ?? 0}{' '}
                            {(overview.members?.length ?? 0) === 1
                              ? 'member'
                              : 'members'}
                          </span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56">
                        {(overview.members ?? []).map((member) => (
                          <DropdownMenuItem
                            key={member.userId}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{member.name}</span>
                            <span className="text-11 text-muted-foreground capitalize shrink-0">
                              {member.role}
                            </span>
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link href={`/projects/${projectId}/settings/members`}>
                            Manage members
                          </Link>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <Link
                      href={`/projects/${projectId}/settings`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Start date</span>
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {overview.project.startDate || 'None'}
                      </span>
                    </Link>

                    <Link
                      href={`/projects/${projectId}/settings`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <CalendarCheck className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Target date</span>
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {overview.project.targetDate || 'None'}
                      </span>
                    </Link>

                    <Link
                      href={`/projects/${projectId}/settings`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <Building2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>Institution</span>
                      </span>
                      <span className="text-muted-foreground truncate">
                        {overview.project.institution || 'None'}
                      </span>
                    </Link>
                  </div>
                )}
              </div>

              {/* In this project (Collapsible) */}
              <div className="space-y-3 pb-4 border-b border-border/60">
                <button
                  type="button"
                  onClick={() => setIsInProjectOpen((v) => !v)}
                  className="flex items-center gap-1.5 text-13 font-semibold text-foreground cursor-pointer"
                  aria-expanded={isInProjectOpen}
                >
                  <span>In this project</span>
                  <ChevronDown
                    className={`size-3.5 text-muted-foreground transition-transform ${
                      !isInProjectOpen ? '-rotate-90' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isInProjectOpen && (
                  <div className="space-y-0.5 text-13">
                    <Link
                      href={`/projects/${projectId}/work-items`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <WorkItemsIcon className="size-3.5 shrink-0" />
                        <span>Work items</span>
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {workItemsTotal}
                      </span>
                    </Link>

                    <Link
                      href={`/projects/${projectId}/milestones`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <Diamond className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Milestones</span>
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {milestonesTotal}
                      </span>
                    </Link>

                    <Link
                      href="/library"
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <LibraryBig className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Library</span>
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {overview.library?.total ?? 0}
                      </span>
                    </Link>

                    <Link
                      href={`/projects/${projectId}/experiments`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <FlaskConical className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Experiments</span>
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {experimentsTotal}
                      </span>
                    </Link>

                    <Link
                      href={`/projects/${projectId}/writing`}
                      className="grid grid-cols-[112px_1fr] items-center gap-2 rounded-md px-2 py-1.5 -mx-2 hover:bg-muted/60 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <PenLine className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Writing</span>
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {overview.pages?.total ?? 0}
                      </span>
                    </Link>
                  </div>
                )}
              </div>

              {/* Links (Collapsible) */}
              <div className="space-y-3 pb-4 border-b border-border/60">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsLinksOpen((v) => !v)}
                    className="flex items-center gap-1.5 text-13 font-semibold text-foreground cursor-pointer"
                    aria-expanded={isLinksOpen}
                  >
                    <span>Links</span>
                    <ChevronDown
                      className={`size-3.5 text-muted-foreground transition-transform ${
                        !isLinksOpen ? '-rotate-90' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLinksOpen(true);
                      setIsAddingLink(true);
                    }}
                    aria-label="Add link"
                    className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                {isLinksOpen && (
                  <div className="space-y-2">
                    {(resources?.links?.length ?? 0) === 0 ? (
                      <p className="text-12 text-muted-foreground">
                        No links attached yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {resources?.links.map((item) => (
                          <div
                            key={item.id}
                            className="group flex items-center justify-between gap-2 text-12"
                          >
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1.5 min-w-0 text-foreground hover:text-primary truncate"
                            >
                              <Link2 className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                              <span className="truncate">{item.title}</span>
                              <ExternalLink className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => removeResourceMutation.mutate(item.id)}
                              aria-label={`Remove ${item.title}`}
                              className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-destructive transition-opacity cursor-pointer"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Attachments (Collapsible) */}
              <div className="space-y-3 pb-4 border-b border-border/60">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAttachmentsOpen((v) => !v)}
                    className="flex items-center gap-1.5 text-13 font-semibold text-foreground cursor-pointer"
                    aria-expanded={isAttachmentsOpen}
                  >
                    <span>Attachments</span>
                    <ChevronDown
                      className={`size-3.5 text-muted-foreground transition-transform ${
                        !isAttachmentsOpen ? '-rotate-90' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    onChange={handleAttachmentFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingAttachment}
                    onClick={() => {
                      setIsAttachmentsOpen(true);
                      attachmentInputRef.current?.click();
                    }}
                    aria-label="Upload attachment"
                    className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                {isAttachmentsOpen && (
                  <div className="space-y-2">
                    {isUploadingAttachment && (
                      <p className="text-12 text-muted-foreground">
                        Uploading...
                      </p>
                    )}

                    {(resources?.attachments?.length ?? 0) === 0 ? (
                      <p className="text-12 text-muted-foreground">
                        No attachments yet
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {resources?.attachments.map((item) => (
                          <div
                            key={item.id}
                            className="group flex items-center justify-between gap-2 text-12"
                          >
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1.5 min-w-0 text-foreground hover:text-primary truncate"
                            >
                              <Paperclip className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                              <span className="truncate">{item.filename}</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => removeResourceMutation.mutate(item.id)}
                              aria-label={`Remove ${item.filename}`}
                              className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-destructive transition-opacity cursor-pointer"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Metadata */}
              <div className="space-y-2 text-12 text-muted-foreground">
                <div className="flex items-center gap-2">
                  <User className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Created by{' '}
                    {overview.members?.find(
                      (m) => m.role.toLowerCase() === 'owner',
                    )?.name ?? 'Owner'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Created on {overview.project.createdAt.slice(0, 10)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Updated on {overview.project.updatedAt.slice(0, 10)}
                  </span>
                </div>
              </div>
            </aside>
  );
}
