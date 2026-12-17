import React from "react";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/components/ui/button";

export interface ToolbarBtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  title: string;
  danger?: boolean;
  isActive?: boolean;
}

export const ToolbarBtn = React.forwardRef<HTMLButtonElement, ToolbarBtnProps>(function ToolbarBtn({
  children,
  title,
  type = "button",
  danger,
  isActive,
  className,
  ...props
}, ref) {
  return (
    <Button
      ref={ref}
      type={type}
      title={title}
      aria-label={title}
      variant="ghost" className={cn(
        "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", "flex items-center justify-center w-8 h-8 sm:w-7 sm:h-7 rounded-md transition-colors disabled:opacity-30 relative before:absolute before:-inset-1.5 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        danger
          ? "text-current opacity-50 hover:opacity-100 hover:bg-destructive/10"
          : cn(
              "text-current transition-colors",
              isActive 
                ? "opacity-100 bg-current/15 text-current" 
                : "opacity-50 hover:opacity-100 hover:bg-current/10"
            ),
        className
      )}
      {...props}
    >
      {children}
    </Button>
  );
});
