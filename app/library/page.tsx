"use client"

import type React from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, Clock, MessageSquare, Play, Plus, Trash2, Edit, Download, Upload, Settings } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Meditation, MeditationBlock } from "@/app/player/page"

export default function LibraryPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const showImportExport = searchParams.get("dev") === "true"
  const [meditations, setMeditations] = useState<Meditation[]>([])

  useEffect(() => {
    const saved = localStorage.getItem("meditations")
    if (saved) {
      setMeditations(JSON.parse(saved))
    }
  }, [])

  const deleteMeditation = (id: string) => {
    if (confirm("Are you sure you want to delete this meditation?")) {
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

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const getTotalDuration = (blocks: MeditationBlock[]) => {
    return blocks.filter((b) => b.type === "pause").reduce((sum, b) => sum + (b.duration || 0), 0)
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
          alert("Invalid file format. Expected an array of meditations.")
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
          alert("No valid meditations found in the file.")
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
        if (newCount > 0) message += `• ${newCount} new meditation(s) added\n`
        if (overwrittenCount > 0) message += `• ${overwrittenCount} existing meditation(s) updated`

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
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Home
              </Button>
            </Link>
            <h1 className="text-3xl font-bold text-gray-900">Meditation Library</h1>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/settings">
              <Button variant="outline" size="sm">
                <Settings className="w-4 h-4 mr-2" />
                Audio Settings
              </Button>
            </Link>
            <Link href="/editor">
              <Button>
                <Plus className="w-4 h-4 mr-2" />
                New Meditation
              </Button>
            </Link>
          </div>
        </div>

        {showImportExport && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Import/Export</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4">
                <Button onClick={exportMeditations} variant="outline" disabled={meditations.length === 0}>
                  <Download className="w-4 h-4 mr-2" />
                  Export All ({meditations.length})
                </Button>
                <div>
                  <input type="file" accept=".json" onChange={importMeditations} className="hidden" id="import-file" />
                  <Button asChild variant="outline">
                    <label htmlFor="import-file" className="cursor-pointer">
                      <Upload className="w-4 h-4 mr-2" />
                      Import JSON
                    </label>
                  </Button>
                </div>
              </div>
              <p className="text-sm text-gray-600 mt-2">
                Export your meditations as JSON or import from a previously exported file.
              </p>
            </CardContent>
          </Card>
        )}

        {meditations.length === 0 ? (
          <Card className="max-w-md mx-auto">
            <CardContent className="text-center py-12">
              <MessageSquare className="w-16 h-16 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-semibold mb-2">No meditations yet</h3>
              <p className="text-gray-600 mb-6">Create your first guided meditation to get started</p>
              <Link href="/editor">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Create First Meditation
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {meditations.map((meditation) => (
              <Card key={meditation.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle className="line-clamp-2">{meditation.title}</CardTitle>
                  {meditation.description && (
                    <CardDescription className="line-clamp-3">{meditation.description}</CardDescription>
                  )}
                </CardHeader>
                <CardContent>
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
                        <span>{formatDuration(getTotalDuration(meditation.blocks))}</span>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2">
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
