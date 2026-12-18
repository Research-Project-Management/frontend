import * as React from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface AIIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  size?: number | string;
}

/**
 * AIIcon - Sparkles
 *
 * Single source of truth for the "AI" entry point in the global shell
 * (sidebar and command palette). Matches the AI Assistant icon already used
 * in the editor activity bar.
 */
export function AIIcon({
  className,
  size = 24,
  ...props
}: AIIconProps) {
  return (
    <Sparkles
      size={size}
      className={cn('size-4 shrink-0 text-current', className)}
      {...props}
    />
  );
}

export const AiIcon = AIIcon;
export default AIIcon;
