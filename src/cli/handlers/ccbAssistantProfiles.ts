import {
  buildAssistantProfilesManifest,
  deleteAssistantProfile,
  getAssistantProfile,
  saveAssistantProfile,
} from '../../services/acp/assistantProfiles.js'
import { enableConfigs } from '../../utils/config.js'
import { gracefulShutdown } from '../../utils/gracefulShutdown.js'

type AssistantProfilesOptions = {
  id?: string
  delete?: boolean
  saveJson?: string
}

export async function ccbAssistantProfilesHandler(
  options: AssistantProfilesOptions = {},
): Promise<void> {
  enableConfigs()

  if (options.delete) {
    if (!options.id) {
      process.stderr.write('--id is required with --delete\n')
      process.exitCode = 1
      return
    }
    deleteAssistantProfile(options.id)
    process.stdout.write(
      JSON.stringify({ deleted: options.id }, null, 2) + '\n',
    )
    await gracefulShutdown(0)
    return
  }

  if (options.saveJson) {
    const profile = saveAssistantProfile(JSON.parse(options.saveJson))
    process.stdout.write(JSON.stringify(profile, null, 2) + '\n')
    await gracefulShutdown(0)
    return
  }

  if (options.id) {
    const profile = getAssistantProfile(options.id)
    if (!profile) {
      process.stderr.write(`No assistant profile named "${options.id}"\n`)
      process.exitCode = 1
      return
    }
    process.stdout.write(JSON.stringify(profile, null, 2) + '\n')
    await gracefulShutdown(0)
    return
  }

  process.stdout.write(
    JSON.stringify(buildAssistantProfilesManifest(), null, 2) + '\n',
  )
  await gracefulShutdown(0)
}
