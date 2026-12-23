/**
 * Hand a file to the user. On iPhone this opens the share sheet (Save to Files, Mail, …);
 * elsewhere it downloads the file.
 */
export async function shareOrDownload(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const file = new File([blob], filename, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // user closed the sheet
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
