import {defineField, defineType} from 'sanity'

const translatedFields = (type: 'string' | 'text') => [
  defineField({name: 'es', title: 'Español', type, validation: (Rule) => Rule.required()}),
  defineField({name: 'en', title: 'English', type, validation: (Rule) => Rule.required()}),
]

export default defineType({
  name: 'playground',
  title: 'Playground',
  type: 'document',
  fields: [
    defineField({name: 'title', title: 'Título', type: 'object', fields: translatedFields('string'), validation: (Rule) => Rule.required()}),
    defineField({name: 'description', title: 'Descripción', type: 'object', fields: translatedFields('text'), validation: (Rule) => Rule.required()}),
    defineField({
      name: 'image', title: 'Imagen / portada del vídeo', type: 'image', options: {hotspot: true},
      fields: [defineField({name: 'alt', title: 'Texto alternativo', type: 'object', fields: translatedFields('string')})],
    }),
    defineField({name: 'video', title: 'Vídeo', type: 'file', options: {accept: 'video/mp4,video/webm'}}),
    defineField({
      name: 'link', title: 'Enlace', type: 'url',
      description: 'URL opcional (por ejemplo, la página del componente en Uiverse).',
    }),
    defineField({name: 'html', title: 'HTML', type: 'text', rows: 12}),
    defineField({name: 'css', title: 'CSS', type: 'text', rows: 12}),
    defineField({name: 'javascript', title: 'JavaScript', type: 'text', rows: 12}),
    defineField({
      name: 'family', title: 'Familia de variantes', type: 'reference',
      description: 'Asigna la misma familia a los componentes que sean variantes entre sí.',
      to: [{type: 'playgroundFamily'}],
    }),
  ],
  preview: {select: {title: 'title.es', subtitle: 'family.title', media: 'image'}},
})
