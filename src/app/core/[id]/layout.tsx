import type { ReactNode } from 'react'
import { baseContent } from '@/lib/base-content'

export const dynamicParams = false
export const generateStaticParams = () => baseContent.stories.map(({ id }) => ({ id }))

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
