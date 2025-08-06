interface CacheEntry {
  audioData: string // base64 encoded audio
  timestamp: number
  size: number // approximate size in bytes
  accessCount: number
  lastAccessed: number
}

interface CacheMetadata {
  totalSize: number
  entries: Record<string, Omit<CacheEntry, 'audioData'>>
}

export class AudioCache {
  private static readonly CACHE_KEY_PREFIX = 'audioCache_'
  private static readonly METADATA_KEY = 'audioCacheMetadata'
  private static readonly MAX_CACHE_SIZE = 4 * 1024 * 1024 // 4MB to leave room for other localStorage data
  private static readonly CLEANUP_THRESHOLD = 0.8 // Start cleanup when 80% full

  private static getMetadata(): CacheMetadata {
    try {
      const stored = localStorage.getItem(this.METADATA_KEY)
      if (!stored) {
        return { totalSize: 0, entries: {} }
      }
      return JSON.parse(stored)
    } catch (error) {
      console.warn('Failed to load cache metadata:', error)
      return { totalSize: 0, entries: {} }
    }
  }

  private static saveMetadata(metadata: CacheMetadata): void {
    try {
      localStorage.setItem(this.METADATA_KEY, JSON.stringify(metadata))
    } catch (error) {
      console.warn('Failed to save cache metadata:', error)
    }
  }

