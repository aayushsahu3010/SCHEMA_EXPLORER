import type { ComponentProps } from "react";
export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      data-slot="button"
      className={
        "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:opacity-50 " +
        className
      }
      {...props}
    />
  );
}
