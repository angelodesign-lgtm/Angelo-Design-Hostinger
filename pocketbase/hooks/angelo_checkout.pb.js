// Status das credenciais do Mercado Pago (valores sensíveis mascarados —
// nenhuma credencial é devolvida completa ao frontend). A máscara e o payload
// são montados inline em cada callback: o JSVM do PocketBase executa callbacks
// em um pool separado, então funções de topo de arquivo não são visíveis lá.
routerAdd(
  'GET',
  '/backend/v1/angelo/credentials',
  (e) => {
    if (!e.auth || e.auth.getString('role') !== 'admin') throw new ForbiddenError()
    const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = rows[0]
    const mask = (value) => {
      if (!value) return ''
      if (value.length <= 12) return '••••••••'
      return value.slice(0, 8) + '••••••••' + value.slice(-4)
    }
    return e.json(200, {
      paymentConfigured: settings.getString('mercadopago_access_token') !== '',
      maskedToken: mask(settings.getString('mercadopago_access_token')),
      maskedPublicKey: mask(settings.getString('mercadopago_public_key')),
      maskedClientId: mask(settings.getString('mercadopago_client_id')),
      maskedClientSecret: mask(settings.getString('mercadopago_client_secret')),
    })
  },
  $apis.requireAuth(),
)

// Salva as credenciais do Mercado Pago (access token, public key, client id e
// client secret). Todos são campos ocultos na collection, então só o servidor
// pode gravá-los — um request de record API do front-end seria descartado
// silenciosamente pelo PocketBase. Valida o access token na API oficial antes
// de salvar; credencial inválida não é persistida. Public key, client id e
// client secret são armazenados e reportados como preenchidos (a public key é
// validada pelo teste de conexão; client id/secret são credenciais OAuth do
// app e não têm validação direta).
routerAdd(
  'POST',
  '/backend/v1/angelo/credentials',
  (e) => {
    if (!e.auth || e.auth.getString('role') !== 'admin') throw new ForbiddenError()
    const body = e.requestInfo().body || {}
    const accessToken = String(body.accessToken || '').trim()
    const publicKey = String(body.publicKey || '').trim()
    const clientId = String(body.clientId || '').trim()
    const clientSecret = String(body.clientSecret || '').trim()
    if (!accessToken && !publicKey && !clientId && !clientSecret)
      throw new BadRequestError('Nada para salvar')

    const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = rows[0]

    let validated = false
    let warning = ''
    if (accessToken) {
      let check
      try {
        check = $http.send({
          url: 'https://api.mercadopago.com/users/me',
          method: 'GET',
          headers: { Authorization: 'Bearer ' + accessToken },
          timeout: 20,
        })
      } catch (_) {
        check = null
      }
      if (check && (check.statusCode === 401 || check.statusCode === 403)) {
        throw new BadRequestError(
          'Access Token inválido: o Mercado Pago rejeitou esta credencial (HTTP ' +
            check.statusCode +
            '). Confira se copiou o token de produção da sua aplicação.',
        )
      }
      if (check && check.statusCode >= 200 && check.statusCode < 300) {
        validated = true
      } else {
        warning =
          'Credencial salva, mas não foi possível validar a conexão com o Mercado Pago agora. Tente "Testar conexão".'
      }
      settings.set('mercadopago_access_token', accessToken)
    }
    if (publicKey) settings.set('mercadopago_public_key', publicKey)
    if (clientId) settings.set('mercadopago_client_id', clientId)
    if (clientSecret) settings.set('mercadopago_client_secret', clientSecret)
    e.app.save(settings)

    const mask = (value) => {
      if (!value) return ''
      if (value.length <= 12) return '••••••••'
      return value.slice(0, 8) + '••••••••' + value.slice(-4)
    }
    return e.json(200, {
      paymentConfigured: settings.getString('mercadopago_access_token') !== '',
      maskedToken: mask(settings.getString('mercadopago_access_token')),
      maskedPublicKey: mask(settings.getString('mercadopago_public_key')),
      maskedClientId: mask(settings.getString('mercadopago_client_id')),
      maskedClientSecret: mask(settings.getString('mercadopago_client_secret')),
      validated: validated,
      warning: warning,
    })
  },
  $apis.requireAuth(),
)

// Testa a conexão com as credenciais já salvas: o access token contra
// GET /users/me e, se houver public key salva, contra GET /v1/payment_methods
// (a API pública que a public key autentica). Client id/secret são credenciais
// OAuth do app — são apenas reportados como armazenados.
routerAdd(
  'POST',
  '/backend/v1/angelo/credentials/test',
  (e) => {
    if (!e.auth || e.auth.getString('role') !== 'admin') throw new ForbiddenError()
    const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = rows[0]
    const token = settings.getString('mercadopago_access_token')
    const publicKey = settings.getString('mercadopago_public_key')
    if (!token)
      return e.json(200, {
        ok: false,
        message: 'Nenhuma credencial salva. Cole o Access Token e salve primeiro.',
      })

    let response
    try {
      response = $http.send({
        url: 'https://api.mercadopago.com/users/me',
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        timeout: 20,
      })
    } catch (error) {
      console.error('Mercado Pago credentials test failed', error)
      return e.json(200, {
        ok: false,
        message: 'Falha de rede ao contatar o Mercado Pago. Tente novamente.',
      })
    }
    if (!(response.statusCode >= 200 && response.statusCode < 300 && response.json)) {
      console.error('Mercado Pago credentials test error', response.statusCode, response.raw)
      return e.json(200, {
        ok: false,
        message:
          'O Mercado Pago recusou a credencial salva (HTTP ' +
          response.statusCode +
          '). Gere um novo Access Token de produção e salve novamente.',
      })
    }
    const accountName = String(response.json.nickname || response.json.first_name || '')
    let message = accountName
      ? 'Access Token OK — conta Mercado Pago: ' + accountName + '.'
      : 'Access Token OK — conexão com o Mercado Pago estabelecida.'

    if (publicKey) {
      let pkResponse
      try {
        pkResponse = $http.send({
          url:
            'https://api.mercadopago.com/v1/payment_methods?public_key=' +
            encodeURIComponent(publicKey),
          method: 'GET',
          timeout: 20,
        })
      } catch (error) {
        console.error('Mercado Pago public key test failed', error)
        pkResponse = null
      }
      if (pkResponse && pkResponse.statusCode === 401) {
        return e.json(200, {
          ok: false,
          message:
            'Access Token OK, mas a Public Key salva foi rejeitada pelo Mercado Pago. Confira se copiou a chave de produção.',
        })
      }
      if (pkResponse && pkResponse.statusCode >= 200 && pkResponse.statusCode < 300) {
        message += ' Public Key OK.'
      } else {
        message +=
          ' Não foi possível validar a Public Key agora (HTTP ' +
          (pkResponse ? pkResponse.statusCode : 'sem resposta') +
          ').'
      }
    }

    return e.json(200, {
      ok: true,
      message: message,
      accountName: accountName,
    })
  },
  $apis.requireAuth(),
)

