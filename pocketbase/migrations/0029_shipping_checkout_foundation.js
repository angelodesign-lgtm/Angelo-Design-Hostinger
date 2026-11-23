// Frete e entrega do checkout — fundação COMPLETA e idempotente.
// Garante, neste backend, tudo que o checkout de frete precisa:
//   1) coleção shipping_zones (faixas de entrega grátis/local por CEP,
//      bairro ou cidade — o passo 0026 pode não ter sido aplicado aqui);
//   2) campos das 3 opções de frete + preço fixo da entrega local + token
//      oculto do Melhor Envio em store_settings (0026/0028);
//   3) campos de frete gravados no pedido pelo checkout (0027).
// Cada bloco é independente: se um campo/coleção já existe, é pulado.
migrate(
  (app) => {
    // ===== 1) Coleção shipping_zones =======================================
    try {
      app.findCollectionByNameOrId('shipping_zones')
    } catch (_) {
      const zones = new Collection({
        name: 'shipping_zones',
        type: 'base',
        // Leitura pública: o checkout lista as faixas para exibir "frete
        // grátis". Escrita só admin. O token do Melhor Envio NUNCA mora aqui.
        listRule: '',
        viewRule: '',
        createRule: "@request.auth.role = 'admin'",
        updateRule: "@request.auth.role = 'admin'",
        deleteRule: "@request.auth.role = 'admin'",
        fields: [
          { name: 'name', type: 'text', required: true, min: 1, max: 120 },
          // CEP inicial/final do intervalo (8 dígitos; vazio = não usa CEP).
          { name: 'cep_start', type: 'text', max: 8 },
          { name: 'cep_end', type: 'text', max: 8 },
          // Bairro e/ou cidade atendidos (texto livre; vazio = não usa).
          { name: 'district', type: 'text', max: 120 },
          { name: 'city', type: 'text', max: 120 },
          // Valor da entrega em R$; 0 = faixa SEMPRE grátis.
          { name: 'price', type: 'number', min: 0 },
          // Pedido mínimo (R$) para o frete desta faixa ficar grátis; 0 = não usa.
          { name: 'free_from', type: 'number', min: 0 },
          { name: 'active', type: 'bool' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_shipping_zones_cep ON shipping_zones (cep_start)',
          'CREATE INDEX idx_shipping_zones_active ON shipping_zones (active)',
        ],
      })
      app.save(zones)
    }

    // ===== 2) Campos de frete em store_settings ============================
    const col = app.findCollectionByNameOrId('store_settings')
    const ensureBool = (name) => {
      if (!col.fields.getByName(name)) col.fields.add(new BoolField({ name: name }))
    }
    const ensureText = (name, max, hidden) => {
      if (!col.fields.getByName(name))
        col.fields.add(new TextField({ name: name, max: max, hidden: hidden === true }))
    }
    const ensureNumber = (name) => {
      if (!col.fields.getByName(name))
        col.fields.add(new NumberField({ name: name, onlyInt: false, min: 0 }))
    }
    ensureBool('shipping_pickup_enabled')
    ensureBool('shipping_local_enabled')
    ensureBool('shipping_melhor_envio_enabled')
    ensureText('shipping_pickup_address', 400, false)
    ensureNumber('shipping_local_price')
    // Token OCULTO do Melhor Envio: só rotas server-side o leem/gravam (a API
    // de records do PocketBase descarta campos hidden vindos do front-end).
    ensureText('melhor_envio_token', 400, true)
    app.save(col)

    // ===== 3) Campos de frete em orders ====================================
    const orders = app.findCollectionByNameOrId('orders')
    const ensureOrderText = (name, max) => {
      if (!orders.fields.getByName(name)) orders.fields.add(new TextField({ name: name, max: max }))
    }
    ensureOrderText('shipping_method', 20)
    ensureOrderText('shipping_label', 200)
    ensureOrderText('shipping_address', 400)
    ensureOrderText('shipping_cep', 9)
    ensureOrderText('shipping_zone', 120)
    if (!orders.fields.getByName('shipping_price'))
      orders.fields.add(new NumberField({ name: 'shipping_price', onlyInt: false, min: 0 }))
    if (!orders.fields.getByName('shipping_quote'))
      orders.fields.add(new JSONField({ name: 'shipping_quote', maxSize: 2000 }))
    app.save(orders)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    ;[
      'shipping_pickup_enabled',
      'shipping_local_enabled',
      'shipping_melhor_envio_enabled',
      'shipping_pickup_address',
      'shipping_local_price',
      'melhor_envio_token',
    ].forEach((name) => {
      const field = col.fields.getByName(name)
      if (field) col.fields.removeByName(name)
    })
    app.save(col)
    const orders = app.findCollectionByNameOrId('orders')
    ;[
      'shipping_method',
      'shipping_label',
      'shipping_price',
      'shipping_address',
      'shipping_cep',
      'shipping_zone',
      'shipping_quote',
    ].forEach((name) => {
      const field = orders.fields.getByName(name)
      if (field) orders.fields.removeByName(name)
    })
    app.save(orders)
    try {
      const zones = app.findCollectionByNameOrId('shipping_zones')
      app.delete(zones)
    } catch (_) {}
  },
)
