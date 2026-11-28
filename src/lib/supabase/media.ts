import { supabase } from '@/lib/supabase/client'

const mediaBucket = supabase.storage.from('angelo-assets')

export function mediaFileUrl(image: string | null | undefined, folder: string, recordId: string): string {
  const value = String(image ?? '').trim()
  if (!value) return ''
  if (value.startsWith('http://') || value.startsWith('https://')) return value
  const path = value.includes('/') ? value : `${folder}/${recordId}/${value}`
  return mediaBucket.getPublicUrl(path).data.publicUrl
}

export async function uploadMediaFile(folder: string, recordId: string, file: File): Promise<string> {
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const path = `${folder}/${recordId}/${crypto.randomUUID()}.${extension}`
  const { error } = await mediaBucket.upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type || 'image/jpeg',
    upsert: false,
  })
  if (error) throw new Error(error.message)
  return path
}

export async function removeMediaFile(image: string | null | undefined): Promise<void> {
  const path = String(image ?? '').trim()
  if (!path || path.startsWith('http://') || path.startsWith('https://')) return
  const { error } = await mediaBucket.remove([path])
  if (error) throw new Error(error.message)
}
