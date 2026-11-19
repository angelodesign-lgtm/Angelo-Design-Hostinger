// Correção do bug de cadastro de produtos: a collection `products` ainda tinha
// `category` como select com valores fixos (da v0.0.1). Com a v0.0.29, as
// categorias passaram a ser dinâmicas (collection product_categories), então
// escolher uma categoria nova no painel fazia o PocketBase rejeitar o create
// com 400 ("Failed to create record"). O campo vira texto livre, validado no
// painel (o formulário só oferece categorias ativas da collection).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('products')
    const field = col.fields.getByName('category')
    if (!field) throw new Error('campo category não encontrado em products')

    // select -> text não é suportado in-place: remove e recria como text.
    col.fields.removeByName('category')
    col.fields.add(new TextField({ name: 'category' }))
    app.save(col)

    // Marca como indexado novamente (o índice antigo cai junto com o campo).
    try {
      col.addIndex('idx_products_category', false, 'category', '')
      app.save(col)
    } catch (_) {
      // índice já existe
    }
  },
  (app) => {
    // down: não é possível restaurar os valores antigos do select sem saber
    // quais categorias existem; recria como text mesmo assim para não perder dado.
    const col = app.findCollectionByNameOrId('products')
    const field = col.fields.getByName('category')
    if (field && field.type !== 'text') {
      col.fields.removeByName('category')
      col.fields.add(new TextField({ name: 'category' }))
      app.save(col)
    }
  },
)
