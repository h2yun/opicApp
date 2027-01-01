import base from '@/content/content.json'
import type { Content } from './schema'

/** 앱에 담긴 기본 대본. 사용자가 고친 내용은 db.ts의 loadContent가 덧씌운다. */
export const baseContent = base as Content
