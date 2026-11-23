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
      const allowDecimalQty = product.getString('pricing_type') === 'metro_quadrado'
      if (!allowDecimalQty) quantity = Math.round(quantity)

      // Catálogo de opções de personalização do produto (variant_options: array
      // de {label, options:[{label, price}]}). O preço de CADA adicional vem
      // SEMPRE deste cadastro — nunca do valor enviado pelo cliente.
      const rawVariantOptions = product.getString('variant_options')
      const variantOptions =
        rawVariantOptions && rawVariantOptions !== 'null' ? JSON.parse(rawVariantOptions) : []
      if (!Array.isArray(variantOptions)) throw new BadRequestError('Opções do produto inválidas')
      const unitType = product.getString('unit_type') || 'unidade'
      const pricingType = product.getString('pricing_type') || 'unitario'
      const isMeter =
        unitType === 'metro' ||
        pricingType === 'metragem_linear' ||
        pricingType === 'metro_quadrado'

      let measurement = requested.measurement ? Number(requested.measurement) : 1
      const minMeasurement = product.getFloat('min_measurement') || 0.1
      if (isMeter) {
        if (measurement < minMeasurement) measurement = minMeasurement
        measurement = Math.round((measurement + Number.EPSILON) * 1000) / 1000
      } else {
        measurement = 1
      }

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
      optionExtras = Math.round((optionExtras + Number.EPSILON) * 100) / 100

      // O adicional por opção é um valor fixo POR PEÇA (não multiplicado pela
      // metragem): entra somado ao preço base do produto.
      const unitPrice =
        Math.round((product.getFloat('base_price') + optionExtras + Number.EPSILON) * 100) / 100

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
        width: requested.width ? Number(requested.width) : undefined,
        height: requested.height ? Number(requested.height) : undefined,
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
    order.set('total', total)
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
    textLines.push('Total: R$ ' + total.toFixed(2).replace('.', ','))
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
    const ipItems = []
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
      total: total,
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
