import { cn } from "@/shared/lib/utils"

function Skeleton({
  className,
  role,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden={role ? undefined : true}
      role={role}
      className={cn("skeleton rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }











