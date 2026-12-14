const http = require('http');
const server = require('express');
const app = server();

app.get("/", (req,res) => {
  res.status(200).send("hello, i'm bnl repository, from github");
});
        
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Serveur en écoute sur le port ${PORT}`));
