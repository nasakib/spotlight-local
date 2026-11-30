import { cn } from "@/shared/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-skeleton-glow rounded-xl bg-[linear-gradient(270deg,hsl(var(--accent)/0.4),hsl(var(--accent)/0.8),hsl(var(--accent)/0.4))] bg-[length:400%_100%]", className)}
      {...props}
    />
  )
}

export { Skeleton }

