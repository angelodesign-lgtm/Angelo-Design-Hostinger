// Adiciona as credenciais da InfinitePay em store_settings
// (infinitepay_api_key e infinitepay_handle, ambas ocultas: a API Key nunca
// pode ser exposta ao frontend, só rotas server-side a leem; a handle é
// opcional — usada como fallback quando não há API Key). Adiciona também em
// orders os campos da transação InfinitePay (infinitepay_slug,
// infinitepay_transaction_nsu, infinitepay_receipt_url e
// infinitepay_capture_method). Idempotente: campo que já existe não é recriado.
migrate(
  (app) => {
    const settings = app.findCollectionByNameOrId('store_settings')
    const settingsFields = [
      { name: 'infinitepay_api_key', max: 300 },
      { name: 'infinitepay_handle', max: 120 },
    ]
    let settingsChanged = false
    for (const field of settingsFields) {
      if (!settings.fields.getByName(field.name)) {
        settings.fields.add(
          new TextField({
            name: field.name,
            max: field.max,
            hidden: true,
          }),
        )
        settingsChanged = true
      }
    }
    if (settingsChanged) app.save(settings)

    const orders = app.findCollectionByNameOrId('orders')
    const orderFields = [
      { name: 'infinitepay_slug', max: 200 },
      { name: 'infinitepay_transaction_nsu', max: 200 },
      { name: 'infinitepay_receipt_url', max: 500 },
      { name: 'infinitepay_capture_method', max: 40 },
    ]
    let ordersChanged = false
    for (const field of orderFields) {
      if (!orders.fields.getByName(field.name)) {
        orders.fields.add(
          new TextField({
            name: field.name,
            max: field.max,
          }),
        )
        ordersChanged = true
      }
    }
    if (ordersChanged) app.save(orders)
  },
  (app) => {
    const settings = app.findCollectionByNameOrId('store_settings')
    let settingsChanged = false
    for (const name of ['infinitepay_api_key', 'infinitepay_handle']) {
      try {
        settings.fields.removeByName(name)
        settingsChanged = true
      } catch (_) {}
    }
    if (settingsChanged) app.save(settings)

    const orders = app.findCollectionByNameOrId('orders')
    let ordersChanged = false
    for (const name of [
      'infinitepay_slug',
      'infinitepay_transaction_nsu',
      'infinitepay_receipt_url',
      'infinitepay_capture_method',
    ]) {
      try {
        orders.fields.removeByName(name)
        ordersChanged = true
      } catch (_) {}
    }
    if (ordersChanged) app.save(orders)
  },
)
