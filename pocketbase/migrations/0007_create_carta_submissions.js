// Coleção carta_submissions: modelos de papel de carta enviados pela ferramenta
// pública "Ferramentas Grátis". Qualquer visitante pode enviar (sem login); quando
// há sessão de cliente, o envio fica vinculado à conta. Só o admin lista, altera
// o status (novo → impresso), baixa as imagens e exclui.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const letters = new Collection({
      name: 'carta_submissions',
      type: 'base',
      listRule: "@request.auth.role = 'admin'",
      viewRule:
        "@request.auth.role = 'admin' || (@request.auth.id != '' && customer = @request.auth.id)",
      createRule:
        "(@request.body.customer = '' || @request.body.customer = @request.auth.id) && @request.body.status = 'novo'",
      updateRule: "@request.auth.role = 'admin'",
      deleteRule: "@request.auth.role = 'admin'",
      fields: [
        {
          name: 'customer',
          type: 'relation',
          required: false,
          collectionId: users.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'customer_name', type: 'text', required: true, max: 180 },
        { name: 'template', type: 'text', required: true, max: 40 },
        { name: 'size', type: 'text', required: true, max: 40 },
        { name: 'paper_color', type: 'text', max: 20 },
        { name: 'faces_data', type: 'json', required: true, maxSize: 300000 },
        {
          name: 'front_image',
          type: 'file',
          required: true,
          maxSelect: 1,
          maxSize: 10485760,
          mimeTypes: ['image/png'],
        },
        {
          name: 'back_image',
          type: 'file',
          required: true,
          maxSelect: 1,
          maxSize: 10485760,
          mimeTypes: ['image/png'],
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['novo', 'impresso'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_carta_submissions_created ON carta_submissions (created)'],
    })
    app.save(letters)
  },
  (app) => {
    const letters = app.findCollectionByNameOrId('carta_submissions')
    app.delete(letters)
  },
)
