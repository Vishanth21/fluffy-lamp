const express = require("express");
const path = require("path");
const { createServer } = require("http");
const { Server } = require("socket.io");
const app = express();
const port = 3000;

const httpServer = createServer(app);
const io = new Server(httpServer, {
  // TODO: adapter
});

type RoomState = {
  videoId: string | undefined;
  isPlaying: boolean;
  videoTime: number;
  startedAt: number | null;
};

type Room = {
  state: RoomState;
  clients: number;
  ownerId: string | undefined;
  memberIds: string[];
  queue: string[];
};

const rooms: Record<string, Room> = {};

function getRoom(roomId: string, socketId: string): Room {
  if (!rooms[roomId]) {
    rooms[roomId] = {
      state: {
        videoId: undefined,
        isPlaying: false,
        videoTime: 0,
        startedAt: null,
      },
      clients: 0,
      ownerId: socketId,
      memberIds: [],
      queue: [],
    };
  }
  return rooms[roomId]!;
}

app.get("/", (_req: any, res: any) => {
  res.sendFile(path.join(process.cwd(), "../client/landing.html"));
});

app.get("/room/:roomId", (_req: any, res: any) => {
  res.sendFile(path.join(process.cwd(), "../client/index.html"));
});

app.get("/health", (_req: any, res: any) => {
  res.send("alive\n");
});

io.on("connection", (socket: any) => {
  const roomId = socket.handshake.query.roomId as string;
  if (!roomId) return socket.disconnect();
  const room = getRoom(roomId, socket.id);
  ++room.clients;
  room.ownerId ??= socket.id;
  room.memberIds.push(socket.id);
  console.log(`New connection: ${socket.id}\nTo room: ${roomId}`);
  console.log(
    `Total connections: ${io.engine.clientsCount}\nRoom connections: ${room.clients}`,
  );

  socket.on("disconnect", () => {
    room.memberIds = room.memberIds.filter((id) => id !== socket.id);

    if (socket.id === room.ownerId && room.memberIds.length > 0) {
      room.ownerId = room.memberIds[0];
    }

    if (room.clients > 0) --room.clients;
    console.log(`Disconnection: ${socket.id}\nFrom room: ${roomId}`);
    console.log(
      `Total connections: ${io.engine.clientsCount}\nRoom connections: ${room.clients}`,
    );
    if (room.clients === 0) {
      console.log(`Deleting empty room: ${roomId}`);
      delete rooms[roomId];
    } else
      io.to(roomId).emit("room-state", {
        ...room.state,
        ownerId: room.ownerId,
      });
  });

  socket.join(roomId);
  socket.emit("queue-update", room.queue);
  socket.emit("room-state", { ...room.state, ownerId: room.ownerId });
  socket.on("play-request", () => {
    if (socket.id !== room.ownerId) return;
    if (!room.state.isPlaying) {
      room.state.startedAt = Date.now();
      room.state.isPlaying = true;
      console.log("playing at " + room.state.videoTime);
    }
    io.to(roomId).emit("room-state", { ...room.state, ownerId: room.ownerId });
  });

  socket.on("pause-request", () => {
    if (socket.id !== room.ownerId) return;
    if (room.state.isPlaying && room.state.startedAt) {
      const elapsed = (Date.now() - room.state.startedAt) / 1000;
      room.state.videoTime += elapsed;
      room.state.startedAt = null;
      room.state.isPlaying = false;

      console.log("paused at " + room.state.videoTime);
    }
    io.to(roomId).emit("room-state", { ...room.state, ownerId: room.ownerId });
  });

  socket.on("add-to-queue", (videoId: string) => {
    if (socket.id !== room.ownerId) return;

    room.queue.push(videoId);
    // load the first video if no video is playing
    if (!room.state.videoId && room.queue.length > 0) {
      room.state.videoId = room.queue[0];
      room.state.videoTime = 0;
      room.state.isPlaying = false;
      room.state.startedAt = null;
    }

    io.to(roomId).emit("queue-update", room.queue);
    io.to(roomId).emit("room-state", { ...room.state, ownerId: room.ownerId });
  });

  socket.on("play-next", () => {
    if (socket.id !== room.ownerId) return;

    // remove video which was alr played
    if (room.queue.length > 0) {
      room.queue.shift();
    }

    // load next video if available
    if (room.queue.length > 0) {
      room.state.videoId = room.queue[0];
      room.state.videoTime = 0;
      room.state.isPlaying = true;
      room.state.startedAt = Date.now();
    } else {
      room.state.videoId = undefined;
      room.state.isPlaying = false;
      room.state.startedAt = null;
    }

    io.to(roomId).emit("queue-update", room.queue);
    io.to(roomId).emit("room-state", { ...room.state, ownerId: room.ownerId });
  });

  socket.on("remove-from-queue", (index: number) => {
    if (socket.id !== room.ownerId) return;
    if (index < 1 || index >= room.queue.length) return;

    room.queue.splice(index, 1);

    io.to(roomId).emit("queue-update", room.queue);
  });
});

// TODO: server heartbeat

app.post("/reset", (req: any, res: any) => {
  const roomId = req.query.roomId as string | undefined;

  if (roomId === "*") {
    for (const id in rooms) {
      const room = rooms[id]!;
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
