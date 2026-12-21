import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// The site's buttons (CORE-3258). The look lives in globals.css: .btn is the
// shape, size and motion, and each variant is one colour of the same recipe.
// default is the main action (brand cyan, dark text); secondary and outline
// are the white face with an ink edge; destructive is Delete, the only coral
// button; ghost is a quiet button with no face until the pointer is over it.
// whitespace-nowrap stays as a class: src/lib/button-rows.test.ts finds the
// rows of button links by it.
const buttonVariants = cva("btn whitespace-nowrap", {
  variants: {
    variant: {
      default: "btn-main",
      secondary: "btn-secondary",
      outline: "btn-secondary",
      destructive: "btn-danger",
      ghost: "btn-quiet",
      link: "btn-link",
    },
    // Buttons are 44px tall and small ones 36px; an icon button is square.
    size: {
      default: "",
      lg: "",
      sm: "btn-sm",
      icon: "btn-icon",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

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