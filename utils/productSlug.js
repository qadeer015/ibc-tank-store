function productSlug(name) {
    let slug = String(name || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 200)
        .replace(/-+$/g, '');
    if (!slug || /^\d+$/.test(slug)) slug = slug ? `product-${slug}` : 'product';
    return slug;
}

module.exports = { productSlug };
