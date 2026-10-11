"use client"

import type React from "react"

import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, MessageSquare, Play, Plus, Trash2, Edit, Download, Upload, GripVertical, HelpCircle, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Meditation } from "@/app/player/page"
import { calculateTotalDuration, formatDuration, visibleBlocks } from "@/lib/meditation-utils"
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
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface SortableCardProps {
  meditation: Meditation;
  formatDate: (dateString: string) => string;
  onPlay: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

function SortableCard({ meditation, formatDate, onPlay, onEdit, onDelete }: SortableCardProps) {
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
      transform ? { ...transform, scaleX: 1, scaleY: 1 } : transform
    ),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <Card ref={setNodeRef} style={style} className={`hover:shadow-lg transition-shadow flex flex-col ${isDragging ? 'shadow-lg z-10' : ''}`}>
      <CardHeader className="flex-none">
        <div className="flex items-center gap-2">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-1 hover:bg-gray-100 rounded touch-none select-none"
          >
            <GripVertical className="w-4 h-4 text-gray-400" />
          </div>
          <CardTitle className="line-clamp-2">{meditation.title}</CardTitle>
        </div>
        <div className="min-h-[3rem] flex items-start">
          <CardDescription className="line-clamp-3">
            {meditation.description}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>Created: {formatDate(meditation.createdAt)}</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1">
              <MessageSquare className="w-4 h-4 text-blue-600" />
              <span>{visibleBlocks(meditation.blocks).length}</span>
            </div>
            <div className="flex items-center gap-1">
              <Clock className="w-4 h-4 text-green-600" />
              <span>{formatDuration(calculateTotalDuration(visibleBlocks(meditation.blocks)))}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-2 pt-4">
          <Button onClick={() => onPlay(meditation.id)} className="flex-1" size="sm">
            <Play className="w-4 h-4 mr-2" />
            Play
          </Button>
          <Button onClick={() => onEdit(meditation.id)} variant="outline" size="sm">
            <Edit className="w-4 h-4" />
          </Button>
          <Button onClick={() => onDelete(meditation.id)} variant="destructive" size="sm">
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function HelpContent() {
  return (
    <div className="space-y-8 max-w-3xl mx-auto">
      <section>
        <h2 className="text-2xl font-semibold text-gray-900 mb-3 text-center">How it works</h2>
        <p className="text-gray-600 text-center mb-4">This is an app for writing your own guided meditations, or any other timed scripts with pauses, and playing them back aloud.</p>
        <div className="grid md:grid-cols-3 gap-8">
          <div className="text-center">
            <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-indigo-600 font-bold">1</span>
            </div>
            <h3 className="font-semibold mb-2">Write your script</h3>
            <p className="text-gray-600 text-sm">Add text snippets and time delays</p>
          </div>
          <div className="text-center">
            <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-indigo-600 font-bold">2</span>
            </div>
            <h3 className="font-semibold mb-2">Save &amp; organise</h3>
            <p className="text-gray-600 text-sm">Store scripts in your private library</p>
          </div>
          <div className="text-center">
            <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-indigo-600 font-bold">3</span>
            </div>
            <h3 className="font-semibold mb-2">Play &amp; listen</h3>
            <p className="text-gray-600 text-sm">Listen to your scripts with text-to-speech playback</p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-semibold text-gray-900 mb-3 text-center">Warnings</h2>
        <p className="text-gray-600 mb-4">I hope you get some value out of this app, but it is the bare minimum I wanted for what I needed, and it&apos;s buggy with rough edges. Be aware:</p>
        <ul className="space-y-2 text-gray-600 text-sm list-disc list-outside ml-5 text-left">
          <li>If your device prompts you to install this as an app, doing so will enable it to work offline so you can use it in airplane mode and avoid distractions</li>
          <li>I never see or store any of your data. That&apos;s great for your privacy but it means you lose everything if you lose your device or clear your browsing data. Use the export and import buttons at the top of the library page to back up and restore your scripts to/from a file that you can store however you like</li>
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
  const [showHelp, setShowHelp] = useState(false)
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

  const deleteMeditation = (id: string) => {
    if (confirm("Are you sure you want to delete this script?")) {
      const updated = meditations.filter((m) => m.id !== id)
      setMeditations(updated)
      localStorage.setItem("meditations", JSON.stringify(updated))
    }
  }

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

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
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

  const headerActions = [
    ...(meditations.length > 0
      ? [
          {
            type: "button" as const,
            onClick: () => setShowHelp(true),
            label: "Help",
            icon: <HelpCircle className="w-4 h-4 sm:mr-2" />,
            variant: "outline" as const,
          },
          {
            type: "button" as const,
            onClick: exportMeditations,
            label: "Export",
            icon: <Download className="w-4 h-4 sm:mr-2" />,
            variant: "outline" as const,
          },
        ]
      : []),
    {
      type: "button" as const,
      onClick: () => importInputRef.current?.click(),
      label: "Import",
      icon: <Upload className="w-4 h-4 sm:mr-2" />,
      variant: "outline" as const,
    },
    {
      type: "link" as const,
      href: "/editor",
      label: "New Script",
      icon: <Plus className="w-4 h-4 sm:mr-2" />,
    },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <PageHeader
          title="Script Reader"
          actions={headerActions}
        />
        <input
          ref={importInputRef}
          type="file"
          accept=".json"
          onChange={importMeditations}
          className="hidden"
        />

        {showHelp && (
          <div
            className="fixed inset-0 bg-black/50 z-50 overflow-y-auto"
            onClick={() => setShowHelp(false)}
          >
            <div
              className="bg-white rounded-lg p-8 max-w-2xl w-full relative mx-auto my-8"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setShowHelp(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
              <HelpContent />
            </div>
          </div>
        )}

        {meditations.length === 0 ? (
          <div className="text-center">
            <Card className="mb-8 text-left">
              <CardContent className="pt-8 pb-8">
                <HelpContent />
              </CardContent>
            </Card>

            <Card className="max-w-md mx-auto">
              <CardContent className="text-center py-12">
                <MessageSquare className="w-16 h-16 mx-auto mb-4 text-gray-400" />
                <h3 className="text-lg font-semibold mb-2">No scripts yet</h3>
                <p className="text-gray-600 mb-6">Create your first script to get started</p>
                <Link href="/editor">
                  <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    New Script
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={meditations.map(m => m.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {meditations.map((meditation) => (
                  <SortableCard
                    key={meditation.id}
                    meditation={meditation}
                    formatDate={formatDate}
                    onPlay={(id) => router.push(`/player?id=${id}`)}
                    onEdit={(id) => router.push(`/editor?id=${id}`)}
                    onDelete={deleteMeditation}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  )
}
