import type { DataApi } from './api'
import { DemoApi } from './demoApi'
import { SupabaseApi } from './supabaseApi'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Có cấu hình Supabase thì dùng Supabase, không thì chạy chế độ Demo */
export const api: DataApi = url && key ? new SupabaseApi(url, key) : new DemoApi()
export const isDemo = api.mode === 'demo'
export { DemoApi }
