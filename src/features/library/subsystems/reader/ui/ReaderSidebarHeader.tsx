"use client";

import React from "react";
import {
  Search,
  X,
  Loader2,
  Download,
  FileText,
  Filter,
  ArrowUpDown,
  MoreHorizontal,
  Check,
  Users,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/shared/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";
import { cn } from "@/shared/lib/utils";
import { Input } from "@/shared/components/ui/input";
import type { ReaderSidebarTab } from "./ReaderLeftRail";
import { Button } from "@/shared/components/ui/button";

const HeaderIconButton = ({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button variant="ghost"
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-7 flex items-center justify-center rounded-md text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
        aria-label={label}
      >
        {children}
      </Button>
    </TooltipTrigger>
    <TooltipContent side="bottom" align="end" sideOffset={6} className="text-11">
      {label}
    </TooltipContent>
  </Tooltip>
);

const HeaderSearchBar = ({
  inputRef,
  value,
  onChange,
  onClear,
  onCollapseIfEmpty,
  placeholder,
  clearLabel,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (val: string) => void;
  onClear: () => void;
  onCollapseIfEmpty: () => void;
  placeholder: string;
  clearLabel: string;
}) => (
  <div className="relative flex items-center w-full h-7 rounded-md border border-border bg-background overflow-hidden">
    <Search
      className="size-3.5 absolute left-2 text-foreground pointer-events-none shrink-0"
      strokeWidth={1.5}
    />
    <Input
      ref={inputRef}
      type="text"
      autoFocus
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClear();
      }}
      onBlur={() => {
        if (!value) onCollapseIfEmpty();
      }}
      placeholder={placeholder}
      className="h-full pl-7 pr-6 text-11 border-none bg-transparent shadow-none focus-visible:ring-0 font-sans"
    />
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost"
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={onClear}
          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 absolute right-1 flex items-center justify-center text-foreground hover:bg-muted rounded-sm cursor-pointer"
          aria-label={clearLabel}
        >
          <X className="size-3 text-foreground" strokeWidth={1.5} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4} className="text-11">
        {clearLabel}
      </TooltipContent>
    </Tooltip>
  </div>
);

export interface ReaderSidebarHeaderProps {
  activeTab: ReaderSidebarTab;
  panelTitle: string;
  isTablet: boolean;
  onClose: () => void;
  hasAnyOutline: boolean;
  isOutlineSearchOpen: boolean;
  outlineFilter: string;
  onOutlineFilterChange: (val: string) => void;
  onExpandOutlineSearch: () => void;
  onCollapseOutlineSearch: () => void;
  outlineSearchInputRef: React.RefObject<HTMLInputElement | null>;
  isAnnotationsSearchOpen: boolean;
  annotationsSearchQuery: string;
  onAnnotationsSearchQueryChange: (val: string) => void;
  onExpandAnnotationsSearch: () => void;
  onCollapseAnnotationsSearch: () => void;
  annotationsSearchInputRef: React.RefObject<HTMLInputElement | null>;
  annotationsCount: number;
  annotationsTypeFilter: string;
  onAnnotationsTypeFilterChange: (val: string) => void;
  availableAuthors?: string[];
  annotationsAuthorFilter?: string;
  onAnnotationsAuthorFilterChange?: (val: string) => void;
  annotationsSortBy: "position" | "newest" | "oldest" | "color";
  onAnnotationsSortByChange: (val: "position" | "newest" | "oldest" | "color") => void;
  paperId?: string;
  isExtractingNotes: boolean;
  isImportingAnnotations: boolean;
  onExtractNotes?: (itemId: string) => Promise<unknown> | void;
  onImportExternalAnnotations?: () => Promise<unknown> | void;
}

