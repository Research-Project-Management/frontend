import * as React from 'react';
import { FileCode2, type LucideProps } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface WikiIconProps extends LucideProps {}

/**
 * WikiIcon / PagesIcon
 * Consistent with Lucide icon design system matching ProjectsIcon (Folder) and LibraryIcon (BookOpen).
 */
export function WikiIcon({
  className,
  size = 24,
  ...props
}: WikiIconProps) {
  return (
    <FileCode2
      size={size}
      className={cn('size-4 shrink-0 text-current', className)}
      {...props}
    />
  );
}

export const PagesIcon = WikiIcon;
export default WikiIcon;
