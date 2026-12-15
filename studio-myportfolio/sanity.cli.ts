import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: 'oq1tmoti',
    dataset: 'production'
  },
  deployment: {
    appId: 'w7w7vdrtuoz1crp84qjj3y4u',
    /**
     * Enable auto-updates for studios.
     * Learn more at https://www.sanity.io/docs/studio/latest-version-of-sanity#k47faf43faf56
     */
    autoUpdates: true,
  }
})