routerAdd('POST', '/backend/v1/angelo/shipping/quote', (e) => {
  // Consulta de cotações do Melhor Envio (server-side: o token NUNCA chega ao
  // navegador). Falha/timeout da API é tratado com aviso — nada quebra; sem
  // token, responde como indisponível.
  if (!e.auth) throw new ForbiddenError()
  const body = e.requestInfo().body || {}
  const cep = String(body.cep || '').replace(/\D/g, '')
  if (cep.length !== 8) throw new BadRequestError('CEP inválido: informe os 8 dígitos')

  const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
  if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
  const settings = rows[0]
  if (!settings.getBool('shipping_melhor_envio_enabled'))
    throw new BadRequestError('O Melhor Envio não está ativo nesta loja')

  // Token do banco (colado no painel) tem prioridade; o secret MELHOR_ENVIO_TOKEN é o fallback.
  const dbToken = String(settings.getString('melhor_envio_token') || '').trim()
  const envToken = String($os.getenv('MELHOR_ENVIO_TOKEN') || '').trim()
  const token = dbToken || envToken
  if (!token)
    return e.json(200, {
      ok: false,
      configured: false,
      quotes: [],
      message: 'Melhor Envio indisponível: o administrador ainda não configurou o token.',
    })

  // Endpoint correto por ambiente: token de teste Sandbox x produção.
  const isSandbox = /^test_|_test$/i.test(token) || token.indexOf('sandbox') !== -1
  const apiUrl = isSandbox
    ? 'https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate'
    : 'https://www.melhorenvio.com.br/api/v2/me/shipment/calculate'

  let originCep = String(body.originCep || '').replace(/\D/g, '')
  if (originCep.length !== 8) {
    // CEP de origem: endereço cadastrado da loja (o dígito é extraído do texto).
    originCep = String(settings.getString('shipping_pickup_address') || '').replace(/\D/g, '')
    if (originCep.length < 8) originCep = ''
  }
  if (originCep.length !== 8)
    return e.json(200, {
      ok: false,
      configured: true,
      quotes: [],
      message:
        'Cadastre o CEP de origem da loja no endereço de retirada (Configurações → Frete e Entrega) para consultar o Melhor Envio.',
    })

  const products = Array.isArray(body.products) ? body.products : []
  const payloadProducts = []
  for (let i = 0; i < products.length; i++) {
    const item = products[i] || {}
    const width = Math.max(1, Number(item.width || 10))
    const height = Math.max(1, Number(item.height || 10))
    const length = Math.max(1, Number(item.length || 15))
    payloadProducts.push({
      id: String(i + 1),
      width: width,
      height: height,
      length: length,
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
    console.error('Melhor Envio quote request failed', networkError)
    return e.json(200, {
      ok: false,
      configured: true,
      quotes: [],
      message:
        'Não foi possível consultar as cotações do Melhor Envio agora. Tente novamente ou escolha outra opção de entrega.',
    })
  }
  if (response.statusCode < 200 || response.statusCode >= 300 || !response.json) {
    console.error('Melhor Envio quote error', response.statusCode, response.raw)
    return e.json(200, {
      ok: false,
      configured: true,
      quotes: [],
      message:
        'O Melhor Envio não retornou cotações (HTTP ' +
        response.statusCode +
        '). Escolha outra opção de entrega para concluir o pedido.',
    })
  }

  // Resposta da API: array com {id, price, custom_price, company:{name}, delivery_time,
  // delivery_range:{max}} por serviço. Filtra serviços sem preço.
  const raw = Array.isArray(response.json) ? response.json : []
  const quotes = []
  for (let i = 0; i < raw.length && quotes.length < 20; i++) {
    const entry = raw[i] || {}
    const price = Number(entry.custom_price != null ? entry.custom_price : entry.price || 0)
    if (!(price > 0)) continue
    const company = (entry.company && (entry.company.name || entry.company.real_name)) || ''
    const serviceName = entry.name || ''
    let days = 0
    if (entry.delivery_time) days = Math.ceil(Number(entry.delivery_time) / 86400)
    else if (entry.delivery_range && Number(entry.delivery_range.max) > 0)
      days = Number(entry.delivery_range.max)
    quotes.push({
      id: String(entry.id || i),
      label: (company ? company + ' — ' : '') + serviceName,
      company: String(company),
      service: String(serviceName),
      price: Math.round((price + Number.EPSILON) * 100) / 100,
      days: days,
      deliveryTime: Number(entry.delivery_time || 0),
    })
  }

  return e.json(200, {
    ok: quotes.length > 0,
    configured: true,
    quotes: quotes,
    message:
      quotes.length > 0
        ? ''
        : 'Nenhuma cotação disponível para este CEP. Escolha outra opção de entrega.',
  })
})

routerAdd('GET', '/backend/v1/angelo/config', (e) => {
  const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
  if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
  const settings = rows[0]
  // No JSVM records não têm .collectionId como propriedade (vinha "undefined"
  // e a URL do arquivo ficava /api/files/undefined/... com 404). O id da
  // coleção vem de record.collection().id.
  const fileUrl = function (fieldName) {
    const file = settings.getString(fieldName)
    if (file === '') return ''
    return '/api/files/' + settings.collection().id + '/' + settings.id + '/' + file
  }
  // Versão do arquivo de identidade: o updated do registro muda a cada save e
  // vira ?v= nas URLs de logo/favicon, derrotando o cache teimoso do navegador.
  const version = settings.getString('updated')
  // ===== Frete e entrega: estado das 3 opções (o token NUNCA é devolvido) ==
  const meEnvToken = String($os.getenv('MELHOR_ENVIO_TOKEN') || '').trim()
  const meConfigured =
    meEnvToken !== '' || String(settings.getString('melhor_envio_token') || '').trim() !== ''
  return e.json(200, {
    version: version,
    cashbackPercent: settings.getFloat('cashback_percent'),
    cashbackMaxUsePercent: settings.getFloat('cashback_max_use_percent'),
    minimumOrder: settings.getFloat('minimum_order'),
    paymentConfigured: settings.getString('mercadopago_access_token') !== '',
    whatsapp: settings.getString('whatsapp'),
    siteLogo: fileUrl('site_logo'),
    siteFavicon: fileUrl('site_favicon'),
    shipping: {
      pickupEnabled: settings.getBool('shipping_pickup_enabled'),
      localEnabled: settings.getBool('shipping_local_enabled'),
      melhorEnvioEnabled: settings.getBool('shipping_melhor_envio_enabled'),
      melhorEnvioConfigured: meConfigured,
      pickupAddress: settings.getString('shipping_pickup_address'),
    },
  })
})

routerAdd('POST', '/backend/v1/angelo/coupon', (e) => {
  const info = e.requestInfo()
  const subtotal = Math.max(0, Number(info.body.subtotal || 0))
  const normalized = String(info.body.code || '')
    .trim()
    .toUpperCase()
  if (!/^[A-Z0-9_-]{2,40}$/.test(normalized)) throw new BadRequestError('Código de cupom inválido')

  const rows = e.app.findRecordsByFilter('coupons', "code = '" + normalized + "'", '', 1, 0)
  if (rows.length === 0) throw new BadRequestError('Cupom não encontrado')
  const coupon = rows[0]
  if (!coupon.getBool('active')) throw new BadRequestError('Este cupom está inativo')
  if (subtotal < coupon.getFloat('min_order')) {
    throw new BadRequestError(
      'Este cupom exige um pedido mínimo de R$ ' +
        coupon.getFloat('min_order').toFixed(2).replace('.', ','),
    )
  }
  const expiresAt = coupon.getString('expires_at')
  if (expiresAt && new Date(expiresAt).getTime() < Date.now())
    throw new BadRequestError('Este cupom expirou')
  const limit = coupon.getInt('usage_limit')
  if (limit > 0 && coupon.getInt('used_count') >= limit)
    throw new BadRequestError('Este cupom atingiu o limite de usos')

  let discount =
    coupon.getString('type') === 'percent'
      ? (subtotal * coupon.getFloat('value')) / 100
      : coupon.getFloat('value')
  discount = Math.round((Math.min(subtotal, discount) + Number.EPSILON) * 100) / 100
  return e.json(200, {
    code: normalized,
    discount: discount,
    type: coupon.getString('type'),
    value: coupon.getFloat('value'),
  })
})

routerAdd(
  'POST',
  '/backend/v1/angelo/checkout',
  (e) => {
    const info = e.requestInfo()
    const body = info.body || {}
    const requestedItems = Array.isArray(body.items) ? body.items : []
    if (requestedItems.length === 0) throw new BadRequestError('Seu carrinho está vazio')
    if (requestedItems.length > 50) throw new BadRequestError('Carrinho com itens demais')
    if (body.paymentMethod !== 'pix' && body.paymentMethod !== 'card')
      throw new BadRequestError('Forma de pagamento inválida')

    const customer = e.auth
    const settingsRows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (settingsRows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = settingsRows[0]
    const items = []
    let subtotal = 0

    for (let i = 0; i < requestedItems.length; i++) {
      const requested = requestedItems[i]
      // Quantidade decimal (ex.: 2,5 m de impressão): arredonda a 3 casas em
      // vez de truncar para inteiro — mas APENAS para produtos vendidos por m².
      // Nas demais unidades a quantidade é forçada a inteiro.
      let quantity = Math.round((Number(requested.quantity || 0) + Number.EPSILON) * 1000) / 1000
      if (!requested.productId || quantity <= 0 || quantity > 1000)
        throw new BadRequestError('Um item do carrinho é inválido')

      let product
      try {
        product = e.app.findRecordById('products', String(requested.productId))
      } catch (_) {
        throw new BadRequestError('Um produto do carrinho não está mais disponível')
      }
      if (!product.getBool('active'))
        throw new BadRequestError(product.getString('name') + ' não está disponível')

      // Quantidade fracionada (2,5) só vale para produtos vendidos por m²
      // (pricing_type = metro_quadrado): nas demais unidades arredonda para
      // inteiro, vindo o valor de onde vier.
      // O arredondamento final da quantidade depende da unidade da opção escolhida.

      // Catálogo de opções de personalização do produto (variant_options: array
      // de {label, options:[{label, price}]}). O preço de CADA adicional vem
      // SEMPRE deste cadastro — nunca do valor enviado pelo cliente.
      const rawVariantOptions = product.getString('variant_options')
      const variantOptions =
        rawVariantOptions && rawVariantOptions !== 'null' ? JSON.parse(rawVariantOptions) : []
      if (!Array.isArray(variantOptions)) throw new BadRequestError('Opções do produto inválidas')
      // Opções escolhidas em tipos de variação personalizados do produto
      // (ex.: Quantidade, Acabamento, Tamanho, Material, Cor). O adicional de
      // cada uma é buscado no cadastro do produto (nunca confia no cliente).
      let chosenOptions = []
      let optionExtras = 0
      if (requested.options && typeof requested.options === 'object') {
        const rawOptions = Array.isArray(requested.options) ? requested.options : []
        // Limite alto de segurança: com multi-seleção (várias opções do mesmo
        // tipo marcadas), o cliente pode enviar mais escolhas por item.
        for (let o = 0; o < rawOptions.length && o < 30; o++) {
          const label = String(rawOptions[o].label || '')
            .trim()
            .slice(0, 60)
          const value = String(rawOptions[o].value || '')
            .trim()
            .slice(0, 120)
          if (!label || !value) continue
          // Mesma opção enviada duas vezes não soma o adicional em dobro.
          let duplicate = false
          for (let d = 0; d < chosenOptions.length; d++) {
            if (chosenOptions[d].label === label && chosenOptions[d].value === value)
              duplicate = true
          }
          if (duplicate) continue
          let price = 0
          for (let t = 0; t < variantOptions.length; t++) {
            const type = variantOptions[t] || {}
            if (
              String(type.label || '')
                .trim()
                .toLowerCase() !== label.toLowerCase()
            )
              continue
            const typeOptions = Array.isArray(type.options) ? type.options : []
            for (let k = 0; k < typeOptions.length; k++) {
              const candidate = typeOptions[k] || {}
              if (
                String(candidate.label || '')
                  .trim()
                  .toLowerCase() !== value.toLowerCase()
              )
                continue
              // Formato legado: opção pode ser uma string simples (sem preço).
              price =
                typeof candidate === 'object' && candidate !== null
                  ? Number(candidate.price || 0)
                  : 0
              break
            }
            break
          }
          optionExtras += price
          chosenOptions.push({ label: label, value: value, price: price })
        }
      }
      // Unidade definida na opção escolhida (compatível com produtos legados).
      let selectedBillingOption = null
      for (let c = 0; c < chosenOptions.length; c++) {
        for (let t = 0; t < variantOptions.length; t++) {
          const type = variantOptions[t] || {}
          if (
            String(type.label || '')
              .trim()
              .toLowerCase() !== chosenOptions[c].label.toLowerCase()
          )
            continue
          const opts = Array.isArray(type.options) ? type.options : []
          for (let k = 0; k < opts.length; k++) {
            const candidate = opts[k] || {}
            if (
              String(candidate.label || '')
                .trim()
                .toLowerCase() === chosenOptions[c].value.toLowerCase() &&
              candidate.unit_type
            ) {
              if (
                selectedBillingOption &&
                (selectedBillingOption.unit_type !== candidate.unit_type ||
                  selectedBillingOption.pricing_type !== candidate.pricing_type)
              )
                throw new BadRequestError('Escolha opções com o mesmo tipo de unidade.')
              selectedBillingOption = candidate
            }
          }
        }
      }
      const unitType =
        selectedBillingOption?.unit_type || product.getString('unit_type') || 'unidade'
      const pricingType =
        selectedBillingOption?.pricing_type || product.getString('pricing_type') || 'unitario'
      const isMeter =
        unitType === 'metro' ||
        pricingType === 'metragem_linear' ||
        pricingType === 'metro_quadrado'
      const allowDecimalQty = pricingType === 'metro_quadrado'
      if (!allowDecimalQty) quantity = Math.round(quantity)
      const minMeasurement = Number(
        selectedBillingOption?.min_measurement || product.getFloat('min_measurement') || 0.1,
      )
      let measurement = requested.measurement ? Number(requested.measurement) : 1
      let width = requested.width ? Number(requested.width) : 0
      let height = requested.height ? Number(requested.height) : 0
      if (isMeter && pricingType === 'metro_quadrado') {
        if (!(width > 0 && height > 0))
          throw new BadRequestError('Informe largura e altura para calcular a área em m².')
        measurement = Math.round((width * height + Number.EPSILON) * 1000) / 1000
      }
      if (isMeter) {
        if (measurement < minMeasurement) measurement = minMeasurement
        measurement = Math.round((measurement + Number.EPSILON) * 1000) / 1000
      } else measurement = 1

      // Variação OBRIGATÓRIA: tipo com required = true exige ao menos uma opção
      // escolhida. A loja valida no cliente, mas chamadas diretas à API passam
      // sem o bloqueio da UI — aqui a regra é aplicada no servidor também.
      for (let t = 0; t < variantOptions.length; t++) {
        const type = variantOptions[t] || {}
        if (type.required !== true) continue
        const typeLabel = String(type.label || '').trim()
        if (!typeLabel) continue
        let chosen = false
        for (let c = 0; c < chosenOptions.length; c++) {
          if (
            String(chosenOptions[c].label || '')
              .trim()
              .toLowerCase() === typeLabel.toLowerCase()
          ) {
            chosen = true
            break
          }
        }
        if (!chosen)
          throw new BadRequestError(
            'Escolha uma opção de ' +
              typeLabel +
              ' em ' +
              product.getString('name') +
              ' para continuar.',
          )
      }
      // Variação de ESCOLHA ÚNICA (type !== 'multiple', inclusive cadastros antigos
      // sem o campo) aceita no máximo uma opção por pedido.
      for (let t = 0; t < variantOptions.length; t++) {
        const singleType = variantOptions[t] || {}
        if (singleType.type === 'multiple') continue
        const singleLabel = String(singleType.label || '')
          .trim()
          .toLowerCase()
        if (!singleLabel) continue
        let picks = 0
        for (let c = 0; c < chosenOptions.length; c++) {
          if (
            String(chosenOptions[c].label || '')
              .trim()
              .toLowerCase() === singleLabel
          )
            picks++
        }
        if (picks > 1)
          throw new BadRequestError(
            'Escolha apenas uma opção de ' + String(singleType.label || '') + '.',
          )
      }
      optionExtras = Math.round((optionExtras + Number.EPSILON) * 100) / 100

      // Regra de preço: se o produto tem QUALQUER variação com preço > 0, cobra-se
      // SOMENTE variação + adicionais (base_price ignorado — produtos novos são
      // gravados com base 0). Produto antigo sem nenhuma variação com preço
      // continua cobrando o base_price. Mesma regra do carrinho (chargeBasePrice).
      let hasPricedVariant = false
      for (let t = 0; t < variantOptions.length && !hasPricedVariant; t++) {
        const typeOptions = Array.isArray(variantOptions[t].options)
          ? variantOptions[t].options
          : []
        for (let k = 0; k < typeOptions.length; k++) {
          const p =
            typeof typeOptions[k] === 'object' && typeOptions[k] !== null
              ? Number(typeOptions[k].price || 0)
              : 0
          if (p > 0) {
            hasPricedVariant = true
            break
          }
        }
      }
      const startingPrice = hasPricedVariant ? 0 : product.getFloat('base_price')

      // O adicional por opção é um valor fixo POR PEÇA (não multiplicado pela
      // metragem): entra somado ao preço de partida do produto.
      const unitPrice = Math.round((startingPrice + optionExtras + Number.EPSILON) * 100) / 100

      // For meter items, lineTotal = (unitPrice * measurement) * quantity
      const effectiveUnitTotal = isMeter
        ? Math.round((unitPrice * measurement + Number.EPSILON) * 100) / 100
        : unitPrice
      const lineTotal = Math.round((effectiveUnitTotal * quantity + Number.EPSILON) * 100) / 100
      subtotal = Math.round((subtotal + lineTotal + Number.EPSILON) * 100) / 100

      const unitLabel = isMeter
        ? pricingType === 'metro_quadrado'
          ? 'm²'
          : 'm'
        : selectedBillingOption && unitType === 'unidade'
          ? 'un.'
          : product.getString('unit') || 'un.'

      items.push({
        product_id: product.id,
        name: product.getString('name'),
        image_url: product.getString('image_url'),
        quantity: quantity,
        unit_price: unitPrice,
        line_total: lineTotal,
        unit_type: unitType,
        pricing_type: pricingType,
        measurement: isMeter ? measurement : undefined,
        unit_label: unitLabel,
        width: isMeter && pricingType === 'metro_quadrado' ? width : undefined,
        height: isMeter && pricingType === 'metro_quadrado' ? height : undefined,
        options: chosenOptions,
      })
    }

    let couponCode = ''
    let couponDiscount = 0
    let couponRecord = null
    const normalizedCoupon = String(body.couponCode || '')
      .trim()
      .toUpperCase()
    if (normalizedCoupon) {
      if (!/^[A-Z0-9_-]{2,40}$/.test(normalizedCoupon))
        throw new BadRequestError('Código de cupom inválido')
      const couponRows = e.app.findRecordsByFilter(
        'coupons',
        "code = '" + normalizedCoupon + "'",
        '',
        1,
        0,
      )
      if (couponRows.length === 0) throw new BadRequestError('Cupom não encontrado')
      couponRecord = couponRows[0]
      if (!couponRecord.getBool('active')) throw new BadRequestError('Este cupom está inativo')
      if (subtotal < couponRecord.getFloat('min_order'))
        throw new BadRequestError('Este cupom exige um pedido mínimo maior')
      const expiresAt = couponRecord.getString('expires_at')
      if (expiresAt && new Date(expiresAt).getTime() < Date.now())
        throw new BadRequestError('Este cupom expirou')
      const usageLimit = couponRecord.getInt('usage_limit')
      if (usageLimit > 0 && couponRecord.getInt('used_count') >= usageLimit)
        throw new BadRequestError('Este cupom atingiu o limite de usos')
      const rawDiscount =
        couponRecord.getString('type') === 'percent'
          ? (subtotal * couponRecord.getFloat('value')) / 100
          : couponRecord.getFloat('value')
      couponDiscount = Math.round((Math.min(subtotal, rawDiscount) + Number.EPSILON) * 100) / 100
      couponCode = normalizedCoupon
    }

    const afterCoupon =
      Math.round((Math.max(0, subtotal - couponDiscount) + Number.EPSILON) * 100) / 100
    const availableCashback = customer.getFloat('cashback_balance')
    const maxCashbackUse =
      Math.round(
        ((afterCoupon * settings.getFloat('cashback_max_use_percent')) / 100 + Number.EPSILON) *
          100,
      ) / 100
    const requestedCashback = body.useCashback
      ? Number(body.cashbackAmount || availableCashback)
      : 0
    const cashbackUsed =
      Math.round(
        (Math.max(0, Math.min(availableCashback, maxCashbackUse, requestedCashback)) +
          Number.EPSILON) *
          100,
      ) / 100
    const total = Math.round((Math.max(0, afterCoupon - cashbackUsed) + Number.EPSILON) * 100) / 100
    if (total < settings.getFloat('minimum_order'))
      throw new BadRequestError(
        'O pedido mínimo é de R$ ' +
          settings.getFloat('minimum_order').toFixed(2).replace('.', ','),
      )

    // ===== Frete e entrega — RECALCULADO no servidor ========================
    // Mesma lógica da rota de cotação em angelo_shipping.pb.js: o navegador
    // envia só a ESCOLHA (method/cep/endereço/quoteId); o preço vem SEMPRE das
    // zonas cadastradas (shipping_zones), do store_settings ou da API do
    // Melhor Envio — nunca do valor enviado pelo cliente.
    const shippingBody = body.shipping && typeof body.shipping === 'object' ? body.shipping : {}
    const shippingMethodIn = String(shippingBody.method || '').trim()
    const shippingCepIn = String(shippingBody.cep || '').replace(/\D/g, '')
    const anyShippingEnabled =
      settings.getBool('shipping_pickup_enabled') ||
      settings.getBool('shipping_local_enabled') ||
      settings.getBool('shipping_melhor_envio_enabled')

    let shippingRounded = 0
    let shippingLabel = ''
    let shippingZoneName = ''
    let shippingQuoteJson = null
    let shippingAddressText = ''

    if (shippingMethodIn !== '') {
      if (!anyShippingEnabled)
        throw new BadRequestError('Esta loja não está oferecendo entrega no momento')

      if (shippingMethodIn === 'pickup') {
        if (!settings.getBool('shipping_pickup_enabled'))
          throw new BadRequestError('A retirada na loja não está disponível')
        shippingLabel = 'Retirada na loja'
        shippingRounded = 0
        shippingAddressText = String(settings.getString('shipping_pickup_address') || '')
          .trim()
          .slice(0, 300)
      } else if (shippingMethodIn === 'local') {
        if (!settings.getBool('shipping_local_enabled'))
          throw new BadRequestError('A entrega local não está disponível')
        if (shippingCepIn.length !== 8)
          throw new BadRequestError('Informe um CEP válido com 8 dígitos para a entrega local')
        shippingAddressText = String(shippingBody.address || '')
          .trim()
          .slice(0, 300)

        // Faixa vencedora: a de MENOR preço que atende este CEP/bairro/cidade.
        let zoneRows = []
        try {
          zoneRows = e.app.findRecordsByFilter('shipping_zones', 'active = true', 'price', 200, 0)
        } catch (_) {}
        let districtIn = String(shippingBody.district || '')
          .trim()
          .toLowerCase()
        let cityIn = String(shippingBody.city || '')
          .trim()
          .toLowerCase()
        if (!districtIn && shippingBody.address)
          districtIn = String(shippingBody.address).trim().toLowerCase()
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
            match = shippingCepIn >= cepStart && shippingCepIn <= cepEnd
          } else if (zDistrict && districtIn && districtIn.indexOf(zDistrict) !== -1) {
            match = true
          } else if (zCity && cityIn && cityIn.indexOf(zCity) !== -1) {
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
          shippingZoneName = best.getString('name')
          const price = best.getFloat('price')
          const freeFrom = best.getFloat('free_from')
          // Regra de GRÁTIS: faixa com preço 0 ou pedido >= free_from da faixa
          // (mesma base usada na cotação exibida no checkout: subtotal pós-cupom).
          if (price <= 0 || (freeFrom > 0 && afterCoupon >= freeFrom)) {
            shippingRounded = 0
            shippingLabel = 'Entrega grátis'
          } else {
            shippingRounded = Math.round((price + Number.EPSILON) * 100) / 100
            shippingLabel = 'Entrega local — ' + shippingZoneName
          }
        } else {
          // Sem faixa: cai no preço fixo da Entrega Local (se houver).
          const localPrice = settings.getFloat('shipping_local_price')
          if (localPrice > 0) {
            shippingRounded = Math.round((localPrice + Number.EPSILON) * 100) / 100
            shippingLabel = 'Entrega local'
          } else {
            shippingRounded = 0
            shippingLabel = 'Entrega grátis'
          }
        }
      } else if (shippingMethodIn === 'melhor_envio') {
        if (!settings.getBool('shipping_melhor_envio_enabled'))
          throw new BadRequestError('O Melhor Envio não está disponível')
        if (shippingCepIn.length !== 8)
          throw new BadRequestError('Informe um CEP válido com 8 dígitos para o envio')
        const quoteIdIn = String(shippingBody.quoteId || '').trim()
        if (!quoteIdIn) throw new BadRequestError('Escolha uma opção de envio do Melhor Envio')

        // Token do banco (colado no painel) tem prioridade; o secret é o fallback.
        const dbToken = String(settings.getString('melhor_envio_token') || '').trim()
        const envToken = String($os.getenv('MELHOR_ENVIO_TOKEN') || '').trim()
        const token = dbToken || envToken
        if (!token)
          throw new BadRequestError(
            'O Melhor Envio não está configurado no servidor. Escolha outra opção de entrega.',
          )
        const isSandbox = /^test_|_test$/i.test(token) || token.indexOf('sandbox') !== -1
        const apiUrl = isSandbox
          ? 'https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate'
          : 'https://www.melhorenvio.com.br/api/v2/me/shipment/calculate'
        let originCep = String(settings.getString('shipping_pickup_address') || '').replace(
          /\D/g,
          '',
        )
        if (originCep.length !== 8)
          throw new BadRequestError(
            'Cadastre o CEP de origem da loja no endereço de retirada (Configurações → Frete e Entrega).',
          )

        const payloadProducts = []
        for (let i = 0; i < items.length; i++) {
          payloadProducts.push({
            id: String(i + 1),
            width: Math.max(1, Number(items[i].width || 10)),
            height: Math.max(1, Number(items[i].height || 10)),
            length: 15,
            weight: 0.3,
            insurance_value: Math.max(0, Number(items[i].line_total || 0)),
            quantity: Math.max(1, Math.round(Number(items[i].quantity || 1))),
          })
        }

        let meResponse
        try {
          meResponse = $http.send({
            url:
              apiUrl +
              '?from=' +
              encodeURIComponent(originCep) +
              '&to=' +
              encodeURIComponent(shippingCepIn),
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token,
              'User-Agent': 'AngeloDesign/1.0',
            },
            body: JSON.stringify({
              from: { postal_code: originCep },
              to: { postal_code: shippingCepIn },
              products: payloadProducts,
            }),
            timeout: 25,
          })
        } catch (meNetworkError) {
          console.error('Melhor Envio checkout recalc failed', meNetworkError)
          throw new BadRequestError(
            'Não foi possível confirmar o frete do Melhor Envio agora. Tente novamente.',
          )
        }
        if (
          meResponse.statusCode < 200 ||
          meResponse.statusCode >= 300 ||
          !meResponse.json ||
          !Array.isArray(meResponse.json)
        ) {
          console.error('Melhor Envio checkout recalc error', meResponse.statusCode, meResponse.raw)
          throw new BadRequestError(
            'O Melhor Envio não confirmou a cotação escolhida. Recalcule o frete e tente novamente.',
          )
        }

        // O preço vem SEMPRE da resposta da API — nunca do navegador.
        const meRaw = meResponse.json
        let chosen = null
        for (let i = 0; i < meRaw.length; i++) {
          const entry = meRaw[i] || {}
          const price = Number(entry.custom_price != null ? entry.custom_price : entry.price || 0)
          if (!(price > 0)) continue
          if (String(entry.id || '') === quoteIdIn) {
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
          throw new BadRequestError(
            'A opção de envio escolhida não está mais disponível. Recalcule o frete.',
          )

        shippingRounded = chosen.price
        shippingLabel = chosen.label
        shippingQuoteJson = chosen

        // Frete grátis por localidade também se aplica ao Melhor Envio: se o
        // subtotal atinge o free_from de uma faixa que atende este CEP, zera.
        let meZoneRows = []
        try {
          meZoneRows = e.app.findRecordsByFilter('shipping_zones', 'active = true', 'price', 200, 0)
        } catch (_) {}
        for (let i = 0; i < meZoneRows.length; i++) {
          const z = meZoneRows[i]
          const cepStart = z.getString('cep_start').replace(/\D/g, '')
          const cepEnd = z.getString('cep_end').replace(/\D/g, '')
          const freeFrom = z.getFloat('free_from')
          const matchesCep =
            cepStart.length === 8 &&
            cepEnd.length === 8 &&
            shippingCepIn >= cepStart &&
            shippingCepIn <= cepEnd
          if (matchesCep && freeFrom > 0 && afterCoupon >= freeFrom) {
            shippingRounded = 0
            shippingLabel = 'Entrega grátis'
            shippingZoneName = z.getString('name')
            break
          }
        }
      } else {
        throw new BadRequestError('Opção de frete inválida')
      }
    } else if (anyShippingEnabled) {
      // Entrega obrigatória quando há qualquer opção ativa no painel.
      throw new BadRequestError('Escolha uma opção de entrega para concluir o pedido.')
    }

    const grandTotal = Math.round((total + shippingRounded + Number.EPSILON) * 100) / 100

    const customerName = String(body.customerName || customer.getString('name') || '').trim()
    const customerPhone = String(body.customerPhone || customer.getString('phone') || '').trim()
    const customerEmail = customer.getString('email')
    if (customerName.length < 2) throw new BadRequestError('Informe o nome do cliente')
    if (customerPhone.replace(/\D/g, '').length < 10)
      throw new BadRequestError('Informe um telefone válido')

    const configured = settings.getString('mercadopago_access_token') !== ''
    const orders = e.app.findCollectionByNameOrId('orders')
    const order = new Record(orders)
    const orderNumber =
      'AD-' + new Date().getFullYear() + '-' + $security.randomString(6).toUpperCase()
    order.set('order_number', orderNumber)
    order.set('customer', customer.id)
    order.set('customer_name', customerName)
    order.set('customer_email', customerEmail)
    order.set('customer_phone', customerPhone)
    order.set('items', items)
    order.set('subtotal', subtotal)
    order.set('discount_amount', couponDiscount)
    order.set('cashback_used', cashbackUsed)
    // Total COBRADO = produtos + frete recalculado no servidor.
    order.set('total', grandTotal)
    order.set(
      'cashback_earned',
      Math.round(((total * settings.getFloat('cashback_percent')) / 100 + Number.EPSILON) * 100) /
        100,
    )
    order.set('coupon_code', couponCode)
    order.set('payment_method', body.paymentMethod)
    order.set('payment_status', configured ? 'pendente' : 'demonstracao')
    order.set('status', 'novo')
    order.set(
      'notes',
      String(body.notes || '')
        .trim()
        .slice(0, 2000),
    )
    // Dados de entrega escolhidos no checkout (preço JÁ validado acima).
    order.set('shipping_method', shippingMethodIn)
    order.set('shipping_label', shippingLabel)
    order.set('shipping_price', shippingRounded)
    order.set('shipping_address', shippingAddressText)
    order.set('shipping_cep', shippingMethodIn === 'pickup' ? '' : shippingCepIn)
    order.set('shipping_zone', shippingZoneName)
    order.set('shipping_quote', shippingQuoteJson)
    e.app.save(order)

    const textLines = [
      'Olá, Angelo Design! Acabei de fazer o pedido ' + orderNumber + '.',
      '',
      'Itens:',
    ]
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      const meterInfo =
        it.measurement && it.unit_type === 'metro'
          ? ' (' + it.measurement + ' ' + (it.unit_label || 'm') + ')'
          : ''
      textLines.push(
        '• ' +
          it.quantity +
          'x ' +
          it.name +
          meterInfo +
          (Array.isArray(it.options) && it.options.length > 0
            ? ' | ' +
              it.options
                .map(function (opt) {
                  return (
                    opt.label +
                    ': ' +
                    opt.value +
                    (Number(opt.price || 0) > 0
                      ? ' (+R$ ' + Number(opt.price).toFixed(2).replace('.', ',') + ')'
                      : '')
                  )
                })
                .join(', ')
            : ''),
      )
    }
    textLines.push('')
    if (shippingMethodIn) {
      textLines.push(
        'Entrega: ' +
          (shippingLabel || shippingMethodIn) +
          (shippingRounded > 0
            ? ' — R$ ' + shippingRounded.toFixed(2).replace('.', ',')
            : ' — grátis'),
      )
      if (shippingAddressText) textLines.push('Endereço: ' + shippingAddressText)
      if (shippingMethodIn !== 'pickup' && shippingCepIn.length === 8)
        textLines.push('CEP: ' + shippingCepIn)
    }
    textLines.push('Total: R$ ' + grandTotal.toFixed(2).replace('.', ','))
    textLines.push('Pagamento: ' + (body.paymentMethod === 'pix' ? 'Pix' : 'Cartão'))
    textLines.push('Cliente: ' + customerName)
    const whatsappUrl =
      'https://wa.me/' +
      settings.getString('whatsapp') +
      '?text=' +
      encodeURIComponent(textLines.join('\n'))

    if (!configured) {
      return e.json(200, {
        demo: true,
        orderId: order.id,
        orderNumber: orderNumber,
        total: grandTotal,
        whatsappUrl: whatsappUrl,
        message: 'Pedido registrado em modo de demonstração. Nenhuma cobrança foi realizada.',
      })
    }

    const backendUrl = $os.getenv('PB_INSTANCE_URL')
    const siteUrl = $os.getenv('SITE_URL')
    const excludedTypes =
      body.paymentMethod === 'pix'
        ? [{ id: 'credit_card' }, { id: 'debit_card' }, { id: 'ticket' }, { id: 'atm' }]
        : [{ id: 'ticket' }, { id: 'atm' }, { id: 'bank_transfer' }]
    const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0)
    // O Checkout Pro valida o formato do telefone do pagador: sem o
    // area_code separado o campo é descartado e, dependendo do fluxo, isso
    // deixa o checkout hospedado do Mercado Pago em estado inválido (os
    // botões "Pagar" e "Gerar código Pix" ficam desabilitados). Envia o
    // número com o DDD separado.
    const payerDigits = customerPhone.replace(/\D/g, '')
    const payerAreaCode = payerDigits.length >= 10 ? payerDigits.slice(0, 2) : ''
    const payerLocalNumber = payerDigits.length >= 10 ? payerDigits.slice(2) : payerDigits
    // Preferência: produtos em uma linha e o FRETE em linha separada (o valor
    // do frete vem do recálculo server-side, nunca do navegador).
    const preferenceItems = [
      {
        id: order.id,
        title: 'Pedido ' + orderNumber + ' — Angelo Design',
        description:
          totalUnits +
          (totalUnits === 1 ? ' item personalizado' : ' itens personalizados') +
          (couponCode ? ' • cupom ' + couponCode : ''),
        quantity: 1,
        unit_price: total,
        currency_id: 'BRL',
      },
    ]
    if (shippingRounded > 0) {
      preferenceItems.push({
        id: 'frete-' + order.id,
        title: 'Frete — ' + (shippingLabel || 'Entrega'),
        description: shippingAddressText || (shippingCepIn ? 'CEP ' + shippingCepIn : ''),
        quantity: 1,
        unit_price: shippingRounded,
        currency_id: 'BRL',
      })
    }

    const preference = {
      items: preferenceItems,
      payer: {
        name: customerName,
        email: customerEmail,
        phone: { area_code: payerAreaCode, number: payerLocalNumber },
      },
      payment_methods: { excluded_payment_types: excludedTypes, installments: 12 },
      external_reference: order.id,
      notification_url: backendUrl + '/backend/v1/angelo/mercadopago/webhook',
      back_urls: {
        success: siteUrl + '/minha-conta?pagamento=aprovado',
        pending: siteUrl + '/minha-conta?pagamento=pendente',
        failure: siteUrl + '/carrinho?pagamento=falhou',
      },
      auto_return: 'approved',
      statement_descriptor: 'ANGELO DESIGN',
    }

    const response = $http.send({
      url: 'https://api.mercadopago.com/checkout/preferences',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + settings.getString('mercadopago_access_token'),
        'Content-Type': 'application/json',
        'X-Idempotency-Key': order.id,
      },
      body: JSON.stringify(preference),
      timeout: 30,
    })
    if (
      response.statusCode < 200 ||
      response.statusCode >= 300 ||
      !response.json ||
      !response.json.init_point
    ) {
      e.app.delete(order)
      console.error('Mercado Pago preference error', response.statusCode, response.raw)
      throw new BadRequestError(
        'Não foi possível iniciar o pagamento. Verifique as credenciais do Mercado Pago no painel.',
      )
    }

    order.set('mp_preference_id', String(response.json.id || ''))
    order.set('payment_url', String(response.json.init_point))
    e.app.save(order)
    return e.json(200, {
      demo: false,
      orderId: order.id,
      orderNumber: orderNumber,
      total: grandTotal,
      paymentUrl: String(response.json.init_point),
      whatsappUrl: whatsappUrl,
    })
  },
  $apis.requireAuth(),
)

