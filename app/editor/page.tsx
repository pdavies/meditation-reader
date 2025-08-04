"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft, Clock, MessageSquare, Play, Save, Trash2, GripVertical } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, useEffect } from "react"
import { Meditation, MeditationBlock } from "@/app/player/page"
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
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

function formatDuration(seconds: number) {
  seconds = Math.round(seconds)
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

interface SortableItemProps {
  block: MeditationBlock;
  updateBlock: (id: string, update: Partial<MeditationBlock>) => void;
  deleteBlock: (id: string) => void;
}

function SortableItem({ block, updateBlock, deleteBlock }: SortableItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`border rounded-lg p-4 bg-white ${isDragging ? 'shadow-lg' : ''}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-1 hover:bg-gray-100 rounded"
          >
            <GripVertical className="w-4 h-4 text-gray-400" />
          </div>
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
          placeholder="Enter text to be spoken..."
          rows={3}
        />
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-4">
            <Input
              type="number"
              value={block.duration || ""}
              onChange={(e) =>
                updateBlock(block.id, { duration: Number.parseInt(e.target.value) || 0 })
              }
              min="1"
              max="3600"
              className="w-24"
            />
            <span className="text-sm text-gray-600">
              seconds ({formatDuration(block.duration)})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EditorPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const editId = searchParams.get("editId")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [blocks, setBlocks] = useState<MeditationBlock[]>([])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setBlocks((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);

        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }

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
      duration: 60, // default 1 minute
    }
    setBlocks([...blocks, newBlock])
  }

  const updateBlock = (id: string, update: Partial<MeditationBlock>) => {
    setBlocks(blocks.map((block) => (block.id === id ? { ...block, ...update as MeditationBlock } : block)))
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

  const estSpeakingTime = blocks.filter((b) => b.type === "text").reduce((sum, b) => sum + b.content.length, 0) / 10
  const pauseTime = blocks.filter((b) => b.type === "pause").reduce((sum, b) => sum + b.duration, 0)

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
                <CardTitle>Script</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {blocks.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>Click one of the buttons below to get started.</p>
                  </div>
                ) : (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={blocks.map(block => block.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-4">
                        {blocks.map((block) => (
                          <SortableItem
                            key={block.id}
                            block={block}
                            updateBlock={updateBlock}
                            deleteBlock={deleteBlock}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                )}
                <div className="flex gap-2">
                  <Button onClick={addTextBlock} size="sm">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Add speech
                  </Button>
                  <Button onClick={addPauseBlock} variant="outline" size="sm">
                    <Clock className="w-4 h-4 mr-2" />
                    Add pause
                  </Button>
                </div>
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
                  Save
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Script Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  {/* <div className="flex justify-between">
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
                  </div> */}
                  <div className="flex justify-between">
                    <span>Approximate speaking time:</span>
                    <span className="font-medium">
                      {formatDuration(estSpeakingTime)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pause time:</span>
                    <span className="font-medium">
                      {formatDuration(pauseTime)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Approximate total time:</span>
                    <span className="font-medium">
                      {formatDuration(estSpeakingTime + pauseTime)}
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
