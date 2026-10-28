migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!users.fields.getByName('role')) {
      users.fields.add(
        new SelectField({
          name: 'role',
          values: ['cliente', 'admin'],
          maxSelect: 1,
        }),
      )
    }
    if (!users.fields.getByName('phone')) {
      users.fields.add(new TextField({ name: 'phone', max: 30 }))
    }
    if (!users.fields.getByName('cashback_balance')) {
      users.fields.add(new NumberField({ name: 'cashback_balance', min: 0 }))
    }
    if (!users.fields.getByName('address')) {
      users.fields.add(new JSONField({ name: 'address', maxSize: 20000 }))
    }

    users.listRule = "id = @request.auth.id || @request.auth.role = 'admin'"
    users.viewRule = "id = @request.auth.id || @request.auth.role = 'admin'"
    users.createRule = "@request.body.role = 'cliente' && @request.body.cashback_balance = 0"
    users.updateRule =
      "@request.auth.role = 'admin' || (id = @request.auth.id && @request.body.role:changed = false && @request.body.cashback_balance:changed = false)"
    users.deleteRule = "id = @request.auth.id || @request.auth.role = 'admin'"
    app.save(users)

    const products = new Collection({
      name: 'products',
      type: 'base',
      listRule: "active = true || @request.auth.role = 'admin'",
      viewRule: "active = true || @request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'name', type: 'text', required: true, max: 180 },
        { name: 'slug', type: 'text', required: true, max: 180 },
        { name: 'short_description', type: 'text', required: true, max: 300 },
        { name: 'description', type: 'editor', maxSize: 30000, convertURLs: true },
        {
          name: 'category',
          type: 'select',
          required: true,
          values: [
            'Cartões',
            'Comunicação visual',
            'Adesivos',
            'Impressos',
            'Papelaria',
            'Personalizados',
          ],
          maxSelect: 1,
        },
        { name: 'image_url', type: 'url', required: true },
        { name: 'base_price', type: 'number', required: false, min: 0 },
        { name: 'cost_price', type: 'number', min: 0 },
        { name: 'featured', type: 'bool' },
        { name: 'active', type: 'bool' },
        { name: 'variants', type: 'json', required: true, maxSize: 100000 },
        { name: 'stock_quantity', type: 'number', min: 0 },
        { name: 'min_stock', type: 'number', min: 0 },
        { name: 'unit', type: 'text', max: 30 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_products_slug ON products (slug)',
        'CREATE INDEX idx_products_category ON products (category)',
        'CREATE INDEX idx_products_featured ON products (featured)',
        'CREATE INDEX idx_products_created ON products (created)',
      ],
    })
    app.save(products)

    const carts = new Collection({
      name: 'carts',
      type: 'base',
      listRule: "@request.auth.id != '' && customer = @request.auth.id",
      viewRule: "@request.auth.id != '' && customer = @request.auth.id",
      createRule: "@request.auth.id != '' && customer = @request.auth.id",
      updateRule: "@request.auth.id != '' && customer = @request.auth.id",
      deleteRule: "@request.auth.id != '' && customer = @request.auth.id",
      fields: [
        {
          name: 'customer',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'items', type: 'json', required: true, maxSize: 100000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_carts_customer ON carts (customer)',
        'CREATE INDEX idx_carts_updated ON carts (updated)',
      ],
    })
    app.save(carts)

    const orders = new Collection({
      name: 'orders',
      type: 'base',
      listRule: "@request.auth.role = 'admin' || customer = @request.auth.id",
      viewRule: "@request.auth.role = 'admin' || customer = @request.auth.id",
      createRule: null,
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'order_number', type: 'text', required: true, max: 40 },
        {
          name: 'customer',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'customer_name', type: 'text', required: true, max: 180 },
        { name: 'customer_email', type: 'email', required: true },
        { name: 'customer_phone', type: 'text', required: true, max: 30 },
        { name: 'items', type: 'json', required: true, maxSize: 200000 },
        { name: 'subtotal', type: 'number', required: false, min: 0 },
        { name: 'discount_amount', type: 'number', min: 0 },
        { name: 'cashback_used', type: 'number', min: 0 },
        { name: 'total', type: 'number', required: false, min: 0 },
        { name: 'cashback_earned', type: 'number', min: 0 },
        { name: 'coupon_code', type: 'text', max: 40 },
        {
          name: 'payment_method',
          type: 'select',
          required: true,
          values: ['pix', 'card'],
          maxSelect: 1,
        },
        {
          name: 'payment_status',
          type: 'select',
          required: true,
          values: ['demonstracao', 'pendente', 'aprovado', 'recusado', 'reembolsado', 'cancelado'],
          maxSelect: 1,
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['novo', 'em_producao', 'pronto', 'concluido', 'cancelado'],
          maxSelect: 1,
        },
        { name: 'notes', type: 'text', max: 2000 },
        { name: 'mp_preference_id', type: 'text', max: 180 },
        { name: 'mp_payment_id', type: 'text', max: 180 },
        { name: 'payment_url', type: 'url' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_orders_number ON orders (order_number)',
        'CREATE INDEX idx_orders_customer_created ON orders (customer, created)',
        'CREATE INDEX idx_orders_status ON orders (status)',
        'CREATE INDEX idx_orders_payment_status ON orders (payment_status)',
        'CREATE INDEX idx_orders_created ON orders (created)',
      ],
    })
    app.save(orders)

    const coupons = new Collection({
      name: 'coupons',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule: "@request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'code', type: 'text', required: true, min: 2, max: 40 },
        {
          name: 'type',
          type: 'select',
          required: true,
          values: ['percent', 'fixed'],
          maxSelect: 1,
        },
        { name: 'value', type: 'number', required: false, min: 0 },
        { name: 'min_order', type: 'number', min: 0 },
        { name: 'expires_at', type: 'date' },
        { name: 'active', type: 'bool' },
        { name: 'usage_limit', type: 'number', min: 0, onlyInt: true },
        { name: 'used_count', type: 'number', min: 0, onlyInt: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_coupons_code ON coupons (code)',
        'CREATE INDEX idx_coupons_active ON coupons (active)',
      ],
    })
    app.save(coupons)

    const inventory = new Collection({
      name: 'inventory',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule: "@request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'name', type: 'text', required: true, max: 180 },
        { name: 'category', type: 'text', required: true, max: 100 },
        { name: 'unit', type: 'text', required: true, max: 30 },
        { name: 'current_quantity', type: 'number', required: false, min: 0 },
        { name: 'min_quantity', type: 'number', required: false, min: 0 },
        { name: 'unit_cost', type: 'number', min: 0 },
        { name: 'supplier', type: 'text', max: 180 },
        { name: 'active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_inventory_name ON inventory (name)',
        'CREATE INDEX idx_inventory_category ON inventory (category)',
      ],
    })
    app.save(inventory)

    const payables = new Collection({
      name: 'payables',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule: "@request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'description', type: 'text', required: true, max: 240 },
        { name: 'amount', type: 'number', required: false, min: 0 },
        { name: 'due_date', type: 'date', required: true },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['pendente', 'pago', 'atrasado'],
          maxSelect: 1,
        },
        { name: 'category', type: 'text', max: 100 },
        { name: 'notes', type: 'text', max: 1000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_payables_due_date ON payables (due_date)',
        'CREATE INDEX idx_payables_status ON payables (status)',
      ],
    })
    app.save(payables)

    const financialEntries = new Collection({
      name: 'financial_entries',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule: "@request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'description', type: 'text', required: true, max: 240 },
        {
          name: 'type',
          type: 'select',
          required: true,
          values: ['entrada', 'saida'],
          maxSelect: 1,
        },
        { name: 'category', type: 'text', required: true, max: 100 },
        { name: 'amount', type: 'number', required: false, min: 0 },
        { name: 'entry_date', type: 'date', required: true },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['previsto', 'realizado'],
          maxSelect: 1,
        },
        {
          name: 'order',
          type: 'relation',
          collectionId: orders.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_financial_date ON financial_entries (entry_date)',
        'CREATE INDEX idx_financial_type ON financial_entries (type)',
        'CREATE INDEX idx_financial_order ON financial_entries (`order`)',
      ],
    })
    app.save(financialEntries)

    const costCalculations = new Collection({
      name: 'cost_calculations',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule: "@request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'name', type: 'text', required: true, max: 180 },
        { name: 'width', type: 'number', required: false, min: 0 },
        { name: 'height', type: 'number', required: false, min: 0 },
        { name: 'quantity', type: 'number', required: true, min: 1, onlyInt: true },
        { name: 'material', type: 'text', required: true, max: 120 },
        { name: 'material_cost_sqm', type: 'number', required: false, min: 0 },
        { name: 'finish', type: 'text', max: 120 },
        { name: 'finish_cost_unit', type: 'number', min: 0 },
        { name: 'labor_cost', type: 'number', min: 0 },
        { name: 'waste_percent', type: 'number', min: 0, max: 100 },
        { name: 'margin_percent', type: 'number', min: 0, max: 1000 },
        { name: 'total_cost', type: 'number', required: false, min: 0 },
        { name: 'unit_cost', type: 'number', required: false, min: 0 },
        { name: 'suggested_price', type: 'number', required: false, min: 0 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_cost_calculations_created ON cost_calculations (created)'],
    })
    app.save(costCalculations)

    const settings = new Collection({
      name: 'store_settings',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule: "@request.auth.role = 'admin'",
      createRule: "@request.auth.role = 'admin'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        { name: 'company_name', type: 'text', required: true, max: 180 },
        { name: 'whatsapp', type: 'text', required: true, max: 30 },
        { name: 'cashback_percent', type: 'number', min: 0, max: 100 },
        { name: 'cashback_max_use_percent', type: 'number', min: 0, max: 100 },
        { name: 'minimum_order', type: 'number', min: 0 },
        { name: 'mercadopago_access_token', type: 'text', hidden: true, max: 500 },
        { name: 'mercadopago_public_key', type: 'text', max: 500 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(settings)
  },
  (app) => {
    const names = [
      'store_settings',
      'cost_calculations',
      'financial_entries',
      'payables',
      'inventory',
      'coupons',
      'orders',
      'carts',
      'products',
    ]
    for (let i = 0; i < names.length; i++) {
      try {
        app.delete(app.findCollectionByNameOrId(names[i]))
      } catch (_) {}
    }

    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const fields = ['role', 'phone', 'cashback_balance', 'address']
    for (let i = 0; i < fields.length; i++) {
      try {
        users.fields.removeByName(fields[i])
      } catch (_) {}
    }
    users.listRule = 'id = @request.auth.id'
    users.viewRule = 'id = @request.auth.id'
    users.createRule = ''
    users.updateRule = 'id = @request.auth.id'
    users.deleteRule = 'id = @request.auth.id'
    app.save(users)
  },
)
