// Campo archived_at (data do arquivamento) na coleção orders, para a rotina
// que exclui pedidos arquivados há mais de 3 meses. Idempotente (padrão 0031:
// só salva quando o campo não existe). Backfill: quem já está arquivado (ou
// já passou de 30 dias) ganha archived_at = created.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('orders')
    let changed = false
    if (!col.fields.getByName('archived_at')) {
      col.fields.add(new DateField({ name: 'archived_at' }))
      changed = true
    }
    col.addIndex('idx_orders_archived_at', false, 'archived_at', '')
    app.save(col)

    if (changed) {
      const threshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19)
      const rows = app.findRecordsByFilter(
        'orders',
        "archived = true || created < '" + threshold + "'",
        '-created',
        0,
        0,
      )
      rows.forEach((order) => {
        if (order.getString('archived_at')) return
        order.set('archived_at', order.getString('created'))
        app.save(order)
      })
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('orders')
    col.removeIndex('idx_orders_archived_at')
    const field = col.fields.getByName('archived_at')
    if (field) {
      col.fields.removeByName('archived_at')
    }
    app.save(col)
  },
)
