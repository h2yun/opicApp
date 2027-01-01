import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

const KeepAwake = registerPlugin<{ set(options: { on: boolean }): Promise<void> }>('KeepAwake')

/** 듣거나 녹음하는 동안 화면이 꺼지지 않게 한다. */
export function keepAwake(on: boolean): void {
  if (Capacitor.isNativePlatform()) void KeepAwake.set({ on }).catch(() => {})
}

/** 안드로이드에서는 공유 화면을 열고, 브라우저에서는 내려받는다. */
export async function shareFile(name: string, text: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: name, files: [uri] }).catch((e: Error) => {
      if (!/cancel/i.test(e.message)) throw e
    })
    return
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
