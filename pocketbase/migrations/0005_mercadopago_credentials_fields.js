// Adiciona as credenciais que faltavam do Mercado Pago em store_settings:
// mercadopago_client_id, mercadopago_client_secret e mercadopago_public_key
// (oculta). Todos como campos ocultos, igual ao access token da migration 0004:
// campos ocultos são descartados pela API de records em requests do frontend,
// então essas credenciais só podem ser gravadas pelas rotas server-side.
// Idempotente: um campo que já existe não é recriado.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('store_settings')
    const fieldsToAdd = [
      { name: 'mercadopago_public_key', max: 300 },
      { name: 'mercadopago_client_id', max: 200 },
      { name: 'mercadopago_client_secret', max: 300 },
    ]
    let changed = false
    for (const field of fieldsToAdd) {
      if (!collection.fields.getByName(field.name)) {
        collection.fields.add(
          new TextField({
            name: field.name,
            max: field.max,
            hidden: true,
          }),
        )
        changed = true
      }
    }
    if (changed) app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('store_settings')
    let changed = false
    for (const name of [
      'mercadopago_public_key',
      'mercadopago_client_id',
      'mercadopago_client_secret',
    ]) {
      try {
        collection.fields.removeByName(name)
        changed = true
      } catch (_) {}
    }
    if (changed) app.save(collection)
  },
)
