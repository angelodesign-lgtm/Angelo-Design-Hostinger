// A coleção orders não tinha regra de delete para o cliente (só admin).
// Esta migração libera o delete APENAS para o dono do pedido e APENAS quando
// o status for "cancelado": qualquer outro caso continua admin-only.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('orders')
    collection.deleteRule =
      "@request.auth.role = 'admin' || (@request.auth.id != '' && customer = @request.auth.id && status = 'cancelado')"
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('orders')
    collection.deleteRule = "@request.auth.role = 'admin'"
    app.save(collection)
  },
)
