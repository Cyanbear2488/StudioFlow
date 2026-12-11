export const emotions = {
  whispers: 'Chuchotement', excited: 'Enthousiasme', curious: 'Curiosité',
  sighs: 'Soupir', laughs: 'Rire', crying: 'Pleurs', shouts: 'Cri', mischievously: 'Malice'
}
export const cleanSpeech = (text: string) => text.replace(/\[([a-z]+)\]/gi, (tag, id: string) =>
  Object.hasOwn(emotions, id.toLowerCase()) ? '' : tag).replace(/ {2,}/g, ' ').trim()
export const expressive = (lines: string[]) => lines.some(line => /\[([a-z]+)\]/gi.test(line) && cleanSpeech(line) !== line.trim())
export function suggestTone(text: string, index: number) {
  if (expressive([text])) return text
  const tag = /\?$/.test(text) ? 'curious' : /!$/.test(text) ? 'excited' :
    /secret|silence|murmur|chuchot|nuit/i.test(text) ? 'whispers' :
    /hélas|malheureusement|épuisé/i.test(text) ? 'sighs' : index === 0 ? 'curious' : ''
  return tag ? '[' + tag + '] ' + text : text
}
