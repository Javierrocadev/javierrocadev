import {createReadStream} from 'node:fs'
import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createClient} from '@sanity/client'

const cliConfig = JSON.parse(readFileSync(join(homedir(), '.config', 'sanity', 'config.json'), 'utf8'))

const client = createClient({
  projectId: 'oq1tmoti',
  dataset: 'production',
  apiVersion: '2024-01-01',
  useCdn: false,
  token: cliConfig.authToken,
})

// Comprobación previa: ¿puedo escribir? (crea y borra un doc de prueba)
await client.create({_id: 'tmp-write-check', _type: 'playground'})
await client.delete('tmp-write-check')
console.log('escritura OK')

const imagesDir = 'C:/Users/javie/Documents/Mis proyectos/javierrocadev/public/images'

// Mismos datos que el array `technologies` de Carrousel.astro
const components = [
  {n: 1, url: 'https://uiverse.io/Javierrocadev/angry-puma-14'},
  {n: 2, url: 'https://uiverse.io/Javierrocadev/funny-cobra-5'},
  {n: 3, url: 'https://uiverse.io/Javierrocadev/chatty-stingray-29'},
  {n: 4, url: 'https://uiverse.io/Javierrocadev/red-stingray-37'},
  {n: 5, url: 'https://uiverse.io/Javierrocadev/soft-tiger-98'},
  {n: 6, url: 'https://uiverse.io/Javierrocadev/popular-earwig-75'},
  {n: 7, url: 'https://uiverse.io/Javierrocadev/bright-turkey-65'},
  {n: 8, url: 'https://uiverse.io/profile/Javierrocadev'},
  {n: 9, url: 'https://uiverse.io/Javierrocadev/terrible-stingray-70'},
  {n: 10, url: 'https://uiverse.io/Javierrocadev/hard-cheetah-69'},
  {n: 11, url: 'https://uiverse.io/profile/Javierrocadev'},
]

for (const {n, url} of components) {
  const id = `playground-uiverse-comp${n}`
  if (await client.getDocument(id)) {
    console.log('skip (ya existe)', id)
    continue
  }

  const asset = await client.assets.upload('image', createReadStream(`${imagesDir}/Comp${n}.gif`), {
    filename: `Comp${n}.gif`,
    contentType: 'image/gif',
  })

  const slug = url.split('/').pop()
  const title = slug === 'Javierrocadev' ? `Componente Uiverse ${n}` : slug

  await client.create({
    _id: id,
    _type: 'playground',
    title: {es: title, en: title},
    description: {
      es: 'Componente de UI de código abierto publicado en Uiverse.io.',
      en: 'Open-source UI component published on Uiverse.io.',
    },
    link: url,
    image: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}},
  })
  console.log('creado', id, '->', title)
}
