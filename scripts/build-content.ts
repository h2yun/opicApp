import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { contentSchema, type Content, type Group, type Part } from '../src/lib/schema.ts'

const GROUPS: [RegExp, Group][] = [
  [/^선택주제/, 'selected'],
  [/^돌발주제/, 'surprise'],
  [/^11~13번/, 'roleplay'],
  [/^14~15번/, 'advanced'],
  [/^1번/, 'intro'],
]

const field = (block: string, name: string) =>
  block.match(new RegExp(`^\\*\\*${name}:\\*\\* (.+)$`, 'm'))?.[1].trim()

export function parseScripts(markdown: string): Content {
  const content: Content = { stories: [], topics: [], questions: [] }
  const cores = new Map<string, { storyId: string; index: number }>()
  // 번호는 앱의 기록과 고친 대본이 가리키는 값이라 겹치면 안 된다.
  const used = new Set<string>()
  const claim = (label: string) => {
    if (used.has(label)) throw new Error(`번호가 겹칩니다: ${label}`)
    used.add(label)
  }

  for (const section of markdown.split(/^# /m).slice(1)) {
    const heading = section.split('\n', 1)[0]

    if (heading.startsWith('핵심 이야기')) {
      for (const block of section.split(/^## /m).slice(1)) {
        const head = block.match(/^이야기 (\d+)\. (.+)/)
        if (!head) throw new Error(`이야기 제목을 읽을 수 없습니다: ${block.split('\n', 1)[0]}`)
        claim(`이야기 ${head[1]}`)
        const numbered = [...block.matchAll(/^(\d+)\. (.+)$/gm)].map((m) => [Number(m[1]), m[2].trim()] as const)
        const sentences = numbered.toSorted((a, b) => a[0] - b[0]).map((n) => n[1])
        if (numbered.map((n) => n[0]).sort((a, b) => a - b).some((n, i) => n !== i + 1))
          throw new Error(`이야기 ${head[1]}: 문장 번호는 1부터 빠짐없이 하나씩 있어야 합니다`)
        sentences.forEach((en, index) => cores.set(en, { storyId: head[1], index }))
        content.stories.push({
          id: head[1],
          title: head[2].trim(),
          keywords: (field(block, '키워드') ?? '').split(',').map((k) => k.trim()).filter(Boolean),
          sentences,
        })
      }
      continue
    }

    const group = GROUPS.find(([re]) => re.test(heading))?.[1]
    if (!group) continue

    for (const topicBlock of section.split(/^## /m).slice(1)) {
      const topic = topicBlock.match(/^(\d{2})\. (.+)/)
      if (!topic) throw new Error(`주제 번호를 읽을 수 없습니다: ${topicBlock.split('\n', 1)[0]}`)
      const topicId = topic[1]
      claim(`주제 ${topicId}`)
      content.topics.push({ id: topicId, name: topic[2].trim(), group })

      for (const block of topicBlock.split(/^### /m).slice(1)) {
        const head = block.match(/^Q(\d+)\. (.+?) (★+)\s*$/m)
        if (!head) throw new Error(`${topicId}: 질문 제목을 읽을 수 없습니다: ${block.split('\n', 1)[0]}`)
        const id = `${topicId}-${head[1]}`
        claim(`질문 ${id}`)
        const question = field(block, '질문')
        const skeleton = field(block, '뼈대')
        if (!question || !skeleton) throw new Error(`${id}: 질문이나 뼈대가 없습니다`)

        const answer = block.split('\n').slice(1).filter((l) => !/^\*\*(질문|뼈대):\*\*/.test(l)).join(' ')
        const parts = answer.split(/(\*\*.+?\*\*)/).map((s) => s.trim()).filter(Boolean).map((piece): Part => {
          if (!piece.startsWith('**')) return { type: 'text', en: piece.replace(/\s+/g, ' ') }
          const en = piece.slice(2, -2).trim()
          const core = cores.get(en)
          if (!core) throw new Error(`${id}: 핵심 이야기에 없는 굵은 문장입니다: ${en}`)
          return { type: 'core', ...core }
        })
        content.questions.push({
          id,
          topicId,
          kind: head[2],
          priority: head[3].length as 1 | 2 | 3,
          question,
          skeleton: skeleton.split('/').map((s) => s.trim()),
          parts,
        })
      }
    }
  }
  return contentSchema.parse(content)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const content = parseScripts(readFileSync('content/scripts.md', 'utf8'))
  mkdirSync('src/content', { recursive: true })
  writeFileSync('src/content/content.json', JSON.stringify(content, null, 2) + '\n')
  console.log(`주제 ${content.topics.length}개, 질문 ${content.questions.length}개, 이야기 ${content.stories.length}개`)
}
