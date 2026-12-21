import * as React from "react"

import { cn } from "@/lib/utils"

// The field's look (CORE-3258) lives in globals.css: glass, 8px corners, a
// focus edge with a cyan halo. For the floating label, wrap the input in an
// element with the .field class beside a .field-label, and pass
// placeholder=" " (one space) so the label knows when the field is empty.
const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn("field-input", className)}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
