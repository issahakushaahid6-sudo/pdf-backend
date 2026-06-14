/**
 * =========================
 * IMPORTS
 * =========================
 */
const express = require("express");
const axios = require("axios");
const cors = require("cors");
require("dotenv").config();


/**
 * =========================
 * FIREBASE SETUP (SAFE)
 * =========================
 */
const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

const serviceAccountPath = path.join(__dirname, "serviceAccountKey.json");

if (!fs.existsSync(serviceAccountPath)) {
  console.error("❌ serviceAccountKey.json NOT FOUND");
  process.exit(1);
}

const serviceAccount = JSON.parse(
  fs.readFileSync(serviceAccountPath, "utf8")
);

// FIX PRIVATE KEY ISSUE (VERY IMPORTANT ON WINDOWS)
serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

/**
 * =========================
 * APP SETUP
 * =========================
 */
const app = express();

app.use(cors());
app.use(express.json());

/**
 * =========================
 * TEST ROUTE
 * =========================
 */
app.get("/", (req, res) => {
  res.send("Backend is working 🚀");
});

/**
 * =========================
 * CREATE PAYMENT (PAYSTACK)
 * =========================
 */
app.post("/create-payment", async (req, res) => {
  try {
    const { email, amount, name, source } = req.body;

    if (!email || !amount) {
      return res.status(400).json({ error: "Email and amount required" });
    }

    const response = await axios.post(
      "https://api.paystack.co/transaction/initialize",
      {
        email,
        amount: Number(amount) * 100,
        currency: "GHS",
        metadata: {
          name: name || "Anonymous",
          source: source || "website",
        },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
      }
    );

    return res.json(response.data.data);
  } catch (error) {
    console.log("CREATE PAYMENT ERROR:", error.response?.data || error.message);
    return res.status(500).json({ error: "Payment initialization failed" });
  }
});

/**
 * =========================
 * VERIFY PAYMENT + SAVE FIREBASE
 * =========================
 */
app.get("/verify/:reference", async (req, res) => {
  try {
    const reference = req.params.reference;

    const response = await axios.get(
      `https://api.paystack.co/transaction/verify/${reference}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        },
      }
    );

    const data = response.data.data;

    console.log("VERIFY STATUS:", data.status);

    // Save only successful payments
    if (data.status === "success") {
      await db.collection("donations").add({
        name: data.metadata?.name || "Unknown",
        email: data.customer?.email || "No email",
        amount: data.amount / 100,
        reference: data.reference,
        currency: data.currency,
        status: "success",
        paidAt: data.paid_at || null,
        createdAt: new Date(),
        source: data.metadata?.source || "website",
      });

      console.log("💾 Saved to Firestore");
    }

    return res.json(data);
  } catch (error) {
    console.log("VERIFY ERROR:", error.response?.data || error.message);
    return res.status(500).json({ error: "Verification failed" });
  }
});

/**
 * =========================
 * START SERVER
 * =========================
 */
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});