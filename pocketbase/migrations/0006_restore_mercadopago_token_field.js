// Recria o campo oculto mercadopago_access_token em store_settings.
// O migration 0001 o definia, mas ele não foi aplicado ao banco ao vivo
// (o schema.json espelho e o banco real não tinham o campo), o que fazia
// o PocketBase descartar silenciosamente o token enviado pela tela de
// configurações — a API key nunca era salva e o checkout ficava preso
// em modo demonstração.
//
// Reaplicado em 0006: em cópias deste projeto restauradas de um estado antigo,
// o campo oculto do token pode estar ausente (o 0004 original só rodou uma vez
// e o 0005 adicionou apenas os três campos novos). Sem o token, o checkout
// volta a ficar preso em modo demonstração.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('store_settings')
    if (!collection.fields.getByName('mercadopago_access_token')) {
      collection.fields.add(
        new TextField({
          name: 'mercadopago_access_token',
          max: 500,
          hidden: true,
        }),
      )
      app.save(collection)
    }
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('store_settings')
    try {
      collection.fields.removeByName('mercadopago_access_token')
      app.save(collection)
    } catch (_) {}
  },
)
