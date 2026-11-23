// Frete: valor fixo (R$) da "Entrega Local", usado quando o CEP do cliente não
// cai em nenhuma faixa de shipping_zones. Idempotente.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    if (!col.fields.getByName('shipping_local_price')) {
      col.fields.add(new NumberField({ name: 'shipping_local_price', onlyInt: false, min: 0 }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    if (col.fields.getByName('shipping_local_price'))
      col.fields.removeByName('shipping_local_price')
    app.save(col)
  },
)
