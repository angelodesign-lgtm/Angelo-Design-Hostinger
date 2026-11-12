// Coleção hero_slides: imagens do carrossel do hero da página inicial,
// gerenciadas no painel admin. Leitura pública (a home lista os slides
// ativos); create/update/delete restritos ao admin.
migrate(
  (app) => {
    const slides = new Collection({
      name: 'hero_slides',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        {
          name: 'image',
          type: 'file',
          required: true,
          maxSelect: 1,
          maxSize: 10485760,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
          thumbs: ['400x300', '800x600', '1600x900'],
        },
        { name: 'title', type: 'text', max: 120 },
        { name: 'subtitle', type: 'text', max: 200 },
        { name: 'sort', type: 'number', onlyInt: true },
        { name: 'active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_hero_slides_sort ON hero_slides (sort)'],
    })
    app.save(slides)
  },
  (app) => {
    const slides = app.findCollectionByNameOrId('hero_slides')
    app.delete(slides)
  },
)
