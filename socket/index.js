const config = require("../utils/config");
let connection = null;

class Socket {
  socket;
  ioGlobal;
  constructor() {
    this.socket = null;
    this.ioGlobal = null;
  }
  connect(server) {
    const io = require("socket.io")(server, {
      pingTimeout: 60000,
      cors: {
        origin: "*",
      },
    });
    this.ioGlobal = io;
    io.on("connection", (socket) => {
      this.socket = socket;
      console.log("User connected", socket.id);

      socket.on("disconnect", (reason) => {
        console.log(reason);
      });
    });
  }
  emit(event, data) {
    console.log("start");
    console.log(data);
    this.ioGlobal.emit(event, data);
    console.log("end");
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
