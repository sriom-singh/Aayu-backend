
const pool = require("./db");

async function connectDatabase() {
  try {
    const result = await pool.query(
      "SELECT current_database() AS database, NOW() AS server_time"
    );

    console.log("PostgreSQL connected successfully");
    console.log("Database:", result.rows[0].database);

    return true;
  } catch (error) {
    console.error("Database connection failed:", error.message);
    return false;
  }
}

module.exports = connectDatabase;
