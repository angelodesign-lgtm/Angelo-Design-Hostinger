// Coleção product_categories: categorias de produtos cadastradas no painel
// admin. Leitura pública só das ativas (a loja usa para os filtros); admin lê
// todas. create/update/delete restritos ao admin. Idempotente: se a coleção já
// existir, não faz nada.
migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('product_categories')
      return
    } catch (_) {}

    const categories = new Collection({
      name: 'product_categories',
      type: 'base',
      listRule: "active = true || @request.auth.role = 'admin'",
      viewRule: "active = true || @request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'name', type: 'text', required: true, min: 1, max: 80 },
        { name: 'active', type: 'bool' },
        { name: 'sort', type: 'number', onlyInt: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_product_categories_name ON product_categories (name)',
        'CREATE INDEX idx_product_categories_sort ON product_categories (sort)',
      ],
    })
    app.save(categories)
  },
  (app) => {
    try {
      const categories = app.findCollectionByNameOrId('product_categories')
      app.delete(categories)
    } catch (_) {}
  },
)
