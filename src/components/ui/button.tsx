
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/shared/utils"

const buttonVariants = cva(
  // Material 3 inspired: pill shape, state-layer overlay, smooth elevation transitions
  "md-state-layer bubbly-interaction inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-[background-color,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px",
  {
    variants: {
      variant: {
        // Filled (primary action) — elevation-1 at rest, elevation-2 on hover
        default:
          "bg-primary text-primary-foreground md-elevation-1 hover:md-elevation-2",
        destructive:
          "bg-destructive text-destructive-foreground md-elevation-1 hover:md-elevation-2",
        // Outlined — visible border, transparent fill
        outline:
          "border border-border bg-transparent text-foreground hover:bg-accent",
        // Tonal/secondary — subtle filled surface
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        // Text button — no background until interaction
        ghost: "text-foreground hover:bg-accent",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2 [&_svg]:size-4",
        sm: "h-9 px-4 [&_svg]:size-4",
        lg: "h-12 px-8 text-base [&_svg]:size-5",
        icon: "h-10 w-10 [&_svg]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }

