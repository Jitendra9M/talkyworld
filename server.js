const WebSocket = require("ws");

const PORT = process.env.PORT || 3000;
const wss = new WebSocket.Server({ port: PORT });

let rooms = {};

wss.on("connection", ws => {
  ws.on("message", msg => {
    const data = JSON.parse(msg);

    // CREATE ROOM
    if (data.type === "create-room") {
      rooms[data.roomId] = {
        topic: data.topic,
        language: data.language,
        hostName: data.name,
        hostSocket: ws,
        guestSocket: null,
        guestName: null,
        status: "waiting"
      };

      ws.roomId = data.roomId;
      ws.role = "host";

      ws.send(JSON.stringify({
        type: "room-created",
        topic: data.topic,
        language: data.language
      }));

      broadcastRooms();
    }

    // JOIN ROOM
    if (data.type === "join-room") {
      const room = rooms[data.roomId];
      if (!room || room.status !== "waiting") return;

      room.guestSocket = ws;
      room.guestName = data.name;
      room.status = "active";

      ws.roomId = data.roomId;
      ws.role = "guest";

      // Notify both users
      room.hostSocket.send(JSON.stringify({
        type: "room-started",
        partner: room.guestName
      }));

      ws.send(JSON.stringify({
        type: "room-started",
        partner: room.hostName
      }));

      broadcastRooms();
    }

    // SIGNALING
    if (data.type === "signal") {
      const room = rooms[ws.roomId];
      if (!room) return;

      const target =
        ws.role === "host" ? room.guestSocket : room.hostSocket;

      if (target) {
        target.send(JSON.stringify(data));
      }
    }

    // END ROOM
    if (data.type === "end-room") {
      endRoom(ws.roomId);
    }

    // REQUEST ROOM LIST
    if (data.type === "get-rooms") {
      broadcastRooms();
    }
  });

  ws.on("close", () => {
    endRoom(ws.roomId);
  });

  function endRoom(roomId) {
    const room = rooms[roomId];
    if (!room) return;

    room.hostSocket?.send(JSON.stringify({ type: "room-ended" }));
    room.guestSocket?.send(JSON.stringify({ type: "room-ended" }));

    delete rooms[roomId];
    broadcastRooms();
  }

  function broadcastRooms() {
    const availableRooms = Object.keys(rooms)
      .filter(id => rooms[id].status === "waiting")
      .map(id => ({
        id,
        topic: rooms[id].topic,
        language: rooms[id].language,
        host: rooms[id].hostName
      }));

    wss.clients.forEach(client => {
      client.send(JSON.stringify({
        type: "rooms",
        rooms: availableRooms
      }));
    });
  }
});

console.log(`WebSocket server running on ws://localhost:${PORT}`);
