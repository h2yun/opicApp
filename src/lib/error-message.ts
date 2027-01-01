import { ApiError } from './api'

export const errorMessage = (e: unknown, fallback = '문제가 생겼습니다. 다시 시도해 주세요.') =>
  e instanceof ApiError ? e.message : fallback
