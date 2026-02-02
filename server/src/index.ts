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



type RoomState = {
    videoId: string,
    isPlaying: boolean,
    videoTime: number,
    startedAt: number | null
}

const randomIds = ["sNY_2TEmzho", "zI383uEwA6Q", "B5YNiCfWC3A", "JQbjS0_ZfJ0"]; // TODO; remove later, random ids for multi room testing
function getRandomId(): string {
    return randomIds[Math.floor(Math.random() * randomIds.length)]!;
}

type Room = {
    state: RoomState,
    clients: number
}

const rooms: Record<string, Room> = {};

function getRoom(roomId: string): Room {
    if (!rooms[roomId]) {
        rooms[roomId] = {
            state: {
                videoId: getRandomId(),
                isPlaying: false,
                videoTime: 0,
                startedAt: null,
            },
            clients: 0
        }
    }

    return rooms[roomId];
}

app.get('/room/:roomId', (req: any, res: any) => {
    res.sendFile(path.join(process.cwd(), '../client/index.html'))
});

app.get('/health', (req: any, res: any) => {
    res.send('alive\n');
})

io.on('connection', (socket: any) => {
    const roomId = socket.handshake.query.roomId as string;
    if(!roomId) return socket.disconnect();
    const room = getRoom(roomId);
    ++room.clients;
    console.log(`New connection: ${socket.id}\nTo room: ${roomId}`);
    console.log(`Total connections: ${io.engine.clientsCount}\nRoom connections: ${room.clients}`);

    socket.on('disconnect', () => {
        if(room.clients > 0) --room.clients;
        console.log(`Disconnection: ${socket.id}\nFrom room: ${roomId}`);
        console.log(`Total connections: ${io.engine.clientsCount}\nRoom connections: ${room.clients}`);
        if(room.clients === 0) {
          console.log(`Deleting empty room: ${roomId}`);
          delete rooms[roomId];
        }
    });

    socket.join(roomId);

    socket.emit("room-state", room.state);
    socket.on("play-request", () => {
        if (!room.state.isPlaying) {
            room.state.startedAt = Date.now();
            room.state.isPlaying = true;
            console.log("playing at " + room.state.videoTime);
        }
        io.to(roomId).emit("room-state", room.state);
    });

    socket.on("pause-request", () => {
        if (room.state.isPlaying && room.state.startedAt) {
            const elapsed = (Date.now() - room.state.startedAt) / 1000;
            room.state.videoTime += elapsed;
            room.state.startedAt = null;
            room.state.isPlaying = false;

            console.log("paused at " + room.state.videoTime);
        }
        io.to(roomId).emit("room-state", room.state);
    });

});

// TODO: server heartbeat 


app.post("/reset", (req, res) => {
  const roomId = req.query.roomId as string | undefined;

  if (roomId === "*") {
    for (const id in rooms) {
      const room = rooms[id];
      room.state.isPlaying = false;
      room.state.videoTime = 0;
      room.state.startedAt = null;
      io.to(id).emit("reset", room.state);
    }
    console.log("reset all rooms");
    return res.json({ ok: true, scope: "all" });
  }

  if (roomId && rooms[roomId]) {
    const room = rooms[roomId];
    room.state.isPlaying = false;
    room.state.videoTime = 0;
    room.state.startedAt = null;
    io.to(roomId).emit("reset", room.state);

    console.log(`reset room ${roomId}`);
    return res.json({ ok: true, scope: roomId });
  }

  return res.status(400).json({
    ok: false,
    error: "invalid roomId",
  });
});


httpServer.listen(port, () => {
    console.log("Listening on port " + port);
});
