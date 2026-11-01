"use client"

import type React from "react"

import { Button } from "@/components/ui/button"
import { PageHeader, headerActionClass } from "@/components/ui/page-header"
import { Sheet, SheetDivider, SheetItem } from "@/components/ui/sheet"
import { ArrowUpDown, Download, GripVertical, HelpCircle, MoreHorizontal, Plus, Settings, Upload } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Meditation } from "@/app/player/page"
import { calculateTotalDuration, formatApproxMinutes, visibleBlocks } from "@/lib/meditation-utils"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

function ScriptSummary({ meditation }: { meditation: Meditation }) {
  const blocks = visibleBlocks(meditation.blocks)
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-base font-semibold leading-snug break-words">{meditation.title}</span>
      {meditation.description && (
        <span className="line-clamp-2 text-sm text-muted-foreground">{meditation.description}</span>
      )}
      <span className="text-sm text-muted-foreground tabular-nums">
        {formatApproxMinutes(calculateTotalDuration(blocks))} · {blocks.length} {blocks.length === 1 ? "step" : "steps"}
      </span>
    </span>
  )
}

function ScriptRow({ meditation }: { meditation: Meditation }) {
  return (
    <li>
      <Link
        href={`/player?id=${meditation.id}`}
        className="flex min-h-16 items-center px-4 py-3 outline-none hover:bg-accent focus-visible:bg-accent"
      >
        <ScriptSummary meditation={meditation} />
      </Link>
    </li>
  )
}

// Reorder mode: the whole row is the drag handle, so it's easy to grab on a phone
function SortableScriptRow({ meditation }: { meditation: Meditation }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: meditation.id });

  const style = {
    transform: CSS.Transform.toString(
      transform ? { ...transform, x: 0 } : transform
    ),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`relative flex min-h-16 cursor-grab touch-none select-none items-center gap-3 bg-card px-4 py-3 active:cursor-grabbing ${isDragging ? 'z-10 shadow-lg' : ''}`}
    >
      <GripVertical className="size-5 shrink-0 text-muted-foreground" />
      <ScriptSummary meditation={meditation} />
    </li>
  );
}

