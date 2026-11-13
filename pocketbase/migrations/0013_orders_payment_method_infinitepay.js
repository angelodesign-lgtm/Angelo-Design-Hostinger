// Inclui "infinitepay" nas opções do campo payment_method de orders —
// sem isso o PocketBase rejeita o pedido criado pelo checkout da InfinitePay.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('orders')
    const field = collection.fields.getByName('payment_method')
    const values = field.values || []
    if (!values.includes('infinitepay')) {
      field.values = values.concat(['infinitepay'])
      app.save(collection)
    }
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('orders')
    const field = collection.fields.getByName('payment_method')
    const values = field.values || []
    const idx = values.indexOf('infinitepay')
    if (idx !== -1) {
      field.values = values.filter((v) => v !== 'infinitepay')
      app.save(collection)
    }
  },
)
