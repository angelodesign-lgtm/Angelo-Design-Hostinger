// Arquivamento e exclusão automáticas de pedidos.
//
// Regras:
//   - Pedido com mais de 30 dias desde a criação -> archived = true
//     (rotina diária; e também como backfill idempotente na migration 0034).
//   - Pedido arquivado há mais de 3 meses -> EXCLUÍDO definitivamente
//     (rotina diária). A referência de tempo é o campo archived_at (data em
//     que o pedido foi arquivado); como backfill, pedidos já arquivados antes
//     desta rotina recebem archived_at = created.
//
// A coleção orders lê orders completo no painel (Dashboard/Financeiro/etc.),
// então estas rotinas NÃO mudam status de pagamento/produção: só o campo
// archived/archived_at e, depois de 3 meses, o delete físico.
//
// IMPORTANTE (JSVM): funções de topo de arquivo NÃO são visíveis dentro dos
// callbacks deste projeto ("Hook scoping error") — todos os helpers ficam
// inline em cada callback.
cronAdd('angeloArchiveOldOrders', '0 4 * * *', () => {
  // Data limite: agora - 30 dias, formato aceito pelo filtro do PocketBase.
  const limit = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19)
  const old = $app.findRecordsByFilter(
    'orders',
    "archived = false || archived = ''",
    '-created',
    0,
    0,
  )
  let count = 0
  old.forEach((order) => {
    if (order.getString('created').slice(0, 19) >= limit) return
    order.set('archived', true)
    if (!order.getString('archived_at')) {
      order.set('archived_at', order.getString('created'))
    }
    $app.save(order)
    count += 1
  })
  console.log('[angeloArchive] pedidos arquivados agora: ' + count + ' (limite ' + limit + ')')
})

cronAdd('angeloDeleteArchivedOrders', '30 4 * * *', () => {
  // Limite: agora - 3 meses (~90 dias), contados do ARQUIVAMENTO
  // (archived_at; fallback created para legados).
  const limit = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19)
  const archived = $app.findRecordsByFilter('orders', 'archived = true', '-created', 0, 0)
  let deleted = 0
  archived.forEach((order) => {
    const ref = order.getString('archived_at') || order.getString('created')
    if (ref.slice(0, 19) >= limit) return
    $app.delete(order)
    deleted += 1
  })
  console.log(
    '[angeloArchive] pedidos arquivados excluídos: ' + deleted + ' (limite ' + limit + ')',
  )
})
