// InfinitePay — Checkout Integrado.
//
// Rotas (o fluxo do Mercado Pago em angelo_checkout.pb.js NÃO é alterado):
//   POST /backend/v1/angelo/infinitepay/checkout        (auth: cliente logado)
//     - cria o pedido no banco, chama POST https://api.checkout.infinitepay.io/links
//       (header X-Api-Key) e salva a URL do checkout no pedido (payment_url).
//   POST /backend/v1/angelo/infinitepay/webhook         (público, chamado pela InfinitePay)
//     - paid / payment_failed / canceled: atualiza o pedido. Em "paid" replica
//       exatamente o efeito do webhook do Mercado Pago: aprova o pedido, esvazia
//       o carrinho, credita o cashback, incrementa o cupom, baixa o estoque e
//       registra a entrada no financeiro. SEMPRE responde 200.
//   POST /backend/v1/angelo/infinitepay/payment_check   (auth: cliente logado)
//     - fallback manual: consulta POST https://api.checkout.infinitepay.io/payment_check
//       com order_nsu/slug/transaction_nsu e confirma o pagamento no banco.
//
// IMPORTANTE (JSVM): funções de topo de arquivo NÃO são visíveis dentro dos
// callbacks deste projeto ("Hook scoping error") — todos os helpers ficam
// inline em cada callback.
//
// Credenciais: preferência para o env (INFINITEPAY_API_KEY / INFINITEPAY_HANDLE
// via $os.getenv); se ausentes, usa os campos ocultos salvos no painel
// (store_settings.infinitepay_api_key / infinitepay_handle).

// Credenciais da InfinitePay (rota admin): valores sensíveis mascarados —
// nenhuma credencial é devolvida completa ao frontend. A máscara e o payload
// são montados inline em cada callback: o JSVM do PocketBase executa callbacks
// em um pool separado, então funções de topo de arquivo não são visíveis lá.
routerAdd(
  'GET',
  '/backend/v1/angelo/infinitepay/credentials',
  (e) => {
    if (!e.auth || e.auth.getString('role') !== 'admin') throw new ForbiddenError()
    const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = rows[0]
    const envKey = String($os.getenv('INFINITEPAY_API_KEY') || '').trim()
    const envHandle = String($os.getenv('INFINITEPAY_HANDLE') || '').trim()
    const panelKey = String(settings.getString('infinitepay_api_key') || '').trim()
    const panelHandle = String(settings.getString('infinitepay_handle') || '').trim()
    const apiKey = envKey || panelKey
    const handle = envHandle || panelHandle
    const mask = (value) => {
      if (!value) return ''
      if (value.length <= 12) return '••••••••'
      return value.slice(0, 8) + '••••••••' + value.slice(-4)
    }
    return e.json(200, {
      configured: apiKey !== '',
      maskedApiKey: mask(apiKey),
      handle: handle,
      source: envKey || envHandle ? 'env' : apiKey || handle ? 'painel' : 'nenhuma',
    })
  },
  $apis.requireAuth(),
)

