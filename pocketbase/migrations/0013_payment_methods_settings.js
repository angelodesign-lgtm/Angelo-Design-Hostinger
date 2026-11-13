// Meios de pagamento da loja: chaves de ativação por meio (Pix direto do
// sistema, Mercado Pago e InfinitePay) e dados do Pix particular do dono
// (chave visível, nome do recebedor e cidade — usados no BR Code do checkout).
// Todos os campos ficam em store_settings. Idempotente: campo que já existe
// não é recriado.
migrate(
  (app) => {
    const settings = app.findCollectionByNameOrId('store_settings')
    const fields = [
      { name: 'payment_pix_enabled', type: 'bool' },
      { name: 'payment_mercadopago_enabled', type: 'bool' },
      { name: 'payment_infinitepay_enabled', type: 'bool' },
      { name: 'payment_pix_key', type: 'text', max: 120 },
      { name: 'payment_pix_receiver_name', type: 'text', max: 120 },
      { name: 'payment_pix_city', type: 'text', max: 60 },
    ]
    let changed = false
    for (const field of fields) {
      if (!settings.fields.getByName(field.name)) {
        if (field.type === 'bool') {
          settings.fields.add(new BoolField({ name: field.name }))
        } else {
          settings.fields.add(new TextField({ name: field.name, max: field.max }))
        }
        changed = true
      }
    }
    if (changed) app.save(settings)
  },
  (app) => {
    const settings = app.findCollectionByNameOrId('store_settings')
    let changed = false
    for (const name of [
      'payment_pix_enabled',
      'payment_mercadopago_enabled',
      'payment_infinitepay_enabled',
      'payment_pix_key',
      'payment_pix_receiver_name',
      'payment_pix_city',
    ]) {
      try {
        settings.fields.removeByName(name)
        changed = true
      } catch (_) {}
    }
    if (changed) app.save(settings)
  },
)
