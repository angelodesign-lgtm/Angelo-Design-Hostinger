// Nova coleção `documents` (painel > Documentos): guarda cada documento gerado
// (ordem de serviço, recibo, orçamento) para numeração sequencial por tipo
// (OS-0001, REC-0001, ORC-0001). Os dados do documento ficam no próprio registro
// (snapshot JSON) para o PDF/QR ser sempre reemitível. Idempotente: só cria se
// a coleção ainda não existir.
migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('documents')
      return // já existe — nada a fazer
    } catch (_) {
      // não existe: cria abaixo
    }

    const collection = new Collection({
      name: 'documents',
      type: 'base',
      listRule: '@request.auth.role = "admin"',
      viewRule: '@request.auth.role = "admin"',
      createRule: '@request.auth.role = "admin"',
      updateRule: '@request.auth.role = "admin"',
      deleteRule: '@request.auth.role = "admin"',
      fields: [
        {
          name: 'doc_type',
          type: 'select',
          values: ['ordem_servico', 'recibo', 'orcamento'],
          maxSelect: 1,
          required: true,
        },
        { name: 'doc_number', type: 'number', onlyInt: true, min: 1, required: true },
        { name: 'order', type: 'text' },
        { name: 'customer_name', type: 'text', required: true },
        { name: 'customer_phone', type: 'text' },
        { name: 'customer_email', type: 'text' },
        { name: 'customer_address', type: 'text' },
        { name: 'items', type: 'json', required: true },
        { name: 'subtotal', type: 'number', required: true },
        { name: 'discount_amount', type: 'number' },
        { name: 'total', type: 'number', required: true },
        { name: 'notes', type: 'text' },
      ],
    })
    app.save(collection)

    // Índice de unicidade (tipo + número). O `created` ainda não existe nesta
    // etapa do migrate, então só indexamos campos declarados aqui.
    collection.addIndex('idx_documents_type_number', true, 'doc_type, doc_number', '')
    app.save(collection)
  },
  (app) => {
    // down: remove a coleção (o app volta ao estado anterior à feature).
    try {
      const col = app.findCollectionByNameOrId('documents')
      app.delete(col)
    } catch (_) {
      // já removida
    }
  },
)
