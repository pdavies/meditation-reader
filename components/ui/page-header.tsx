"use client"

import Link from "next/link"
import { Button, buttonVariants } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

type HeaderAction =
  | {
      type: "link"
      href: string
      label: string
      icon?: ReactNode
      variant?: React.ComponentProps<typeof Button>["variant"]
      onClick?: never
    }
  | {
      type: "button"
      onClick: () => void
      label: string
      icon?: ReactNode
      variant?: React.ComponentProps<typeof Button>["variant"]
      href?: never
    }

interface PageHeaderProps {
  title: string
  backHref?: string
  backLabel?: string
  actions?: HeaderAction[]
  className?: string
}

export function PageHeader({
  title,
  backHref,
  backLabel = "Back",
  actions = [],
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex items-center justify-between gap-3 mb-8", className)}>
      <div className="flex min-w-0 items-center gap-3">
        {backHref && (
          <Link href={backHref} className="shrink-0">
            <Button variant="outline" className="sm:px-3 px-2">
              <ArrowLeft className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">{backLabel}</span>
            </Button>
          </Link>
        )}
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 truncate">{title}</h1>
      </div>
      {actions && actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 justify-end">
          {actions.map((action, idx) => {
            const content = (
              <>
                {action.icon}
                <span className="hidden sm:inline truncate">{action.label}</span>
              </>
            )
            if (action.type === "link") {
              return (
                <Link key={idx} href={action.href} className="shrink-0">
                  <Button variant={action.variant || "outline"} className="sm:px-3 px-2">
                    {content}
                  </Button>
                </Link>
              )
            }
            return (
              <Button
                key={idx}
                onClick={action.onClick}
                variant={action.variant || "outline"}
                className="shrink-0 sm:px-3 px-2"
              >
                {content}
              </Button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default PageHeader
