// models/Product.js
const db = require("../config/db");
const { parseJsonField } = require("../utils/jsonField");
const { escapeLike } = require("../utils/search");
const { catalogQuery } = require("../utils/catalogFilters");
const { productSlug } = require("../utils/productSlug");

class Product {
    static normalize(product) {
        if (!product) return product;
        product.additional_info = parseJsonField(product.additional_info);
        product.specs = parseJsonField(product.specs);
        return product;
    }

    static normalizeAll(products) {
        if (!Array.isArray(products)) return products;
        return products.map((product) => this.normalize(product));
    }

    static async create(name, description, price, images, category_id, product_condition, stock, additional_info = null, specs = null, sale_price = null, margin_percent = null) {
        // `images` can be a JSON string, array or single url string
        let imgs = [];
        if (images) {
            if (typeof images === 'string') {
                try {
                    imgs = JSON.parse(images);
                    if (!Array.isArray(imgs)) imgs = [imgs];
                } catch (err) {
                    imgs = [images];
                }
            } else if (Array.isArray(images)) {
                imgs = images;
            } else if (typeof images === 'object' && images !== null) {
                // fallback
                imgs = [String(images)];
            }
        }

        const primaryImage = imgs.length ? imgs[0] : null;

        // Parse JSON fields if they're strings
        let additionalInfoJson = null;
        let specsJson = null;

        if (additional_info) {
            additionalInfoJson = typeof additional_info === 'string' ? JSON.parse(additional_info) : additional_info;
        }

        if (specs) {
            specsJson = typeof specs === 'string' ? JSON.parse(specs) : specs;
        }

        const baseSlug = productSlug(name);
        let insertResult;
        for (let suffix = 1; suffix <= 1000; suffix++) {
            const slug = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
            try {
                [insertResult] = await db.execute(
                    'INSERT INTO products (name, slug, description, price, image, category_id, product_condition, stock, additional_info, specs, sale_price, margin_percent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [name, slug, description, price, primaryImage, category_id, product_condition, stock, JSON.stringify(additionalInfoJson), JSON.stringify(specsJson), sale_price, margin_percent]
                );
                break;
            } catch (error) {
                if (error.code !== 'ER_DUP_ENTRY' || !/for key ['`](?:[^'`]*\.)?(?:products_slug_unique|slug)['`]/i.test(error.sqlMessage || '')) throw error;
                if (suffix === 1000) throw error;
            }
        }

        const productId = insertResult.insertId;

        // Insert product_images rows if any
        if (imgs.length) {
            for (let i = 0; i < imgs.length; i++) {
                const url = imgs[i];
                await db.execute(
                    'INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)',
                    [productId, url, i]
                );
            }
        }

        const [rows] = await db.execute(
            'SELECT * FROM products WHERE id = ?',
            [productId]
        );
        return this.normalize(rows[0]);
    }

    static async count() {
        const [rows] = await db.execute('SELECT COUNT(*) AS count FROM products');
        return rows[0].count;
    }

    static async getAll() {
        const sqlQuery = `
            SELECT p.*, c.name AS category_name
            FROM products p
            JOIN categories c ON p.category_id = c.id
            ORDER BY p.created_at DESC
        `;
        const [rows] = await db.execute(sqlQuery);
        return await this.attachImages(this.normalizeAll(rows));
    }

    static async getSitemapEntries() {
        const [rows] = await db.execute(
            'SELECT slug, created_at FROM products ORDER BY created_at DESC'
        );
        return rows;
    }

    // Every product of a category (no stock filter / no limit) — used by the admin category detail page.
    static async getByCategory(categoryId) {
        const sqlQuery = `
            SELECT p.*, c.name AS category_name
            FROM products p
            JOIN categories c ON p.category_id = c.id
            WHERE p.category_id = ?
            ORDER BY p.created_at DESC
        `;
        const [rows] = await db.execute(sqlQuery, [categoryId]);
        return await this.attachImages(this.normalizeAll(rows));
    }

    static async getById(id) {
        const [rows] = await db.execute(`
            SELECT 
                p.*,
                c.name AS category_name,
                c.slug AS category_slug,
                COALESCE(r.rating, 0) AS rating,
                COALESCE(r.rating_count, 0) AS rating_count
            FROM products p
            JOIN categories c ON p.category_id = c.id
            LEFT JOIN (
                SELECT 
                    product_id,
                    ROUND(AVG(rating), 1) AS rating,
                    COUNT(*) AS rating_count
                FROM reviews
                GROUP BY product_id
            ) r ON r.product_id = p.id
            WHERE p.id = ?;`,
            [id]);
        const product = rows[0];
        if (!product) return null;

        // Fetch images from product_images
        try {
            const [imgRows] = await db.execute('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order ASC', [id]);
            product.images = imgRows.map(r => r.url);
            // ensure image (primary) is set
            if (!product.image && product.images.length) product.image = product.images[0];
        } catch (err) {
            product.images = product.image ? [product.image] : [];
        }

        return this.normalize(product);
    }

