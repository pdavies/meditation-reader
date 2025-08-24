"use client"

import { Button } from "@/components/ui/button"
import { Brain, Library, Plus } from "lucide-react"
import Link from "next/link"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-16 text-center">
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Brain className="w-8 h-8 text-indigo-600" />
            <h1 className="text-4xl font-bold text-gray-900">MindScript</h1>
          </div>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Create and play custom guided meditations with personalized scripts
          </p>
        </div>

        <div className="flex flex-col gap-2 max-w-xl mx-auto">
          <Link href="/editor">
            <Button variant="outline" className="w-full" size="lg">
              <Plus className="w-5 h-5 text-green-600" />
              Start Creating
            </Button>
          </Link>
          <Link href="/library">
            <Button variant="outline" className="w-full" size="lg">
            <Library className="w-5 h-5 text-blue-600" />
              Browse Library
            </Button>
          </Link>
        </div>

        <div className="mt-16 text-center">
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">How it works</h2>
          <div className="grid md:grid-cols-3 gap-8 max-w-3xl mx-auto">
            <div className="text-center">
              <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-indigo-600 font-bold">1</span>
              </div>
              <h3 className="font-semibold mb-2">Write Your Script</h3>
              <p className="text-gray-600 text-sm">Add guidance text and timed pauses to create your meditation flow</p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-indigo-600 font-bold">2</span>
              </div>
              <h3 className="font-semibold mb-2">Save & Organize</h3>
              <p className="text-gray-600 text-sm">Store your scripts in your personal library for easy access</p>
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
    </div>
  )
}
