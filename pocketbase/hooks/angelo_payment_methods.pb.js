// Meios de pagamento da loja — ativação e configuração.
//
// Rotas:
//   GET  /backend/v1/angelo/payment-methods  (PÚBLICO)
//     - devolve os meios de pagamento e seus estados, sem expor nada sensível:
//       { pix: { enabled, hasKey, key, receiverName, city }, mercadopago: {
//       enabled, configured }, infinitepay: { enabled, configured }, whatsapp }.
//       `configured` indica se a credencial correspondente existe (MP access
//       token; API Key da InfinitePay por env ou painel) — o frontend usa isso
//       para avisar o dono no painel e para exibir só meios utilizáveis.
//   POST /backend/v1/angelo/payment-methods  (auth: admin)
//     - salva toggles e os dados do Pix particular. A chave Pix NÃO é um
//       segredo (o cliente precisa vê-la para pagar), então fica em campo
//       comum; os toggles também. `mercadopago_access_token` etc. continuam
//       ocultos e são geridos pelas rotas de credentials existentes.
//
// IMPORTANTE (JSVM): funções de topo de arquivo NÃO são visíveis dentro dos
// callbacks deste projeto ("Hook scoping error") — todos os helpers ficam
// inline em cada callback.

// GET público: meios de pagamento disponíveis no checkout.
routerAdd('GET', '/backend/v1/angelo/payment-methods', (e) => {
  const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
  if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
  const settings = rows[0]
  const envKey = String($os.getenv('INFINITEPAY_API_KEY') || '').trim()
  const panelKey = String(settings.getString('infinitepay_api_key') || '').trim()
  return e.json(200, {
    pix: {
      enabled: settings.getBool('payment_pix_enabled'),
      hasKey: settings.getString('payment_pix_key') !== '',
      key: settings.getString('payment_pix_key'),
      receiverName: settings.getString('payment_pix_receiver_name'),
      city: settings.getString('payment_pix_city'),
    },
    mercadopago: {
      enabled: settings.getBool('payment_mercadopago_enabled'),
      configured: settings.getString('mercadopago_access_token') !== '',
    },
    infinitepay: {
      enabled: settings.getBool('payment_infinitepay_enabled'),
      configured: envKey !== '' || panelKey !== '',
    },
    whatsapp: settings.getString('whatsapp'),
  })
})

// POST admin: salva toggles e os dados do Pix particular.
routerAdd(
  'POST',
  '/backend/v1/angelo/payment-methods',
  (e) => {
    if (!e.auth || e.auth.getString('role') !== 'admin') throw new ForbiddenError()
    const body = e.requestInfo().body || {}

    const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = rows[0]

    if (typeof body.pixEnabled === 'boolean') settings.set('payment_pix_enabled', body.pixEnabled)
    if (typeof body.mercadopagoEnabled === 'boolean')
      settings.set('payment_mercadopago_enabled', body.mercadopagoEnabled)
    if (typeof body.infinitepayEnabled === 'boolean')
      settings.set('payment_infinitepay_enabled', body.infinitepayEnabled)

    // Textos do Pix: undefined = manter; string (inclusive vazia) = substituir.
    if (typeof body.pixKey === 'string')
      settings.set('payment_pix_key', body.pixKey.trim().slice(0, 120))
    if (typeof body.pixReceiverName === 'string')
      settings.set('payment_pix_receiver_name', body.pixReceiverName.trim().slice(0, 120))
    if (typeof body.pixCity === 'string')
      settings.set('payment_pix_city', body.pixCity.trim().slice(0, 60))

    e.app.save(settings)

    const envKey = String($os.getenv('INFINITEPAY_API_KEY') || '').trim()
    const panelKey = String(settings.getString('infinitepay_api_key') || '').trim()
    return e.json(200, {
      pix: {
        enabled: settings.getBool('payment_pix_enabled'),
        hasKey: settings.getString('payment_pix_key') !== '',
        key: settings.getString('payment_pix_key'),
        receiverName: settings.getString('payment_pix_receiver_name'),
        city: settings.getString('payment_pix_city'),
      },
      mercadopago: {
        enabled: settings.getBool('payment_mercadopago_enabled'),
        configured: settings.getString('mercadopago_access_token') !== '',
      },
      infinitepay: {
        enabled: settings.getBool('payment_infinitepay_enabled'),
        configured: envKey !== '' || panelKey !== '',
      },
      whatsapp: settings.getString('whatsapp'),
    })
  },
  $apis.requireAuth(),
)
