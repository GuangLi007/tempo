import type { SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const cloudEnabled = Boolean(url && anonKey)

let client: SupabaseClient | null = null

if (cloudEnabled) {
  // Keep the cloud SDK out of the initial bundle for local-first installs.
  const { createClient } = await import('@supabase/supabase-js')
  client = createClient(url as string, anonKey as string, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
}

export const supabase = client

export function translateAuthError(message: string): string {
  const normalized = message.toLowerCase()
  if (normalized.includes('invalid login credentials')) return '邮箱或密码不正确'
  if (normalized.includes('email not confirmed')) return '请先前往邮箱完成验证'
  if (normalized.includes('already registered') || normalized.includes('already exists'))
    return '该邮箱已注册，请直接登录'
  if (normalized.includes('password should be at least'))
    return '密码至少需要 6 位字符'
  if (normalized.includes('rate limit')) return '操作过于频繁，请稍后再试'
  if (normalized.includes('network') || normalized.includes('fetch'))
    return '网络连接不可用，请检查网络后重试'
  return message
}
