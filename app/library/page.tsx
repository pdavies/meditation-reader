"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, Clock, MessageSquare, Play, Plus, Trash2, Edit } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

interface MeditationBlock {
  id: string
  type: "text" | "pause"
  content: string
  duration?: number
}

interface Meditation {
  id: string
  title: string
  description: string
  blocks: MeditationBlock[]
  createdAt: string
}

export default function LibraryPage() {
  const router = useRouter()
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
    sessionStorage.setItem("editMeditation", JSON.stringify(meditation))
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
          <Link href="/editor">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              New Meditation
            </Button>
          </Link>
        </div>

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