function HelpContent() {
  return (
    <div className="flex flex-col gap-6 pb-4 text-sm">
      <section className="flex flex-col gap-3">
        <p className="text-base">This is an app for writing your own guided meditations, or any other timed scripts with pauses, and playing them back aloud.</p>
        <ol className="flex flex-col gap-3">
          {[
            ["Write your script", "Add text to be spoken, each followed by a pause"],
            ["Save & organise", "Store scripts in your private library"],
            ["Play & listen", "Listen to your scripts with text-to-speech playback"],
          ].map(([heading, body], i) => (
            <li key={heading} className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">{i + 1}</span>
              <span>
                <span className="block font-semibold">{heading}</span>
                <span className="text-muted-foreground">{body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold">Things to know</h3>
        <p className="text-muted-foreground">I hope you get some value out of this app, but it is the bare minimum I wanted for what I needed, and it&apos;s buggy with rough edges. Be aware:</p>
        <ul className="flex list-outside list-disc flex-col gap-2 pl-5 text-muted-foreground">
          <li>If your device prompts you to install this as an app, doing so will enable it to work offline so you can use it in airplane mode and avoid distractions</li>
          <li>I never see or store any of your data. That&apos;s great for your privacy but it means you lose everything if you lose your device or clear your browsing data. Use &ldquo;Back up to a file&rdquo; and &ldquo;Restore from a file&rdquo; in the library&apos;s menu to keep a copy of your scripts somewhere safe</li>
          <li>Playback only works reliably if your screen stays switched on with the app open</li>
          <li>The voice synthesis works well on Android but may be robotic on other platforms</li>
          <li>You can, at your own risk and cost, plug in an OpenAI API key if you know what that is. Otherwise, just ignore this bullet. You&apos;ll get more natural speech but it&apos;s minimally tested and the cache is small so you can run up charges easily</li>
        </ul>
      </section>
    </div>
  )
}

export default function HomePage() {
  const router = useRouter()
  const [meditations, setMeditations] = useState<Meditation[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [reordering, setReordering] = useState(false)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        delay: 150,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  useEffect(() => {
    const saved = localStorage.getItem("meditations")
    if (saved) setMeditations(JSON.parse(saved))
  }, [])

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setMeditations((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        const reordered = arrayMove(items, oldIndex, newIndex);
        localStorage.setItem("meditations", JSON.stringify(reordered));
        return reordered;
      });
    }
  }

  // Run a menu action after the sheet has closed
  const fromMenu = (action: () => void) => () => {
    setMenuOpen(false)
    action()
  }

  const exportMeditations = () => {
    const dataStr = JSON.stringify(meditations, null, 2)
    const dataBlob = new Blob([dataStr], { type: "application/json" })
    const url = URL.createObjectURL(dataBlob)
    const link = document.createElement("a")
    link.href = url
    link.download = `meditations-${new Date().toISOString().split("T")[0]}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const importMeditations = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const importedData = JSON.parse(e.target?.result as string)

        // Validate the imported data structure
        if (!Array.isArray(importedData)) {
          alert("Invalid file format. Expected an array of scripts.")
          return
        }

        // Validate each meditation object
        const validMeditations = importedData.filter((item: Meditation) => {
          return (
            item &&
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            typeof item.description === "string" &&
            Array.isArray(item.blocks) &&
            typeof item.createdAt === "string"
          )
        })

        if (validMeditations.length === 0) {
          alert("No valid scripts found in the file.")
          return
        }

        // Create a map of existing meditations by ID for efficient lookup
        const existingMeditationsMap = new Map(meditations.map((m) => [m.id, m]))
        let overwrittenCount = 0
        let newCount = 0

        // Process imported meditations - overwrite existing or add new
        const processedMeditations = validMeditations.map((meditation: Meditation) => {
          if (existingMeditationsMap.has(meditation.id)) {
            overwrittenCount++
            // Keep the original creation date for existing meditations
            const existingMeditation = existingMeditationsMap.get(meditation.id)!
            return {
              ...meditation,
              createdAt: existingMeditation.createdAt,
            }
          } else {
            newCount++
            return meditation
          }
        })

        // Merge: keep existing meditations not in import, add/update from import
        const updatedMeditations = [
          ...meditations.filter((m) => !processedMeditations.some((pm) => pm.id === m.id)),
          ...processedMeditations,
        ]

        setMeditations(updatedMeditations)
        localStorage.setItem("meditations", JSON.stringify(updatedMeditations))

        // Show detailed import results
        let message = `Import completed!\n`
        if (newCount > 0) message += `• ${newCount} new script(s) added\n`
        if (overwrittenCount > 0) message += `• ${overwrittenCount} existing script(s) updated`

        alert(message)
      } catch (error) {
        console.error("Import error:", error)
        alert("Error reading file. Please make sure it's a valid JSON file.")
      }
    }
    reader.readAsText(file)

    // Reset the input
    event.target.value = ""
  }

  return (
    <div className="min-h-dvh">
      <div className="mx-auto flex max-w-2xl flex-col px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-32">
        <PageHeader
          title={reordering ? "Reorder scripts" : "Script Reader"}
          actions={
            reordering ? (
              <Button variant="ghost" className={`${headerActionClass} font-semibold`} onClick={() => setReordering(false)}>
                Done
              </Button>
            ) : (
              <Button
                  variant="ghost"
                  className={headerActionClass}
                  onClick={() => setMenuOpen(true)}
                  aria-label="More options"
                  aria-haspopup="dialog"
                >
                <MoreHorizontal />
              </Button>
            )
          }
        />
        <input
          ref={importInputRef}
          type="file"
          accept=".json"
          onChange={importMeditations}
          className="hidden"
        />

        {meditations.length === 0 ? (
          <div className="flex flex-col gap-6 rounded-2xl border bg-card px-4 py-6">
            <HelpContent />
            <p className="text-muted-foreground">Create your first script with the button below, or restore scripts from a backup file using the menu.</p>
          </div>
        ) : reordering ? (
          <>
            <p className="px-[calc(1rem+1px)] pb-3 text-sm text-muted-foreground">Press and hold a script, then drag it into place.</p>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={meditations.map(m => m.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                  {meditations.map((meditation) => (
                    <SortableScriptRow key={meditation.id} meditation={meditation} />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </>
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {meditations.map((meditation) => (
              <ScriptRow key={meditation.id} meditation={meditation} />
            ))}
          </ul>
        )}
      </div>

      {!reordering && (
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-background from-60% to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button asChild size="lg" className="mx-auto flex h-12 w-full max-w-[calc(var(--container-2xl)-2rem)] text-base">
            <Link href="/editor">
              <Plus className="size-5" />
              New script
            </Link>
          </Button>
        </div>
      )}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="More options">
        {meditations.length > 1 && (
          <>
            <SheetItem icon={<ArrowUpDown />} label="Reorder scripts" onClick={fromMenu(() => setReordering(true))} />
            <SheetDivider />
          </>
        )}
        {meditations.length > 0 && (
          <SheetItem
            icon={<Download />}
            label="Back up to a file"
            description="Save all your scripts to this device"
            onClick={fromMenu(exportMeditations)}
          />
        )}
        <SheetItem
          icon={<Upload />}
          label="Restore from a file"
          description="Adds new scripts and updates matching ones"
          onClick={fromMenu(() => importInputRef.current?.click())}
        />
        <SheetDivider />
        <SheetItem icon={<Settings />} label="Voice & settings" onClick={fromMenu(() => router.push("/settings"))} />
        <SheetItem icon={<HelpCircle />} label="How it works" onClick={fromMenu(() => setShowHelp(true))} />
      </Sheet>

      <Sheet open={showHelp} onClose={() => setShowHelp(false)} title="How it works" showTitle>
        <div className="px-5">
          <HelpContent />
        </div>
      </Sheet>
    </div>
  )
}