    static async getBySlug(slug) {
        const [rows] = await db.execute('SELECT id FROM products WHERE slug = ? LIMIT 1', [slug]);
        return rows.length ? this.getById(rows[0].id) : null;
    }

    // Helper: Attach images array to products from product_images table
    static async attachImages(products) {
        if (!products || !Array.isArray(products)) return products;

        try {
            for (const product of products) {
                const [imgRows] = await db.execute(
                    'SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order ASC',
                    [product.id]
                );
                product.images = imgRows.map(r => r.url);
                if (!product.image && product.images.length) {
                    product.image = product.images[0];
                }
            }
        } catch (err) {
            console.error('Error attaching images:', err);
        }
        return products;
    }

    static async delete(id) {
        // delete image rows first
        try {
            await db.execute('DELETE FROM product_images WHERE product_id = ?', [id]);
        } catch (err) {
            // ignore
        }
        const result = await db.execute('DELETE FROM products WHERE id = ?', [id]);
        return result;
    }

    static async getTopRated(minRating = 4, limit = 5) {
        try {
            minRating = Number(minRating) || 4;
            limit = Number(limit) || 5;

            const sql = `
      SELECT 
        p.*,
        c.name AS category_name,
        ROUND(AVG(r.rating), 1) AS rating,
        COUNT(r.id) AS rating_count
      FROM products p
      JOIN categories c ON p.category_id = c.id
      LEFT JOIN reviews r ON r.product_id = p.id
      GROUP BY p.id, c.name
      HAVING rating >= ${minRating}
      ORDER BY rating DESC, rating_count DESC
      LIMIT ${limit}
    `;

            const [rows] = await db.execute(sql);
            return await this.attachImages(this.normalizeAll(rows));

        } catch (error) {
            console.error('Error in getTopRated:', error);
            throw error;
        }
    }


    static async getLatest(limit = 8) {
        try {
            limit = Number(limit) || 8;

            const [rows] = await db.execute(
                `SELECT p.*, c.name AS category_name 
                 FROM products p
                 JOIN categories c ON p.category_id = c.id
                 ORDER BY p.created_at DESC
                 LIMIT ${limit}`
            );
            return await this.attachImages(this.normalizeAll(rows));
        } catch (error) {
            console.error('Error in getLatest:', error);
            throw error;
        }
    }

    static async updateProduct(id, name, description, price, image, category_id, product_condition, stock, additional_info = null, specs = null, sale_price = null, margin_percent = null) {
        // `image` may be a JSON array string, an array, or a single url
        let imgs = [];
        if (image) {
            if (typeof image === 'string') {
                try {
                    imgs = JSON.parse(image);
                    if (!Array.isArray(imgs)) imgs = [imgs];
                } catch (err) {
                    imgs = [image];
                }
            } else if (Array.isArray(image)) {
                imgs = image;
            } else if (typeof image === 'object' && image !== null) {
                imgs = [String(image)];
            }
        }

        const primaryImage = imgs.length ? imgs[0] : null;

        // Parse JSON fields if they're strings
        let additionalInfoJson = null;
        let specsJson = null;

        if (additional_info) {
            additionalInfoJson = typeof additional_info === 'string' ? JSON.parse(additional_info) : additional_info;
        }

        if (specs) {
            specsJson = typeof specs === 'string' ? JSON.parse(specs) : specs;
        }

        const [result] = await db.execute(
            'UPDATE products SET name = ?, description = ?, price = ?, image = ?, category_id = ?, product_condition = ?, stock = ?, additional_info = ?, specs = ?, sale_price = ?, margin_percent = ? WHERE id = ?',
            [name, description, price, primaryImage, category_id, product_condition, stock, JSON.stringify(additionalInfoJson), JSON.stringify(specsJson), sale_price, margin_percent, id]
        );

        // replace images in product_images
        try {
            await db.execute('DELETE FROM product_images WHERE product_id = ?', [id]);
            if (imgs.length) {
                for (let i = 0; i < imgs.length; i++) {
                    const url = imgs[i];
                    await db.execute('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)', [id, url, i]);
                }
            }
        } catch (err) {
            console.error('Failed to update product_images for product', id, err);
        }

        return result;
    }