routerAdd('POST', '/backend/v1/angelo/mercadopago/webhook', (e) => {
  const info = e.requestInfo()
  const body = info.body || {}
  const paymentId = body.data && body.data.id ? String(body.data.id) : ''
  if (!paymentId || !/^\d+$/.test(paymentId)) return e.json(200, { received: true })

  const settingsRows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
  if (settingsRows.length === 0) return e.json(200, { received: true })
  const settings = settingsRows[0]
  const token = settings.getString('mercadopago_access_token')
  if (!token) return e.json(200, { received: true, demo: true })

  const response = $http.send({
    url: 'https://api.mercadopago.com/v1/payments/' + paymentId,
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token },
    timeout: 30,
  })
  if (response.statusCode !== 200 || !response.json) {
    console.error('Mercado Pago payment lookup error', response.statusCode, response.raw)
    return e.json(200, { received: true })
  }

  const externalReference = String(response.json.external_reference || '')
  if (!externalReference) return e.json(200, { received: true })
  let order
  try {
    order = e.app.findRecordById('orders', externalReference)
  } catch (_) {
    return e.json(200, { received: true })
  }

  const previous = order.getString('payment_status')
  const mpStatus = String(response.json.status || '')
  let status = 'pendente'
  if (mpStatus === 'approved') status = 'aprovado'
  else if (mpStatus === 'rejected') status = 'recusado'
  else if (mpStatus === 'cancelled') status = 'cancelado'
  else if (mpStatus === 'refunded' || mpStatus === 'charged_back') status = 'reembolsado'
  order.set('payment_status', status)
  order.set('mp_payment_id', paymentId)
  e.app.save(order)

  if (status === 'aprovado' && previous !== 'aprovado') {
    // Pagamento CONFIRMADO: esvazia o carrinho do cliente AQUI (e não mais na
    // criação do pedido no checkout). Enquanto o pagamento não é aprovado, o
    // carrinho permanece com os itens para o cliente tentar pagar depois.
    // O PocketBase rejeita gravar `items: []` (campo obrigatório), então a
    // forma correta de esvaziar é remover o registro do carrinho.
    try {
      const cartRows = e.app.findRecordsByFilter(
        'carts',
        "customer = '" + order.getString('customer') + "'",
        '',
        1,
        0,
      )
      for (let c = 0; c < cartRows.length; c++) {
        try {
          e.app.delete(cartRows[c])
        } catch (deleteError) {
          console.error('Cart delete after payment failed', deleteError)
        }
      }
    } catch (error) {
      console.error('Cart cleanup after payment failed', error)
    }

    try {
      const customer = e.app.findRecordById('_pb_users_auth_', order.getString('customer'))
      const newBalance = Math.max(
        0,
        customer.getFloat('cashback_balance') -
          order.getFloat('cashback_used') +
          order.getFloat('cashback_earned'),
      )
      customer.set('cashback_balance', Math.round((newBalance + Number.EPSILON) * 100) / 100)
      e.app.save(customer)
    } catch (error) {
      console.error('Cashback update failed', error)
    }

    const couponCode = order.getString('coupon_code')
    if (couponCode) {
      const couponRows = e.app.findRecordsByFilter(
        'coupons',
        "code = '" + couponCode + "'",
        '',
        1,
        0,
      )
      if (couponRows.length > 0) {
        couponRows[0].set('used_count', couponRows[0].getInt('used_count') + 1)
        e.app.save(couponRows[0])
      }
    }

    const rawItems = order.getString('items')
    const items = rawItems && rawItems !== 'null' ? JSON.parse(rawItems) : []
    for (let i = 0; i < items.length; i++) {
      try {
        const product = e.app.findRecordById('products', items[i].product_id)
        // Produtos ilimitados não consomem estoque.
        if (product.getBool('unlimited_stock')) continue
        product.set(
          'stock_quantity',
          Math.max(0, product.getFloat('stock_quantity') - Number(items[i].quantity || 0)),
        )
        e.app.save(product)
      } catch (error) {
        console.error('Stock update failed', error)
      }
    }

    try {
      const entries = e.app.findCollectionByNameOrId('financial_entries')
      const entry = new Record(entries)
      entry.set('description', 'Venda ' + order.getString('order_number'))
      entry.set('type', 'entrada')
      entry.set('category', 'Vendas')
      entry.set('amount', order.getFloat('total'))
      entry.set('entry_date', new Date().toISOString())
      entry.set('status', 'realizado')
      entry.set('order', order.id)
      e.app.save(entry)
    } catch (error) {
      console.error('Financial entry creation failed', error)
    }
  }

  return e.json(200, { received: true })
})

