"use client"

import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useEffect, useRef, type ReactNode } from "react"

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  // Show the title as a visible heading; menus usually leave it to screen readers
  showTitle?: boolean
  children: ReactNode
  className?: string
}

// Bottom sheet on phones, centred dialog on wider screens.
export function Sheet({ open, onClose, title, showTitle = false, children, className }: SheetProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  // Callers pass inline closures; reading through a ref keeps the effect below
  // from re-running (and re-focusing the panel) on every parent render.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current()
    }
    document.addEventListener("keydown", onKeyDown)
    panelRef.current?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = overflow
    }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[85dvh] w-full flex-col overflow-y-auto rounded-t-2xl bg-card text-card-foreground shadow-xl outline-none sm:max-w-md sm:rounded-2xl",
          "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
          className
        )}
      >
        <div className="flex justify-center pb-1 pt-2 sm:hidden" aria-hidden="true">
          <div className="h-1 w-9 rounded-full bg-border" />
        </div>
        {showTitle && (
          <div className="flex items-center justify-between gap-3 px-5 pb-2 sm:pt-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button
              onClick={onClose}
              className="-mr-2 grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
              aria-label="Close"
            >
              <X className="size-5" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

interface SheetItemProps {
  icon: ReactNode
  label: string
  description?: string
  onClick: () => void
}

export function SheetItem({ icon, label, description, onClick }: SheetItemProps) {
  return (
    <button
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-4 px-5 py-2.5 text-left outline-none hover:bg-muted focus-visible:bg-muted"
    >
      <span className="text-primary [&_svg]:size-5">{icon}</span>
      <span className="flex flex-col">
        <span className="text-base font-medium">{label}</span>
        {description && <span className="text-sm text-muted-foreground">{description}</span>}
      </span>
    </button>
  )
}

export function SheetDivider() {
  return <hr className="mx-5 my-1 border-border" />
}
