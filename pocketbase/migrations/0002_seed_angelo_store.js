migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      const existingAdmin = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'angelo.marcos_silva@hotmail.com',
      )
      existingAdmin.set('role', 'admin')
      existingAdmin.setVerified(true)
      app.save(existingAdmin)
    } catch (_) {
      const admin = new Record(users)
      admin.setEmail('angelo.marcos_silva@hotmail.com')
      admin.setPassword('Skip@Pass')
      admin.setVerified(true)
      admin.set('name', 'Angelo Design')
      admin.set('phone', '(64) 9 9264-2950')
      admin.set('role', 'admin')
      admin.set('cashback_balance', 0)
      app.save(admin)
    }

    const settingsCollection = app.findCollectionByNameOrId('store_settings')
    const currentSettings = app.findRecordsByFilter('store_settings', "id != ''", '', 1, 0)
    if (currentSettings.length === 0) {
      const settings = new Record(settingsCollection)
      settings.set('company_name', 'Angelo Design — Serviços Gráficos')
      settings.set('whatsapp', '5564992642950')
      settings.set('cashback_percent', 5)
      settings.set('cashback_max_use_percent', 30)
      settings.set('minimum_order', 20)
      settings.set('mercadopago_access_token', '')
      settings.set('mercadopago_public_key', '')
      app.save(settings)
    }

    const productCollection = app.findCollectionByNameOrId('products')
    const products = [
      {
        name: 'Cartão de visita premium',
        slug: 'cartao-de-visita-premium',
        short: 'Impressão frente e verso com acabamento profissional para destacar sua marca.',
        description:
          '<p>Cartões de visita com cores vivas, corte preciso e opções de laminação. Envie sua arte após o pedido ou fale com nossa equipe para contratar a criação.</p>',
        category: 'Cartões',
        image: 'https://img.usecurling.com/p/1200/900?q=business-card&color=pink',
        price: 79.9,
        cost: 34.5,
        featured: true,
        stock: 5000,
        minStock: 500,
        unit: 'centena',
        variants: [
          {
            id: 'cv-250-couche-fosco',
            size: '9 x 5 cm — 250 un.',
            material: 'Couchê 300g',
            finish: 'Laminação fosca',
            price_delta: 0,
            cost_delta: 0,
            stock: 20,
          },
          {
            id: 'cv-500-couche-verniz',
            size: '9 x 5 cm — 500 un.',
            material: 'Couchê 300g',
            finish: 'Verniz localizado',
            price_delta: 75,
            cost_delta: 32,
            stock: 12,
          },
          {
            id: 'cv-1000-reciclato',
            size: '9 x 5 cm — 1.000 un.',
            material: 'Reciclato 240g',
            finish: 'Corte reto',
            price_delta: 110,
            cost_delta: 53,
            stock: 8,
          },
        ],
      },
      {
        name: 'Banner em lona',
        slug: 'banner-em-lona',
        short: 'Banner resistente com impressão de alta definição e acabamento com ilhós.',
        description:
          '<p>Ideal para promoções, eventos e fachadas. Produzido em lona de alta resistência, com impressão solvente e acabamento reforçado.</p>',
        category: 'Comunicação visual',
        image: 'https://img.usecurling.com/p/1200/900?q=vinyl-banner&color=purple',
        price: 89,
        cost: 39,
        featured: true,
        stock: 28,
        minStock: 5,
        unit: 'unidade',
        variants: [
          {
            id: 'bn-80x120-440',
            size: '80 x 120 cm',
            material: 'Lona 440g',
            finish: 'Ilhós a cada 30 cm',
            price_delta: 0,
            cost_delta: 0,
            stock: 12,
          },
          {
            id: 'bn-100x150-440',
            size: '100 x 150 cm',
            material: 'Lona 440g',
            finish: 'Ilhós a cada 30 cm',
            price_delta: 48,
            cost_delta: 20,
            stock: 9,
          },
          {
            id: 'bn-120x200-blackout',
            size: '120 x 200 cm',
            material: 'Lona blackout',
            finish: 'Bastão e cordão',
            price_delta: 126,
            cost_delta: 61,
            stock: 7,
          },
        ],
      },
      {
        name: 'Adesivos personalizados',
        slug: 'adesivos-personalizados',
        short: 'Adesivos recortados no formato da sua arte para embalagens e divulgação.',
        description:
          '<p>Adesivos impressos com recorte eletrônico. Escolha papel adesivo para uso interno ou vinil para maior durabilidade e resistência.</p>',
        category: 'Adesivos',
        image: 'https://img.usecurling.com/p/1200/900?q=custom-stickers&color=blue',
        price: 45,
        cost: 17,
        featured: true,
        stock: 3200,
        minStock: 400,
        unit: 'centena',
        variants: [
          {
            id: 'ad-5x5-papel',
            size: '5 x 5 cm — 100 un.',
            material: 'Papel adesivo',
            finish: 'Meio-corte',
            price_delta: 0,
            cost_delta: 0,
            stock: 18,
          },
          {
            id: 'ad-5x5-vinil',
            size: '5 x 5 cm — 100 un.',
            material: 'Vinil branco',
            finish: 'Meio-corte',
            price_delta: 30,
            cost_delta: 14,
            stock: 10,
          },
          {
            id: 'ad-8x8-vinil-laminado',
            size: '8 x 8 cm — 100 un.',
            material: 'Vinil branco',
            finish: 'Laminação brilho',
            price_delta: 75,
            cost_delta: 37,
            stock: 6,
          },
        ],
      },
      {
        name: 'Flyer promocional',
        slug: 'flyer-promocional',
        short: 'Divulgue ofertas e eventos com impressão colorida de excelente definição.',
        description:
          '<p>Flyers para ações promocionais, cardápios e divulgação local. Impressão colorida em frente ou frente e verso.</p>',
        category: 'Impressos',
        image: 'https://img.usecurling.com/p/1200/900?q=colorful-flyer&color=orange',
        price: 129.9,
        cost: 62,
        featured: false,
        stock: 7000,
        minStock: 1000,
        unit: 'centena',
        variants: [
          {
            id: 'fl-a6-500-90g',
            size: 'A6 — 500 un.',
            material: 'Couchê 90g',
            finish: 'Frente colorida',
            price_delta: 0,
            cost_delta: 0,
            stock: 22,
          },
          {
            id: 'fl-a5-500-115g',
            size: 'A5 — 500 un.',
            material: 'Couchê 115g',
            finish: 'Frente e verso',
            price_delta: 95,
            cost_delta: 46,
            stock: 14,
          },
          {
            id: 'fl-a5-1000-150g',
            size: 'A5 — 1.000 un.',
            material: 'Couchê 150g',
            finish: 'Frente e verso',
            price_delta: 230,
            cost_delta: 118,
            stock: 9,
          },
        ],
      },
      {
        name: 'Papelaria empresarial',
        slug: 'papelaria-empresarial',
        short: 'Kit coordenado com papel timbrado, envelopes e blocos para sua empresa.',
        description:
          '<p>Uma apresentação consistente em todos os detalhes. O kit pode ser personalizado com sua identidade visual e medidas especiais.</p>',
        category: 'Papelaria',
        image: 'https://img.usecurling.com/p/1200/900?q=brand-stationery&color=cyan',
        price: 249,
        cost: 112,
        featured: true,
        stock: 18,
        minStock: 4,
        unit: 'kit',
        variants: [
          {
            id: 'pp-essencial',
            size: 'Kit essencial',
            material: 'Offset 90g',
            finish: 'Impressão colorida',
            price_delta: 0,
            cost_delta: 0,
            stock: 8,
          },
          {
            id: 'pp-completo',
            size: 'Kit completo',
            material: 'Offset 120g',
            finish: 'Impressão colorida',
            price_delta: 180,
            cost_delta: 82,
            stock: 6,
          },
          {
            id: 'pp-executivo',
            size: 'Kit executivo',
            material: 'Alta alvura',
            finish: 'Hot stamping',
            price_delta: 390,
            cost_delta: 175,
            stock: 4,
          },
        ],
      },
      {
        name: 'Placa em PVC personalizada',
        slug: 'placa-pvc-personalizada',
        short: 'Sinalização leve e durável para ambientes internos e externos cobertos.',
        description:
          '<p>Placas para identificação, orientação e comunicação promocional. Impressão aplicada em PVC expandido com acabamento limpo.</p>',
        category: 'Comunicação visual',
        image: 'https://img.usecurling.com/p/1200/900?q=shop-signage&color=purple',
        price: 69.9,
        cost: 28,
        featured: false,
        stock: 32,
        minStock: 6,
        unit: 'unidade',
        variants: [
          {
            id: 'pl-30x40-1mm',
            size: '30 x 40 cm',
            material: 'PVC 1 mm',
            finish: 'Adesivo brilho',
            price_delta: 0,
            cost_delta: 0,
            stock: 14,
          },
          {
            id: 'pl-50x70-2mm',
            size: '50 x 70 cm',
            material: 'PVC 2 mm',
            finish: 'Laminação fosca',
            price_delta: 75,
            cost_delta: 34,
            stock: 10,
          },
          {
            id: 'pl-60x90-3mm',
            size: '60 x 90 cm',
            material: 'PVC 3 mm',
            finish: 'Laminação UV',
            price_delta: 155,
            cost_delta: 76,
            stock: 8,
          },
        ],
      },
    ]

    for (let i = 0; i < products.length; i++) {
      const item = products[i]
      try {
        app.findFirstRecordByData('products', 'slug', item.slug)
      } catch (_) {
        const product = new Record(productCollection)
        product.set('name', item.name)
        product.set('slug', item.slug)
        product.set('short_description', item.short)
        product.set('description', item.description)
        product.set('category', item.category)
        product.set('image_url', item.image)
        product.set('base_price', item.price)
        product.set('cost_price', item.cost)
        product.set('featured', item.featured)
        product.set('active', true)
        product.set('variants', item.variants)
        product.set('stock_quantity', item.stock)
        product.set('min_stock', item.minStock)
        product.set('unit', item.unit)
        app.save(product)
      }
    }

    const couponCollection = app.findCollectionByNameOrId('coupons')
    try {
      app.findFirstRecordByData('coupons', 'code', 'BEMVINDO10')
    } catch (_) {
      const coupon = new Record(couponCollection)
      coupon.set('code', 'BEMVINDO10')
      coupon.set('type', 'percent')
      coupon.set('value', 10)
      coupon.set('min_order', 50)
      coupon.set('expires_at', '2030-12-31 23:59:59.000Z')
      coupon.set('active', true)
      coupon.set('usage_limit', 500)
      coupon.set('used_count', 0)
      app.save(coupon)
    }

    const inventoryCollection = app.findCollectionByNameOrId('inventory')
    const inventoryItems = [
      ['Lona 440g — bobina 1,40 m', 'Lonas', 'm²', 42, 15, 12.8, 'Fornecedor regional'],
      ['Vinil adesivo branco', 'Adesivos', 'm²', 18, 20, 9.5, 'Distribuidora gráfica'],
      ['Papel couchê 300g', 'Papéis', 'folhas', 1850, 500, 0.38, 'Papelaria atacadista'],
      ['Tinta magenta ecosolvente', 'Tintas', 'litros', 2, 3, 148, 'Suprimentos impressão'],
    ]
    for (let i = 0; i < inventoryItems.length; i++) {
      const row = inventoryItems[i]
      const found = app.findRecordsByFilter('inventory', "name = '" + row[0] + "'", '', 1, 0)
      if (found.length === 0) {
        const item = new Record(inventoryCollection)
        item.set('name', row[0])
        item.set('category', row[1])
        item.set('unit', row[2])
        item.set('current_quantity', row[3])
        item.set('min_quantity', row[4])
        item.set('unit_cost', row[5])
        item.set('supplier', row[6])
        item.set('active', true)
        app.save(item)
      }
    }

    const payableCollection = app.findCollectionByNameOrId('payables')
    if (app.countRecords('payables') === 0) {
      const payableRows = [
        ['Aluguel do espaço', 1450, '2030-05-10 12:00:00.000Z', 'pendente', 'Estrutura'],
        [
          'Reposição de papéis especiais',
          680.5,
          '2030-05-18 12:00:00.000Z',
          'pendente',
          'Suprimentos',
        ],
      ]
      for (let i = 0; i < payableRows.length; i++) {
        const row = payableRows[i]
        const record = new Record(payableCollection)
        record.set('description', row[0])
        record.set('amount', row[1])
        record.set('due_date', row[2])
        record.set('status', row[3])
        record.set('category', row[4])
        app.save(record)
      }
    }

    const financeCollection = app.findCollectionByNameOrId('financial_entries')
    if (app.countRecords('financial_entries') === 0) {
      const entry = new Record(financeCollection)
      entry.set('description', 'Saldo inicial de operação')
      entry.set('type', 'entrada')
      entry.set('category', 'Ajuste inicial')
      entry.set('amount', 2500)
      entry.set('entry_date', '2030-05-01 12:00:00.000Z')
      entry.set('status', 'realizado')
      app.save(entry)
    }
  },
  (app) => {
    const collections = [
      'products',
      'coupons',
      'inventory',
      'payables',
      'financial_entries',
      'store_settings',
    ]
    for (let i = 0; i < collections.length; i++) {
      try {
        app.truncateCollection(app.findCollectionByNameOrId(collections[i]))
      } catch (_) {}
    }
    try {
      const admin = app.findAuthRecordByEmail('_pb_users_auth_', 'angelo.marcos_silva@hotmail.com')
      app.delete(admin)
    } catch (_) {}
  },
)
