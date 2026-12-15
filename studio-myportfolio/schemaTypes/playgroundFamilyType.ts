import {defineField, defineType} from 'sanity'

export default defineType({
  name: 'playgroundFamily',
  title: 'Familias de Playground',
  type: 'document',
  fields: [
    defineField({name: 'title', title: 'Nombre', type: 'string', validation: (Rule) => Rule.required()}),
  ],
})
