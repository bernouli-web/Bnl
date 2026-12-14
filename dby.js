const mysql = require("mysql2/promise");
const env = require("dotenv");

env.config();

const pool = mysql.createPool({
    host: process.env.HOST,
    user: process.env.UTIL,
    password: process.env.PASSWORD,
    database : process.env.DATABASE,
    connectionLimit : 10,
    ssl: {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true
  }
});
console.log("successfully connected to gendb");

module.exports = pool;
