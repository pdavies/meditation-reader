"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft, Clock, MessageSquare, Play, Save, Trash2 } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, useEffect } from "react"

interface MeditationBlock {
  id: string
  type: "text" | "pause"
  content: string
  duration?: number // in seconds for pause blocks
}

interface Meditation {
  id: string
  title: string
  description: string
  blocks: MeditationBlock[]
  createdAt: string
}

export default function EditorPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const editId = searchParams.get("editId")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [blocks, setBlocks] = useState<MeditationBlock[]>([])

  useEffect(() => {
    if (editId) {
      const meditations = JSON.parse(localStorage.getItem("meditations") || "[]")
      const meditation = meditations.find((m: Meditation) => m.id === editId)
      if (meditation) {
        setTitle(meditation.title)
        setDescription(meditation.description)
        setBlocks(meditation.blocks)
      } else {
        // If no edit data found, redirect to library
        router.push("/library")
      }
    }
  }, [editId, router])

  const addTextBlock = () => {
    const newBlock: MeditationBlock = {
      id: Date.now().toString(),
      type: "text",
      content: "",
    }
    setBlocks([...blocks, newBlock])
  }

  const addPauseBlock = () => {
    const newBlock: MeditationBlock = {
      id: Date.now().toString(),
      type: "pause",
      content: "",
      duration: 60, // default 1 minute
    }
    setBlocks([...blocks, newBlock])
  }

  const updateBlock = (id: string, updates: Partial<MeditationBlock>) => {
    setBlocks(blocks.map((block) => (block.id === id ? { ...block, ...updates } : block)))
  }

  const deleteBlock = (id: string) => {
    setBlocks(blocks.filter((block) => block.id !== id))
  }

  const saveMeditation = () => {
    if (!title.trim()) {
      alert("Please enter a title for your meditation")
      return
    }

    const existingMeditations = JSON.parse(localStorage.getItem("meditations") || "[]")

    if (editId) {
      // Update existing meditation
      const updatedMeditations = existingMeditations.map((m: Meditation) =>
        m.id === editId
          ? {
              ...m,
              title: title.trim(),
              description: description.trim(),
              blocks,
            }
          : m,
      )
      localStorage.setItem("meditations", JSON.stringify(updatedMeditations))
    } else {
      // Create new meditation
      const meditation: Meditation = {
        id: Date.now().toString(),
        title: title.trim(),
        description: description.trim(),
        blocks,
        createdAt: new Date().toISOString(),
      }
      existingMeditations.push(meditation)
      localStorage.setItem("meditations", JSON.stringify(existingMeditations))
    }
    router.push("/library")
  }

  const previewMeditation = () => {
    if (blocks.length === 0) {
      alert("The script is empty. There is nothing to preview!")
      return
    }

    const meditation: Meditation = {
      id: "preview",
      title: title || "Preview",
      description,
      blocks,
      createdAt: new Date().toISOString(),
    }

    // Store in sessionStorage for preview
    sessionStorage.setItem("previewMeditation", JSON.stringify(meditation))
    router.push("/player?preview=true")
  }

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">{editId ? "Edit Meditation" : "Meditation Editor"}</h1>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Meditation Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter meditation title..."
                  />
                </div>
                <div>
                  <Label htmlFor="description">Description (optional)</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of this meditation..."
                    rows={2}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Script Blocks</CardTitle>
                <div className="flex gap-2">
                  <Button onClick={addTextBlock} size="sm">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Add Text
                  </Button>
                  <Button onClick={addPauseBlock} variant="outline" size="sm">
                    <Clock className="w-4 h-4 mr-2" />
                    Add Pause
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {blocks.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No blocks yet. Add some text or pause blocks to get started.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {blocks.map((block, index) => (
                      <div key={block.id} className="border rounded-lg p-4 bg-white">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-gray-500">Block {index + 1}</span>
                            {block.type === "text" ? (
                              <MessageSquare className="w-4 h-4 text-blue-600" />
                            ) : (
                              <Clock className="w-4 h-4 text-green-600" />
                            )}
                            <span className="text-sm font-medium capitalize">{block.type}</span>
                          </div>
                          <Button onClick={() => deleteBlock(block.id)} variant="ghost" size="sm">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>

                        {block.type === "text" ? (
                          <Textarea
                            value={block.content}
                            onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                            placeholder="Enter guidance text..."
                            rows={3}
                          />
                        ) : (
                          <div className="space-y-2">
                            <Label>Pause Duration</Label>
                            <div className="flex items-center gap-4">
                              <Input
                                type="number"
                                value={block.duration || 60}
                                onChange={(e) =>
                                  updateBlock(block.id, { duration: Number.parseInt(e.target.value) || 60 })
                                }
                                min="1"
                                max="3600"
                                className="w-24"
                              />
                              <span className="text-sm text-gray-600">
                                seconds ({formatDuration(block.duration || 60)})
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button onClick={previewMeditation} className="w-full bg-transparent" variant="outline">
                  <Play className="w-4 h-4 mr-2" />
                  Preview
                </Button>
                <Button onClick={saveMeditation} className="w-full">
                  <Save className="w-4 h-4 mr-2" />
                  {editId ? "Update" : "Save"} Meditation
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Script Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>Total blocks:</span>
                    <span className="font-medium">{blocks.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Text blocks:</span>
                    <span className="font-medium">{blocks.filter((b) => b.type === "text").length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pause blocks:</span>
                    <span className="font-medium">{blocks.filter((b) => b.type === "pause").length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total pause time:</span>
                    <span className="font-medium">
                      {formatDuration(
                        blocks.filter((b) => b.type === "pause").reduce((sum, b) => sum + (b.duration || 0), 0),
                      )}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
