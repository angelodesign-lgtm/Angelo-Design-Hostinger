// Coleção portfolio_items: fotos de trabalhos realizados pela gráfica, exibidas
// na seção "Portfólio" da home e gerenciadas em /painel/portfolio. Leitura
// pública só dos itens ativos (admin enxerga todos); create/update/delete
// restritos ao admin.
migrate(
  (app) => {
    const items = new Collection({
      name: 'portfolio_items',
      type: 'base',
      listRule: "active = true || @request.auth.role = 'admin'",
      viewRule: "active = true || @request.auth.role = 'admin'",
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
          thumbs: ['400x300', '800x600', '1600x1200'],
        },
        { name: 'title', type: 'text', max: 120 },
        { name: 'description', type: 'text', max: 1000 },
        { name: 'category', type: 'text', max: 80 },
        { name: 'sort', type: 'number', onlyInt: true },
        { name: 'active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_portfolio_items_sort ON portfolio_items (sort)'],
    })
    app.save(items)
  },
  (app) => {
    const items = app.findCollectionByNameOrId('portfolio_items')
    app.delete(items)
  },
)
