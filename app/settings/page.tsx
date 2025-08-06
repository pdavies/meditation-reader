"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Save, TestTube, Check, AlertCircle, Trash2, BarChart3 } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { AppSettings, SettingsManager } from "@/lib/settings"
import { AudioService } from "@/lib/audio-service"
import { AudioCache } from "@/lib/audio-cache"

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [apiKey, setApiKey] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [isTesting, setIsTesting] = useState(false)
  const [cacheStats, setCacheStats] = useState<{
    totalSize: number
    entryCount: number
    maxSize: number
    utilizationPercent: number
  } | null>(null)

  useEffect(() => {
    const currentSettings = SettingsManager.getSettings()
    setSettings(currentSettings)
    setApiKey(currentSettings.openaiApiKey || "")
    
    // Load cache stats
    setCacheStats(AudioCache.getCacheStats())
  }, [])

  const handleSave = async () => {
    if (!settings) return

    setIsSaving(true)
    try {
      const updatedSettings = SettingsManager.updateSettings({
        openaiApiKey: apiKey.trim() || undefined,
        audioBackend: settings.audioBackend,
        voice: settings.voice
      })
      setSettings(updatedSettings)
      setTestResult({ success: true, message: "Settings saved successfully!" })
      
      // Clear success message after 3 seconds
      setTimeout(() => setTestResult(null), 3000)
    } catch (error) {
      setTestResult({ 
        success: false, 
        message: `Failed to save settings: ${error instanceof Error ? error.message : 'Unknown error'}` 
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleTestOpenAI = async () => {
    if (!apiKey.trim()) {
      setTestResult({ success: false, message: "Please enter an API key first" })
      return
    }

    setIsTesting(true)
    setTestResult(null)

    try {
      // Temporarily update settings for testing
      const tempSettings = { ...settings!, openaiApiKey: apiKey.trim() }
      SettingsManager.updateSettings(tempSettings)

      const audioService = new AudioService()
      const result = await audioService.speak("Testing OpenAI voice synthesis.")

      if (result.success) {
        setTestResult({ success: true, message: "OpenAI API key is working! Test audio played successfully." })
      } else {
        setTestResult({ 
          success: false, 
          message: result.error || "OpenAI API test failed" 
        })
      }
    } catch (error) {
      setTestResult({ 
        success: false, 
        message: `Test failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
      })
    } finally {
      setIsTesting(false)
    }
  }

  const handleClearCache = () => {
    if (confirm('Are you sure you want to clear the audio cache? This will remove all cached OpenAI audio files.')) {
      AudioCache.clearCache()
      setCacheStats(AudioCache.getCacheStats())
      setTestResult({ success: true, message: 'Audio cache cleared successfully!' })
      setTimeout(() => setTestResult(null), 3000)
    }
  }

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
  }

  const getCurrentBackendInfo = () => {
    if (!settings) return "Loading..."
    
    const hasOpenAI = Boolean(settings.openaiApiKey?.trim())
    const preferred = SettingsManager.getPreferredAudioBackend()
    
    if (hasOpenAI && preferred === 'openai') {
      return "OpenAI Text-to-Speech"
    } else {
      return "Browser Speech Synthesis (Free, built-in)"
    }
  }

  if (!settings) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading settings...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/library">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Library
            </Button>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        </div>

        <div className="max-w-2xl mx-auto space-y-6">
          {/* Current Audio Backend Status */}
          <Card>
            <CardHeader>
              <CardTitle>Audio Backend Status</CardTitle>
              <CardDescription>
                Currently using: {getCurrentBackendInfo()}
              </CardDescription>
            </CardHeader>
            <CardContent>
            </CardContent>
          </Card>

          {/* Test Results */}
          {testResult && (
            <Card className={`border-2 ${testResult.success ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
              <CardContent>
                <div className="flex items-center gap-2">
                  {testResult.success ? (
                    <Check className="w-5 h-5 text-green-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-red-600" />
                  )}
                  <span className={`font-medium ${testResult.success ? 'text-green-800' : 'text-red-800'}`}>
                    {testResult.message}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* OpenAI Configuration */}
          <Card>
            <CardHeader>
              <CardTitle>OpenAI Text-to-Speech</CardTitle>
              <CardDescription>
                Configure OpenAI API for natural-sounding audio. When configured, this will be used instead of browser speech synthesis.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="apiKey">OpenAI API Key</Label>
                <Input
                  id="apiKey"
                  placeholder="sk-..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-gray-500">
                  Your API key is stored locally and never sent to our servers.
                  <br />
                  Get your API key from{" "}
                  <a 
                    href="https://platform.openai.com/api-keys" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    platform.openai.com/api-keys
                  </a>
                </p>
              </div>

              <div className="flex gap-3">
                <Button 
                  onClick={handleTestOpenAI} 
                  variant="outline" 
                  disabled={isTesting || !apiKey.trim()}
                >
                  <TestTube className="w-4 h-4 mr-2" />
                  {isTesting ? "Testing..." : "Test API Key"}
                </Button>
                
                <Button 
                  onClick={handleSave} 
                  disabled={isSaving}
                >
                  <Save className="w-4 h-4 mr-2" />
                  {isSaving ? "Saving..." : "Save Settings"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Audio Cache Management */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Audio Cache Management
              </CardTitle>
              <CardDescription>
                OpenAI audio responses are cached locally to reduce API costs and improve performance
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {cacheStats && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">{cacheStats.entryCount}</div>
                    <div className="text-sm text-gray-600">Cached Files</div>
                  </div>
                  
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">{formatBytes(cacheStats.totalSize)}</div>
                    <div className="text-sm text-gray-600">Used Space</div>
                  </div>
                  
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <div className="text-2xl font-bold text-purple-600">{formatBytes(cacheStats.maxSize)}</div>
                    <div className="text-sm text-gray-600">Max Space</div>
                  </div>
                  
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <div className="text-2xl font-bold text-orange-600">{cacheStats.utilizationPercent.toFixed(1)}%</div>
                    <div className="text-sm text-gray-600">Utilization</div>
                  </div>
                </div>
              )}
              
              <div className="flex items-center justify-between">
                <div className="text-sm text-gray-600">
                  <p>Cache helps reduce OpenAI API costs by storing previously generated audio.</p>
                  <p>Files are automatically removed when storage is needed (LRU algorithm).</p>
                </div>
                
                <Button 
                  onClick={handleClearCache} 
                  variant="outline" 
                  size="sm"
                  disabled={!cacheStats || cacheStats.entryCount === 0}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Clear Cache
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* OpenAI Voice Settings */}
          <Card>
            <CardHeader>
              <CardTitle>OpenAI Voice Settings</CardTitle>
              <CardDescription>
                Configure OpenAI Text-to-Speech voice parameters
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="openai-model">Model</Label>
                    <select
                      id="openai-model"
                      value={settings.voice.openai.model}
                      onChange={(e) => setSettings({
                        ...settings,
                        voice: {
                          ...settings.voice,
                          openai: {
                            ...settings.voice.openai,
                            model: e.target.value as 'tts-1' | 'gpt-4o-mini-tts'
                          }
                        }
                      })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="gpt-4o-mini-tts">gpt-4o-mini-tts</option>
                      <option value="tts-1">tts-1</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="openai-voice">Voice</Label>
                    <select
                      id="openai-voice"
                      value={settings.voice.openai.voice}
                      onChange={(e) => setSettings({
                        ...settings,
                        voice: {
                          ...settings.voice,
                          openai: {
                            ...settings.voice.openai,
                            voice: e.target.value as 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer'
                          }
                        }
                      })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="alloy">Alloy</option>
                      <option value="echo">Echo</option>
                      <option value="fable">Fable</option>
                      <option value="onyx">Onyx</option>
                      <option value="nova">Nova</option>
                      <option value="shimmer">Shimmer</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="openai-speed">
                      Speed: {settings.voice.openai.speed}x
                    </Label>
                    <input
                      id="openai-speed"
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.05"
                      value={settings.voice.openai.speed}
                      onChange={(e) => setSettings({
                        ...settings,
                        voice: {
                          ...settings.voice,
                          openai: {
                            ...settings.voice.openai,
                            speed: parseFloat(e.target.value)
                          }
                        }
                      })}
                      className="w-full"
                    />
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>0.5x</span>
                      <span>2.0x</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Browser Speech Settings */}
          <Card>
            <CardHeader>
              <CardTitle>Browser Speech Settings</CardTitle>
              <CardDescription>
                Configure browser&apos;s built-in speech synthesis
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="speech-rate">
                    Rate: {settings.voice.speechSynthesis.rate}x
                  </Label>
                  <input
                    id="speech-rate"
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.1"
                    value={settings.voice.speechSynthesis.rate}
                    onChange={(e) => setSettings({
                      ...settings,
                      voice: {
                        ...settings.voice,
                        speechSynthesis: {
                          ...settings.voice.speechSynthesis,
                          rate: parseFloat(e.target.value)
                        }
                      }
                    })}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>0.5x</span>
                    <span>2.0x</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="speech-pitch">
                    Pitch: {settings.voice.speechSynthesis.pitch}
                  </Label>
                  <input
                    id="speech-pitch"
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                    value={settings.voice.speechSynthesis.pitch}
                    onChange={(e) => setSettings({
                      ...settings,
                      voice: {
                        ...settings.voice,
                        speechSynthesis: {
                          ...settings.voice.speechSynthesis,
                          pitch: parseFloat(e.target.value)
                        }
                      }
                    })}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>0</span>
                    <span>2</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="speech-volume">
                    Volume: {Math.round(settings.voice.speechSynthesis.volume * 100)}%
                  </Label>
                  <input
                    id="speech-volume"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={settings.voice.speechSynthesis.volume}
                    onChange={(e) => setSettings({
                      ...settings,
                      voice: {
                        ...settings.voice,
                        speechSynthesis: {
                          ...settings.voice.speechSynthesis,
                          volume: parseFloat(e.target.value)
                        }
                      }
                    })}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>0%</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
