// Cadastro de produtos aprimorado:
// 1. `unlimited_stock`: marcado no painel, o produto sai do controle de baixo
//    estoque e pode ser vendido sem limite (serviços e impressão sob demanda).
// 2. `variant_options`: tipos de variação personalizados por produto (ex.:
//    Quantidade, Acabamento, Tamanho, Material, Cor) com suas opções — a loja
//    passa a exibir essas escolhas junto da variação selecionada.
migrate(
  (app) => {
    const products = app.findCollectionByNameOrId('products')

    if (!products.fields.getByName('unlimited_stock')) {
      products.fields.add(new BoolField({ name: 'unlimited_stock' }))
    }

    if (!products.fields.getByName('variant_options')) {
      products.fields.add(new JSONField({ name: 'variant_options', maxSize: 2000000 }))
    }

    app.save(products)
  },
  (app) => {
    try {
      const products = app.findCollectionByNameOrId('products')
      const fields = ['unlimited_stock', 'variant_options']
      for (let i = 0; i < fields.length; i++) {
        try {
          products.fields.removeByName(fields[i])
        } catch (_) {}
      }
      app.save(products)
    } catch (_) {}
  },
)
