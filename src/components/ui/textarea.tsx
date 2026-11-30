
import * as React from "react"

import { cn } from "@/shared/utils"

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, id, name, ...props }, ref) => {
    const generatedId = React.useId();
    const resolvedId = id ?? generatedId;
    const resolvedName = name ?? resolvedId;

    return (
      <textarea
        id={resolvedId}
        name={resolvedName}
        className={cn(
          // Mirrors the polished Material 3 outlined text field of <Input>.
          "flex min-h-[88px] w-full rounded-2xl border border-input bg-background px-4 py-3 text-sm text-foreground shadow-sm ring-offset-background transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:border-primary hover:border-foreground/30 disabled:cursor-not-allowed disabled:opacity-60",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Textarea.displayName = "Textarea"

export { Textarea }

