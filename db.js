const mysql = require("mysql2/promise");
require("dotenv").config();

const pool = mysql.createPool({
    host: process.env.HOST,
    user: process.env.UTIL,
    password: process.env.PASSWORD,
    connectionLimit : 10,
    ssl: {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true
  }
});

module.exports = pool;