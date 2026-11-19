// Dados da empresa: endereço, site, e-mail, CNPJ e Instagram na coleção de
// configurações da loja. Exibidos no cabeçalho dos documentos do painel.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    const names = [
      'company_address',
      'company_site',
      'company_email',
      'company_cnpj',
      'company_instagram',
    ]
    let changed = false
    for (const name of names) {
      if (!col.fields.getByName(name)) {
        col.fields.add(new TextField({ name: name, max: 300 }))
        changed = true
      }
    }
    if (changed) app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('store_settings')
    const names = [
      'company_address',
      'company_site',
      'company_email',
      'company_cnpj',
      'company_instagram',
    ]
    let changed = false
    for (const name of names) {
      if (col.fields.getByName(name)) {
        col.fields.removeByName(name)
        changed = true
      }
    }
    if (changed) app.save(col)
  },
)
