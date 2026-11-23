// Campo `archived` na coleção orders: arquivar é organização visual do painel
// (o pedido some da lista principal e vai para a aba "Arquivados"), não muda
// status de pagamento/produção nem apaga o pedido do financeiro/dashboard.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('orders')
    if (!col.fields.getByName('archived')) {
      col.fields.add(new BoolField({ name: 'archived' }))
    }
    col.addIndex('idx_orders_archived', false, 'archived', '')
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('orders')
    col.removeIndex('idx_orders_archived')
    const field = col.fields.getByName('archived')
    if (field) {
      col.fields.removeByName('archived')
    }
    app.save(col)
  },
)
