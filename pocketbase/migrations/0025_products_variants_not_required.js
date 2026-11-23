/// <reference path="../pb_data/types.d.ts" />
// v0.0.90: o campo json `variants` (legado do sistema antigo de variações,
// removido na v0.0.70) segue required no schema — nenhum formulário atual o
// envia, e o PocketBase recusa PATCH/CREATE com "Failed to update record"
// quando ele chega vazio. Remove o required (mantém o campo e os dados:
// registros antigos continuam com o array; nada no código front lê variants).
// Idempotente.
migrate(
  (app) => {
    const products = app.findCollectionByNameOrId('products')
    const variants = products.fields.getByName('variants')
    if (variants && variants.required) {
      variants.required = false
      app.save(products)
    }
  },
  (app) => {
    const products = app.findCollectionByNameOrId('products')
    const variants = products.fields.getByName('variants')
    if (variants && !variants.required) {
      variants.required = true
      app.save(products)
    }
  },
)
