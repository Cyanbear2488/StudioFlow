import { expect,it } from 'vitest'
import { join } from 'node:path'
import { ElevenLabsClient } from '../../src/main/production/voice'
import { cleanSpeech, suggestTone } from '../../src/shared/emotions'
import { toSrt } from '../../src/main/production/timeline'
import { tempDir } from './helpers'
it('conserve les crochets ordinaires et propose des indications sans doublon',()=>{
  expect(cleanSpeech('[whispers] Nous [deux] !')).toBe('Nous [deux] !')
  expect(suggestTone('[sighs] Verdict ?',0)).toBe('[sighs] Verdict ?')
  expect(suggestTone('Un secret.',1)).toBe('[whispers] Un secret.')
})
it.each([true,false])('v3 avec alignement balisé ou nettoyé %s',async raw=>{
 const tmp=tempDir()
 try{
  const sentences=['[whispers] Bonjour.','[laughs] Qui est là ?']
  const client=new ElevenLabsClient(()=> 'test-local',async (_,init)=>{
    const payload=JSON.parse(String(init?.body))
    expect(payload.model_id).toBe('eleven_v3')
    expect(payload.text).toBe(sentences.join(' '))
    const characters=Array.from((raw?sentences:sentences.map(cleanSpeech)).join(' '))
    return Response.json({audio_base64:'AQID',alignment:{characters,character_start_times_seconds:characters.map((_,i)=>i/10),character_end_times_seconds:characters.map((_,i)=>(i+1)/10)}})
  })
  const r=await client.synthesize({sentences,voiceId:'test',modelId:null,language:'fr',outFile:join(tmp.dir,'test.mp3'),signal:new AbortController().signal})
  expect(toSrt(r.timeline)).not.toContain('whispers')
  expect(r.timeline.segments[1]?.text).toBe('Qui est là ?')
  expect(r.characters).toBe(sentences.join(' ').length)
 } finally {tmp.cleanup()}
})
