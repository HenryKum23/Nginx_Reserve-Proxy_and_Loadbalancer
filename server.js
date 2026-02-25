const express = require('express');
const path = require('path');
const app = express();

// ADD THIS ↓ - logs every request
app.use((req, res, next) => {
  console.log(`Request served by server on PORT ${process.env.PORT || 3000}`);
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

