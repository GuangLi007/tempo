import { CapacitorHttp } from '@capacitor/core'
import { isAndroidShell } from './platform'

export interface HttpRequestOptions {
  url: string
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
}

export interface HttpResponseData {
  status: number
  headers: Record<string, string>
  text: string
}

export class HttpError extends Error {
  status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

function normalizeHeaders(
  headers: Record<string, string | string[] | undefined> | undefined,
): Record<string, string> {
  const result: Record<string, string> = {}
  if (!headers) return result
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue
    result[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value
  }
  return result
}

function asText(data: unknown): string {
  if (typeof data === 'string') return data
  if (data === null || data === undefined) return ''
  if (typeof data === 'object') {
    try {
      return JSON.stringify(data)
    } catch {
      return String(data)
    }
  }
  return String(data)
}

async function requestWithFetch(
  options: HttpRequestOptions,
): Promise<HttpResponseData> {
  const controller = new AbortController()
  const timeout = window.setTimeout(
    () => controller.abort(),
    Math.min(options.timeoutMs ?? 60000, 120000),
  )
  try {
    const response = await fetch(options.url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
      redirect: 'follow',
      cache: 'no-store',
    })
    const text = await response.text()
    return {
      status: response.status,
      headers: normalizeHeaders(
        Object.fromEntries(response.headers.entries()) as Record<string, string>,
      ),
      text,
    }
  } finally {
    window.clearTimeout(timeout)
  }
}

/**
 * Native shells cannot always use browser fetch for third-party services:
 * Android WebView enforces CORS/method restrictions, and Electron uses a
 * custom secure scheme. Route through the native bridge where available.
 */
export async function platformHttpRequest(
  options: HttpRequestOptions,
): Promise<HttpResponseData> {
  if (typeof window !== 'undefined' && window.tempoDesktop?.httpRequest) {
    return window.tempoDesktop.httpRequest(options)
  }

  if (isAndroidShell) {
    try {
      const response = await CapacitorHttp.request({
        url: options.url,
        method: options.method ?? 'GET',
        headers: options.headers,
        data: options.body,
        responseType: 'text',
        connectTimeout: options.timeoutMs ?? 30000,
        readTimeout: options.timeoutMs ?? 60000,
      })
      return {
        status: response.status,
        headers: normalizeHeaders(response.headers),
        text: asText(response.data),
      }
    } catch (error) {
      throw new HttpError(
        error instanceof Error ? error.message : '原生网络请求失败',
      )
    }
  }

  try {
    return await requestWithFetch(options)
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new HttpError('请求超时，请检查网络后重试')
    }
    if (error instanceof TypeError) {
      throw new HttpError('网络不可用或服务端不允许跨域请求')
    }
    throw error
  }
}
