const express = require('express');
const path = require('path');
const { createServer } = require('http');
const { Server } = require("socket.io")

const app = express();
const port = 3000;


const httpServer = createServer(app);
const io = new Server(httpServer, {
// adapter 
});


app.get('/', (req: any, res: any) => {
    res.sendFile(path.join(process.cwd(), '../client/index.html'))
});

app.get('/health', (req: any, res: any) => {
    res.send('alive\n');
})

io.on('connection', (socket: any) => {
    console.log(`New connection: ${socket.id}`);
    console.log(`Total connections: ${io.engine.clientsCount}`);

    socket.on('disconnect', () => {
    console.log(`Disconnection: ${socket.id}`);
    console.log(`Total connections: ${io.engine.clientsCount}`);
    });

    
    socket.join("demo room");

    socket.on("play", () => {
        console.log("recieved play signal");
        socket.to("demo room").emit("play");
    });

    socket.on("pause", () => {
        console.log("recieved pause signal");
        socket.to("demo room").emit("pause");
    });

});

httpServer.listen(port, () => {
    console.log("Listening on port " + port);
});