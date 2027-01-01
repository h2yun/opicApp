'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { loadContent } from './db'

/** 읽는 동안에는 undefined다. */
export const useContent = () => useLiveQuery(loadContent)
