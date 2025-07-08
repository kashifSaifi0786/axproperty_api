const mongoose = require("mongoose");

const defaultPermissionField = (label, description) => ({
  value: { type: Boolean, default: false },
  label: { type: String, default: label },
  description: { type: String, default: description },
});

const permissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    permissions: {
      HRMS: {
        attendanceExport: defaultPermissionField(
          "Attendance Export",
          "Export attendance records"
        ),
        changeAttendanceStatus: defaultPermissionField(
          "Change Attendance Status",
          "Update attendance status entries"
        ),
        attendanceApproval: defaultPermissionField(
          "Attendance Approval",
          "Approve submitted attendance"
        ),
        viewAttendanceDetails: defaultPermissionField(
          "View Attendance Details",
          "Access attendance info"
        ),
      },
      Leaves: {
        leaveApproval: defaultPermissionField(
          "Leave Approval",
          "Approve leave applications"
        ),
        viewLeaveDetails: defaultPermissionField(
          "View Leave Details",
          "View leave record"
        ),
        exportLeaves: defaultPermissionField(
          "Export Leaves",
          "Export leave data"
        ),
        addAdvanceLeaves: defaultPermissionField(
          "Add/Advance Leaves",
          "Add and advance leave quotas"
        ),
      },
      Users: {
        add: defaultPermissionField("Add Users", "Add Users"),
        edit: defaultPermissionField("Edit Users", "Edit Users"),
        delete: defaultPermissionField("Delete Users", "Delete Users"),
        viewUserDetails: defaultPermissionField(
          "View User Details",
          "View User Details"
        ),
        viewUserList: defaultPermissionField(
          "View User List",
          "View User List"
        ),
        leadPoolAccess: defaultPermissionField(
          "Lead Pool Access",
          "Grant access to shared lead pool"
        ),
        deviceLoginAccess: defaultPermissionField(
          "Device Login Access",
          "Manage device access permissions"
        ),
        emailNotifications: defaultPermissionField(
          "Email Notifications",
          "Send user status updates via email"
        ),
        approveRejectUsers: defaultPermissionField(
          "Approve/Reject Users",
          "Approve or reject new user profiles"
        ),
      },
      Recruitment: {
        scheduleInterview: defaultPermissionField(
          "Schedule/Reschedule Interview",
          "Manage candidate interview timing"
        ),
        updateCandidateDetails: defaultPermissionField(
          "Add/Update Candidate Details",
          "Full lifecycle management of candidate information"
        ),
        viewInterviewReports: defaultPermissionField(
          "View Interview Reports",
          "Access reports based on interview statuses"
        ),
      },
      Leads: {
        add: defaultPermissionField("Add Leads", "Add Leads"),
        edit: defaultPermissionField("Edit Leads", "Edit Leads"),
        delete: defaultPermissionField("Delete Leads", "Delete Leads"),
        viewProjects: defaultPermissionField("View Projects", "View Projects"),
        export: defaultPermissionField("Export Leads", "Export Leads"),
        assign: defaultPermissionField("Assign Leads", "Assign Leads"),
        leadPoolManagement: defaultPermissionField(
          "Lead Pool Management",
          "Send to/view from lead pool, change pool counts"
        ),
      },
      Expenses: {
        add: defaultPermissionField("Add Expense", "Add Expense"),
        edit: defaultPermissionField("Edit Expense", "Edit Expense"),
        delete: defaultPermissionField("Delete Expense", "Delete Expense"),
        viewDetails: defaultPermissionField(
          "View Expense Details",
          "View Expense Details"
        ),
        viewList: defaultPermissionField(
          "View Expense List",
          "View Expense List"
        ),
        addCategory: defaultPermissionField(
          "Add Expense Category",
          "Add Expense Category"
        ),
        editCategory: defaultPermissionField(
          "Edit Expense Category",
          "Edit Expense Category"
        ),
        deleteCategory: defaultPermissionField(
          "Delete Expense Category",
          "Delete Expense Category"
        ),
        exportCategory: defaultPermissionField(
          "Export Expense Category",
          "Export Expense Category"
        ),
      },
      Invoices: {
        raise: defaultPermissionField("Raise Invoices", "Raise Invoices"),
        update: defaultPermissionField("Update Invoices", "Update Invoices"),
        viewDetails: defaultPermissionField(
          "View Invoice Details",
          "View Invoice Details"
        ),
        viewList: defaultPermissionField(
          "View Invoice List",
          "View Invoice List"
        ),
        delete: defaultPermissionField("Delete Invoices", "Delete Invoices"),
        // exportPrint: defaultPermissionField(
        //   "Export/Print Invoices",
        //   "Generate and export invoice reports"
        // ),
      },
      Passback: {
        releaseRecords: defaultPermissionField(
          "Release Records",
          "Manage passback process and records"
        ),

        deleteRecords: defaultPermissionField(
          "Delete Records",
          "Delete Records"
        ),
        viewRecordDetails: defaultPermissionField(
          "View Record Details",
          "View Record Details"
        ),
        viewRecordList: defaultPermissionField("View Record List", "Listing"),
      },
      Bookings: {
        add: defaultPermissionField(
          "Add Bookings",
          "Complete booking lifecycle management"
        ),
        viewDetails: defaultPermissionField(
          "View Booking Details",
          "View Booking Info"
        ),
        update: defaultPermissionField("Update Bookings", "Update Bookings"),
        delete: defaultPermissionField("Delete Bookings", "Delete Bookings"),
        approveReject: defaultPermissionField(
          "Approve/Reject Bookings",
          "Control over booking status"
        ),
        changePaymentStatus: defaultPermissionField(
          "Change Payment Status",
          "Update payment progress for bookings"
        ),
        export: defaultPermissionField(
          "Export Bookings",
          "Export booking information for reports"
        ),
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Permission", permissionSchema);
