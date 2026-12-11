import { toast } from './toast'
import { getLang, translate } from './i18n'

export function reportWriteError(context: string, err: unknown): void {
  console.error(`[write] ${context} failed:`, err)
  toast.error(translate(getLang(), 'common.saveFailed'), { id: `write:${context}` })
}

export function catchWrite(context: string): (err: unknown) => void {
  return (err) => reportWriteError(context, err)
}
