require("dotenv").config();
const express = require("express");
const cors = require("cors");
const profileRoutes = require("./routes/profile");
const { profileRateLimiter } = require("./middleware/rateLimiter");

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => res.status(200).json({ status: "ok" }));

app.get("/", (req, res) => {
  res.status(200).json({
    message: "LinkedIn Profile API — no UI, this is a JSON API",
    usage: "GET /profile?url=<linkedin-profile-url>",
    example: `${req.protocol}://${req.get("host")}/profile?url=https://www.linkedin.com/in/someone`,
    health: "/health",
  });
});

app.use("/", profileRateLimiter, profileRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.listen(port, () => {
  console.log(`linkedin-profile-api listening on port ${port}`);
});
