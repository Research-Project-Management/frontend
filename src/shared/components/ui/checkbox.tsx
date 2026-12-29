'use client';

import * as React from 'react';
import { CheckIcon, MinusIcon } from 'lucide-react';
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";

import { cn } from '@/shared/lib/utils';

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot='checkbox'
      className={cn(
        'peer inline-flex items-center justify-center p-0 leading-none size-4 shrink-0 rounded-sm border border-input shadow-none outline-none focus-visible:border-ring focus-visible:ring-[2px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground dark:bg-input/30 dark:aria-invalid:ring-destructive/40 dark:data-[state=checked]:bg-primary dark:data-[state=indeterminate]:bg-primary cursor-pointer relative before:absolute before:-inset-2.5 md:before:hidden',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot='checkbox-indicator'
        className='flex size-full items-center justify-center text-current transition-none'
      >
        {props.checked === 'indeterminate' ? (
          <MinusIcon className='size-2.5 shrink-0 stroke-[2] text-current' />
        ) : (
          <CheckIcon className='size-2.5 shrink-0 stroke-[2] text-current' />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
