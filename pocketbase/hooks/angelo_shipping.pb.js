// Frete da loja Angelo Design — rotas PÚBLICAS de apoio ao checkout.
//
// GET  /backend/v1/angelo/shipping           — opções ATIVAS + faixas de frete
//                                              grátis (o checkout usa para
//                                              exibir só o que está ligado)
// POST /backend/v1/angelo/shipping/calculate — cálculo server-side do frete a
//                                              partir do carrinho (usado pelo
//                                              checkout para exibir o total;
//                                              os gateways RECALCULAM de novo
//                                              no POST de pedido, nunca
//                                              confiam no valor do navegador)
//
// A cotação do Melhor Envio (POST /backend/v1/angelo/shipping/quote) já existe
// em angelo_checkout.pb.js — NÃO duplicar aqui.
//
// Nenhuma função de topo de arquivo: o JSVM executa cada callback em um pool
// separado, então toda a lógica fica inline no próprio callback.
routerAdd('GET', '/backend/v1/angelo/shipping', (e) => {
  const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
  if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
  const settings = rows[0]
  const meEnvToken = String($os.getenv('MELHOR_ENVIO_TOKEN') || '').trim()
  const meConfigured =
    meEnvToken !== '' || String(settings.getString('melhor_envio_token') || '').trim() !== ''

  // Faixas ativas: cada uma define um preço (0 = grátis) e, opcionalmente,
  // um pedido mínimo para o frete ficar grátis nela.
  let zoneRows = []
  try {
    zoneRows = e.app.findRecordsByFilter('shipping_zones', 'active = true', 'price', 200, 0)
  } catch (_) {}
  const zones = []
  for (let i = 0; i < zoneRows.length; i++) {
    const z = zoneRows[i]
    zones.push({
      id: z.id,
      name: z.getString('name'),
      cepStart: z.getString('cep_start'),
      cepEnd: z.getString('cep_end'),
      district: z.getString('district'),
      city: z.getString('city'),
      price: Math.round((z.getFloat('price') + Number.EPSILON) * 100) / 100,
      freeFrom: Math.round((z.getFloat('free_from') + Number.EPSILON) * 100) / 100,
    })
  }

  return e.json(200, {
    pickupEnabled: settings.getBool('shipping_pickup_enabled'),
    localEnabled: settings.getBool('shipping_local_enabled'),
    melhorEnvioEnabled: settings.getBool('shipping_melhor_envio_enabled'),
    melhorEnvioConfigured: meConfigured,
    pickupAddress: settings.getString('shipping_pickup_address'),
    localPrice:
      Math.round((settings.getFloat('shipping_local_price') + Number.EPSILON) * 100) / 100,
    zones: zones,
  })
})

