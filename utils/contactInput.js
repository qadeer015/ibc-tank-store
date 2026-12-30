const validator = require('validator');

function readContactInput(body = {}) {
    const value = {};
    for (const field of ['name', 'email', 'contact_no', 'city', 'subject', 'message']) {
        value[field] = typeof body[field] === 'string' ? body[field].trim() : '';
    }

    const errors = [];
    if (value.name.length < 2 || value.name.length > 255) errors.push('Name must be between 2 and 255 characters.');
    if (value.email.length > 255 || !validator.isEmail(value.email)) errors.push('Enter a valid email address (maximum 255 characters).');
    if (!/^(\+92\d{10}|03\d{9}|0\d{9})$/.test(value.contact_no)) errors.push('Enter a valid Pakistani phone number, such as 03001234567 or +923001234567.');
    if (!value.city || value.city.length > 100) errors.push('Enter a city (maximum 100 characters).');
    if (!value.subject || value.subject.length > 200) errors.push('Enter a subject (maximum 200 characters).');
    if (!value.message || value.message.length > 5000) errors.push('Enter a message (maximum 5000 characters).');

    return { value, errors };
}

module.exports = { readContactInput };
