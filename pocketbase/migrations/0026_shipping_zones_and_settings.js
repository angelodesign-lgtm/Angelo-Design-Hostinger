// Frete e entrega da loja: coleção shipping_zones (faixas de entrega da
// "Entrega Local") e campos novos em store_settings (toggles das 3 opções,
// endereço de retirada, token oculto do Melhor Envio). Idempotente.
migrate(
  (app) => {
    // ===== Coleção shipping_zones ==========================================
    try {
      app.findCollectionByNameOrId('shipping_zones')
    } catch (_) {
      const zones = new Collection({
        name: 'shipping_zones',
        type: 'base',
        // Leitura pública: o checkout precisa listar as faixas para o cliente.
        // Escrita só admin. O token do Melhor Envio NUNCA mora aqui.
        listRule: '',
        viewRule: '',
        createRule: "@request.auth.role = 'admin'",
        updateRule: "@request.auth.role = 'admin'",
        deleteRule: "@request.auth.role = 'admin'",
        fields: [
          { name: 'name', type: 'text', required: true, min: 1, max: 120 },
          // CEP inicial/final do intervalo (texto 8 dígitos; vazio = não usa CEP).
          { name: 'cep_start', type: 'text', max: 8 },
          { name: 'cep_end', type: 'text', max: 8 },
          // Bairro e/ou cidade atendidos pela faixa (texto livre; vazio = não usa).
          { name: 'district', type: 'text', max: 120 },
          { name: 'city', type: 'text', max: 120 },
          // Valor da entrega em R$; 0 = faixa sempre GRÁTIS.
          { name: 'price', type: 'number', min: 0 },
          // Pedido mínimo (R$) para o frete desta faixa ficar grátis.
          // 0 = não há regra de frete grátis por mínimo.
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

    // ===== Campos novos em store_settings ==================================
    const col = app.findCollectionByNameOrId('store_settings')
    const ensureBool = (name) => {
      if (!col.fields.getByName(name)) col.fields.add(new BoolField({ name: name }))
    }
    const ensureText = (name, max) => {
      if (!col.fields.getByName(name)) {
        col.fields.add(new TextField({ name: name, max: max }))
      }
    }
    ensureBool('shipping_pickup_enabled')
    ensureBool('shipping_local_enabled')
    ensureBool('shipping_melhor_envio_enabled')
    ensureText('shipping_pickup_address', 400)
    // Campo OCULTO: só rotas server-side podem gravá-lo/lê-lo (o PocketBase
    // descarta updates vindos da API de records com campos hidden). Segue o
    // mesmo padrão da API Key da InfinitePay.
    if (!col.fields.getByName('melhor_envio_token')) {
      col.fields.add(new TextField({ name: 'melhor_envio_token', max: 400, hidden: true }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    ;[
      'shipping_pickup_enabled',
      'shipping_local_enabled',
      'shipping_melhor_envio_enabled',
      'shipping_pickup_address',
      'melhor_envio_token',
    ].forEach((name) => {
      const field = col.fields.getByName(name)
      if (field) col.fields.removeByName(name)
    })
    app.save(col)
    try {
      const zones = app.findCollectionByNameOrId('shipping_zones')
      app.delete(zones)
    } catch (_) {}
  },
)