routerAdd('POST', '/backend/v1/angelo/shipping/calculate', (e) => {
  const body = e.requestInfo().body || {}
  const method = String(body.method || '')
  const cep = String(body.cep || '').replace(/\D/g, '')
  const subtotal = Math.max(0, Number(body.subtotal || 0))

  const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
  if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
  const settings = rows[0]

  // Resposta padrão: sem frete (retirada ou método inválido).
  const result = {
    ok: true,
    method: '',
    label: '',
    price: 0,
    free: false,
    zone: '',
    quote: null,
    message: '',
  }

  if (method === 'pickup') {
    if (!settings.getBool('shipping_pickup_enabled'))
      throw new BadRequestError('A retirada na loja não está disponível')
    result.method = 'pickup'
    result.label = 'Retirada na loja'
    result.price = 0
    result.free = true
    return e.json(200, result)
  }

  if (method === 'local') {
    if (!settings.getBool('shipping_local_enabled'))
      throw new BadRequestError('A entrega local não está disponível')
    if (cep.length !== 8) throw new BadRequestError('Informe um CEP válido com 8 dígitos')
    result.method = 'local'
    result.label = 'Entrega local'
    result.cep = cep

    // Faixa vencedora: a de MENOR preço que atende este CEP/bairro/cidade.
    let zoneRows = []
    try {
      zoneRows = e.app.findRecordsByFilter('shipping_zones', 'active = true', 'price', 200, 0)
    } catch (_) {}
    let district = String(body.district || '')
      .trim()
      .toLowerCase()
    let city = String(body.city || '')
      .trim()
      .toLowerCase()
    if (!district && body.address) district = String(body.address).trim().toLowerCase()
    let best = null
    let bestPrice = -1
    for (let i = 0; i < zoneRows.length; i++) {
      const z = zoneRows[i]
      const cepStart = z.getString('cep_start').replace(/\D/g, '')
      const cepEnd = z.getString('cep_end').replace(/\D/g, '')
      const zDistrict = z.getString('district').trim().toLowerCase()
      const zCity = z.getString('city').trim().toLowerCase()
      let match = false
      if (cepStart.length === 8 && cepEnd.length === 8) {
        match = cep >= cepStart && cep <= cepEnd
      } else if (zDistrict && district && district.indexOf(zDistrict) !== -1) {
        match = true
      } else if (zCity && city && city.indexOf(zCity) !== -1) {
        match = true
      } else if (!cepStart && !cepEnd && !zDistrict && !zCity) {
        // Faixa sem nenhum critério: atende qualquer localidade.
        match = true
      }
      if (!match) continue
      const price = z.getFloat('price')
      if (bestPrice < 0 || price < bestPrice) {
        best = z
        bestPrice = price
      }
    }

    if (best) {
      result.zone = best.getString('name')
      const price = best.getFloat('price')
      const freeFrom = best.getFloat('free_from')
      // Regra de GRÁTIS: faixa com preço 0 ou pedido >= free_from da faixa.
      if (price <= 0 || (freeFrom > 0 && subtotal >= freeFrom)) {
        result.price = 0
        result.free = true
        result.label = 'Entrega grátis'
      } else {
        result.price = Math.round((price + Number.EPSILON) * 100) / 100
        result.label = 'Entrega local — ' + result.zone
      }
    } else {
      // Sem faixa: cai no preço fixo da Entrega Local (se houver).
      const localPrice = settings.getFloat('shipping_local_price')
      if (localPrice > 0) {
        result.price = Math.round((localPrice + Number.EPSILON) * 100) / 100
        result.label = 'Entrega local'
      } else {
        result.price = 0
        result.free = true
        result.label = 'Entrega grátis'
      }
    }
    return e.json(200, result)
  }

  if (method === 'melhor_envio') {
    if (!settings.getBool('shipping_melhor_envio_enabled'))
      throw new BadRequestError('O Melhor Envio não está disponível')
    if (cep.length !== 8) throw new BadRequestError('Informe um CEP válido com 8 dígitos')
    const quoteId = String(body.quoteId || '')
    if (!quoteId) throw new BadRequestError('Escolha uma opção de envio do Melhor Envio')

    // Token do banco (colado no painel) tem prioridade; o secret é o fallback.
    const dbToken = String(settings.getString('melhor_envio_token') || '').trim()
    const envToken = String($os.getenv('MELHOR_ENVIO_TOKEN') || '').trim()
    const token = dbToken || envToken
    if (!token)
      return e.json(200, {
        ok: false,
        configured: false,
        message: 'Melhor Envio indisponível: o administrador ainda não configurou o token.',
      })

    // ===== Cotação direto na API do Melhor Envio (server-side) =============
    const isSandbox = /^test_|_test$/i.test(token) || token.indexOf('sandbox') !== -1
    const apiUrl = isSandbox
      ? 'https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate'
      : 'https://www.melhorenvio.com.br/api/v2/me/shipment/calculate'

    let originCep = String(body.originCep || '').replace(/\D/g, '')
    if (originCep.length !== 8)
      originCep = String(settings.getString('shipping_pickup_address') || '').replace(/\D/g, '')
    if (originCep.length !== 8)
      return e.json(200, {
        ok: false,
        configured: true,
        message:
          'Cadastre o CEP de origem da loja no endereço de retirada (Configurações → Frete e Entrega).',
      })

    const products = Array.isArray(body.products) ? body.products : []
    const payloadProducts = []
    for (let i = 0; i < products.length; i++) {
      const item = products[i] || {}
      payloadProducts.push({
        id: String(i + 1),
        width: Math.max(1, Number(item.width || 10)),
        height: Math.max(1, Number(item.height || 10)),
        length: Math.max(1, Number(item.length || 15)),
        weight: Math.max(0.1, Number(item.weight || 0.3)),
        insurance_value: Math.max(0, Number(item.price || 0)),
        quantity: Math.max(1, Math.round(Number(item.quantity || 1))),
      })
    }
    if (payloadProducts.length === 0)
      throw new BadRequestError('Não foi possível calcular: carrinho vazio')

    let response
    try {
      response = $http.send({
        url: apiUrl + '?from=' + encodeURIComponent(originCep) + '&to=' + encodeURIComponent(cep),
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          'User-Agent': 'AngeloDesign/1.0',
        },
        body: JSON.stringify({
          from: { postal_code: originCep },
          to: { postal_code: cep },
          products: payloadProducts,
        }),
        timeout: 25,
      })
    } catch (networkError) {
      console.error('Melhor Envio calculate request failed', networkError)
      return e.json(200, {
        ok: false,
        configured: true,
        message: 'Não foi possível consultar o Melhor Envio agora. Tente novamente.',
      })
    }
    if (response.statusCode < 200 || response.statusCode >= 300 || !response.json) {
      console.error('Melhor Envio calculate error', response.statusCode, response.raw)
      return e.json(200, {
        ok: false,
        configured: true,
        message: 'O Melhor Envio não retornou cotações. Escolha outra entrega.',
      })
    }

    // Acha a cotação ESCOLHIDA entre as devolvidas — o preço vem SEMPRE da
    // resposta da API, nunca do navegador.
    const raw = Array.isArray(response.json) ? response.json : []
    let chosen = null
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i] || {}
      const price = Number(entry.custom_price != null ? entry.custom_price : entry.price || 0)
      if (!(price > 0)) continue
      if (String(entry.id || '') === quoteId) {
        const company = (entry.company && (entry.company.name || entry.company.real_name)) || ''
        let days = 0
        if (entry.delivery_time) days = Math.ceil(Number(entry.delivery_time) / 86400)
        else if (entry.delivery_range && Number(entry.delivery_range.max) > 0)
          days = Number(entry.delivery_range.max)
        chosen = {
          id: String(entry.id || ''),
          label: (company ? company + ' — ' : '') + (entry.name || ''),
          price: Math.round((price + Number.EPSILON) * 100) / 100,
          days: days,
        }
        break
      }
    }
    if (!chosen)
      return e.json(200, {
        ok: false,
        configured: true,
        message: 'A opção de envio escolhida não está mais disponível. Recalcule o frete.',
      })

    result.method = 'melhor_envio'
    result.cep = cep
    result.price = chosen.price
    result.label = chosen.label
    result.quote = chosen

    // Entrega grátis por localidade também se aplica ao Melhor Envio: se o
    // subtotal atinge o free_from de uma faixa que atende este CEP, zera.
    let zoneRows = []
    try {
      zoneRows = e.app.findRecordsByFilter('shipping_zones', 'active = true', 'price', 200, 0)
    } catch (_) {}
    for (let i = 0; i < zoneRows.length; i++) {
      const z = zoneRows[i]
      const cepStart = z.getString('cep_start').replace(/\D/g, '')
      const cepEnd = z.getString('cep_end').replace(/\D/g, '')
      const freeFrom = z.getFloat('free_from')
      const matchesCep =
        cepStart.length === 8 && cepEnd.length === 8 && cep >= cepStart && cep <= cepEnd
      if (matchesCep && freeFrom > 0 && subtotal >= freeFrom) {
        result.price = 0
        result.free = true
        result.zone = z.getString('name')
        result.label = 'Entrega grátis'
        break
      }
    }
    return e.json(200, result)
  }

  throw new BadRequestError('Opção de frete inválida')
})
