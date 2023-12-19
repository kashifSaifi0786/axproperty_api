const config = require("../utils/config");
let connection = null;

class Socket {
  socket;
  constructor() {
    this.socket = null;
  }
  connect(server) {
    const io = require("socket.io")(server, {
      pingTimeout: 60000,
      cors: {
        origin: "*",
      },
    });
    io.on("connection", (socket) => {
      this.socket = socket;
      console.log("User connected", socket.id);
      //create a room for broadcast
      socket.join(config.globalRoom);
      socket.on("disconnect", (reason) => {
        console.log(reason);
      });
    });
  }
  emit(event, data) {
    this.socket.emit(event, data);
  }
  globalEmit(event, data) {
    if (this.socket) {
      this.socket.to(config.globalRoom).emit(event, data);
    } else {
      console.error("Socket is null in globalEmit");
    }
    // this.socket.to(config.globalRoom).emit(event, data);
  }
  static init(server) {
    if (!connection) {
      connection = new Socket();
      connection.connect(server);
    }
  }
  static getConnection() {
    if (connection) {
      return connection;
    }
  }
}

module.exports = {
  connect: Socket.init,
  connection: Socket.getConnection,
};
