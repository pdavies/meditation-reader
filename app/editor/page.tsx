"use client"

import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Plus, Save, Trash2, GripVertical, Eye, EyeOff } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, useEffect } from "react"
import { Meditation, MeditationBlock } from "@/app/player/page"
import { calculateSpeakingTime, calculatePauseTime, calculateTotalDuration, formatDuration, visibleBlocks } from "@/lib/meditation-utils"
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
    transform: CSS.Transform.toString(
      transform ? { ...transform, x: 0 } : transform
    ),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const contentDim = block.hidden ? "opacity-50" : "";

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`border rounded-lg p-4 ${block.hidden ? 'bg-gray-50 border-dashed' : 'bg-white'} ${isDragging ? 'shadow-lg' : ''}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-1 hover:bg-gray-100 rounded touch-none select-none"
          >
            <GripVertical className="w-4 h-4 text-gray-400" />
          </div>
          <span className={`text-sm font-medium ${contentDim}`}>
            {block.hidden ? "Hidden (won't play)" : "Say this..."}
          </span>
        </div>
        <div className="flex items-center">
          <Button
            onClick={() => updateBlock(block.id, { hidden: !block.hidden })}
            variant="ghost"
            size="sm"
            title={block.hidden ? "Show block" : "Hide block"}
            aria-pressed={!!block.hidden}
          >
            {block.hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </Button>
          <Button onClick={() => deleteBlock(block.id)} variant="ghost" size="sm">
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className={`space-y-3 ${contentDim}`}>
        <Textarea
          value={block.content}
          onChange={(e) => updateBlock(block.id, { content: e.target.value })}
          placeholder="Enter text to be spoken..."
          rows={3}
        />
        <div className="flex items-center gap-4">
          <Label className="text-sm text-gray-600 whitespace-nowrap">Then pause for</Label>
          <Input
            type="number"
            value={block.pauseAfter}
            onChange={(e) =>
              updateBlock(block.id, { pauseAfter: Number.parseInt(e.target.value) || 0 })
            }
            min="0"
            max="3600"
            className="w-24"
          />
          <span className="text-sm text-gray-600">
            s ({formatDuration(block.pauseAfter)})
          </span>
        </div>
      </div>
    </div>
  );
}

export default function EditorPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const scriptId = searchParams.get("id")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [blocks, setBlocks] = useState<MeditationBlock[]>([])
  const playableBlocks = visibleBlocks(blocks)
  const hasHiddenBlocks = playableBlocks.length < blocks.length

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
    if (scriptId) {
      const meditations = JSON.parse(localStorage.getItem("meditations") || "[]")
      const meditation = meditations.find((m: Meditation) => m.id === scriptId)
      if (meditation) {
        setTitle(meditation.title)
        setDescription(meditation.description)
        setBlocks(meditation.blocks)
      } else {
        // If no edit data found, redirect to library
        router.push("/")
      }
    }
  }, [scriptId, router])

  const addBlock = () => {
    const newBlock: MeditationBlock = {
      id: Date.now().toString(),
      content: "",
      pauseAfter: 60,
    }
    setBlocks([...blocks, newBlock])
  }

  const updateBlock = (id: string, update: Partial<MeditationBlock>) => {
    setBlocks(blocks.map((block) => (block.id === id ? { ...block, ...update } : block)))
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

    if (scriptId) {
      // Update existing meditation
      const updatedMeditations = existingMeditations.map((m: Meditation) =>
        m.id === scriptId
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
    router.push("/")
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <PageHeader
          title={scriptId ? `Edit ${title}` : "Script Editor"}
          backHref="/"
          backLabel="Back to Home"
        />

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Script Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter script title..."
                  />
                </div>
                <div>
                  <Label htmlFor="description">Description (optional)</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of this script..."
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
                    <Plus className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>Click the button below to get started.</p>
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
                  <Button onClick={addBlock} size="sm">
                    <Plus className="w-4 h-4 mr-2" />
                    Add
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
                  <div className="flex justify-between">
                    <span>Approximate speaking time:</span>
                    <span className="font-medium">
                      {formatDuration(calculateSpeakingTime(playableBlocks))}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pause time:</span>
                    <span className="font-medium">
                      {formatDuration(calculatePauseTime(playableBlocks))}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Approximate total time:</span>
                    <span className="font-medium">
                      {formatDuration(calculateTotalDuration(playableBlocks))}
                    </span>
                  </div>
                  {hasHiddenBlocks && (
                    <div className="flex justify-between text-gray-500">
                      <span>Including hidden blocks:</span>
                      <span className="font-medium">
                        {formatDuration(calculateTotalDuration(blocks))}
                      </span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