  private static generateCacheKey(text: string, config: {
    model: string
    voice: string
    speed: number
  }): string {
    // Create a simple hash of the text and config
    const content = `${text}|${config.model}|${config.voice}|${config.speed}`
    let hash = 0
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32-bit integer
    }
    return `${this.CACHE_KEY_PREFIX}${Math.abs(hash).toString(36)}`
  }

  private static estimateSize(audioData: string): number {
    // Base64 encoded data is roughly 4/3 the size of the original
    // Plus some overhead for the JSON structure
    return Math.ceil(audioData.length * 0.75) + 100
  }

  private static cleanupCache(targetSize: number): void {
    const metadata = this.getMetadata()
    const entries = Object.entries(metadata.entries)

    // Sort by LRU (least recently used first)
    entries.sort((a, b) => {
      const [, entryA] = a
      const [, entryB] = b
      
      // First sort by access count (ascending), then by last accessed (ascending)
      if (entryA.accessCount !== entryB.accessCount) {
        return entryA.accessCount - entryB.accessCount
      }
      return entryA.lastAccessed - entryB.lastAccessed
    })

    let currentSize = metadata.totalSize
    const keysToRemove: string[] = []

    // Remove entries until we're under the target size
    for (const [cacheKey, entry] of entries) {
      if (currentSize <= targetSize) break
      
      keysToRemove.push(cacheKey)
      currentSize -= entry.size
      delete metadata.entries[cacheKey]
    }

    // Remove from localStorage
    keysToRemove.forEach(key => {
      try {
        localStorage.removeItem(key)
        console.log(`🗑️ Removed cached audio: ${key}`)
      } catch (error) {
        console.warn(`Failed to remove cache entry ${key}:`, error)
      }
    })

    metadata.totalSize = currentSize
    this.saveMetadata(metadata)

    if (keysToRemove.length > 0) {
      console.log(`🧹 Cache cleanup: removed ${keysToRemove.length} entries, freed ${(metadata.totalSize - currentSize) / 1024}KB`)
    }
  }

  static async get(text: string, config: {
    model: string
    voice: string
    speed: number
  }): Promise<Blob | null> {
    const cacheKey = this.generateCacheKey(text, config)
    
    try {
      const stored = localStorage.getItem(cacheKey)
      if (!stored) {
        console.log(`🔍 Cache miss for audio: ${text.substring(0, 50)}...`)
        return null
      }

      const entry: CacheEntry = JSON.parse(stored)
      
      // Update access statistics
      const metadata = this.getMetadata()
      if (metadata.entries[cacheKey]) {
        metadata.entries[cacheKey].accessCount++
        metadata.entries[cacheKey].lastAccessed = Date.now()
        this.saveMetadata(metadata)
      }

      // Convert base64 back to blob
      const binaryString = atob(entry.audioData)
      const bytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
      }
      
      console.log(`✅ Cache hit for audio: ${text.substring(0, 50)}... (accessed ${metadata.entries[cacheKey]?.accessCount || 0} times)`)
      return new Blob([bytes], { type: 'audio/mpeg' })
    } catch (error) {
      console.warn(`Failed to retrieve cached audio for ${cacheKey}:`, error)
      return null
    }
  }

  static async set(text: string, config: {
    model: string
    voice: string
    speed: number
  }, audioBlob: Blob): Promise<void> {
    const cacheKey = this.generateCacheKey(text, config)
    
    try {
      // Convert blob to base64
      const arrayBuffer = await audioBlob.arrayBuffer()
      const bytes = new Uint8Array(arrayBuffer)
      let binaryString = ''
      for (let i = 0; i < bytes.length; i++) {
        binaryString += String.fromCharCode(bytes[i])
      }
      const base64Data = btoa(binaryString)
      
      const entry: CacheEntry = {
        audioData: base64Data,
        timestamp: Date.now(),
        size: this.estimateSize(base64Data),
        accessCount: 1,
        lastAccessed: Date.now()
      }

      const metadata = this.getMetadata()
      
      // Check if we need cleanup before adding
      const newTotalSize = metadata.totalSize + entry.size
      if (newTotalSize > this.MAX_CACHE_SIZE) {
        console.log(`📦 Cache size would exceed limit (${newTotalSize / 1024}KB > ${this.MAX_CACHE_SIZE / 1024}KB), cleaning up...`)
        this.cleanupCache(this.MAX_CACHE_SIZE * this.CLEANUP_THRESHOLD)
      }

      // Try to store the entry
      localStorage.setItem(cacheKey, JSON.stringify(entry))
      
      // Update metadata
      const updatedMetadata = this.getMetadata()
      updatedMetadata.entries[cacheKey] = {
        timestamp: entry.timestamp,
        size: entry.size,
        accessCount: entry.accessCount,
        lastAccessed: entry.lastAccessed
      }
      updatedMetadata.totalSize += entry.size
      this.saveMetadata(updatedMetadata)

      console.log(`💾 Cached audio: ${text.substring(0, 50)}... (${(entry.size / 1024).toFixed(1)}KB, total cache: ${(updatedMetadata.totalSize / 1024).toFixed(1)}KB)`)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        console.warn('localStorage quota exceeded, attempting aggressive cleanup...')
        this.cleanupCache(this.MAX_CACHE_SIZE * 0.5) // More aggressive cleanup
        
        // Try one more time
        try {
          const entry: CacheEntry = {
            audioData: btoa(String.fromCharCode(...new Uint8Array(await audioBlob.arrayBuffer()))),
            timestamp: Date.now(),
            size: this.estimateSize(btoa(String.fromCharCode(...new Uint8Array(await audioBlob.arrayBuffer())))),
            accessCount: 1,
            lastAccessed: Date.now()
          }
          localStorage.setItem(cacheKey, JSON.stringify(entry))
          console.log(`💾 Cached audio after cleanup: ${text.substring(0, 50)}...`)
        } catch (retryError) {
          console.warn('Failed to cache audio even after cleanup:', retryError)
        }
      } else {
        console.warn(`Failed to cache audio for ${cacheKey}:`, error)
      }
    }
  }

  static getCacheStats(): {
    totalSize: number
    entryCount: number
    maxSize: number
    utilizationPercent: number
  } {
    const metadata = this.getMetadata()
    return {
      totalSize: metadata.totalSize,
      entryCount: Object.keys(metadata.entries).length,
      maxSize: this.MAX_CACHE_SIZE,
      utilizationPercent: (metadata.totalSize / this.MAX_CACHE_SIZE) * 100
    }
  }

  static clearCache(): void {
    const metadata = this.getMetadata()
    
    // Remove all cache entries
    Object.keys(metadata.entries).forEach(cacheKey => {
      try {
        localStorage.removeItem(cacheKey)
      } catch (error) {
        console.warn(`Failed to remove cache entry ${cacheKey}:`, error)
      }
    })

    // Clear metadata
    localStorage.removeItem(this.METADATA_KEY)
    
    console.log(`🗑️ Cleared audio cache (${Object.keys(metadata.entries).length} entries, ${(metadata.totalSize / 1024).toFixed(1)}KB)`)
  }
}
