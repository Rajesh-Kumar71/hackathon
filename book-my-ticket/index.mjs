//  CREATE TABLE seats (
//      id SERIAL PRIMARY KEY,
//      name VARCHAR(255),
//      isbooked INT DEFAULT 0
//  );
// INSERT INTO seats (isbooked)
// SELECT 0 FROM generate_series(1, 20);

// CREATE TABLE users (
//   id SERIAL PRIMARY KEY,
//   name VARCHAR(255) NOT NULL,
//   email VARCHAR(255) UNIQUE NOT NULL,
//   password_hash TEXT NOT NULL,
//   created_at TIMESTAMP DEFAULT NOW()
// );


// CREATE TABLE auth_tokens (
//   token TEXT PRIMARY KEY,
//   user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
//   created_at TIMESTAMP DEFAULT NOW()
// );


import express from "express";
import pg from "pg";
import { dirname } from "path";
import { fileURLToPath } from "url";
import cors from "cors";


import crypto from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));

const port = process.env.PORT || 8080;



// Equivalent to mongoose connection
// Pool is nothing but group of connections
// If you pick one connection out of the pool and release it
// the pooler will keep that connection open for sometime to other clients to reuse
const pool = new pg.Pool({
  host: "localhost",
  port: 5433,
  user: "postgres",
  password: "postgres",
  database: "sql_class_2_db",
  max: 20,
  connectionTimeoutMillis: 0,
  idleTimeoutMillis: 0,
});

const app = new express();
app.use(cors());


app.use(express.json());


function normalizeEmail(email = "") {
  return String(email).trim().toLowerCase();
}


function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}


function verifyPassword(password, storedHash) {
  const [salt, savedHash] = String(storedHash || "").split(":");
  if (!salt || !savedHash) return false;

   const derivedHash = crypto.scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(savedHash, "hex");
  const b = Buffer.from(derivedHash, "hex");

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}


async function createToken(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  await pool.query(
    "INSERT INTO auth_tokens (token, user_id) VALUES ($1, $2)",
    [token, userId]
  );
  return token;
}

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const [scheme, token] = authHeader.split(" ");

    if (scheme !== "Bearer" || !token) {
      return res.status(401).send({ error: "Unauthorized. Token required." });
    }

    const sql = `
      SELECT u.id, u.name, u.email
      FROM auth_tokens t
      INNER JOIN users u ON u.id = t.user_id
      WHERE t.token = $1
      LIMIT 1
    `;
    const result = await pool.query(sql, [token]);

    if (result.rowCount === 0) {
      return res.status(401).send({ error: "Invalid token" });
    }

    req.user = result.rows[0];
    req.token = token;
    next();
  } catch (ex) {
    console.log(ex);
    return res.status(500).send({ error: "Auth failed" });
  }
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_tokens (
      token TEXT PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    ALTER TABLE seats
    ADD COLUMN IF NOT EXISTS booked_by_user_id INT REFERENCES users(id) ON DELETE SET NULL
  `);
}




app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});
//get all seats
app.get("/seats", async (req, res) => {
  const result = await pool.query("select * from seats"); // equivalent to Seats.find() in mongoose
  res.send(result.rows);
});


app.post("/auth/register", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (!name || !email || !password) {
      return res.status(400).send({ error: "name, email and password are required" });
    }

    if (password.length < 6) {
      return res.status(400).send({ error: "Password must be at least 6 characters" });
    }

    const passwordHash = hashPassword(password);

    const sql = `
      INSERT INTO users (name, email, password_hash)
      VALUES ($1, $2, $3)
      RETURNING id, name, email
    `;
    const result = await pool.query(sql, [name, email, passwordHash]);

    const user = result.rows[0];
    const token = await createToken(user.id);

    res.status(201).send({
      message: "User registered successfully",
      user,
      token,
    });
  } catch (ex) {
    console.log(ex);
    if (ex.code === "23505") {
      return res.status(409).send({ error: "Email already registered" });
    }
    res.status(500).send({ error: "Registration failed" });
  }
});


app.post("/auth/login", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).send({ error: "email and password are required" });
    }

    const sql = `
      SELECT id, name, email, password_hash
      FROM users
      WHERE email = $1
      LIMIT 1
    `;
    const result = await pool.query(sql, [email]);

    if (result.rowCount === 0) {
      return res.status(401).send({ error: "Invalid email or password" });
    }

    const userRow = result.rows[0];
    const isValid = verifyPassword(password, userRow.password_hash);

    if (!isValid) {
      return res.status(401).send({ error: "Invalid email or password" });
    }

    const token = await createToken(userRow.id);

    res.send({
      message: "Login successful",
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
      },
      token,
    });
  } catch (ex) {
    console.log(ex);
    res.status(500).send({ error: "Login failed" });
  }
});


//book a seat give the seatId and your name

app.put("/:id/:name", authMiddleware, async (req, res) => {
  let conn;
  try {
    const id = req.params.id;
    const name = req.params.name;
    // payment integration should be here
    // verify payment
    conn = await pool.connect(); // pick a connection from the pool
    //begin transaction
    // KEEP THE TRANSACTION AS SMALL AS POSSIBLE
    await conn.query("BEGIN");
    //getting the row to make sure it is not booked
    /// $1 is a variable which we are passing in the array as the second parameter of query function,
    // Why do we use $1? -> this is to avoid SQL INJECTION
    // (If you do ${id} directly in the query string,
    // then it can be manipulated by the user to execute malicious SQL code)
    const sql = "SELECT * FROM seats where id = $1 and isbooked = 0 FOR UPDATE";
    const result = await conn.query(sql, [id]);

    //if no rows found then the operation should fail can't book
    // This shows we Do not have the current seat available for booking
    if (result.rowCount === 0) {
      res.send({ error: "Seat already booked" });
      return;
    }
    //if we get the row, we are safe to update
  
    const sqlU =  `
      update seats
      set isbooked = 1, name = $2, booked_by_user_id = $3
      where id = $1
      RETURNING *
    `;
    const updateResult = await conn.query(sqlU, [id, req.user.name, req.user.id]); //  We are using $1, $2, and $3 as placeholders to safely pass values and avoid SQL injection

    //end transaction by committing
    
    await conn.query("COMMIT");
    res.send(updateResult.rows[0]);
  } catch (ex) {
    console.log(ex);
    if (conn) {
      try {
        await conn.query("ROLLBACK"); 
      } catch (rollbackError) {
        console.log(rollbackError);
      }
    }
    res.status(500).send({ error: "Booking failed" }); 
  } finally {
    if (conn) conn.release(); 
  }
});


ensureSchema()
  .then(() => {
    app.listen(port, () => console.log("Server starting on port: " + port));
  })
  .catch((ex) => {
    console.log("Schema init failed:", ex);
    process.exit(1);
  });