// Share preview endpoint for social media and WhatsApp crawlers
// Intercepts /backend/v1/angelo/share/{identifier} and /produto/{identifier}
routerAdd('GET', '/backend/v1/angelo/share/{identifier}', (e) => {
  const identifier = String(e.request.pathValue('identifier') || '').trim()
  const siteUrl = $os.getenv('SITE_URL') || ''

  if (!identifier) {
    return e.redirect(302, siteUrl ? siteUrl + '/loja' : '/')
  }

  let product = null
  try {
    const slugRows = e.app.findRecordsByFilter(
      'products',
      "slug = '" + identifier.replace(/'/g, "''") + "'",
      '',
      1,
      0,
    )
    if (slugRows.length > 0) {
      product = slugRows[0]
    }
  } catch (_) {}

  if (!product) {
    try {
      product = e.app.findRecordById('products', identifier)
    } catch (_) {}
  }

  if (!product) {
    return e.redirect(302, siteUrl ? siteUrl + '/loja' : '/loja')
  }

  const title = (product.getString('name') || 'Produto').replace(/"/g, '&quot;')
  const rawDesc =
    product.getString('short_description') ||
    'Personalize e faça seu pedido online na Angelo Design.'
  const description = rawDesc.replace(/"/g, '&quot;')
  // WhatsApp exige og:image com URL absoluta pública: se o produto foi salvo
  // com imagem relativa (ex. /img/foo.png), prefixa com o SITE_URL da loja.
  let imageUrl = product.getString('image_url')
  if (!imageUrl) {
    imageUrl = 'https://img.usecurling.com/p/1200/900?q=graphic-printing&color=purple'
  } else if (imageUrl.indexOf('http://') !== 0 && imageUrl.indexOf('https://') !== 0) {
    imageUrl = (siteUrl || '') + imageUrl
  }
  const targetRedirect = siteUrl
    ? siteUrl + '/produto/' + (product.getString('slug') || product.id)
    : '/produto/' + (product.getString('slug') || product.id)
  const canonicalUrl = siteUrl ? siteUrl + '/produto/' + identifier : '/produto/' + identifier

  const html =
    '<!doctype html>' +
    '<html lang="pt-BR">' +
    '<head>' +
    '<meta charset="UTF-8"/>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0"/>' +
    '<title>' +
    title +
    ' | Angelo Design</title>' +
    '<meta name="description" content="' +
    description +
    '"/>' +
    '<!-- Open Graph / WhatsApp Preview -->' +
    '<meta property="og:type" content="product"/>' +
    '<meta property="og:site_name" content="Angelo Design"/>' +
    '<meta property="og:title" content="' +
    title +
    '"/>' +
    '<meta property="og:description" content="' +
    description +
    '"/>' +
    '<meta property="og:image" content="' +
    imageUrl +
    '"/>' +
    '<meta property="og:image:width" content="1200"/>' +
    '<meta property="og:image:height" content="900"/>' +
    '<meta property="og:url" content="' +
    canonicalUrl +
    '"/>' +
    '<!-- Twitter Card -->' +
    '<meta name="twitter:card" content="summary_large_image"/>' +
    '<meta name="twitter:title" content="' +
    title +
    '"/>' +
    '<meta name="twitter:description" content="' +
    description +
    '"/>' +
    '<meta name="twitter:image" content="' +
    imageUrl +
    '"/>' +
    '<meta http-equiv="refresh" content="0;url=' +
    targetRedirect +
    '"/>' +
    '<script>window.location.replace("' +
    targetRedirect +
    '");</script>' +
    '<style>' +
    'body{font-family:sans-serif;margin:0;padding:40px;background:#16092f;color:#fff;text-align:center;display:flex;align-items:center;justify-content:center;min-height:100vh;box-sizing:border-box;}' +
    '.card{max-width:440px;background:#241246;padding:24px;border-radius:24px;border:1px solid rgba(255,255,255,0.1);box-shadow:0 20px 40px rgba(0,0,0,0.4);}' +
    '.img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:16px;margin-bottom:16px;}' +
    'h1{font-size:22px;margin:0 0 8px;font-weight:800;}' +
    'p{color:rgba(255,255,255,0.7);font-size:14px;line-height:1.5;margin:0 0 20px;}' +
    'a.btn{display:inline-block;background:#e90c8f;color:#fff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px;font-size:14px;}' +
    '</style>' +
    '</head>' +
    '<body>' +
    '<div class="card">' +
    '<img src="' +
    imageUrl +
    '" alt="' +
    title +
    '" class="img"/>' +
    '<h1>' +
    title +
    '</h1>' +
    '<p>' +
    description +
    '</p>' +
    '<a href="' +
    targetRedirect +
    '" class="btn">Abrir produto</a>' +
    '</div>' +
    '</body>' +
    '</html>'

  return e.html(200, html)
})

routerAdd('GET', '/produto/{identifier}', (e) => {
  const identifier = String(e.request.pathValue('identifier') || '').trim()
  const siteUrl = $os.getenv('SITE_URL') || ''

  if (!identifier) {
    return e.redirect(302, siteUrl ? siteUrl + '/loja' : '/')
  }

  let product = null
  try {
    const slugRows = e.app.findRecordsByFilter(
      'products',
      "slug = '" + identifier.replace(/'/g, "''") + "'",
      '',
      1,
      0,
    )
    if (slugRows.length > 0) {
      product = slugRows[0]
    }
  } catch (_) {}

  if (!product) {
    try {
      product = e.app.findRecordById('products', identifier)
    } catch (_) {}
  }

  if (!product) {
    return e.redirect(302, siteUrl ? siteUrl + '/loja' : '/loja')
  }

  const title = (product.getString('name') || 'Produto').replace(/"/g, '&quot;')
  const rawDesc =
    product.getString('short_description') ||
    'Personalize e faça seu pedido online na Angelo Design.'
  const description = rawDesc.replace(/"/g, '&quot;')
  // WhatsApp exige og:image com URL absoluta pública: se o produto foi salvo
  // com imagem relativa (ex. /img/foo.png), prefixa com o SITE_URL da loja.
  let imageUrl = product.getString('image_url')
  if (!imageUrl) {
    imageUrl = 'https://img.usecurling.com/p/1200/900?q=graphic-printing&color=purple'
  } else if (imageUrl.indexOf('http://') !== 0 && imageUrl.indexOf('https://') !== 0) {
    imageUrl = (siteUrl || '') + imageUrl
  }
  const targetRedirect = siteUrl
    ? siteUrl + '/produto/' + (product.getString('slug') || product.id)
    : '/produto/' + (product.getString('slug') || product.id)
  const canonicalUrl = siteUrl ? siteUrl + '/produto/' + identifier : '/produto/' + identifier

  const html =
    '<!doctype html>' +
    '<html lang="pt-BR">' +
    '<head>' +
    '<meta charset="UTF-8"/>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0"/>' +
    '<title>' +
    title +
    ' | Angelo Design</title>' +
    '<meta name="description" content="' +
    description +
    '"/>' +
    '<!-- Open Graph / WhatsApp Preview -->' +
    '<meta property="og:type" content="product"/>' +
    '<meta property="og:site_name" content="Angelo Design"/>' +
    '<meta property="og:title" content="' +
    title +
    '"/>' +
    '<meta property="og:description" content="' +
    description +
    '"/>' +
    '<meta property="og:image" content="' +
    imageUrl +
    '"/>' +
    '<meta property="og:image:width" content="1200"/>' +
    '<meta property="og:image:height" content="900"/>' +
    '<meta property="og:url" content="' +
    canonicalUrl +
    '"/>' +
    '<!-- Twitter Card -->' +
    '<meta name="twitter:card" content="summary_large_image"/>' +
    '<meta name="twitter:title" content="' +
    title +
    '"/>' +
    '<meta name="twitter:description" content="' +
    description +
    '"/>' +
    '<meta name="twitter:image" content="' +
    imageUrl +
    '"/>' +
    '<meta http-equiv="refresh" content="0;url=' +
    targetRedirect +
    '"/>' +
    '<script>window.location.replace("' +
    targetRedirect +
    '");</script>' +
    '<style>' +
    'body{font-family:sans-serif;margin:0;padding:40px;background:#16092f;color:#fff;text-align:center;display:flex;align-items:center;justify-content:center;min-height:100vh;box-sizing:border-box;}' +
    '.card{max-width:440px;background:#241246;padding:24px;border-radius:24px;border:1px solid rgba(255,255,255,0.1);box-shadow:0 20px 40px rgba(0,0,0,0.4);}' +
    '.img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:16px;margin-bottom:16px;}' +
    'h1{font-size:22px;margin:0 0 8px;font-weight:800;}' +
    'p{color:rgba(255,255,255,0.7);font-size:14px;line-height:1.5;margin:0 0 20px;}' +
    'a.btn{display:inline-block;background:#e90c8f;color:#fff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px;font-size:14px;}' +
    '</style>' +
    '</head>' +
    '<body>' +
    '<div class="card">' +
    '<img src="' +
    imageUrl +
    '" alt="' +
    title +
    '" class="img"/>' +
    '<h1>' +
    title +
    '</h1>' +
    '<p>' +
    description +
    '</p>' +
    '<a href="' +
    targetRedirect +
    '" class="btn">Abrir produto</a>' +
    '</div>' +
    '</body>' +
    '</html>'

  return e.html(200, html)
})
