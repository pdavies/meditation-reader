"use client"

import type React from "react"

import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, MessageSquare, Play, Plus, Trash2, Edit, Download, Upload, Brain } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Meditation } from "@/app/player/page"
import { calculateTotalDuration, formatDuration } from "@/lib/meditation-utils"

export default function HomePage() {
  const router = useRouter()
  const [meditations, setMeditations] = useState<Meditation[]>([])
  const importInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const saved = localStorage.getItem("meditations")
    if (saved) {
      setMeditations(JSON.parse(saved))
    }
  }, [])

  const deleteMeditation = (id: string) => {
    if (confirm("Are you sure you want to delete this script?")) {
      const updated = meditations.filter((m) => m.id !== id)
      setMeditations(updated)
      localStorage.setItem("meditations", JSON.stringify(updated))
    }
  }

  const playMeditation = (meditation: Meditation) => {
    sessionStorage.setItem("currentMeditation", JSON.stringify(meditation))
    router.push("/player")
  }

  const editMeditation = (meditation: Meditation) => {
    router.push(`/editor?editId=${meditation.id}`)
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
      ? [{
          type: "button" as const,
          onClick: exportMeditations,
          label: "Export",
          icon: <Download className="w-4 h-4 sm:mr-2" />,
          variant: "outline" as const,
        }]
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

        {meditations.length === 0 ? (
          <div className="text-center">
            {/* Introductory content from original home page */}
            <div className="mb-12">
              <div className="flex items-center justify-center gap-3 mb-4">
                <Brain className="w-8 h-8 text-indigo-600" />
                <h1 className="text-4xl font-bold text-gray-900">MindScript</h1>
              </div>
              <p className="text-xl text-gray-600 max-w-2xl mx-auto mb-8">
                Create and play custom guided meditations with personalized scripts
              </p>
            </div>

            {/* Empty state card */}
            <Card className="max-w-md mx-auto mb-12">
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

            {/* How it works section */}
            <div className="text-center">
              <h2 className="text-2xl font-semibold text-gray-900 mb-6">How it works</h2>
              <div className="grid md:grid-cols-3 gap-8 max-w-3xl mx-auto">
                <div className="text-center">
                  <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-indigo-600 font-bold">1</span>
                  </div>
                  <h3 className="font-semibold mb-2">Write Your Script</h3>
                  <p className="text-gray-600 text-sm">Add guidance text and timed pauses</p>
                </div>
                <div className="text-center">
                  <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-indigo-600 font-bold">2</span>
                  </div>
                  <h3 className="font-semibold mb-2">Save & Organize</h3>
                  <p className="text-gray-600 text-sm">Store your scripts in your personal library</p>
                </div>
                <div className="text-center">
                  <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-indigo-600 font-bold">3</span>
                  </div>
                  <h3 className="font-semibold mb-2">Play & Practice</h3>
                  <p className="text-gray-600 text-sm">Listen to your custom scripts with text-to-speech playback</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {meditations.map((meditation) => (
              <Card key={meditation.id} className="hover:shadow-lg transition-shadow flex flex-col">
                <CardHeader className="flex-none">
                  <CardTitle className="line-clamp-2">{meditation.title}</CardTitle>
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
                        <span>{meditation.blocks.filter((b) => b.type === "text").length}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-4 h-4 text-green-600" />
                        <span>{formatDuration(calculateTotalDuration(meditation.blocks))}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-4">
                    <Button onClick={() => playMeditation(meditation)} className="flex-1" size="sm">
                      <Play className="w-4 h-4 mr-2" />
                      Play
                    </Button>
                    <Button onClick={() => editMeditation(meditation)} variant="outline" size="sm">
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button onClick={() => deleteMeditation(meditation.id)} variant="outline" size="sm">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
