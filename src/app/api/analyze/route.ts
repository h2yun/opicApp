import { z } from 'zod'
import { analyzeLine, getClient } from '@/lib/server/gemini'
import { protectedRoute, readJson } from '@/lib/server/http'

const body = z.object({ sentence: z.string().trim().min(1).max(600), question: z.string().trim().min(1).max(600) })

export const maxDuration = 60
export const POST = protectedRoute(async (req) => Response.json(await analyzeLine(getClient(), await readJson(req, body))))
