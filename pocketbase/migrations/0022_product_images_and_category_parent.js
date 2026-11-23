/// <reference path="../pb_data/types.d.ts" />
// v0.0.73: subcategorias (product_categories.parent) e galeria de fotos
// (products.images JSON + products.photos arquivos até 10). Idempotente:
// cria os campos somente se ainda não existirem, e libera o image_url
// obrigatório para permitir produto apenas com fotos enviadas.
migrate(
  (app) => {
    const categories = app.findCollectionByNameOrId('product_categories')
    let categoriesChanged = false
    if (!categories.fields.getByName('parent')) {
      categories.fields.add(new TextField({ name: 'parent', max: 200 }))
      categoriesChanged = true
    }
    const parentIndex =
      'CREATE INDEX idx_product_categories_parent ON product_categories (`parent`)'
    if (categories.indexes.indexOf(parentIndex) === -1) {
      categories.indexes.push(parentIndex)
      categoriesChanged = true
    }
    if (categoriesChanged) app.save(categories)

    const products = app.findCollectionByNameOrId('products')
    let productsChanged = false
    if (!products.fields.getByName('images')) {
      products.fields.add(new JSONField({ name: 'images', maxSize: 50000 }))
      productsChanged = true
    }
    if (!products.fields.getByName('photos')) {
      products.fields.add(
        new FileField({
          name: 'photos',
          maxSelect: 10,
          maxSize: 5242880,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        }),
      )
      productsChanged = true
    }
    const imageUrl = products.fields.getByName('image_url')
    if (imageUrl && imageUrl.required) {
      imageUrl.required = false
      productsChanged = true
    }
    if (productsChanged) app.save(products)
  },
  (app) => {
    const products = app.findCollectionByNameOrId('products')
    for (var i = 0; i < ['images', 'photos'].length; i++) {
      try {
        products.fields.removeByName(['images', 'photos'][i])
      } catch (_) {}
    }
    app.save(products)
    const categories = app.findCollectionByNameOrId('product_categories')
    try {
      categories.fields.removeByName('parent')
    } catch (_) {}
    categories.indexes = categories.indexes.filter(function (index) {
      return index.indexOf('idx_product_categories_parent') === -1
    })
    app.save(categories)
  },
)
