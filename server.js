// server.js
const express = require('express');
const app = require('./config/app')(express());

if (process.env.NODE_ENV !== 'production') {
    app.listen(process.env.PORT, () => console.log(`Server running on http://localhost:${process.env.PORT}`));
} else {
    module.exports = app;
}