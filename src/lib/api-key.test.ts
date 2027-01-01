import { beforeEach, expect, it } from 'vitest'
import { getApiKey, setApiKey } from './api-key'

beforeEach(() => localStorage.clear())

it('키를 다듬어 저장하고 지운다', () => {
  expect(getApiKey()).toBeNull()
  setApiKey('  AIza-key_1 \n')
  expect(getApiKey()).toBe('AIza-key_1')
  setApiKey('')
  expect(getApiKey()).toBeNull()
})

it('키로 쓸 수 없는 글자는 저장하지 않는다', () => {
  setApiKey('good')
  for (const bad of ['한글키', 'two words']) expect(() => setApiKey(bad)).toThrow()
  expect(getApiKey()).toBe('good')
})
