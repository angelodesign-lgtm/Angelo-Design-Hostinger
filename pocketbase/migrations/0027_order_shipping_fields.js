// Frete: campos de entrega gravados no pedido pelo checkout (recalculados no
// servidor pelos hooks). Idempotente.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('orders')
    const ensure = (field) => {
      if (!col.fields.getByName(field.name)) col.fields.add(field)
    }
    // Meio de entrega escolhido: retirada | local | melhor_envio | vazio (legado).
    ensure(new TextField({ name: 'shipping_method', max: 20 }))
    // Descrição legível da entrega (ex.: "Entrega local — Jataí", "PAC — R$ 21,90").
    ensure(new TextField({ name: 'shipping_label', max: 200 }))
    // Valor do frete gravado (recalculado no servidor, nunca confia no cliente).
    ensure(new NumberField({ name: 'shipping_price', onlyInt: false, min: 0 }))
    // Endereço de entrega digitado pelo cliente (rua, número, bairro, cidade).
    ensure(new TextField({ name: 'shipping_address', max: 400 }))
    // CEP informado (8 dígitos) e a localidade que Resolveu a taxa.
    ensure(new TextField({ name: 'shipping_cep', max: 9 }))
    ensure(new TextField({ name: 'shipping_zone', max: 120 }))
    // Cotação do Melhor Envio escolhida (id/label/price/days no json).
    ensure(new JsonField({ name: 'shipping_quote', max: 2000 }))
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('orders')
    ;[
      'shipping_method',
      'shipping_label',
      'shipping_price',
      'shipping_address',
      'shipping_cep',
      'shipping_zone',
      'shipping_quote',
    ].forEach((name) => {
      const field = col.fields.getByName(name)
      if (field) col.fields.removeByName(name)
    })
    app.save(col)
  },
)
