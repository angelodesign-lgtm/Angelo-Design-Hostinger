// Token de API do Melhor Envio (gerado em melhorenvio.com.br → Configurações →
// Aplicações), colado no painel (Configurações → Frete e Entrega). O servidor
// de cotação usa ESTE valor primeiro; se vazio, cai para o secret
// MELHOR_ENVIO_TOKEN. Idempotente.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    if (!col.fields.getByName('melhor_envio_token')) {
      col.fields.add(new TextField({ name: 'melhor_envio_token', max: 500 }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    if (col.fields.getByName('melhor_envio_token')) {
      col.fields.removeByName('melhor_envio_token')
      app.save(col)
    }
  },
)
