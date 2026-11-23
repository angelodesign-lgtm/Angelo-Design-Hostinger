// Favicon do site: campo file na coleção de configurações da loja (mesmo
// padrão da site_logo). Aceita PNG/ICO/SVG/JPG; exibido na aba do navegador
// pelo serviço que atualiza a tag <link rel="icon"> no bootstrap do app.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    if (!col.fields.getByName('site_favicon')) {
      col.fields.add(
        new FileField({
          name: 'site_favicon',
          maxSelect: 1,
          maxSize: 2097152,
          mimeTypes: [
            'image/png',
            'image/x-icon',
            'image/vnd.microsoft.icon',
            'image/svg+xml',
            'image/jpeg',
          ],
        }),
      )
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    const field = col.fields.getByName('site_favicon')
    if (field) {
      col.fields.removeByName('site_favicon')
      app.save(col)
    }
  },
)
