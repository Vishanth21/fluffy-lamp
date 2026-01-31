const express = require('express');
const path = require('path');
const { createServer } = require('http');
const { Server } = require("socket.io")
const readline = require("readline");
const app = express();
const port = 3000;


const httpServer = createServer(app);
const io = new Server(httpServer, {
    // TODO: adapter 
});

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});
rl.on("line", (input: string) => {
    const cmd = input.trim();
    if (cmd === "reset") {
        roomState.isPlaying = false;
        roomState.videoTime = 0;
        roomState.startedAt = null;
        io.to("demo room").emit("reset", roomState);
        console.log("reset sent");
    }
})
process.on('SIGTERM', () => {
    rl.close();
});
process.on('SIGINT', () => {
    rl.close();
});

type RoomState = {
    videoId: string,
    isPlaying: boolean,
    videoTime: number,
    startedAt: number | null
}

const roomState: RoomState = {
    videoId: "4wZytWFm7x0",
    isPlaying: false,
    videoTime: 0,
    startedAt: null,
}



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


    socket.emit("room-state", roomState);
    socket.on("play-request", () => {
        if (!roomState.isPlaying) {
            roomState.startedAt = Date.now();
            roomState.isPlaying = true;
            console.log("playing at " + roomState.videoTime);
        }
        io.to("demo room").emit("room-state", roomState);
    });

    socket.on("pause-request", () => {
        if (roomState.isPlaying && roomState.startedAt) {
            const elapsed = (Date.now() - roomState.startedAt) / 1000;
            roomState.videoTime += elapsed;
            roomState.startedAt = null;
            roomState.isPlaying = false;

            console.log("paused at " + roomState.videoTime);
        }
        io.to("demo room").emit("room-state", roomState);
    });

});

httpServer.listen(port, () => {
    console.log("Listening on port " + port);
});