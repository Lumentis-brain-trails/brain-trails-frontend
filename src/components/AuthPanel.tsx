import { cn } from "@/components/ui";

/**
 * The pane of glass the forms of the way in sit on (`.g-panel` in `glass.css`, the tone
 * where people read at length): the landscape shows through its edge, the words stand on
 * near-white.
 */
export function AuthPanel({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-tone="strong"
      className={cn("g-panel p-7 sm:p-8", className)}
      {...props}
    />
  );
}
