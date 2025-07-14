const express = require("express");

const app = express();
const cors = require("cors");
const dotenv = require("dotenv");
const cloudinary = require("cloudinary").v2;
const mongoose = require("mongoose");
const authRouter = require("./routes/auth");
const userRouter = require("./routes/user");
const teamRouter = require("./routes/team");
const mediaRouter = require("./routes/media");
const leadRouter = require("./routes/lead");
const meetingRouter = require("./routes/meeting");
const bookingRouter = require("./routes/booking");
const developerRouter = require("./routes/developer");
const dashboardRouter = require("./routes/dashboard");
const hrmsUserRouter = require("./routes/hrms/user");
const hrmsLeaveRouter = require("./routes/hrms/leaves");
const hrmsAttRouter = require("./routes/hrms/attendance");
const hrmsDashboardRouter = require("./routes/hrms/dashboard");
const projectRouter = require("./routes/project");
const leadGen = require("./routes/leadAutomate");
const incentiveRouter = require("./routes/incentive");
const teamIncentiveRouter = require("./routes/teamIncentive");
const dailyUpdate = require("./dailyUpdate");
const socket = require("./socket");
const HrmsAdminSettings = require("./routes/hrms/hrmsAdminSettings");
const Recruitment = require("./routes/hrms/recruitment");
const Refferal = require("./routes/hrms/refferal");
const Permission = require("./routes/userPermission");

// payroll
const departmentRouter = require("./routes/payroll/department");
const shiftRouter = require("./routes/payroll/shift");
const offDaysRouter = require("./routes/payroll/offDays");
const holidaysRouter = require("./routes/payroll/holiday");
const ExtraAllowance = require("./routes/payroll/extraAllowance");
const salary = require("./routes/payroll/salary");

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

mongoose
  .connect(process.env.MONGODB_URL)
  .then(() => {
    console.log(process.env.MONGODB_URL);
    console.log("DB connected!");
  })
  .catch((err) => {
    console.log(err);
  });
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(
  express.json({
    // added for the big int conversion
    verify: (req, res, buf, encoding) => {
      if (buf && buf.length) {
        req.rawBody = buf.toString(encoding || "utf-8");
      }
    },
  })
);
app.set("trust proxy", true);
app.use("/api/auth", authRouter);
app.use("/api/user", userRouter);
app.use("/api/team", teamRouter);
app.use("/api/lead", leadRouter);
app.use("/api/meeting", meetingRouter);
app.use("/api/booking", bookingRouter);
app.use("/api/developer", developerRouter);
app.use("/api/media", mediaRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/project", projectRouter);
app.use("/api/leadgen", leadGen);
app.use("/api/incentive", incentiveRouter);
app.use("/api/teamIncentive", teamIncentiveRouter);
app.use("/api/hrms/user", hrmsUserRouter);
app.use("/api/hrms/leave", hrmsLeaveRouter);
app.use("/api/hrms/att", hrmsAttRouter);
app.use("/api/hrms/dashboard", hrmsDashboardRouter);
app.use("/api/hrms/hrms-settings", HrmsAdminSettings);
app.use("/api", leadRouter);
app.use("/api/recruitment", Recruitment);
app.use("/api/refferal", Refferal);
app.use("/api/permission", Permission);


// payroll
app.use("/api/departments", departmentRouter);
app.use("/api/shifts", shiftRouter);
app.use("/api/offdays", offDaysRouter);
app.use("/api/holidays", holidaysRouter);
app.use("/api/extra-allowances", ExtraAllowance);
app.use("/api/salary", salary);



app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Server is healthy 🚀",
    timestamp: new Date().toISOString(),
  });
});

const server = app.listen(PORT, () => {
  console.log(`Server running on PORT:${PORT}`);
});

socket.connect(server);

// const io = require("socket.io")(server, {
//   cors: {
//     origin: "*",
//   },
// });

// io.on("connection", (socket) => {
//   console.log("hii");
//   socket.on("senior-to-lower", (roomId) => {
//     console.log("Joined on the channel", roomId);
//     socket.join(roomId);
//     // io.to(channel).emit("greeting", `Hey there in the ${channel}`);
//   });

//   // socket.on("chat_question/", (request) => chatQuestionHandler(request, io));
// });
