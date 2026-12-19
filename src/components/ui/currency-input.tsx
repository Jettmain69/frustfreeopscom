import * as React from 'react';
import { Input } from './input';
import { cn } from '@/lib/utils';

export const CurrencyInput = React.forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(
  ({ className, onWheel, ...props }, ref) => (
    <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">$</span>
      <Input
        ref={ref}
        type="number"
        inputMode="decimal"
        step="0.01"
        {...props}
        onWheel={event => {
          // Scrolling the page must never change an amount entered in a money field.
          event.currentTarget.blur();
          onWheel?.(event);
        }}
        className={cn('pl-7 tabular-nums', className)}
      />
    </div>
  ),
);
CurrencyInput.displayName = 'CurrencyInput';