// Salva as credenciais da InfinitePay (API Key e InfiniteTag/handle). Ambos são
// campos ocultos na collection, então só o servidor pode gravá-los — um update
// pela API de records do front-end seria descartado silenciosamente. A API Key
// salva volta sempre mascarada; quando o valor vem do env, o painel é apenas o
// fallback e a rota GET indica isso em `source`.
routerAdd(
  'POST',
  '/backend/v1/angelo/infinitepay/credentials',
  (e) => {
    if (!e.auth || e.auth.getString('role') !== 'admin') throw new ForbiddenError()
    const body = e.requestInfo().body || {}
    const apiKey = String(body.apiKey || '').trim()
    const handle = String(body.handle || '').trim()
    if (!apiKey && !handle) throw new BadRequestError('Nada para salvar')

    const rows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (rows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = rows[0]
    if (apiKey) settings.set('infinitepay_api_key', apiKey)
    if (handle) settings.set('infinitepay_handle', handle)
    e.app.save(settings)

    const envKey = String($os.getenv('INFINITEPAY_API_KEY') || '').trim()
    const envHandle = String($os.getenv('INFINITEPAY_HANDLE') || '').trim()
    const effectiveKey = envKey || String(settings.getString('infinitepay_api_key') || '').trim()
    const effectiveHandle =
      envHandle || String(settings.getString('infinitepay_handle') || '').trim()
    const mask = (value) => {
      if (!value) return ''
      if (value.length <= 12) return '••••••••'
      return value.slice(0, 8) + '••••••••' + value.slice(-4)
    }
    return e.json(200, {
      configured: effectiveKey !== '',
      maskedApiKey: mask(effectiveKey),
      handle: effectiveHandle,
      source: envKey || envHandle ? 'env' : 'painel',
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/angelo/infinitepay/checkout',
  (e) => {
    const info = e.requestInfo()
    const body = info.body || {}
    const customer = e.auth

    const settingsRows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (settingsRows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = settingsRows[0]

    // Chave: env primeiro; campo oculto do painel como fallback.
    const envKey = String($os.getenv('INFINITEPAY_API_KEY') || '').trim()
    const envHandle = String($os.getenv('INFINITEPAY_HANDLE') || '').trim()
    const apiKey = envKey || String(settings.getString('infinitepay_api_key') || '').trim()
    const handle = envHandle || String(settings.getString('infinitepay_handle') || '').trim()
    if (!apiKey && !handle) {
      throw new BadRequestError(
        'A InfinitePay ainda não está configurada: o administrador precisa cadastrar a API Key no painel.',
      )
    }

    // ===== Validação e montagem dos itens (mesmas regras do checkout do MP) ==
    const requestedItems = Array.isArray(body.items) ? body.items : []
    if (requestedItems.length === 0) throw new BadRequestError('Seu carrinho está vazio')
    if (requestedItems.length > 50) throw new BadRequestError('Carrinho com itens demais')

    const items = []
    let subtotal = 0

    for (let i = 0; i < requestedItems.length; i++) {
      const requested = requestedItems[i]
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
      // O arredondamento final depende da unidade da opção escolhida.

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

      // Produtos com estoque ilimitado não passam pelo controle de estoque.
      if (!product.getBool('unlimited_stock') && product.getFloat('stock_quantity') < quantity)
        throw new BadRequestError('Estoque insuficiente para ' + product.getString('name'))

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

    // ===== Cupom (mesmas regras do checkout do MP) ==========================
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

    // ===== Cashback (mesmas regras do checkout do MP) =======================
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
    // Mesma lógica da rota de cotação em angelo_shipping.pb.js (e do checkout
    // do Mercado Pago): o navegador envia só a ESCOLHA (method/cep/endereço/
    // quoteId); o preço vem SEMPRE das zonas cadastradas (shipping_zones), do
    // store_settings ou da API do Melhor Envio — nunca do valor enviado pelo
    // cliente.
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
          console.error('Melhor Envio infinitepay recalc failed', meNetworkError)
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
          console.error(
            'Melhor Envio infinitepay recalc error',
            meResponse.statusCode,
            meResponse.raw,
          )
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

    // ===== Pedido no banco ==================================================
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
    order.set('payment_method', 'infinitepay')
    order.set('payment_status', 'pendente')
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

    // ===== Mensagem do WhatsApp (mesma do checkout do MP) ===================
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
    textLines.push('Pagamento: InfinitePay')
    textLines.push('Cliente: ' + customerName)
    const whatsappUrl =
      'https://wa.me/' +
      settings.getString('whatsapp') +
      '?text=' +
      encodeURIComponent(textLines.join('\n'))

    // ===== Link de pagamento na InfinitePay =================================
    const siteUrl = String($os.getenv('SITE_URL') || '').replace(/\/$/, '')
    const backendUrl = String($os.getenv('PB_INSTANCE_URL') || '').replace(/\/$/, '')

    // A API aceita os itens em centavos (inteiro); enviamos linha a linha.
    // O FRETE entra como linha separada no link (preço recalculado no servidor).
    const ipItems = []
    if (shippingRounded > 0) {
      ipItems.push({
        description: String('Frete — ' + (shippingLabel || 'Entrega')).slice(0, 255),
        price: Math.round((shippingRounded + Number.EPSILON) * 100),
        quantity: 1,
      })
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      let description = it.name
      if (Array.isArray(it.options) && it.options.length > 0) {
        const details = it.options.map(function (opt) {
          return opt.label + ': ' + opt.value
        })
        description += ' (' + details.join(', ') + ')'
      }
      if (it.measurement && it.unit_type === 'metro')
        description += ' — ' + it.measurement + ' ' + (it.unit_label || 'm')
      ipItems.push({
        description: String(description).slice(0, 255),
        price: Math.round((Number(it.line_total) + Number.EPSILON) * 100),
        quantity: 1,
      })
    }

    const linkPayload = {
      items: ipItems,
      order_nsu: order.id,
      redirect_url:
        siteUrl + '/finalizar-pedido?pagamento=infinitepay&order=' + encodeURIComponent(order.id),
      webhook_url: backendUrl + '/backend/v1/angelo/infinitepay/webhook',
      customer: {
        name: customerName,
        email: customerEmail,
        phone_number: '+55' + customerPhone.replace(/\D/g, ''),
      },
    }
    if (handle && !apiKey) linkPayload.handle = handle

    // Opcional do pedido do usuário: webhook com os eventos tratados aqui.
    linkPayload.webhook = {
      url: backendUrl + '/backend/v1/angelo/infinitepay/webhook',
      events: ['paid', 'payment_failed', 'canceled'],
    }

    let response
    try {
      response = $http.send({
        url: 'https://api.checkout.infinitepay.io/links',
        method: 'POST',
        headers: apiKey
          ? {
              'X-Api-Key': apiKey,
              'Content-Type': 'application/json',
            }
          : { 'Content-Type': 'application/json' },
        body: JSON.stringify(linkPayload),
        timeout: 30,
      })
    } catch (networkError) {
      console.error('InfinitePay links request failed', networkError)
      e.app.delete(order)
      throw new BadRequestError(
        'Falha de rede ao contatar a InfinitePay. Tente novamente em instantes.',
      )
    }

    const data = response.json || {}
    const checkoutUrl =
      data.url || data.checkout_url || data.link_url || data.checkoutUrl || data.link || ''
    if (
      response.statusCode < 200 ||
      response.statusCode >= 300 ||
      !checkoutUrl ||
      !/^https?:\/\//i.test(String(checkoutUrl))
    ) {
      e.app.delete(order)
      console.error('InfinitePay links error', response.statusCode, response.raw)
      throw new BadRequestError(
        'Não foi possível criar o link de pagamento na InfinitePay (HTTP ' +
          response.statusCode +
          '). Verifique a API Key no painel.',
      )
    }

    // A resposta traz o slug da fatura — necessário para o payment_check.
    order.set('payment_url', String(checkoutUrl))
    if (data.slug) order.set('infinitepay_slug', String(data.slug))
    e.app.save(order)

    return e.json(200, {
      demo: false,
      orderId: order.id,
      orderNumber: orderNumber,
      total: grandTotal,
      paymentUrl: String(checkoutUrl),
      whatsappUrl: whatsappUrl,
    })
  },
  $apis.requireAuth(),
)

// ===== Webhook ============================================================
routerAdd('POST', '/backend/v1/angelo/infinitepay/webhook', (e) => {
  // Responde 200 SEMPRE (a InfinitePay reenvia em caso de erro); erros de
  // processamento ficam apenas no log.
  try {
    const info = e.requestInfo()
    const body = info.body || {}
    const event = String(body.event || body.status || body.type || '').toLowerCase()
    const data = body.data || body
    const orderNsu = String(data.order_nsu || body.order_nsu || '').trim()
    const transactionNsu = String(data.transaction_nsu || body.transaction_nsu || '').trim()
    const slug = String(data.slug || body.slug || '').trim()
    const captureMethod = String(data.capture_method || body.capture_method || '').trim()
    const receiptUrl = String(data.receipt_url || body.receipt_url || '').trim()

    if (!orderNsu) return e.json(200, { received: true })

    let order
    try {
      order = e.app.findRecordById('orders', orderNsu)
    } catch (_) {
      console.error('InfinitePay webhook: pedido não encontrado', orderNsu)
      return e.json(200, { received: true })
    }

    // Guarda os dados da transação em qualquer evento.
    if (transactionNsu) order.set('infinitepay_transaction_nsu', transactionNsu)
    if (slug) order.set('infinitepay_slug', slug)
    if (captureMethod) order.set('infinitepay_capture_method', captureMethod)
    if (receiptUrl) order.set('infinitepay_receipt_url', receiptUrl)

    const previous = order.getString('payment_status')

    if (event === 'paid') {
      // Idempotência: um pedido já aprovado não é reprocessado (evita cashback
      // dobrado / estoque baixado duas vezes em reenvio do webhook).
      if (previous === 'aprovado') return e.json(200, { received: true, alreadyProcessed: true })
      order.set('payment_status', 'aprovado')
      e.app.save(order)

      // — Esvazia o carrinho (igual ao webhook do Mercado Pago) —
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
            console.error('InfinitePay: cart delete after payment failed', deleteError)
          }
        }
      } catch (error) {
        console.error('InfinitePay: cart cleanup after payment failed', error)
      }

      // — Credita o cashback (igual ao webhook do Mercado Pago) —
      try {
        const customerRec = e.app.findRecordById('_pb_users_auth_', order.getString('customer'))
        const newBalance = Math.max(
          0,
          customerRec.getFloat('cashback_balance') -
            order.getFloat('cashback_used') +
            order.getFloat('cashback_earned'),
        )
        customerRec.set('cashback_balance', Math.round((newBalance + Number.EPSILON) * 100) / 100)
        e.app.save(customerRec)
      } catch (error) {
        console.error('InfinitePay: cashback update failed', error)
      }

      // — Incrementa o uso do cupom —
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

      // — Baixa o estoque —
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
          console.error('InfinitePay: stock update failed', error)
        }
      }

      // — Registra a entrada no financeiro —
      try {
        const entries = e.app.findCollectionByNameOrId('financial_entries')
        const entry = new Record(entries)
        entry.set('description', 'Venda ' + order.getString('order_number') + ' (InfinitePay)')
        entry.set('type', 'entrada')
        entry.set('category', 'Vendas')
        entry.set('amount', order.getFloat('total'))
        entry.set('entry_date', new Date().toISOString())
        entry.set('status', 'realizado')
        entry.set('order', order.id)
        e.app.save(entry)
      } catch (error) {
        console.error('InfinitePay: financial entry creation failed', error)
      }
    } else if (event === 'payment_failed') {
      if (previous !== 'aprovado') {
        order.set('payment_status', 'recusado')
        e.app.save(order)
      }
    } else if (event === 'canceled') {
      if (previous !== 'aprovado') {
        order.set('payment_status', 'cancelado')
        e.app.save(order)
      }
    }
  } catch (error) {
    console.error('InfinitePay webhook processing error', error)
  }
  return e.json(200, { received: true })
})

// ===== Verificação manual / fallback ======================================
routerAdd(
  'POST',
  '/backend/v1/angelo/infinitepay/payment_check',
  (e) => {
    if (!e.auth) throw new ForbiddenError()
    const body = e.requestInfo().body || {}
    const orderId = String(body.orderId || '').trim()
    const slug = String(body.slug || '').trim()
    const transactionNsu = String(body.transactionNsu || '').trim()
    if (!orderId) throw new BadRequestError('Pedido não informado')

    let order
    try {
      order = e.app.findRecordById('orders', orderId)
    } catch (_) {
      throw new BadRequestError('Pedido não encontrado')
    }

    // Somente o dono do pedido (ou um admin) pode consultá-lo.
    if (e.auth.getString('role') !== 'admin' && order.getString('customer') !== e.auth.id) {
      throw new ForbiddenError()
    }

    const settingsRows = e.app.findRecordsByFilter('store_settings', "id != ''", 'created', 1, 0)
    if (settingsRows.length === 0) throw new Error('Configurações da loja não encontradas')
    const settings = settingsRows[0]
    const envKey = String($os.getenv('INFINITEPAY_API_KEY') || '').trim()
    const envHandle = String($os.getenv('INFINITEPAY_HANDLE') || '').trim()
    const apiKey = envKey || String(settings.getString('infinitepay_api_key') || '').trim()
    const handle = envHandle || String(settings.getString('infinitepay_handle') || '').trim()
    if (!apiKey) {
      return e.json(200, {
        ok: false,
        message: 'A API Key da InfinitePay não está configurada no servidor.',
      })
    }

    const orderNsu = order.id
    const requestSlug = slug || order.getString('infinitepay_slug')
    const requestNsu = transactionNsu || order.getString('infinitepay_transaction_nsu')

    let response
    try {
      response = $http.send({
        url: 'https://api.checkout.infinitepay.io/payment_check',
        method: 'POST',
        headers: { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: handle,
          order_nsu: orderNsu,
          transaction_nsu: requestNsu,
          slug: requestSlug,
        }),
        timeout: 30,
      })
    } catch (networkError) {
      console.error('InfinitePay payment_check request failed', networkError)
      return e.json(200, {
        ok: false,
        message: 'Falha de rede ao contatar a InfinitePay. Tente novamente.',
      })
    }

    if (response.statusCode < 200 || response.statusCode >= 300 || !response.json) {
      console.error('InfinitePay payment_check error', response.statusCode, response.raw)
      return e.json(200, {
        ok: false,
        message:
          'A InfinitePay não confirmou o pagamento deste pedido (HTTP ' +
          response.statusCode +
          ').',
      })
    }

    const data = response.json
    const paid = data.paid === true || data.paid === 'true' || data.status === 'paid'
    const captureMethod = String(data.capture_method || '').trim()
    const receiptUrl = String(data.receipt_url || '').trim()

    if (paid && order.getString('payment_status') !== 'aprovado') {
      order.set('payment_status', 'aprovado')
      if (captureMethod) order.set('infinitepay_capture_method', captureMethod)
      if (receiptUrl) order.set('infinitepay_receipt_url', receiptUrl)
      e.app.save(order)

      // Mesmos efeitos do webhook "paid" — replicados aqui para o fallback.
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
            console.error('InfinitePay: cart delete after payment failed', deleteError)
          }
        }
      } catch (error) {
        console.error('InfinitePay: cart cleanup after payment failed', error)
      }
      try {
        const customerRec = e.app.findRecordById('_pb_users_auth_', order.getString('customer'))
        const newBalance = Math.max(
          0,
          customerRec.getFloat('cashback_balance') -
            order.getFloat('cashback_used') +
            order.getFloat('cashback_earned'),
        )
        customerRec.set('cashback_balance', Math.round((newBalance + Number.EPSILON) * 100) / 100)
        e.app.save(customerRec)
      } catch (error) {
        console.error('InfinitePay: cashback update failed', error)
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
      for (let i = 0; order && i < items.length; i++) {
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
          console.error('InfinitePay: stock update failed', error)
        }
      }
      try {
        const entries = e.app.findCollectionByNameOrId('financial_entries')
        const entry = new Record(entries)
        entry.set('description', 'Venda ' + order.getString('order_number') + ' (InfinitePay)')
        entry.set('type', 'entrada')
        entry.set('category', 'Vendas')
        entry.set('amount', order.getFloat('total'))
        entry.set('entry_date', new Date().toISOString())
        entry.set('status', 'realizado')
        entry.set('order', order.id)
        e.app.save(entry)
      } catch (error) {
        console.error('InfinitePay: financial entry creation failed', error)
      }
      return e.json(200, {
        ok: true,
        message: 'Pagamento confirmado na InfinitePay.',
      })
    }

    return e.json(200, {
      ok: paid,
      message: paid
        ? 'Pagamento confirmado na InfinitePay.'
        : 'A InfinitePay ainda não confirmou o pagamento deste pedido.',
    })
  },
  $apis.requireAuth(),
)
