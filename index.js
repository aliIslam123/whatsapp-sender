const express = require("express");
const bodyParser = require("body-parser");
const { Client, RemoteAuth } = require("whatsapp-web.js");
const { MongoStore } = require("wwebjs-mongo");
const mongoose = require("mongoose");
const qrcode = require("qrcode");

const app = express();
app.use(bodyParser.json());

let qrCodeData = null;
let isClientReady = false;
let client; // هنخليه يتعرف بعد اتصال MongoDB

// الاتصال بـ MongoDB Atlas
mongoose.connect(process.env.MONGO_URI).then(() => {
  console.log("✅ متصل بقاعدة بيانات MongoDB Atlas");

  const store = new MongoStore({ mongoose });

  client = new Client({
    authStrategy: new RemoteAuth({
      store,
      backupSyncIntervalMs: 600000, // كل 10 دقائق يرفع نسخة من السيشن
    }),
    puppeteer: {
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--no-first-run",
        "--no-zygote",
        "--single-process",
        "--disable-gpu",
      ],
    },
  });

  // حفظ QR لما يتولد
  client.on("qr", (qr) => {
    qrCodeData = qr;
    console.log("📲 افتح /qr من لينك Railway واعمل Scan للـ QR");
  });

  // أول ما الكلاينت يجهز
  client.on("ready", () => {
    isClientReady = true;
    console.log("✅ WhatsApp Client جاهز!");
  });

  client.initialize();
});

// Route لعرض QR
app.get("/qr", async (req, res) => {
  if (!qrCodeData) {
    return res.send("❌ مفيش QR متاح دلوقتي أو العميل جاهز بالفعل.");
  }
  try {
    const qrImage = await qrcode.toDataURL(qrCodeData);
    res.send(`
      <html>
        <body style="display:flex;justify-content:center;align-items:center;height:100vh;flex-direction:column;">
          <h2>📲 اعمل Scan للـ QR ده من واتساب</h2>
          <img src="${qrImage}" />
        </body>
      </html>
    `);
  } catch (err) {
    res.status(500).send("Error generating QR: " + err);
  }
});

// Route لإرسال رسالة
app.post("/send", async (req, res) => {
  const { number, message } = req.body;

  if (!isClientReady) {
    return res
      .status(401)
      .send({ error: "❌ العميل مش متصل، لازم تعمل Scan للـ QR الأول" });
  }

  if (!number || !message) {
    return res.status(400).send("❌ لازم تبعت رقم و رسالة");
  }

  try {
    await client.sendMessage(number + "@c.us", message);
    res.send("✅ تم إرسال الرسالة بنجاح");
  } catch (err) {
    res.status(500).send("❌ حصل خطأ: " + err);
  }
});

// تشغيل السيرفر
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
