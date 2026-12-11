import { BrowserWindow, dialog } from 'electron'
import { z } from 'zod'
import { SkillImportSchema } from '@shared/skills'
import { AppError } from '@shared/result'
import type { AppContext } from '../app/context'
import { log } from '../log/logger'
import type { SkillRegistry } from '../skills/registry'
import type { Handle } from './handlers'

const skillId = z.string().regex(/^[a-z0-9-]{1,60}@[0-9a-f]{12}$/)

export function registerSkillIpc(ctx: AppContext, handle: Handle, registry: () => SkillRegistry): void {
  handle('app:chooseFile', z.object({ kind: z.literal('zip') }), async (_i, event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = { title: 'Choisir une archive de Skill', filters: [{ name: 'Archive ZIP', extensions: ['zip'] }], properties: ['openFile'] as Array<'openFile'> }
    const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  handle('skills:list', null, () => registry().list())
  handle('skills:import', SkillImportSchema, async (input) => {
    ctx.requireWorkspace()
    const skill = await registry().import(input)
    log('info', `Skill importé et inspecté : ${skill.id} (${skill.manifest.source})`)
    return skill
  })
  handle('skills:setDefault', z.object({ id: skillId }), async ({ id }) => {
    const r = registry()
    if ((await r.get(id)).state === 'blocked')
      throw new AppError({ code: 'skill.blocked', message: 'Une version bloquée ne peut pas devenir la version par défaut.', kept: 'La version par défaut actuelle est conservée.', action: 'Débloque d’abord cette version.' })
    r.setDefault(id)
    return r.list()
  })
  handle('skills:setBlocked', z.object({ id: skillId, blocked: z.boolean() }), ({ id, blocked }) => {
    registry().setBlocked(id, blocked)
    return registry().list()
  })
}
