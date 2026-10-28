migrate(
  (app) => {
    const products = app.findCollectionByNameOrId('products')

    if (!products.fields.getByName('unit_type')) {
      products.fields.add(
        new SelectField({
          name: 'unit_type',
          values: ['unidade', 'metro'],
          maxSelect: 1,
        }),
      )
    }

    if (!products.fields.getByName('pricing_type')) {
      products.fields.add(
        new SelectField({
          name: 'pricing_type',
          values: ['unitario', 'metragem_linear', 'metro_quadrado'],
          maxSelect: 1,
        }),
      )
    }

    if (!products.fields.getByName('min_measurement')) {
      products.fields.add(
        new NumberField({
          name: 'min_measurement',
          min: 0,
        }),
      )
    }

    app.save(products)
  },
  (app) => {
    try {
      const products = app.findCollectionByNameOrId('products')
      const fields = ['unit_type', 'pricing_type', 'min_measurement']
      for (let i = 0; i < fields.length; i++) {
        try {
          products.fields.removeByName(fields[i])
        } catch (_) {}
      }
      app.save(products)
    } catch (_) {}
  },
)