export function ReaderSidebarHeader({
  activeTab,
  panelTitle,
  isTablet,
  onClose,
  hasAnyOutline,
  isOutlineSearchOpen,
  outlineFilter,
  onOutlineFilterChange,
  onExpandOutlineSearch,
  onCollapseOutlineSearch,
  outlineSearchInputRef,
  isAnnotationsSearchOpen,
  annotationsSearchQuery,
  onAnnotationsSearchQueryChange,
  onExpandAnnotationsSearch,
  onCollapseAnnotationsSearch,
  annotationsSearchInputRef,
  annotationsCount,
  annotationsTypeFilter,
  onAnnotationsTypeFilterChange,
  availableAuthors = [],
  annotationsAuthorFilter = "all",
  onAnnotationsAuthorFilterChange,
  annotationsSortBy,
  onAnnotationsSortByChange,
  paperId,
  isExtractingNotes,
  isImportingAnnotations,
  onExtractNotes,
  onImportExternalAnnotations,
}: ReaderSidebarHeaderProps) {
  return (
    <div
      className={cn(
        "h-10 shrink-0 border-b border-border flex items-center select-none",
        isOutlineSearchOpen || isAnnotationsSearchOpen ? "px-2" : "justify-between px-3",
      )}
    >
      {isOutlineSearchOpen ? (
        <HeaderSearchBar
          inputRef={outlineSearchInputRef}
          value={outlineFilter}
          onChange={onOutlineFilterChange}
          onClear={() => {
            onOutlineFilterChange("");
            onCollapseOutlineSearch();
          }}
          onCollapseIfEmpty={onCollapseOutlineSearch}
          placeholder="Filter headings in outline..."
          clearLabel="Clear filter"
        />
      ) : isAnnotationsSearchOpen ? (
        <HeaderSearchBar
          inputRef={annotationsSearchInputRef}
          value={annotationsSearchQuery}
          onChange={onAnnotationsSearchQueryChange}
          onClear={() => {
            onAnnotationsSearchQueryChange("");
            onCollapseAnnotationsSearch();
          }}
          onCollapseIfEmpty={onCollapseAnnotationsSearch}
          placeholder="Search highlights..."
          clearLabel="Clear search"
        />
      ) : (
        <>
          <h2 className="text-12 font-semibold text-foreground truncate">{panelTitle}</h2>

          <div className="flex items-center gap-0.5 shrink-0">
            {activeTab === "outline" && (
              <HeaderIconButton
                onClick={onExpandOutlineSearch}
                disabled={!hasAnyOutline}
                label="Filter headings in outline"
              >
                <Search className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              </HeaderIconButton>
            )}

            {activeTab === "annotations" && (
              <>
                <HeaderIconButton
                  onClick={onExpandAnnotationsSearch}
                  disabled={annotationsCount === 0}
                  label="Search highlights"
                >
                  <Search className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                </HeaderIconButton>

                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost"
                          type="button"
                          className={cn(
                            "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted", "size-7 rounded-md flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary",
                            annotationsTypeFilter !== "all" && "bg-muted font-medium text-primary",
                          )}
                          aria-label="Filter by type"
                        >
                          <Filter className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6} className="text-11">
                      Filter by type
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent
                    align="end"
                    className="w-36 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-md z-50 font-sans"
                  >
                    {(
                      [
                        ["all", "All Types"],
                        ["highlight", "Highlights"],
                        ["underline", "Underlines"],
                        ["note", "Sticky Notes"],
                        ["rect", "Area / Image"],
                        ["ink", "Freehand Ink"],
                        ["text", "Text Notes"],
                      ] as const
                    ).map(([val, label]) => (
                      <DropdownMenuItem
                        key={val}
                        onClick={() => onAnnotationsTypeFilterChange(val)}
                        className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                      >
                        <span>{label}</span>
                        {annotationsTypeFilter === val && (
                          <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {availableAuthors.length > 1 && onAnnotationsAuthorFilterChange && (
                  <DropdownMenu>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost"
                            type="button"
                            className={cn(
                              "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted", "size-7 rounded-md flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary",
                              annotationsAuthorFilter !== "all" && "bg-muted font-medium text-primary",
                            )}
                            aria-label="Filter by author"
                          >
                            <Users className="size-3.5 shrink-0" strokeWidth={1.5} />
                          </Button>
                        </DropdownMenuTrigger>
                      </TooltipTrigger>
                      <TooltipContent side="top" sideOffset={6} className="text-11">
                        Filter by author
                      </TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent
                      align="end"
                      className="w-44 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-md z-50 font-sans max-h-60 overflow-y-auto"
                    >
                      <DropdownMenuItem
                        onClick={() => onAnnotationsAuthorFilterChange("all")}
                        className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                      >
                        <span>All Authors</span>
                        {annotationsAuthorFilter === "all" && (
                          <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                        )}
                      </DropdownMenuItem>
                      {availableAuthors.map((author) => (
                        <DropdownMenuItem
                          key={author}
                          onClick={() => onAnnotationsAuthorFilterChange(author)}
                          className="cursor-pointer text-11 flex items-center justify-between gap-2 text-foreground"
                        >
                          <span className="truncate">{author}</span>
                          {annotationsAuthorFilter === author && (
                            <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                          )}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost"
                          type="button"
                          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-7 rounded-md flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
                          aria-label="Sort annotations"
                        >
                          <ArrowUpDown className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6} className="text-11">
                      Sort annotations
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent
                    align="end"
                    className="w-36 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-md z-50 font-sans"
                  >
                    {(
                      [
                        ["position", "Document Order"],
                        ["newest", "Newest First"],
                        ["oldest", "Oldest First"],
                        ["color", "By Color"],
                      ] as const
                    ).map(([val, label]) => (
                      <DropdownMenuItem
                        key={val}
                        onClick={() => onAnnotationsSortByChange(val)}
                        className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                      >
                        <span>{label}</span>
                        {annotationsSortBy === val && (
                          <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost"
                      type="button"
                      className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-7 rounded-md flex items-center justify-center text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
                      aria-label="More options"
                    >
                      <MoreHorizontal className="size-3.5 shrink-0" strokeWidth={1.5} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-48 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-md z-50 font-sans"
                  >
                    {paperId && onExtractNotes && (
                      <DropdownMenuItem
                        onClick={() => void onExtractNotes(paperId)}
                        disabled={isExtractingNotes || annotationsCount === 0}
                        className="cursor-pointer text-11 flex items-center gap-2 text-foreground"
                      >
                        {isExtractingNotes ? (
                          <Loader2
                            className="size-3.5 animate-spin text-foreground shrink-0"
                            strokeWidth={1.5}
                          />
                        ) : (
                          <FileText className="size-3.5 shrink-0" strokeWidth={1.5} />
                        )}
                        <span>Add All to Note</span>
                      </DropdownMenuItem>
                    )}
                    {onImportExternalAnnotations && (
                      <DropdownMenuItem
                        onClick={() => void onImportExternalAnnotations()}
                        disabled={isImportingAnnotations}
                        className="cursor-pointer text-11 flex items-center gap-2 text-foreground"
                      >
                        {isImportingAnnotations ? (
                          <Loader2
                            className="size-3.5 animate-spin text-foreground shrink-0"
                            strokeWidth={1.5}
                          />
                        ) : (
                          <Download className="size-3.5 shrink-0" strokeWidth={1.5} />
                        )}
                        <span>Import from PDF</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}

            {isTablet && (
              <HeaderIconButton onClick={onClose} label="Close sidebar">
                <X className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              </HeaderIconButton>
            )}
          </div>
        </>
      )}
    </div>
  );
}
