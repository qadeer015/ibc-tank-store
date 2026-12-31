// models/Contact.js
const db = require("../config/db");

// Older requests were saved without is_quote and are only identifiable by their message
const IS_QUOTE = "(COALESCE(is_quote, 0) = 1 OR COALESCE(message, '') LIKE 'Quote Request - %')";

class Contact {
    static async create(name, email, message, contact_no, city, subject) {
        const [insertResult] = await db.execute(
            'INSERT INTO contacts (name, email, message, contact_no, city, subject) VALUES (?, ?, ?, ?, ?, ?)',
            [name, email, message, contact_no, city, subject]
        );

        const [rows] = await db.execute(
            'SELECT * FROM contacts WHERE id = ?',
            [insertResult.insertId]
        );

        return rows[0];
    }

    static async createQuote({ name, contact_no, city, product_type, quantity, intended_usage }) {
        await db.execute(
            `INSERT INTO contacts (name, contact_no, message, city, product_type, quantity, intended_usage, is_quote)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            [name, contact_no, `Quote Request - ${product_type || 'Not specified'}`,
                city, product_type, quantity, intended_usage]
        );
    }

    static async getQuotes() {
        const [rows] = await db.execute(`SELECT * FROM contacts WHERE ${IS_QUOTE} ORDER BY created_at DESC`);
        return rows;
    }

    static async getAll() {
        const [rows] = await db.execute(`SELECT * FROM contacts WHERE NOT ${IS_QUOTE} ORDER BY created_at DESC`);
        return rows;
    }

    static async delete(id) {
        await db.execute('UPDATE contacts SET name = NULL, email = NULL, message = NULL WHERE id = ?', [id]);
        const result = await db.execute('DELETE FROM contacts WHERE id = ?', [id]);
        return result;
    }

    static async getById(id) {
        const [rows] = await db.execute('SELECT * FROM contacts WHERE id = ?', [id]);
        return rows[0];
    }

    static async updateStatus(id, status) {
        await db.execute('UPDATE contacts SET status = ? WHERE id = ?', [status, id]);
    }

    static async count() {
        const [rows] = await db.execute(`SELECT COUNT(*) AS count FROM contacts WHERE NOT ${IS_QUOTE}`);
        return rows[0].count;
    }
}

module.exports = Contact;