    static async getRelated(product, limit = 4) {
        if (!product || !product.category_id) return [];

        const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 4, 1), 12);
        const condition = product.product_condition || '';

        const [rows] = await db.execute(
            `SELECT p.*, c.name AS category_name
             FROM products p
             JOIN categories c ON p.category_id = c.id
             WHERE p.category_id = ? AND p.id <> ?
             ORDER BY (LOWER(IFNULL(p.product_condition, '')) = LOWER(?)) DESC, p.created_at DESC
             LIMIT ${safeLimit}`,
            [product.category_id, product.id, condition]
        );

        return await this.attachImages(rows);
    }

    static async filter(filters) {
        const { sql, params } = catalogQuery(filters);
        const [rows] = await db.execute(sql, params);
        return await this.attachImages(rows);
    }

    static async search({ query, categoryId, minPrice, maxPrice, product_condition }) {
        try {
            let sql = `SELECT p.*, c.name AS category_name`;
            const params = [];
            const term = typeof query === 'string' ? query.trim() : '';

            if (term) {
                const like = `%${escapeLike(term)}%`;
                const prefix = `${escapeLike(term)}%`;
                sql += `,
                    (
                        (LOWER(p.name) = LOWER(?)) * 100 +
                        (LOWER(p.name) LIKE LOWER(?) ESCAPE '\\\\') * 50 +
                        (LOWER(p.name) LIKE LOWER(?) ESCAPE '\\\\') * 30 +
                        (LOWER(c.name) LIKE LOWER(?) ESCAPE '\\\\') * 20 +
                        (LOWER(IFNULL(p.description, '')) LIKE LOWER(?) ESCAPE '\\\\') * 10 +
                        (LOWER(CAST(IFNULL(p.specs, '') AS CHAR)) LIKE LOWER(?) ESCAPE '\\\\') * 10 +
                        (LOWER(CAST(IFNULL(p.additional_info, '') AS CHAR)) LIKE LOWER(?) ESCAPE '\\\\') * 5
                    ) AS relevance`;
                params.push(term, prefix, like, like, like, like, like);
            } else {
                sql += `, 0 AS relevance`;
            }

            sql += `
                       FROM products p
                       JOIN categories c ON p.category_id = c.id
                       WHERE 1=1`;

            if (term) {
                const like = `%${escapeLike(term)}%`;
                sql += ` AND (
                    p.name LIKE ? ESCAPE '\\\\'
                    OR IFNULL(p.description, '') LIKE ? ESCAPE '\\\\'
                    OR c.name LIKE ? ESCAPE '\\\\'
                    OR CAST(IFNULL(p.specs, '') AS CHAR) LIKE ? ESCAPE '\\\\'
                    OR CAST(IFNULL(p.additional_info, '') AS CHAR) LIKE ? ESCAPE '\\\\'
                    OR IFNULL(p.product_condition, '') LIKE ? ESCAPE '\\\\'
                )`;
                params.push(like, like, like, like, like, like);
            }

            if (categoryId) {
                const id = parseInt(categoryId, 10);
                if (Number.isInteger(id)) {
                    sql += ` AND p.category_id = ?`;
                    params.push(id);
                }
            }

            if (minPrice != null && minPrice !== '' && Number.isFinite(Number(minPrice))) {
                sql += ` AND p.price >= ?`;
                params.push(Number(minPrice));
            }

            if (maxPrice != null && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
                sql += ` AND p.price <= ?`;
                params.push(Number(maxPrice));
            }

            if (product_condition) {
                sql += ` AND LOWER(p.product_condition) = ?`;
                params.push(String(product_condition).toLowerCase());
            }

            sql += term
                ? ` ORDER BY relevance DESC, p.created_at DESC`
                : ` ORDER BY p.created_at DESC`;

            const [rows] = await db.execute(sql, params);
            return await this.attachImages(this.normalizeAll(rows));
        } catch (error) {
            console.error('Error in search:', error);
            throw error;
        }
    }

    static async suggest(query, limit = 6) {
        const term = typeof query === 'string' ? query.trim() : '';
        if (term.length < 2) return [];

        const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 8);
        const like = `%${escapeLike(term)}%`;
        const prefix = `${escapeLike(term)}%`;
        const [rows] = await db.execute(
            `SELECT p.id, p.name, p.price, c.name AS category_name
             FROM products p
             JOIN categories c ON p.category_id = c.id
             WHERE p.name LIKE ? ESCAPE '\\\\'
                OR c.name LIKE ? ESCAPE '\\\\'
             ORDER BY (LOWER(p.name) LIKE LOWER(?) ESCAPE '\\\\') DESC, p.name ASC
             LIMIT ${safeLimit}`,
            [like, like, prefix]
        );
        return rows;
    }
    // static async search({ query, categoryId, minPrice, maxPrice, product_condition }) {
    //     let sql = `SELECT p.*, c.name AS category_name 
    //                FROM products p
    //                JOIN categories c ON p.category_id = c.id
    //                WHERE 1=1`;
    //     const params = [];

    //     if (query) {
    //         sql += ` AND (p.name LIKE ? OR p.description LIKE ?)`;
    //         params.push(`%${query}%`, `%${query}%`);
    //     }

    //     if (categoryId) {
    //         sql += ` AND p.category_id = ?`;
    //         params.push(categoryId);
    //     }

    //     if (minPrice) {
    //         sql += ` AND p.price >= ?`;
    //         params.push(minPrice);
    //     }

    //     if (maxPrice) {
    //         sql += ` AND p.price <= ?`;
    //         params.push(maxPrice);
    //     }

    //     if (product_condition) {
    //         sql += ` AND p.product_condition = ?`;
    //         params.push(product_condition);
    //     }

    //     sql += ` ORDER BY p.created_at DESC`;

    //     const [rows] = await db.execute(sql, params);
    //     return rows;
    // }
}

module.exports = Product;
