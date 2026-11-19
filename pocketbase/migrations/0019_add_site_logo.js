// Logomarca do site: campo file na coleção de configurações da loja.
// Upload pela aba Configurações do painel; exibida publicamente no topo do
// site e no login (a leitura do arquivo é pública por padrão no PocketBase).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    if (!col.fields.getByName('site_logo')) {
      col.fields.add(
        new FileField({
          name: 'site_logo',
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
          thumbs: ['300x0'],
        }),
      )
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    const field = col.fields.getByName('site_logo')
    if (field) {
      col.fields.removeByName('site_logo')
      app.save(col)
    }
  },
)
