const express = require("express");
const axios = require("axios");

const router = express.Router();

router.post("/create-payment", async (req, res) => {
  try {
    const { name, email, amount } = req.body;

    // Validate input
    if (!email || !amount) {
      return res.status(400).json({ message: "Missing fields" });
    }

    // Send request to Paystack
    const response = await axios.post(
      "https://api.paystack.co/transaction/initialize",
      {
        email: email,
        amount: amount * 100, // Paystack uses kobo
        metadata: {
          name: name
        }
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json"
        }
      }
    );

    // Return payment link
    res.json({
      authorization_url: response.data.data.authorization_url
    });

  } catch (error) {
    console.error(error.response?.data || error.message);
    res.status(500).json({ message: "Payment failed" });
  }
});

module.exports = router;