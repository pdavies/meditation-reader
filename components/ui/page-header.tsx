"use client"

import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

interface PageHeaderProps {
  title: string
  description?: string
  // Small line under the title, e.g. step count or duration
  subtitle?: ReactNode
  back?: { href: string; label: string }
  // Rendered at the right of the top bar. Prefer labelled controls.
  actions?: ReactNode
  className?: string
}

// Shared look for top-bar controls (text or icon), so every header matches.
// The fill is visible at rest, since phones have no hover state to reveal it.
export const headerActionClass =
  "h-11 min-w-11 bg-accent px-4 text-base font-medium text-accent-foreground hover:bg-[color-mix(in_oklch,var(--accent),var(--primary)_15%)] [&_svg:not([class*='size-'])]:size-5"

// Mobile-style header: a slim top bar (labelled back link + actions) with the
// page title on its own line below, so long titles wrap instead of truncating.
export function PageHeader({ title, description, subtitle, back, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-1 pb-4", className)}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        {back ? (
          <Link
            href={back.href}
            className="-ml-2 inline-flex h-11 items-center gap-0.5 rounded-lg pr-2 text-base font-medium text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ChevronLeft className="size-6" />
            {back.label}
          </Link>
        ) : (
          <span />
        )}
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>
      {/* Inset by a card's border + padding, so the title lines up with the text
          inside the cards and lists below it rather than with their outer edge */}
      <div className="flex flex-col gap-1 px-[calc(1rem+1px)]">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance break-words">{title}</h1>
        {description && <p className="text-base text-muted-foreground">{description}</p>}
        {subtitle && <p className="text-sm text-muted-foreground tabular-nums">{subtitle}</p>}
      </div>
    </header>
  )
}

export default PageHeader
